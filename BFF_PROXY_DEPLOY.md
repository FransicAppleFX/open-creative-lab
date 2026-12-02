# Open Creative Lab — Model B v6.1 BFF Reverse Proxy

This BFF layer makes `open-creative-lab` the **sole public entry point** for both OpenAI Chat Completions clients and UE 5.7 / 5090 thin clients, keeping the upstream Mac/5090 Cloudflare Tunnel domain and master API key completely hidden server-side.

## Public Routes (Visible to End Users)

| Method | Public Path | Upstream Target (Hidden) | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | `${MODEL_B_UPSTREAM}/health` | Health check |
| `GET` | `/api/v1/models` | `${MODEL_B_UPSTREAM}/v1/models` | OpenAI model list (`model-b-v61-vision`) |
| `POST` | `/api/v1/chat/completions` | `${MODEL_B_UPSTREAM}/v1/chat/completions` | OpenAI Chat Completions (text + vision + SSE streaming) |
| `POST` | `/api/v1/generate_v61` | `${MODEL_B_UPSTREAM}/v1/generate_v61` | UE 5.7 / 5090 binary NPZ cinematography generation |
| `POST` | `/api/v1/export_camera_fbx` | `${MODEL_B_UPSTREAM}/v1/export_camera_fbx` | 24fps Animated Camera `.fbx` export |

## Cloudflare Workers + Static Assets Deployment

```bash
# 1. Build static site (dist/)
npm run check && npm run build

# 2. Configure hidden upstream secrets (never committed to git)
npx wrangler secret put MODEL_B_UPSTREAM   # e.g. https://cam-api.fransicfx.ccwu.cc
npx wrangler secret put MODEL_B_API_KEY    # your mb61_... master key
# Optional: set a separate client-facing token for public users
# npx wrangler secret put BFF_CLIENT_TOKEN

# 3. Deploy static site + /api/v1/* BFF proxy together under one domain
npx wrangler deploy
```

> Also compatible with **Cloudflare Pages** via `functions/api/v1/[[path]].js` (set the same `MODEL_B_UPSTREAM` and `MODEL_B_API_KEY` environment secrets in Pages Settings).

## Local End-to-End Preview with BFF Proxy

```bash
MODEL_B_UPSTREAM=http://127.0.0.1:8010 \
MODEL_B_API_KEY="$(cat ~/.modelb_v61_api_key)" \
npm run preview
```

Then point any OpenAI client to:
- **Base URL**: `http://127.0.0.1:4173/api/v1` (or `https://<your-open-creative-lab-domain>/api/v1` in production)
- **API Format**: `Chat Completions (/chat/completions)`
- **Model**: `model-b-v61-vision`
