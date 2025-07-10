const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { PDFDocument, PDFNumber, PDFName, PDFString, PDFHexString, StandardFonts, rgb } = require('pdf-lib');
const SignPdf = require('node-signpdf').default;
// const { StandardFonts, rgb } = require('pdf-lib');
// Custom PDFArray class for node-signpdf compatibility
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

// SignPDF class to handle PDF signing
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

        const signatureLength = 8192; // Exactly 8192 bytes = 0x2000 = 16384 hex chars
        const signaturePlaceholder = PDFHexString.of('A'.repeat(signatureLength * 2)); // Hex string must be twice the byte length

        // Set ByteRange with placeholders for node-signpdf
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

        const signatureDict = loadedPdf.context.obj({
            Type: PDFName.of('Sig'),
            Filter: PDFName.of('Adobe.PPKLite'),
            SubFilter: PDFName.of('adbe.pkcs7.detached'),
            ByteRange,
            Contents: signaturePlaceholder,
            Reason: PDFString.of('Digitally Signed'),
            M: PDFString.fromDate(new Date(formattedValidTo)),
            ValidFrom: PDFString.of(formattedValidFrom),
            ValidTo: PDFString.of(formattedValidTo),
        });

        const signatureDictRef = loadedPdf.context.register(signatureDict);

        const widgetDict = loadedPdf.context.obj({
            Type: PDFName.of('Annot'),
            Subtype: PDFName.of('Widget'),
            FT: PDFName.of('Sig'),
            Rect: PDFArrayCustom.withContext(loadedPdf.context).push(
                PDFNumber.of(0), PDFNumber.of(0), PDFNumber.of(0), PDFNumber.of(0)
            ),
            V: signatureDictRef,
            T: PDFString.of('digital signature'),
            F: PDFNumber.of(4),
            P: pages[0].ref,
        });

        const widgetDictRef = loadedPdf.context.register(widgetDict);
        pages[0].node.set(
            PDFName.of('Annots'),
            loadedPdf.context.obj([widgetDictRef])
        );

        loadedPdf.catalog.set(
            PDFName.of('AcroForm'),
            loadedPdf.context.obj({
                SigFlags: PDFNumber.of(3),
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

// Function to execute PowerShell and return JSON
async function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
        const scriptPath = path.join(__dirname, 'signer.ps1');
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

// Embed certificate into PDF with visual box + green tick + clickable link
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

    // Box dimensions (Reduced by 7 points)
    const boxWidth = 169; // 350 - 7
    const boxHeight = 89; // 120 - 7
    const boxX = width - boxWidth - 57; // Align to right side
    const estimatedTextBottomY = 300; // Estimated bottom of last text block
    const boxY = estimatedTextBottomY; // Position box just below last text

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

    // Signature text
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

    // Add clickable link (using low-level annotation)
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

// Example usage
async function processDocument() {
    const dataToSign = "USB_DSC";
    try {
        const tempDscDir = 'C:\\tempDsc';
        if (!fs.existsSync(tempDscDir)) {
            fs.mkdirSync(tempDscDir, { recursive: true });
            console.log('Created directory:', tempDscDir);
        }
        const signatureInfo = await getSignatureInfo(dataToSign);
        const signedData = signatureInfo.signedData;

        await embedSignature(
            path.join('C:', 'tempDsc', 'DigitallySignedDoc.pdf'),
            signedData,
            signatureInfo,
            path.join('C:', 'tempDsc', 'DigitallySignedDoc.pdf')
        );
    } catch (error) {
        console.error('❌ Error processing document:', error);
    }
}

processDocument();

// Function to sign PDF after 2-minute delay
async function batchTemp() {
    try {
        const outputDir = 'C:/tempDsc';
        const pdfPath = path.resolve(`${outputDir}/DigitallySignedDoc.pdf`);
        const certPath = path.resolve(`${outputDir}/certificate.p12`);

        // Create output directory if it doesn't exist
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
            console.log(`Created directory: ${outputDir}`);
        }

        // Validate file existence
        if (!fs.existsSync(pdfPath)) {
            throw new Error(`PDF file not found: ${pdfPath}`);
        }
        if (!fs.existsSync(certPath)) {
            throw new Error(`Certificate file not found: ${certPath}`);
        }

        // Validate write permissions
        try {
            fs.accessSync(outputDir, fs.constants.W_OK);
        } catch {
            throw new Error(`No write permission for directory: ${outputDir}`);
        }

        const pdfBuffer = new SignPDF(pdfPath, certPath, {
            validFrom: "2024-03-06T16:00:27.0000000+05:30",
            validTo: "2027-03-06T16:00:27.0000000+05:30",
        });

        const signedDocs = await pdfBuffer.signPDF();
        const randomNumber = Math.floor(Math.random() * 5000);
        const pdfName = `${outputDir}/DigitallySignedDocuments_certificate_${randomNumber}.pdf`;

        fs.writeFileSync(pdfName, signedDocs);
        console.log(`✅ Signed PDF saved: ${pdfName}`);
    } catch (error) {
        console.error("Error processing signature certificates:", error.stack);
    }
}

// Schedule batchTemp to run after 2 minutes
console.log("Scheduling PDF signing to run in 2 minutes...");
setTimeout(() => {
    console.log("Starting PDF signing process...");
    batchTemp();
}, 10000); // 2 minutes = 120,000 milliseconds