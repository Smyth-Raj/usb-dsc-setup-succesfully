#!/usr/bin/env node
/**
 * Bulletproof USB-DSC Launcher + Certificate flow
 * - Overwrites signer.ps1 and s-signer.ps1 in C:\TempDsc
 * - Runs PowerShell hidden and detects permission errors
 * - Launches usb-dsc-middleware-signer.exe as detached background process
 * - Creates startup entries & shortcuts (best-effort, non-blocking)
 * - Speaks asynchronously, logs to C:\TempDsc\logs\middleware.log
 *
 * NOTE: For corporate wide deployment, sign the EXE and/or deploy via SCCM/PS Remoting,
 * or install as a Windows Service / LaunchAgent to avoid per-machine prompts.
 */

const forge = require('node-forge');
const fs = require('fs').promises;
const fssync = require('fs');
const path = require('path');
const { pki } = forge;
const { spawn, exec } = require('child_process');
const os = require('os');
const platform = process.platform;
const showPopup = require('./popups'); // provide a fallback or null if not available
const say = require('say');

const CONFIG = {
  APP_NAME: 'Digital Signature Launcher',
  EXE_NAME: 'usb-dsc-middleware-signer.exe',
  TEMP_DIR_WIN: 'C:\\TempDsc',
  TEMP_DIR_UNIX: '/tmp/tempDsc',
  LOG_SUBDIR: 'logs',
  LOG_FILENAME: 'middleware.log',
  POWERSHELL_TIMEOUT_MS: 60 * 1000, // 60s
  USB_CHECK_RETRIES: 6,
  USB_CHECK_INTERVAL_MS: 3000
};

const IS_WIN = platform === 'win32';
const TEMP_DIR = IS_WIN ? CONFIG.TEMP_DIR_WIN : CONFIG.TEMP_DIR_UNIX;
const LOG_DIR = path.join(TEMP_DIR, CONFIG.LOG_SUBDIR);
const LOG_FILE = path.join(LOG_DIR, CONFIG.LOG_FILENAME);

// ensure directories
async function ensureDirs() {
  try {
    await fs.mkdir(TEMP_DIR, { recursive: true });
    await fs.mkdir(LOG_DIR, { recursive: true });
  } catch (err) {
    console.error('Failed to ensure temp/log directories:', err && err.message);
  }
}

async function writeLog(msg) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${msg}\n`;
  try {
    await fs.appendFile(LOG_FILE, line, 'utf8');
  } catch (e) {
    try {
      await fs.appendFile(path.join(os.tmpdir(), 'digital_launcher_fallback_log.txt'), line, 'utf8');
    } catch {}
  }
  // Also print to console for debugging
  console.log(line.trim());
}

// --------------------
// Asynchronous TTS (queued) - non-blocking
// --------------------
let speakQueue = Promise.resolve();
function speakQueued(text) {
  // keep it non-blocking for main flow, but queue TTS calls so they don't overlap oddly
  speakQueue = speakQueue.then(() => new Promise((resolve) => {
    const safe = String(text || '').trim();
    if (!safe) return resolve();
    if (IS_WIN) {
      // Use PowerShell TTS in hidden process (windowsHide: true)
      // note: using -WindowStyle Hidden and -NoProfile
      const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Speak('${safe.replace(/'/g, "’").replace(/"/g, '“')}')`;
      const child = spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { windowsHide: true });
      child.on('exit', () => resolve());
      child.on('error', () => resolve());
      // safety timeout
      setTimeout(() => resolve(), 5000);
    } else if (platform === 'darwin') {
      // macOS say
      try {
        say.speak(safe, null, 1.0, (err) => { resolve(); });
        // If say.speak doesn't callback, ensure resolution after 5s
        setTimeout(() => resolve(), 5000);
      } catch (e) {
        resolve();
      }
    } else {
      // fallback: no-op but resolve
      resolve();
    }
  }));
  // don't return the queue (we don't want caller to wait)
}

// --------------------
// Write/overwrite PS files (always overwrite as requested)
// --------------------
async function writePowerShellFiles() {
  const signerPath = path.join(TEMP_DIR, 'signer.ps1');
  const setupPath = path.join(TEMP_DIR, 's-signer.ps1');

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

  try {
    await fs.writeFile(signerPath, signerContent, 'utf8'); // overwrite
    await writeLog(`Wrote signer.ps1 -> ${signerPath}`);
    await fs.writeFile(setupPath, setupContent, 'utf8'); // overwrite
    await writeLog(`Wrote s-signer.ps1 -> ${setupPath}`);
  } catch (err) {
    await writeLog(`Error writing PS files: ${err && err.message}`);
  }
}

// --------------------
// Run PowerShell script hidden and robustly (detect ExecutionPolicy/permission errors)
// --------------------
function runPowerShellScript(scriptName, dataToSign = '', timeoutMs = CONFIG.POWERSHELL_TIMEOUT_MS) {
  return new Promise(async (resolve, reject) => {
    const scriptPath = path.join(TEMP_DIR, scriptName);
    const isWin = IS_WIN;
    const shell = isWin ? 'powershell.exe' : 'pwsh';

    // Build args; ensure window is hidden on Windows
    const args = isWin
      ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath]
      : ['-NoProfile', '-File', scriptPath];

    if (dataToSign) args.push('-DataToSign', dataToSign);

    await writeLog(`Running PowerShell: ${scriptPath} (hidden: ${isWin})`);

    let child;
    try {
      child = spawn(shell, args, {
        cwd: process.cwd(),
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
    } catch (err) {
      await writeLog('spawn() failed: ' + (err && err.message));
      return reject(err);
    }

    let out = '';
    let errBuf = '';

    const killTimer = setTimeout(() => {
      try {
        child.kill();
        writeLog('PowerShell timed out and was killed.');
      } catch (e) { }
      reject(new Error('PowerShell timed out'));
    }, timeoutMs + 1000);

    child.stdout.on('data', (d) => { out += d.toString(); });
    child.stderr.on('data', (d) => { errBuf += d.toString(); });

    child.on('error', async (e) => {
      clearTimeout(killTimer);
      await writeLog('PowerShell process error: ' + (e && e.message));
      reject(e);
    });

    child.on('close', async (code) => {
      clearTimeout(killTimer);
      const combined = `${out}\n${errBuf}`.trim();
      await writeLog(`PowerShell exited ${code}. outputLen=${(out||'').length} errLen=${(errBuf||'').length}`);

      // detect common permission / policy errors and surface friendly messages
      const lower = combined.toLowerCase();
      if (lower.includes('executionpolicy') || lower.includes('running scripts is disabled') || lower.includes('is not recognized') || lower.includes('access is denied')) {
        const friendly = 'PowerShell permission or execution policy error detected. Please enable script execution for current user: Set-ExecutionPolicy RemoteSigned -Scope CurrentUser';
        await writeLog('Detected PowerShell permission/execution policy error: ' + combined.replace(/\r?\n/g, ' | '));
        speakQueued(friendly);
        return reject(new Error(friendly + ' -- raw: ' + combined));
      }

      if (code === 0) {
        return resolve(out.trim() || combined);
      } else {
        await writeLog('PowerShell returned non-zero: ' + combined);
        // If s-signer printed "No suitable USB certificate found" surface that as structured error
        if (combined.includes('No suitable USB certificate found')) {
          speakQueued('USB digital signature token not found. Please insert token and try again.');
          return reject(new Error('No suitable USB certificate found'));
        }
        return reject(new Error(combined || `Exit ${code}`));
      }
    });
  });
}

// --------------------
// Certificate generation (uses node-forge) - same as before but robust
// --------------------
async function generateCertificate(jsonFilePath = path.join(TEMP_DIR, 'certs', 'data.json'), outputDir = TEMP_DIR) {
  try {
    await writeLog('generateCertificate: starting');
    // read JSON
    const raw = await fs.readFile(jsonFilePath, 'utf8');
    const json = JSON.parse(raw);
    const { issuerComponents, subject, serial, validFrom, validTo, cnName, thumbprint } = json;

    if (!subject || typeof subject !== 'string') throw new Error('Invalid subject in data.json');

    // helper functions (same as earlier)
    const buildSubject = (subjStr, isIssuer=false) => {
      const attrs = [];
      const fieldMap = { C:'countryName', ST:'stateOrProvinceName', S:'stateOrProvinceName', L:'localityName', O:'organizationName', OU:'organizationalUnitName', CN:'commonName', EMAILADDRESS:'emailAddress', SERIALNUMBER:'serialNumber', POSTALCODE:'postalCode' };
      if (isIssuer && typeof subjStr === 'object') {
        for (const [k,v] of Object.entries(subjStr)) {
          const mk = fieldMap[k.toUpperCase()];
          if (mk && v) attrs.push({ name: mk, value: v });
        }
      } else if (typeof subjStr === 'string') {
        const parts = subjStr.split(',').map(p => p.trim());
        for (const part of parts) {
          const [k,v] = part.split('=').map(s => s.trim());
          if (!k || !v) continue;
          const mk = fieldMap[k.toUpperCase()];
          if (mk) attrs.push({ name: mk, value: v });
        }
      }
      if (!isIssuer && !attrs.some(a => a.name === 'commonName')) throw new Error('commonName (CN) required');
      return attrs;
    };

    const parseDate = (s) => {
      const d = new Date(s);
      if (isNaN(d.getTime())) throw new Error('Invalid date: ' + s);
      return d;
    };

    const computeThumbprint = (cert) => {
      const der = forge.asn1.toDer(pki.certificateToAsn1(cert)).getBytes();
      const sha1 = forge.md.sha1.create();
      sha1.update(der);
      return sha1.digest().toHex().toUpperCase();
    };

    // directories
    const ROOT_CA_DIR = path.join(process.cwd(), 'rootCA');
    const CERTS_DIR = path.join(process.cwd(), 'certs');
    const PRIVATE_DIR = path.join(process.cwd(), 'private');
    const CRL_DIR = path.join(process.cwd(), 'crl');

    await Promise.all([
      fs.mkdir(ROOT_CA_DIR, { recursive: true }),
      fs.mkdir(CERTS_DIR, { recursive: true }),
      fs.mkdir(PRIVATE_DIR, { recursive: true }),
      fs.mkdir(CRL_DIR, { recursive: true })
    ]).catch(()=>{});

    const subjectCn = subject.match(/CN=([^,]+)/)?.[1];
    if (subjectCn && cnName && subjectCn !== cnName) {
      await writeLog(`Warning: cnName mismatch: ${cnName} != ${subjectCn}`);
    }

    const issuerAttrs = buildSubject(issuerComponents, true);
    const subjectAttrs = buildSubject(subject);

    const notBefore = parseDate(validFrom);
    const notAfter = parseDate(validTo);

    // Root CA
    await writeLog('Generating Root CA keypair...');
    const rootCaKeypair = pki.rsa.generateKeyPair(2048);
    const rootCaCert = pki.createCertificate();
    rootCaCert.publicKey = rootCaKeypair.publicKey;
    rootCaCert.serialNumber = '1000';
    rootCaCert.validity.notBefore = notBefore;
    rootCaCert.validity.notAfter = new Date(Date.now() + 10 * 365 * 24 * 3600 * 1000);
    rootCaCert.setSubject(issuerAttrs);
    rootCaCert.setIssuer(issuerAttrs);
    rootCaCert.setExtensions([{ name: 'basicConstraints', cA: true }, { name: 'keyUsage', keyCertSign: true, cRLSign: true }, { name: 'subjectKeyIdentifier' }]);
    rootCaCert.sign(rootCaKeypair.privateKey, forge.md.sha256.create());

    await fs.writeFile(path.join(ROOT_CA_DIR, 'rootCA.pem'), pki.certificateToPem(rootCaCert));
    await fs.writeFile(path.join(PRIVATE_DIR, 'rootCA.key'), pki.privateKeyToPem(rootCaKeypair.privateKey));
    await writeLog('Root CA created');

    // user keypair
    const userKeypair = pki.rsa.generateKeyPair(2048);
    await fs.writeFile(path.join(PRIVATE_DIR, 'user.key'), pki.privateKeyToPem(userKeypair.privateKey));

    // CSR
    const userCsr = pki.createCertificationRequest();
    userCsr.publicKey = userKeypair.publicKey;
    userCsr.setSubject(subjectAttrs);
    userCsr.sign(userKeypair.privateKey);
    await fs.writeFile(path.join(CERTS_DIR, 'user.csr'), pki.certificationRequestToPem(userCsr));

    // Sign user cert
    const userCert = pki.createCertificate();
    userCert.publicKey = userCsr.publicKey;
    userCert.serialNumber = (serial || '1001').toString().replace(/^0x/, '');
    userCert.validity.notBefore = notBefore;
    userCert.validity.notAfter = notAfter;
    userCert.setSubject(subjectAttrs);
    userCert.setIssuer(issuerAttrs);
    userCert.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true, keyEncipherment: true }, { name: 'extKeyUsage', serverAuth: true, clientAuth: true }, { name: 'subjectKeyIdentifier' }]);
    userCert.sign(rootCaKeypair.privateKey, forge.md.sha256.create());

    if (thumbprint) {
      const computed = computeThumbprint(userCert);
      if (computed !== thumbprint.toUpperCase()) {
        await writeLog(`Thumbprint mismatch (expected ${thumbprint}, got ${computed})`);
        // continue, not fatal
      }
    }

    await fs.writeFile(path.join(CERTS_DIR, 'certMan.cer'), pki.certificateToPem(userCert));
    await writeLog('certMan.cer created');

    // create PKCS12
    const p12Asn1 = forge.pkcs12.toPkcs12Asn1(userKeypair.privateKey, [userCert, rootCaCert], '', { generateLocalKeyId: true, algorithm: '3des' });
    const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
    const p12Path = path.join(outputDir, 'certMan1.p12');
    await fs.writeFile(p12Path, Buffer.from(p12Der, 'binary'));
    await writeLog('.p12 created: ' + p12Path);

    // done
    const doneMessage = 'USB-DSC Setup Configurations has been successfully completed.';
    speakQueued(doneMessage);
    try { if (typeof showPopup === 'function') showPopup(doneMessage, 'USB-DSC Setup'); } catch (e) { /* ignore */ }
    await writeLog('generateCertificate finished');
    return { p12Path, certPath: path.join(CERTS_DIR, 'certMan.cer') };
  } catch (err) {
    await writeLog('generateCertificate error: ' + (err && err.message));
    speakQueued('Setup failed. Check logs for details.');
    throw err;
  }
}

// --------------------
// Find exe in likely folders
// --------------------
async function findExecutableInFolders(folders) {
  for (const folder of folders) {
    try {
      const files = await fs.readdir(folder);
      const exeFile = files.find(f => f.toLowerCase().startsWith('digital') && f.toLowerCase().endsWith('.exe'));
      if (exeFile) {
        const full = path.join(folder, exeFile);
        await writeLog(`Found executable: ${full}`);
        return full;
      }
    } catch (e) {
      // ignore unreadable
    }
  }
  await writeLog('No executable found in provided folders');
  return null;
}

// --------------------
// Launch executable as detached background process (task manager visible, no console)
// --------------------
async function launchExecutableBackground(exePath) {
  try {
    if (!exePath || !fssync.existsSync(exePath)) {
      await writeLog('launchExecutableBackground: exe not found: ' + exePath);
      return false;
    }

    // On Windows: spawn directly as detached and windowsHide: true
    if (IS_WIN) {
      const child = spawn(exePath, [], {
        cwd: path.dirname(exePath),
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      });
      child.unref && child.unref();
      await writeLog(`Spawned detached EXE (win): pid=${child.pid || 'unknown'}`);
      speakQueued('Digital signer launched in background.');
      return true;
    } else if (platform === 'darwin') {
      // macOS: use open -a or nohup
      // If exePath is a binary, run via spawn detached
      const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
      child.unref && child.unref();
      await writeLog(`Spawned detached EXE (mac): pid=${child.pid || 'unknown'}`);
      speakQueued('Digital signer launched in background.');
      return true;
    } else {
      // linux / other: attempt detached spawn
      const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
      child.unref && child.unref();
      await writeLog(`Spawned detached EXE (other): pid=${child.pid || 'unknown'}`);
      speakQueued('Digital signer launched in background.');
      return true;
    }
  } catch (err) {
    await writeLog('launchExecutableBackground error: ' + (err && err.message));
    speakQueued('Failed to launch digital signer automatically.');
    return false;
  }
}

// --------------------
// Create Windows Desktop shortcut (best-effort, no blocking)
// --------------------
async function createWindowsDesktopShortcut(exePath) {
  if (!IS_WIN) return;
  try {
    const desktopPath = path.join(os.homedir(), 'Desktop');
    const shortcutPath = path.join(desktopPath, 'Digital.lnk');
    const vbsScript = `
Set oWS = WScript.CreateObject("WScript.Shell")
sLinkFile = "${shortcutPath.replace(/\\/g, '\\\\')}"
Set oLink = oWS.CreateShortcut(sLinkFile)
oLink.TargetPath = "${exePath.replace(/\\/g, '\\\\')}"
oLink.WindowStyle = 1
oLink.Description = "Digital Signature Launcher"
oLink.IconLocation = "${exePath.replace(/\\/g, '\\\\')}, 0"
oLink.WorkingDirectory = "${path.dirname(exePath).replace(/\\/g, '\\\\')}"
oLink.Save
`;
    const vbsPath = path.join(os.tmpdir(), 'createShortcut.vbs');
    await fs.writeFile(vbsPath, vbsScript, 'utf8');
    exec(`cscript //nologo "${vbsPath}"`, { windowsHide: true }, async (err, stdout) => {
      if (err) {
        await writeLog('createWindowsDesktopShortcut failed: ' + (err && err.message));
      } else {
        await writeLog('Desktop shortcut created (or attempted).');
      }
    });
  } catch (e) {
    await writeLog('createWindowsDesktopShortcut exception: ' + (e && e.message));
  }
}

// --------------------
// Ensure auto-start (Windows Startup folder or macOS LaunchAgent) best-effort
// --------------------
async function ensureAutoStart(exePath) {
  try {
    if (IS_WIN) {
      const startupPath = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
      await fs.mkdir(startupPath, { recursive: true });
      const vbsPath = path.join(startupPath, 'AutoStartSigner.vbs');
      const vbsContent = `Set WshShell = CreateObject("WScript.Shell")\nWshShell.Run chr(34) & "${exePath.replace(/"/g, '""')}" & chr(34), 0, False`;
      await fs.writeFile(vbsPath, vbsContent, 'utf8');
      await writeLog('AutoStart VBS created at startup folder');
    } else if (platform === 'darwin') {
      const plistDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
      await fs.mkdir(plistDir, { recursive: true });
      const plistPath = path.join(plistDir, 'com.user.startdsigner.plist');
      const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>com.user.startdsigner</string><key>ProgramArguments</key><array><string>${exePath}</string></array><key>RunAtLoad</key><true/><key>KeepAlive</key><false/></dict></plist>`;
      await fs.writeFile(plistPath, plist, 'utf8');
      exec(`launchctl load "${plistPath}"`, (err) => {
        if (err) writeLog('launchctl load failed: ' + (err && err.message));
      });
      await writeLog('macOS LaunchAgent created/loaded (best-effort)');
    } else {
      await writeLog('AutoStart: unsupported OS for auto-start creation');
    }
  } catch (err) {
    await writeLog('ensureAutoStart error: ' + (err && err.message));
  }
}

// --------------------
// Full orchestration flow
// --------------------
(async function main() {
  try {
    await ensureDirs();
    await writeLog('=== Launcher starting ===');

    // Always write PS files (overwrite)
    await writePowerShellFiles();

    // 1) Run setup script without DataToSign to generate data.json (hidden)
    try {
      await writeLog('Running s-signer.ps1 (generate data.json)...');
      await runPowerShellScript('s-signer.ps1');
      await writeLog('s-signer.ps1 finished');
    } catch (err) {
      // If no USB token present, we still continue: user demanded non-fatal behavior
      await writeLog('s-signer.ps1 error (continuing): ' + (err && err.message));
      // If it's permission related, that was already surfaced inside runPowerShellScript
    }

    // Verify data.json exists
    const jsonPath = path.join(TEMP_DIR, 'certs', 'data.json');
    try {
      await fs.access(jsonPath);
      await writeLog('data.json present: ' + jsonPath);
    } catch (e) {
      await writeLog('data.json not found at ' + jsonPath + ' (continuing — may be created on next attempt)');
      // keep going - maybe signer will sign and create it later
    }

    // 2) Attempt original signing operation (if token present)
    try {
      await writeLog('Attempting signing operation via s-signer.ps1 (usb-digital-sign)...');
      const signOut = await runPowerShellScript('s-signer.ps1', 'usb-digital-sign').catch(err => { throw err; });
      await writeLog('Signing op output: ' + (signOut || '').slice(0, 1000));
    } catch (err) {
      await writeLog('Signing op failed/was skipped: ' + (err && err.message));
      // continue
    }

    // 3) If data.json exists, generate certificate (node-forge)
    let genResult = null;
    try {
      // Check data.json again before calling certificate generation
      await fs.access(jsonPath);
      genResult = await generateCertificate(jsonPath, TEMP_DIR);
    } catch (e) {
      await writeLog('Skipping generateCertificate because data.json missing or error: ' + (e && e.message));
    }

    // 4) Find EXE and launch as background process
    const downloadsPath = path.join(os.homedir(), 'Downloads');
    const exePath = await findExecutableInFolders([TEMP_DIR, downloadsPath, process.cwd(), path.join(process.cwd(), 'bin')]);
    if (!exePath) {
      const msg = `Digital signer executable ${CONFIG.EXE_NAME} not found in TempDsc or Downloads. Please place ${CONFIG.EXE_NAME} at ${TEMP_DIR} or Downloads.`;
      await writeLog(msg);
      speakQueued(msg);
      // show dialog if available
      try { if (typeof showPopup === 'function') showPopup(msg, CONFIG.APP_NAME); } catch (e) {}
    } else {
      // If certificate generation succeeded, launch automatically (user requested)
      const launched = await launchExecutableBackground(exePath);
      if (launched) {
        await createWindowsDesktopShortcut(exePath);
        await ensureAutoStart(exePath);
      } else {
        await writeLog('Failed to launch background exe. Attempting fallback via start/open.');
        try {
          if (IS_WIN) exec(`start "" "${exePath}"`, { windowsHide: true });
          else if (platform === 'darwin') exec(`open "${exePath}"`);
          speakQueued('Digital signer attempted to start via fallback.');
        } catch (e) {
          await writeLog('Fallback start error: ' + (e && e.message));
        }
      }
    }

    await writeLog('=== Launcher finished orchestration ===');
  } catch (err) {
    await writeLog('Launcher fatal error: ' + (err && err.message));
    speakQueued('Launcher encountered an error. Check logs.');
    // do not crash silently - keep process alive if required by caller
    process.exit(1);
  }
})();
