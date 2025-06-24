const express = require('express');
const multer = require('multer');
const fs = require('fs').promises;
const { exec } = require('child_process');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const { X509Certificate } = require('crypto');
const forge = require('node-forge');
const axios = require('axios');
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
const winston = require('winston');

// Initialize logging
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'app.log' }),
    new winston.transports.Console(),
  ],
});

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Multer storage configuration
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const tempDscPath = path.resolve('C:\\tempDsc');
    try {
      await fs.mkdir(tempDscPath, { recursive: true });
      cb(null, tempDscPath);
    } catch (err) {
      logger.error(`Failed to create tempDsc folder: ${err.message}`);
      cb(new Error(`Failed to create tempDsc folder: ${err.message}`));
    }
  },
  filename: (req, file, cb) => {
    cb(null, 'Registration.pdf');
  },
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

// Utility function to execute PowerShell script
function getSignatureInfo(dataToSign) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve('C:\\tempDsc\\signer.ps1');
    const shell = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
    const command = `${shell} -ExecutionPolicy Bypass -File "${scriptPath}" -DataToSign "${dataToSign}"`;

    logger.info(`Executing PowerShell script: ${command}`);
    exec(command, { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        logger.error(`PowerShell exec error: ${error.message}`);
        return reject(`PowerShell execution failed: ${error.message}`);
      }
      if (stderr && stderr.trim() !== '') {
        logger.error(`PowerShell stderr: ${stderr}`);
        return reject(`PowerShell error output: ${stderr}`);
      }
      try {
        const signatureInfo = JSON.parse(stdout);
        if (signatureInfo && signatureInfo.signedData) {
          logger.info('Signature info retrieved successfully');
          return resolve(signatureInfo);
        } else {
          logger.error('Missing or malformed signature data in PowerShell output');
          return reject('Missing or malformed signature data in PowerShell output');
        }
      } catch (parseError) {
        logger.error(`Error parsing PowerShell output: ${parseError.message}`);
        return reject(`Error parsing PowerShell output: ${parseError.message}`);
      }
    });
  });
}

// Function to embed signature in PDF
async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
  try {
    await fs.access(pdfPath);
    const existingPdfBytes = await fs.readFile(pdfPath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pages = pdfDoc.getPages();
    const signaturePage = pages[pages.length - 1];
    const tickImageBytes = await fs.readFile(path.join(__dirname, 'checkmark.png'));
    const tickImage = await pdfDoc.embedPng(tickImageBytes);
    const { width } = signaturePage.getSize();
    const boxWidth = 169;
    const boxHeight = 89;
    const boxX = width - boxWidth - 57;
    const boxY = 300;
    const now = new Date();
    const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const padding = 20;
    const lineHeight = 18;
    const textSize = 13;
    const signedByWidth = helveticaBold.widthOfTextAtSize('Digitally Signed by', textSize);
    const nameWidth = helveticaBold.widthOfTextAtSize(certificateInfo.cnName || 'Unknown', textSize);
    const dateWidth = helveticaBold.widthOfTextAtSize(`Date: ${dateStr}`, textSize);
    const timeWidth = helveticaBold.widthOfTextAtSize(timeStr, textSize);
    const maxTextWidth = Math.max(signedByWidth, nameWidth, dateWidth, timeWidth);
    const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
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
    signaturePage.drawImage(tickImage, {
      x: boxX + 8,
      y: boxY + dynamicHeight - 28,
      width: 25,
      height: 16,
    });
    signaturePage.drawText('Digitally Signed by', {
      x: boxX + 40,
      y: boxY + dynamicHeight - 20,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    signaturePage.drawText(certificateInfo.cnName || 'Unknown', {
      x: boxX + 40,
      y: boxY + dynamicHeight - 35,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    signaturePage.drawText(`Date: ${dateStr}`, {
      x: boxX + 40,
      y: boxY + dynamicHeight - 50,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    signaturePage.drawText(timeStr, {
      x: boxX + 40,
      y: boxY + dynamicHeight - 65,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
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

    const pdfBytes = await pdfDoc.save();
    await fs.writeFile(outputPath, pdfBytes);
    logger.info(`Digital Signature embedded successfully at: ${outputPath}`);
  } catch (err) {
    logger.error(`Failed to embed signature: ${err.message}`);
    throw err;
  }
}

// Function to sign PDF with USB token
async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = 'USB_DSC' }) {
  try {
    await fs.access(inputPdfPath);
    const signatureInfo = await getSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
    logger.info('Digital Signature process completed successfully');
  } catch (err) {
    logger.error(`Signing process failed: ${err}`);
    throw new Error(`Signing process failed: contact to Admin - ${err.message}`);
  }
}

// Function to sign PDF with certificate
async function signPdfWithCert() {
  class PDFArrayCustom extends PDFArray {
    static withContext(context) {
      return new PDFArrayCustom(context);
    }
    clone(context) {
      const clone = PDFArrayCustom.withContext(context || this.context);
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        clone.push(this.array[idx]);
      }
      return clone;
    }
    toString() {
      let arrayString = '[';
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        arrayString += this.get(idx).toString();
        if (idx < len - 1) arrayString += ' ';
      }
      arrayString += ']';
      return arrayString;
    }
    sizeInBytes() {
      let size = 2;
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        size += this.get(idx).sizeInBytes();
        if (idx < len - 1) size += 1;
      }
      return size;
    }
    copyBytesInto(buffer, offset) {
      const initialOffset = offset;
      buffer[offset++] = require('pdf-lib').CharCodes.LeftSquareBracket;
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        offset += this.get(idx).copyBytesInto(buffer, offset);
        if (idx < len - 1) buffer[offset++] = require('pdf-lib').CharCodes.Space;
      }
      buffer[offset++] = require('pdf-lib').CharCodes.RightSquareBracket;
      return offset - initialOffset;
    }
  }

  class SignPDF {
    constructor(pdfFile, certFile, certInfo = {}) {
      this.pdfDoc = require('fs').readFileSync(pdfFile);
      this.certificate = require('fs').readFileSync(certFile);
      this.certInfo = certInfo;
    }

    async signPDF() {
      let newPDF = await this._addPlaceholder();
      newPDF = SignPdf.sign(newPDF, this.certificate);
      return newPDF;
    }

    async _addPlaceholder() {
      const loadedPdf = await PDFDocument.load(this.pdfDoc);
      const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
      const DEFAULT_BYTE_RANGE_PLACEHOLDER = '**********';
      const pages = loadedPdf.getPages();
      const signaturePage = pages[pages.length - 1];
      const signaturePlaceholder = PDFHexString.of('A'.repeat(8000));
      const { width } = signaturePage.getSize();
      const boxWidth = 169;
      const boxHeight = 89;
      const boxX = width - boxWidth - 57;
      const boxY = 300;
      const padding = 20;
      const lineHeight = 18;
      const textSize = 13;
      const helveticaBold = await loadedPdf.embedFont(StandardFonts.HelveticaBold);
      const now = new Date();
      const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      const signedByWidth = helveticaBold.widthOfTextAtSize('Digitally Signed by', textSize);
      const nameWidth = helveticaBold.widthOfTextAtSize(this.certInfo.cnName || 'Unknown', textSize);
      const dateWidth = helveticaBold.widthOfTextAtSize(`Date: ${dateStr}`, textSize);
      const timeWidth = helveticaBold.widthOfTextAtSize(timeStr, textSize);
      const maxTextWidth = Math.max(signedByWidth, nameWidth, dateWidth, timeWidth);
      const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
      const dynamicHeight = 4 * lineHeight + 30;

      ByteRange.push(PDFNumber.of(0));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));

      let validFrom = this.certInfo.validFrom;
      let validTo = this.certInfo.validTo;
      let cnName = this.certInfo.cnName || 'Unknown';
      try {
        const p12Asn1 = forge.asn1.fromDer(this.certificate.toString('binary'));
        const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, '');
        const certBags = p12.getBags({ bagType: forge.pki.oids.certBag });
        const cert = certBags[forge.pki.oids.certBag][0].cert;
        validFrom = cert.validity.notBefore.toISOString();
        validTo = cert.validity.notAfter.toISOString();
        const subject = cert.subject.getField('CN');
        cnName = subject ? subject.value : 'Unknown';
        const now = new Date();
        if (new Date(validFrom) > now || new Date(validTo) < now) {
          throw new Error('Certificate is not currently valid');
        }
      } catch (err) {
        logger.error(`Certificate validation error: ${err.message}`);
        validFrom = validFrom || new Date().toISOString();
        validTo = validTo || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      }

      const formattedValidFrom = `D:${validFrom.replace(/[-:T.Z]/g, '')}`;
      const formattedValidTo = `D:${validTo.replace(/[-:T.Z]/g, '')}`;
      const formattedNow = `D:${now.toISOString().replace(/[-:T.Z]/g, '')}`;
      const signatureDict = loadedPdf.context.obj({
        Type: 'Sig',
        Filter: 'Adobe.PPKLite',
        SubFilter: 'adbe.pkcs7.detached',
        ByteRange,
        Contents: signaturePlaceholder,
        Reason: PDFString.of('Digitally Signed'),
        Name: PDFString.of(cnName),
        M: PDFString.of(formattedNow),
        ValidFrom: PDFString.of(formattedValidFrom),
        ValidTo: PDFString.of(formattedValidTo),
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
        if (fields instanceof PDFArray && !fields.includes(widgetDictRef)) {
          fields.push(widgetDictRef);
        }
        acroForm.set(PDFName.of('Fields'), fields);
        acroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
      }

      const pdfBytes = await loadedPdf.save({ useObjectStreams: false });
      return SignPDF.unit8ToBuffer(pdfBytes);
    }

    static unit8ToBuffer(unit8) {
      let buf = Buffer.alloc(unit8.byteLength);
      const view = new Uint8Array(unit8);
      for (let i = 0; i < buf.length; ++i) {
        buf[i] = view[i];
      }
      return buf;
    }
  }

  try {
    const pdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');
    const certPath = path.resolve('C:\\tempDsc\\certMan1.p12');
    await fs.access(certPath);
    const pdfBuffer = new SignPDF(pdfPath, certPath, {
      validFrom: new Date().toISOString(),
      validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      cnName: 'Digital Signer',
    });
    const signedDocs = await pdfBuffer.signPDF();
    await fs.writeFile(pdfPath, signedDocs);
    logger.info(`PDF signed with certificate at: ${pdfPath}`);
  } catch (err) {
    logger.error(`Failed to sign PDF with certificate: ${err.message}`);
    throw err;
  }
}

// Route to generate PDF
app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
  const { tokenId, titleList, moduleName, requestDate, stateId } = req.body;

  if (!tokenId) {
    logger.warn('Missing tokenId in request body');
    return res.status(400).json({
      status: false,
      message: 'Missing tokenId in request body',
      error: 'tokenId is required',
    });
  }

  if (!titleList || !Array.isArray(titleList) || titleList.length === 0) {
    logger.warn('Invalid or missing titleList in request body');
    return res.status(400).json({
      status: false,
      message: 'Invalid or missing titleList in request body',
      error: 'titleList must be a non-empty array',
    });
  }

  try {
    // Call API to generate PDF
    const api1Response = await axios.post(
      'http://192.168.2.57:7081/dsc/generatePdf',
      { titleList, moduleName, requestDate, stateId },
      {
        headers: {
          Authorization: `Bearer ${tokenId}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    const resultFromApi1 = api1Response.data;
    const pdfId = resultFromApi1.documentId;
    logger.info(`Generated PDF ID: ${pdfId}`);

    if (resultFromApi1.status === 1001 || !pdfId) {
      logger.error(`PDF generation failed: ${resultFromApi1.message}`);
      return res.status(500).json({
        status: false,
        message: resultFromApi1.message || 'PDF generation failed',
        data: resultFromApi1,
      });
    }

    // Call API to get base64 PDF
    const api2Response = await axios.post(
      'http://192.168.2.57:7081/dsc/getPdfFile',
      { pdfId },
      {
        headers: {
          Authorization: `Bearer ${tokenId}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      }
    );

    const resultFromApi2 = api2Response.data;
    const inputBase64 = resultFromApi2.base64;

    if (!inputBase64) {
      logger.error('Base64 PDF data missing in API 2 response');
      return res.status(500).json({
        status: false,
        message: 'Base64 PDF data missing in API 2 response',
        data: resultFromApi2,
      });
    }

    // Save base64 PDF to file
    const outputDir = path.resolve('C:\\tempDsc');
    const outputFileName = 'unsignedDoc.pdf';
    const outputPath = path.join(outputDir, outputFileName);
    await fs.mkdir(outputDir, { recursive: true });
    const base64Data = inputBase64.replace(/^data:application\/pdf;base64,/, '');
    await fs.writeFile(outputPath, Buffer.from(base64Data, 'base64'));
    logger.info(`PDF saved as ${outputFileName} at: ${outputPath}`);

    return res.status(200).json({
      status: true,
      message: 'PDF generated, fetched, and saved successfully',
      path: outputPath,
      data: { generateResponse: resultFromApi1, pdfFileResponse: resultFromApi2 },
    });
  } catch (error) {
    logger.error(`Error during API calls or file save: ${error.message}`, { response: error.response?.data });
    return res.status(error.response?.status || 500).json({
      status: false,
      message: 'Error occurred during PDF generation or saving',
      error: error.message,
      responseData: error.response?.data || null,
    });
  }
});

// Route to sign PDF
app.post('/middleware/usbDscSign', async (req, res) => {
  const inputPdfPath = path.resolve('C:\\tempDsc\\unsignedDoc.pdf');
  const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');

  try {
    await fs.access(inputPdfPath);
    logger.info('Middleware Connected Successfully .........✅');
    await signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign: 'USB_DSC' });
    await fs.access(outputPdfPath);

    // Optionally sign with certificate
    await signPdfWithCert();

    const pdfBuffer = await fs.readFile(outputPdfPath);
    const base64String = pdfBuffer.toString('base64');
    const base64WithMime = `data:application/pdf;base64,${base64String}`;

    logger.info('USB Signed Document Stored on Server Successfully', { outputPath: outputPdfPath });
    return res.status(200).json({
      status: true,
      code: 200,
      data: { path: outputPdfPath, base64: base64WithMime },
      message: 'USB Signed Document Stored on Server Successfully',
    });
  } catch (err) {
    logger.error(`Route error: ${err.message}`);
    return res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'USB Signed Document Could Not be Stored on Server due to Technical Error',
      error: err.message,
    });
  }
});

// Backup route for generating PDF
app.post('/middleware/usb-dsc-generate-document-backup', async (req, res) => {
  const { pdfBase64 } = req.body;
  if (!pdfBase64) {
    logger.warn('No PDF base64 string provided');
    return res.status(400).json({ status: false, message: 'No PDF base64 string provided' });
  }

  try {
    const outputDir = path.resolve('C:\\tempDsc');
    const outputFileName = 'unsignedDoc.pdf';
    const outputPath = path.join(outputDir, outputFileName);
    await fs.mkdir(outputDir, { recursive: true });
    const base64Data = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
    await fs.writeFile(outputPath, Buffer.from(base64Data, 'base64'));
    logger.info(`PDF saved as ${outputFileName} at: ${outputPath}`);

    return res.status(200).json({
      status: true,
      message: 'PDF saved successfully as unsignedDoc.pdf',
      path: outputPath,
    });
  } catch (err) {
    logger.error(`Error saving PDF: ${err.message}`);
    return res.status(500).json({
      status: false,
      message: 'The digital signature could not be completed, please try again.',
      error: err.message,
    });
  }
});

// Backup route for signing PDF
app.post('/middleware/usbDscSign-backup', async (req, res) => {
  const inputPdfPath = path.resolve('C:\\tempDsc\\unsignedDoc.pdf');
  const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');

  try {
    await fs.access(inputPdfPath);
    logger.info('Middleware Connected Successfully .........✅');
    await signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign: 'USB_DSC' });

    // Wait for signing to complete (adjust timeout as needed)
    await new Promise((resolve) => setTimeout(resolve, process.env.SIGNING_TIMEOUT || 60000));
    await signPdfWithCert();
    await fs.access(outputPdfPath);

    const pdfBuffer = await fs.readFile(outputPdfPath);
    const base64String = pdfBuffer.toString('base64');
    const base64WithMime = `data:application/pdf;base64,${base64String}`;

    logger.info('USB Signed Document Stored on Server Successfully', { outputPath: outputPdfPath });
    return res.status(200).json({
      status: true,
      code: 200,
      data: { path: outputPdfPath, base64: base64WithMime },
      message: 'USB Signed Document Stored on Server Successfully',
    });
  } catch (err) {
    logger.error(`Route error: ${err.message}`);
    return res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'USB Signed Document Could Not be Stored on Server due to Technical Error',
      error: err.message,
    });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});