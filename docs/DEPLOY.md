# Deploying Nullwave

Two routes. The first gives you the preset composer endpoint; the second is a
sixty-second fallback that still gives you a complete working player.

**The player is a complete application as static files alone.** The Worker
adds exactly one thing — `POST /api/preset` — and the client falls back to the
in-browser deterministic composer when it is absent. Nothing is broken by
choosing route 2.

---

## Route 1 — Cloudflare Workers (recommended)

Gives you: the static site, `/api/preset`, and `/api/health`. Free tier is
enough. `wrangler` is already a devDependency; there is nothing to install.

### 1. Log in

```bash
npx wrangler login
```

A browser opens. Authorise. If the machine has no browser, use
`npx wrangler login --browser false` and paste the URL somewhere that does.

### 2. Deploy

```bash
npm run deploy
```

That is `npm run build && wrangler deploy` — it typechecks both tsconfigs,
builds to `dist/`, and uploads the Worker with `dist/` as its asset directory.

You get a URL like `https://nullwave.<your-subdomain>.workers.dev`.

### 3. Verify, before you put the URL anywhere

```bash
curl https://nullwave.<your-subdomain>.workers.dev/api/health
```

Expect:

```json
{"ok":true,"composer":"workers-ai"}
```

`composer` tells you which path is live without your having to guess:

| Value | Meaning |
|---|---|
| `anthropic` | `ANTHROPIC_API_KEY` is set — best quality |
| `workers-ai` | no key, but the account has Workers AI |
| `deterministic` | neither — the in-browser generator. **Still correct.** |

Then open the URL in a **logged-out incognito window** and check:

- the tour starts on its own
- the visualiser is moving
- drag a `.wsz` onto the window — it loads
- type a phrase into the composer — a preset comes back

### 4. Optional — use Claude for the composer

Only improves composed-preset quality. Skip it and everything still works.

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

Paste the key at the prompt. It is stored by Cloudflare and never enters the
repository or the client bundle. Re-check `/api/health` — it should now say
`anthropic`.

**Do not** put the key in `wrangler.jsonc`, in `.dev.vars` committed to git,
or anywhere in `src/`. The client never sees it; only the Worker does.

### 5. Optional — a custom domain

Cloudflare dashboard → Workers & Pages → `nullwave` → Settings → Domains &
Routes → Add custom domain. The domain must already be on your Cloudflare
account.

---

## Route 2 — static hosting (no Worker)

Works on GitHub Pages, Netlify, Vercel, Cloudflare Pages, or any static host.
`vite.config.ts` sets `base: './'`, so relative asset paths work even under a
subpath like `user.github.io/nullwave/`.

You lose `/api/preset`. The composer silently uses the in-browser
deterministic generator instead, which is property-tested to emit a preset
that parses with zero warnings for any prompt. It is a supported mode, not a
degradation.

### GitHub Pages

```bash
npm run build
npx gh-pages -d dist        # or commit dist/ to a gh-pages branch by hand
```

Then: repository Settings → Pages → Source: `gh-pages` branch, root.

### Netlify / Vercel / Cloudflare Pages

Connect the repository and set:

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Node version:** 20 or newer

---

## Why not Render, Heroku, or a container host

The free tiers on those sleep after inactivity and cold-start in roughly
30–60 seconds. A judge opening the link gets a spinner, and there is no second
chance at a first impression. This site is static assets plus one edge
function; it belongs on an edge or static host, where it is served instantly
and for nothing.

---

## Pre-submission checklist

- [ ] URL opens in a **logged-out incognito window**
- [ ] `/api/health` returns `ok: true` (route 1 only)
- [ ] The tour starts by itself, with no interaction
- [ ] A `.wsz` dropped on the window loads
- [ ] A `.milk` file dropped on the page runs
- [ ] The composer returns a preset
- [ ] Repository is **public**
- [ ] `LICENSE` is detected and shown in the GitHub About panel
- [ ] `/.kiro` is present on the default branch and not in `.gitignore`
- [ ] No API key appears anywhere in the repository or the client bundle

---

## Rollback

```bash
npx wrangler deployments list
npx wrangler rollback [deployment-id]
```
