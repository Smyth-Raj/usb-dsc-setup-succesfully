/**
 * Rajendra Verma : Middleware and USB DSC Signing Server
 */

const PORT = process.env.PORT || 3000;
console.log('Middleware Connected!');
console.log("------------------------------------------------------------------------------------------------------");
console.log('EXE Started at:', new Date().toISOString());
console.log('Node.js Version:', process.version);
console.log('Current Directory:', __dirname);

try {
  const express = require('express');
  const { exec, execFile } = require('child_process');
  const path = require('path');
  const fs = require('fs');
  const os = require('os');
  const multer = require('multer');
  const app = express();

  const {
    PDFDocument,
    rgb,
    StandardFonts,
    PDFName,
  } = require('pdf-lib');

  const tempDir = os.tmpdir();
  const virtualPsScript = path.join(__dirname, 'signhash.ps1');
  const psScript = path.join(tempDir, 'signhash-temp.ps1');

  console.log('Preparing signhash.ps1...');
  if (fs.existsSync(virtualPsScript)) {
    fs.copyFileSync(virtualPsScript, psScript);
    console.log('✅ signhash.ps1 copied to temp directory');
  } else {
    console.error('❌ Fatal Error: signhash.ps1 not found in project directory');
    process.exit(1);
  }

  async function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
      const command = `powershell -ExecutionPolicy Bypass -File "${psScript}" -DataToSign "${dataToSign}"`;
      exec(command, (error, stdout, stderr) => {
        if (error) return reject(`exec error: ${error}`);
        if (stderr) return reject(`stderr: ${stderr}`);
        try {
          const signatureInfo = JSON.parse(stdout);
          if (signatureInfo?.signedData) {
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
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pages = pdfDoc.getPages();
    const page = pages[pages.length - 1];

    const tickImageBytes = fs.readFileSync(path.join(__dirname, 'checkmark.png'));
    const tickImage = await pdfDoc.embedPng(tickImageBytes);

    const { width } = page.getSize();
    const box = {
      width: 169,
      height: 89,
      x: width - 169 - 57,
      y: 300,
    };

    const now = new Date();
    const dateStr = now.toLocaleDateString();
    const timeStr = now.toLocaleTimeString();

    const cnName = certificateInfo.cnName && certificateInfo.cnName !== "unknown"
      ? certificateInfo.cnName
      : "Unknown Signer";

    page.drawRectangle({
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      borderColor: rgb(0, 0.5, 0),
      borderWidth: 2,
      color: rgb(0.95, 1, 0.95),
    });

    page.drawImage(tickImage, {
      x: box.x + 8,
      y: box.y + box.height - 28,
      width: 16,
      height: 16,
    });

    const lines = [
      `Digitally Signed by`,
      `${cnName}`,
      `Date: ${dateStr}`,
      `${timeStr}`,
    ];

    lines.forEach((text, i) => {
      page.drawText(text, {
        x: box.x + 30,
        y: box.y + box.height - 20 - (i * 15),
        size: 13,
        font: helveticaBold,
        color: rgb(0, 0.3, 0),
      });
    });

    const linkAnnotation = pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [box.x, box.y, box.x + box.width, box.y + box.height],
      Border: [0, 0, 0],
    });

    const linkRef = pdfDoc.context.register(linkAnnotation);
    const annots = page.node.get(PDFName.of('Annots'));

    if (annots) {
      annots.push(linkRef);
    } else {
      page.node.set(PDFName.of('Annots'), pdfDoc.context.obj([linkRef]));
    }

    fs.writeFileSync(outputPdfPath, await pdfDoc.save());
    console.log(`✅ PDF signed and saved as ${outputPdfPath}`);
  }

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  const upload = multer({ storage: multer.memoryStorage() });

  app.get('/', (req, res) => {
    res.send('✅ Middleware is active!');
  });

  app.get('/read-usb', (req, res) => {
    const psScriptPath = path.join(__dirname, 'signhash.ps1');
    const dataToSign = "This is test data from /read-usb route";

    const args = [
      '-ExecutionPolicy', 'Bypass',
      '-File', psScriptPath,
      '-DataToSign', `"${dataToSign}"`
    ];

    execFile('powershell.exe', args, { shell: true }, (error, stdout, stderr) => {
      if (error) {
        console.error("PowerShell error:", error.message);
        return res.status(500).json({ status: 500, message: "PowerShell execution failed", error: error.message });
      }

      try {
        const result = JSON.parse(stdout);
        res.status(result.status || 200).json(result);
      } catch (parseError) {
        console.error("JSON parse error:", parseError.message);
        console.error("Raw Output:", stdout);
        res.status(500).json({ status: 500, message: "Failed to parse PowerShell output", error: parseError.message });
      }
    });
  });

  app.post('/share-pdf', upload.single('pdf'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ status: 400, message: 'No PDF file uploaded' });
      }

      const buffer = req.file.buffer;
      const inputPath = 'C:/tempDsc/performDigitalSignature.pdf';

      if (!fs.existsSync('C:/tempDsc')) {
        fs.mkdirSync('C:/tempDsc', { recursive: true });
      }

      fs.writeFileSync(inputPath, buffer);
      console.log(`✅ Uploaded PDF saved to: ${inputPath}`);
      res.status(200).json({ status: 200, message: `✅ Uploaded PDF saved to: ${inputPath}` });
    } catch (err) {
      console.error('❌ Error in /share-pdf:', err);
      res.status(500).json({ status: 500, message: 'Internal Server Error', error: err.toString() });
    }
  });

  app.post('/sign-pdf', async (req, res) => {
    try {
      const inputPath = 'C:/tempDsc/performDigitalSignature.pdf';
      const outputPath = 'C:/tempDsc/DigitallySignedDocuments.pdf';

      if (!fs.existsSync('C:/tempDsc')) {
        fs.mkdirSync('C:/tempDsc', { recursive: true });
      }

      const signatureInfo = await getSignatureInfo('USB_DSC');
      await embedSignature(inputPath, signatureInfo.signedData, signatureInfo, outputPath);
      const signedBuffer = fs.readFileSync(outputPath);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename=DigitallySignedDocuments.pdf');
      res.send(signedBuffer);
    } catch (err) {
      console.error('❌ Error in /sign-pdf:', err);
      res.status(500).json({ status: 500, message: 'Internal Server Error', error: err.toString() });
    }
  });

  app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
    console.log("To test: curl -X POST http://localhost:PORT/share-pdf -F 'pdf=@file.pdf'");
  }).on('error', (err) => {
    console.error('❌ Server failed to start:', err.message);
    process.exit(1);
  });

  process.on('exit', () => {
    if (fs.existsSync(psScript)) {
      fs.unlinkSync(psScript);
      console.log('🧹 Cleaned up temporary signhash.ps1');
    }
  });

} catch (err) {
  console.error('❌ Fatal Startup Error:', err.message);
  process.exit(1);
}
