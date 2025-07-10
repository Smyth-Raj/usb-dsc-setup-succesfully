/**
 * Rajendra Verma : started server : 
 * port : process.env 
 * 
 */
const PORT = 3000;
console.log('Middleware Connected ! ')
console.log("------------------------------------------------------------------------------------------------------")
console.log('EXE Started at:', new Date().toISOString());
console.log('Node.js Version:', process.version);
console.log('Current Directory:', __dirname);

try {
  const express = require('express');
  console.log('Express Loaded Successfully');
  const { execFile, exec } = require('child_process');
  const path = require('path');
  const fs = require('fs');
  const os = require('os');
  const app = express();

  const {
    PDFDocument,
    rgb,
    StandardFonts,
    PDFName,
    PDFString,
  } = require('pdf-lib');

  async function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
      // const scriptPath = path.join(__dirname, 'signhash.ps1');
      const scriptPath = path.join(os.tmpdir(), 'signhash-temp.ps1');
      const command = `powershell -ExecutionPolicy Bypass -File "${scriptPath}" -DataToSign "${dataToSign}"`;

      exec(command, (error, stdout, stderr) => {
        if (error) return reject(`exec error: ${error}`);
        if (stderr) return reject(`stderr: ${stderr}`);
        try {
          const signatureInfo = JSON.parse(stdout);
          if (signatureInfo && signatureInfo.signedData) {
            resolve(signatureInfo);
          } else {
            reject("Missing or malformed signature data in PowerShell output.");
          }
        } catch (parseError) {
          reject(`Error parsing PowerShell output: ${parseError}`);
        }
      });
    });
  }

  async function embedSignature(inputPdfPath, signatureData, certificateInfo, outputPdfPath) {
    const existingPdfBytes = fs.readFileSync(inputPdfPath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const pages = pdfDoc.getPages();
    const signaturePage = pages[pages.length - 1];

    const tickImageBytes = fs.readFileSync(path.join(__dirname, 'checkmark.png'));
    const tickImage = await pdfDoc.embedPng(tickImageBytes);

    const { width, height } = signaturePage.getSize();

    // Box dimensions
    const boxWidth = 169; // 350 - 7
    const boxHeight = 89; // 120 - 7
    const boxX = width - boxWidth - 57; // Align to right side
    const estimatedTextBottomY = 300; // Estimated bottom of last text block
    const boxY = estimatedTextBottomY;
    const now = new Date();
    const dateStr = now.toLocaleDateString();
    const timeStr = now.toLocaleTimeString();

    // Draw signature visual box
    signaturePage.drawRectangle({
      x: boxX,
      y: boxY,
      width: boxWidth,
      height: boxHeight,
      borderColor: rgb(0, 0.5, 0),
      borderWidth: 2,
      color: rgb(0.95, 1, 0.95),
    });

    // Green tick icon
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

    // Save final PDF
    const pdfBytes = await pdfDoc.save();
    fs.writeFileSync(outputPdfPath, pdfBytes);
    console.log(`✅ PDF signed and saved as ${outputPdfPath}`);
  }

  async function processDocument() {
    const dataToSign = "USB_DSC";
    try {
      const signatureInfo = await getSignatureInfo(dataToSign);
      const signedData = signatureInfo.signedData;
      await embedSignature(
        'C:/tempDsc/performDigitalSignature.pdf',
        signedData,
        signatureInfo,
        'C:/tempDsc/DigitallySignedDocuments.pdf'
      );
    } catch (error) {
      console.error('❌ Error processing document:', error);
    }
  }

  processDocument();

  console.log('Preparing signhash.ps1...');
  const virtualPsScript = path.join(__dirname, 'signhash.ps1');
  const tempDir = os.tmpdir();
  const psScript = path.join(tempDir, 'signhash-temp.ps1');
  console.log('Virtual Script Path:', virtualPsScript);
  console.log('Temporary Script Path:', psScript);

  if (fs.existsSync(virtualPsScript)) {
    fs.copyFileSync(virtualPsScript, psScript);
    console.log('Copied signhash.ps1 to temp directory');
  } else {
    console.error('Fatal Error: signhash.ps1 not found in virtual filesystem');
    process.exit(1);
  }

  app.use(express.json());
  console.log('Express Middleware Configured');

  /**
   * @ Rajendra Verma : 
   * started " zz integration hashed codes " 
   */
  const multer = require('multer');
  const upload = multer({ storage: multer.memoryStorage() });
  let requestedPdf = null;

  app.get('/', (req, res) => {
    try {
      res.send(" Middleware connected ! ")
    } catch (error) {
      res.send({ message: error });
    }
  })
  app.get('/read-usb', (req, res) => {
    console.log("reading usb data in progess .....")
    try {
      
    } catch (errror) {

    }
  })
  app.post('/get-pdf', upload.single('pdf'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ status: 400, message: 'No PDF file uploaded' });
      }

      requestedPdf = req.file.buffer;
      const tempDir = 'C:/tempDsc';
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const inputPath = path.join(tempDir, 'performDigitalSignature.pdf');
      const outputPath = path.join(tempDir, 'DigitallySignedDocuments.pdf');
      fs.writeFileSync(inputPath, requestedPdf);
      console.log(`✅ PDF saved to: ${inputPath}`);

      const signatureInfo = await getSignatureInfo('USB_DSC');
      await embedSignature(inputPath, signatureInfo.signedData, signatureInfo, outputPath);
      const signedPdfBuffer = fs.readFileSync(outputPath);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename=DigitallySignedDocuments.pdf');
      res.send(signedPdfBuffer);
    } catch (err) {
      console.error('❌ Error in /get-pdf:', err);
      res.status(500).json({ status: 500, message: 'Internal server error', error: err.toString() });
    }
  });

  console.log('Starting server on port', PORT);
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('---------------------------------------------');
    console.log('To sign data, run this command in another Command Prompt:');
    console.log('curl -X POST http://localhost:3000/sign -H "Content-Type: application/json" -d "{\\"dataToSign\\":\\"your data\\"}"');
    console.log('---------------------------------------------');
    console.log('Sending test request...');
  }).on('error', (err) => {
    console.error('Server Error:', err.message);
    process.exit(1);
  });

  process.on('exit', () => {
    if (fs.existsSync(psScript)) {
      fs.unlinkSync(psScript);
      console.log('Cleaned up temporary signhash.ps1');
    }
  });
} catch (err) {
  console.error('Fatal Error:', err.message);
  process.exit(1);
}
