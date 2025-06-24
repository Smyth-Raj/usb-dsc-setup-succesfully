const fsPromises = require('fs').promises;
const fs = require('fs');
const path = require('path');

const LOG_FILE_PATH = path.join('C:\\tempDsc', 'error.logs');
let logFileInitialized = false;

async function ensureLogFile() {
  if (logFileInitialized) return;

  try {
    await fsPromises.mkdir(path.dirname(LOG_FILE_PATH), { recursive: true });
    try {
      await fsPromises.access(LOG_FILE_PATH, fs.constants.W_OK);
    } catch {
      await fsPromises.writeFile(LOG_FILE_PATH, '');
    }
    logFileInitialized = true;
  } catch (err) {
    console.error(`Failed to initialize log file: ${err.message}`);
    logFileInitialized = false;
    throw err;
  }
}

function formatTime(d) {
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;
}

async function error(message, stack = '') {
  const timestamp = formatTime(new Date());
  const logMessage = `[${timestamp}] ERROR: ${message}\n${stack ? `Stack: ${stack}\n` : ''}\n`;
  try {
    if (!logFileInitialized) {
      await ensureLogFile();
    }
    await fsPromises.appendFile(LOG_FILE_PATH, logMessage);
  } catch (err) {
    console.error(`Failed to write to log file: ${err.message}`);
  }
}

module.exports = { error };