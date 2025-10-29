#!/usr/bin/env node
const forge = require('node-forge');
const fs = require('fs').promises;
const path = require('path');
const { pki } = forge;
const { spawn } = require('child_process');
const os = require('os');
const platform = process.platform;
const { exec } = require('child_process');
const showPopup = require('./popups');
const say = require('say');
(async function createDscSetupFolder() {
    const folderPath = 'C:\\TempDsc';
    const signerPath = path.join(folderPath, 'signer.ps1');
    const setupPath = path.join(folderPath, 's-signer.ps1');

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
        validFrom  = $cert.NotBefore.ToString("o") # ISO 8601 format
        validTo    = $cert.NotAfter.ToString("o")  # ISO 8601 format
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
    # Determine output directory based on platform
    $outputDir = if ($PSVersionTable.Platform -eq 'Unix') { "/tmp/tempDsc/certs" } else { "C:\\tempDsc\\certs" }
    
    # Create output directory if it doesn't exist
    if (-not (Test-Path $outputDir)) {
        Write-Output "Creating directory: $outputDir"
        New-Item -Path $outputDir -ItemType Directory -Force | Out-Null
    }

    # Get certificate
    $cert = Get-ChildItem -Path Cert:\\CurrentUser\\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    } | Select-Object -First 1

    if (-not $cert) {
        throw "No suitable USB certificate found."
    }

    # Parse issuer components
    $issuerComponents = Parse-DistinguishedName -dn $cert.Issuer

    # Build certificate info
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

    # Handle signing if DataToSign is provided
    if ($DataToSign) {
        $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
        $hashAlgorithm = "SHA256"
        $csp = $cert.PrivateKey
        $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
        $certInfo.signedData = [Convert]::ToBase64String($signedBytes)
    }

    # Write to data.json
    $outputFile = Join-Path $outputDir "data.json"
    Write-Output "Writing certificate info to $outputFile"
    $jsonString = $certInfo | ConvertTo-Json -Depth 5
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $stream = [System.IO.StreamWriter]::new($outputFile, $false, $utf8NoBom)
    $stream.Write($jsonString)
    $stream.Close()

    # Output JSON to console
    Write-Output $jsonString
} catch {
    Write-Error "Error: $($_.Exception.Message)"
    exit 1
}`;

    try {
        await fs.mkdir(folderPath, { recursive: true });
        console.log(` Folder ensured: ${folderPath}`);

        try {
            await fs.access(signerPath);
            console.log(' signer.ps1 already exists — skipped to avoid overwrite');
        } catch {
            await fs.writeFile(signerPath, signerContent, 'utf8');
            console.log(' Created signer.ps1');
        }

        try {
            await fs.access(setupPath);
            console.log(' s-signer.ps1 already exists — skipped to avoid overwrite');
        } catch {
            await fs.writeFile(setupPath, setupContent, 'utf8');
            console.log(' Created s-signer.ps1');
        }

    } catch (err) {
        console.error(` Error during setup: ${err.message}`);
    }
})();

function runPowerShellScript(scriptName, dataToSign = '') {
    return new Promise((resolve, reject) => {
        const isWindows = os.platform() === 'win32';
        const shell = isWindows ? 'powershell.exe' : 'pwsh';

        const scriptPath = path.join('c:', 'tempDsc', scriptName);

        // Build  arguments
        const args = [
            '-NoProfile',
            '-ExecutionPolicy', 'Bypass',
            '-File', scriptPath
        ];

        if (dataToSign) {
            args.push('-DataToSign', dataToSign);
        }

        const child = spawn(shell, args, {
            cwd: process.cwd(),
        });

        let output = '';
        let errorOutput = '';

        child.stdout.on('data', (data) => {
            output += data.toString();
        });

        child.stderr.on('data', (data) => {
            errorOutput += data.toString();
        });

        child.on('close', (code) => {
            if (code === 0) {
                console.log(` PowerShell script finished:\n${output}`);
                resolve(output);
            } else {
                console.error(` PowerShell script failed (${code}):\n${errorOutput}`);
                const message = 'USB-DSC not found.';
                say.speak(message, 'Microsoft David Desktop', 1.0, (err) => {
                    if (err) {
                        console.error('Speech failed:', err);
                    } else {
                        console.log('Spoken:', message);
                    }
                });

            
                (async () => {
                    try {
                        const logDir = path.join('C:', 'tempDsc', 'logs');
                        await fs.mkdir(logDir, { recursive: true });

                        const logFile = path.join(logDir, 'usb_error.log'); // overwrite same file
                        const logContent = `[${new Date().toISOString()}] USB DSC Error:\n${errorOutput}\n`;

                        await fs.writeFile(logFile, logContent, 'utf8');
                        console.log(` Log saved: ${logFile}`);
                    } catch (logErr) {
                        console.error(' Failed to save log file:', logErr);
                    }
                })();
            }
        });
    });
}

// Async IIFE to run the script
(async () => {
    try {
        // Step 1: Run PowerShell script without DataToSign to create data.json
        console.log('🛠️ Generating data.json...');
        await runPowerShellScript('s-signer.ps1'); // No DataToSign parameter
        console.log(' data.json created.');

        // Step 2: Verify data.json exists
        const JSON_FILE = path.join('C:', 'tempDsc', 'certs', 'data.json');
        try {
            await fs.access(JSON_FILE);
            console.log(` Found ${JSON_FILE}`);
        } catch {
            throw new Error(`❌ ${JSON_FILE} not found. Ensure s-signer.ps1 ran successfully.`);
        }

        // Step 3: Run the original signing operation
        const result = await runPowerShellScript('s-signer.ps1', 'usb-digital-sign');
        console.log(' Signing Result:', result);

        // Step 4: Generate certificate
        await generateCertificate();
    } catch (err) {
        console.error(' Error:', err.message);
        process.exit(1);
    }
})();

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
                if (mappedKey && val) {
                    attrs.push({ name: mappedKey, value: val });
                }
            }
        } else if (typeof subjStr === 'string') {
            const parts = subjStr.split(',').map(p => p.trim());
            for (const part of parts) {
                const [key, val] = part.split('=').map(s => s.trim());
                if (!key || !val || key.toUpperCase() === 'PHONE') continue;
                const mappedKey = fieldMap[key.toUpperCase()];
                if (mappedKey) {
                    attrs.push({ name: mappedKey, value: val });
                }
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
        console.log('🛠️ Setting up directories...');
        await Promise.all([
            fs.mkdir(ROOT_CA_DIR, { recursive: true }),
            fs.mkdir(CERTS_DIR, { recursive: true }),
            fs.mkdir(PRIVATE_DIR, { recursive: true }),
            fs.mkdir(CRL_DIR, { recursive: true }),
        ]);
        await fs.chmod(PRIVATE_DIR, 0o700);
    }

    async function resetCaDatabase() {
        console.log('🛠️ Resetting CA database...');
        await Promise.all([
            fs.unlink(INDEX_FILE).catch(() => { }),
            fs.unlink(SERIAL_FILE).catch(() => { }),
            fs.unlink(path.join(ROOT_CA_DIR, 'rootCA.srl')).catch(() => { }),
        ]);
        await fs.writeFile(SERIAL_FILE, '1000');
        await fs.writeFile(INDEX_FILE, '');
    }

    try {
        await setupDirectories();
        await resetCaDatabase();

        console.log('🛠️ Reading data.json...');
        const jsonData = JSON.parse(await fs.readFile(JSON_FILE, 'utf8'));
        const { issuerComponents, subject, serial, validFrom, validTo, cnName, thumbprint } = jsonData;

        if (!subject || typeof subject !== 'string') {
            throw new Error('Invalid or missing subject in data.json');
        }

        const subjectCn = subject.match(/CN=([^,]+)/)?.[1];
        if (subjectCn !== cnName) {
            throw new Error(`cnName "${cnName}" does not match subject CN "${subjectCn}"`);
        }

        console.log('🛠️ Building subjects...');
        const issuerAttrs = buildSubject(issuerComponents, true);
        const subjectAttrs = buildSubject(subject);

        console.log('🛠️ Extracting validity dates...');
        const notBefore = parseDate(validFrom);
        const notAfter = parseDate(validTo);

        console.log('🔑 Generating Root CA key...');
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

        await fs.writeFile(path.join(ROOT_CA_DIR, 'rootCA.pem'), pki.certificateToPem(rootCaCert));
        await fs.writeFile(path.join(PRIVATE_DIR, 'rootCA.key'), pki.privateKeyToPem(rootCaKeypair.privateKey));
        console.log('📜 Root CA certificate created!');

        console.log('🔑 Generating user private key...');
        const userKeypair = pki.rsa.generateKeyPair(2048);
        await fs.writeFile(path.join(PRIVATE_DIR, 'user.key'), pki.privateKeyToPem(userKeypair.privateKey));

        console.log('📝 Creating user CSR...');
        const userCsr = pki.createCertificationRequest();
        userCsr.publicKey = userKeypair.publicKey;
        userCsr.setSubject(subjectAttrs);
        userCsr.sign(userKeypair.privateKey);
        await fs.writeFile(path.join(CERTS_DIR, 'user.csr'), pki.certificationRequestToPem(userCsr));

        console.log('📆 Signing user certificate...');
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
            // console.warn(`⚠️ Thumbprint mismatch: Expected ${thumbprint}, got ${computedThumbprint}`);
        }

        await fs.writeFile(path.join(CERTS_DIR, 'certMan.cer'), pki.certificateToPem(userCert));
        console.log('✅ certMan.cer successfully created!');

        console.log('📦 Creating PKCS#12 (.p12) file with no password...');
        const p12Asn1 = forge.pkcs12.toPkcs12Asn1(
            userKeypair.privateKey,
            [userCert, rootCaCert],
            '',
            { generateLocalKeyId: true, algorithm: '3des' }
        );
        const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
        const p12Path = path.join(OUTPUT_DIR, 'certMan1.p12');
        await fs.writeFile(p12Path, Buffer.from(p12Der, 'binary'));
        console.log('✅ .p12 file created. Verifying contents...');
        const p12Parsed = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(p12Der), '');
        console.log('Certificates in .p12:', p12Parsed.safeContents[0].safeBags.map(bag => bag.cert?.subject?.attributes));

        console.log('🎉 All done!');
        const message = 'USB-DSC Setup Configurations has been Successfully completed.';
        say.speak(message, 'Microsoft David Desktop', 1.0, (err) => {
            if (err) {
                console.error('Speech failed:', err);
            } else {
                console.log('Spoken:', message);
            }
        });

        showPopup('Setup Configurations has been Successfully completed.', 'USB-DSC Setup');

    } catch (err) {
        console.error(`❌ Error: ${err.message}`);
        throw err;
    }
}


async function findExecutableInFolders(folders) {
    for (const folder of folders) {
        try {
            const files = await fs.readdir(folder);
            const exeFile = files.find(f =>
                f.toLowerCase().startsWith('digital') && f.toLowerCase().endsWith('.exe')
            );

            if (exeFile) {
                const fullPath = path.join(folder, exeFile);
                console.log(`Found executable in ${folder}:`, fullPath);
                return fullPath;
            }
        } catch (err) {
            // silently skip folders that can't be read
        }
    }

    console.log('No matching executable found in provided folders.');
    return null;
}

async function createWindowsDesktopShortcut(exePath) {
    try {
        const desktopPath = path.join(os.homedir(), 'Desktop');
        const shortcutPath = path.join(desktopPath, 'Digital.lnk');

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
            if (error) {
                console.error('❌ Failed to create desktop shortcut:', error.message);
            } else {
                console.log('✅ Windows: Desktop shortcut created.');
            }
        });

    } catch (err) {
        console.error('❌ Error creating desktop shortcut:', err.message);
    }
}

(async () => {
    try {
        const downloadsPath = path.join(os.homedir(), 'Downloads');
        const tempDscPath = 'C:\\TempDsc';

        const exePath = await findExecutableInFolders([tempDscPath, downloadsPath]);

        if (!exePath) {
            console.error('Executable not found. Exiting...');
            return;
        }

        // Launch the app
        if (platform === 'win32') {
            exec(`start "" "${exePath}"`);
        } else if (platform === 'darwin') {
            exec(`open "${exePath}"`);
        }

        // Windows auto-run + shortcut
        if (platform === 'win32') {
            // Auto-start via VBS
            const startupPath = path.join(
                os.homedir(),
                'AppData',
                'Roaming',
                'Microsoft',
                'Windows',
                'Start Menu',
                'Programs',
                'Startup'
            );
            const vbsPath = path.join(startupPath, 'AutoStartSigner.vbs');
            const vbsContent = `Set WshShell = CreateObject("WScript.Shell")\nWshShell.Run chr(34) & "${exePath}" & chr(34), 0`;

            await fs.writeFile(vbsPath, vbsContent, 'utf8');
            console.log('✅ Windows: Auto-run VBS created.');

            // Create shortcut
            await createWindowsDesktopShortcut(exePath);

        } else if (platform === 'darwin') {
            // macOS auto-start
            const plistName = `com.user.startdsigner.plist`;
            const plistDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
            const plistPath = path.join(plistDir, plistName);

            const plistContent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.user.startdsigner</string>
  <key>ProgramArguments</key>
  <array><string>${exePath}</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><false/>
</dict>
</plist>`;

            await fs.mkdir(plistDir, { recursive: true });
            await fs.writeFile(plistPath, plistContent, 'utf8');
            exec(`launchctl load "${plistPath}"`);
            console.log('✅ macOS: Auto-start plist created and loaded.');

        } else {
            console.log('❌ Unsupported OS for auto-start.');
        }

    } catch (err) {
        console.error('❌ Auto-start setup failed:', err.message);
    }
})();
