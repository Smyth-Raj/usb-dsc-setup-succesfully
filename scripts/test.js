const fs = require('fs').promises;
const scriptPath = 'C:\\tempDsc\\DetectUsbDsc.ps1';
async function checkScript() {
  try {
    await fs.access(scriptPath, fs.constants.R_OK);
    console.log('Script exists and is readable');
  } catch (err) {
    console.error('Script access error:', err.message);
  }
}
checkScript();