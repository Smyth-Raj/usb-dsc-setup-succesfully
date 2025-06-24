const express = require('express');
const multer = require('multer');
const fs = require('fs').promises;
const { exec } = require('child_process');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const forge = require('node-forge');
const https = require('https');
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

const CONFIG = {
  TEMP_DIR: path.resolve('C:\\tempDsc'),
  UNSIGNED_PDF: 'unsignedDoc.pdf',
  SIGNED_PDF: 'DigitalSignatureDocument.pdf',
  CERT_PATH: path.join('C:\\tempDsc', 'certMan1.p12'),
  SIGN_SCRIPT: path.join('C:\\tempDsc', 'signer.ps1'),
  CHECKMARK_IMAGE: path.join(__dirname, 'checkmark.png'),
  API_URL_GENERATE: 'https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf',
  API_URL_UPLOAD: 'https://apmis.uneecopscloud.com/rnidsc/dsc/uploadPdf',
  API_URL_GET_PDF: 'https://apmis.uneecopscloud.com/rnidsc/dsc/getPdfFile',
};

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    try {
      await fs.mkdir(CONFIG.TEMP_DIR, { recursive: true });
      cb(null, CONFIG.TEMP_DIR);
    } catch (err) {
      cb(new Error(`Failed to create temp folder: ${err.message}`));
    }
  },
  filename: (req, file, cb) => cb(null, CONFIG.UNSIGNED_PDF),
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

const getSignatureInfo = (dataToSign) => new Promise((resolve, reject) => {
  const command = `powershell.exe -ExecutionPolicy Bypass -File "${CONFIG.SIGN_SCRIPT}" -DataToSign "${dataToSign}"`;
  exec(command, { windowsHide: true }, (error, stdout, stderr) => {
    if (error || stderr) {
      const errorMsg = stderr || error?.message || 'Unknown error';
      console.error(`PowerShell error: ${errorMsg}`, { command, stdout, stderr });
      if (errorMsg.includes("Cannot find drive. A drive with the name 'Cert'") || errorMsg.includes("No valid DSC certificate found")) {
        return reject(new Error('USB DSC not detected. Please ensure the USB token is inserted and its software is installed.'));
      }
      return reject(new Error(`PowerShell error: ${errorMsg}`));
    }
    try {
      const signatureInfo = JSON.parse(stdout);
      if (!signatureInfo?.signedData) {
        console.error('Invalid signature data', { stdout });
        return reject(new Error('Invalid signature data from PowerShell'));
      }
      resolve(signatureInfo);
    } catch (e) {
      console.error('Failed to parse PowerShell output', { error: e.message, stdout });
      reject(new Error(`Failed to parse PowerShell output: ${e.message}`));
    }
  });
});

const embedSignature = async (pdfPath, signatureData, certificateInfo, outputPath) => {
  const pdfDoc = await PDFDocument.load(await fs.readFile(pdfPath));
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const signaturePage = pdfDoc.getPages().slice(-1)[0];
  const tickImage = await pdfDoc.embedPng(await fs.readFile(CONFIG.CHECKMARK_IMAGE));
  const { width } = signaturePage.getSize();
  const boxX = width - 226;
  const boxY = 300;
  const textSize = 13;
  const padding = 20;
  const lineHeight = 18;
  const now = new Date();
  const dateStr = `${now.getDate().toString().padStart(2, '0')}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getFullYear()}`;
  const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
  const maxTextWidth = Math.max(
    helveticaBold.widthOfTextAtSize('Digitally Signed by', textSize),
    helveticaBold.widthOfTextAtSize(certificateInfo.cnName || 'Unknown', textSize),
    helveticaBold.widthOfTextAtSize(`Date: ${dateStr}`, textSize),
    helveticaBold.widthOfTextAtSize(timeStr, textSize),
  );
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

  await fs.writeFile(outputPath, await pdfDoc.save());
};

const signPdfWithUsbToken = async ({ inputPdfPath, outputPdfPath, dataToSign = 'USB_DSC' }) => {
  try {
    await fs.mkdir(CONFIG.TEMP_DIR, { recursive: true });
    const signatureInfo = await getSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
  } catch (err) {
    throw new Error(`Failed to sign PDF: ${err.message}`);
  }
};

const formatDate = (dateStr) => {
  const date = new Date(dateStr);
  if (isNaN(date)) return '';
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
    return arrayString + ']';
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
    this.pdfDoc = fs.readFileSync(pdfFile);
    this.certificate = fs.readFileSync(certFile);
    this.certInfo = certInfo;
  }
  async signPDF() {
    const newPDF = await this._addPlaceholder();
    return SignPdf.sign(newPDF, this.certificate);
  }
  async _addPlaceholder() {
    const loadedPdf = await PDFDocument.load(this.pdfDoc);
    const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
    const DEFAULT_BYTE_RANGE_PLACEHOLDER = '**********';
    const signaturePage = loadedPdf.getPages().slice(-1)[0];
    const signaturePlaceholder = PDFHexString.of('A'.repeat(8000));
    const { width } = signaturePage.getSize();
    const boxX = width - 226;
    const boxY = 300;
    const textSize = 13;
    const padding = 20;
    const lineHeight = 18;
    const helveticaBold = await loadedPdf.embedFont(StandardFonts.HelveticaBold);
    const now = new Date();
    const dateStr = `${now.getDate().toString().padStart(2, '0')}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getFullYear()}`;
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
    const maxTextWidth = Math.max(
      helveticaBold.widthOfTextAtSize('Digitally Signed by', textSize),
      helveticaBold.widthOfTextAtSize(this.certInfo.cnName || 'Unknown', textSize),
      helveticaBold.widthOfTextAtSize(`Date: ${dateStr}`, textSize),
      helveticaBold.widthOfTextAtSize(timeStr, textSize),
    );
    const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
    const dynamicHeight = 4 * lineHeight + 30;

    ByteRange.push(PDFNumber.of(0));
    ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
    ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
    ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));

    let { validFrom = new Date().toISOString(), validTo = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(), cnName = 'Unknown' } = this.certInfo;
    try {
      const p12Asn1 = forge.asn1.fromDer(this.certificate.toString('binary'));
      const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, '');
      const cert = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag][0].cert;
      validFrom = cert.validity.notBefore.toISOString();
      validTo = cert.validity.notAfter.toISOString();
      cnName = cert.subject.getField('CN')?.value || 'Unknown';
      if (new Date(validFrom) > new Date() || new Date(validTo) < new Date()) {
        throw new Error('Certificate is not currently valid');
      }
    } catch (err) {
      console.error('Certificate validation error:', err.message);
    }

    const signatureDict = loadedPdf.context.obj({
      Type: 'Sig',
      Filter: 'Adobe.PPKLite',
      SubFilter: 'adbe.pkcs7.detached',
      ByteRange,
      Contents: signaturePlaceholder,
      Reason: PDFString.of('Digitally Signed'),
      Name: PDFString.of(cnName),
      M: PDFString.of(formatDate(new Date())),
      ValidFrom: PDFString.of(formatDate(validFrom)),
      ValidTo: PDFString.of(formatDate(validTo)),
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
    let acroForm = loadedPdf.catalog.lookup(PDFName.of('AcroForm')) || loadedPdf.context.obj({
      SigFlags: PDFNumber.of(3),
      Fields: loadedPdf.context.obj([widgetDictRef]),
    });
    acroForm.set(PDFName.of('Fields'), acroForm.lookup(PDFName.of('Fields'))?.includes(widgetDictRef)
      ? acroForm.lookup(PDFName.of('Fields'))
      : loadedPdf.context.obj([...(acroForm.lookup(PDFName.of('Fields'))?.asArray() || []), widgetDictRef]));
    acroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
    loadedPdf.catalog.set(PDFName.of('AcroForm'), loadedPdf.context.register(acroForm));
    return SignPDF.unit8ToBuffer(await loadedPdf.save({ useObjectStreams: false }));
  }
  static unit8ToBuffer(unit8) {
    return Buffer.from(unit8);
  }
}

const signPdfWithCert = async () => {
  try {
    await fs.access(CONFIG.CERT_PATH, fs.constants.R_OK);
    const pdfBuffer = new SignPDF(path.join(CONFIG.TEMP_DIR, CONFIG.SIGNED_PDF), CONFIG.CERT_PATH, {
      validFrom: new Date().toISOString(),
      validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      cnName: 'Digital Signer',
    });
    await fs.writeFile(path.join(CONFIG.TEMP_DIR, CONFIG.SIGNED_PDF), await pdfBuffer.signPDF());
  } catch (err) {
    console.error('Failed to sign PDF with certificate:', err.message);
    throw new Error(`Failed to sign PDF: ${err.message}`);
  }
};

app.post('/middleware/SignUsbDSC', async (req, res) => {
  try {
    const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;
    if (!token) {
      return res.status(401).json({ status: false, code: 401, data: null, message: 'Session expired!' });
    }
    const inputPdfPath = path.join(CONFIG.TEMP_DIR, CONFIG.UNSIGNED_PDF);
    const outputPdfPath = path.join(CONFIG.TEMP_DIR, CONFIG.SIGNED_PDF);
    try {
      await fs.access(inputPdfPath);
    } catch {
      console.error('Input PDF not found:', inputPdfPath);
      return res.status(500).json({
        status: false,
        code: 500,
        data: null,
        message: 'Document not found. Please click on Approve with DSC button.',
      });
    }
    if (!payloadResult?.esignId) {
      console.error('No esignId in payloadResult:', payloadResult);
      return res.status(500).json({
        status: false,
        code: 500,
        data: null,
        message: 'DSC not recognized. Please reinsert DSC and try again.',
      });
    }
    await signPdfWithUsbToken({ inputPdfPath, outputPdfPath });
    await new Promise((resolve) => setTimeout(async () => {
      await signPdfWithCert();
      resolve();
    }, 1000)); // Reduced timeout for testing
    const pdfBuffer = await fs.readFile(outputPdfPath);
    const payload = {
      base64Pdf: pdfBuffer.toString('base64'),
      signerName: req.body.signerName || '',
      espTxnID: payloadResult.esignId,
    };
    const uploadResponse = await fetch(CONFIG.API_URL_UPLOAD, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      agent: httpsAgent,
    });
    if (uploadResponse.status !== 200) {
      console.error('Upload API failed:', { status: uploadResponse.status, response: await uploadResponse.text() });
      return res.status(500).json({
        status: false,
        code: 500,
        data: null,
        message: 'Failed to store signed document on server.',
        error: `Upload API failed with status ${uploadResponse.status}`,
      });
    }
    return res.status(200).json({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'Document signed successfully with DSC.',
    });
  } catch (err) {
    console.error('SignUsbDSC error:', err.message);
    return res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'Failed to sign document. Please ensure USB DSC is inserted and its software is installed.',
      error: err.message,
    });
  }
});

app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
  const { titleList, moduleName, requestDate, stateId } = req.body;
  const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;
  try {
    if (!token) {
      return res.status(401).json({
        status: false,
        code: 401,
        message: 'Session expired!',
      });
    }
    if (!titleList || !Array.isArray(titleList) || titleList.length === 0) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Invalid input: titleList must be a non-empty array.',
      });
    }
    const api1Response = await fetch(CONFIG.API_URL_GENERATE, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ titleList, moduleName, requestDate, stateId }),
      agent: httpsAgent,
    });
    const resultFromApi1 = await api1Response.json();
    payloadResult = resultFromApi1;
    if (resultFromApi1.status === 1001 || !resultFromApi1.documentId) {
      console.error('PDF generation failed:', resultFromApi1);
      return res.status(500).json({
        status: false,
        message: resultFromApi1.message || 'PDF generation failed.',
        data: resultFromApi1,
      });
    }
    const api2Response = await fetch(CONFIG.API_URL_GET_PDF, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ pdfId: resultFromApi1.documentId }),
      agent: httpsAgent,
    });
    const resultFromApi2 = await api2Response.json();
    const inputBase64 = resultFromApi2.base64;
    if (!inputBase64) {
      console.error('No PDF data received:', resultFromApi2);
      return res.status(500).json({
        status: false,
        message: 'No PDF data received from server.',
        data: resultFromApi2,
      });
    }
    const outputPath = path.join(CONFIG.TEMP_DIR, CONFIG.UNSIGNED_PDF);
    await fs.mkdir(CONFIG.TEMP_DIR, { recursive: true });
    await fs.writeFile(outputPath, Buffer.from(inputBase64.replace(/^data:application\/pdf;base64,/, ''), 'base64'));
    return res.status(200).json({
      status: true,
      message: 'Document generated successfully.',
      path: outputPath,
      data: { generateResponse: resultFromApi1, pdfFileResponse: resultFromApi2 },
    });
  } catch (error) {
    console.error('usbDscGenerateDocument error:', error.message, { responseData: error.response?.data });
    return res.status(error.response?.status || 500).json({
      status: false,
      message: 'Failed to generate document. Please try again.',
      error: error.message,
      responseData: error.response?.data || null,
    });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`Server running on port ${PORT}. Please ensure USB DSC is connected.`));