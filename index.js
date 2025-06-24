// /**
//  * RAJENDRA VERMA : UTL 1927 : 6-6-2025
//  */

// const express = require('express');
// const multer = require('multer');
// const fs = require('fs').promises;
// const fsp = require('fs')
// const { exec } = require('child_process');
// const path = require('path');
// // const SignPdf = require(require.resolve('node-signpdf')).default;
//  const signpdf = require(path.join(process.execPath, '..', 'node_modules', 'node-signpdf')).default;
// const forge = require('node-forge');
// const https = require('https');
// const os = require('os');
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
// const cors = require('cors');
// const fetch = require('node-fetch');
// const { Worker, parentPort, workerData } = require('worker_threads');

// const app = express();
// const TEMP_DSC_PATH = path.resolve('C:\\tempDsc');
// const UNSIGNED_PDF_PATH = path.join(TEMP_DSC_PATH, 'unsignedDoc.pdf');
// const SIGNED_PDF_PATH = path.join(TEMP_DSC_PATH, 'DigitalSignatureDocument.pdf');
// const CERT_PATH = path.join(TEMP_DSC_PATH, 'certMan1.p12');
// const CHECKMARK_PATH = path.join(__dirname, 'checkmark.png');
// const POWERSHELL_SCRIPT = path.join(__dirname,'signer.ps1');

// app.use(cors({ origin: '*' }));
// app.use(express.json());
// app.use(express.urlencoded({ extended: true }));

// const httpsAgent = new https.Agent({ rejectUnauthorized: false });

// const storage = multer.diskStorage({
//   destination: async (req, file, cb) => {
//     try {
//       await fs.mkdir(TEMP_DSC_PATH, { recursive: true });
//       cb(null, TEMP_DSC_PATH);
//     } catch (err) {
//       cb(new Error(`Failed to create tempDsc folder: ${err.message}`));
//     }
//   },
//   filename: (req, file, cb) => cb(null, 'Registration.pdf'),
// });

// const upload = multer({
//   storage,
//   fileFilter: (req, file, cb) => {
//     if (path.extname(file.originalname).toLowerCase() === '.pdf') {
//       cb(null, true);
//     } else {
//       cb(new Error('Only PDF files are allowed'));
//     }
//   },
// });

// let payloadResult;

// const workerScript = `
//   const { parentPort, workerData } = require('worker_threads');
//   const fs = require('fs').promises;
//   const path = require('path');
//   const SignPdf = require('node-signpdf').default;
//   const forge = require('node-forge');
//   const { exec } = require('child_process');
//   const {
//     PDFDocument,
//     rgb,
//     StandardFonts,
//     PDFName,
//     PDFNumber,
//     PDFHexString,
//     PDFString,
//     PDFArray,
//   } = require('pdf-lib');

//   async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign }) {
//     async function getSignatureInfo(dataToSign) {
//       return new Promise((resolve, reject) => {
//         const shell = {
//           win32: 'C:\\\\Windows\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe',
//           darwin: 'pwsh',
//           linux: 'pwsh',
//         }[process.platform];

//         fs.access(workerData.POWERSHELL_SCRIPT, fs.constants.R_OK)
//           .then(() => {
//             const command = \`\${shell} -ExecutionPolicy Bypass -File "\${workerData.POWERSHELL_SCRIPT}" -DataToSign "\${dataToSign}"\`;
//             exec(command, (error, stdout, stderr) => {
//               if (error) return reject(\`exec error: \${error.message}\`);
//               if (stderr && stderr.trim() !== '') return reject(\`stderr: \${stderr}\`);
//               try {
//                 const signatureInfo = JSON.parse(stdout);
//                 if (signatureInfo?.signedData) {
//                   resolve(signatureInfo);
//                 } else {
//                   reject('Missing or malformed signature data in PowerShell output.');
//                 }
//               } catch (parseError) {
//                 reject(\`Error parsing PowerShell output: \${parseError.message}\`);
//               }
//             });
//           })
//           .catch(() => reject('PowerShell script not found.'));
//       });
//     }

//     async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
//       const pdfBytes = await fs.readFile(pdfPath);
//       const pdfDoc = await PDFDocument.load(pdfBytes);
//       const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
//       const pages = pdfDoc.getPages();
//       const signaturePage = pages[pages.length - 1];
//       const tickImageBytes = await fs.readFile(workerData.CHECKMARK_PATH);
//       const tickImage = await pdfDoc.embedPng(tickImageBytes);
//       const { width } = signaturePage.getSize();
//       const boxX = width - 169 - 57;
//       const boxY = 300;
//       const now = new Date();
//       const dateStr = \`\${String(now.getDate()).padStart(2, '0')}-\${String(now.getMonth() + 1).padStart(2, '0')}-\${now.getFullYear()}\`;
//       const timeStr = \`\${String(now.getHours()).padStart(2, '0')}:\${String(now.getMinutes()).padStart(2, '0')}:\${String(now.getSeconds()).padStart(2, '0')}\`;
//       const padding = 20;
//       const lineHeight = 18;
//       const textSize = 13;
//       const texts = [
//         'Digitally Signed by',
//         certificateInfo.cnName || 'Unknown',
//         \`Date: \${dateStr}\`,
//         timeStr,
//       ];
//       const maxTextWidth = Math.max(...texts.map(text => helveticaBold.widthOfTextAtSize(text, textSize)));
//       const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
//       const dynamicHeight = 4 * lineHeight + 30;

//       signaturePage.drawRectangle({
//         x: boxX,
//         y: boxY,
//         width: dynamicWidth,
//         height: dynamicHeight,
//         borderColor: rgb(0, 0.5, 0),
//         borderWidth: 2,
//         color: rgb(0.95, 1, 0.95),
//       });
//       signaturePage.drawImage(tickImage, {
//         x: boxX + 8,
//         y: boxY + dynamicHeight - 28,
//         width: 25,
//         height: 16,
//       });
//       texts.forEach((text, i) => {
//         signaturePage.drawText(text, {
//           x: boxX + 40,
//           y: boxY + dynamicHeight - 20 - i * lineHeight,
//           size: textSize,
//           font: helveticaBold,
//           color: rgb(0, 0.3, 0),
//         });
//       });

//       const linkAnnotation = pdfDoc.context.obj({
//         Type: 'Annot',
//         Subtype: 'Link',
//         Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
//         Border: [0, 0, 0],
//       });
//       const linkRef = pdfDoc.context.register(linkAnnotation);
//       const annots = signaturePage.node.get(PDFName.of('Annots')) || pdfDoc.context.obj([]);
//       annots.push(linkRef);
//       signaturePage.node.set(PDFName.of('Annots'), annots);

//       const pdfBytesOut = await pdfDoc.save();
//       await fs.writeFile(outputPath, pdfBytesOut);
//       console.log('Digital Signature Inprogress ............✅');
//     }

//     try {
//       await fs.mkdir(workerData.TEMP_DSC_PATH, { recursive: true });
//       const signatureInfo = await getSignatureInfo(dataToSign);

//     await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
//     } catch (err) {
//       throw new Error(\`USB DSC signing failed: \${err.message}\`);
//     }
//   }

//   async function signPdfWithCert({ inputPdfPath, outputPdfPath, certPath }) {
//     const formatDate = (date) => {
//       if (!(date instanceof Date) || isNaN(date)) return '';
//       const year = date.getUTCFullYear();
//       const month = String(date.getUTCMonth() + 1).padStart(2, '0');
//       const day = String(date.getUTCDate()).padStart(2, '0');
//       const hours = String(date.getUTCHours()).padStart(2, '0');
//       const minutes = String(date.getUTCMinutes()).padStart(2, '0');
//       const seconds = String(date.getUTCSeconds()).padStart(2, '0');
//       const offsetMinutes = -date.getTimezoneOffset();
//       const offsetSign = offsetMinutes >= 0 ? '+' : '-';
//       const offsetHours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, '0');
//       const offsetMins = String(Math.abs(offsetMinutes) % 60).padStart(2, '0');
//       return \`D:\${year}\${month}\${day}\${hours}\${minutes}\${seconds}\${offsetSign}\${offsetHours}'\${offsetMins}'\`;
//     };

//     class PDFArrayCustom extends PDFArray {
//       static withContext(context) {
//         return new PDFArrayCustom(context);
//       }
//       clone(context) {
//         const clone = PDFArrayCustom.withContext(context || this.context);
//         for (let idx = 0, len = this.size(); idx < len; idx++) {
//           clone.push(this.array[idx]);
//         }
//         return clone;
//       }
//       toString() {
//         let arrayString = '[';
//         for (let idx = 0, len = this.size(); idx < len; idx++) {
//           arrayString += this.get(idx).toString();
//           if (idx < len - 1) arrayString += ' ';
//         }
//         return arrayString + ']';
//       }
//       sizeInBytes() {
//         let size = 2;
//         for (let idx = 0, len = this.size(); idx < len; idx++) {
//           size += this.get(idx).sizeInBytes();
//           if (idx < len - 1) size += 1;
//         }
//         return size;
//       }
//       copyBytesInto(buffer, offset) {
//         const initialOffset = offset;
//         buffer[offset++] = require('pdf-lib').CharCodes.LeftSquareBracket;
//         for (let idx = 0, len = this.size(); idx < len; idx++) {
//           offset += this.get(idx).copyBytesInto(buffer, offset);
//           if (idx < len - 1) buffer[offset++] = require('pdf-lib').CharCodes.Space;
//         }
//         buffer[offset++] = require('pdf-lib').CharCodes.RightSquareBracket;
//         return offset - initialOffset;
//       }
//     }

//     class SignPDF {
//       constructor(pdfFile, certFile, certInfo = {}) {
//         this.pdfDoc = pdfFile;
//         this.certificate = certFile;
//         this.certInfo = certInfo;
//       }

//       async signPDF() {
//         const newPDF = await this._addPlaceholder();
//         return SignPdf.sign(newPDF, this.certificate);
//       }

//       async _addPlaceholder() {
//         const loadedPdf = await PDFDocument.load(this.pdfDoc);
//         const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
//         const DEFAULT_BYTE_RANGE_PLACEHOLDER = '**********';
//         const pages = loadedPdf.getPages();
//         const signaturePage = pages[pages.length - 1];
//         const helveticaBold = await loadedPdf.embedFont(StandardFonts.HelveticaBold);
//         const { width } = signaturePage.getSize();
//         const boxX = width - 169 - 57;
//         const boxY = 300;
//         const padding = 20;
//         const lineHeight = 18;
//         const textSize = 13;
//         const now = new Date();
//         const dateStr = \`\${String(now.getDate()).padStart(2, '0')}-\${String(now.getMonth() + 1).padStart(2, '0')}-\${now.getFullYear()}\`;
//         const timeStr = \`\${String(now.getHours()).padStart(2, '0')}:\${String(now.getMinutes()).padStart(2, '0')}:\${String(now.getSeconds()).padStart(2, '0')}\`;
//         const texts = [
//           'Digitally Signed by',
//           this.certInfo.cnName || 'Unknown',
//           \`Date: \${dateStr}\`,
//           timeStr,
//         ];
//         const maxTextWidth = Math.max(...texts.map(text => helveticaBold.widthOfTextAtSize(text, textSize)));
//         const dynamicWidth = Math.ceil(maxTextWidth + padding + 30);
//         const dynamicHeight = 4 * lineHeight + 30;

//         ByteRange.push(PDFNumber.of(0));
//         ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
//         ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
//         ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));

//         let validFrom = this.certInfo.validFrom;
//         let validTo = this.certInfo.validTo;
//         let cnName = this.certInfo.cnName || 'Unknown';
//         try {
//           const p12Asn1 = forge.asn1.fromDer(this.certificate.toString('binary'));
//           const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, '');
//           const certBags = p12.getBags({ bagType: forge.pki.oids.certBag });
//           const cert = certBags[forge.pki.oids.certBag][0].cert;
//           validFrom = cert.validity.notBefore.toISOString();
//           validTo = cert.validity.notAfter.toISOString();
//           cnName = cert.subject.getField('CN')?.value || 'Unknown';
//           const now = new Date();
//           if (new Date(validFrom) > now || new Date(validTo) < now) {
//             throw new Error('Certificate is not currently valid');
//           }
//         } catch (err) {
//           console.error('❌ Certificate validation error:', err.message);
//           validFrom = validFrom || new Date().toISOString();
//           validTo = validTo || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
//         }

//         const signatureDict = loadedPdf.context.obj({
//           Type: 'Sig',
//           Filter: 'Adobe.PPKLite',
//           SubFilter: 'adbe.pkcs7.detached',
//           ByteRange,
//           Contents: PDFHexString.of('A'.repeat(8000)),
//           Reason: PDFString.of('Digitally Signed'),
//           Name: PDFString.of(cnName),
//           M: PDFString.of(formatDate(now)),
//           ValidFrom: PDFString.of(formatDate(validFrom)),
//           ValidTo: PDFString.of(formatDate(validTo)),
//         });
//         const signatureDictRef = loadedPdf.context.register(signatureDict);
//         const widgetDict = loadedPdf.context.obj({
//           Type: 'Annot',
//           Subtype: 'Widget',
//           FT: 'Sig',
//           Rect: [boxX, boxY, boxX + dynamicWidth, boxY + dynamicHeight],
//           V: signatureDictRef,
//           T: PDFString.of('Digital Signature'),
//           F: PDFNumber.of(132),
//           P: signaturePage.ref,
//           AP: loadedPdf.context.obj({ N: signatureDictRef }),
//         });
//         const widgetDictRef = loadedPdf.context.register(widgetDict);
//         const pageAnnots = signaturePage.node.lookup(PDFName.of('Annots')) || loadedPdf.context.obj([]);
//         pageAnnots.push(widgetDictRef);
//         signaturePage.node.set(PDFName.of('Annots'), pageAnnots);

//         let acroForm = loadedPdf.catalog.lookup(PDFName.of('AcroForm'));
//         if (!acroForm) {
//           acroForm = loadedPdf.context.obj({
//             SigFlags: PDFNumber.of(3),
//             Fields: loadedPdf.context.obj([widgetDictRef]),
//           });
//           loadedPdf.catalog.set(PDFName.of('AcroForm'), loadedPdf.context.register(acroForm));
//         } else {
//           let fields = acroForm.lookup(PDFName.of('Fields')) || loadedPdf.context.obj([]);
//           if (fields instanceof PDFArray && !fields.includes(widgetDictRef)) {
//             fields.push(widgetDictRef);
//           }
//           acroForm.set(PDFName.of('Fields'), fields);
//           acroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
//         }

//         const pdfBytes = await loadedPdf.save({ useObjectStreams: false });
//         return SignPDF.unit8ToBuffer(pdfBytes);
//       }

//       static unit8ToBuffer(unit8) {
//         return Buffer.from(unit8);
//       }
//     }

//     try {
//       await fs.access(certPath, fs.constants.R_OK);
//       const pdfBuffer = await fs.readFile(inputPdfPath);
//       const certBuffer = await fs.readFile(certPath);
//       const pdfSigner = new SignPDF(pdfBuffer, certBuffer, {
//         validFrom: new Date().toISOString(),
//         validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
//         cnName: 'Digital Signer',
//       });
//       const signedDocs = await pdfSigner.signPDF();
//       await fs.writeFile(outputPdfPath, signedDocs);
//     } catch (err) {
//       throw new Error(\`Certificate signing failed: \${err.message}\`);
//     }
//   }

//   if (workerData.task === 'signPdfWithUsbToken') {
//     signPdfWithUsbToken(workerData)
//       .then(() => parentPort.postMessage({ status: 'success' }))
//       .catch(err => parentPort.postMessage({ status: 'error', message: err.message }));
//   } else if (workerData.task === 'signPdfWithCert') {
//     signPdfWithCert(workerData)
//       .then(() => parentPort.postMessage({ status: 'success' }))
//       .catch(err => parentPort.postMessage({ status: 'error', message: err.message }));
//   }
// `;

// const WORKER_SCRIPT_PATH = path.resolve(__dirname, 'signingWorker.js');

// const isPkg = typeof process.pkg !== 'undefined';

// function getWorkerScriptPath() {
//   if (!isPkg) {
//     return path.resolve(__dirname, 'signingWorker.js');
//   }

//   // If running in pkg, extract signingWorker.js to temp file
//   const tempPath = path.join(os.tmpdir(), 'signingWorker.js');

//   if (!fsp.existsSync(tempPath)) {
//     const scriptContent = fsp.readFileSync(path.join(__dirname, 'signingWorker.js'), 'utf8');
//     fsp.writeFileSync(tempPath, scriptContent, 'utf8');
//   }


//   return tempPath;
// }

// function runWorker(task, data) {
//   return new Promise((resolve, reject) => {
//     let workerScriptPath;

//     try {
//       workerScriptPath = getWorkerScriptPath();

//       const worker = new Worker(workerScriptPath, {
//         workerData: {
//           task,
//           ...data,
//           TEMP_DSC_PATH,
//           CHECKMARK_PATH,
//           POWERSHELL_SCRIPT,
//         },
//       });

//       worker.on('message', (message) => {
//         if (message.status === 'success') {
//           resolve();
//         } else {
//           reject(new Error(message.message));
//         }
//       });

//       worker.on('error', reject);
//       worker.on('exit', (code) => {
//         if (code !== 0) {
//           reject(new Error(`Worker stopped with exit code ${code}`));
//         }
//       });

//     } catch (err) {
//       reject(new Error(`Failed to create worker: ${err.message}`));
//     }
//   });
// }

// async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = 'USB_DSC' }) {
//   try {
//     await runWorker('signPdfWithUsbToken', { inputPdfPath, outputPdfPath, dataToSign });
//   } catch (err) {
//     console.error('❌ Signing process failed:', err);
//     throw err;
//   }
// }

// async function signPdfWithCert() {
//   try {
//     await runWorker('signPdfWithCert', { inputPdfPath: SIGNED_PDF_PATH, outputPdfPath: SIGNED_PDF_PATH, certPath: CERT_PATH });
//   } catch (err) {
//     console.error('Failed to sign PDF:', err.message);
//     throw err;
//   }
// }

// app.post('/middleware/usbDscGenerateDocument', async (req, res) => {
//   const { titleList, moduleName, requestDate, stateId } = req.body;
//   const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;

//   if (!token) {
//     return res.status(400).json({
//       status: false,
//       message: 'Session expired!',
//       error: 'tokenId is required',
//     });
//   }

//   if (!titleList || !Array.isArray(titleList) || titleList.length === 0) {
//     return res.status(400).json({
//       status: false,
//       message: 'Invalid or missing titleList in request body',
//       error: 'titleList must be a non-empty array',
//     });
//   }

//   try {
//     const api1Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/generatePdf', {
//       method: 'POST',
//       headers: {
//         Authorization: `Bearer ${token}`,
//         'Content-Type': 'application/json',
//         'Accept': 'application/json',
//       },
//       body: JSON.stringify({ titleList, moduleName, requestDate, stateId }),
//       agent: httpsAgent,
//     }).then(res => res.json());

//     const pdfId = api1Response.documentId;
//     console.log('📄 Generated PDF ID:', pdfId);
//     payloadResult = api1Response;

//     if (api1Response.status === 1001 || !pdfId) {
//       return res.status(500).json({
//         status: false,
//         message: api1Response.message || 'PDF generation failed',
//         data: api1Response,
//       });
//     }

//     const api2Response = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/getPdfFile', {
//       method: 'POST',
//       headers: {
//         Authorization: `Bearer ${token}`,
//         'Content-Type': 'application/json',
//         'Accept': 'application/json',
//       },
//       body: JSON.stringify({ pdfId }),
//       agent: httpsAgent,
//     }).then(res => res.json());

//     const inputBase64 = api2Response.base64;
//     if (!inputBase64) {
//       return res.status(500).json({
//         status: false,
//         message: 'Data not received from server, please click on Approve with DSC button.',
//         data: api2Response,
//       });
//     }

//     await fs.mkdir(TEMP_DSC_PATH, { recursive: true });
//     const base64Data = inputBase64.replace(/^data:application\/pdf;base64,/, '');
//     await fs.writeFile(UNSIGNED_PDF_PATH, Buffer.from(base64Data, 'base64'));

//     console.log(`✅ PDF saved as unsignedDoc.pdf at: ${UNSIGNED_PDF_PATH}`);
//     res.status(200).json({
//       status: true,
//       message: 'Document generated successfully.',
//       path: UNSIGNED_PDF_PATH,
//       data: { generateResponse: api1Response, pdfFileResponse: api2Response },
//     });
//   } catch (error) {
//     console.error('❌ Error during API calls or file save:', error.message);
//     res.status(error.response?.status || 500).json({
//       status: false,
//       message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
//       error: error.message,
//       responseData: error.response?.data || null,
//     });
//   }
// });

// const formatTime = (d) =>
//   `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;

// app.post('/middleware/SignUsbDSC', async (req, res) => {
//   try {
//     const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;
//     if (!token) {
//       return res.status(401).json({
//         status: false,
//         code: 401,
//         data: null,
//         message: 'Session expired!',
//       });
//     }

//     const tokenValidatedAt = new Date();
//     console.log('Token validated at:', formatTime(tokenValidatedAt));

//     if (!payloadResult?.esignId) {
//       return res.status(400).json({
//         status: false,
//         code: 400,
//         data: null,
//         message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
//       });
//     }

//     const processStart = Date.now();
//     const processStartTime = new Date();
//     console.log('🚀 Process started at:', formatTime(processStartTime));

//     try {
//       const accessCheckStart = new Date();
//       console.log('Checking file access at:', formatTime(accessCheckStart));

//       await fs.access(UNSIGNED_PDF_PATH);

//       const accessCheckEnd = new Date();
//       console.log('File access confirmed at:', formatTime(accessCheckEnd));
//     } catch {
//       return res.status(500).json({
//         status: false,
//         code: 500,
//         data: null,
//         message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
//       });
//     }

//     const signingStart = new Date();
//     console.log(' USB DSC Signing started at:', formatTime(signingStart));
//     await signPdfWithUsbToken({ inputPdfPath: UNSIGNED_PDF_PATH, outputPdfPath: SIGNED_PDF_PATH, dataToSign: 'USB_DSC' });
//     const signingEnd = new Date();
//     console.log('USB DSC Signing completed at:', formatTime(signingEnd));

//     const certSignStart = new Date();
//     console.log('Certificate Signing started at:', formatTime(certSignStart));
//     await signPdfWithCert();
//     const certSignEnd = new Date();
//     console.log('Certificate Signing completed at:', formatTime(certSignEnd));

//     const fileReadStart = new Date();
//     console.log('Reading signed PDF at:', formatTime(fileReadStart));
//     const pdfBuffer = await fs.readFile(SIGNED_PDF_PATH);
//     const base64Pdf = pdfBuffer.toString('base64');
//     const fileReadEnd = new Date();
//     console.log('hashedsigned generated at :', formatTime(fileReadEnd));

//     const payload = {
//       base64Pdf,
//       signerName: req.body.signerName || '',
//       espTxnID: payloadResult.esignId,
//     };

//     const uploadStart = new Date();
//     console.log(' Uploading PDF at:', formatTime(uploadStart));
//     const uploadResponse = await fetch('https://apmis.uneecopscloud.com/rnidsc/dsc/uploadPdf', {
//       method: 'POST',
//       headers: {
//         'Content-Type': 'application/json',
//         'Accept': 'application/json',
//         'Authorization': `Bearer ${token}`,
//       },
//       body: JSON.stringify(payload),
//       agent: httpsAgent,
//     });

//     const uploadEnd = new Date();
//     console.log('Upload completed at:', formatTime(uploadEnd));

//     if (uploadResponse.status !== 200) {
//       return res.status(500).json({
//         status: false,
//         code: 500,
//         data: null,
//         message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
//         error: `Upload API failed with status ${uploadResponse.status}`,
//       });
//     }

//     const processEnd = Date.now();
//     const processEndTime = new Date();
//     const durationMs = processEnd - processStart;

//     console.log('Process ended at:', formatTime(processEndTime));
//     console.log(`Total Time Taken: ${durationMs} ms`);

//     res.status(200).json({
//       status: true,
//       code: 200,
//       data: SIGNED_PDF_PATH,
//       message: 'Document is signed with DSC.',
//     });
//   } catch (err) {
//     console.error('❌ Route error at:', formatTime(new Date()));
//     console.error('❌ Error message:', err.message);
//     res.status(500).json({
//       status: false,
//       code: 500,
//       data: null,
//       message: 'Document could not be generated due to technical error, please reinsert USB DSC and click on Approve with DSC button.',
//       error: err.message,
//     });
//   }
// });

// const PORT = process.env.PORT || 8080;
// app.listen(PORT, () => {
//   console.log(`UNEECOPS TECHNOLOGIES LTD : Digital Signature : PORT : ${PORT}`);
// });



/**
 * RAJENDRA VERMA : UTL 1927 : 6-6-2025
 */


// ###################starteds 

/**
 * RAJENDRA VERMA : UTL 1927 : 6-6-2025
 */


/**
 * RAJENDRA VERMA : UTL 1927 : 6-6-2025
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
  const { titleList, moduleName, requestDate, stateId } = req.body;
  const token = req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].split(' ')[1] : null;

  if (!token) {
    logger.error('[usbDscGenerateDocument] Session expired: tokenId is required');
    return res.status(400).json({
      status: false,
      message: 'Session expired! Please provide a valid token.',
      error: 'tokenId is required',
    });
  }

  if (!titleList || !Array.isArray(titleList) || titleList.length === 0) {
    logger.error('[usbDscGenerateDocument] Invalid or missing titleList in request body');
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
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ titleList, moduleName, requestDate, stateId }),
      agent: httpsAgent,
    }).then(res => res.json());

    const pdfId = api1Response.documentId;
    const esignId = api1Response.esignId;
    console.log('📄 Generated PDF ID:', pdfId, 'esignId:', esignId);
    payloadResult = api1Response;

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

    console.log(`✅ PDF saved as unsignedDoc.pdf at: ${UNSIGNED_PDF_PATH}`);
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

const formatTime = (d) =>
  `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;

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
    // const cnName = JSON.parse(fsp.readFileSync(path.resolve('C:/TempDsc/certs/data.json'), 'utf8'))?.cnName || null;
    const data = JSON.parse(fsp.readFileSync(path.resolve('C:/TempDsc/certs/data.json'), 'utf8'));
    const cnName = data?.cnName || null;
    const dateStr = data?.SigningDateStr || null;
    const timeStr = data?.SigningTimeStr || null;
    console.log('wantedTimes',dateStr,timeStr)
    const payload = {
      base64Pdf,
      signerName: cnName,
      espTxnID: payloadResult.esignId,
      date:dateStr,
      time:timeStr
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

    res.status(200).json({
      status: true,
      code: 200,
      data: SIGNED_PDF_PATH,
      cnName: cnName,
      message: 'Document is signed with DSC.',
    });
  } catch (err) {
    logger.error(`[SignUsbDSC] Failed at ${formatTime(new Date())}: ${err.message} for script path ${POWERSHELL_SCRIPT}`, err.stack);
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'DSC not available.',
      error: err.message,
    });
  }
});

const PORT = process.env.PORT || 60001;
app.listen(PORT, () => {
  console.log(`UNEECOPS TECHNOLOGIES LTD : Digital Signature : PORT ${PORT}`);
});
