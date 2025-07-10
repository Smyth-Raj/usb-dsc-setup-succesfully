const fs = require('fs');
const path = require('path');

const filePath = path.resolve('C:/TempDsc/certs/data.json');

// Read JSON file
fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) {
        console.error('Error reading the file:', err.message);
        return;
    }

    try {
        const jsonData = JSON.parse(data);
        console.log('cn Name:', jsonData.cnName);
    } catch (parseErr) {
        console.error('Error parsing JSON:', parseErr.message);
    }
});

