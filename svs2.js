const fs = require('fs').promises;
const path = require('path');
const os = require('os');
const { exec } = require('child_process');
const platform = process.platform;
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

        }
    }

    console.log('No matching executable found in provided folders.');
    return null;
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
            console.log('✅ Windows: Auto-run VBS created.');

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
            console.log('✅ macOS: Auto-start plist created and loaded.');
        } else {
            console.log('❌ Unsupported OS for auto-start.');
        }

    } catch (err) {
        console.error('❌ Auto-start setup failed:', err.message);
    }
})();
