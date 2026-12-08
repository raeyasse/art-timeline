# Security

The app is static and client-only: no accounts, no secrets, no user data stored server-side. The realistic risks are untrusted third-party data, third-party code, and resource abuse.

## 1. Threat model

| Asset / surface | Threat | Mitigation |
|---|---|---|
| DOM (info panel, HUD) | **XSS** via API strings inserted with `innerHTML` | All API text goes through `textContent` or `escapeHTML`. Rich HTML (artist `description`) is reduced to plain text. Rule enforced in `CLAUDE.md` and in review. |
| Third-party scripts (CDN) | Compromised or changed library | Pin exact versions in the import map; never use `@latest`. Subresource Integrity is not supported by import maps for modules, so pinning is the control. |
| AIC API | Abuse / rate-limit ban | Lazy per-room fetch, session cache, max 20 results per request, no polling. |
| Images (WebGL textures) | Tainted canvas / CORS misuse | Load with `crossOrigin = "anonymous"`; only from `www.artic.edu/iiif`. |
| Repository | Leaked secrets | None needed (AIC API is keyless). `.gitignore` for `.env`, OS files. |
| Pointer lock / fullscreen | User confused/trapped | Always-visible "Esc to release" hint; never re-lock without a click. |

## 2. Known issue found in v1 (BUG-01) — resolved by removal

`scripts/artTimeline.js` (artist view) inserts `artist.description` from the AIC API into the page **without escaping**:

```js
<div class="artist-desc">${artist.description || "No description available."}</div>
```

Every other field in that file is wrapped in `escapeHTML()`. The description field contains HTML from AIC, which is why it was left raw — but it is still untrusted input. If AIC data were ever compromised or contained a crafted string, it would run script on our page.

**Resolution:** the artist view is removed with the 2D timeline (ADR-007, SPEC-04a), so this code no longer ships. If the artist biography is brought into the gallery later, it must be converted to plain text (parse with `DOMParser`, take `textContent`) and inserted with `textContent`, never `innerHTML`. The gallery's own info panel uses `textContent` only (checked in review and by MT-15).

## 3. Content Security Policy (meta tag on `index.html`)

```
default-src 'self';
script-src 'self' https://cdn.jsdelivr.net 'sha256-/neONZNSzp6tDn0DeJDcFsXd9UFJ1+WL9YDmzBCOsTE=';
connect-src https://api.artic.edu https://www.artic.edu;
img-src 'self' data: blob: https://www.artic.edu;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
media-src 'self';
font-src 'self' https://fonts.gstatic.com;
```
Added in SPEC-04b (owner-approved):
- **Import map hash.** The import map is an inline script, so `script-src` allows it by its SHA-256 hash. The map is kept on one line in `index.html` (no whitespace or newlines inside `<script type="importmap">…</script>`) so the hashed bytes are identical on every machine regardless of CRLF/LF checkout. **If you edit that line, recompute the hash** (SHA-256 of the exact text between the tags, base64) and update both `index.html` and this section.
- **Google Fonts.** `styles/default.css` imports Jost and Cormorant Garamond from Google Fonts: the stylesheet from `https://fonts.googleapis.com` (`style-src`) and the font files from `https://fonts.gstatic.com` (`font-src`).

## 4. Rules for AI-generated code (also in `CLAUDE.md`)
1. Never use `innerHTML` with API data. Use `textContent` or `escapeHTML`.
2. No new third-party dependency without an ADR.
3. No `eval`, `new Function`, or string `setTimeout`.
4. All network calls go through `core/aic-api.js`.
5. Reviewer (GPT Sol 6.2) checks every diff against this list.

## 5. Licensing & attribution
- Artwork data and images: Art Institute of Chicago; public-domain images are CC0. Each info panel credits "Art Institute of Chicago". Images not marked public domain are shown at small size for educational, non-commercial use.
- `videos/grass.mp4`: created by the author in Adobe After Effects.
- `audio/ambient.mp3`: generated with Suno AI.
- `fonts/tomarik-introvert.ttf`, `images/hero.jpg`: source/license to be confirmed by owner.
