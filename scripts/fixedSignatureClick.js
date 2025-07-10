const express = require('express');
const multer = require('multer');
const fs = require('fs');
const { exec } = require('child_process');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const {
  PDFDocument,
  rgb,
  StandardFonts,
  PDFName,
  PDFNumber,
  PDFHexString,
  PDFString,
} = require('pdf-lib');

const app = express();
app.use(express.json());

// Multer configuration for PDF upload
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

// signPdfWithUsbToken function
async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = "USB_DSC" }) {
  const tempDscPath = path.resolve('C:\\tempDsc');

  async function ensureTempDscFolder() {
    try {
      await fs.promises.mkdir(tempDscPath, { recursive: true });
    } catch (err) {
      throw new Error(`Failed to create tempDsc folder: ${err.message}`);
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
          return reject(`PowerShell exec error: ${error.message}`);
        }
        if (stderr && stderr.trim() !== '') {
          return reject(`PowerShell stderr: ${stderr}`);
        }
        try {
          const signatureInfo = JSON.parse(stdout);
          if (signatureInfo && signatureInfo.signedData && signatureInfo.cnName) {
            const isHex = /^[0-9A-Fa-f]+$/.test(signatureInfo.signedData);
            const isBase64 = /^[A-Za-z0-9+/=]+$/.test(signatureInfo.signedData);
            if (!isHex && !isBase64) {
              return reject('Invalid signedData format: must be hex or base64');
            }
            return resolve(signatureInfo);
          } else {
            return reject('Missing or malformed signature data');
          }
        } catch (parseError) {
          return reject(`Error parsing PowerShell output: ${parseError.message}`);
        }
      });
    });
  }

  async function embedSignature(pdfPath, signatureData, certificateInfo, outputPdfPath) {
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
    const nameWidth = helveticaBold.widthOfTextAtSize(certificateInfo.cnName, textSize);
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

    signaturePage.drawText(certificateInfo.cnName, {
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

    let signatureBytes;
    if (/^[0-9A-Fa-f]+$/.test(signatureData)) {
      signatureBytes = Buffer.from(signatureData, 'hex');
    } else if (/^[A-Za-z0-9+/=]+$/.test(signatureData)) {
      signatureBytes = Buffer.from(signatureData, 'base64');
    } else {
      throw new Error('Invalid signedData format: must be hex or base64');
    }

    const signatureDict = pdfDoc.context.obj({
      Type: 'Sig',
      Filter: 'Adobe.PPKLite',
      SubFilter: 'adbe.pkcs7.detached',
      Contents: PDFHexString.fromText(signatureBytes.toString('hex')),
      Name: PDFString.of(certificateInfo.cnName || 'Unknown Signer'),
      M: PDFString.of(`D:${now.getUTCFullYear()}${month}${day}${hours}${minutes}${seconds}+05'30'`),
      Reason: PDFString.of('Digitally Signed'),
    });

    const signatureDictRef = pdfDoc.context.register(signatureDict);

    const widgetDict = pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Widget',
      FT: 'Sig',
      Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
      V: signatureDictRef,
      T: PDFString.of('Signature1'),
      F: 4,
      P: signaturePage.ref,
    });

    const widgetRef = pdfDoc.context.register(widgetDict);

    const annots = signaturePage.node.lookup(PDFName.of('Annots'));
    if (annots) {
      annots.push(widgetRef);
    } else {
      signaturePage.node.set(PDFName.of('Annots'), pdfDoc.context.obj([widgetRef]));
    }

    let acroForm = pdfDoc.catalog.lookup(PDFName.of('AcroForm'));
    if (!acroForm) {
      acroForm = pdfDoc.context.obj({
        SigFlags: 3,
        Fields: [],
      });
      pdfDoc.catalog.set(PDFName.of('AcroForm'), pdfDoc.context.register(acroForm));
    }
    const fields = acroForm.lookup(PDFName.of('Fields')) || pdfDoc.context.obj([]);
    fields.push(widgetRef);
    acroForm.set(PDFName.of('Fields'), fields);

    const pdfBytes = await pdfDoc.save({ useObjectStreams: false });
    fs.writeFileSync(outputPdfPath, pdfBytes);
    console.log("Digital Signature (USB Token) Inprogress ............✅");
  }

  try {
    const signatureInfo = await getSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
    return true;
  } catch (err) {
    throw new Error(`signPdfWithUsbToken failed: ${err.message}`);
  }
}

// signPdfWithCert function
async function signPdfWithCert({ inputPdfPath, outputPdfPath }) {
  class PDFArrayCustom extends require('pdf-lib').PDFArray {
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
      newPDF = SignPdf.sign(newPDF, this.certificate, {
        passphrase: process.env.P12_PASSWORD || 'securepassword123',
      });
      return newPDF;
    }

    async _addPlaceholder() {
      const loadedPdf = await PDFDocument.load(this.pdfDoc);
      const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
      const pages = loadedPdf.getPages();
      const signaturePage = pages[pages.length - 1];
      const signaturePlaceholder = PDFHexString.of('0'.repeat(8192));

      const pdfBytes = await loadedPdf.save({ useObjectStreams: false });
      const signatureLength = 8192;
      const byteRange = [
        0,
        '/ByteRangePlaceholder',
        '/ByteRangePlaceholder',
        '/ByteRangePlaceholder'
      ];

      ByteRange.push(PDFNumber.of(byteRange[0]));
      ByteRange.push(PDFName.of('ByteRangePlaceholder'));
      ByteRange.push(PDFName.of('ByteRangePlaceholder'));
      ByteRange.push(PDFName.of('ByteRangePlaceholder'));

      const now = new Date();
      const formatDate = () => {
        const year = now.getUTCFullYear();
        const month = String(now.getUTCMonth() + 1).padStart(2, '0');
        const day = String(now.getUTCDate()).padStart(2, '0');
        const hours = String(now.getUTCHours()).padStart(2, '0');
        const minutes = String(now.getUTCMinutes()).padStart(2, '0');
        const seconds = String(now.getUTCSeconds()).padStart(2, '0');
        return `D:${year}${month}${day}${hours}${minutes}${seconds}+05'30'`;
      };

      const formattedDate = formatDate();

      const signatureDict = loadedPdf.context.obj({
        Type: 'Sig',
        Filter: 'Adobe.PPKLite',
        SubFilter: 'adbe.pkcs7.detached',
        ByteRange,
        Contents: signaturePlaceholder,
        Reason: PDFString.of('Digitally Signed'),
        M: PDFString.of(formattedDate),
      });

      const signatureDictRef = loadedPdf.context.register(signatureDict);

      const widgetDict = loadedPdf.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Sig',
        Rect: [0, 0, 0, 0], // Invisible
        V: signatureDictRef,
        T: PDFString.of('Signature2'),
        F: 4,
        P: signaturePage.ref,
      });

      const widgetDictRef = loadedPdf.context.register(widgetDict);

      const annots = signaturePage.node.lookup(PDFName.of('Annots'));
      if (annots) {
        annots.push(widgetDictRef);
      } else {
        signaturePage.node.set(PDFName.of('Annots'), loadedPdf.context.obj([widgetDictRef]));
      }

      let acroForm = loadedPdf.catalog.lookup(PDFName.of('AcroForm'));
      if (!acroForm) {
        acroForm = loadedPdf.context.obj({
          SigFlags: 3,
          Fields: [],
        });
        loadedPdf.catalog.set(PDFName.of('AcroForm'), pdfDoc.context.register(acroForm));
      }
      const fields = acroForm.lookup(PDFName.of('Fields')) || loadedPdf.context.obj([]);
      fields.push(widgetDictRef);
      acroForm.set(PDFName.of('Fields'), fields);

      const finalPdfBytes = await loadedPdf.save({ useObjectStreams: false });
      return SignPDF.unit8ToBuffer(finalPdfBytes);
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
    const certPath = path.resolve('C:\\tempDsc\\certMan1.p12');
    await new Promise((resolve, reject) => {
      exec(`openssl pkcs12 -in "${certPath}" -nokeys -passin pass:${process.env.P12_PASSWORD || 'securepassword123'}`, (err) => {
        if (err) reject(`Invalid certificate or passphrase: ${err.message}`);
        else resolve();
      });
    });

    const pdfBuffer = new SignPDF(inputPdfPath, certPath, {
      validFrom: new Date().toISOString(),
      validTo: new Date().toISOString(),
    });
    const signedDocs = await pdfBuffer.signPDF();
    fs.writeFileSync(outputPdfPath, signedDocs);
    console.log("Digital Signature (Certificate) Inprogress ............✅");
    return true;
  } catch (err) {
    throw new Error(`signPdfWithCert failed: ${err.message}`);
  }
}

// Routes
app.post('/sign-pdf', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ status: 400, message: 'No PDF file uploaded' });
    }

    const inputPdfPath = path.resolve('C:\\tempDsc\\Registration.pdf');
    const tempPdfPath = path.resolve('C:\\tempDsc\\TempSigned.pdf');
    const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');

    console.log("Middleware Connected Successfully .........✅");

    // Step 1: signPdfWithUsbToken
    const usbTokenSuccess = await signPdfWithUsbToken({
      inputPdfPath,
      outputPdfPath: tempPdfPath,
      dataToSign: 'USB_DSC',
    });

    // Step 2: signPdfWithCert
    const certSuccess = await signPdfWithCert({
      inputPdfPath: tempPdfPath,
      outputPdfPath,
    });

    // Verify output file
    await fs.promises.access(outputPdfPath);

    if (usbTokenSuccess && certSuccess) {
      res.status(200).json({
        status: 200,
        message: 'PDF signed successfully',
        outputPath: outputPdfPath,
      });
    } else {
      throw new Error('One or both signing steps failed');
    }
  } catch (err) {
    console.error('❌ Route error:', err.message);
    res.status(500).json({
      status: 500,
      message: 'Failed to sign PDF',
      error: err.message,
    });
  }
});

app.get('/download-signed-pdf', async (req, res) => {
  try {
    const outputPdfPath = path.resolve('C:\\tempDsc\\DigitalSignatureDocument.pdf');
    await fs.promises.access(outputPdfPath);
    res.download(outputPdfPath, 'DigitalSignatureDocument.pdf', (err) => {
      if (err) {
        console.error('❌ Download error:', err.message);
        res.status(500).json({
          status: 500,
          message: 'Failed to download PDF',
          error: err.message,
        });
      }
    });
  } catch (err) {
    res.status(404).json({
      status: 404,
      message: 'Signed PDF not found',
      error: err.message,
    });
  }
});

// Start server
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});