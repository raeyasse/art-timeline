# SPEC-00 — Findings: AIC images as Three.js textures

- **Date:** 2026-12-08
- **Three.js version:** 0.187.0 (`https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js`, `three/addons/` from the matching `examples/jsm/` path — same URLs as `index.html`'s import map)
- **Browser:** Chrome (via Claude in Chrome, Windows), served from `http://localhost:5174/spike/spike.html` with `npx --yes serve@14 -l 5174 .`

## Exact URLs used

- **Search (Renaissance, copied verbatim from `v1.0-2d-timeline:scripts/artTimeline.js` `CENTURIES[0].url`):**
  `https://api.artic.edu/api/v1/artworks/search?params=%7B%22query%22%3A%7B%22range%22%3A%7B%22date_start%22%3A%7B%22gte%22%3A1400%2C%22lte%22%3A1499%7D%7D%7D%7D&fields=id,title,date_start,artist_title,image_id&limit=20`
- **IIIF pattern (copied verbatim from the `IIIF` helper in the same file):**
  `` `https://www.artic.edu/iiif/2/${imageId}/full/${size}/0/default.jpg` ``, with `size = "400,"`
- **First result with an `image_id`:** "Saint George and the Dragon" (id 15468), `image_id = 8a0e4ac9-43ea-bc3e-884b-ee27f8a10501`
- **Resulting IIIF URL:** `https://www.artic.edu/iiif/2/8a0e4ac9-43ea-bc3e-884b-ee27f8a10501/full/400,/0/default.jpg`

## What happened

Both requests — the search JSON call and the IIIF image call — **failed from the page at `http://localhost:5174`**, reported by Chrome's network inspector as:

```
net::ERR_FAILED, CORS (MissingAllowOriginHeader)
```

This reproduced consistently across reloads (4 separate attempts), and for every way the image was requested from the page: `TextureLoader` (with `crossOrigin = "anonymous"`), a plain `fetch()`, and even a plain `<img>` element with **no** `crossOrigin` attribute set (which does not require CORS at all — if the browser can't even complete that request, the problem is not CORS semantics, it's the request not completing).

To isolate the cause, the same URLs were checked three other ways:

1. **`curl` with an explicit `Origin: http://localhost:5174` header** (from the agent's own network path, not the browser's machine) — got back a normal `200 OK` with `access-control-allow-origin: *` on **both** the search endpoint and the IIIF endpoint.
2. **Top-level navigation in the same Chrome instance** to the search URL — loaded the JSON body fine.
3. **Top-level navigation in the same Chrome instance** to the IIIF URL — rendered the painting image fine (400×641).

So the AIC origin itself serves `Access-Control-Allow-Origin: *` and is otherwise reachable; the failure is specific to **sub-resource requests issued by that Chrome instance from a page origin** (`http://localhost:5174`), including requests that don't even need CORS. This points to something in that machine's network path (proxy, extension, or security software) interfering with cross-origin sub-resource fetches rather than a CORS policy gap on AIC's side. It was not possible to get further diagnostic detail than the network panel reports with the tools available in this session.

## Response headers observed

| Request | Via | `Access-Control-Allow-Origin` |
|---|---|---|
| Search API | `curl -H "Origin: http://localhost:5174"` | `*` (present) |
| IIIF image | `curl -H "Origin: http://localhost:5174"` | `*` (present) |
| Search API | Chrome, `fetch()` from `localhost:5174` page | **Not observed — request failed before a response was recorded** (`net::ERR_FAILED, CORS (MissingAllowOriginHeader)`) |
| IIIF image | Chrome, `TextureLoader` / `fetch()` / plain `<img>` from `localhost:5174` page | **Not observed — same failure** |

## Acceptance criteria results

- **AC1 — Texture renders with no CORS/tainted error:** ❌ in this environment. The texture never loaded; `TextureLoader`'s error callback fired with a network-level failure before any image data reached Three.js. (Spec asks for Chrome **and** Firefox; only Chrome was available in this session — Firefox check is a manual follow-up for the owner, see below.)
- **AC2 — Aspect ratio matches the painting:** Not reached — no texture loaded, so `texture.image.width/height` was never available to size the plane.
- **AC3 — Response headers recorded:** ✅ recorded above, including the environment-dependent discrepancy.
- **AC4 — Decision written:** see below.

## Decision

**Fall back to CSS3DRenderer** (serving `<img>` elements rather than WebGL textures), *pending the owner reproducing this on a clean machine/browser*.

**Reason:** every attempt to load the AIC image as a page sub-resource failed in this session's Chrome instance, including a plain `<img>` with no `crossOrigin` set — i.e. a request that doesn't invoke CORS at all. Since `curl` and top-level navigation both show the AIC origin is reachable and already sends `Access-Control-Allow-Origin: *`, this looks like an environment-specific network interference rather than a server-side CORS gap. However, the spike's job is to prove the texture path works *in practice*, and in the one browser available to this spike it did not. Given that a CSS3DRenderer fallback only needs `<img src="...">` to work (not a WebGL texture read), and plain `<img>` also failed here, **this finding should be treated as inconclusive rather than a confirmed CORS block** — see manual follow-up below.

### Manual follow-up for the owner (MT)
- MT-00a: Re-run `spike/spike.html` on port 5174 from a different machine/network (and in Firefox, per AC1) to confirm whether the `net::ERR_FAILED` reproduces outside this session's environment.
- MT-00b: If it does **not** reproduce elsewhere, the decision above should flip to "Proceed with WebGL textures" — the headers confirmed by `curl` (`Access-Control-Allow-Origin: *`) support that WebGL textures should work from a normal browser/network.

## Screenshot
`screenshots/04-implementation/00-spike-result.png` — final page state showing the console log (`Fetching: ...` / `FETCH ERROR: Failed to fetch`).
