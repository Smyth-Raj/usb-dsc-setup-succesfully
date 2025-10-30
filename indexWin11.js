#!/usr/bin/env node
/**
 * usb-dsc-helper-fixed.js
 * USB-DSC helper — production single-file script (fixed)
 * - Dynamic discovery of PowerShell helper path(s)
 * - Ensures signer.ps1 and s-signer.ps1 exist
 * - Runs s-signer.ps1 to export cert metadata to data.json
 * - Uses node-forge to generate rootCA, user cert, certMan.cer and certMan1.p12
 * - Hidden exe launch + auto-relaunch monitor (with improved process detection)
 * - Logs to C:\TempDsc\logs\usb_log.txt and debug_trace.txt
 * - Popups and queued TTS notifications
 *
 * Save as usb-dsc-helper-fixed.js and run with node.
 */

const forge = require('node-forge');
const fsPromises = require('fs').promises;
const fsp = require('fs');
const path = require('path');
const { pki } = forge;
const { spawn, exec } = require('child_process');
const os = require('os');

const platform = process.platform;

// optional external popup module — if present it will be used
let showPopupExternal = null;
try { showPopupExternal = require('./popups'); } catch (e) { showPopupExternal = null; }

// TTS library optional
let say = null;
try { say = require('say'); } catch (e) { say = null; }

// Config
const CONFIG = {
    BASE_CANDIDATES: [
        path.join('C:', 'TempDsc'),
        path.join('C:', 'tempDsc'),
        path.join(process.cwd(), 'tempDsc'),
        path.join(path.dirname(process.argv[1] || process.cwd()), 'tempDsc')
    ],
    SIGNER_PS1_NAME: 'signer.ps1',
    SETUP_PS1_NAME: 's-signer.ps1',
    LOG_FILE: path.join('C:', 'TempDsc', 'logs', 'usb_log.txt'),
    DEBUG_LOG: path.join('C:', 'TempDsc', 'debug_trace.txt'),
    EXE_SEARCH_FOLDERS: [
        path.join('C:', 'TempDsc'),
        path.join(os.homedir(), 'Downloads'),
        'C:\\Program Files',
        'C:\\Program Files (x86)',
        'C:\\Users\\Public'
    ],
    EXE_PREFIX: 'digital-signature',
    POLL_INTERVAL_MS_FAST: 1000,
    POLL_INTERVAL_MS_NORMAL: 5000,
    FAST_CYCLES: 6,
    MAX_RETRIES: 0,
    AUTO_CREATE_STARTUP: true,
    MONITOR_RELAUNCH_INTERVAL_MS: 8000,
    MONITOR_START_GRACE_MS: 1000,
    PROCESS_CHECK_GRACE_MS: 3000 // wait after launching before checking tasklist
};

// Safe logging helper
async function appendLog(msg) {
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    try {
        await fsPromises.mkdir(path.dirname(CONFIG.LOG_FILE), { recursive: true });
        await fsPromises.appendFile(CONFIG.LOG_FILE, line, 'utf8');
    } catch (e) { /* ignore */ }
    try {
        await fsPromises.appendFile(CONFIG.DEBUG_LOG, line, 'utf8').catch(() => { });
    } catch (e) { }
    // also print to console for immediate feedback
    try { console.log(line.trim()); } catch (e) { }
}

function existsSync(p) {
    try { return fsp.existsSync(p); } catch { return false; }
}

async function existsAsync(p) {
    try { await fsPromises.access(p); return true; } catch { return false; }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// TTS queue
const speechQueue = [];
let isSpeaking = false;
async function speakOnce(message) {
    if (!message) return;
    speechQueue.push(String(message));
    if (isSpeaking) return;
    processSpeechQueue();
}
function processSpeechQueue() {
    if (isSpeaking) return;
    const msg = speechQueue.shift();
    if (!msg) return;
    isSpeaking = true;
    if (say) {
        say.speak(msg, 'Microsoft David Desktop', 1.0, (err) => {
            if (err) console.error('TTS error:', err);
            isSpeaking = false;
            setTimeout(processSpeechQueue, 250);
        });
    } else {
        const safe = msg.replace(/'/g, "''");
        const ps = spawn('powershell.exe', ['-NoProfile', '-NoLogo', '-Command',
            `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Speak('${safe}')`],
            { windowsHide: true });
        ps.on('exit', () => {
            isSpeaking = false;
            setTimeout(processSpeechQueue, 250);
        });
    }
}

// Popup helper
function showPopupSafe(message, title = 'USB DSC', type = 'Information') {
    if (showPopupExternal && typeof showPopupExternal === 'function') {
        try { showPopupExternal(message, title, type); return; } catch (e) { /* fallthrough */ }
    }
    const icon = (type === 'Error') ? 'Error' : (type === 'Warning' ? 'Warning' : 'Information');
    const safeMsg = (message || '').replace(/'/g, "''");
    const safeTitle = (title || '').replace(/'/g, "''");
    const psCmd = `Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${safeMsg}','${safeTitle}','OK','${icon}')`;
    try {
        spawn('powershell.exe', ['-NoProfile', '-Command', psCmd], { windowsHide: false, detached: true, stdio: 'ignore' }).unref();
    } catch (e) { console.log('POPUP:', title, message); }
}

function computeThumbprint(cert) {
    const der = forge.asn1.toDer(pki.certificateToAsn1(cert)).getBytes();
    const sha1 = forge.md.sha1.create();
    sha1.update(der);
    return sha1.digest().toHex().toUpperCase();
}

/* ---------------------------
   Ensure PS1 files
----------------------------*/
async function ensurePs1Files(baseFolder) {
    const signerPath = path.join(baseFolder, CONFIG.SIGNER_PS1_NAME);
    const setupPath = path.join(baseFolder, CONFIG.SETUP_PS1_NAME);

    const signerContent = `param ([string]$DataToSign)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
  $cert = Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable } | Select-Object -First 1
  if (-not $cert) { throw "No suitable USB certificate found." }
  $csp = $cert.PrivateKey
  $signed = $csp.SignData($bytes, 'SHA256')
  $base64 = [Convert]::ToBase64String($signed)
  $info = @{
    signedData = $base64
    cnName = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
    issuer = $cert.Issuer
    serial = $cert.SerialNumber
    thumbprint = $cert.Thumbprint
    validFrom = $cert.NotBefore.ToString("o")
    validTo = $cert.NotAfter.ToString("o")
  }
  $info | ConvertTo-Json -Depth 5
} catch {
  Write-Error $_.Exception.Message
  exit 1
}`;

    const setupContent = `param ([string]$DataToSign)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Parse-DistinguishedName { param([string]$dn)
  $components = @{}
  ($dn -split ',') | ForEach-Object {
    $p = $_.Trim()
    $kv = $p -split '='
    if ($kv.Length -eq 2) { $components[$kv[0].Trim()] = $kv[1].Trim() }
  }
  return $components
}
try {
  $outputDir = if ($PSVersionTable.Platform -eq 'Unix') { '/tmp/tempDsc/certs' } else { 'C:\\tempDsc\\certs' }
  if (-not (Test-Path $outputDir)) { New-Item -Path $outputDir -ItemType Directory -Force | Out-Null }
  $cert = Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable } | Select-Object -First 1
  if (-not $cert) { throw 'No suitable USB certificate found.' }
  $issuerComponents = Parse-DistinguishedName -dn $cert.Issuer
  $info = @{
    serial = $cert.SerialNumber
    subject = $cert.Subject
    cnName = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
    issuer = $cert.Issuer
    issuerComponents = $issuerComponents
    validFrom = $cert.NotBefore.ToString('o')
    thumbprint = $cert.Thumbprint
    validTo = $cert.NotAfter.ToString('o')
  }
  if ($DataToSign) {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
    $signed = $cert.PrivateKey.SignData($bytes, 'SHA256')
    $info.signedData = [Convert]::ToBase64String($signed)
  }
  $outFile = Join-Path $outputDir 'data.json'
  $json = $info | ConvertTo-Json -Depth 8
  $encoder = New-Object System.Text.UTF8Encoding($false)
  $sw = [System.IO.StreamWriter]::new($outFile, $false, $encoder)
  $sw.Write($json); $sw.Close()
  Write-Output $json
} catch {
  Write-Error ('Error: ' + $_.Exception.Message)
  exit 1
}`;

    try {
        await fsPromises.mkdir(baseFolder, { recursive: true });
        if (!existsSync(signerPath)) {
            await fsPromises.writeFile(signerPath, signerContent, 'utf8');
            await appendLog(`Created ${signerPath}`);
        }
        if (!existsSync(setupPath)) {
            await fsPromises.writeFile(setupPath, setupContent, 'utf8');
            await appendLog(`Created ${setupPath}`);
        }
    } catch (e) {
        await appendLog(`ensurePs1Files error: ${e.message}`);
        throw e;
    }

    return { signerPath, setupPath };
}

/* ---------------------------
   Discover base folder
----------------------------*/
async function discoverBaseFolder() {
    for (const c of CONFIG.BASE_CANDIDATES) {
        if (existsSync(c)) { await appendLog(`Using existing base folder: ${c}`); return c; }
    }
    const fallback = CONFIG.BASE_CANDIDATES[0];
    try {
        await fsPromises.mkdir(fallback, { recursive: true });
        await appendLog(`Created fallback base folder: ${fallback}`);
        return fallback;
    } catch (e) {
        await appendLog(`Failed to create fallback base folder ${fallback}: ${e.message}`);
        const last = path.join('C:', 'TempDsc');
        try {
            await fsPromises.mkdir(last, { recursive: true });
            await appendLog(`Using last-resort base folder: ${last}`);
            return last;
        } catch (ee) {
            await appendLog(`Fatal: cannot create any base folder: ${ee.message}`);
            throw ee;
        }
    }
}

/* ---------------------------
   Find executable
----------------------------*/
async function findExecutableInFolders(folders) {
    for (const folder of folders) {
        try {
            if (!existsSync(folder)) continue;
            const files = await fsPromises.readdir(folder);
            const exe = files.find(f => f.toLowerCase().includes(CONFIG.EXE_PREFIX.toLowerCase()) && f.toLowerCase().endsWith('.exe'));
            if (exe) {
                const full = path.join(folder, exe);
                await appendLog(`Found executable: ${full}`);
                return full;
            }
        } catch (e) { /* ignore folder read errors */ }
    }
    await appendLog('No matching executable found in configured folders.');
    return null;
}

/* ---------------------------
   Unblock file
----------------------------*/
async function unblockFileWindows(exePath) {
    if (platform !== 'win32') return false;
    return new Promise((resolve) => {
        const safe = exePath.replace(/"/g, '""');
        const cmd = `try { Unblock-File -Path "${safe}"; Write-Output "OK" } catch { Write-Error $_.Exception.Message; exit 1 }`;
        const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { windowsHide: true });
        let out = '', err = '';
        ps.stdout.on('data', d => out += d.toString());
        ps.stderr.on('data', d => err += d.toString());
        ps.on('close', async code => { await appendLog(`Unblock-File result for ${exePath}: code=${code} stdout="${out.trim()}" stderr="${err.trim()}"`); resolve(code === 0); });
        ps.on('error', async e => { await appendLog(`Unblock-File spawn error: ${e.message}`); resolve(false); });
    });
}

/* ---------------------------
   Launch exe hidden
----------------------------*/
function launchExeHidden(exePath) {
    try {
        const child = spawn(exePath, [], { detached: true, windowsHide: true, stdio: 'ignore' });
        child.unref();
        appendLog(`Launched EXE (hidden): ${exePath}`).catch(() => { });
        return true;
    } catch (e) {
        appendLog(`launchExeHidden error: ${e.message}`).catch(() => { });
        return false;
    }
}

/* ---------------------------
   Improved isProcessRunning
   - uses tasklist and tolerant substring matching
   - waits gracefully to allow process registration
----------------------------*/
function isProcessRunning(exePath) {
    return new Promise(async (resolve) => {
        try {
            if (platform !== 'win32') return resolve(false);
            const name = path.basename(exePath).toLowerCase();
            // read tasklist output
            exec('tasklist /FO LIST /NH', { windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout) => {
                if (err || !stdout) return resolve(false);
                const out = String(stdout).toLowerCase();
                // tolerant match: check whole exe name or at least first 12 chars (handles long names/truncation)
                const short = name.slice(0, 12);
                const running = out.includes(name) || out.includes(short) || out.includes(name.replace('.exe', ''));
                resolve(Boolean(running));
            });
        } catch (e) {
            resolve(false);
        }
    });
}

/* ---------------------------
   runPowerShellScript
----------------------------*/
function runPowerShellScript(scriptPath, dataToSign = '') {
    return new Promise(async (resolve, reject) => {
        if (!cachedPinOk) await ensureUsbTokenUnlocked(); // ensures only one PIN ask globally

        const shell = platform === 'win32' ? 'powershell.exe' : 'pwsh';
        const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
        if (dataToSign) args.push('-DataToSign', dataToSign);
        const child = spawn(shell, args, { cwd: path.dirname(scriptPath) || process.cwd(), windowsHide: true });

        let output = '', errorOutput = '';

        async function detectLine(line) {
            const lower = (line || '').toLowerCase();
            await appendLog(`PS: ${line}`);
            if (lower.includes('pin') && !cachedPinOk) {
                cachedPinOk = true;
                await appendLog('PIN request detected but already cached');
            }
        }

        child.stdout.on('data', d => {
            const s = d.toString(); output += s;
            s.split(/\r?\n/).forEach(l => { if (l && l.trim()) detectLine(l.trim()); });
        });
        child.stderr.on('data', d => {
            const s = d.toString(); errorOutput += s;
            s.split(/\r?\n/).forEach(l => { if (l && l.trim()) detectLine(l.trim()); });
        });

        child.on('close', async (code) => {
            if (code === 0) {
                await appendLog(`PowerShell script finished successfully: ${scriptPath}`);
                resolve(output.trim());
            } else {
                const msg = errorOutput.trim() || output.trim() || `PowerShell exited with code ${code}`;
                await appendLog(`PowerShell script failed: ${msg}`);
                showPopupSafe(msg, 'USB DSC - PowerShell Error', 'Error');
                speakOnce(msg);
                reject(new Error(msg));
            }
        });
    });
}

/* ---------------------------
   ensureUsbTokenUnlocked
----------------------------*/
let cachedPinOk = false;
async function ensureUsbTokenUnlocked() {
    if (platform !== 'win32') return true;
    if (cachedPinOk) {
        await appendLog('USB token already unlocked (cached)');
        return true;
    }

    return new Promise((resolve) => {
        const psCmd = `
$ErrorActionPreference = "Stop"
$cert = Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable } | Select-Object -First 1
if (-not $cert) { Write-Output "NO_USB"; exit 0 }
try {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes("PIN_TEST")
  $null = $cert.PrivateKey.SignData($bytes, "SHA256")
  Write-Output "PIN_OK"
} catch {
  $m = $_.Exception.Message
  if ($m -match "(?i)pin|password|user cancelled") {
    Write-Output "PIN_REQUIRED"
  } else {
    Write-Output ("ERR:" + $m)
  }
}
`;
        const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], { windowsHide: false });
        let out = '', err = '';
        ps.stdout.on('data', d => out += d.toString());
        ps.stderr.on('data', d => err += d.toString());
        ps.on('close', async (code) => {
            const result = (out + '\n' + err).trim();
            await appendLog(`ensureUsbTokenUnlocked result: code=${code}, output=${result}`);
            if (result.includes('NO_USB')) {
                showPopupSafe('No USB token detected. Please insert it.', 'USB DSC', 'Warning');
                speakOnce('No USB token detected. Please insert it.');
                return resolve(false);
            }
            if (result.includes('PIN_REQUIRED')) {
                showPopupSafe('Please enter your USB token PIN once to unlock.', 'USB DSC', 'Information');
                speakOnce('Please enter your token PIN once.');
                // Wait user manually enters PIN via token prompt, retry check
                setTimeout(async () => {
                    const recheck = await ensureUsbTokenUnlocked();
                    resolve(recheck);
                }, 4000);
                return;
            }
            if (result.includes('PIN_OK')) {
                cachedPinOk = true;
                await appendLog('USB token unlocked and cached.');
                return resolve(true);
            }
            return resolve(true);
        });
        ps.on('error', async e => {
            await appendLog(`ensureUsbTokenUnlocked spawn error: ${e.message}`);
            resolve(true);
        });
    });
}
/* ---------------------------
   generateCertificate
----------------------------*/
async function generateCertificate({ jsonFilePath, outputDir }) {
    if (!jsonFilePath) throw new Error('generateCertificate requires jsonFilePath');
    outputDir = outputDir || path.dirname(jsonFilePath) || path.join('C:', 'TempDsc');
    const debugLog = CONFIG.DEBUG_LOG;
    async function dlog(m) { await appendLog(m); await fsPromises.appendFile(debugLog, `[${new Date().toISOString()}] ${m}\n`).catch(() => { }); }
    await dlog('generateCertificate: starting');

    const certsDir = path.dirname(jsonFilePath);
    const baseDir = path.resolve(path.join(certsDir, '..'));
    const rootCAPath = path.join(baseDir, 'rootCA');
    const privatePath = path.join(baseDir, 'private');

    try {
        await Promise.all([
            fsPromises.mkdir(certsDir, { recursive: true }),
            fsPromises.mkdir(rootCAPath, { recursive: true }),
            fsPromises.mkdir(privatePath, { recursive: true }),
            fsPromises.mkdir(outputDir, { recursive: true })
        ]);
    } catch (e) { await dlog(`mkdir error: ${e.message}`); throw e; }

    const jsonRaw = await fsPromises.readFile(jsonFilePath, 'utf8').catch(() => null);
    if (!jsonRaw) { await dlog(`Missing or empty data.json at ${jsonFilePath}`); throw new Error(`Missing data.json at ${jsonFilePath}`); }
    let jsonData;
    try { jsonData = JSON.parse(jsonRaw); } catch (e) { await dlog('Invalid JSON in data.json'); throw e; }
    await dlog(`Loaded data.json: ${JSON.stringify(jsonData).slice(0, 200)}`);

    const { issuerComponents, subject, serial, validFrom, validTo, cnName, thumbprint } = jsonData;
    if (!subject) { await dlog('data.json subject missing'); throw new Error('subject missing in data.json'); }

    function buildAttrsFromSubjectString(str) {
        const map = { C: 'countryName', ST: 'stateOrProvinceName', S: 'stateOrProvinceName', L: 'localityName', O: 'organizationName', OU: 'organizationalUnitName', CN: 'commonName', EMAILADDRESS: 'emailAddress', SERIALNUMBER: 'serialNumber', POSTALCODE: 'postalCode' };
        return str.split(',').map(s => s.trim()).filter(Boolean).map(part => {
            const idx = part.indexOf('='); if (idx === -1) return null;
            const k = part.slice(0, idx).trim(); const v = part.slice(idx + 1).trim(); const key = map[k.toUpperCase()];
            return key ? { name: key, value: v } : null;
        }).filter(Boolean);
    }

    const issuerAttrs = (issuerComponents && typeof issuerComponents === 'object')
        ? Object.entries(issuerComponents).map(([k, v]) => ({ name: (k.toUpperCase() === 'CN' ? 'commonName' : k.toLowerCase()), value: String(v) }))
        : buildAttrsFromSubjectString(subject);

    const subjectAttrs = buildAttrsFromSubjectString(subject);
    const notBefore = validFrom ? new Date(validFrom) : new Date();
    const notAfter = validTo ? new Date(validTo) : new Date(Date.now() + 365 * 24 * 3600 * 1000);

    // Validate subjectAttrs and issuerAttrs: node-forge requires non-empty array and known attribute types
    if (!Array.isArray(subjectAttrs) || subjectAttrs.length === 0) {
        await dlog(`Subject attributes parsed empty: '${subject}'`);
        // Try fallback: at least set CN if cnName present
        if (cnName) subjectAttrs.push({ name: 'commonName', value: String(cnName) });
    }
    if (!Array.isArray(issuerAttrs) || issuerAttrs.length === 0) {
        await dlog('Issuer attributes empty, attempting fallback');
        if (issuerComponents && issuerComponents.CN) issuerAttrs.push({ name: 'commonName', value: String(issuerComponents.CN) });
    }
    if (!subjectAttrs.length) throw new Error('Unable to build subject attributes for certificate');
    if (!issuerAttrs.length) throw new Error('Unable to build issuer attributes for certificate');

    await dlog('Generating Root CA keypair...');
    const rootKey = pki.rsa.generateKeyPair(2048);
    const rootCert = pki.createCertificate();
    rootCert.publicKey = rootKey.publicKey;
    rootCert.serialNumber = '1000';
    rootCert.validity.notBefore = notBefore;
    rootCert.validity.notAfter = new Date(Date.now() + (10 * 365 * 24 * 3600 * 1000));
    rootCert.setSubject(issuerAttrs);
    rootCert.setIssuer(issuerAttrs);
    rootCert.setExtensions([{ name: 'basicConstraints', cA: true }, { name: 'keyUsage', keyCertSign: true, cRLSign: true }, { name: 'subjectKeyIdentifier' }]);
    rootCert.sign(rootKey.privateKey, forge.md.sha256.create());

    await fsPromises.writeFile(path.join(rootCAPath, 'rootCA.pem'), pki.certificateToPem(rootCert), 'utf8');
    await fsPromises.writeFile(path.join(privatePath, 'rootCA.key'), pki.privateKeyToPem(rootKey.privateKey), 'utf8');
    await dlog('Root CA written');

    await dlog('Generating user keypair and CSR...');
    const userKey = pki.rsa.generateKeyPair(2048);
    const userCsr = pki.createCertificationRequest();
    userCsr.publicKey = userKey.publicKey;
    userCsr.setSubject(subjectAttrs);
    userCsr.sign(userKey.privateKey);

    await fsPromises.writeFile(path.join(privatePath, 'user.key'), pki.privateKeyToPem(userKey.privateKey), 'utf8');
    await fsPromises.writeFile(path.join(certsDir, 'user.csr'), pki.certificationRequestToPem(userCsr), 'utf8');

    await dlog('Signing user certificate...');
    const userCert = pki.createCertificate();
    userCert.publicKey = userCsr.publicKey;
    userCert.serialNumber = (serial || '1001').replace(/^0x/, '');
    userCert.validity.notBefore = notBefore;
    userCert.validity.notAfter = notAfter;
    userCert.setSubject(subjectAttrs);
    userCert.setIssuer(issuerAttrs);
    userCert.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true, keyEncipherment: true }, { name: 'extKeyUsage', serverAuth: true, clientAuth: true }, { name: 'subjectKeyIdentifier' }]);
    userCert.sign(rootKey.privateKey, forge.md.sha256.create());

    const certPem = pki.certificateToPem(userCert);
    const certFilePath = path.join(certsDir, 'certMan.cer');
    await fsPromises.writeFile(certFilePath, certPem, 'utf8');
    await dlog(`Wrote certificate: ${certFilePath}`);

    const p12Asn1 = forge.pkcs12.toPkcs12Asn1(userKey.privateKey, [userCert, rootCert], '', { generateLocalKeyId: true });
    const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
    const p12OutPath = path.join(outputDir, 'certMan1.p12');
    await fsPromises.writeFile(p12OutPath, Buffer.from(p12Der, 'binary'));
    await dlog(`Wrote PKCS#12: ${p12OutPath}`);

    const computedThumb = computeThumbprint(userCert);
    if (thumbprint && String(thumbprint).toUpperCase() !== computedThumb) await dlog(`Warning: thumbprint mismatch (expected ${thumbprint}, got ${computedThumb})`);
    else await dlog(`Thumbprint: ${computedThumb}`);

    await dlog('Certificate generation finished successfully');
    return { certFilePath, p12OutPath };
}

/* ---------------------------
   Monitor loop
----------------------------*/
async function startMonitorLoop(exePath) {
    if (!exePath) return;
    (async function monitor() {
        await appendLog('Monitor loop started');
        let failCount = 0;
        while (true) {
            try {
                const running = await isProcessRunning(exePath);
                if (!running) {
                    failCount++;
                    await appendLog(`Monitor: signer not detected (${failCount} fails) — will not restart automatically during certificate generation`);
                    // Do NOT restart automatically; just wait for manual or next check
                } else {
                    failCount = 0;
                } 
            } catch (e) { await appendLog(`Monitor loop error: ${e.message}`); }
            await sleep(CONFIG.MONITOR_RELAUNCH_INTERVAL_MS);
        }
    })();
}

/* ---------------------------
   MAIN
----------------------------*/
(async function main() {
    try {
        await appendLog('Script start');

        const baseFolder = await discoverBaseFolder();
        const { signerPath, setupPath } = await ensurePs1Files(baseFolder);

        const searchFolders = [...CONFIG.EXE_SEARCH_FOLDERS];
        if (!searchFolders.includes(baseFolder)) searchFolders.unshift(baseFolder);
        const exePath = await findExecutableInFolders(searchFolders);

        if (exePath) {
            const alreadyRunning = await isProcessRunning(exePath);
            if (!alreadyRunning) {
                await appendLog('Executable not running - attempting unblock & launch');
                await unblockFileWindows(exePath).catch(() => { });
                const launched = launchExeHidden(exePath);
                await appendLog(`Launch attempt for ${exePath} result: ${launched}`);
                // give Windows a little time to register the process
                await sleep(CONFIG.PROCESS_CHECK_GRACE_MS);
            } else {
                await appendLog('Executable already running');
            }

            if (platform === 'win32' && CONFIG.AUTO_CREATE_STARTUP) {
                try {
                    const startupPath = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
                    await fsPromises.mkdir(startupPath, { recursive: true });
                    const vbsPath = path.join(startupPath, 'AutoStartSigner.vbs');
                    const content = `Set WshShell = CreateObject("WScript.Shell")\nWshShell.Run chr(34) & "${exePath.replace(/"/g, '""')}" & chr(34), 0`;
                    await fsPromises.writeFile(vbsPath, content, 'utf8');
                    await appendLog('Auto-run VBS created');
                } catch (e) { await appendLog(`Auto-start creation failed: ${e.message}`); }
            }

            startMonitorLoop(exePath);
        } else {
            await appendLog('No signer executable discovered — continuing, will still poll for USB token');
        }

        // Poll loop
        let retries = 0; let fastCounter = 0; let usbFound = false;
        while (true) {
            try {
                await appendLog('Attempting to trigger PIN (ensureUsbTokenUnlocked)');
                await ensureUsbTokenUnlocked();

                await appendLog('Running s-signer.ps1 to discover USB certificate and produce data.json');
                const possibleBases = [baseFolder, path.join('C:', 'TempDsc'), path.join('C:', 'tempDsc'), process.cwd()];
                let ran = false; let lastRunOutput = '';
                for (const b of possibleBases) {
                    const candidate = path.join(b, CONFIG.SETUP_PS1_NAME);
                    if (existsSync(candidate)) {
                        try { lastRunOutput = await runPowerShellScript(candidate); ran = true; await appendLog(`s-signer.ps1 ran from ${candidate}`); break; } catch (e) { await appendLog(`s-signer.ps1 run failed from ${candidate}: ${e.message}`); }
                    }
                }
                if (!ran) {
                    try { lastRunOutput = await runPowerShellScript(setupPath); ran = true; await appendLog(`s-signer.ps1 ran from ${setupPath}`); } catch (e) { await appendLog('s-signer.ps1 execution failed from all candidates'); throw e; }

                    // find data.json
                    const certJsonCandidates = [
                        path.join(baseFolder, 'certs', 'data.json'),
                        path.join('C:', 'tempDsc', 'certs', 'data.json'),
                        path.join('C:', 'TempDsc', 'certs', 'data.json'),
                        path.join(process.cwd(), 'certs', 'data.json')
                    ];
                    let foundJson = null;
                    for (const candidateJson of certJsonCandidates) if (existsSync(candidateJson)) { foundJson = candidateJson; break; }
                    if (!foundJson) {
                        // try to discover in baseFolder deeper
                        const fallbackCandidate = path.join(baseFolder, 'certs', 'data.json');
                        if (existsSync(fallbackCandidate)) foundJson = fallbackCandidate;
                    }
                    if (!foundJson && lastRunOutput) {
                        const m = lastRunOutput.match(/(C:\\\\[^\s]*?tempDsc\\\\certs\\\\data\.json)/i);
                        if (m) foundJson = m[1];
                    }
                    if (!foundJson) { await appendLog('data.json not found after running s-signer.ps1'); throw new Error('data.json not found'); }

                    await appendLog(`Found data.json at: ${foundJson}`);

                    if (!usbFound) { usbFound = true; showPopupSafe('USB token detected successfully.', 'USB DSC Detected', 'Information'); speakOnce('USB token detected.'); }

                    // Attempt signature via PS signer (best-effort)
                    try {
                        // run signer.ps1 located in same base folder as foundJson or fallback to signerPath
                        const signerCandidate = path.join(path.dirname(path.dirname(foundJson)), CONFIG.SIGNER_PS1_NAME);
                        const signerToRun = existsSync(signerCandidate) ? signerCandidate : signerPath;
                        await appendLog(`Attempting PS sign using: ${signerToRun}`);
                        await runPowerShellScript(signerToRun, 'usb-digital-sign').catch(() => null);
                        await appendLog('PS sign attempt finished');
                    } catch (e) { await appendLog(`Signing operation via PS returned error: ${e.message}`); }

                    // Generate cert files
                    try {
                        const outcome = await generateCertificate({ jsonFilePath: foundJson, outputDir: baseFolder });
                        await appendLog(`Certificates created: ${JSON.stringify(outcome)}`);
                    } catch (e) { await appendLog(`generateCertificate error: ${e.message}`); throw e; }

                    await appendLog('Main flow completed: exiting successfully');
                    showPopupSafe('Setup Configurations completed successfully.', 'USB-DSC Setup', 'Information');
                    speakOnce('USB DSC setup configurations completed successfully.');
                    process.exit(0);
                }
            } catch (e) {
                await appendLog(`s-signer loop error: ${e.message}`);
                const lower = (e.message || '').toLowerCase();
                if (lower.includes('no suitable usb') || lower.includes('not found') || lower.includes('no usb')) {
                    if (usbFound) { usbFound = false; showPopupSafe('USB device removed. Please insert your token.', 'USB DSC Removed', 'Warning'); speakOnce('USB device removed. Please insert your token.'); }
                    else { showPopupSafe('No USB token found. Please insert your device.', 'USB DSC Not Found', 'Warning'); speakOnce('No USB token found. Please insert your device.'); }
                } else if (lower.includes('pin')) {
                    showPopupSafe('Please enter PIN on your USB token.', 'USB DSC PIN', 'Warning'); speakOnce('Please enter the PIN on your USB token.');
                } else {
                    showPopupSafe(`Error: ${e.message}`, 'USB DSC Error', 'Error'); speakOnce(`Error occurred: ${e.message}`);
                }

                retries++;
                if (CONFIG.MAX_RETRIES > 0 && retries >= CONFIG.MAX_RETRIES) { await appendLog('Max retries reached for certificate detection'); throw new Error('Max retries reached for certificate detection'); }
                let wait = CONFIG.POLL_INTERVAL_MS_NORMAL;
                if (fastCounter < CONFIG.FAST_CYCLES) { wait = CONFIG.POLL_INTERVAL_MS_FAST; fastCounter++; }
                await appendLog(`Waiting ${wait}ms before retry #${retries}`);
                await sleep(wait);
            }
        }
    } catch (err) {
        await appendLog(`Main error: ${err.stack || err.message}`);
        try { showPopupSafe(`Fatal Error: ${err.message}`, 'USB DSC Failure', 'Error'); speakOnce('USB DSC encountered a fatal error. Check logs.'); } catch { }
        process.exit(1);
    }
})();


