// api/wishlist.js
// Vercel serverless function: proxy + token validation + CORS
// Environment variables required:
//  - CLIENT_TOKEN        (short token that client sends)
//  - WISHLIST_SECRET     (secret to forward to Apps Script / or used for any server -> script auth)
//  - APPS_SCRIPT_URL     (https://script.google.com/macros/s/....../exec)

export default async function handler(req, res) {
  // allow your shop origin only (recommended) — replace with your shop URL
  const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'https://truebrandsindia.com';

  // CORS preflight handling
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');

  if (req.method === 'OPTIONS') {
    // preflight response
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: 'Method not allowed' });
  }

  try {
    // parse body (Vercel provides parsed body when content-type application/json)
    const payload = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');

    // minimal validation of client token in payload
    const clientToken = payload && payload._token;
    if (!clientToken || clientToken !== process.env.CLIENT_TOKEN) {
      return res.status(401).json({ status: 'unauthorized', message: 'invalid client token' });
    }

    // Build forward payload for Apps Script: replace _token with server-side secret
    const forwardPayload = Object.assign({}, payload, { _token: process.env.WISHLIST_SECRET || '', });

    // Forward to Apps Script
    const appsScriptUrl = process.env.APPS_SCRIPT_URL;
    if (!appsScriptUrl) {
      return res.status(500).json({ status: 'error', message: 'APPS_SCRIPT_URL not configured' });
    }

    // server-side fetch to Apps Script
    const fetchRes = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(forwardPayload)
    });

    // get response text / json from Apps Script
    const text = await fetchRes.text();
    let json;
    try { json = JSON.parse(text); } catch (e) { json = { raw: text }; }

    // return Apps Script response to client
    return res.status(200).json({ status: 'proxied', appsScriptStatus: json });
  } catch (err) {
    console.error('Vercel wishlist error', err);
    return res.status(500).json({ status: 'error', message: String(err) });
  }
}
