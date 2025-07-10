

/**
 *          RAJENDRA VERMA : UTL 1927 :    6-6-2025
            last Modification: Date : 7-7-2025

 */

const express = require('express');
const { Worker } = require('worker_threads');
const os = require('os');
const SignPdf = require('node-signpdf').default;
const forge = require('node-forge');
const fetch = require('node-fetch');
const multer = require('multer');
const path = require('path');
const https = require('https');
const fs = require('fs').promises;
const fsp = require('fs');
const cors = require('cors');
const logger = require('./logger');
const say = require('say'); // Text-to-Speech
const {
  PDFDocument,
  rgb,
  StandardFonts,
  PDFName,
  PDFNumber,
  PDFHexString,
  PDFString,
  PDFArray,
} = require('pdf-lib');

const app = express();
const TEMP_DSC_PATH = path.resolve('C:\\tempDsc');
const UNSIGNED_PDF_PATH = path.join(TEMP_DSC_PATH, 'unsignedDoc.pdf');
const SIGNED_PDF_PATH = path.join(TEMP_DSC_PATH, 'DigitalSignatureDocument.pdf');
const CERT_PATH = path.join(TEMP_DSC_PATH, 'certMan1.p12');
const CHECKMARK_PATH = path.resolve(__dirname, 'checkmark.png');
const POWERSHELL_SCRIPT = path.join('C:\\tempDsc', 'signer.ps1');
const WORKER_SCRIPT_PATH = path.resolve(__dirname, 'signingWorker.js');

app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const httpsAgent = new https.Agent({ rejectUnauthorized: false });
const formatTime = (d) =>
  `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await fs.mkdir(TEMP_DSC_PATH, { recursive: true });
      cb(null, TEMP_DSC_PATH);
    } catch (err) {
      logger.error(`[Multer] Failed to create tempDsc folder: ${err.message}`, err.stack);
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
      logger.error('[Multer] Invalid file type: Only PDF files are allowed');
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

let payloadResult;

async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = 'USB_DSC' }) {
  try {
    await runWorker('signPdfWithUsbToken', { inputPdfPath, outputPdfPath, dataToSign });
  } catch (err) {
    logger.error(`[signPdfWithUsbToken] Failed: ${err.message}`, err.stack);
    throw new Error(`USB DSC signing failed: ${err.message}`);
  }
}

async function signPdfWithCert() {
  try {
    await runWorker('signPdfWithCert', { inputPdfPath: SIGNED_PDF_PATH, outputPdfPath: SIGNED_PDF_PATH, certPath: CERT_PATH });
  } catch (err) {
    logger.error(`[signPdfWithCert] Failed: ${err.message}`, err.stack);
    throw new Error(`Certificate signing failed: ${err.message}`);
  }
}
const tempDscCleanup = async () => {
  try {
    await fs.rm(TEMP_DSC_PATH, { recursive: true, force: true });
    console.log('Temporary DSC files cleaned up successfully.');
  } catch (err) {
    console.error('Error cleaning up temporary DSC files:', err.message);
  }
};
function runWorker(task, data) {
  return new Promise((resolve, reject) => {
    try {
      const worker = new Worker(WORKER_SCRIPT_PATH, {
        workerData: {
          task,
          ...data,
          TEMP_DSC_PATH,
          CHECKMARK_PATH,
          POWERSHELL_SCRIPT,
        },
      });

      worker.on('message', (message) => {
        if (message.status === 'success') {
          resolve();
        } else {
          logger.error(`[Worker:${task}] Error: ${message.message}`);
          reject(new Error(message.message));
        }
      });

      worker.on('error', (err) => {
        logger.error(`[Worker:${task}] Error: ${err.message}`, err.stack);
        reject(err);
      });

      worker.on('exit', (code) => {
        if (code !== 0) {
          const errMsg = `[Worker:${task}] Stopped with exit code ${code}`;
          logger.error(errMsg);
          reject(new Error(errMsg));
        }
      });
    } catch (err) {
      logger.error(`[Worker:${task}] Failed to create: ${err.message}`, err.stack);
      reject(new Error(`Failed to create worker: ${err.message}`));
    }
  });
}

app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
  /**
   * 
   *    @Description : This endpoint generates a PDF document using the USB DSC.
 *      @Method : POST    
 *      @Call : generatePdf API to create the PDF document. 
 *              Ensure that the requestData contains all necessary fields required by the API.
 *              The API should return a response containing documentId and esignId.
 *      @Response : The response should include the generated PDF document ID and other dscID.
 *              If the response indicates an error or missing fields, handle it gracefully and return an appropriate error message.
 *      @Error Handling : If the API call fails or returns an error, log the error and return a 500 status with an appropriate message.
 * *    @File Handling : If the API call is successful, save the PDF document to a temporary location.
 * 
 *      @Body : requestData should contain the necessary fields for generating the document.
 *           Ensure that the request body is structured correctly before proceeding.
 * 
 */
  const requestData = req.body;
  const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;
  // token validations

  if (!token) {
    logger.error('[usbDscGenerateDocument] Session expired: tokenId is required');
    return res.status(400).json({
      status: false,
      message: 'Session expired! Please provide a valid token.',
      error: 'tokenId is required',
    });
  }

  try {
    logger.error('[usbDscGenerateDocument] Received requestData:', JSON.stringify(requestData));
    /**
     * @Call : generatePdf API to create the PDF document.
        https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf : Post request to generate PDF  
     */

    if (!requestData || Object.keys(requestData).length === 0) {
      logger.error('[usbDscGenerateDocument] Invalid requestData: Request body is empty or missing');
      return res.status(400).json({
        status: false,
        message: 'Invalid request data. Please provide the necessary fields.',
        error: 'Request body is empty or missing',
      });
    }

    logger.error('[usbDscGenerateDocument] Starting PDF generation with requestData:', JSON.stringify(requestData));
    const api1Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ ...requestData, }),
      agent: httpsAgent,
    }).then(res => res.json());

    const pdfId = api1Response.documentId;
    const esignId = api1Response.esignId;
    console.log('📄 Generated PDF ID:', pdfId, 'esignId:', esignId);
    payloadResult = api1Response;
    console.log(api1Response);
    if (api1Response.status === 1001 || !pdfId || !esignId) {
      logger.error(`[usbDscGenerateDocument] PDF generation failed: ${api1Response.message || 'Unknown error'}`, JSON.stringify(api1Response));
      return res.status(500).json({
        status: false,
        message: api1Response.message || 'PDF generation failed due to invalid response',
        data: api1Response,
        error: !pdfId ? 'Missing documentId' : !esignId ? 'Missing esignId' : 'Invalid status',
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
      logger.error('[usbDscGenerateDocument] Data not received from server for PDF file', JSON.stringify(api2Response));
      return res.status(500).json({
        status: false,
        message: 'Data not received from server, please click on Approve with DSC button.',
        data: api2Response,
        error: 'Missing base64 data',
      });
    }

    await fs.mkdir(TEMP_DSC_PATH, { recursive: true });
    const base64Data = inputBase64.replace(/^data:application\/pdf;base64,/, '');
    await fs.writeFile(UNSIGNED_PDF_PATH, Buffer.from(base64Data, 'base64'));
    logger.error('[usbDscGenerateDocument] PDF file saved successfully at:', UNSIGNED_PDF_PATH);
    const message = "Document is generated successfully."
    say.speak(message, 'Microsoft David Desktop', 1.0, (err) => {
    if (err) {
      console.error('Speech failed:', err);
    } else {
      console.log('Spoken:', message);
    }
  });
    res.status(200).json({
      status: true,
      message: 'Document generated successfully.',
      path: UNSIGNED_PDF_PATH,
      data: { generateResponse: api1Response, pdfFileResponse: api2Response },
    });

  } catch (error) {
    logger.error(`[usbDscGenerateDocument] Error during API calls or file save: ${error.message}`, error.stack);
    res.status(error.response?.status || 500).json({
      status: false,
      message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
      error: error.message,
      responseData: error.response?.data || null,
    });
  }
});

app.post('/middleware/SignUsbDSC', async (req, res) => {
  try {
    const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;
    if (!token) {
      logger.error('[SignUsbDSC] Session expired: No authorization token provided');
      return res.status(401).json({
        status: false,
        code: 401,
        data: null,
        message: 'Session expired! Please provide a valid token.',
      });
    }

    const tokenValidatedAt = new Date();
    console.log('Token validated at:', formatTime(tokenValidatedAt));

    if (!payloadResult?.esignId) {
      logger.error('[SignUsbDSC] Missing esignId in payloadResult', JSON.stringify(payloadResult));
      return res.status(400).json({
        status: false,
        code: 400,
        data: null,
        message: 'Document could not be generated due to missing esignId. Please generate the document first.',
        error: 'Missing esignId',
      });
    }

    const processStart = Date.now();
    const processStartTime = new Date();
    console.log('🚀 Process started at:', formatTime(processStartTime));

    try {
      const accessCheckStart = new Date();
      console.log('Checking file access at:', formatTime(accessCheckStart));

      await fs.access(UNSIGNED_PDF_PATH, fsp.constants.R_OK);

      const accessCheckEnd = new Date();
      console.log('File access confirmed at:', formatTime(accessCheckEnd));
    } catch (err) {
      logger.error(`[SignUsbDSC] File access failed for ${UNSIGNED_PDF_PATH}: ${err.message}`, err.stack);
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
    await signPdfWithUsbToken({ inputPdfPath: UNSIGNED_PDF_PATH, outputPdfPath: SIGNED_PDF_PATH, dataToSign: 'USB_DSC' });
    const signingEnd = new Date();
    console.log('USB DSC Signing completed at:', formatTime(signingEnd));

    const certSignStart = new Date();
    console.log('Certificate Signing started at:', formatTime(certSignStart));
    await signPdfWithCert();
    const certSignEnd = new Date();
    console.log('Certificate Signing completed at:', formatTime(certSignEnd));

    const fileReadStart = new Date();
    console.log('Reading signed PDF at:', formatTime(fileReadStart));
    const pdfBuffer = await fs.readFile(SIGNED_PDF_PATH);
    const base64Pdf = pdfBuffer.toString('base64');
    const fileReadEnd = new Date();
    console.log('hashedsigned generated at:', formatTime(fileReadEnd));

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
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      agent: httpsAgent,
    });

    const uploadEnd = new Date();
    console.log('Upload completed at:', formatTime(uploadEnd));

    if (uploadResponse.status !== 200) {
      logger.error(`[UploadPdf] API failed with status ${uploadResponse.status}: ${await uploadResponse.text()}`);
      return res.status(500).json({
        status: 'error',
        code: 500,
        data: null,
        message: 'Document could not be uploaded due to technical error.',
        error: `Upload API failed with status ${uploadResponse.status}`,
      });
    }

    const processEnd = Date.now();
    const processEndTime = new Date();
    const durationMs = processEnd - processStart;

    console.log('Process ended at:', formatTime(processEndTime));
    console.log(`Total Time Taken: ${durationMs} ms`);
    const message = "Document is signed with DSC."
      say.speak(message, 'Microsoft David Desktop', 1.0, (err) => {
    if (err) {
      console.error('Speech failed:', err);
    } else {
      console.log('Spoken:', message);
    }
  });

    res.status(200).json({
      status: true,
      code: 200,
      data: SIGNED_PDF_PATH,
      message: message,
    });
  } catch (err) {
    logger.error(`[SignUsbDSC] Failed at ${formatTime(new Date())}: ${err.message} for script path ${POWERSHELL_SCRIPT}`, err.stack);
    res.status(500).json({
      status: 'error',
      code: 500,
      data: null,
      message: 'Document signing failed due to technical error, please ensure signer.ps1 is in C:\\tempDsc and reinsert USB DSC.',
      error: err.message,
    });
  }
}); 

app.get('/middleware/health', (req, res) => {
  res.status(200).json({    
    status: true,
    message: 'Digital Signature Middleware is running',
    timestamp: new Date().toISOString(),
  });   
});

const PORT = process.env.PORT || 60001;
app.listen(PORT, () => {
  console.log(`UNEECOPS TECHNOLOGIES LTD : Digital Signature : PORT ${PORT}`);
});
