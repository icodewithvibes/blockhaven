// Blockhaven's Rick & Morty proxy (a Cloudflare Worker).
//
// The game calls this instead of api.anthropic.com, so players don't need their own Claude key.
// The real key lives only in Cloudflare as a secret (ANTHROPIC_API_KEY): it is never in the game's code or on GitHub.
//
// It only passes on Rick & Morty requests from the game's own pages, with a capped size, an allowed model,
// and a per-player rate limit. Every call is billed to the key's Claude Console account, so also set a
// monthly spend limit there (Console → Settings → Limits).

const ALLOWED_ORIGINS = [
  'https://icodewithvibes.github.io',
  'http://localhost:8781', 'http://localhost:8765', 'http://127.0.0.1:8781',
];
const MODELS = ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']; // the game uses Sonnet, and Opus only for big builds
const MAX_TOKENS = 8192;
const MAX_BODY = 400_000; // bytes: a long Rick & Morty conversation is well under this

const cors = origin => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin',
});
const fail = (status, message, origin) => new Response(JSON.stringify({ type: 'error', error: { type: status === 429 ? 'rate_limit_error' : 'invalid_request_error', message } }), { status, headers: { 'content-type': 'application/json', ...cors(origin) } });

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('Not allowed', { status: 403 });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (!env.ANTHROPIC_API_KEY) return fail(500, 'The proxy has no Claude key yet (wrangler secret put ANTHROPIC_API_KEY).', origin);

    const url = new URL(req.url);
    // Per-player rate limit (by IP), using Cloudflare's free rate limiting binding.
    if (env.PER_IP) {
      const { success } = await env.PER_IP.limit({ key: req.headers.get('CF-Connecting-IP') || 'anon' });
      if (!success) return fail(429, 'Slow down: too many Rick & Morty calls from you this minute.', origin);
    }

    let body = null;
    if (req.method === 'GET' && /^\/v1\/models\/[a-z0-9.-]+$/.test(url.pathname)) {
      // "Check" button in Settings: free model lookup.
    } else if (req.method === 'POST' && url.pathname === '/v1/messages') {
      const text = await req.text();
      if (text.length > MAX_BODY) return fail(413, 'Conversation too long.', origin);
      try { body = JSON.parse(text); } catch { return fail(400, 'Bad JSON.', origin); }
      // Only the game's Rick & Morty agents: allowed models, capped output, and their own system prompt and tools.
      if (!MODELS.includes(body.model)) return fail(400, 'Model not allowed on this proxy.', origin);
      if (typeof body.system !== 'string' || !body.system.startsWith('You are a character in Blockhaven')) return fail(403, 'Only Blockhaven requests.', origin);
      if (!Array.isArray(body.tools) || !body.tools.some(t => t && t.name === 'say')) return fail(403, 'Only Blockhaven requests.', origin);
      body.max_tokens = Math.min(+body.max_tokens || MAX_TOKENS, MAX_TOKENS);
      delete body.stream;
    } else return fail(404, 'Not found.', origin);

    // Pass it on with the real key. Only the headers the API needs are forwarded.
    const headers = { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': req.headers.get('anthropic-version') || '2023-06-01', 'content-type': 'application/json' };
    const beta = req.headers.get('anthropic-beta'); if (beta) headers['anthropic-beta'] = beta;
    const res = await fetch('https://api.anthropic.com' + url.pathname + url.search, { method: req.method, headers, body: body ? JSON.stringify(body) : undefined });
    const out = new Headers({ 'content-type': res.headers.get('content-type') || 'application/json', ...cors(origin) });
    const rid = res.headers.get('request-id'); if (rid) out.set('request-id', rid);
    return new Response(res.body, { status: res.status, headers: out });
  },
};
