
  // const { parentPort, workerData } = require('worker_threads');
  // const fs = require('fs').promises;
  // const path = require('path');
  // // const SignPdf = require('node-signpdf').default;

  // // const SignPdf = require(path.resolve(process.cwd(), 'node_modules', 'node-signpdf')).default;
  // const SignPdf = require(path.join(process.execPath, '..', 'node_modules', 'node-signpdf'))
  // const forge = require('node-forge');
  // const { exec } = require('child_process');
  // const {
  //   PDFDocument,
  //   rgb,
  //   StandardFonts,
  //   PDFName,
  //   PDFNumber,
  //   PDFHexString,
  //   PDFString,
  //   PDFArray,
  // } = require('pdf-lib');

  // async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign }) {
  //   async function getSignatureInfo(dataToSign) {
  //     return new Promise((resolve, reject) => {
  //       const shell = {
  //         win32: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
  //         darwin: 'pwsh',
  //         linux: 'pwsh',
  //       }[process.platform];

  //       fs.access(workerData.POWERSHELL_SCRIPT, fs.constants.R_OK)
  //         .then(() => {
  //           const command = `${shell} -ExecutionPolicy Bypass -File "${workerData.POWERSHELL_SCRIPT}" -DataToSign "${dataToSign}"`;
  //           exec(command, (error, stdout, stderr) => {
  //             if (error) return reject(`exec error: ${error.message}`);
  //             if (stderr && stderr.trim() !== '') return reject(`stderr: ${stderr}`);
  //             try {
  //               const signatureInfo = JSON.parse(stdout);
  //               if (signatureInfo?.signedData) {
  //                 resolve(signatureInfo);
  //               } else {
  //                 reject('Missing or malformed signature data in PowerShell output.');
  //               }
  //             } catch (parseError) {
  //               reject(`Error parsing PowerShell output: ${parseError.message}`);
  //             }
  //           });
  //         })
  //         .catch(() => reject('PowerShell script not found.'));
  //     });
  //   }

  //   async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
  //     const pdfBytes = await fs.readFile(pdfPath);
  //     const pdfDoc = await PDFDocument.load(pdfBytes);
  //     const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  //     const pages = pdfDoc.getPages();
  //     const signaturePage = pages[pages.length - 1];
  //     const tickImageBytes = await fs.readFile(workerData.CHECKMARK_PATH);
  //     const tickImage = await pdfDoc.embedPng(tickImageBytes);
  //     const { width } = signaturePage.getSize();
  //     const boxX = width - 169 - 57;
  //     const boxY = 300;
  //     const now = new Date();
  //     const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
  //     const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  //     const padding = 20;
  //     const lineHeight = 18;
  //     const textSize = 13;
  //     const texts = [
  //       'Digitally Signed by',
  //       certificateInfo.cnName || 'Unknown',
  //       `Date: ${dateStr}`,
  //       timeStr,
  //     ];
  //     const maxTextWidth = Math.max(...texts.map(text => helveticaBold.widthOfTextAtSize(text, textSize)));
  //     const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
  //     const dynamicHeight = 4 * lineHeight + 30;

  //     signaturePage.drawRectangle({
  //       x: boxX,
  //       y: boxY,
  //       width: dynamicWidth,
  //       height: dynamicHeight,
  //       borderColor: rgb(0, 0.5, 0),
  //       borderWidth: 2,
  //       color: rgb(0.95, 1, 0.95),
  //     });
  //     signaturePage.drawImage(tickImage, {
  //       x: boxX + 8,
  //       y: boxY + dynamicHeight - 28,
  //       width: 25,
  //       height: 16,
  //     });
  //     texts.forEach((text, i) => {
  //       signaturePage.drawText(text, {
  //         x: boxX + 40,
  //         y: boxY + dynamicHeight - 20 - i * lineHeight,
  //         size: textSize,
  //         font: helveticaBold,
  //         color: rgb(0, 0.3, 0),
  //       });
  //     });

  //     const linkAnnotation = pdfDoc.context.obj({
  //       Type: 'Annot',
  //       Subtype: 'Link',
  //       Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
  //       Border: [0, 0, 0],
  //     });
  //     const linkRef = pdfDoc.context.register(linkAnnotation);
  //     const annots = signaturePage.node.get(PDFName.of('Annots')) || pdfDoc.context.obj([]);
  //     annots.push(linkRef);
  //     signaturePage.node.set(PDFName.of('Annots'), annots);

  //     const pdfBytesOut = await pdfDoc.save();
  //     await fs.writeFile(outputPath, pdfBytesOut);
  //     console.log('Digital Signature Inprogress ............✅');
  //   }

  //   try {
  //     await fs.mkdir(workerData.TEMP_DSC_PATH, { recursive: true });
  //     const signatureInfo = await getSignatureInfo(dataToSign);
    
  //   await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
  //   } catch (err) {
  //     throw new Error(`USB DSC signing failed: ${err.message}`);
  //   }
  // }

  // async function signPdfWithCert({ inputPdfPath, outputPdfPath, certPath }) {
  //   const formatDate = (date) => {
  //     if (!(date instanceof Date) || isNaN(date)) return '';
  //     const year = date.getUTCFullYear();
  //     const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  //     const day = String(date.getUTCDate()).padStart(2, '0');
  //     const hours = String(date.getUTCHours()).padStart(2, '0');
  //     const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  //     const seconds = String(date.getUTCSeconds()).padStart(2, '0');
  //     const offsetMinutes = -date.getTimezoneOffset();
  //     const offsetSign = offsetMinutes >= 0 ? '+' : '-';
  //     const offsetHours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, '0');
  //     const offsetMins = String(Math.abs(offsetMinutes) % 60).padStart(2, '0');
  //     return `D:${year}${month}${day}${hours}${minutes}${seconds}${offsetSign}${offsetHours}'${offsetMins}'`;
  //   };

  //   class PDFArrayCustom extends PDFArray {
  //     static withContext(context) {
  //       return new PDFArrayCustom(context);
  //     }
  //     clone(context) {
  //       const clone = PDFArrayCustom.withContext(context || this.context);
  //       for (let idx = 0, len = this.size(); idx < len; idx++) {
  //         clone.push(this.array[idx]);
  //       }
  //       return clone;
  //     }
  //     toString() {
  //       let arrayString = '[';
  //       for (let idx = 0, len = this.size(); idx < len; idx++) {
  //         arrayString += this.get(idx).toString();
  //         if (idx < len - 1) arrayString += ' ';
  //       }
  //       return arrayString + ']';
  //     }
  //     sizeInBytes() {
  //       let size = 2;
  //       for (let idx = 0, len = this.size(); idx < len; idx++) {
  //         size += this.get(idx).sizeInBytes();
  //         if (idx < len - 1) size += 1;
  //       }
  //       return size;
  //     }
  //     copyBytesInto(buffer, offset) {
  //       const initialOffset = offset;
  //       buffer[offset++] = require('pdf-lib').CharCodes.LeftSquareBracket;
  //       for (let idx = 0, len = this.size(); idx < len; idx++) {
  //         offset += this.get(idx).copyBytesInto(buffer, offset);
  //         if (idx < len - 1) buffer[offset++] = require('pdf-lib').CharCodes.Space;
  //       }
  //       buffer[offset++] = require('pdf-lib').CharCodes.RightSquareBracket;
  //       return offset - initialOffset;
  //     }
  //   }

  //   class SignPDF {
  //     constructor(pdfFile, certFile, certInfo = {}) {
  //       this.pdfDoc = pdfFile;
  //       this.certificate = certFile;
  //       this.certInfo = certInfo;
  //     }

  //     async signPDF() {
  //       const newPDF = await this._addPlaceholder();
  //       return SignPdf.sign(newPDF, this.certificate);
  //     }

  //     async _addPlaceholder() {
  //       const loadedPdf = await PDFDocument.load(this.pdfDoc);
  //       const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
  //       const DEFAULT_BYTE_RANGE_PLACEHOLDER = '**********';
  //       const pages = loadedPdf.getPages();
  //       const signaturePage = pages[pages.length - 1];
  //       const helveticaBold = await loadedPdf.embedFont(StandardFonts.HelveticaBold);
  //       const { width } = signaturePage.getSize();
  //       const boxX = width - 169 - 57;
  //       const boxY = 300;
  //       const padding = 20;
  //       const lineHeight = 18;
  //       const textSize = 13;
  //       const now = new Date();
  //       const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
  //       const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  //       const texts = [
  //         'Digitally Signed by',
  //         this.certInfo.cnName || 'Unknown',
  //         `Date: ${dateStr}`,
  //         timeStr,
  //       ];
  //       const maxTextWidth = Math.max(...texts.map(text => helveticaBold.widthOfTextAtSize(text, textSize)));
  //       const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
  //       const dynamicHeight = 4 * lineHeight + 30;

  //       ByteRange.push(PDFNumber.of(0));
  //       ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
  //       ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
  //       ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));

  //       let validFrom = this.certInfo.validFrom;
  //       let validTo = this.certInfo.validTo;
  //       let cnName = this.certInfo.cnName || 'Unknown';
  //       try {
  //         const p12Asn1 = forge.asn1.fromDer(this.certificate.toString('binary'));
  //         const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, '');
  //         const certBags = p12.getBags({ bagType: forge.pki.oids.certBag });
  //         const cert = certBags[forge.pki.oids.certBag][0].cert;
  //         validFrom = cert.validity.notBefore.toISOString();
  //         validTo = cert.validity.notAfter.toISOString();
  //         cnName = cert.subject.getField('CN')?.value || 'Unknown';
  //         const now = new Date();
  //         if (new Date(validFrom) > now || new Date(validTo) < now) {
  //           throw new Error('Certificate is not currently valid');
  //         }
  //       } catch (err) {
  //         console.error('❌ Certificate validation error:', err.message);
  //         validFrom = validFrom || new Date().toISOString();
  //         validTo = validTo || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  //       }

  //       const signatureDict = loadedPdf.context.obj({
  //         Type: 'Sig',
  //         Filter: 'Adobe.PPKLite',
  //         SubFilter: 'adbe.pkcs7.detached',
  //         ByteRange,
  //         Contents: PDFHexString.of('A'.repeat(8000)),
  //         Reason: PDFString.of('Digitally Signed'),
  //         Name: PDFString.of(cnName),
  //         M: PDFString.of(formatDate(now)),
  //         ValidFrom: PDFString.of(formatDate(validFrom)),
  //         ValidTo: PDFString.of(formatDate(validTo)),
  //       });
  //       const signatureDictRef = loadedPdf.context.register(signatureDict);
  //       const widgetDict = loadedPdf.context.obj({
  //         Type: 'Annot',
  //         Subtype: 'Widget',
  //         FT: 'Sig',
  //         Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
  //         V: signatureDictRef,
  //         T: PDFString.of('Digital Signature'),
  //         F: PDFNumber.of(132),
  //         P: signaturePage.ref,
  //         AP: loadedPdf.context.obj({ N: signatureDictRef }),
  //       });
  //       const widgetDictRef = loadedPdf.context.register(widgetDict);
  //       const pageAnnots = signaturePage.node.lookup(PDFName.of('Annots')) || loadedPdf.context.obj([]);
  //       pageAnnots.push(widgetDictRef);
  //       signaturePage.node.set(PDFName.of('Annots'), pageAnnots);

  //       let acroForm = loadedPdf.catalog.lookup(PDFName.of('AcroForm'));
  //       if (!acroForm) {
  //         acroForm = loadedPdf.context.obj({
  //           SigFlags: PDFNumber.of(3),
  //           Fields: loadedPdf.context.obj([widgetDictRef]),
  //         });
  //         loadedPdf.catalog.set(PDFName.of('AcroForm'), loadedPdf.context.register(acroForm));
  //       } else {
  //         let fields = acroForm.lookup(PDFName.of('Fields')) || loadedPdf.context.obj([]);
  //         if (fields instanceof PDFArray && !fields.includes(widgetDictRef)) {
  //           fields.push(widgetDictRef);
  //         }
  //         acroForm.set(PDFName.of('Fields'), fields);
  //         acroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
  //       }

  //       const pdfBytes = await loadedPdf.save({ useObjectStreams: false });
  //       return SignPDF.unit8ToBuffer(pdfBytes);
  //     }

  //     static unit8ToBuffer(unit8) {
  //       return Buffer.from(unit8);
  //     }
  //   }

  //   try {
  //     await fs.access(certPath, fs.constants.R_OK);
  //     const pdfBuffer = await fs.readFile(inputPdfPath);
  //     const certBuffer = await fs.readFile(certPath);
  //     const pdfSigner = new SignPDF(pdfBuffer, certBuffer, {
  //       validFrom: new Date().toISOString(),
  //       validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
  //       cnName: 'Digital Signer',
  //     });
  //     const signedDocs = await pdfSigner.signPDF();
  //     await fs.writeFile(outputPdfPath, signedDocs);
  //   } catch (err) {
  //     throw new Error(`Certificate signing failed: ${err.message}`);
  //   }
  // }

  // if (workerData.task === 'signPdfWithUsbToken') {
  //   signPdfWithUsbToken(workerData)
  //     .then(() => parentPort.postMessage({ status: 'success' }))
  //     .catch(err => parentPort.postMessage({ status: 'error', message: err.message }));
  // } else if (workerData.task === 'signPdfWithCert') {
  //   signPdfWithCert(workerData)
  //     .then(() => parentPort.postMessage({ status: 'success' }))
  //     .catch(err => parentPort.postMessage({ status: 'error', message: err.message }));
  // }


  //###############################started debuggings ##############
 
  
const { parentPort, workerData } = require('worker_threads');
const fsPromises = require('fs').promises;
const fs = require('fs');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const forge = require('node-forge');
const { exec } = require('child_process');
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
const logger = require('./logger');
const resolveScriptPath = (scriptName) => {
  try {
    fs.accessSync(workerData.POWERSHELL_SCRIPT, fs.constants.R_OK);
    return workerData.POWERSHELL_SCRIPT;
  } catch {
    const fallbackPath = path.resolve(__dirname, scriptName);
    try {
      fs.accessSync(fallbackPath, fs.constants.R_OK);
      return fallbackPath;
    } catch {
      throw new Error(`Cannot locate ${scriptName} at ${workerData.POWERSHELL_SCRIPT} or ${fallbackPath}`);
    }
  }
};


async function appendToDataJson(dateStr, timeStr) {
  const jsonPath = 'C:\\TempDsc\\certs\\data.json';
  try {
    await fsPromises.mkdir(path.dirname(jsonPath), { recursive: true });

    let jsonData = {};
    try {
      const fileContent = await fsPromises.readFile(jsonPath, 'utf8');
      if (fileContent.trim()) {
        jsonData = JSON.parse(fileContent);
        if (typeof jsonData !== 'object' || Array.isArray(jsonData)) {
          logger.warn(`[appendToDataJson] Invalid JSON structure, expected object. Reinitializing.`);
          jsonData = {};
        }
      }
    } catch (err) {
      if (err.code === 'ENOENT') {
        logger.info(`[appendToDataJson] data.json does not exist, creating new file`);
      } else {
        logger.error(`[appendToDataJson] Error reading/parsing data.json: ${err.message}`, err.stack);
      }
    }

    jsonData.SigningDateStr = dateStr;
    jsonData.SigningTimeStr = timeStr;

    await fsPromises.writeFile(jsonPath, JSON.stringify(jsonData, null, 2), 'utf8');
  } catch (err) {
    logger.error(`[appendToDataJson] Failed to update data.json: ${err.message}`, err.stack);
    throw new Error(`Failed to update data.json: ${err.message}`);
  }
}
async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign }) {
  async function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
      const shell = {
        win32: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
        darwin: 'pwsh',
        linux: 'pwsh',
      }[process.platform];

      try {
        const scriptPath = resolveScriptPath('signer.ps1');
        const command = `${shell} -ExecutionPolicy Bypass -File "${scriptPath}" -DataToSign "${dataToSign}"`;
        console.log(`[getSignatureInfo] Executing command: ${command}`); // Debug log
        exec(command, (error, stdout, stderr) => {
          if (error) {
            logger.error(`[getSignatureInfo] exec error: ${error.message}`, error.stack);
            return reject(new Error(`exec error: ${error.message}`));
          }
          if (stderr && stderr.trim() !== '') {
            logger.error(`[getSignatureInfo] stderr: ${stderr}`);
            return reject(new Error(`stderr: ${stderr}`));
          }
          try {
            const signatureInfo = JSON.parse(stdout);
            if (signatureInfo?.signedData) {
              resolve(signatureInfo);
            } else {
              logger.error('[getSignatureInfo] Missing or malformed signature data in PowerShell output');
              reject(new Error('Missing or malformed signature data in PowerShell output'));
            }
          } catch (parseError) {
            logger.error(`[getSignatureInfo] Error parsing PowerShell output: ${parseError.message}`, parseError.stack);
            reject(new Error(`Error parsing PowerShell output: ${parseError.message}`));
          }
        });
      } catch (err) {
        logger.error(`[getSignatureInfo] PowerShell script access failed: ${err.message}`, err.stack);
        reject(new Error(`PowerShell script access failed: ${err.message}`));
      }
    });
  }

  async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
    try {
      const pdfBytes = await fsPromises.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const pages = pdfDoc.getPages();
      const signaturePage = pages[pages.length - 1];
      const tickImageBytes = await fsPromises.readFile(workerData.CHECKMARK_PATH);
      const tickImage = await pdfDoc.embedPng(tickImageBytes);
      const { width } = signaturePage.getSize();
      const boxX = width - 169 - 57;
      const boxY = 300;
      const now = new Date();
      const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      const padding = 20;
      const lineHeight = 18;
      const textSize = 13;
      const texts = [
        'Digitally Signed by',
        certificateInfo.cnName || 'Unknown',
        `Date: ${dateStr}`,
        timeStr,
      ];
      await appendToDataJson(dateStr, timeStr);
      const maxTextWidth = Math.max(...texts.map(text => helveticaBold.widthOfTextAtSize(text, textSize)));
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
      texts.forEach((text, i) => {
        signaturePage.drawText(text, {
          x: boxX + 40,
          y: boxY + dynamicHeight - 20 - i * lineHeight,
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

      const pdfBytesOut = await pdfDoc.save();
      await fsPromises.writeFile(outputPath, pdfBytesOut);
      console.log('Digital Signature Inprogress ............✅');
    } catch (err) {
      logger.error(`[embedSignature] Error embedding signature: ${err.message}`, err.stack);
      throw new Error(`Error embedding signature: ${err.message}`);
    }
  }

  try {
    await fsPromises.mkdir(workerData.TEMP_DSC_PATH, { recursive: true });
    const signatureInfo = await getSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath); // Fixed outputPath to outputPdfPath
  } catch (err) {
    logger.error(`[signPdfWithUsbToken] Failed: ${err.message}`, err.stack);
    throw new Error(`USB DSC signing failed: ${err.message}`);
  }
}

async function signPdfWithCert({ inputPdfPath, outputPdfPath, certPath }) {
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
      this.pdfDoc = pdfFile;
      this.certificate = certFile;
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
      const pages = loadedPdf.getPages();
      const signaturePage = pages[pages.length - 1];
      const helveticaBold = await loadedPdf.embedFont(StandardFonts.HelveticaBold);
      const { width } = signaturePage.getSize();
      const boxX = width - 169 - 57;
      const boxY = 300;
      const padding = 20;
      const lineHeight = 18;
      const textSize = 13;
      const now = new Date();
      const dateStr = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      
      const texts = [
        'Digitally Signed by',
        this.certInfo.cnName || 'Unknown',
        `Date: ${dateStr}`,
        timeStr,
      ];
      
      const maxTextWidth = Math.max(...texts.map(text => helveticaBold.widthOfTextAtSize(text, textSize)));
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
        cnName = cert.subject.getField('CN')?.value || 'Unknown';
        const now = new Date();
        if (new Date(validFrom) > now || new Date(validTo) < now) {
          throw new Error('Certificate is not currently valid');
        }
        
      } catch (err) {
        logger.error(`[signPdfWithCert] Certificate validation error: ${err.message}`, err.stack);
        validFrom = validFrom || new Date().toISOString();
        validTo = validTo || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      }

      const signatureDict = loadedPdf.context.obj({
        Type: 'Sig',
        Filter: 'Adobe.PPKLite',
        SubFilter: 'adbe.pkcs7.detached',
        ByteRange,
        Contents: PDFHexString.of('A'.repeat(8000)),
        Reason: PDFString.of('Digitally Signed'),
        Name: PDFString.of(cnName),
        M: PDFString.of(formatDate(now)),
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
      return Buffer.from(unit8);
    }
  }

  try {
    await fsPromises.access(certPath, fs.constants.R_OK);
    const pdfBuffer = await fsPromises.readFile(inputPdfPath);
    const certBuffer = await fsPromises.readFile(certPath);
    const pdfSigner = new SignPDF(pdfBuffer, certBuffer, {
      validFrom: new Date().toISOString(),
      validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      cnName: 'Digital Signer',
    });
    const signedDocs = await pdfSigner.signPDF();
    await fsPromises.writeFile(outputPdfPath, signedDocs);
  } catch (err) {
    logger.error(`[signPdfWithCert] Failed: ${err.message}`, err.stack);
    throw new Error(`Certificate signing failed: ${err.message}`);
  }
}

if (workerData.task === 'signPdfWithUsbToken') {
  signPdfWithUsbToken(workerData)
    .then(() => parentPort.postMessage({ status: 'success' }))
    .catch(err => parentPort.postMessage({ status: 'error', message: err.message }));
} else if (workerData.task === 'signPdfWithCert') {
  signPdfWithCert(workerData)
    .then(() => parentPort.postMessage({ status: 'success' }))
    .catch(err => parentPort.postMessage({ status: 'error', message: err.message }));
}