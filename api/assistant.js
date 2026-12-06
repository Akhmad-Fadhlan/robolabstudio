import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { handleAssistantRequest } = require('../server/assistant-handler.cjs');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const result = await handleAssistantRequest(req.body, req.headers.authorization || '');
  return res.status(result.status).json(result.json);
}
