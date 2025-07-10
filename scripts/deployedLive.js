const express = require('express');
const multer = require('multer');
const fs = require('fs').promises;
const path = require('path');
const SignPdf = require('node-signpdf').default;
const forge = require('node-forge');
const https = require('https');
const os = require('os');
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
const cors = require('cors');
const fetch = require('node-fetch');
const usb = require('usb'); // For USB detection
const winston = require('winston'); // For logging
const NodeCache = require('node-cache'); // For in-memory caching
require('dotenv').config(); // Load environment variables

const app = express();
const httpsAgent = new https.Agent({ rejectUnauthorized: false, keepAlive: true }); // Keep-alive for HTTP pooling
const cache = new NodeCache({ stdTTL: 600, checkperiod: 120 }); // Cache with 10-min TTL
const tempDscPath = process.env.TEMP_DSC_PATH || path.join(os.tmpdir(), 'dsc');
const certPath = process.env.CERT_PATH || path.join(tempDscPath, 'certMan1.p12');

// Logger setup
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: path.join(tempDscPath, 'app.log') }),
    new winston.transports.Console(),
  ],
});

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await fs.mkdir(tempDscPath, { recursive: true });
      cb(null, tempDscPath);
    } catch (err) {
      cb(new Error(`Failed to create tempDsc folder: ${err.message}`));
    }
  },
  filename: (req, file, cb) => cb(null, 'Registration.pdf'),
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    path.extname(file.originalname).toLowerCase() === '.pdf'
      ? cb(null, true)
      : cb(new Error('Only PDF files are allowed'));
  },
});

let payloadResult;
let cachedCertInfo;

async function checkUsbDsc() {
  const cacheKey = 'usb_dsc_result';
  const cachedResult = cache.get(cacheKey);
  if (cachedResult) return cachedResult;

  try {
    const devices = usb.getDeviceList();
    const dscDevice = devices.find((device) => {
      // Example: Check for specific USB vendor/product IDs (adjust as needed)
      return device.deviceDescriptor.idVendor === 0x1234; // Replace with actual DSC vendor ID
    });

    const result = dscDevice
      ? { status: 'success', message: 'USB DSC detected' }
      : { status: 'error', message: 'No USB DSC found' };

    cache.set(cacheKey, result);
    return result;
  } catch (err) {
    logger.error('USB detection error:', err.message);
    throw new Error(`USB detection failed: ${err.message}`);
  }
}

async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = 'USB_DSC' }) {
  async function getSignatureInfo(dataToSign) {
    try {
      const certBuffer = await fs.readFile(certPath);
      const p12Asn1 = forge.asn1.fromDer(certBuffer.toString('binary'));
      const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, process.env.CERT_PASSWORD || '');
      const keyBags = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag });
      const key = keyBags[forge.pki.oids.pkcs8ShroudedKeyBag][0].key;
      const signature = forge.md.sha256.create().update(dataToSign).digest().bytes();
      const signedData = forge.pki.rsa.sign(signature, key, 'RSASSA-PKCS1-V1_5');
      return { signedData: forge.util.encode64(signedData), cnName: cachedCertInfo?.cnName || 'Unknown' };
    } catch (err) {
      throw new Error(`Signature generation failed: ${err.message}`);
    }
  }

  async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
    const [pdfBytes, tickImageBytes] = await Promise.all([
      fs.readFile(pdfPath),
      fs.readFile(path.join(__dirname, 'checkmark.png')).catch(() => Buffer.alloc(0)), // Fallback if image is missing
    ]);
    const pdfDoc = await PDFDocument.load(pdfBytes, { updateMetadata: false }); // Optimize PDF loading
    const [helveticaBold, tickImage] = await Promise.all([
      pdfDoc.embedFont(StandardFonts.HelveticaBold),
      tickImageBytes.length ? pdfDoc.embedPng(tickImageBytes) : null,
    ]);

    const signaturePage = pdfDoc.getPages().slice(-1)[0];
    const { width } = signaturePage.getSize();
    const boxX = width - 226;
    const boxY = 300;
    const now = new Date();
    const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const textSize = 13;
    const padding = 20;
    const lineHeight = 18;
    const texts = ['Digitally Signed by', certificateInfo.cnName || 'Unknown', `Date: ${dateStr}`, timeStr];
    const textWidths = texts.map((text) => helveticaBold.widthOfTextAtSize(text, textSize));
    const dynamicWidth = Math.ceil(Math.max(...textWidths) + padding + 30);
    const dynamicHeight = 4 * lineHeight + 30;

    signaturePage.drawRectangle({
      x: boxX,
      y: boxY,
      width: dynamicWidth,
      height: dynamicHeight,
      borderColor: rgb(0, 0.5, 0),
      borderWidth: 2,
      color: rgb(0.95, 1, 0.95),
    });
    if (tickImage) {
      signaturePage.drawImage(tickImage, {
        x: boxX + 8,
        y: boxY + dynamicHeight - 28,
        width: 25,
        height: 16,
      });
    }
    texts.forEach((text, i) => {
      signaturePage.drawText(text, {
        x: boxX + 40,
        y: boxY + dynamicHeight - 20 - i * 15,
        size: textSize,
        font: helveticaBold,
        color: rgb(0, 0.3, 0),
      });
    });

    const linkAnnotation = pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
      Border: [0, 0, 0],
    });
    const linkRef = pdfDoc.context.register(linkAnnotation);
    const annots = signaturePage.node.get(PDFName.of('Annots')) || pdfDoc.context.obj([]);
    annots.push(linkRef);
    signaturePage.node.set(PDFName.of('Annots'), annots);

    await fs.writeFile(outputPath, await pdfDoc.save({ useObjectStreams: false }));
    logger.info('Digital Signature completed');
  }

  await fs.mkdir(tempDscPath, { recursive: true });
  const signatureInfo = await getSignatureInfo(dataToSign);
  await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPath);
}

async function signPdfWithCert(pdfPath = path.join(tempDscPath, 'DigitalSignatureDocument.pdf'), certPath = process.env.CERT_PATH || path.join(tempDscPath, 'certMan1.p12')) {
  const formatDate = (date) => {
    if (!(date instanceof Date) || isNaN(date)) return '';
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    const hours = String(date.getUTCHours()).padStart(2, '0');
    const minutes = String(date.getUTCMinutes()).padStart(2, '0');
    const seconds = String(date.getUTCSeconds()).padStart(2, '0');
    const offsetMinutes = -date.getTimezoneOffset();
    const offsetSign = offsetMinutes >= 0 ? '+' : '-';
    const offsetHours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, '0');
    const offsetMins = String(Math.abs(offsetMinutes) % 60).padStart(2, '0');
    return `D:${year}${month}${day}${hours}${minutes}${seconds}${offsetSign}${offsetHours}'${offsetMins}'`;
  };

  class PDFArrayCustom extends PDFArray {
    static withContext(context) {
      return new PDFArrayCustom(context);
    }
    clone(context) {
      const clone = PDFArrayCustom.withContext(context || this.context);
      for (let idx = 0, len = this.size(); idx < len; idx++) clone.push(this.array[idx]);
      return clone;
    }
    toString() {
      return '[' + this.array.map((item, i) => item.toString() + (i < this.size() - 1 ? ' ' : '')).join('') + ']';
    }
    sizeInBytes() {
      return 2 + this.array.reduce((size, item, i) => size + item.sizeInBytes() + (i < this.size() - 1 ? 1 : 0), 0);
    }
    copyBytesInto(buffer, offset) {
      buffer[offset++] = require('pdf-lib').CharCodes.LeftSquareBracket;
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        offset += this.get(idx).copyBytesInto(buffer, offset);
        if (idx < len - 1) buffer[offset++] = require('pdf-lib').CharCodes.Space;
      }
      buffer[offset++] = require('pdf-lib').CharCodes.RightSquareBracket;
      return offset;
    }
  }

  class SignPDF {
    constructor(pdfFile, certFile, certInfo = {}) {
      this.pdfFile = pdfFile;
      this.certFile = certFile;
      this.certInfo = certInfo;
    }

    async signPDF() {
      const [pdfDoc, certificate] = await Promise.all([fs.readFile(this.pdfFile), fs.readFile(this.certFile)]);
      const newPDF = await this._addPlaceholder(pdfDoc);
      return SignPdf.sign(newPDF, certificate);
    }

    async _addPlaceholder(pdfDoc) {
      const loadedPdf = await PDFDocument.load(pdfDoc, { updateMetadata: false });
      const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
      ByteRange.push(PDFNumber.of(0), PDFName.of('**********'), PDFName.of('**********'), PDFName.of('**********'));
      const signaturePage = loadedPdf.getPages().slice(-1)[0];
      const signaturePlaceholder = PDFHexString.of('A'.repeat(8000));
      const { width } = signaturePage.getSize();
      const boxX = width - 226;
      const boxY = 300;
      const helveticaBold = await loadedPdf.embedFont(StandardFonts.HelveticaBold);
      const now = new Date();
      const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      const textSize = 13;
      const padding = 20;
      const lineHeight = 18;
      const texts = ['Digitally Signed by', this.certInfo.cnName || 'Unknown', `Date: ${dateStr}`, timeStr];
      const textWidths = texts.map((text) => helveticaBold.widthOfTextAtSize(text, textSize));
      const dynamicWidth = Math.ceil(Math.max(...textWidths) + padding + 30);
      const dynamicHeight = 4 * lineHeight + 30;

      if (!cachedCertInfo) {
        try {
          const p12Asn1 = forge.asn1.fromDer((await fs.readFile(this.certFile)).toString('binary'));
          const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, process.env.CERT_PASSWORD || '');
          const cert = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag][0].cert;
          cachedCertInfo = {
            validFrom: cert.validity.notBefore.toISOString(),
            validTo: cert.validity.notAfter.toISOString(),
            cnName: cert.subject.getField('CN')?.value || 'Unknown',
          };
          if (new Date(cachedCertInfo.validFrom) > now || new Date(cachedCertInfo.validTo) < now) {
            throw new Error('Certificate is not currently valid');
          }
        } catch (err) {
          logger.error('Certificate validation error:', err.message);
          cachedCertInfo = {
            validFrom: new Date().toISOString(),
            validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            cnName: 'Unknown',
          };
        }
      }
      const { validFrom, validTo, cnName } = cachedCertInfo;

      const signatureDict = loadedPdf.context.obj({
        Type: 'Sig',
        Filter: 'Adobe.PPKLite',
        SubFilter: 'adbe.pkcs7.detached',
        ByteRange,
        Contents: signaturePlaceholder,
        Reason: PDFString.of('Digitally Signed'),
        Name: PDFString.of(cnName),
        M: PDFString.of(formatDate(now)),
        ValidFrom: PDFString.of(formatDate(new Date(validFrom))),
        ValidTo: PDFString.of(formatDate(new Date(validTo))),
      });
      const signatureDictRef = loadedPdf.context.register(signatureDict);
      const widgetDict = loadedPdf.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Sig',
        Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
        V: signatureDictRef,
        T: PDFString.of('Digital Signature'),
        F: PDFNumber.of(132),
        P: signaturePage.ref,
        AP: loadedPdf.context.obj({ N: signatureDictRef }),
      });
      const widgetDictRef = loadedPdf.context.register(widgetDict);
      const pageAnnots = signaturePage.node.lookup(PDFName.of('Annots')) || loadedPdf.context.obj([]);
      pageAnnots.push(widgetDictRef);
      signaturePage.node.set(PDFName.of('Annots'), pageAnnots);

      let acroForm = loadedPdf.catalog.lookup(PDFName.of('AcroForm'));
      if (!acroForm) {
        acroForm = loadedPdf.context.obj({
          SigFlags: PDFNumber.of(3),
          Fields: loadedPdf.context.obj([widgetDictRef]),
        });
        loadedPdf.catalog.set(PDFName.of('AcroForm'), loadedPdf.context.register(acroForm));
      } else {
        let fields = acroForm.lookup(PDFName.of('Fields')) || loadedPdf.context.obj([]);
        if (!fields.includes(widgetDictRef)) fields.push(widgetDictRef);
        acroForm.set(PDFName.of('Fields'), fields);
        acroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
      }

      return SignPDF.unit8ToBuffer(await loadedPdf.save({ useObjectStreams: false }));
    }

    static unit8ToBuffer(unit8) {
      return Buffer.from(unit8);
    }
  }

  try {
    await fs.access(certPath, fs.constants.R_OK);
    const pdfBuffer = new SignPDF(pdfPath, certPath, cachedCertInfo || {});
    const signedDocs = await pdfBuffer.signPDF();
    const writeStream = require('fs').createWriteStream(pdfPath);
    writeStream.write(signedDocs);
    await new Promise((resolve, reject) => {
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    });
  } catch (err) {
    logger.error('Failed to sign PDF:', err.message);
    throw err;
  }
}

app.post('/middleware/SignUsbDSC', async (req, res) => {
  try {
    const token = req.headers['authorization']?.split('Bearer ')[1];
    if (!token) throw new Error('Session expired!');

    const inputPdfPath = path.join(tempDscPath, 'unsignedDoc.pdf');
    const outputPdfPath = path.join(tempDscPath, 'DigitalSignatureDocument.pdf');

    await fs.access(inputPdfPath).catch(() => {
      throw new Error('Document could not be generated, please click on Approve with DSC button.');
    });

    if (!payloadResult?.esignId) throw new Error('DSC not recognized, please reinsert DSC.');

    logger.info('Middleware Connected Successfully', { esignId: payloadResult.esignId });

    await Promise.all([
      signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign: 'USB_DSC' }),
      fs.access(certPath).then(() => signPdfWithCert(inputPdfPath, certPath)),
    ]);

    const pdfBuffer = await fs.readFile(outputPdfPath);
    const base64Pdf = pdfBuffer.toString('base64');

    const payload = {
      base64Pdf,
      signerName: req.body.signerName || '',
      espTxnID: payloadResult.esignId,
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5-second timeout
    const uploadResponse = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/uploadPdf', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      agent: httpsAgent,
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (uploadResponse.status !== 200) {
      throw new Error(`Upload API failed with status ${uploadResponse.status}`);
    }

    const uploadResult = await uploadResponse.json();
    logger.info('Upload Response:', uploadResult);

    res.status(200).json({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'Document is signed with DSC.',
    });
  } catch (err) {
    logger.error('Route error:', err.message);
    res.status(err.message.includes('Session expired') ? 401 : 500).json({
      status: false,
      code: err.message.includes('Session expired') ? 401 : 500,
      data: null,
      message: 'Document could not be generated due to technical error, please click on Approve with DSC button.',
      error: err.message,
    });
  }
});

app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
  const { titleList, moduleName, requestDate, stateId } = req.body;
  const tokenId = req.headers['authorization']?.split('Bearer ')[1];

  try {
    if (!titleList || !Array.isArray(titleList) || !titleList.length) {
      throw new Error('titleList must be a non-empty array');
    }

    const [usbDscResult] = await Promise.all([
      checkUsbDsc(),
      fs.mkdir(tempDscPath, { recursive: true }),
    ]);

    if (usbDscResult.status !== 'success') {
      return res.status(400).json({
        status: false,
        code: 400,
        message: usbDscResult.message || 'Unsupported platform',
        error: usbDscResult.message,
      });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const api1Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenId}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ titleList, moduleName, requestDate, stateId }),
      agent: httpsAgent,
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    const resultFromApi1 = await api1Response.json();
    const pdfId = resultFromApi1.documentId;
    logger.info('Generated PDF ID:', pdfId);
    payloadResult = resultFromApi1;

    if (resultFromApi1.status === 1001 || !pdfId) {
      return res.status(500).json({
        status: false,
        message: resultFromApi1.message || 'PDF generation failed',
        data: resultFromApi1,
      });
    }

    const api2Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/getPdfFile', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenId}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ pdfId }),
      agent: httpsAgent,
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    const resultFromApi2 = await api2Response.json();
    const inputBase64 = resultFromApi2.base64;

    if (!inputBase64) {
      return res.status(500).json({
        status: false,
        message: 'Data not received from server, please click on Approve with DSC button.',
        data: resultFromApi2,
      });
    }

    const outputPath = path.join(tempDscPath, 'unsignedDoc.pdf');
    const writeStream = require('fs').createWriteStream(outputPath);
    writeStream.write(Buffer.from(inputBase64.replace(/^data:application\/pdf;base64,/, ''), 'base64'));
    await new Promise((resolve, reject) => {
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    });

    logger.info(`PDF saved at: ${outputPath}`);

    res.status(200).json({
      status: true,
      message: 'Document generated successfully.',
      path: outputPath,
      data: { generateResponse: resultFromApi1, pdfFileResponse: resultFromApi2 },
    });
  } catch (error) {
    logger.error('Error during API calls or file save:', error.message);
    res.status(error.response?.status || 500).json({
      status: false,
      message: 'Document could not be generated due to technical error, please click on Approve with DSC button.',
      error: error.message,
      responseData: error.response?.data || null,
    });
  }
});

app.get('/middleware/check-usb-dsc', async (req, res) => {
  try {
    const result = await checkUsbDsc();
    res.status(result.status === 'success' ? 200 : 404).json(result);
  } catch (err) {
    logger.error('Failed to check USB DSC:', err.message);
    res.status(500).json({ status: 'error', message: 'Failed to check USB DSC', error: err.message });
  }
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Closing server...');
  app.close(() => {
    logger.info('Server closed.');
    process.exit(0);
  });
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  logger.info(`Server running on port: ${PORT}`);
});