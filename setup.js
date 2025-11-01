#!/usr/bin/env node
/**
 * usb-dsc-service.js - Single-executables microservicesfile (NO autorun / NO relaunch / no watchdog)
 *
 * Added: Fallback Data.json + Fallback certificate generation when USB / PowerShell not available.
 * Certificate generation logic kept exactly as-is.
 */

const forge = require('node-forge');
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const { pki } = forge;
const { spawn, exec } = require('child_process');
const os = require('os');
const platform = process.platform;
const showPopup = require('./popups'); // existing popup helper (kept)
const say = require('say'); // existing dependency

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
    registryRunName: 'USB-DSC-Helper'
};

const IS_WINDOWS = platform === 'win32';
const BASE_FOLDER = IS_WINDOWS ? CONFIG.folderPathWin : CONFIG.folderPathUnix;
const LOG_FILE = IS_WINDOWS ? CONFIG.logFileWin : CONFIG.logFileUnix;
const CERTS_DIR = path.join(BASE_FOLDER, CONFIG.certsSubfolder);

let hasShownUsbError = false;
let isSpeakingOrPopup = false;

// -----------------------------
// Logging helpers (append-only) - also print to console
// -----------------------------
async function writeLog(message, level = 'INFO') {
    try {
        const ts = new Date().toISOString();
        const line = `[${ts}] [${level}] ${message}\n`;
        await fs.mkdir(path.dirname(LOG_FILE), { recursive: true }).catch(() => { });
        await fs.appendFile(LOG_FILE, line, 'utf8').catch(() => { });
        try { fsSync.appendFileSync(LOG_FILE, line, 'utf8'); } catch (_) { }
        console.log(line.trim());
    } catch (e) {
        try { console.log('Logging error: ' + (e && e.message ? e.message : e)); } catch (_) { }
    }
}

function writeLogSync(message, level = 'INFO') {
    try {
        const ts = new Date().toISOString();
        const line = `[${ts}] [${level}] ${message}\n`;
        fsSync.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
        fsSync.appendFileSync(LOG_FILE, line, 'utf8');
        console.log(line.trim());
    } catch (e) {
        try { console.log('Sync logging failed: ' + (e && e.message ? e.message : e)); } catch (_) { }
    }
}

// -----------------------------
// TTS and popup helpers (sequenced)
// -----------------------------
function safeSpeak(msg) {
    return new Promise(resolve => {
        try {
            const trySpeak = () => {
                isSpeakingOrPopup = true;
                say.speak(msg, CONFIG.speechVoice, CONFIG.speechRate, (err) => {
                    if (err) writeLog(`TTS error: ${err.message}`, 'WARN');
                    isSpeakingOrPopup = false;
                    resolve();
                });
            };
            if (isSpeakingOrPopup) {
                setTimeout(trySpeak, 300);
            } else {
                trySpeak();
            }
        } catch (e) {
            writeLog(`TTS exception: ${e.message}`, 'WARN');
            isSpeakingOrPopup = false;
            resolve();
        }
    });
}
function safePopup(title, message) {
    try {
        const show = () => {
            try {
                showPopup(message, title);
            } catch (e) {
                writeLog(`Popup failed: ${e.message}`, 'WARN');
            }
        };
        if (isSpeakingOrPopup) {
            setTimeout(show, 400);
        } else {
            show();
        }
    } catch (e) {
        writeLog(`safePopup exception: ${e.message}`, 'WARN');
    }
}

// -----------------------------
// Crash handlers
// -----------------------------
process.on('uncaughtException', async (err) => {
    writeLogSync(`UncaughtException: ${err.stack || err.message}`, 'FATAL');
    try { await safeSpeak('USB DSC service encountered a critical error. Check logs.'); } catch (_) { }
    process.exit(1);
});
process.on('unhandledRejection', async (reason) => {
    writeLog(`UnhandledRejection: ${String(reason)}`, 'ERROR');
});

// -----------------------------
// Ensure PowerShell scripts exist (unchanged content)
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
        throw "No suitable USB token found."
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
    $components = @{ }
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

    try { await fs.mkdir(folderPath, { recursive: true }).catch(() => { }); } catch (_) { }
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
// Run PowerShell / pwsh script with retries (preserve behavior)
// -----------------------------
function runPowerShellScript(scriptName, dataToSign = '') {
    const scriptPath = IS_WINDOWS
        ? path.join('C:', 'tempDsc', scriptName)
        : path.join('/tmp', 'tempDsc', scriptName);

    const shell = IS_WINDOWS ? 'powershell.exe' : 'pwsh';

    return new Promise((resolve, reject) => {
        let attempt = 0;
        const maxRetries = CONFIG.powShellRetries || 2;
        const retryDelay = CONFIG.powShellRetryDelayMs || 1500;
        const timeoutMs = CONFIG.powShellTimeoutMs || 15000; // 15s default timeout

        const tryRun = () => {
            attempt++;
            writeLogSync(`Running script ${scriptPath} (attempt ${attempt})`);
            const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
            if (dataToSign) args.push('-DataToSign', dataToSign);

            const child = spawn(shell, args, {
                cwd: process.cwd(),
                windowsHide: true,
                stdio: ['ignore', 'pipe', 'pipe']
            });

            let out = '', errOut = '', finished = false;

            // Timeout watchdog — kills PowerShell if it hangs
            const timer = setTimeout(() => {
                if (!finished) {
                    finished = true;
                    writeLogSync(`PowerShell timeout after ${timeoutMs}ms — killing process.`, 'WARN');
                    try { child.kill('SIGTERM'); } catch (_) { }
                    if (attempt < maxRetries) {
                        writeLogSync(`Retrying PowerShell script (attempt ${attempt + 1})`, 'WARN');
                        setTimeout(tryRun, retryDelay);
                    } else {
                        reject(new Error(`PowerShell script timeout: ${scriptName}`));
                    }
                }
            }, timeoutMs);

            child.stdout.on('data', d => out += d.toString());
            child.stderr.on('data', d => errOut += d.toString());

            child.on('close', code => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                if (code === 0) {
                    writeLogSync(`PowerShell script succeeded: ${scriptName}`);
                    resolve(out.trim());
                } else {
                    writeLogSync(`PowerShell script failed (code ${code}): ${errOut}`, 'WARN');
                    if (attempt < maxRetries) {
                        setTimeout(tryRun, retryDelay);
                    } else {
                        reject(new Error(errOut || `Exit code ${code}`));
                    }
                }
            });

            child.on('error', e => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                writeLogSync(`PowerShell spawn error: ${e.message}`, 'ERROR');
                if (attempt < maxRetries) {
                    setTimeout(tryRun, retryDelay);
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
                    } catch (e) { /* ignore */ }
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
// Launch EXE once (detached, windowsHide -> avoid many cmd consoles)
// -----------------------------
function launchExeDetachedOnce(exePath) {
    try {
        if (!exePath) {
            writeLog('launchExeDetachedOnce: no exePath provided', 'WARN');
            return;
        }
        if (IS_WINDOWS) {
            try {
                const child = spawn(exePath, [], { detached: true, stdio: 'ignore', windowsHide: true });
                child.unref && child.unref();
                writeLog(`Launched exe (direct spawn Windows): ${exePath}`);
            } catch (err) {
                writeLog(`Direct spawn failed, fallback to cmd start: ${err.message}`, 'WARN');
                spawn('cmd', ['/c', 'start', '""', '/min', `"${exePath}"`], { detached: true, stdio: 'ignore' }).unref();
                writeLog(`Launched exe (fallback start): ${exePath}`);
            }
        } else if (platform === 'darwin') {
            exec(`open "${exePath}"`, (err) => {
                if (err) {
                    try {
                        const ch = spawn(exePath, [], { detached: true, stdio: 'ignore' });
                        ch.unref && ch.unref();
                    } catch (e) {
                        writeLog(`macOS direct spawn failed: ${e.message}`, 'WARN');
                    }
                }
            });
            writeLog(`Launched exe (macOS): ${exePath}`);
        } else {
            const ch = spawn(exePath, [], { detached: true, stdio: 'ignore' });
            ch.unref && ch.unref();
            writeLog(`Launched exe (POSIX detached): ${exePath}`);
        }
    } catch (e) {
        writeLog(`launchExeDetachedOnce failed: ${e.message}`, 'ERROR');
    }
}

// -----------------------------
// Handle USB-not-found flow: show popup, speak, log and exit (break flow)
// NOTE: we will still call a fallback generator instead of exiting in some branches.
// -----------------------------
async function handleUsbNotFoundFlow() {
    if (hasShownUsbError) return;
    hasShownUsbError = true;
    const msg = 'USB Device not found. Please insert the USB token and retry.';
    await writeLog('USB Device not found — breaking flow', 'WARN');
    try { await safeSpeak(msg); } catch (_) { }
    try { safePopup('USB Certificate Missing', msg); } catch (_) { }
    setTimeout(() => {
        writeLogSync('Exiting process due to missing USB certificate', 'INFO');
        process.exit(0);
    }, 900);
}

// -----------------------------
// Utility
// -----------------------------
function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }

// -----------------------------
// Certificate generation logic (unchanged behavior)
// -----------------------------
async function generateCertificate(options = {}) {
    const JSON_FILE = options.jsonFile || path.join('C:', 'tempDsc', 'certs', 'data.json');
    const OUTPUT_DIR = options.outputDir || path.join('C:', 'tempDsc');
    const ROOT_CA_DIR = path.join(process.cwd(), 'rootCA');
    const CERTS_DIR = options.outputDir
        ? path.join(options.outputDir, 'certs')
        : path.join(process.cwd(), 'certs');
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
        await fs.mkdir(ROOT_CA_DIR, { recursive: true }).catch(() => { });
        await fs.mkdir(CERTS_DIR, { recursive: true }).catch(() => { });
        await fs.mkdir(PRIVATE_DIR, { recursive: true }).catch(() => { });
        await fs.mkdir(CRL_DIR, { recursive: true }).catch(() => { });
        try { await fs.chmod(PRIVATE_DIR, 0o700); } catch (_) { }
    }

    async function resetCaDatabase() {
        await fs.unlink(INDEX_FILE).catch(() => { });
        await fs.unlink(SERIAL_FILE).catch(() => { });
        await fs.unlink(path.join(ROOT_CA_DIR, 'rootCA.srl')).catch(() => { });
        await fs.writeFile(SERIAL_FILE, '1000').catch(() => { });
        await fs.writeFile(INDEX_FILE, '').catch(() => { });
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

        await fs.writeFile(path.join(ROOT_CA_DIR, 'rootCA.pem'), pki.certificateToPem(rootCaCert)).catch(() => { });
        await fs.writeFile(path.join(PRIVATE_DIR, 'rootCA.key'), pki.privateKeyToPem(rootCaKeypair.privateKey)).catch(() => { });
        writeLog('Root CA certificate created!');

        writeLog('Generating user private key...');
        const userKeypair = pki.rsa.generateKeyPair(2048);
        await fs.writeFile(path.join(PRIVATE_DIR, 'user.key'), pki.privateKeyToPem(userKeypair.privateKey)).catch(() => { });

        writeLog('Creating user CSR...');
        const userCsr = pki.createCertificationRequest();
        userCsr.publicKey = userKeypair.publicKey;
        userCsr.setSubject(subjectAttrs);
        userCsr.sign(userKeypair.privateKey);
        await fs.writeFile(path.join(CERTS_DIR, 'user.csr'), pki.certificationRequestToPem(userCsr)).catch(() => { });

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

        await fs.writeFile(path.join(CERTS_DIR, 'certMan.cer'), pki.certificateToPem(userCert)).catch(() => { });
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
        try { await fs.writeFile(p12Path, Buffer.from(p12Der, 'binary')); } catch (e) { /* ignore */ }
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
// FALLBACK: create a dummy data.json (for testing) when USB is missing
// -----------------------------
async function createFallbackDataJson(targetJsonPath) {
    try {
        await fs.mkdir(path.dirname(targetJsonPath), { recursive: true }).catch(() => { });
        const now = new Date();
        const validFrom = now.toISOString();
        const validTo = new Date(now.getTime() + (365 * 24 * 60 * 60 * 1000)).toISOString(); // +1 year
        const fallback = {
            serial: "DEADBEEF001",
            subject: "C=IN, ST=Karnataka, L=Bengaluru, O=TestOrg, OU=TestUnit, CN=Fallback User",
            cnName: "Fallback User",
            issuer: "CN=Fallback CA, O=TestOrg, C=IN",
            issuerComponents: { CN: "Fallback CA", O: "TestOrg", C: "IN" },
            validFrom,
            validTo,
            thumbprint: "FALLBACKTHUMBPRINT"
        };
        await fs.writeFile(targetJsonPath, JSON.stringify(fallback, null, 2), 'utf8');
        await writeLog(`Fallback data.json written to ${targetJsonPath}`, 'INFO');
        return targetJsonPath;
    } catch (e) {
        await writeLog(`Failed to write fallback data.json: ${e.message}`, 'ERROR');
        throw e;
    }
}

// -----------------------------
// Main flow (single launch, no relaunch/watchdog, no autorun registration)
// -----------------------------
(async function main() {
    try {
        await writeLog('Service initializing...');
        await ensureScripts();

        // create base folder & cert folder
        try { await fs.mkdir(BASE_FOLDER, { recursive: true }).catch(() => { }); } catch (_) { }
        try { await fs.mkdir(CERTS_DIR, { recursive: true }).catch(() => { }); } catch (_) { }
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

        if (!exePath) {
            await writeLog('Executable not found — continuing without launching EXE', 'WARN');
            console.log('Executable not found. Service will not attempt to autorun or relaunch.');
            await safeSpeak('Digital signature executable not found. Please place the executable in Downloads or Desktop and run again.');
            safePopup('Executable Missing', 'Digital signature executable not found. The service will not autorun. Please place the executable in Downloads or Desktop and run again.');
        } else {
            await writeLog(`Executable located: ${exePath}`);
            try {
                launchExeDetachedOnce(exePath);
                await safeSpeak('Digital signature service launched successfully.');
                safePopup('USB-DSC', 'Digital signature service launched.');
            } catch (e) {
                await writeLog(`Failed launching exe: ${e.message}`, 'ERROR');
                await safeSpeak('Failed to launch digital signature executable. Check logs.');
                safePopup('Launch Failed', 'Failed to launch digital signature executable. Check logs.');
            }
        }

        // Step 2: Run s-signer.ps1 to create data.json (single attempt)
        let ranPowerShellOk = false;
        try {
            await writeLog('Running s-signer.ps1 to create data.json (single attempt)...');
            await runPowerShellScript(CONFIG.setupScript, '');
            await writeLog('s-signer.ps1 executed successfully (created data.json)');
            ranPowerShellOk = true;
        } catch (err) {
            writeLog(`s-signer.ps1 failed: ${String(err.message)}`, 'WARN');
            // Instead of exiting, we'll create a fallback data.json and continue.
            await writeLog('PowerShell failed — switching to fallback data.json generation.', 'INFO');
            try {
                const JSON_FILE_FALLBACK = IS_WINDOWS ? path.join('C:', 'tempDsc', 'certs', 'data.json') : path.join('/tmp', 'tempDsc', 'certs', 'data.json');
                await createFallbackDataJson(JSON_FILE_FALLBACK);
                await safeSpeak('USB not found. Created fallback test certificate data. Proceeding in test mode.');
                safePopup('USB Missing — Fallback', 'USB not found. Running fallback certificate generation for testing.');
            } catch (e) {
                await writeLog(`Failed to create fallback data.json: ${e.message}`, 'ERROR');
                // fallback creation failed — break flow
                await handleUsbNotFoundFlow();
                return;
            }
        }

        // Step 3: Check data.json and proceed (if PS wrote it, use it; if not, fallback already created)
        const JSON_FILE = IS_WINDOWS ? path.join('C:', 'tempDsc', 'certs', 'data.json') : path.join('/tmp', 'tempDsc', 'certs', 'data.json');

        if (!fsSync.existsSync(JSON_FILE)) {
            // If file still not present — attempt to create fallback then proceed
            await writeLog(`${JSON_FILE} not found after running s-signer.ps1 — creating fallback`, 'WARN');
            try {
                await createFallbackDataJson(JSON_FILE);
                await safeSpeak('USB certificate not found. Fallback certificate data created for testing.');
                safePopup('Fallback Created', 'USB certificate not found. Fallback certificate data created for testing.');
            } catch (e) {
                await writeLog(`Failed to create fallback data.json: ${e.message}`, 'ERROR');
                await handleUsbNotFoundFlow();
                return;
            }
        }

        // At this point we have data.json (real or fallback). Proceed to signing + certificate generation.
        try {
            await writeLog('Performing sign operation via s-signer.ps1 (sign attempt)...');
            // Try a sign run; if it fails it's okay — we continue to generation (we will catch failure)
            try {
                const result = await runPowerShellScript(CONFIG.setupScript, 'usb-digital-sign');
                await writeLog(`Signing result: ${String(result)}`);
            } catch (signErr) {
                // Signing may fail in fallback/test mode; log and continue to generate certs using data.json.
                await writeLog(`Signing operation (usb-digital-sign) failed or unavailable: ${String(signErr.message)}`, 'WARN');
                await writeLog('Continuing to certificate generation using available data.json (real or fallback).', 'INFO');
            }
        } catch (err) {
            await writeLog(`Signing operation failed unexpectedly: ${String(err.message)}`, 'ERROR');
            // continue to generation anyway (we rely on data.json)
        }

        try {
            await writeLog('Generating certificate files...');
            // Keep certificate generation logic unchanged; pass the JSON_FILE so it reads the real/fallback data.json
            await generateCertificate({ jsonFile: JSON_FILE, outputDir: BASE_FOLDER });
            await writeLog('Certificate generation finished.');
            await safeSpeak('Certificates generated successfully. Operation complete.');
            safePopup('USB-DSC', 'Certificates generated successfully. Operation complete.');
        } catch (err) {
            await writeLog(`Certificate generation failed: ${err.message}`, 'ERROR');
            await safeSpeak('Certificate generation failed. Check logs.');
            safePopup('Certificate Failed', 'Certificate generation failed. Check logs.');
        }

        // End — no periodic checks, no relaunch
        await writeLog('Service main flow complete — exiting (no watchdog).', 'INFO');
        setTimeout(() => {
            writeLogSync('Exiting process after completion.', 'INFO');
            process.exit(0);
        }, 1200);

    } catch (err) {
        await writeLog(`Fatal startup error: ${err.message}`, 'FATAL');
        await safeSpeak('USB DSC service failed to start. Check logs at ' + LOG_FILE);
        process.exit(1);
    }
})();
