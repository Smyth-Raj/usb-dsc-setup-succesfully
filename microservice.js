#!/usr/bin/env node
/**
 * usb-dsc-service.js - Final single-file (NO auto-relaunch/watchdog)
 *
 * - Auto-creates folders, ps1 scripts, VBS autorun launcher (resilient wait),
 *   desktop shortcut and registry autorun (HKCU).
 * - Dynamically finds exe (usb-dsc-middleware-signer.exe OR digital-signature* OR digital*)
 * - Launches exe once detached (no continuous monitoring / relaunch).
 * - Preserves certificate + PowerShell logic.
 * - TTS + popup for major events, full append-only logging.
 */

const forge = require('node-forge');
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const { pki } = forge;
const { spawn, exec } = require('child_process');
const os = require('os');
const platform = process.platform;
const showPopup = require('./popups'); // keep existing popup helper
const say = require('say'); // existing dependency
let hasShownUsbError = false;
// -----------------------------
// Configuration
// -----------------------------
const CONFIG = {
  folderPathWin: 'C:\\TempDsc',
  folderPathUnix: path.join(os.homedir(), 'TempDsc'),
  certsSubfolder: 'certs',
  signerScript: 'signer.ps1',
  setupScript: 's-signer.ps1',
  logFileWin: 'C:\\TempDsc\\usb-dsc.log',
  logFileUnix: path.join(os.homedir(), 'TempDsc', 'usb-dsc.log'),
  exeExpectedName: 'usb-dsc-middleware-signer.exe',
  exeMatchTerms: ['digital-signature', 'digital_signature', 'digitalsignature', 'digital'],
  usbRetryDelayMs: 4000,
  usbMaxRetries: 12,
  powShellRetries: 3,
  powShellRetryDelayMs: 1500,
  speechVoice: 'Microsoft David Desktop',
  speechRate: 1.0,
  desktopShortcutName: 'Digital.lnk',
  autorunVbsName: 'AutoStartSigner.vbs',
  registryRunName: 'USB-DSC-Helper',
  vbsLauncherWaitMs: 1000,    // how long vbs waits between checks
  vbsLauncherTotalWaitMs: 5 * 60 * 1000, // how long vbs will wait for exe before giving up (5 minutes)
};

const IS_WINDOWS = platform === 'win32';
const BASE_FOLDER = IS_WINDOWS ? CONFIG.folderPathWin : CONFIG.folderPathUnix;
const LOG_FILE = IS_WINDOWS ? CONFIG.logFileWin : CONFIG.logFileUnix;
const CERTS_DIR = path.join(BASE_FOLDER, CONFIG.certsSubfolder);

// -----------------------------
// Background detach: run child and exit parent
// -----------------------------
if (!process.env.USBDSC_BACKGROUND) {
  try {
    const node = process.execPath;
    const script = process.argv[1];
    const child = spawn(node, [script], {
      detached: true,
      stdio: 'ignore',
      env: Object.assign({}, process.env, { USBDSC_BACKGROUND: '1' }),
    });
    child.unref();
    try { writeLogSync(`Spawned background child (pid ${child.pid}), exiting parent.`, 'INFO'); } catch (_) {}
    process.exit(0);
  } catch (err) {
    try { writeLogSync(`Background spawn failed: ${err.message}`, 'WARN'); } catch (_) {}
    // continue in foreground if spawn fails
  }
}

// -----------------------------
// Logging helpers (append-only, sync fallback)
// -----------------------------
async function writeLog(message, level = 'INFO') {
  try {
    const ts = new Date().toISOString();
    const line = `[${ts}] [${level}] ${message}\n`;
    await fs.mkdir(path.dirname(LOG_FILE), { recursive: true }).catch(()=>{});
    await fs.appendFile(LOG_FILE, line, 'utf8').catch(()=>{});
    try { fsSync.appendFileSync(LOG_FILE, line, 'utf8'); } catch (_) {}
  } catch (_) {}
}
function writeLogSync(message, level = 'INFO') {
  try {
    const ts = new Date().toISOString();
    const line = `[${ts}] [${level}] ${message}\n`;
    fsSync.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fsSync.appendFileSync(LOG_FILE, line, 'utf8');
  } catch (_) {}
}

// -----------------------------
// TTS and popup helpers (major events)
// -----------------------------
function safeSpeak(msg) {
  return new Promise(resolve => {
    try {
      say.speak(msg, CONFIG.speechVoice, CONFIG.speechRate, (err) => {
        if (err) writeLog(`TTS error: ${err.message}`, 'WARN');
        resolve();
      });
    } catch (e) {
      writeLog(`TTS exception: ${e.message}`, 'WARN');
      resolve();
    }
  });
}
function safePopup(title, message) {
  try {
    showPopup(message, title);
  } catch (e) {
    writeLog(`Popup failed: ${e.message}`, 'WARN');
  }
}

// -----------------------------
// Crash handlers
// -----------------------------
process.on('uncaughtException', async (err) => {
  await writeLog(`UncaughtException: ${err.stack || err.message}`, 'FATAL');
  await safeSpeak('USB DSC service encountered a critical error. Check logs.');
  process.exit(1);
});
process.on('unhandledRejection', async (reason) => {
  await writeLog(`UnhandledRejection: ${String(reason)}`, 'ERROR');
});

// -----------------------------
// Ensure PowerShell scripts exist
// -----------------------------
async function ensureScripts() {
  const folderPath = BASE_FOLDER;
  const signerPath = path.join(folderPath, CONFIG.signerScript);
  const setupPath = path.join(folderPath, CONFIG.setupScript);

  const signerContent = `param (
    [string]$DataToSign
)

$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'

try {
    $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
    $hashAlgorithm = "SHA256"

    $cert = Get-ChildItem -Path Cert:\\CurrentUser\\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    } | Select-Object -First 1

    if (-not $cert) {
        throw "No suitable USB certificate found."
    }

    $csp = $cert.PrivateKey
    $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
    $base64Signature = [Convert]::ToBase64String($signedBytes)

    $certInfo = @{
        signedData = $base64Signature
        cnName     = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
        issuer     = $cert.Issuer
        serial     = $cert.SerialNumber
        thumbprint = $cert.Thumbprint
        validFrom  = $cert.NotBefore.ToString("o")
        validTo    = $cert.NotAfter.ToString("o")
    }

    $certInfo | ConvertTo-Json -Depth 3
} catch {
    Write-Error $_.Exception.Message
    exit 1
}`;

  const setupContent = `param (
    [string]$DataToSign
)

$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'

function Parse-DistinguishedName {
    param([string]$dn)
    $components = @{}
    $parts = $dn -split ',' | ForEach-Object { $_.Trim() }
    foreach ($part in $parts) {
        $kv = $part -split '='
        if ($kv.Length -eq 2) {
            $components[$kv[0].Trim()] = $kv[1].Trim()
        }
    }
    return $components
}

try {
    $outputDir = if ($PSVersionTable.Platform -eq 'Unix') { "/tmp/tempDsc/certs" } else { "C:\\tempDsc\\certs" }
    
    if (-not (Test-Path $outputDir)) {
        Write-Output "Creating directory: $outputDir"
        New-Item -Path $outputDir -ItemType Directory -Force | Out-Null
    }

    $cert = Get-ChildItem -Path Cert:\\CurrentUser\\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    } | Select-Object -First 1

    if (-not $cert) {
        throw "No suitable USB certificate found."
    }

    $issuerComponents = Parse-DistinguishedName -dn $cert.Issuer

    $certInfo = @{
        serial          = $cert.SerialNumber
        subject         = $cert.Subject
        cnName          = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
        issuer          = $cert.Issuer
        issuerComponents = $issuerComponents
        validFrom       = $cert.NotBefore.ToString("o")
        thumbprint      = $cert.Thumbprint
        validTo         = $cert.NotAfter.ToString("o")
    }

    if ($DataToSign) {
        $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
        $hashAlgorithm = "SHA256"
        $csp = $cert.PrivateKey
        $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
        $certInfo.signedData = [Convert]::ToBase64String($signedBytes)
    }

    $outputFile = Join-Path $outputDir "data.json"
    Write-Output "Writing certificate info to $outputFile"
    $jsonString = $certInfo | ConvertTo-Json -Depth 5
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $stream = [System.IO.StreamWriter]::new($outputFile, $false, $utf8NoBom)
    $stream.Write($jsonString)
    $stream.Close()

    Write-Output $jsonString
} catch {
    Write-Error "Error: $($_.Exception.Message)"
    exit 1
}`;

  try { await fs.mkdir(folderPath, { recursive: true }).catch(()=>{}); } catch(_) {}
  try {
    await fs.access(signerPath);
    await writeLog('signer.ps1 exists — skipping write');
  } catch {
    try {
      await fs.writeFile(signerPath, signerContent, 'utf8');
      await writeLog('Created signer.ps1');
    } catch (e) {
      await writeLog(`Failed writing signer.ps1: ${e.message}`, 'ERROR');
    }
  }
  try {
    await fs.access(setupPath);
    await writeLog('s-signer.ps1 exists — skipping write');
  } catch {
    try {
      await fs.writeFile(setupPath, setupContent, 'utf8');
      await writeLog('Created s-signer.ps1');
    } catch (e) {
      await writeLog(`Failed writing s-signer.ps1: ${e.message}`, 'ERROR');
    }
  }
}

// -----------------------------
// Run PowerShell / pwsh script with retries
// -----------------------------
function runPowerShellScript(scriptName, dataToSign = '') {
  const scriptPath = IS_WINDOWS
    ? path.join('C:', 'tempDsc', scriptName)
    : path.join('/tmp', 'tempDsc', scriptName);

  const shell = IS_WINDOWS ? 'powershell.exe' : 'pwsh';

  return new Promise((resolve, reject) => {
    let attempt = 0;
    const tryRun = () => {
      attempt++;
      writeLogSync(`Running script ${scriptPath} (attempt ${attempt})`);
      const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
      if (dataToSign) args.push('-DataToSign', dataToSign);
      const child = spawn(shell, args, { cwd: process.cwd(), windowsHide: true });
      let out = '', errOut = '';
      child.stdout.on('data', d => out += d.toString());
      child.stderr.on('data', d => errOut += d.toString());
      child.on('close', code => {
        if (code === 0) {
          writeLogSync(`PowerShell script succeeded: ${scriptName}`);
          resolve(out.trim());
        } else {
          writeLogSync(`PowerShell script failed (code ${code}): ${errOut}`, 'WARN');
          if (attempt < CONFIG.powShellRetries) {
            setTimeout(tryRun, CONFIG.powShellRetryDelayMs);
          } else {
            reject(new Error(errOut || `Exit code ${code}`));
          }
        }
      });
      child.on('error', e => {
        writeLogSync(`PowerShell spawn error: ${e.message}`, 'ERROR');
        if (attempt < CONFIG.powShellRetries) {
          setTimeout(tryRun, CONFIG.powShellRetryDelayMs);
        } else {
          reject(e);
        }
      });
    };
    tryRun();
  });
}

// -----------------------------
// findExecutableInFolders (one-level deep, flexible terms)
// -----------------------------
async function findExecutableInFolders(folders) {
  const tried = [];
  const matches = [];
  async function checkDir(dir) {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const ent of entries) {
        if (ent.isFile()) {
          const name = ent.name.toLowerCase();
          if (!name.endsWith('.exe')) continue;
          // prefer exact expected name
          if (name === CONFIG.exeExpectedName.toLowerCase()) {
            matches.push(path.join(dir, ent.name));
            continue;
          }
          for (const term of CONFIG.exeMatchTerms) {
            if (name.startsWith(term) || name.includes(term)) {
              matches.push(path.join(dir, ent.name));
              break;
            }
          }
        }
      }
      // one-level subfolders
      for (const ent of entries) {
        if (ent.isDirectory()) {
          try {
            const subdir = path.join(dir, ent.name);
            const subEntries = await fs.readdir(subdir);
            for (const f of subEntries) {
              const lf = f.toLowerCase();
              if (!lf.endsWith('.exe')) continue;
              if (lf === CONFIG.exeExpectedName.toLowerCase()) {
                matches.push(path.join(subdir, f));
                continue;
              }
              for (const term of CONFIG.exeMatchTerms) {
                if (lf.startsWith(term) || lf.includes(term)) {
                  matches.push(path.join(subdir, f));
                  break;
                }
              }
            }
          } catch (e) {
            // ignore
          }
        }
      }
    } catch (err) {
      await writeLog(`Cannot read folder ${dir}: ${err.message}`, 'DEBUG');
    }
  }

  for (const folder of folders) {
    tried.push(folder);
    await checkDir(folder);
  }

  if (matches.length > 0) {
    const exact = matches.find(m => path.basename(m).toLowerCase() === CONFIG.exeExpectedName.toLowerCase());
    const chosen = exact || matches[0];
    await writeLog(`Found executable (searched: ${tried.join(', ')}): ${chosen}`);
    return chosen;
  }
  await writeLog(`No matching executable found in searched folders: ${tried.join(', ')}`, 'DEBUG');
  return null;
}

// -----------------------------
// Create VBS autorun launcher (resilient wait) and register it
// - VBS will wait for EXE to appear (periodic check) to avoid Windows "cannot find" popup
// -----------------------------
async function createVbsLauncherAndRegister(exePathOrPattern) {
  // Launcher will either directly launch a specific exePath (if full path given),
  // or will wait & search inside configured folder for matching exe names.
  const startupVbs = path.join(os.tmpdir(), CONFIG.autorunVbsName);

  // VBS content: wait loop then run hidden once
  const vbsContent = `
Set WshShell = CreateObject("WScript.Shell")
Const WAIT_MS = ${CONFIG.vbsLauncherWaitMs}
Const TOTAL_MS = ${CONFIG.vbsLauncherTotalWaitMs}
Const START_TIME = Timer

Function FileExists(f)
  Dim fso
  Set fso = CreateObject("Scripting.FileSystemObject")
  FileExists = fso.FileExists(f)
End Function

sub RunHidden(cmd)
  On Error Resume Next
  WshShell.Run chr(34) & cmd & chr(34), 0, false
End Sub

' If exePathOrPattern is absolute path, try that first
exeCandidate = "${exePathOrPattern.replace(/"/g, '""')}"

If exeCandidate <> "" Then
  If FileExists(exeCandidate) Then
    RunHidden exeCandidate
    WScript.Quit 0
  End If
End If

' Otherwise search common folders for matching exe names
folders = Array("${BASE_FOLDER.replace(/\\/g, "\\\\")}", "${path.join(os.homedir(), 'Downloads').replace(/\\/g, "\\\\")}", "${path.join(os.homedir(), 'Desktop').replace(/\\/g, "\\\\")}", "${process.cwd().replace(/\\/g, "\\\\")}")

terms = Array(${CONFIG.exeMatchTerms.map(t => '"' + t + '"').join(',')})

Dim fso : Set fso = CreateObject("Scripting.FileSystemObject")
Dim found : found = ""

Do While (Timer - START_TIME) * 1000 < TOTAL_MS
  For Each folder In folders
    On Error Resume Next
    If fso.FolderExists(folder) Then
      Set fld = fso.GetFolder(folder)
      For Each f In fld.Files
        fname = LCase(f.Name)
        If Right(fname,4) = ".exe" Then
          ' prefer exact expected name
          If fname = LCase("${CONFIG.exeExpectedName}") Then
            found = f.Path
            Exit For
          End If
          For Each t In terms
            If Instr(fname, LCase(t)) > 0 Then
              found = f.Path
              Exit For
            End If
          Next
        End If
        If found <> "" Then Exit For
      Next
    End If
    If found <> "" Then Exit For
  Next
  If found <> "" Then
    RunHidden found
    WScript.Quit 0
  End If
  WScript.Sleep WAIT_MS
Loop

' If not found within timeout, exit silently
WScript.Quit 0
`.trim();

  try {
    await fs.writeFile(startupVbs, vbsContent, 'utf8');
    await writeLog(`VBS launcher written: ${startupVbs}`);
  } catch (e) {
    await writeLog(`Failed write VBS launcher: ${e.message}`, 'ERROR');
  }

  // Register in registry HKCU\...\Run to point to wscript.exe "vbsPath"
  if (IS_WINDOWS) {
    const regCmd = `reg add HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v "${CONFIG.registryRunName}" /t REG_SZ /d "wscript.exe \\"${startupVbs}\\"" /f`;
    exec(regCmd, (err) => {
      if (err) {
        writeLog(`Registry Run entry failed: ${err.message}`, 'WARN');
        // fallback: copy vbs to Startup folder
        try {
          const startupPath = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
          const dest = path.join(startupPath, CONFIG.autorunVbsName);
          fs.mkdir(startupPath, { recursive: true }).then(() => {
            fs.copyFile(startupVbs, dest).then(() => writeLog('Fallback: VBS copied to Startup folder')).catch(()=>{});
          }).catch(()=>{});
        } catch (e) { writeLog(`Fallback startup copy failed: ${e.message}`, 'WARN'); }
      } else {
        writeLog('Windows: Registry Run entry created pointing to VBS launcher');
      }
    });
  } else if (platform === 'darwin') {
    // For macOS, we still create a simple wrapper shell script that runs the exe if present
    const shellLauncher = path.join(os.tmpdir(), 'usb-dsc-launcher.sh');
    const shellContent = `#!/bin/sh
# Simple launcher: try to start exe if present
EXE="${exePathOrPattern}"
if [ -n "$EXE" ] && [ -x "$EXE" ]; then
  "$EXE" &
  exit 0
fi
# else search Downloads and Desktop for matching names
for d in "$HOME/Downloads" "$HOME/Desktop" "$PWD"; do
  [ -d "$d" ] || continue
  for term in ${CONFIG.exeMatchTerms.join(' ')}; do
    for f in "$d"/*"$term"*.app "$d"/*"$term"*.bin "$d"/*"$term"*.sh "$d"/*"$term"*.exe; do
      [ -e "$f" ] || continue
      if [ -x "$f" ]; then
        "$f" &
        exit 0
      fi
    done
  done
done
`;
    try {
      await fs.writeFile(shellLauncher, shellContent, { mode: 0o755 });
      writeLog(`macOS: shell launcher created: ${shellLauncher}`);
      // create launchd plist
      const plistName = `com.user.startdsigner.plist`;
      const plistDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
      const plistPath = path.join(plistDir, plistName);
      const plistContent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.user.startdsigner</string>
  <key>ProgramArguments</key>
  <array><string>${shellLauncher}</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><false/>
  <key>StandardOutPath</key><string>${LOG_FILE}</string>
  <key>StandardErrorPath</key><string>${LOG_FILE}</string>
</dict>
</plist>`;
      await fs.mkdir(plistDir, { recursive: true }).catch(()=>{});
      await fs.writeFile(plistPath, plistContent, 'utf8').catch(()=>{});
      exec(`launchctl unload "${plistPath}" || true; launchctl load -w "${plistPath}"`, (err) => {
        if (err) writeLog(`launchctl load error: ${err.message}`, 'WARN'); else writeLog('macOS: LaunchAgent installed and loaded');
      });
    } catch (e) {
      writeLog(`macOS autostart creation failed: ${e.message}`, 'WARN');
    }
  }
}

// -----------------------------
// Create Windows desktop shortcut (best-effort)
// -----------------------------
async function createWindowsDesktopShortcut(exePath) {
  try {
    const desktopPath = path.join(os.homedir(), 'Desktop');
    const shortcutPath = path.join(desktopPath, CONFIG.desktopShortcutName);
    const vbsScript = `
Set oWS = WScript.CreateObject("WScript.Shell")
sLinkFile = "${shortcutPath}"
Set oLink = oWS.CreateShortcut(sLinkFile)
oLink.TargetPath = "${exePath}"
oLink.WindowStyle = 1
oLink.Description = "Digital Signature Launcher"
oLink.IconLocation = "${exePath}, 0"
oLink.Save
`.trim();
    const vbsFilePath = path.join(os.tmpdir(), 'createShortcut.vbs');
    await fs.writeFile(vbsFilePath, vbsScript, 'utf8');
    exec(`cscript //nologo "${vbsFilePath}"`, (error) => {
      if (error) writeLog(`Failed to create desktop shortcut: ${error.message}`, 'WARN');
      else writeLog('Windows: Desktop shortcut created');
    });
  } catch (err) {
    writeLog(`Error creating desktop shortcut: ${err.message}`, 'WARN');
  }
}

// -----------------------------
// Launch EXE once (detached/minimized) — no watchdog
// -----------------------------
function launchExeDetachedOnce(exePath) {
  try {
    if (IS_WINDOWS) {
      // Use start /min so no console takes focus
      spawn('cmd', ['/c', 'start', '""', '/min', `"${exePath}"`], { detached: true, stdio: 'ignore' }).unref();
      writeLog(`Launched exe (Windows start): ${exePath}`);
    } else if (platform === 'darwin') {
      // macOS: open or exec depending on file type
      exec(`open "${exePath}"`, (err) => {
        if (err) {
          // fallback: spawn directly
          spawn(exePath, [], { detached: true, stdio: 'ignore' }).unref();
        }
      });
      writeLog(`Launched exe (macOS): ${exePath}`);
    } else {
      spawn(exePath, [], { detached: true, stdio: 'ignore' }).unref();
      writeLog(`Launched exe (POSIX detached): ${exePath}`);
    }
  } catch (e) {
    writeLog(`launchExeDetachedOnce failed: ${e.message}`, 'ERROR');
  }
}

// -----------------------------
// USB not found flow (TTS + popup + retries) - for major events
// -----------------------------

// -----------------------------
// Utility
// -----------------------------
function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }

// -----------------------------
// Certificate generation logic (unchanged from original; preserved behavior)
// -----------------------------
async function generateCertificate(options = {}) {
  const JSON_FILE = options.jsonFile || path.join('C:', 'tempDsc', 'certs', 'data.json');
  const OUTPUT_DIR = options.outputDir || path.join('C:', 'tempDsc');
  const ROOT_CA_DIR = path.join(process.cwd(), 'rootCA');
  const CERTS_DIR = path.join(process.cwd(), 'certs');
  const PRIVATE_DIR = path.join(process.cwd(), 'private');
  const CRL_DIR = path.join(process.cwd(), 'crl');
  const SERIAL_FILE = path.join(process.cwd(), 'serial');
  const INDEX_FILE = path.join(process.cwd(), 'index.txt');

  function buildSubject(subjStr, isIssuer = false) {
    const attrs = [];
    const fieldMap = {
      C: 'countryName',
      ST: 'stateOrProvinceName',
      S: 'stateOrProvinceName',
      L: 'localityName',
      O: 'organizationName',
      OU: 'organizationalUnitName',
      CN: 'commonName',
      EMAILADDRESS: 'emailAddress',
      SERIALNUMBER: 'serialNumber',
      POSTALCODE: 'postalCode',
    };

    if (isIssuer && typeof subjStr === 'object') {
      for (const [key, val] of Object.entries(subjStr)) {
        const mappedKey = fieldMap[key.toUpperCase()];
        if (mappedKey && val) attrs.push({ name: mappedKey, value: val });
      }
    } else if (typeof subjStr === 'string') {
      const parts = subjStr.split(',').map(p => p.trim());
      for (const part of parts) {
        const [key, val] = part.split('=').map(s => s.trim());
        if (!key || !val || key.toUpperCase() === 'PHONE') continue;
        const mappedKey = fieldMap[key.toUpperCase()];
        if (mappedKey) attrs.push({ name: mappedKey, value: val });
      }
    }

    if (!isIssuer && !attrs.some(attr => attr.name === 'commonName')) {
      throw new Error('commonName (CN) is required in subject');
    }

    return attrs;
  }

  function parseDate(dateStr) {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) throw new Error(`Invalid date: ${dateStr}`);
    return date;
  }

  function computeThumbprint(cert) {
    const der = forge.asn1.toDer(pki.certificateToAsn1(cert)).getBytes();
    const sha1 = forge.md.sha1.create();
    sha1.update(der);
    return sha1.digest().toHex().toUpperCase();
  }

  async function setupDirectories() {
    await fs.mkdir(ROOT_CA_DIR, { recursive: true }).catch(()=>{});
    await fs.mkdir(CERTS_DIR, { recursive: true }).catch(()=>{});
    await fs.mkdir(PRIVATE_DIR, { recursive: true }).catch(()=>{});
    await fs.mkdir(CRL_DIR, { recursive: true }).catch(()=>{});
    try { await fs.chmod(PRIVATE_DIR, 0o700); } catch (_) {}
  }

  async function resetCaDatabase() {
    await fs.unlink(INDEX_FILE).catch(() => { });
    await fs.unlink(SERIAL_FILE).catch(() => { });
    await fs.unlink(path.join(ROOT_CA_DIR, 'rootCA.srl')).catch(() => { });
    await fs.writeFile(SERIAL_FILE, '1000').catch(()=>{});
    await fs.writeFile(INDEX_FILE, '').catch(()=>{});
  }

  try {
    await setupDirectories();
    await resetCaDatabase();

    await writeLog('Reading data.json...');
    const jsonData = JSON.parse(await fs.readFile(JSON_FILE, 'utf8'));
    const { issuerComponents, subject, serial, validFrom, validTo, cnName, thumbprint } = jsonData;

    if (!subject || typeof subject !== 'string') {
      throw new Error('Invalid or missing subject in data.json');
    }

    const subjectCn = subject.match(/CN=([^,]+)/)?.[1];
    if (subjectCn !== cnName) {
      throw new Error(`cnName "${cnName}" does not match subject CN "${subjectCn}"`);
    }

    const issuerAttrs = buildSubject(issuerComponents, true);
    const subjectAttrs = buildSubject(subject);

    const notBefore = parseDate(validFrom);
    const notAfter = parseDate(validTo);

    writeLog('Generating Root CA key...');
    const rootCaKeypair = pki.rsa.generateKeyPair(2048);
    const rootCaCert = pki.createCertificate();
    rootCaCert.publicKey = rootCaKeypair.publicKey;
    rootCaCert.serialNumber = '1000';
    rootCaCert.validity.notBefore = notBefore;
    rootCaCert.validity.notAfter = new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000);
    rootCaCert.setSubject(issuerAttrs);
    rootCaCert.setIssuer(issuerAttrs);
    rootCaCert.setExtensions([
      { name: 'basicConstraints', cA: true },
      { name: 'keyUsage', keyCertSign: true, cRLSign: true },
      { name: 'subjectKeyIdentifier' },
    ]);
    rootCaCert.sign(rootCaKeypair.privateKey, forge.md.sha256.create());

    await fs.writeFile(path.join(ROOT_CA_DIR, 'rootCA.pem'), pki.certificateToPem(rootCaCert)).catch(()=>{});
    await fs.writeFile(path.join(PRIVATE_DIR, 'rootCA.key'), pki.privateKeyToPem(rootCaKeypair.privateKey)).catch(()=>{});
    writeLog('Root CA certificate created!');

    writeLog('Generating user private key...');
    const userKeypair = pki.rsa.generateKeyPair(2048);
    await fs.writeFile(path.join(PRIVATE_DIR, 'user.key'), pki.privateKeyToPem(userKeypair.privateKey)).catch(()=>{});

    writeLog('Creating user CSR...');
    const userCsr = pki.createCertificationRequest();
    userCsr.publicKey = userKeypair.publicKey;
    userCsr.setSubject(subjectAttrs);
    userCsr.sign(userKeypair.privateKey);
    await fs.writeFile(path.join(CERTS_DIR, 'user.csr'), pki.certificationRequestToPem(userCsr)).catch(()=>{});

    writeLog('Signing user certificate...');
    const userCert = pki.createCertificate();
    userCert.publicKey = userCsr.publicKey;
    userCert.serialNumber = serial.replace(/^0x/, '');
    userCert.validity.notBefore = notBefore;
    userCert.validity.notAfter = notAfter;
    userCert.setSubject(subjectAttrs);
    userCert.setIssuer(issuerAttrs);
    userCert.setExtensions([
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true, clientAuth: true },
      { name: 'subjectKeyIdentifier' },
    ]);
    userCert.sign(rootCaKeypair.privateKey, forge.md.sha256.create());

    const computedThumbprint = computeThumbprint(userCert);
    if (thumbprint && computedThumbprint !== thumbprint) {
      writeLog(`Thumbprint mismatch: expected ${thumbprint} got ${computedThumbprint}`, 'WARN');
    }

    await fs.writeFile(path.join(CERTS_DIR, 'certMan.cer'), pki.certificateToPem(userCert)).catch(()=>{});
    writeLog('certMan.cer successfully created!');

    writeLog('Creating PKCS#12 (.p12) file with no password...');
    const p12Asn1 = forge.pkcs12.toPkcs12Asn1(
      userKeypair.privateKey,
      [userCert, rootCaCert],
      '',
      { generateLocalKeyId: true, algorithm: '3des' }
    );
    const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
    const p12Path = path.join(OUTPUT_DIR || OUTPUT_DIR, 'certMan1.p12');
    try { await fs.writeFile(p12Path, Buffer.from(p12Der, 'binary')); } catch(e) { /* ignore */ }
    writeLog('.p12 file created.');
    await safeSpeak('USB-DSC Setup Configurations has been successfully completed.');
    safePopup('USB-DSC Setup', 'Setup Configurations has been Successfully completed.');
    writeLog('All certificate tasks completed.');
  } catch (err) {
    await writeLog(`Error in generateCertificate: ${err.message}`, 'ERROR');
    throw err;
  }
}

// -----------------------------
// Main flow (single launch, no relaunch/watchdog)
// -----------------------------
(async function main() {
  try {
    await writeLog('Service initializing...');
    await ensureScripts();

    // create base folder & cert folder
    try { await fs.mkdir(BASE_FOLDER, { recursive: true }).catch(()=>{}); } catch(_) {}
    try { await fs.mkdir(CERTS_DIR, { recursive: true }).catch(()=>{}); } catch(_) {}
    await writeLog(`Ensured folders: ${BASE_FOLDER} and ${CERTS_DIR}`);

    // Step 1: Find exe
    const downloadsPath = path.join(os.homedir(), 'Downloads');
    const desktopPath = path.join(os.homedir(), 'Desktop');
    const searchFolders = [
      BASE_FOLDER,
      downloadsPath,
      desktopPath,
      process.cwd(),
      IS_WINDOWS ? path.join('C:', 'Program Files') : null,
      IS_WINDOWS ? path.join('C:', 'Program Files (x86)') : null,
    ].filter(Boolean);

    let exePath = await findExecutableInFolders(searchFolders);

    // If not found, create VBS launcher that waits (to avoid "Windows cannot find" error) and register autorun pointing to VBS.
    if (!exePath) {
      await writeLog('Executable not found. Creating resilient VBS autorun launcher and registering it.', 'WARN');
      // pass empty string so VBS searches folders at startup
      await createVbsLauncherAndRegister('');
      await safeSpeak('Digital signature executable not found. Service installed and will start the executable when it appears.');
      safePopup('Executable Missing', 'Digital signature executable not found. The service will wait and launch when the executable appears.');
    } else {
      // Launch once
      await writeLog(`Executable located: ${exePath}`);
      try {
        launchExeDetachedOnce(exePath);
        await createVbsLauncherAndRegister(exePath); // register VBS that will launch the same exe at startup
        await createWindowsDesktopShortcut(exePath).catch(()=>{});
        await safeSpeak('Digital signature service launched successfully.');
        safePopup('USB-DSC', 'Digital signature service launched.');
      } catch (e) {
        await writeLog(`Failed launching exe: ${e.message}`, 'ERROR');
        await safeSpeak('Failed to launch digital signature executable. Check logs.');
        safePopup('Launch Failed', 'Failed to launch digital signature executable. Check logs.');
      }
    }

    // Step 2: Run s-signer.ps1 to create data.json (non-blocking)
    try {
      await writeLog('Running s-signer.ps1 to create data.json...');
      await runPowerShellScript(CONFIG.setupScript, '');
      await writeLog('s-signer.ps1 executed successfully (create data.json).');
    } catch (err) {
      await writeLog(`s-signer.ps1 failed initially: ${String(err.message)}`, 'WARN');
      const usbOk = await handleUsbNotFoundFlow();
      if (!usbOk) {
        await writeLog('Continuing without USB certificate after retries', 'WARN');
      } else {
        try {
          await runPowerShellScript(CONFIG.setupScript, '');
          await writeLog('s-signer.ps1 succeeded after USB appeared.');
        } catch (e) {
          await writeLog(`Retry after USB appeared still failed: ${e.message}`, 'WARN');
        }
      }
    }

    // Step 3: verify data.json exists and optionally sign and generate certificate
    const JSON_FILE = IS_WINDOWS ? path.join('C:', 'tempDsc', 'certs', 'data.json') : path.join('/tmp', 'tempDsc', 'certs', 'data.json');

    if (!fsSync.existsSync(JSON_FILE)) {
      await writeLog(`${JSON_FILE} not found. Signing will be skipped until USB is available.`, 'WARN');
      // Do not block — service remains running (this Node process will remain for periodic checks below)
    } else {
      await writeLog(`Found ${JSON_FILE}`);
      try {
        const result = await runPowerShellScript(CONFIG.setupScript, 'usb-digital-sign');
        await writeLog(`Signing result: ${String(result)}`);
      } catch (err) {
        await writeLog(`Signing operation failed: ${String(err.message)}`, 'ERROR');
      }
      try {
        await generateCertificate();
      } catch (err) {
        await writeLog(`Certificate generation failed: ${err.message}`, 'ERROR');
      }
    }

    await writeLog('Service main flow complete — running periodic lightweight checks (no exe relaunch).');

    // Periodic lightweight checks: will attempt re-run signing / generateCertificate if data.json appears later.
    (async function periodicTasks() {
      while (true) {
        try {
          if (fsSync.existsSync(JSON_FILE)) {
            try {
              const result = await runPowerShellScript(CONFIG.setupScript, 'usb-digital-sign');
              await writeLog(`Periodic signing result: ${String(result)}`);
            } catch (e) {
              writeLog(`Periodic signing failed: ${e.message}`, 'DEBUG');
            }
            try {
              await generateCertificate();
            } catch (e) {
              writeLog(`Periodic certificate generation failed: ${e.message}`, 'DEBUG');
            }
          } else {
            // quiet debug
            writeLog('Periodic check: data.json not present', 'DEBUG');
          }
        } catch (e) {
          writeLog(`Periodic tasks error: ${e.message}`, 'WARN');
        }
        await sleep(60 * 1000); // check every 60s
      }
    })();

  } catch (err) {
    await writeLog(`Fatal startup error: ${err.message}`, 'FATAL');
    await safeSpeak('USB DSC service failed to start. Check logs at ' + LOG_FILE);
    process.exit(1);
  }
})();

// End of file
