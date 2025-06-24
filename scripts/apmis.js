const express = require('express');
const multer = require('multer');
const fs = require('fs').promises; // Use promises for async file operations
const path = require('path');
const { exec } = require('child_process');
const SignPdf = require('node-signpdf').default;
const { X509Certificate } = require('crypto');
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

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const tempDscPath = path.resolve('C:\\tempDsc');
    try {
      await fs.mkdir(tempDscPath, { recursive: true });
      cb(null, tempDscPath);
    } catch (err) {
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

const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
});

// Function to save payloadResult to a file
async function savePayloadResult(payload) {
  const payloadPath = path.resolve('C:\\tempDsc\\payloadResult.json');
  try {
    await fs.writeFile(payloadPath, JSON.stringify(payload, null, 2));
    console.log('✅ payloadResult saved to file');
  } catch (err) {
    console.error('❌ Failed to save payloadResult:', err.message);
    throw err;
  }
}

// Function to read payloadResult from a file
async function readPayloadResult() {
  const payloadPath = path.resolve('C:\\tempDsc\\payloadResult.json');
  try {
    const data = await fs.readFile(payloadPath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('❌ Failed to read payloadResult:', err.message);
    return null;
  }
}

async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = "USB_DSC" }) {
  const tempDscPath = path.resolve('C:\\tempDsc');
  async function ensureTempDscFolder() {
    try {
      await fs.mkdir(tempDscPath, { recursive: true });
    } catch (err) {
      console.error('❌ Failed to create tempDsc folder:', err.message);
    }
  }
  await ensureTempDscFolder();
  function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
      const scriptPath = 'C:\\tempDsc\\signer.ps1';
      const shell = {
        win32: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
        darwin: 'pwsh',
        linux: 'pwsh',
      }[process.platform];

      const command = `${shell} -ExecutionPolicy Bypass -File "${scriptPath}" -DataToSign "${dataToSign}"`;

      exec(command, (error, stdout, stderr) => {
        if (error) {
          return reject(`❌ exec error: ${error.message}`);
        }
        if (stderr && stderr.trim() !== '') {
          return reject(`❌ stderr: ${stderr}`);
        }
        try {
          const signatureInfo = JSON.parse(stdout);
          if (signatureInfo && signatureInfo.signedData) {
            return resolve(signatureInfo);
          } else {
            return reject("❌ Missing or malformed signature data in PowerShell output.");
          }
        } catch (parseError) {
          return reject(`❌ Error parsing PowerShell output: ${parseError.message}`);
        }
      });
    });
  }

  async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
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
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = String(now.getFullYear());
    const dateStr = `${day}-${month}-${year}`;
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timeStr = `${hours}:${minutes}:${seconds}`;
    const padding = 20;
    const lineHeight = 18;
    const textSize = 13;
    const signedByWidth = helveticaBold.widthOfTextAtSize("Digitally Signed by", textSize);
    const nameWidth = helveticaBold.widthOfTextAtSize(certificateInfo.cnName || "Unknown", textSize);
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
    signaturePage.drawText(`Digitally Signed by`, {
      x: boxX + 40,
      y: boxY + dynamicHeight - 20,
      size: textSize,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    signaturePage.drawText(certificateInfo.cnName || "Unknown", {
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
    const annots = signaturePage.node.get(PDFName.of('Annots'));
    if (annots) {
      annots.push(linkRef);
    } else {
      signaturePage.node.set(PDFName.of('Annots'), pdfDoc.context.obj([linkRef]));
    }

    const pdfBytes = await pdfDoc.save();
    await fs.writeFile(outputPath, pdfBytes);
    console.log("Digital Signature Inprogress ............✅");
  }
  try {
    const signatureInfo = await clientSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
  } catch (err) {
    console.error('❌ Signing process failed: contact to Admin', err);
    throw err;
  }
}

async function signPdfWithCert() {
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
      let arrayString = "[";
      for (let idx = 0, len = this.size(); idx < len; idx++) {
        arrayString += this.get(idx).toString();
        if (idx < len - 1) arrayString += " ";
      }
      arrayString += "]";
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
      this.pdfDoc = fs.readFileSync(pdfFile);
      this.certificate = fs.readFileSync(certFile);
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
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = String(now.getFullYear());
      const dateStr = `${day}-${month}-${year}`;
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const timeStr = `${hours}:${minutes}:${seconds}`;
      const signedByWidth = helveticaBold.widthOfTextAtSize("Digitally Signed by", textSize);
      const nameWidth = helveticaBold.widthOfTextAtSize(this.certInfo.cnName || "Unknown", textSize);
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
        console.error('❌ Certificate validation error:', err.message);
        validFrom = validFrom || new Date().toISOString();
        validTo = validTo || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      }
      const formattedValidFrom = formatDate(validFrom);
      const formattedValidTo = formatDate(validTo);
      const formattedNow = formatDate(now);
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
        AP: loadedPdf.context.obj({
          N: signatureDictRef,
        }),
      });
      const widgetDictRef = loadedPdf.context.register(widgetDict);
      const pageAnnots = signaturePage.node.lookup(PDFName.of('Annots'));
      if (pageAnnots) {
        pageAnnots.push(widgetDictRef);
      } else {
        signaturePage.node.set(PDFName.of('Annots'), loadedPdf.context.obj([widgetDictRef]));
      }
      let acroForm = loadedPdf.catalog.lookup(PDFName.of('AcroForm'));
      if (!acroForm) {
        acroForm = loadedPdf.context.obj({
          SigFlags: PDFNumber.of(3),
          Fields: loadedPdf.context.obj([widgetDictRef]),
        });
        loadedPdf.catalog.set(PDFName.of('AcroForm'), loadedPdf.context.register(acroForm));
      } else {
        let fields = acroForm.lookup(PDFName.of('Fields'));
        if (fields instanceof PDFArray) {
          if (!fields.includes(widgetDictRef)) {
            fields.push(widgetDictRef);
          }
        } else {
          fields = loadedPdf.context.obj([widgetDictRef]);
        }
        acroForm.set(PDFName.of('Fields'), fields);
        if (!acroForm.lookup(PDFName.of('SigFlags'))) {
          acroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
        }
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
    await fs.access(certPath, fs.constants.R_OK);
    const pdfBuffer = new SignPDF(pdfPath, certPath, {
      validFrom: new Date().toISOString(),
      validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      cnName: "Digital Signer",
    });
    const signedDocs = await pdfBuffer.signPDF();
    const pdfName = `C:\\tempDsc\\DigitalSignatureDocument.pdf`;
    await fs.writeFile(pdfName, signedDocs);
  } catch (err) {
    console.error({
      status: 500,
      error: `Failed to sign PDF: ${err.message}`,
    });
    throw err;
  }
}

app.post('/middleware/SignUsbDSCBackupt', async (req, res) => {
  try {
    const inputPdfPath = path.resolve('C:\\tempDsc\\unsignedDoc.pdf');
    const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');

    if (!await fs.access(inputPdfPath).then(() => true).catch(() => false)) {
      return res.json({
        status: false,
        code: 500,
        data: "",
        message: 'Input PDF file not found',
      });
    }

    // Read payloadResult from file
    const payloadResult = await readPayloadResult();
    if (!payloadResult || !payloadResult.esignId) {
      return res.status(400).json({
        status: false,
        code: 400,
        data: null,
        message: 'esignId not available. Ensure /middleware/usbDscGenerateDocument is called first.',
      });
    }

    console.log("Middleware Connected Successfully .........✅");
    console.log("payloadResult:", payloadResult);

    await signPdfWithUsbToken({
      inputPdfPath,
      outputPdfPath,
      dataToSign: 'USB_DSC',
    });

    await new Promise((resolve) => {
      setTimeout(async () => {
        await signPdfWithCert();
        resolve();
      }, 60 * 350);
    });

    await fs.access(outputPdfPath);
    const pdfBuffer = await fs.readFile(outputPdfPath);
    const base64Pdf = pdfBuffer.toString('base64');

    const payload = {
      base64Pdf,
      signerName: req.body.signerName || "",
      espTxnID: payloadResult.esignId || "379020250530181256", // Fallback
    };

    const uploadResponse = await fetch('http://localhost:7081/dsc/uploadPdf', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!uploadResponse.ok) {
      throw new Error(`Upload API failed with status ${uploadResponse.status}`);
    }

    const uploadResult = await uploadResponse.json();
    console.log("Upload Response:", uploadResult);

    res.status(200).json({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'USB Signed Document Stored on Server Successfully',
    });
  } catch (err) {
    console.error('❌ Route error:', err.message);
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'USB Signed Document Could Not be Stored on Server due to Technical Error',
      error: err.message,
    });
  }
});

app.post('/middleware/SignUsbDSC', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

    if (!token) {
      return res.status(401).json({
        status: false,
        code: 401,
        data: null,
        message: 'Missing or invalid Authorization header',
      });
    }

    const inputPdfPath = path.resolve('C:\\tempDsc\\unsignedDoc.pdf');
    const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');

    if (!await fs.access(inputPdfPath).then(() => true).catch(() => false)) {
      return res.json({
        status: false,
        code: 500,
        data: "",
        message: 'Input PDF file not found',
      });
    }

    // Read payloadResult from file
    const payloadResult = await readPayloadResult();
    if (!payloadResult || !payloadResult.esignId) {
      return res.status(400).json({
        status: false,
        code: 400,
        data: null,
        message: 'esignId not available. Ensure /middleware/usbDscGenerateDocument is called first.',
      });
    }

    console.log("Middleware Connected Successfully .........✅");
    console.log("payloadResult:", payloadResult);

    await signPdfWithUsbToken({
      inputPdfPath,
      outputPdfPath,
      dataToSign: 'USB_DSC',
    });

    await new Promise((resolve) => {
      setTimeout(async () => {
        await signPdfWithCert();
        resolve();
      }, 60 * 350);
    });

    await fs.access(outputPdfPath);
    const pdfBuffer = await fs.readFile(outputPdfPath);
    const base64Pdf = pdfBuffer.toString('base64');

    const payload = {
      base64Pdf,
      signerName: req.body.signerName || "",
      pdfId: payloadResult.esignId ||"",
    };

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

    if (!uploadResponse.ok) {
      throw new Error(`Upload API failed with status ${uploadResponse.status}`);
    }

    const uploadResult = await uploadResponse.json();
    console.log("Upload Response:", uploadResult);

    res.status(200).json({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'USB Signed Document Stored on Server Successfully',
    });
  } catch (err) {
    console.error('❌ Route error:', err.message);
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'USB Signed Document Could Not be Stored on Server due to Technical Error',
      error: err.message,
    });
  }
});

app.post('/middleware/usbDscGenerateDocument-in', async (req, res) => {
  const { titleList, moduleName, requestDate, stateId } = req.body;
  const authHeader = req.headers['authorization'];
  const tokenId = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!tokenId) {
    return res.status(400).json({
      status: false,
      message: 'Missing tokenId in request headers',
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
    const api1Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenId}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        titleList,
        moduleName,
        requestDate,
        stateId,
      }),
      agent: httpsAgent,
    });

    const resultFromApi1 = await api1Response.json();
    const pdfId = resultFromApi1.documentId;
    console.log("📄 generatedPDFID:", pdfId);

    // Save payloadResult to file
    await savePayloadResult(resultFromApi1);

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
    });

    const resultFromApi2 = await api2Response.json();
    const inputBase64 = resultFromApi2.base64;

    if (!inputBase64) {
      return res.status(500).json({
        status: false,
        message: 'Base64 PDF data missing in API 2 response',
        data: resultFromApi2,
      });
    }

    const outputDir = path.resolve('C:/tempDsc');
    const outputFileName = 'unsignedDoc.pdf';
    const outputPath = path.join(outputDir, outputFileName);

    if (!await fs.access(outputDir).then(() => true).catch(() => false)) {
      await fs.mkdir(outputDir, { recursive: true });
    }

    const base64Data = inputBase64.replace(/^data:application\/pdf;base64,/, '');
    await fs.writeFile(outputPath, Buffer.from(base64Data, 'base64'));
    console.log(`✅ PDF saved as ${outputFileName} at: ${outputPath}`);

    return res.status(200).json({
      status: true,
      message: 'PDF generated, fetched, and saved successfully',
      path: outputPath,
      data: {
        generateResponse: resultFromApi1,
        pdfFileResponse: resultFromApi2,
      },
    });
  } catch (error) {
    console.error('❌ Error during API calls or file save:', {
      message: error.message,
      response: error.response?.data,
    });

    return res.status(error.response?.status || 500).json({
      status: false,
      message: 'Error occurred during PDF generation or saving',
      error: error.message,
      responseData: error.response?.data || null,
    });
  }
});

app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
  const { titleList, moduleName, requestDate, stateId } = req.body;
  const authHeader = req.headers['authorization'];
  const tokenId = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!tokenId) {
    return res.status(400).json({
      status: false,
      message: 'Missing tokenId in request headers',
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
    const api1Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenId}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ titleList, moduleName, requestDate, stateId }),
      agent: httpsAgent,
    });

    const resultFromApi1 = await api1Response.json();
    const pdfId = resultFromApi1.documentId;
    console.log("📄 Generated PDF ID:", pdfId);

    // Save payloadResult to file
    await savePayloadResult(resultFromApi1);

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
    });

    const resultFromApi2 = await api2Response.json();
    const inputBase64 = resultFromApi2.base64;

    if (!inputBase64) {
      return res.status(500).json({
        status: false,
        message: 'Base64 PDF data missing in API 2 response',
        data: resultFromApi2,
      });
    }

    const outputDir = path.resolve('C:/tempDsc');
    const outputFileName = 'unsignedDoc.pdf';
    const outputPath = path.join(outputDir, outputFileName);

    if (!await fs.access(outputDir).then(() => true).catch(() => false)) {
      await fs.mkdir(outputDir, { recursive: true });
    }

    const base64Data = inputBase64.replace(/^data:application\/pdf;base64,/, '');
    await fs.writeFile(outputPath, Buffer.from(base64Data, 'base64'));
    console.log(`✅ PDF saved as ${outputFileName} at: ${outputPath}`);

    return res.status(200).json({
      status: true,
      message: 'PDF generated, fetched, and saved successfully',
      path: outputPath,
      data: {
        generateResponse: resultFromApi1,
        pdfFileResponse: resultFromApi2,
      },
    });
  } catch (error) {
    console.error('❌ Error during API calls or file save:', {
      message: error.message,
      response: error.response?.data,
    });

    return res.status(error.response?.status || 500).json({
      status: false,
      message: 'Error occurred during PDF generation or saving',
      error: error.message,
      responseData: error.response?.data || null,
    });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Please plugin your Usb Dsc to proceed Digital Signature on port: ${PORT}`);
});