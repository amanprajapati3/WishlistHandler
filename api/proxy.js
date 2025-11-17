// api/wishlist.js (Vercel Serverless)
export default async function handler(req, res) {
  // Config
  const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
  const CLIENT_TOKEN = process.env.CLIENT_TOKEN || '';
  const WISHLIST_SECRET = process.env.WISHLIST_SECRET || '';
  const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL || '';

  const origin = req.headers.origin || '';

  // Choose allowed origin to return in header (echoing origin is safest)
  const allowAll = ALLOWED_ORIGIN === '*';
  const originAllowed = allowAll || origin === ALLOWED_ORIGIN;

  // Always set Vary header so caches are correct
  res.setHeader('Vary', 'Origin');

  // Set CORS headers for every response (important!)
  // Note: echo origin when not using '*', because wildcard and credentials can't be combined.
  if (originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', allowAll ? '*' : origin);
  } else {
    // still respond with something — browser will block if origin not allowed
    res.setHeader('Access-Control-Allow-Origin', 'null');
  }
  // Allow headers used by client; include any custom header used
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  // If you want to allow cookies/auth, enable this and send credentials: 'include' from client
  // res.setHeader('Access-Control-Allow-Credentials', 'true');

  // Debug log to Vercel logs — remove in production
  console.log('wishlist handler origin:', origin, 'allowed:', originAllowed);

  // Preflight
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: 'Method not allowed' });
  }

  if (!originAllowed) {
    return res.status(403).json({ status: 'forbidden', message: 'Origin not allowed', origin });
  }

  try {
    const payload = req.body && typeof req.body === 'object'
      ? req.body
      : JSON.parse(req.body || '{}');

    const clientToken = payload && payload._token;
    if (!clientToken || clientToken !== CLIENT_TOKEN) {
      return res.status(401).json({ status: 'unauthorized', message: 'invalid client token' });
    }

    // Replace token before forwarding
    const forwardPayload = { ...payload, _token: WISHLIST_SECRET };

    if (!APPS_SCRIPT_URL) {
      return res.status(500).json({ status: 'error', message: 'APPS_SCRIPT_URL not configured' });
    }

    // Server-to-server forward to Apps Script
    const fetchRes = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(forwardPayload),
    });

    const text = await fetchRes.text();
    let json;
    try { json = JSON.parse(text); } catch (e) { json = { raw: text }; }

    return res.status(200).json({ status: 'proxied', appsScriptStatus: json });
  } catch (err) {
    console.error('Vercel wishlist error', err);
    return res.status(500).json({ status: 'error', message: String(err) });
  }
}
