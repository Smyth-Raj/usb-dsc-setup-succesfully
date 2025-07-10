const { exec } = require('child_process');

function checkUsbDsc() {
  return new Promise((resolve, reject) => {
    exec('powershell.exe -ExecutionPolicy Bypass -File DetectUsbDsc.ps1', (error, stdout, stderr) => {
      if (error) {
        // Script returned error (exit code 1), parse JSON output anyway
        try {
          const result = JSON.parse(stdout);
          resolve(result);
        } catch {
          reject(error);
        }
        return;
      }
      try {
        const result = JSON.parse(stdout);
        resolve(result);
      } catch (e) {
        reject(e);
      }
    });
  });
}

// Usage
checkUsbDsc().then(result => {
  if (result.status === "success") {
    console.log("USB DSC is plugged in:", result.cnName);
    // Proceed to call your signing API
  } else {
    console.log("USB DSC not found. Cannot proceed.");
    // Handle no USB DSC case
  }
}).catch(err => {
  console.error("Error checking USB DSC:", err);
});
