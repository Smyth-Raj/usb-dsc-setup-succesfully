const express = require('express');
const multer = require('multer');
const fs = require('fs');
const { exec } = require('child_process');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const { X509Certificate } = require('crypto');
const forge = require('node-forge');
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
const app = express();

app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const tempDscPath = path.resolve('C:\\tempDsc');
    try {
      await fs.promises.mkdir(tempDscPath, { recursive: true });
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

async function signHashWithUsbToken(hash) {
  const tempDscPath = path.resolve('C:\\tempDsc');
  async function ensureTempDscFolder() {
    try {
      await fs.promises.mkdir(tempDscPath, { recursive: true });
    } catch (err) {
      console.error('❌ Failed to create tempDsc folder:', err.message);
      throw err;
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

  try {
    const signatureInfo = await getSignatureInfo(hash);
    return signatureInfo.signedData;
  } catch (err) {
    console.error('❌ Signing hash failed:', err);
    throw err;
  }
}

async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = "USB_DSC" }) {
  const tempDscPath = path.resolve('C:\\tempDsc');
  async function ensureTempDscFolder() {
    try {
      await fs.promises.mkdir(tempDscPath, { recursive: true });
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
    const existingPdfBytes = fs.readFileSync(pdfPath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pages = pdfDoc.getPages();
    const signaturePage = pages[pages.length - 1];
    const tickImageBytes = fs.readFileSync(path.join(__dirname, 'checkmark.png'));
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
    fs.writeFileSync(outputPath, pdfBytes);
    console.log("Digital Signature Inprogress ............✅");
  }

  try {
    const signatureInfo = await getSignatureInfo(dataToSign);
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
    await fs.promises.access(certPath, fs.constants.R_OK);
    const pdfBuffer = new SignPDF(pdfPath, certPath, {
      validFrom: new Date().toISOString(),
      validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      cnName: "Digital Signer",
    });
    const signedDocs = await pdfBuffer.signPDF();
    const pdfName = `C:\\tempDsc\\DigitalSignatureDocument.pdf`;
    fs.writeFileSync(pdfName, signedDocs);
  } catch (err) {
    console.error({
      status: 500,
      error: `Failed to sign PDF: ${err.message}`,
    });
    throw err;
  }
}

// New route to sign a hash and return signed data
app.post('/middleware/sign-hash', async (req, res) => {
  try {
    const { hash } = req.body;
    if (!hash) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'No hash provided',
      });
    }

    // Validate hash format (e.g., hex string)
    if (!/^[0-9a-fA-F]+$/.test(hash)) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Invalid hash format. Must be a hexadecimal string.',
      });
    }

    console.log("Processing hash signing request... ✅");
    const signedData = await signHashWithUsbToken(hash);

    res.status(200).json({
      status: true,
      code: 200,
      data: signedData,
      message: 'Hash signed successfully',
    });
    console.log({
      status: true,
      code: 200,
      data: signedData,
      message: 'Hash signed and returned successfully',
    });
  } catch (err) {
    console.error('❌ Hash signing error:', err.message);
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'Failed to sign hash due to technical error',
      error: err.message,
    });
  }
});

app.post('/middleware/usb-dsc-sign', async (req, res) => {
  try {
    const inputPdfPath = path.resolve('C:\\tempDsc\\unsignedDoc.pdf');
    const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');
    if (!inputPdfPath) {
      return res.json({
        status: false,
        code: 500,
        data: "",
        message: 'Failed to sign pdf, try again',
      });
    }
    console.log("Middleware Connected Successfully .........✅");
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

    await fs.promises.access(outputPdfPath);
    res.status(200).json({
      status: true,
      code: 200,
      data: outputPdfPath,
      message: 'PDF signed successfully',
    });
    console.log({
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

app.post('/middleware/usb-dsc-download-pdf', async (req, res) => {
  try {
    const { pdfBase64 } = req.body;
    if (!pdfBase64) {
      return res.status(400).json({ status: false, message: 'No PDF base64 string provided' });
    }
    const outputDir = path.resolve('C:/tempDsc');
    const outputFileName = 'unsignedDoc.pdf';
    const outputPath = path.join(outputDir, outputFileName);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    const base64Data = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
    fs.writeFileSync(outputPath, Buffer.from(base64Data, 'base64'));
    console.log(`✅ PDF saved as unsignedDoc.pdf at: ${outputPath}`);
    res.status(200).json({
      status: true,
      message: 'PDF saved successfully as unsignedDoc.pdf',
      path: outputPath,
    });
  } catch (err) {
    console.error('❌ Error saving PDF:', err.message);
    res.status(500).json({
      status: false,
      message: 'The digital signature could not be completed, please try again.',
      error: err.message,
    });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});