const { exec } = require('child_process');
const path = require('path');

// Paths to the executables in C:\tempDsc
const certGeneratorPath = path.join('C:', 'tempDsc', 'cert-gernrator.exe');
const digitalSignaturePath = path.join('C:', 'tempDsc', 'digital-signature-middleware-uneecops.exe');

// Function to execute a command and return a promise
const runCommand = (command) => {
  return new Promise((resolve, reject) => {
    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error(`Error executing ${command}: ${error.message}`);
        return reject(error);
      }
      if (stderr) {
        console.error(`Stderr: ${stderr}`);
      }
      console.log(`Stdout: ${stdout}`);
      resolve();
    });
  });
};

// Main function to run both executables sequentially
async function runExecutables() {
  try {
    console.log('Running cert-gernrator.exe...');
    await runCommand(certGeneratorPath);
   console.log('cert-gernrator.exe executed successfully.')

    console.log('Running digital-signature-middleware-uneecops.exe...');
    await runCommand(digitalSignaturePath);
    console.log('digital-signature-middleware-uneecops.exe executed successfully.');
  } catch (error) {
    console.error('Execution failed:', error);
    process.exit(1);
  }
}

// Execute the main function
runExecutables();