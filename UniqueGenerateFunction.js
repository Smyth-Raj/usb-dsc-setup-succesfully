const fs = require('fs').promises;

async function generateUniqueIdFromFileDecimal() {
  try {
    const filePath = 'C:/TempDsc/certs/data.json';
    const data = await fs.readFile(filePath, 'utf8');
    console.log(data)
    const jsonData = JSON.parse(data);

    const { serial, SigningDateStr, SigningTimeStr } = jsonData;

    if (!serial || !SigningDateStr || !SigningTimeStr) {
      throw new Error('Missing required fields: serial, SigningDateStr, or SigningTimeStr');
    }

    const uniqueId =
      BigInt('0x' + serial).toString() +
      SigningDateStr.split('-').reverse().join('') +
      SigningTimeStr.replace(/:/g, '');

    console.log('Unique ID:', uniqueId);
  } catch (err) {
    console.error('Error:', err.message);
  }
}

async function generateRawCombinedId() {
  try {
    const filePath = 'C:/TempDsc/certs/data.json';
    const data = await fs.readFile(filePath, 'utf8');
    console.log(data);
    const { serial, SigningDateStr, SigningTimeStr } = JSON.parse(data);

    if (!serial || !SigningDateStr || !SigningTimeStr) {
      throw new Error('Missing required fields: serial, SigningDateStr, or SigningTimeStr');
    }

    const formattedDate = SigningDateStr.split('-').reverse().join(''); 
    const formattedTime = SigningTimeStr.replace(/:/g, '');             

    const rawCombinedId = serial + formattedDate + formattedTime;
    console.log('Raw Combined ID:', rawCombinedId);
  } catch (err) {
    console.error('Error:', err.message);
  }
}

generateRawCombinedId();
// generateUniqueIdFromFileDecimal();