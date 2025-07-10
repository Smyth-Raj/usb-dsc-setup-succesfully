/**
 * Rajendra Verma : Integration output via the main
 *
 * @lookup for zz pkcs #11
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const SignPdf = require('node-signpdf').default;
const {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFHexString,
  PDFString,
} = require('pdf-lib');

function signPdfWithCert() {
  

  // --- PDFArrayCustom Class ---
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

  // --- SignPDF Class ---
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

  // --- POST Route to Sign PDF ---
 async functionrun(){

 }
      const pdfPath = path.resolve('C:/tempDsc/Registration.pdf');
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
      const pdfName = `C:/tempDsc/DigitallySignedDocuments_certificate_.pdf`;
      fs.writeFileSync(pdfName, signedDocs);

      
      const result = { 
      status: 200,
        message: `Signed PDF created successfully ✅`,
        outputPath: pdfName,

      }  
      console.log({result})
}

  

// --- Run the Function --- 
signPdfWithCert();
