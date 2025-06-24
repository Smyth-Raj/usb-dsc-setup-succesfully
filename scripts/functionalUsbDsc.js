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
console.log("Middleware Connected Successfully .........✅")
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
      linux: 'pwsh'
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
    const { width, height } = signaturePage.getSize();
    const boxWidth = 169;
    const boxHeight = 89;
    const boxX = width - boxWidth - 57;
    const boxY = 300;
    const now = new Date();
const day = String(now.getDate()).padStart(2, '0');
const month = String(now.getMonth() + 1).padStart(2, '0'); 
const year = String(now.getFullYear()).slice(-2); 
const dateStr = `${day}-${month}-${year}`;
const hours = String(now.getHours()).padStart(2, '0');
const minutes = String(now.getMinutes()).padStart(2, '0');
const seconds = String(now.getSeconds()).padStart(2, '0');
const timeStr = `${hours}:${minutes}:${seconds}`;
signaturePage.drawRectangle({
      x: boxX,
      y: boxY,
      width: boxWidth,
      height: boxHeight,
      borderColor: rgb(0, 0.5, 0),
      borderWidth: 2,
      color: rgb(0.95, 1, 0.95),
    });
signaturePage.drawImage(tickImage, {
      x: boxX + 8,
      y: boxY + boxHeight - 28,
      width: 16,
      height: 16,
    });
    signaturePage.drawText(`Digitally Signed by`, {
      x: boxX + 30,
      y: boxY + boxHeight - 20,
      size: 13,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });

    signaturePage.drawText(`${certificateInfo.cnName}`, {
      x: boxX + 30,
      y: boxY + boxHeight - 35,
      size: 13,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });

    signaturePage.drawText(`Date: ${dateStr}`, {
      x: boxX + 30,
      y: boxY + boxHeight - 50,
      size: 13,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });

    signaturePage.drawText(`${timeStr}`, {
      x: boxX + 30,
      y: boxY + boxHeight - 65,
      size: 13,
      font: helveticaBold,
      color: rgb(0, 0.3, 0),
    });
    const linkAnnotation = pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [boxX, boxY, boxX + boxWidth, boxY + boxHeight],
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
    console.log("Digital Signature Inprogress ............✅")
  }

   try {
    const signatureInfo = await getSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
  } catch (err) {
    console.error('❌ Signing process failed: contact to Admin', err);
  }
}
signPdfWithUsbToken({
 inputPdfPath: 'C:\\tempDsc\\Registration.pdf',
 outputPdfPath: 'C:\\tempDsc\\DigitalSignatureDocument.pdf',
  dataToSign: 'USB_DSC'
});

async function signPdfWithCert() {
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
      newPDF = SignPdf.sign(newPDF, this.certificate);
      return newPDF;
    }

    async _addPlaceholder() {
      const loadedPdf = await PDFDocument.load(this.pdfDoc);
      const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
      const DEFAULT_BYTE_RANGE_PLACEHOLDER = '**********';
      const pages = loadedPdf.getPages();
      const signaturePlaceholder = PDFHexString.of('A'.repeat(8000));
      const signatureLength = signaturePlaceholder.byteLength;

      ByteRange.push(PDFNumber.of(0));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));

      const validFrom = this.certInfo.validFrom || "";
      const validTo = this.certInfo.validTo || "";

      const formatDate = (dateStr) => {
        const date = new Date(dateStr);
        const year = date.getUTCFullYear();
        const month = String(date.getUTCMonth() + 1).padStart(2, '0');
        const day = String(date.getUTCDate()).padStart(2, '0');
        const hours = String(date.getUTCHours()).padStart(2, '0');
        const minutes = String(date.getUTCMinutes()).padStart(2, '0');
        const seconds = String(date.getUTCSeconds()).padStart(2, '0');
        const offset = "+05'30'";
        return `${year}/${month}/${day} ${hours}:${minutes}:${seconds} ${offset}`;
      };

      const formattedValidFrom = formatDate(validFrom);
      const formattedValidTo = formatDate(validTo);

      const certHex = this.certificate.toString('hex');

      const signatureDict = loadedPdf.context.obj({
        Type: 'Sig',
        Filter: 'Adobe.PPKLite',
        SubFilter: 'adbe.pkcs7.detached',
        ByteRange,
        Contents: signaturePlaceholder,
        Reason: PDFString.of(' Digitally Signed '),
        M: PDFString.fromDate(new Date(formattedValidTo)),
        ValidFrom: PDFString.of(formattedValidFrom),
        ValidTo: PDFString.of(formattedValidTo),
      });

      const signatureDictRef = loadedPdf.context.register(signatureDict);

      const widgetDict = loadedPdf.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Sig',
        Rect: [0, 0, 0, 0],
        V: signatureDictRef,
        T: PDFString.of('digital signature'),
        F: 4,
        P: pages[0].ref,
      });

      const widgetDictRef = loadedPdf.context.register(widgetDict);

      pages[0].node.set(PDFName.of('Annots'), loadedPdf.context.obj([widgetDictRef]));

      loadedPdf.catalog.set(
        PDFName.of('AcroForm'),
        loadedPdf.context.obj({
          SigFlags: 3,
          Fields: [widgetDictRef],
        })
      );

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
    const certPath = path.resolve('C:/tempDsc/certMan1.p12');

    const pdfBuffer = new SignPDF(
      pdfPath,
      certPath,
      {
        validFrom: "",
        validTo: ""
      }
    );

    const signedDocs = await pdfBuffer.signPDF();
    const pdfName = `C:\\tempDsc\\DigitalSignatureDocument.pdf`;
    fs.writeFileSync(pdfName, signedDocs);

    console.log({
      status: 200,
      message: `✅ Script executed successfully `,
      outputPath: pdfName,
    });
  } catch (err) {
    console.error({
      status: 500,
      error: err.message,
    });
  }
}

setTimeout(() => {
  signPdfWithCert();
}, 60 * 200); 
