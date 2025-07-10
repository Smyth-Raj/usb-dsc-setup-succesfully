// popup.js
const { exec } = require('child_process');

function showPopup(message, title = "Notification") {
  const cmd = `powershell -Command "Add-Type -AssemblyName PresentationFramework;` +
              `[System.Windows.MessageBox]::Show('${message}', '${title}', 'OK', 'Information')"`;            

  exec(cmd, (err, stdout, stderr) => {
    if (err) console.error("Popup Error:", err);
  });
}

module.exports = showPopup; // ✅ DO NOT wrap in { showPopup }
