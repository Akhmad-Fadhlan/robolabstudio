// ============================================================================
// RoboLab Studio — Multi-Provider Free & Custom AI Assistant Handler
// Shared between Vercel serverless (/api/assistant) and Vite dev/preview server.
// Default 'free' mode works with zero API key using Kilo Free -> Pollinations fallback
// (and automatically upgrades to server-side GROQ_API_KEY / GEMINI_API_KEY if set).
// ============================================================================

const PROVIDER_ENDPOINTS = {
  kilo: {
    url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions',
    defaultModel: 'kilo-auto/free',
    requiresKey: false,
  },
  pollinations: {
    url: 'https://text.pollinations.ai/openai',
    defaultModel: 'openai',
    requiresKey: false,
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresKey: true,
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-2.5-flash',
    requiresKey: true,
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openrouter/free',
    requiresKey: true,
  },
};

function extractContent(data) {
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) {
    return raw.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('').trim();
  }
  return '';
}

async function callOpenAiCompatible({ url, model, messages, maxTokens, apiKey, extraHeaders = {}, timeoutMs = 28000 }) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      stream: false,
    }),
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'error',
  });

  if (!response.ok) {
    const err = new Error(`HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }

  const data = await response.json();
  const content = extractContent(data);
  if (!content) {
    const err = new Error('Empty AI response');
    err.status = 502;
    throw err;
  }
  return { content, model: data?.model || model };
}

async function handleAssistantRequest(body, authHeader = '') {
  const { provider = 'free', model = '', messages, max_tokens = 1400 } = body || {};

  if (
    !Array.isArray(messages) ||
    !messages.length ||
    messages.length > 16 ||
    messages.some(
      (m) =>
        !m ||
        !['system', 'user', 'assistant'].includes(m.role) ||
        typeof m.content !== 'string' ||
        m.content.length > 14000
    )
  ) {
    return { status: 400, json: { error: 'Permintaan chat tidak valid.' } };
  }

  const safeMaxTokens = Math.min(2300, Math.max(64, Number.isInteger(max_tokens) ? max_tokens : 1400));
  const cleanMessages = messages.map(({ role, content }) => ({ role, content }));

  const bearerMatch = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+([^\s]{1,4096})$/) : null;
  const userKey = bearerMatch ? bearerMatch[1].trim() : '';

  // 1. Default Free Mode (no user API key required)
  if (provider === 'free' || (!userKey && (provider === 'kilo' || provider === 'pollinations'))) {
    const attempts = [];

    // Optional server-configured keys (Vercel env vars) get priority if present
    if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim()) {
      attempts.push({
        id: 'groq',
        url: PROVIDER_ENDPOINTS.groq.url,
        model: process.env.GROQ_MODEL || PROVIDER_ENDPOINTS.groq.defaultModel,
        apiKey: process.env.GROQ_API_KEY.trim(),
        timeoutMs: 22000,
      });
    }
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
      attempts.push({
        id: 'gemini',
        url: PROVIDER_ENDPOINTS.gemini.url,
        model: process.env.GEMINI_MODEL || PROVIDER_ENDPOINTS.gemini.defaultModel,
        apiKey: process.env.GEMINI_API_KEY.trim(),
        timeoutMs: 24000,
      });
    }

    // Zero-key free providers (verified live HTTP 200)
    attempts.push({
      id: 'kilo-free',
      url: PROVIDER_ENDPOINTS.kilo.url,
      model: PROVIDER_ENDPOINTS.kilo.defaultModel,
      apiKey: '',
      timeoutMs: 24000,
    });
    attempts.push({
      id: 'pollinations-free',
      url: PROVIDER_ENDPOINTS.pollinations.url,
      model: PROVIDER_ENDPOINTS.pollinations.defaultModel,
      apiKey: '',
      timeoutMs: 26000,
    });

    let lastStatus = 502;
    for (const attempt of attempts) {
      try {
        const res = await callOpenAiCompatible({
          url: attempt.url,
          model: attempt.model,
          messages: cleanMessages,
          maxTokens: safeMaxTokens,
          apiKey: attempt.apiKey,
          timeoutMs: attempt.timeoutMs,
        });
        return {
          status: 200,
          json: {
            choices: [{ message: { content: res.content } }],
            provider: attempt.id,
            model: res.model,
          },
        };
      } catch (err) {
        if (err && typeof err.status === 'number') lastStatus = err.status;
      }
    }

    return {
      status: lastStatus === 429 ? 429 : 502,
      json: { error: 'Layanan AI gratis sedang sibuk. Coba lagi sebentar atau masukkan API key sendiri di Pengaturan.' },
    };
  }

  // 2. Explicit Custom Provider Mode
  const target = PROVIDER_ENDPOINTS[provider];
  if (!target) {
    return { status: 400, json: { error: 'Penyedia AI tidak dikenal.' } };
  }
  if (target.requiresKey && !userKey) {
    return { status: 401, json: { error: 'Kunci API diperlukan untuk penyedia ini.' } };
  }

  const chosenModel = (typeof model === 'string' && model.trim() && model.length <= 160)
    ? model.trim()
    : target.defaultModel;

  const extraHeaders = provider === 'openrouter'
    ? { 'HTTP-Referer': 'https://robolabstudios.vercel.app', 'X-Title': 'RoboLab Studio' }
    : {};

  try {
    const res = await callOpenAiCompatible({
      url: target.url,
      model: chosenModel,
      messages: cleanMessages,
      maxTokens: safeMaxTokens,
      apiKey: userKey,
      extraHeaders,
      timeoutMs: 36000,
    });
    return {
      status: 200,
      json: {
        choices: [{ message: { content: res.content } }],
        provider,
        model: res.model,
      },
    };
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 502;
    return {
      status,
      json: { error: status === 401 || status === 403 ? 'Kunci API ditolak oleh penyedia.' : 'Penyedia AI gagal merespons.' },
    };
  }
}

module.exports = {
  handleAssistantRequest,
  PROVIDER_ENDPOINTS,
};
