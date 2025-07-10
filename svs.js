// const path = require('path');
// const { Service } = require('node-windows');
// const signerExePath = 'C:\\TempDsc\\digital-signature-middleware-uneecops-v2.exe';

// // Create a new service object
// const svc = new Service({
//   name: 'Digital Signature Service',
//   description: 'Runs signer.exe silently on port 60001 as a background service.',
//   script: signerExePath,
//   execPath: signerExePath,
//   nodeOptions: [],
//   wait: 1,
//   grow: 0.5,
//   maxRetries: 5,
// });

// // Ensure the service is auto-started at system boot
// svc.on('install', () => {
//   console.log('✅ Service installed successfully.');
//   svc.start();
// });

// svc.on('alreadyinstalled', () => {
//   console.log('⚠️ Service already installed.');
//   svc.start();
// });

// svc.on('start', () => {
//   console.log('🚀 Service is running.');
// });

// svc.on('error', (err) => {
//   console.error('❌ Service error:', err.message);
// });

// svc.on('invalidinstallation', () => {
//   console.error('❌ Invalid service installation.');
// });

// svc.install();

// started on ......



const fs = require('fs').promises;
const path = require('path');
const os = require('os');
const { exec } = require('child_process');
const platform = process.platform;
const exePath = path.resolve('C:\\TempDsc\\digital-signature-middleware-uneecops-v2.exe');
(async () => {
  try {
    const username = os.userInfo().username;
    if (platform === 'win32') {
      exec(`start "" "${exePath}"`);
    } else if (platform === 'darwin') {
      exec(`open "${exePath}"`);
    }
    if (platform === 'win32') {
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
      console.log('Windows: Auto-run VBS created.');

    } else if (platform === 'darwin') {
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
      console.log('macOS: Auto-start plist created and loaded.');
    } else {
      console.log('Unsupported OS for auto-start.');
    }
  } catch (err) {
    console.error('Auto-start setup failed:', err.message);
  }
})();
