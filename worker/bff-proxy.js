/**
 * Open Creative Lab — BFF Reverse Proxy Worker for Model B v6.1 Vision.
 *
 * Exposes `open-creative-lab` as the ONLY public origin for both:
 *   - OpenAI-compatible clients:  POST /api/v1/chat/completions, GET /api/v1/models
 *   - UE 5.7 / 5090 thin clients: POST /api/v1/generate_v61, POST /api/v1/export_camera_fbx
 *
 * Upstream URL (MODEL_B_UPSTREAM) and upstream master key (MODEL_B_API_KEY) live
 * strictly in Cloudflare Worker Secrets and are NEVER exposed to clients.
 */

import { H3_CINEMATOGRAPHY_KB, matchH3StylePreset } from './h3-kb.js';

const ALLOWED_V1_PREFIXES = [
  'chat/completions',
  'models',
  'generate_v61',
  'direct_v62',
  'reshoot_v62',
  'feedback/preference',
  'feedback/stats',
  'export_camera_fbx',
  'kb/h3',
  'health',
];

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function extractClientToken(request) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return (request.headers.get('X-API-Key') || '').trim();
}

export async function proxyModelBRequest(request, env, subpath) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const cleanSub = String(subpath || '').replace(/^\/+/, '');
  const isAllowed = ALLOWED_V1_PREFIXES.some(
    (prefix) => cleanSub === prefix || cleanSub.startsWith(prefix + '/'),
  );
  if (!isAllowed) {
    return Response.json(
      { error: { message: `Unsupported BFF route: /api/v1/${cleanSub}`, type: 'invalid_request_error' } },
      { status: 404, headers: corsHeaders(request) },
    );
  }

  // Edge-served H3 Cinematography Knowledge Base (0ms, no upstream roundtrip)
  if (cleanSub === 'kb/h3' && request.method === 'GET') {
    return Response.json(H3_CINEMATOGRAPHY_KB, {
      status: 200,
      headers: { ...corsHeaders(request), 'X-BFF-Gateway': 'open-creative-lab' },
    });
  }

  // Optional public client token gate (independent from the hidden upstream master key)
  const expectedClientToken = (env.BFF_CLIENT_TOKEN || '').trim();
  if (expectedClientToken && cleanSub !== 'health' && cleanSub !== 'models') {
    const provided = extractClientToken(request);
    if (provided !== expectedClientToken) {
      return Response.json(
        { error: { message: 'Invalid or missing client API token', type: 'authentication_error' } },
        { status: 401, headers: corsHeaders(request) },
      );
    }
  }

  const upstreamBase = (env.MODEL_B_UPSTREAM || '').trim().replace(/\/+$/, '');
  const upstreamKey = (env.MODEL_B_API_KEY || '').trim();
  if (!upstreamBase) {
    return Response.json(
      { error: { message: 'BFF secret MODEL_B_UPSTREAM is not configured', type: 'server_error' } },
      { status: 503, headers: corsHeaders(request) },
    );
  }

  const reqUrl = new URL(request.url);
  const upstreamPath = cleanSub === 'health' ? '/health' : `/v1/${cleanSub}`;
  const targetUrl = `${upstreamBase}${upstreamPath}${reqUrl.search}`;

  const fwdHeaders = new Headers();
  const contentType = request.headers.get('Content-Type');
  if (contentType) fwdHeaders.set('Content-Type', contentType);
  const accept = request.headers.get('Accept');
  if (accept) fwdHeaders.set('Accept', accept);
  if (upstreamKey) {
    fwdHeaders.set('Authorization', `Bearer ${upstreamKey}`);
    fwdHeaders.set('X-API-Key', upstreamKey);
  }

  const init = {
    method: request.method,
    headers: fwdHeaders,
    redirect: 'manual',
  };
  let matchedPresetId = null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (cleanSub === 'chat/completions' && (contentType || '').includes('application/json')) {
      const bodyJson = await request.json();
      const userText = (bodyJson.messages || [])
        .filter((m) => m && m.role === 'user')
        .map((m) => (typeof m.content === 'string' ? m.content : ''))
        .join('\n');
      const preset = matchH3StylePreset(userText);
      if (preset) {
        matchedPresetId = preset.id;
        if (bodyJson.dit_autonomy === undefined) bodyJson.dit_autonomy = preset.dit_autonomy;
        if (bodyJson.max_shot_sec === undefined) bodyJson.max_shot_sec = preset.max_shot_sec;
        if (bodyJson.bpm === undefined) bodyJson.bpm = preset.bpm;
      }
      init.body = JSON.stringify(bodyJson);
    } else {
      init.body = request.body;
      init.duplex = 'half';
    }
  }

  const upstreamResp = await fetch(targetUrl, init);

  // Strip any upstream-identifying headers while preserving SSE streaming & binary downloads
  const respHeaders = new Headers(corsHeaders(request));
  for (const h of ['content-type', 'content-disposition', 'cache-control']) {
    const v = upstreamResp.headers.get(h);
    if (v) respHeaders.set(h, v);
  }
  respHeaders.set('X-BFF-Gateway', 'open-creative-lab');
  if (matchedPresetId) respHeaders.set('X-H3-KB-Preset', matchedPresetId);

  return new Response(upstreamResp.body, {
    status: upstreamResp.status,
    statusText: upstreamResp.statusText,
    headers: respHeaders,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/v1/')) {
      return proxyModelBRequest(request, env, url.pathname.slice('/api/v1/'.length));
    }
    if (url.pathname === '/api/chat/completions') {
      return proxyModelBRequest(request, env, 'chat/completions');
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
