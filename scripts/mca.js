const axios = require('axios'); 
app.post('/sign-and-upload-pdf', async (req, res) => {
  try {
 const { documentId, userId, additionalData } = req.body;
    if (!documentId || !userId) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Missing required payload fields: documentId and userId',
      });
    }
    console.log('✅ Received payload:', { documentId, userId, additionalData });
    const javaApiBaseUrl = 'https://dummyjson.com/image/WIDTHxHEIGHT'; 
    const pdfFetchUrl = `${javaApiBaseUrl}/get-pdf`; 
    const pdfFetchResponse = await axios.post(pdfFetchUrl, {
      documentId,
      userId,
      additionalData,
    }, {
      headers: { 'Content-Type': 'application/json' },
    });

    const { base64Pdf } = pdfFetchResponse.data;
    if (!base64Pdf) {
      throw new Error('No base64 PDF received from Java API');
    }
    console.log('✅ Fetched base64 PDF from Java API');
    const outputDir = path.resolve('C:/tempDsc');
    const inputPdfPath = path.join(outputDir, 'unsignedDoc.pdf');
    const outputPdfPath = path.join(outputDir, 'DigitalSignatureDocument.pdf');
    if (!fs.existsSync(outputDir)) {
      await fs.promises.mkdir(outputDir, { recursive: true });
    }
    const base64Data = base64Pdf.replace(/^data:application\/pdf;base64,/, '');
    await fs.promises.writeFile(inputPdfPath, Buffer.from(base64Data, 'base64'));
    console.log(`✅ PDF saved as unsignedDoc.pdf at: ${inputPdfPath}`);
    await signPdfWithUsbToken({
      inputPdfPath,
      outputPdfPath,
      dataToSign: 'USB_DSC',
    });
    await new Promise((resolve) => {
      setTimeout(async () => {
        await signPdfWithCert();
        resolve();
      }, 60 * 350); 
    });
    await fs.promises.access(outputPdfPath);
    console.log('✅ PDF signed successfully');
    const signedPdfBuffer = await fs.promises.readFile(outputPdfPath);
    const signedPdfBase64 = signedPdfBuffer.toString('base64');
    const pdfUploadUrl = `${javaApiBaseUrl}/upload-signed-pdf`; 
    const uploadResponse = await axios.post(pdfUploadUrl, {
      documentId,
      userId,
      signedPdf: signedPdfBase64,
      additionalData,
    }, {
      headers: { 'Content-Type': 'application/json' },
    });

    if (uploadResponse.status !== 200) {
      throw new Error('Failed to upload signed PDF to Java API');
    }
    console.log('✅ Signed PDF uploaded to Java API');
   res.status(200).json({
      status: true,
      code: 200,
      data: { documentId, outputPath: outputPdfPath },
      message: 'PDF signed and uploaded successfully',
    });
    console.log('✅ Response sent to Angular:', {
      status: true,
      code: 200,
      data: { documentId, outputPath: outputPdfPath },
      message: 'PDF signed and uploaded successfully',
    });

  } catch (err) {
    console.error('❌ Route error:', err.message);
    res.status(500).json({
      status: false,
      code: 500,
      data: null,
      message: 'Failed to process PDF signing and upload',
      error: err.message,
    });
  }
});