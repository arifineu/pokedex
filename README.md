# Pokédex: BFF + React (Vite SSR)
 
A Pokédex built on one Node.js server that does two jobs:
 
- **BFF** at `/api/*`: aggregates, trims, and caches data from the public [PokéAPI](https://pokeapi.co), and serves official artwork as resized WebP.
- **Renderer**: serves a React 19 app. `/` and `/pokemon/:name` are server-rendered (SSR + hydration). `/search` and `/team` are client-rendered (CSR).
SSR uses **Vite's built-in SSR** (`ssrLoadModule` in dev, `vite build --ssr` in production) with Express. No meta-framework.
 
```
Browser ──► Node server (Express)
            ├─ /api/*                 → BFF ──► PokéAPI + sprite PNG (GitHub)
            ├─ /, /pokemon/:name      → SSR (render on server, hydrate)
            └─ /search, /team         → CSR (HTML shell, fetch in browser)
```
 
## Getting started
 
Requirements: **Node.js 20+**, npm.
 
```bash
git clone <repo-url> pokedex && cd pokedex
npm ci
 
npm run dev      # dev server with HMR → http://localhost:3000
npm run build    # client bundle + SSR bundle + server bundle → dist/
npm start        # production server (run build first)
npm test         # unit + integration + render-mode tests (offline, upstream mocked)
```
 
Environment variables (all optional):
 
| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `PUBLIC_URL` | `http://localhost:3000` | Base for absolute `og:url` |
| `POKEAPI_BASE` | `https://pokeapi.co/api/v2` | Upstream base URL |
 
## Routes and render modes
 
| Route | Mode | Data source | Why this mode |
|---|---|---|---|
| `/` | **SSR** | `GET /api/pokemon` | Landing page and the most visited one. Content is identical for every user, so the HTML can be cached at the CDN. SSR gives a fast first paint (good LCP on slow 4G) and full content for search engines. |
| `/pokemon/:name` | **SSR** | `GET /api/pokemon/:idOrName` | Shareable and indexable. `<title>` and Open Graph tags have to be in the initial HTML, because link-preview crawlers (WhatsApp, Telegram, Facebook) don't run JavaScript. Unknown names need a real HTTP 404, which only the server can send. |
| `/search` | **CSR** | `GET /api/search` | Highly interactive (results change on every keystroke), results are personal to the query, and there's little SEO value. Server-rendering every query would multiply cache keys for no benefit. The server sends one cacheable shell. |
| `/team` | **CSR** | `GET /api/pokemon/batch` | The data lives in `localStorage`, which the server can't read. SSR would render an empty team and then cause a mismatch or flash. |
 
How the modes are enforced:
 
- The root element carries the mode: `<div id="root" data-render-mode="ssr|csr">`. The client entry calls `hydrateRoot` for `ssr` and `createRoot` for `csr`.
- **SSR:** the server runs the route's loader **in-process** (it calls the BFF services directly, not over HTTP), renders with `renderToString`, and embeds the loader result as `window.__INITIAL_DATA__` (escaped against `</script>` injection). The client consumes that data once during hydration, so there's no refetch and no mismatch. Later client-side navigations fetch from `/api/*`.
- **CSR:** the server returns the template with an empty root and calls no services. The pages have explicit loading, error (with retry), and empty states.
- Values that differ between server and browser (team membership from `localStorage`) are read via `useSyncExternalStore` with a server snapshot of "empty team", so the SSR detail page hydrates cleanly.
- `/pokemon/<unknown>` is rendered on the server with **status 404**.
## BFF API
 
All errors share one shape:
 
```json
{ "error": { "code": "POKEMON_NOT_FOUND", "message": "Pokémon 'pikachuu' tidak ditemukan" } }
```
 
| Status | `code` | When |
|---|---|---|
| 400 | `INVALID_PARAMETER` | Parameter out of range or malformed |
| 404 | `POKEMON_NOT_FOUND` | Pokémon doesn't exist upstream |
| 502 | `UPSTREAM_ERROR` | Upstream returned 5xx or the network failed |
| 504 | `UPSTREAM_TIMEOUT` | Upstream didn't respond within 5 s |
 
| Endpoint | Description | `Cache-Control` |
|---|---|---|
| `GET /api/pokemon?limit=20&offset=0` | Paginated list with types (`limit` 1–50, `offset` ≥ 0) | `public, max-age=60, s-maxage=3600` |
| `GET /api/pokemon/:idOrName` | Detail merged from `pokemon` + `pokemon-species` + `evolution-chain` | `public, max-age=300, s-maxage=86400` |
| `GET /api/pokemon/batch?ids=1,4,7` | 1–6 Pokémon; unknown ids go to `notFound` without failing the request | `public, max-age=300, s-maxage=86400` |
| `GET /api/search?q=bulba&limit=10` | Name search (`q` ≥ 2 chars, `limit` 1–20). Prefix matches first, then substring matches | `public, max-age=60, s-maxage=3600` |
| `GET /api/images/pokemon/:id?w=200` | Official artwork resized to WebP; `w` ∈ {96, 200, 475} | `public, max-age=31536000, immutable` |
 
Detail transforms: height dm → m, weight hg → kg, English flavour text with `\n`/`\f`/soft hyphens cleaned, and the evolution chain flattened breadth-first including branches (Eevee → 9 entries).
 
## Caching decisions
 
Caching happens at three layers: in-process BFF cache → CDN → browser.
 
**1. BFF in-memory cache (`lru-cache` with TTL)**
 
| Data | TTL | Reasoning |
|---|---|---|
| Raw `/pokemon/{id}` | 1 h | Shared by list, detail, and batch. One upstream call serves all three. |
| Species, evolution chain | 24 h | Practically static data. |
| List pages | 1 h | `count` may change when new Pokémon are added, so keep it fresher. |
| Search name index (~1,300 names) | 24 h | One ~100 KB fetch per day lets the BFF do search locally, since PokéAPI has no search endpoint. |
| Processed WebP images | LRU, ~50 MB, no TTL | Artwork never changes. Bounded by size, not time. The source PNG is fetched once per id and reused for all three widths. |
 
- **In-flight deduplication:** the cache stores the *Promise*, not the resolved value. So 100 concurrent requests for `pikachu` on a cold cache share one upstream call. Failed promises are evicted immediately, so errors are never cached.
- Keys are normalised (lowercase names, a name → id alias), so `/api/pokemon/Pikachu` and `/api/pokemon/25` hit the same entry.
- Fan-out (list types, batch) is limited to **5 parallel upstream requests**. Every upstream call has a **5 s timeout**.
**2. HTTP / CDN**
 
- API responses use `max-age` (browser) + `s-maxage` (CDN), with the CDN TTL much longer than the browser TTL. The CDN absorbs traffic, and a purge there takes effect quickly for users.
- Error responses are `no-store`, so a temporary upstream failure never gets pinned in the CDN.
- SSR HTML: `public, s-maxage=300, stale-while-revalidate=600`. The CDN serves cached HTML for 5 minutes, then serves stale HTML while refreshing in the background. Users never wait on origin, and origin sees roughly one request per page per edge every 5 minutes. HTML has no per-user content, which is exactly why the personal parts (team) are client-side.
- The CSR shell is identical for all users and is cached the same way.
**3. Static assets**
 
- Vite emits content-hashed filenames, served with `public, max-age=31536000, immutable`. A new deploy produces new filenames, so cache invalidation is automatic.
- Compression (gzip/Brotli) is applied to HTML/CSS/JS/JSON only, not to images, which are already compressed.
## Styling
 
The UI uses **Tailwind CSS v4** (`@tailwindcss/vite`), configured in CSS (no `tailwind.config.js`). All design tokens (pastel palette, 18 type colours, display font) live in one `@theme` block in `src/styles/main.css`.
 
- **No SSR/hydration impact.** Tailwind runs only at build time and outputs one static, content-hashed CSS file, cached for a year like the other assets. Only classes actually used in the code end up in it.
- **Stylesheet linked in `index.html`, not imported from the client entry.** CSS imported from JS is injected only after the JS loads in Vite dev, which would flash unstyled HTML on SSR pages. A `<link>` in the template is processed by Vite in dev and rewritten to the hashed file in production.
- **No class names built from strings.** Tailwind only finds classes written out in full, so type colours use a lookup map of full class names, or a CSS variable with one static class (`bg-(--type)`).
- **Readability: components first, `@apply` sparingly.**
  - Reuse comes from React components (`PokemonCard`, `TypeBadge`, `Skeleton`).
  - `@apply` is used only for a few small primitives shared across components (`.badge`, `.skeleton`, `.btn-pill`), in `@layer components` so utilities can still override them.
  - Overusing `@apply` would turn Tailwind back into regular CSS and make the stylesheet bigger, since every `@apply` copies the CSS rules.
- **`@utility` for custom CSS** Tailwind doesn't have, such as the scroll-driven `fade-in-up` animation. It then works with variants (`motion-safe:fade-in-up`).
- **Motion respects user settings.** Every animation is behind `motion-safe:`, so users with reduced motion get a static UI.
## Images
 
- List and search images are lazy-loaded with explicit `width`/`height` (no layout shift). The detail hero uses `fetchpriority="high"` and is not lazy-loaded, because it's the LCP element.
- All images are served as WebP via the BFF. The exception is `og:image`, which points to the **absolute PNG** on GitHub, because several chat apps' link-preview crawlers don't support WebP.
## Testing
 
```bash
npm test
```
 
Upstream is mocked with **msw** using recorded fixtures. Unhandled requests fail the test, so the suite never touches the network.
 
- **Unit:** unit conversion, description cleanup, evolution flattening (linear and branching Eevee).
- **Integration (BFF):** 200 / 400 / 404 / 502 / 504 per endpoint, `Cache-Control` headers, batch `notFound`, and concurrent-request deduplication (upstream called once).
- **Render mode:** `/pokemon/pikachu` contains `data-render-mode="ssr"` and `pikachu`; `/search?q=pika` contains `data-render-mode="csr"` and no results; unknown Pokémon returns HTTP 404.
## Project structure
 
```
server/            Express app, SSR handler, BFF routes and services
  services/        upstream client, cache, pokemon logic, image pipeline, pure transforms
src/               React app
  entry-server.tsx render(url) → { status, html, head, data }
  entry-client.tsx hydrateRoot / createRoot by data-render-mode
  routes.ts        single route table (path, mode, loader, head)
  pages/           Home, Detail, Search, Team, NotFound
shared/            DTO types used by server and client
tests/             fixtures + msw handlers
```
 
## Trade-offs
 
- **`renderToString` instead of streaming.** Simpler, and the full HTML is cacheable as one unit at the CDN. Streaming (`renderToPipeableStream`) would improve TTFB on cache misses, but the data is fetched before rendering anyway, and most requests are CDN hits.
- **In-memory cache per process.** Zero infrastructure and very fast, but it isn't shared across instances and is lost on restart. With several instances, I'd move it to Redis, or rely more on the CDN.
- **Images resized on the fly, cached in memory.** Fine for ~1,300 Pokémon × 3 widths. In production I'd pre-generate the images at build or deploy time, or put them in object storage, so a cold start or CDN purge can't trigger a burst of `sharp` work.
- **Search index loaded in memory.** Fast and simple for ~1,300 names. It doesn't scale to large datasets and doesn't do fuzzy matching.
- **Detail fetches three upstream endpoints in sequence** (each depends on the previous one). The cold-cache latency is the sum of the three. Mitigated by long TTLs and cache warming.
- **Team stored in `localStorage`.** No backend or auth needed, but it doesn't sync across devices.
- **Tailwind instead of plain CSS / CSS modules.** It's faster to build with and keeps spacing, colours and states consistent through one theme. The cost is long class lists in markup, which I handle with components and a few `@apply` primitives. It also adds a build-time dependency.
- **Scroll fade-in via CSS scroll-driven animations instead of JS.** No JS cost, no hydration risk, and it never hides content on its own. Browsers without support (currently Firefox by default) just show the cards without the animation.
## Not done yet / future work
 
> Update this list to match the final state of the repo before submitting.
 
- No E2E browser tests (Playwright) for hydration warnings and client navigation; checked manually.
- No rate limiting on `/api/*` (see below).
- No persistent or shared cache (Redis).
- No AVIF variant or `srcset` for multiple densities.
- No i18n; all UI text is English.
- Accessibility checked manually only (no axe in CI).
## Preparing for high traffic
 
For a spike like an announcement (hundreds of thousands of users in minutes), the goal is that almost no request reaches the Node process. I'd put a CDN in front of everything and rely on the headers above:
 
- Hashed assets and images are cached for a year.
- API and HTML are cached at the edge via `s-maxage`. `stale-while-revalidate` means an expiring entry never sends a burst of users to origin at the same moment.
- Before the event, I'd run a **cache-warming** script that requests `/`, the first few list pages, popular detail pages, their images, and the search index through the CDN, so both the edge and the BFF's in-memory cache start hot.
- Behind the CDN, in-flight dedup and the 5-request fan-out limit protect PokéAPI from our own traffic, and the 5 s timeout plus explicit 502/504 errors keep slow upstream calls from piling up.
- Finally, I'd add **rate limiting** per IP on `/api/*` (stricter on `/api/search` and image widths, which are the most expensive), at the CDN/WAF or with middleware. I'd also run several instances behind a load balancer, with a health check and a shared cache once there's more than one instance.
 