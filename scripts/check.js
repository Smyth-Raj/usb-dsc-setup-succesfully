// check.js
(async () => {
  // Use dynamic import for node-fetch ESM module
  const fetch = (await import('node-fetch')).default;
  const https = await import('https');

  const url = 'https://apmis.uneecopscloud.com/rniuat/auth/signin';

  const headers = {
    "accept": "application/json, text/plain, */*",
    "accept-language": "en-US,en;q=0.9",
    "content-type": "application/json",
    "sec-ch-ua": "\"Chromium\";v=\"136\", \"Google Chrome\";v=\"136\", \"Not.A/Brand\";v=\"99\"",
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": "\"Windows\"",
    "sec-fetch-dest": "empty",
    "sec-fetch-mode": "cors",
    "sec-fetch-site": "same-origin",
    "cookie": "JSESSIONID=E94025CCF304EA5A68B9B974664035AC; mp_61f57e99fa5c3649f47fe8a95b3331b6_mixpanel=...; _gid=GA1.2.1233531317.1748340867; ...",
    "Referer": "https://apmis.uneecopscloud.com/rni-uat/",
    "Referrer-Policy": "strict-origin-when-cross-origin"
  };

  const body = JSON.stringify({
    "username": "sotitle@rni.com",
    "password": "Test@12345"
  });

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: headers,
      body: body,
      // Disable SSL certificate verification (use only for testing!)
      agent: new https.Agent({ rejectUnauthorized: false }),
    });

    const data = await response.json();
    console.log('✅ Response', data);
  } catch (error) {
    console.error('❌ Error:', error);
  }
})();
