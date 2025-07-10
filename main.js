const { Worker, isMainThread } = require('worker_threads');
const path = require('path');

if (isMainThread) {
  console.log('Main thread: Starting application...');
  const worker = new Worker(path.join(__dirname, 'worker.js'));

  worker.on('error', (err) => {
    console.error('Main thread: Worker error:', err);
  });

  worker.on('exit', (code) => {
    if (code !== 0) {
      console.error(`Main thread: Worker stopped with exit code ${code}`);
    } else {
      console.log('Main thread: Worker terminated successfully');
    }
  });

  console.log('Main thread: Worker thread started');
} else {
  console.error('Main thread file (main.js) should not run in a worker context. Please run `node main.js` directly.');
  process.exit(1); // Exit to prevent further execution in the wrong context
}