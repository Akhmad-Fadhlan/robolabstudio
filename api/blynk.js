import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  connectBlynkHardware,
  writeBlynkVirtualPin,
  pollBlynkSession,
  disconnectBlynkHardware,
} = require('../server/blynk-bridge.cjs');

function readRequestBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch {
      return Promise.resolve({});
    }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    const parsedUrl = new URL(req.url || '/api/blynk', 'http://localhost');
    const actionFromQuery = parsedUrl.searchParams.get('action') || '';

    if (req.method === 'GET') {
      const token = parsedUrl.searchParams.get('token') || '';
      const pins = (parsedUrl.searchParams.get('pins') || 'v0,v1,v2,v3').split(',');
      const result = await pollBlynkSession(token, pins);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(result));
      return;
    }

    const body = await readRequestBody(req);
    const action = body.action || actionFromQuery || 'connect';
    const token = body.token || parsedUrl.searchParams.get('token') || '';

    let result;
    if (action === 'connect') {
      result = await connectBlynkHardware(token, body.pins || ['v0', 'v1', 'v2', 'v3']);
    } else if (action === 'write') {
      result = await writeBlynkVirtualPin(token, body.pin, body.value);
    } else if (action === 'poll') {
      result = await pollBlynkSession(token, body.pins || ['v0', 'v1', 'v2', 'v3']);
    } else if (action === 'disconnect') {
      result = disconnectBlynkHardware(token);
    } else {
      result = { success: false, error: `Unknown action: ${action}` };
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(result));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
  }
}
