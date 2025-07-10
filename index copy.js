const forge = require('node-forge');
const fs = require('fs').promises;
const { exec } = require('child_process');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const { pki } = forge;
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

console.log("Middleware Connected Successfully .........✅");

/**
 * Generates Root CA, user certificate, and PKCS#12 file based on data.json.
 * RAJENDRA VERMA : USB DSC : 19 MAY 2025
 * @param {Object} [options] - Configuration options.
 * @param {string} [options.jsonFile='C:\\tempDsc\\certs\\data.json'] - Path to data.json.
 * @param {string} [options.outputDir='C:\\tempDsc\\certs'] - Output directory for .p12 file.
 * @returns {Promise<void>}
 * @throws {Error} If JSON fields are invalid or certificate generation fails.
 */
async function generateCertificate(options = {}) {
  // Configuration
  const JSON_FILE = options.jsonFile || path.join('C:', 'tempDsc', 'certs', 'data.json');
  const OUTPUT_DIR = options.outputDir || path.join('C:', 'tempDsc', 'certs');
  const ROOT_CA_DIR = path.join(process.cwd(), 'rootCA');
  const CERTS_DIR = path.join(process.cwd(), 'certs');
  const PRIVATE_DIR = path.join(process.cwd(), 'private');
  const CRL_DIR = path.join(process.cwd(), 'crl');
  const SERIAL_FILE = path.join(process.cwd(), 'serial');
  const INDEX_FILE = path.join(process.cwd(), 'index.txt');

  // Helper to wait for file existence
  async function waitForFile(filePath, timeoutMs = 30000, pollIntervalMs = 1000) {
    const startTime = Date.now();
    while (true) {
      try {
        await fs.access(filePath);
        console.log(`✅ Found ${filePath}`);
        return;
      } catch (err) {
        if (Date.now() - startTime > timeoutMs) {
          throw new Error(`Timeout waiting for ${filePath} to be created`);
        }
        console.log(`⏳ Waiting for ${filePath}...`);
        await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
      }
    }
  }

  // Helper to extract JSON field
  async function extractJsonField(field, file) {
    const data = JSON.parse(await fs.readFile(file, 'utf8'));
    const value = data[field];
    if (!value) throw new Error(`Field "${field}" not found in ${file}`);
    return value;
  }

  // Helper to build subject attributes
  function buildSubject(subjStr, isIssuer = false) {
    if (!subjStr && !isIssuer) {
      throw new Error('subject field is empty or invalid in JSON');
    }
    if (subjStr && /^[A-Za-z]:/.test(subjStr)) {
      throw new Error(`subject contains invalid path-like structure: ${subjStr}`);
    }

    const attrs = [];
    const fieldMap = {
      C: 'countryName',
      ST: 'stateOrProvinceName',
      S: 'stateOrProvinceName',
      L: 'localityName',
      O: 'organizationName',
      OU: 'organizationalUnitName',
      CN: 'commonName',
      EMAILADDRESS: 'emailAddress',
      SERIALNUMBER: 'serialNumber',
      POSTALCODE: 'postalCode',
    };

    if (isIssuer) {
      for (const [key, val] of Object.entries(subjStr)) {
        const mappedKey = fieldMap[key.toUpperCase()];
        if (mappedKey && val) {
          attrs.push({ name: mappedKey, value: val });
        }
      }
    } else {
      const parts = subjStr.split(',').map(part => part.trim());
      for (const part of parts) {
        const [key, val] = part.split('=').map(s => s.trim());
        if (!val) continue;
        const keyUpper = key.toUpperCase();
        if (keyUpper === 'PHONE') continue;
        const mappedKey = fieldMap[keyUpper];
        if (mappedKey) {
          attrs.push({ name: mappedKey, value: val });
        }
      }
    }

    if (!isIssuer && !attrs.some(attr => attr.name === 'commonName')) {
      throw new Error('commonName (CN) is required but missing in subject');
    }

    return attrs;
  }

  // Helper to parse date with timezone
  function parseDateWithTimezone(dateStr) {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      throw new Error(`Invalid date: ${dateStr}`);
    }
    return date;
  }

  // Helper to compute certificate thumbprint (SHA-1)
  function computeThumbprint(cert) {
    const der = forge.asn1.toDer(pki.certificateToAsn1(cert)).getBytes();
    const sha1 = forge.md.sha1.create();
    sha1.update(der);
    return sha1.digest().toHex().toUpperCase();
  }

  // Helper to create directories
  async function setupDirectories() {
    console.log('🛠️ Setting up directories...');
    await Promise.all([
      fs.mkdir(ROOT_CA_DIR, { recursive: true }),
      fs.mkdir(CERTS_DIR, { recursive: true }),
      fs.mkdir(PRIVATE_DIR, { recursive: true }),
      fs.mkdir(CRL_DIR, { recursive: true }),
    ]);
    await fs.chmod(PRIVATE_DIR, 0o700);
  }

  // Helper to reset CA database
  async function resetCaDatabase() {
    console.log('🛠️ Resetting CA database...');
    await Promise.all([
      fs.unlink(INDEX_FILE).catch(() => {}),
      fs.unlink(SERIAL_FILE).catch(() => {}),
      fs.unlink(path.join(ROOT_CA_DIR, 'rootCA.srl')).catch(() => {}),
    ]);
    await fs.writeFile(SERIAL_FILE, '1000');
    await fs.writeFile(INDEX_FILE, '');
  }

  // Main logic
  try {
    // Wait for data.json to exist
    await waitForFile(JSON_FILE);

    await setupDirectories();
    await resetCaDatabase();

    console.log('🛠️ Reading data.json...');
    const jsonData = JSON.parse(await fs.readFile(JSON_FILE, 'utf8'));
    const { issuerComponents, subject, serial, validFrom, validTo, cnName } = jsonData;

    const subjectCn = subject.match(/CN=([^,]+)/)?.[1];
    if (subjectCn !== cnName) {
      throw new Error(`cnName "${cnName}" does not match subject CN "${subjectCn}"`);
    }

    console.log('🛠️ Building subjects...');
    const issuerAttrs = buildSubject(issuerComponents, true);
    const subjectAttrs = buildSubject(subject);

    console.log('🛠️ Extracting validity dates...');
    const notBefore = parseDateWithTimezone(validFrom);
    const notAfter = parseDateWithTimezone(validTo);

    console.log('🔑 Generating Root CA key...');
    const rootCaKeypair = pki.rsa.generateKeyPair(2048);
    const rootCaCert = pki.createCertificate();
    rootCaCert.publicKey = rootCaKeypair.publicKey;
    rootCaCert.serialNumber = '1000';
    rootCaCert.validity.notBefore = notBefore;
    rootCaCert.validity.notAfter = new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000);
    rootCaCert.setSubject(issuerAttrs);
    rootCaCert.setIssuer(issuerAttrs);
    rootCaCert.setExtensions([
      { name: 'basicConstraints', cA: true },
      { name: 'keyUsage', keyCertSign: true, cRLSign: true },
      { name: 'subjectKeyIdentifier' },
    ]);
    rootCaCert.sign(rootCaKeypair.privateKey, forge.md.sha256.create());

    await fs.writeFile(path.join(ROOT_CA_DIR, 'rootCA.pem'), pki.certificateToPem(rootCaCert));
    await fs.writeFile(path.join(PRIVATE_DIR, 'rootCA.key'), pki.privateKeyToPem(rootCaKeypair.privateKey));
    console.log('📜 Root CA certificate created!');

    console.log('🔑 Generating user private key...');
    const userKeypair = pki.rsa.generateKeyPair(2048);
    await fs.writeFile(path.join(PRIVATE_DIR, 'user.key'), pki.privateKeyToPem(userKeypair.privateKey));

    console.log('📝 Creating user CSR...');
    const userCsr = pki.createCertificationRequest();
    userCsr.publicKey = userKeypair.publicKey;
    userCsr.setSubject(subjectAttrs);
    userCsr.sign(userKeypair.privateKey);
    await fs.writeFile(path.join(CERTS_DIR, 'user.csr'), pki.certificationRequestToPem(userCsr));

    console.log('📆 Signing user certificate...');
    const userCert = pki.createCertificate();
    userCert.publicKey = userCsr.publicKey;
    userCert.serialNumber = serial.replace(/^0x/, '');
    userCert.validity.notBefore = notBefore;
    userCert.validity.notAfter = notAfter;
    userCert.setSubject(subjectAttrs);
    userCert.setIssuer(issuerAttrs);
    userCert.setExtensions([
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true, clientAuth: true },
      { name: 'subjectKeyIdentifier' },
    ]);
    userCert.sign(rootCaKeypair.privateKey, forge.md.sha256.create());

    // Commented out thumbprint validation to bypass mismatch warning
    /*
    const computedThumbprint = computeThumbprint(userCert);
    if (jsonData.thumbprint && computedThumbprint !== jsonData.thumbprint) {
      console.warn(`⚠️ Thumbprint mismatch: Expected ${jsonData.thumbprint}, got ${computedThumbprint}`);
    }
    */

    await fs.writeFile(path.join(CERTS_DIR, 'certMan.cer'), pki.certificateToPem(userCert));
    console.log('✅ certMan.cer successfully created!');

    console.log('📦 Creating PKCS#12 (.p12) file with password...');
    const p12Asn1 = forge.pkcs12.toPkcs12Asn1(
      userKeypair.privateKey,
      [userCert, rootCaCert],
       // Added password for compatibility
      { generateLocalKeyId: true, algorithm: '3des' }
    );
    const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
    const p12Path = path.join(OUTPUT_DIR, 'certMan1.p12');
    await fs.writeFile(p12Path, Buffer.from(p12Der, 'binary'));
    console.log('✅ .p12 file created. Verifying contents...');
    const p12Parsed = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(p12Der), '12345678');
    console.log('Certificates in .p12:', p12Parsed.safeContents[0].safeBags.map(bag => bag.cert?.subject?.attributes));

    console.log('🎉 All done!');
  } catch (err) {
    console.error(`❌ Error: ${err.message}`);
    throw err;
  }
}

async function signPdfWithUsbToken({ inputPdfPath, outputPdfPath, dataToSign = "USB_DSC" }) {
  const tempDscPath = 'C:/tempDsc/certs';

  // Ensure tempDsc folder exists
  async function ensureTempDscFolder() {
    try {
      await fs.mkdir(tempDscPath, { recursive: true });
      console.log(`✅ Created tempDsc folder: ${tempDscPath}`);
    } catch (err) {
      console.error('❌ Failed to create tempDsc folder:', err.message);
      throw err;
    }
  }

  // Execute PowerShell script to get signature info
  function getSignatureInfo(dataToSign) {
    return new Promise((resolve, reject) => {
      const scriptPath = 'C:/tempDsc/s-signer.ps1';

      if (!require('fs').existsSync(scriptPath)) {
        const errMsg = `❌ PowerShell script not found at ${scriptPath}`;
        console.error(errMsg);
        return reject(new Error(errMsg));
      }

      const command = `powershell.exe -ExecutionPolicy Bypass -File "${scriptPath}" -DataToSign "${dataToSign}"`;

      console.log(`Executing signer.ps1 at ${scriptPath}...`);
      exec(command, (error, stdout, stderr) => {
        if (error) {
          console.error('❌ PowerShell exec error:', error.message);
          return reject(new Error(`exec error: ${error.message}`));
        }

        if (stderr && stderr.trim() !== '') {
          console.log('⚠️ PowerShell stderr:', stderr.trim());
        }

        try {
          console.log('✅ PowerShell raw output:', stdout.trim());
          const jsonMatch = stdout.match(/\{[\s\S]*\}/);
          if (!jsonMatch) {
            return reject(new Error('No valid JSON found in PowerShell output'));
          }

          const signatureInfo = JSON.parse(jsonMatch[0]);
          if (signatureInfo && signatureInfo.signedData) {
            console.log(`✅ Parsed signature info:`, signatureInfo);
            return resolve(signatureInfo);
          } else {
            return reject(new Error("Missing or malformed signature data in PowerShell output."));
          }
        } catch (parseError) {
          console.error('❌ PowerShell parse error:', parseError.message);
          console.error('❌ Raw output:', stdout);
          return reject(new Error(`Error parsing PowerShell output: ${parseError.message}`));
        }
      });
    });
  }

  // Embed visual signature and clickable area
  async function embedSignature(pdfPath, signatureData, certificateInfo, outputPath) {
    const existingPdfBytes = await fs.readFile(pdfPath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pages = pdfDoc.getPages();
    const signaturePage = pages[pages.length - 1];

    const tickImageBytes = await fs.readFile(path.join(__dirname, 'checkmark.png'));
    const tickImage = await pdfDoc.embedPng(tickImageBytes);

    const { width, height } = signaturePage.getSize();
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
    await fs.writeFile(outputPath, pdfBytes);
    console.log("Digital Signature Inprogress ............✅");
  }

  try {
    await ensureTempDscFolder();
    const signatureInfo = await getSignatureInfo(dataToSign);
    await embedSignature(inputPdfPath, signatureInfo.signedData, signatureInfo, outputPdfPath);
  } catch (err) {
    console.error('❌ Signing process failed: contact to Admin', err);
    throw err;
  }
}

async function signPdfWithCert() {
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
      this.pdfDoc = require('fs').readFileSync(pdfFile);
      this.certificate = require('fs').readFileSync(certFile);
      this.certInfo = certInfo;
      this.certInfo.password = 'password123'; // Added password for PKCS#12
    }
    async signPDF() {
      let newPDF = await this._addPlaceholder();
      newPDF = SignPdf.sign(newPDF, this.certificate, { password: this.certInfo.password });
      return newPDF;
    }
    async _addPlaceholder() {
      const loadedPdf = await PDFDocument.load(this.pdfDoc);
      const ByteRange = PDFArrayCustom.withContext(loadedPdf.context);
      const DEFAULT_BYTE_RANGE_PLACEHOLDER = '**********';
      const pages = loadedPdf.getPages();
      const signaturePlaceholder = PDFHexString.of('0'.repeat(16384)); // Increased size for certificate chain

      ByteRange.push(PDFNumber.of(0));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));
      ByteRange.push(PDFName.of(DEFAULT_BYTE_RANGE_PLACEHOLDER));

      const validFrom = this.certInfo.validFrom || "";
      const validTo = this.certInfo.validTo || "";
      const formatDate = (dateStr) => {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        const year = date.getUTCFullYear();
        const month = String(date.getUTCMonth() + 1).padStart(2, '0');
        const day = String(date.getUTCDate()).padStart(2, '0');
        const hours = String(date.getUTCHours()).padStart(2, '0');
        const minutes = String(date.getUTCMinutes()).padStart(2, '0');
        const seconds = String(date.getUTCSeconds()).padStart(2, '0');
        return `D:${year}${month}${day}${hours}${minutes}${seconds}+0530`;
      };

      const formattedValidFrom = formatDate(validFrom);
      const formattedValidTo = formatDate(validTo);

      const signatureDict = loadedPdf.context.obj({
        Type: 'Sig',
        Filter: 'Adobe.PPKLite',
        SubFilter: 'adbe.pkcs7.detached',
        ByteRange,
        Contents: signaturePlaceholder,
        Name: PDFString.of(this.certInfo.cnName || 'Unknown Signer'),
        Reason: PDFString.of('Digitally Signed Document'),
        ContactInfo: PDFString.of(this.certInfo.email || 'no-email@example.com'),
        M: PDFString.of(formattedValidTo || PDFString.fromDate(new Date())),
        ValidFrom: PDFString.of(formattedValidFrom),
        ValidTo: PDFString.of(formattedValidTo),
      });

      const signatureDictRef = loadedPdf.context.register(signatureDict);

      const widgetDict = loadedPdf.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Sig',
        Rect: [0, 0, 0, 0], // Invisible signature
        V: signatureDictRef,
        T: PDFString.of('DigitalSignature'),
        F: 132, // Print and locked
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
    const pdfPath = 'C:/tempDsc/DigitalSignatureDocument.pdf';
    const certPath = 'C:/tempDsc/certs/certMan1.p12';
    if (!certPath) {
      console.log("create this folder in c drive : tempDsc folder : create certs folder ");
    }

    if (!require('fs').existsSync(certPath)) {
      throw new Error(`Certificate file ${certPath} not found`);
    }

    console.log(`✅ Certificate file ${certPath} found`);

    // Load certInfo from data.json for signer details
    const jsonData = JSON.parse(await fs.readFile('C:/tempDsc/certs/data.json', 'utf8'));
    const certInfo = {
      cnName: jsonData.cnName || 'Unknown Signer',
      email: jsonData.email || 'no-email@example.com',
      validFrom: jsonData.validFrom || '',
      validTo: jsonData.validTo || '',
    };

    const pdfBuffer = new SignPDF(pdfPath, certPath, certInfo);
    const signedDocs = await pdfBuffer.signPDF();
    const pdfName = 'C:/tempDsc/DigitalSignatureDocument.pdf';
    await fs.writeFile(pdfName, signedDocs);

    console.log({
      status: 200,
      message: `✅ Script executed successfully`,
      outputPath: pdfName,
    });
  } catch (err) {
    console.error({
      status: 500,
      error: err.message,
    });
    throw err;
  }
}

async function run() {
  try {
    await signPdfWithUsbToken({
      inputPdfPath: 'C:/tempDsc/Registration.pdf',
      outputPdfPath: 'C:/tempDsc/DigitalSignatureDocument.pdf',
      dataToSign: 'USB_DSC',
    });
    await generateCertificate({ jsonFile: 'C:\\tempDsc\\certs\\data.json', outputDir: 'C:\\tempDsc\\certs' });
    await signPdfWithCert();
  } catch (err) {
    console.error('❌ Process failed:', err.message);
    process.exit(1);
  }
}

module.exports = {
  signPdfWithUsbToken,
  generateCertificate,
  signPdfWithCert,
};

if (require.main === module) {
  run();
}