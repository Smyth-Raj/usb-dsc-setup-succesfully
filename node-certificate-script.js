const forge = require('node-forge');
const fs = require('fs').promises;
const path = require('path');
const { pki } = forge;

/**
 * Generates Root CA, user certificate, and PKCS#12 file based on data.json.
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

    const computedThumbprint = computeThumbprint(userCert);
    if (jsonData.thumbprint && computedThumbprint !== jsonData.thumbprint) {
      console.warn(`⚠️ Thumbprint mismatch: Expected ${jsonData.thumbprint}, got ${computedThumbprint}`);
    }

    await fs.writeFile(path.join(CERTS_DIR, 'certMan.cer'), pki.certificateToPem(userCert));
    console.log('✅ certMan.cer successfully created!');

    console.log('📦 Creating PKCS#12 (.p12) file with no password...');
    const p12Asn1 = forge.pkcs12.toPkcs12Asn1(
      userKeypair.privateKey,
      [userCert, rootCaCert],
      '',
      { generateLocalKeyId: true, algorithm: '3des' }
    );
    const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
    const p12Path = path.join(OUTPUT_DIR, 'certMan1.p12');
    await fs.writeFile(p12Path, Buffer.from(p12Der, 'binary'));
    console.log('✅ .p12 file created. Verifying contents...');
    const p12Parsed = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(p12Der), '');
    console.log('Certificates in .p12:', p12Parsed.safeContents[0].safeBags.map(bag => bag.cert?.subject?.attributes));

    console.log('🎉 All done!');
  } catch (err) {
    console.error(`❌ Error: ${err.message}`);
    throw err;
  }
}

// Export the function
module.exports = generateCertificate;

// Run if executed directly
if (require.main === module) {
  generateCertificate().catch(err => {
    console.error(`❌ Failed: ${err.message}`);
    process.exit(1);
  });
}