const express = require('express');
const multer = require('multer');
const fs = require('fs').promises;
const path = require('path');
const { Worker } = require('worker_threads');
const { exec } = require('child_process');
const https = require('https');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const TEMP_DSC_PATH = path.resolve('C:\\tempDsc');
const UNSIGNED_PDF_PATH = path.join(TEMP_DSC_PATH, 'unsignedDoc.pdf');
const SIGNED_PDF_PATH = path.join(TEMP_DSC_PATH, 'DigitalSignatureDocument.pdf');
const POWERSHELL_SCRIPT = path.join(TEMP_DSC_PATH, 'signer.ps1');

app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await fs.mkdir(TEMP_DSC_PATH, { recursive: true });
      cb(null, TEMP_DSC_PATH);
    } catch (err) {
      cb(new Error(`Failed to create tempDsc folder: ${err.message}`));
    }
  },
  filename: (req, file, cb) => cb(null, 'Registration.pdf'),
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() === '.pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

let payloadResult;

async function checkDiskSpace(dir) {
  try {
    const stats = await fs.statfs(dir);
    const availableMB = (stats.bavail * stats.bsize) / (1024 * 1024);
    if (availableMB < 10) {
      throw new Error(`Insufficient disk space in ${dir}: ${availableMB.toFixed(2)} MB available`);
    }
    console.log(`Disk space check: ${availableMB.toFixed(2)} MB available in ${dir}`);
  } catch (err) {
    throw new Error(`Disk space check failed: ${err.message}`);
  }
}

async function cleanupTempFiles() {
  try {
    const files = await fs.readdir(TEMP_DSC_PATH);
    for (const file of files) {
      if (file !== 'signer.ps1' && file !== 'certMan1.p12') {
        await fs.unlink(path.join(TEMP_DSC_PATH, file));
        console.log(`Cleaned up file: ${file}`);
      }
    }
  } catch (err) {
    console.error('Cleanup error:', err.message);
  }
}

async function getSignatureInfo(dataToSign) {
  return new Promise((resolve, reject) => {
    const shell = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
    fs.access(POWERSHELL_SCRIPT, fs.constants.R_OK)
      .then(() => {
        const command = `${shell} -ExecutionPolicy Bypass -File "${POWERSHELL_SCRIPT}" -DataToSign "${dataToSign}"`;
        console.log('Executing PowerShell command:', command);
        exec(command, { windowsHide: true }, (error, stdout, stderr) => {
          console.log('PowerShell stdout:', stdout);
          console.error('PowerShell stderr:', stderr);
          if (error) {
            return reject(new Error(`PowerShell execution failed: ${error.message}\nStderr: ${stderr}`));
          }
          if (stderr && stderr.trim() !== '') {
            return reject(new Error(`PowerShell error output: ${stderr}`));
          }
          try {
            const signatureInfo = JSON.parse(stdout);
            if (signatureInfo?.signedData) {
              resolve(signatureInfo);
            } else {
              reject(new Error('Missing or malformed signature data in PowerShell output'));
            }
          } catch (parseError) {
            reject(new Error(`Error parsing PowerShell output: ${parseError.message}\nStdout: ${stdout}`));
          }
        });
      })
      .catch((err) => {
        reject(new Error(`PowerShell script not found: ${err.message}`));
      });
  });
}

app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
  const { titleList, moduleName, requestDate, stateId } = req.body;
  const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;

  if (!token) {
    return res.status(400).json({
      status: false,
      message: 'Session expired!',
      error: 'tokenId is required',
    });
  }

  if (!titleList || !Array.isArray(titleList) || titleList.length === 0) {
    return res.status(400).json({
      status: false,
      message: 'Invalid or missing titleList in request body',
      error: 'titleList must be a non-empty array',
    });
  }

  try {
    await checkDiskSpace(TEMP_DSC_PATH);
    await cleanupTempFiles();

    const api1Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ titleList, moduleName, requestDate, stateId }),
      agent: httpsAgent,
    }).then(res => res.json());

    const pdfId = api1Response.documentId;
    console.log('📄 Generated PDF ID:', pdfId);
    payloadResult = api1Response;

    if (api1Response.status === 1001 || !pdfId) {
      return res.status(500).json({
        status: false,
        message: api1Response.message || 'PDF generation failed',
        data: api1Response,
      });
    }

    const api2Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/getPdfFile', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ pdfId }),
      agent: httpsAgent,
    }).then(res => res.json());

    const inputBase64 = api2Response.base64;
    if (!inputBase64) {
      return res.status(500).json({
        status: false,
        message: 'Data not received from server, please click on Approve with DSC button.',
        data: api2Response,
      });
    }

    await fs.mkdir(TEMP_DSC_PATH, { recursive: true });
    const base64Data = inputBase64.replace(/^data:application\/pdf;base64,/, '');
    console.log('Writing unsigned PDF to:', UNSIGNED_PDF_PATH);
    await fs.writeFile(UNSIGNED_PDF_PATH, Buffer.from(base64Data, 'base64'));

    console.log(`✅ PDF saved as unsignedDoc.pdf at: ${UNSIGNED_PDF_PATH}`);
    res.status(200).json({
      status: true,
      message: 'Document generated successfully.',
      path: UNSIGNED_PDF_PATH,
      data: { generateResponse: api1Response, pdfFileResponse: api2Response },
    });
  } catch (error) {
    console.error('❌ Error during API calls or file save:', error.message);
    res.status(error.response?.status || 500).json({
      status: false,
      message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
      error: error.message,
      responseData: error.response?.data || null,
    });
  }
});

const formatTime = (d) =>
  `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')} IST`;

app.post('/middleware/SignUsbDSC', async (req, res) => {
  try {
    console.log(`###################################### payloadResult.esignId ${payloadResult.esignId}`);
    const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;
    if (!token) {
      return res.status(401).json({
        status: false,
        code: 401,
        data: null,
        message: 'Session expired!',
      });
    }

    const tokenValidatedAt = new Date();
    console.log('Token validated at:', formatTime(tokenValidatedAt));

    if (!payloadResult?.esignId) {
      return res.status(400).json({
        status: false,
        code: 400,
        data: null,
        error: error,
        message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
      });
    }

    const processStart = Date.now();
    const processStartTime = new Date();
    console.log('🚀 Process started at:', formatTime(processStartTime));

    try {
      const accessCheckStart = new Date();
      console.log('Checking file access at:', formatTime(accessCheckStart));
      await checkDiskSpace(TEMP_DSC_PATH);
      await fs.access(UNSIGNED_PDF_PATH, fs.constants.R_OK);
      const accessCheckEnd = new Date();
      console.log('File access confirmed at:', formatTime(accessCheckEnd));
    } catch (err) {
      console.error('File access error:', err.message);
      return res.status(500).json({
        status: false,
        code: 500,
        data: null,
        message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
        error: `File access failed: ${err.message}`,
      });
    }

    const signingStart = new Date();
    console.log('USB DSC Signing started at:', formatTime(signingStart));
    const signatureInfo = await getSignatureInfo('USB_DSC');
    await new Promise((resolve, reject) => {
      const worker = new Worker(path.join(__dirname, 'sign_worker.js'), {
        workerData: {
          task: 'usbSign',
          inputPdfPath: UNSIGNED_PDF_PATH,
          outputPdfPath: SIGNED_PDF_PATH,
          signatureInfo,
        },
      });

      worker.on('message', (msg) => {
        if (msg.status === 'success') {
          console.log('USB DSC Signing completed at:', formatTime(new Date()));
          resolve();
        } else {
          reject(new Error(msg.message));
        }
      });

      worker.on('error', (err) => {
        console.error('USB DSC worker error:', err);
        reject(err);
      });

      worker.on('exit', (code) => {
        if (code !== 0) {
          console.error(`USB DSC worker stopped with exit code ${code}`);
          reject(new Error(`USB DSC worker stopped with exit code ${code}`));
        }
      });
    });

    const certSignStart = new Date();
    console.log('Certificate Signing started at:', formatTime(certSignStart));
    await new Promise((resolve, reject) => {
      const worker = new Worker(path.join(__dirname, 'sign_worker.js'), {
        workerData: {
          task: 'certSign',
          certInfo: {
            validFrom: new Date().toISOString(),
            validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            cnName: 'Digital Signer',
          },
        },
      });

      worker.on('message', (msg) => {
        if (msg.status === 'success') {
          console.log('Certificate Signing completed at:', formatTime(new Date()));
          resolve();
        } else {
          reject(new Error(msg.message));
        }
      });

      worker.on('error', (err) => {
        console.error('Cert worker error:', err);
        reject(err);
      });

      worker.on('exit', (code) => {
        if (code !== 0) {
          console.error(`Cert worker stopped with exit code ${code}`);
          reject(new Error(`Cert worker stopped with exit code ${code}`));
        }
      });
    });

    const fileReadStart = new Date();
    console.log('Reading signed PDF at:', formatTime(fileReadStart));
    const pdfBuffer = await fs.readFile(SIGNED_PDF_PATH);
    const base64Pdf = pdfBuffer.toString('base64');
    const fileReadEnd = new Date();
    console.log('convertion hashed generated at:', formatTime(fileReadEnd));

    const payload = {
      base64Pdf,
      signerName: req.body.signerName || '',
      espTxnID: payloadResult.esignId,
    };

    const uploadStart = new Date();
    console.log('Uploading PDF at:', formatTime(uploadStart));
    const uploadResponse = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/uploadPdf', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
      agent: httpsAgent,
    });

    const uploadEnd = new Date();
    console.log('Upload completed at:', formatTime(uploadEnd));

    if (uploadResponse.status !== 200) {
      return res.status(500).json({
        status: false,
        code: 500,
        data: null,
        message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
        error: `Upload API failed with status ${uploadResponse.status}`,
      });
    }

    const processEnd = Date.now();
    const processEndTime = new Date();
    const durationMs = processEnd - processStart;

    console.log('Process ended at:', formatTime(processEndTime));
    console.log(`Total Time Taken: ${durationMs} ms`);

    await cleanupTempFiles();

    res.status(200).json({
      status: true,
      code: 200,
      data: SIGNED_PDF_PATH,
      message: 'Document is signed with DSC.',
    });
  } catch (err) {
    console.error('❌ Route error at:', formatTime(new Date()));
    console.error('❌ Error message:', err.message || 'Unknown error');
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
      error: err.message || 'Unknown error',
    });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`UNEECOPS TECHNOLOGIES LTD : Digital Signature : PORT : ${PORT}`);
});