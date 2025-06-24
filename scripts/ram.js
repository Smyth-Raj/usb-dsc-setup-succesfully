const PORT = 3000;
const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const app = express();
const { PDFDocument, rgb, StandardFonts, PDFName, PDFString, PDFHexString } = require('pdf-lib');

console.log('EXE Started at:', new Date().toISOString());
console.log('Node.js Version:', process.version);
console.log('Current Directory:', __dirname);

try {
  console.log('Express Loaded Successfully');

  // Copy signhash.ps1 to temp directory
  const virtualPsScript = path.join(__dirname, 'signhash.ps1');
  const tempDir = os.tmpdir();
  const psScript = path.join(tempDir, 'signhash-temp.ps1');

  console.log('Virtual Script Path:', virtualPsScript);
  console.log('Temporary Script Path:', psScript);

  if (fs.existsSync(virtualPsScript)) {
    fs.copyFileSync(virtualPsScript, psScript);
    console.log('Copied signhash.ps1 to temp directory');
    if (fs.existsSync(psScript)) {
      console.log('Temporary script verified at:', psScript);
    } else {
      console.error('Failed to copy signhash.ps1 to:', psScript);
      process.exit(1);
    }
  } else {
    console.error('Fatal Error: signhash.ps1 not found in virtual filesystem');
    process.exit(1);
  }

  async function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
      const scriptPath = path.join(os.tmpdir(), 'signhash-temp.ps1');
      // Spawn PowerShell with elevation
      const args = [
        '-Command',
        `Start-Process powershell.exe -Verb RunAs -ArgumentList "-ExecutionPolicy Bypass -File \\"${scriptPath}\\" -DataToSign \\"${dataToSign}\\"" -Wait -PassThru`
      ];

      console.log('Spawning PowerShell with args:', args);

      const ps = spawn('powershell.exe', args);

      let stdout = '';
      let stderr = '';

      ps.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      ps.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      ps.on('close', (code) => {
        console.log('PowerShell stdout:', stdout);
        console.log('PowerShell stderr:', stderr);
        if (code !== 0) {
          return reject(`PowerShell exited with code ${code}\nstdout: ${stdout}\nstderr: ${stderr}`);
        }
        try {
          // Extract JSON from the output (may be mixed with other text)
          const jsonMatch = stdout.match(/\{[\s\S]*\}/);
          if (!jsonMatch) {
            return reject('No JSON output found in PowerShell stdout.');
          }
          const signatureInfo = JSON.parse(jsonMatch[0]);
          if (signatureInfo && signatureInfo.status === 200 && signatureInfo.signedData) {
            resolve(signatureInfo.signedData);
          } else {
            reject('Missing or malformed signature data in PowerShell output.');
          }
        } catch (parseError) {
          reject(`Error parsing PowerShell output: ${parseError.message}\nstdout: ${stdout}`);
        }
      });

      ps.on('error', (error) => {
        reject(`Spawn error: ${error.message}`);
      });
    });
  }

  async function embedSignature(inputPdfPath, signatureData, certificateInfo, outputPdfPath) {
    try {
      const existingPdfBytes = fs.readFileSync(inputPdfPath);
      if (!existingPdfBytes || existingPdfBytes.length === 0) {
        throw new Error('Failed to read the PDF file.');
      }

      const pdfDoc = await PDFDocument.load(existingPdfBytes);
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const form = pdfDoc.getForm() || pdfDoc.createForm();
      const pages = pdfDoc.getPages();
      const signaturePage = pages[pages.length - 1];
      const { width, height } = signaturePage.getSize();

      const boxWidth = 169;
      const boxHeight = 89;
      const boxX = width - boxWidth - 57;
      const boxY = 300;

      // Draw visual signature box
      signaturePage.drawRectangle({
        x: boxX,
        y: boxY,
        width: boxWidth,
        height: boxHeight,
        borderColor: rgb(0, 0.5, 0),
        borderWidth: 2,
        color: rgb(0.95, 1, 0.95),
      });

      // Embed checkmark image
      const tickImageBytes = fs.readFileSync(path.join(__dirname, 'checkmark.png'));
      const tickImage = await pdfDoc.embedPng(tickImageBytes);
      signaturePage.drawImage(tickImage, {
        x: boxX + 8,
        y: boxY + boxHeight - 28,
        width: 16,
        height: 16,
      });

      // Draw signature text
      const now = new Date();
      const dateStr = now.toLocaleDateString();
      const timeStr = now.toLocaleTimeString();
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

      // Create signature field
      const signatureField = form.createSignature('Signature1');
      const widget = signatureField.createWidget({
        x: boxX,
        y: boxY,
        width: boxWidth,
        height: boxHeight,
        page: signaturePage,
      });

      // Set signature field properties
      signatureField.setSignature(PDFHexString.fromText(signatureData));
      signatureField.setText(`Signed by ${certificateInfo.cnName} on ${dateStr} ${timeStr}`);

      const certDict = pdfDoc.context.obj({
        Type: PDFName.of('Sig'),
        Filter: PDFName.of('Adobe.PPKLite'),
        SubFilter: PDFName.of('adbe.pkcs7.detached'),
        Name: PDFString.of(certificateInfo.cnName),
        M: PDFString.of(now.toISOString()),
        Reason: PDFString.of('Document Approval'),
        ContactInfo: PDFString.of(certificateInfo.issuer),
      });
      signatureField.acroField.set(PDFName.of('V'), certDict);

      // Embed certificate chain
      if (certificateInfo.certificateChain) {
        const certBytes = Buffer.from(certificateInfo.certificateChain, 'base64');
        const certStream = pdfDoc.context.flateStream(certBytes);
        certDict.set(PDFName.of('Cert'), certStream);
      }

      // Add widget to page annotations
      const annots = signaturePage.node.get(PDFName.of('Annots')) || pdfDoc.context.obj([]);
      annots.push(widget.reference);
      signaturePage.node.set(PDFName.of('Annots'), annots);

      // Save PDF with incremental updates
      const pdfBytes = await pdfDoc.save({ useIncrementalUpdates: true });
      if (!pdfBytes || pdfBytes.length === 0) {
        throw new Error('Failed to save the modified PDF.');
      }

      const outputDir = path.dirname(outputPdfPath);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      fs.writeFileSync(outputPdfPath, pdfBytes);
      console.log(`✅ PDF signed and saved as ${outputPdfPath}`);
    } catch (error) {
      console.error('❌ Error during signature embedding:', error);
      throw error;
    }
  }

  async function processDocument() {
    const dataToSign = "USB_DSC";
    try {
      const signatureInfo = await getSignatureInfo(dataToSign);
      await embedSignature(
        'C:/tempDsc/performDigitalSignature.pdf',
        signatureInfo.signedData,
        signatureInfo,
        'C:/tempDsc/DigitallySignedDocuments.pdf'
      );
    } catch (error) {
      console.error('❌ Error processing document:', error);
    }
  }

  // Run initial document processing
  processDocument();

  // Set up Express middleware
  app.use(express.json());
  console.log('Express Middleware Configured');

  const multer = require('multer');
  const upload = multer({ storage: multer.memoryStorage() });

  app.post('/get-pdf', upload.single('pdf'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ status: 400, message: 'No PDF file uploaded' });
      }

      const tempDir = 'C:/tempDsc';
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const inputPath = path.join(tempDir, 'performDigitalSignature.pdf');
      const outputPath = path.join(tempDir, 'DigitallySignedDocuments.pdf');
      fs.writeFileSync(inputPath, req.file.buffer);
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

  // Start server
  console.log('Starting server on port', PORT);
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('---------------------------------------------');
    console.log('To sign a PDF, upload a file to http://localhost:3000/get-pdf using a tool like Postman.');
    console.log('---------------------------------------------');
  }).on('error', (err) => {
    console.error('Server Error:', err.message);
    process.exit(1);
  });

  // Clean up temporary script on exit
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