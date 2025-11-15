// api/wishlist.js (Vercel serverless function)
export default async function handler(req, res) {
  // Allowed origin (exact match) - set this in Vercel env vars
  const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'https://truebrandsindia.com';

  // Get the Origin header from the incoming request (may be undefined in curl)
  const origin = req.headers.origin || '';

  // Simple origin check: allow if ALLOWED_ORIGIN is '*' or matches exactly
  const allowAll = ALLOWED_ORIGIN === '*';
  const originAllowed = allowAll || origin === ALLOWED_ORIGIN;

  // Always set Vary so caches know responses vary by Origin
  res.setHeader('Vary', 'Origin');

  // If origin is allowed, set CORS headers echoing the origin (preferred)
  if (originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', allowAll ? '*' : origin);
    // Allow the headers your client uses (add more if needed)
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    // If you intend to send credentials (cookies/auth), set below (and enable credentials on fetch)
    // res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    // Not allowing this origin: for preflight respond nonetheless (so browser sees CORS failure)
    res.setHeader('Access-Control-Allow-Origin', 'null');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: 'Method not allowed' });
  }

  // If origin is not allowed, reject the request explicitly
  if (!originAllowed) {
    return res.status(403).json({ status: 'forbidden', message: 'Origin not allowed', origin: origin });
  }

  try {
    // Parse JSON body (Vercel parses for us when content-type is application/json)
    const payload = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');

    // Validate client token
    const clientToken = payload && payload._token;
    if (!clientToken || clientToken !== process.env.CLIENT_TOKEN) {
      return res.status(401).json({ status: 'unauthorized', message: 'invalid client token' });
    }

    // Forward payload to Apps Script but replace _token with server secret
    const forwardPayload = { ...payload, _token: process.env.WISHLIST_SECRET || '' };

    const appsScriptUrl = process.env.APPS_SCRIPT_URL;
    if (!appsScriptUrl) {
      return res.status(500).json({ status: 'error', message: 'APPS_SCRIPT_URL not configured' });
    }

    // Forward to Apps Script (server-side fetch avoids browser CORS issues to Apps Script)
    const fetchRes = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(forwardPayload),
    });

    const text = await fetchRes.text();
    let json;
    try { json = JSON.parse(text); } catch (e) { json = { raw: text }; }

    // Respond back to client
    return res.status(200).json({ status: 'proxied', appsScriptStatus: json });
  } catch (err) {
    console.error('Vercel wishlist error', err);
    return res.status(500).json({ status: 'error', message: String(err) });
  }
}
