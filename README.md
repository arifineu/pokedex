# Pokédex: BFF + React (Vite SSR)

<p align="center">
  <img src="docs/pokedex.gif" alt="Pokédex walkthrough: the home grid and pagination, detail pages with forms and the evolution chain, search, and the team page" width="800">
</p>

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
git clone https://github.com/arifineu/pokedex pokedex && cd pokedex
npm ci

npm run dev        # dev server with HMR → http://localhost:3000
npm run build      # client bundle + SSR bundle + server bundle → dist/
npm start          # production server (run build first)
npm test           # all tests, offline (upstream mocked)
npm run typecheck
npm run lint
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

- One route table (`src/routes.ts`) holds each route's path, mode, loader, head tags and skeleton. The server and the client both read it, so the SSR/CSR decision exists in one place only.
- The root element carries the mode: `<div id="root" data-render-mode="ssr|csr">`. The client entry calls `hydrateRoot` for `ssr` and `createRoot` for `csr`.
- **SSR:** the server runs the route's loader **in-process** (it calls the BFF services directly, not over HTTP), renders with `renderToString`, and embeds the loader result as `window.__INITIAL_DATA__` (escaped against `</script>` injection). The client consumes that data once during hydration, so there's no refetch and no mismatch. Later client-side navigations fetch from `/api/*`. The current page stays on screen (with `aria-busy`) until the next page's data arrives. The skeleton appears only if loading takes longer than 300 ms, so fast connections never see a skeleton flash. Recently loaded pages (up to 20, for 5 minutes) reopen instantly. The page scrolls to the top when the new page appears, not on click.
- **CSR:** the server returns the template with an empty root and calls no services. The pages have explicit loading (skeleton), error (with retry), and empty states.
- Values that differ between server and browser are kept out of the first render:
  - Team membership comes from `localStorage` via `useSyncExternalStore`, with a server snapshot of "empty team".
  - The detail page's "Back to Pokédex" link starts as `/`, and switches to the last list page from `sessionStorage` after mount.
  - Numbers are formatted with a fixed `en-US` locale.
- `/pokemon/<unknown>` (and any unknown path) is rendered on the server with **status 404** and `Cache-Control: public, max-age=0, s-maxage=60`.
- If the upstream fails while rendering an SSR page, the server renders an error page with **502/504** and `Cache-Control: no-store`. It hydrates into the same state, with a working "Try again" button.

## BFF API

All errors share one shape:

```json
{ "error": { "code": "POKEMON_NOT_FOUND", "message": "Pokémon 'pikachuu' not found" } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `INVALID_PARAMETER` | Parameter out of range or malformed |
| 404 | `POKEMON_NOT_FOUND` | Pokémon doesn't exist upstream |
| 502 | `UPSTREAM_ERROR` | Upstream returned 5xx or the network failed |
| 504 | `UPSTREAM_TIMEOUT` | Upstream didn't respond within 5 s |
| 404 | `NOT_FOUND` | Unknown `/api/*` route (not in the task contract) |
| 500 | `INTERNAL_ERROR` | Unexpected bug; details are logged, not returned (not in the task contract) |

| Endpoint | Description | `Cache-Control` |
|---|---|---|
| `GET /api/pokemon?limit=20&offset=0` | Paginated list with types (`limit` 1–50, `offset` ≥ 0) | `public, max-age=60, s-maxage=3600` |
| `GET /api/pokemon/:idOrName` | Detail merged from `pokemon` + `pokemon-species` + `evolution-chain` | `public, max-age=300, s-maxage=86400` |
| `GET /api/pokemon/batch?ids=1,4,7` | 1–6 Pokémon; unknown ids go to `notFound` without failing the request | `public, max-age=300, s-maxage=86400` |
| `GET /api/search?q=bulba&limit=10` | Name search (`q` ≥ 2 chars, `limit` 1–20). Prefix matches first, then substring matches | `public, max-age=60, s-maxage=3600` |
| `GET /api/images/pokemon/:id?w=200` | Official artwork resized to WebP; `w` ∈ {96, 200, 475} | `public, max-age=31536000, immutable` |

Detail transforms:
- height dm → m and weight hg → kg, without float noise
- English flavour text with `\n`/`\f`/soft hyphens cleaned
- the evolution chain flattened breadth-first, including branches (Eevee → 9 entries)
- an additive `sprites` field for the Front/Back toggle: animated Pokémon Showdown GIFs (`frontAnimated`, `backAnimated`) with a static 96 px PNG fallback (`front`, `back`). All four are absolute GitHub URLs and may be `null` (many Gen 9 Pokémon have no Showdown GIFs).
- an additive `varieties` field (`{ id, name, label }[]`) for the detail page's **Style** section: every form of the species (default, Mega, Gigantamax, regional and special forms) from `species.varieties`, the current one included and marked active on the page. A species with a single form has just itself, and the page then says "This Pokémon does not have different form." Labels are built from the form name ("venusaur-mega" → "Mega Venusaur").
- an additive `neighbors: { prev, next }` field (`{ id, name }` or `null`) for the detail page's ← → buttons, taken from the cached name index (fetched in parallel with the species, and shared with search). Neighbours stay in the same group: the National Dex (#1–1025) or alternate forms (#10001+), so #1025 has no "next" instead of jumping to a mega form.

All contract fields are unchanged.

Integer parameters must be plain decimal digits: `1e1`, `0x10`, `1.5` and empty values are rejected with 400, not silently coerced.

## Caching decisions

Caching happens at three layers: in-process BFF cache → CDN → browser.

**1. BFF in-memory cache (`lru-cache` with TTL)**

| Data | TTL | Reasoning |
|---|---|---|
| Raw `/pokemon/{id}` | 1 h | Shared by list, detail, and batch. One upstream call serves all three. |
| Species, evolution chain | 24 h | Practically static data. |
| List pages | 1 h | `count` may change when new Pokémon are added, so keep it fresher. |
| Search name index (~1,300 names) | 24 h | One ~100 KB fetch per day lets the BFF do search locally, since PokéAPI has no search endpoint. |
| Processed WebP images | LRU, ~50 MB, no TTL | Artwork never changes. Bounded by size, not time. |
| Source artwork PNG | 1 h, ~30 MB | Fetched once per id and reused for all three widths. |

- **In-flight deduplication:** the cache stores the *Promise*, not the resolved value. So 100 concurrent requests for `pikachu` on a cold cache share one upstream call. Failed promises are evicted immediately, so errors are never cached.
- Keys are normalised (lowercase names, a name → id alias), so `/api/pokemon/Pikachu` and `/api/pokemon/25` hit the same entry.
- Upstream responses are **slimmed before caching** (only the fields we use). A raw `/pokemon` response is ~300 KB because of `moves`; the cached entry is under 1 KB.
- Fan-out (list types, batch) is limited to **5 parallel upstream requests**. Every upstream call has a **5 s timeout**.

**2. HTTP / CDN**

- API responses use `max-age` (browser) + `s-maxage` (CDN), with the CDN TTL much longer than the browser TTL. The CDN absorbs traffic, and a purge there takes effect quickly for users.
- Error responses are `no-store`, so a temporary upstream failure never gets pinned in the CDN.
- SSR HTML: `public, s-maxage=300, stale-while-revalidate=600`. The CDN serves cached HTML for 5 minutes, then serves stale HTML while refreshing in the background. Users never wait on origin, and origin sees roughly one request per page per edge every 5 minutes. HTML has no per-user content, which is exactly why the personal parts (team) are client-side.
- The CSR shell is identical for all users and is cached the same way.

**3. Static assets**

- Vite emits content-hashed filenames (JS, CSS and the self-hosted font files), served with `public, max-age=31536000, immutable`. A new deploy produces new filenames, so cache invalidation is automatic. `dist/client/index.html` is the SSR template and is never served as a static file.
- Compression (gzip) is applied to HTML/CSS/JS/JSON only, not to images, which are already compressed.

## Styling

The UI uses **Tailwind CSS v4** (`@tailwindcss/vite`), configured in CSS (no `tailwind.config.js`). All design tokens live in one `@theme` block in `src/styles/main.css`: the pastel palette, 18 type colours, shadows, and the display font (Fredoka, self-hosted via `@fontsource`, `font-display: swap`).

- **No SSR/hydration impact.** Tailwind runs only at build time and outputs one static, content-hashed CSS file, cached for a year like the other assets. Only classes actually used in the code end up in it.
- **Tailwind only scans `src/` (minus tests).** By default it scans the whole project, so class names mentioned in docs or test files were generating dead CSS, including animations not gated by reduced motion. `@import "tailwindcss" source("../")` plus `@source not "../__tests__"` fixes that.
- **Stylesheet linked in `index.html`, not imported from the client entry.** CSS imported from JS is injected only after the JS loads in Vite dev, which would flash unstyled HTML on SSR pages. A `<link>` in the template is processed by Vite in dev and rewritten to the hashed file in production.
- **No class names built from strings.** Tailwind only finds classes written out in full, so type colours use a lookup map of full class names (`src/lib/types.ts`).
- **Readability: components first, `@apply` sparingly.**
  - Reuse comes from React components (`PokemonCard`, `TypeBadges`, `CardGrid`, the skeletons).
  - `@apply` is used only for a few small primitives shared across components (`.badge`, `.skeleton`, `.btn-pill`), in `@layer components` so utilities can still override them.
  - Overusing `@apply` would turn Tailwind back into regular CSS and make the stylesheet bigger, since every `@apply` copies the CSS rules.
- **`@utility` for custom CSS** Tailwind doesn't have: the scroll-driven `fade-in-up`, the skeleton `shimmer`, the Poké Ball watermark, and `pixelated` sprites. They then work with variants (`motion-safe:fade-in-up`).
- **Motion respects user settings.** Every animation and transition is behind `motion-safe:`, and only `transform` and `opacity` are animated. With reduced motion, the UI is static and skeletons are plain blocks.
- **Contrast.** Text is always dark ink on light or pastel backgrounds. Every pairing meets WCAG AA (4.5:1), and a test computes this from the `@theme` values.
- **Loading = skeletons, never spinners.** Skeletons reuse the card's own frame, image-box and line-height classes, so swapping in real content causes no layout shift.

## Images

- The home grid uses `srcset` (200w / 475w) with `sizes` matching the 2/3/4-column grid, so cards get bigger images on wide or dense screens. The JSON `image` field and `width`/`height` are unchanged.
- List, search and team images are lazy-loaded with explicit `width`/`height` (no layout shift). The detail hero uses `fetchpriority="high"` and is not lazy-loaded, because it's the LCP element.
- **Artwork loading cue:** while a card or hero image is still downloading, the faint Poké Ball behind it spins (`motion-safe:` only) and shows a little stronger, then settles once the image loads or fails. This is only for images; data loading uses skeletons. The server and the first client render never spin, and after mount the component checks `img.complete`, because an image can finish before hydration and its `load` event is then missed. So hydration can't mismatch, and an already-loaded image never spins. Under reduced motion there's no spin, only the stronger Poké Ball.
- All card and hero images are served as WebP via the BFF. There are two exceptions:
  - `og:image` points to the **absolute PNG** on GitHub, because several chat apps' link-preview crawlers don't support WebP.
  - The detail page's Front/Back toggle shows the animated Showdown GIF (falling back to the 96 px PNG) from GitHub, in a fixed 192×192 box with `image-rendering: pixelated`. The GIF is a `<picture>` `<source>` gated by `(prefers-reduced-motion: no-preference)`, so reduced-motion users get the static PNG and never download the GIF.

## Testing

```bash
npm test     # 320 tests, ~3 s, fully offline
```

Upstream is mocked with **msw** using recorded, trimmed fixtures in `tests/fixtures/` (refresh with `npm run fixtures:record`, the only script that touches the network). A global setup (`tests/setup.ts`) cuts off any request to a non-loopback host and fails the test that made it. In msw v3, `onUnhandledFrame: 'error'` only logs and the request still goes out, so the setup also errors the request itself. `network-guard.test.ts` checks the guard.

- **Unit:**
  - transforms: unit conversion, description cleanup, evolution flattening (linear, branching Eevee, and a stage-order/dedupe case), sprites, and search ranking
  - cache: dedup, no failure caching, TTL, LRU and the byte limit
  - the upstream error mapping
  - the pagination helper
  - `</script>`-safe serialisation and head-tag escaping
- **Integration (BFF, supertest):**
  - 200 / 400 / 404 / 502 / 504 per endpoint, with the exact `Cache-Control` (`no-store` on errors)
  - batch `notFound`, name/id cache sharing, and concurrent requests calling upstream once
  - the 5-way fan-out limit, measured as the peak number of in-flight upstream calls
  - one PNG download for all three image widths
  - the 504 path, using an injected 50 ms timeout in the same code as the 5 s one
- **Render mode** (a real Vite dev server with `ssrLoadModule`):
  - SSR pages contain their data, OG tags with a `.png` `og:image`, the payload, and numbered pagination (`/?page=2` → `aria-current="page"` on 2, a link to `/?page=3`)
  - CSR shells contain no data and make no upstream calls
  - unknown Pokémon return 404, and upstream failures return 502
  - the compiled CSS has no animation outside `prefers-reduced-motion: no-preference`
- **Hydration (jsdom):** renders `/`, `/pokemon/pikachu` and a 404 with `entry-server`, then hydrates like `entry-client` does. The test fails on any React mismatch warning or any client API call. It also checks that a team in `localStorage` and a saved list page apply right after hydration without a mismatch.
- **Components:** HomePage, DetailPage (the Front/Back toggle: GIF `<source>` only when one exists, hidden without any back sprite, Back switches alt/src; back-link upgrade; team button), SearchPage (skeleton while loading, debounce, `?q=` replace, abort), TeamPage, `useTeam`, the cards and skeletons.
- **Accessibility:** axe-core on every page, in jsdom. Colour contrast is excluded there because jsdom can't compute styles; it's checked from the tokens instead.
- **Design rules** are scanned in the source: no class names built from strings, motion only behind `motion-safe:`, transitions on `transform`/`opacity` only, no spinners, and `@apply` only in `main.css`.

**Lighthouse** (v12, mobile preset, production build, warm server cache, run manually):

| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| `/` | 92–95 | 96 | 100 | 100 |
| `/pokemon/pikachu` | 99 | 100 | 100 | 100 |
| `/search?q=pika` | 97 | 100 | 100 | 100 |
| `/team` | 99 | 100 | 100 | 100 |

No console errors on any page, so no hydration errors in real Chrome. The first home run scored 52 on Performance. It had 3 s of blocking time, caused by a `drop-shadow` filter on all 20 card images plus a `backdrop-blur` header, and a 0.17 layout shift, caused by a heading line re-wrapping when the web font loaded. Both were fixed. The remaining home findings are listed under trade-offs.

## Project structure

```
server/            Express app, SSR handler, BFF routes and services
  app.ts           createApp({ dev, ssr }) → { app, close }
  render.ts        dev: Vite middleware + ssrLoadModule; prod: dist/server + static assets
  ssr-api.ts       in-process ApiClient for SSR loaders (no HTTP to self)
  api/             router, zod validation, ApiError + error middleware
  services/        upstream client, cache, pokemon logic, image pipeline, pure transforms
src/               React app
  entry-server.tsx getRenderMode(url), render(url, { api, publicUrl }) → { status, html, head, data, mode }
  entry-client.tsx hydrateRoot / createRoot by data-render-mode
  routes.ts        single route table (path, mode, loader, head, skeleton)
  api/             ApiClient interface + browser implementation
  data/            route data context + read-once window.__INITIAL_DATA__
  components/      SsrRoute, Layout, PokemonCard, CardGrid, skeletons, pagination, sprite toggle, …
  hooks/           useTeam (localStorage), useDebounce, useDocumentTitle
  pages/           Home, Detail, Search, Team, NotFound, Error
  styles/main.css  Tailwind entry: @theme tokens, @layer components, @utility
shared/            DTO types and image URL helpers used by server and client
tests/             fixtures, msw handlers, global network guard
scripts/           fixture recorder
```

## Trade-offs

- **`renderToString` instead of streaming.** Simpler, and the full HTML is cacheable as one unit at the CDN. Streaming (`renderToPipeableStream`) would improve TTFB on cache misses, but the data is fetched before rendering anyway, and most requests are CDN hits.
- **In-memory cache per process.** Zero infrastructure and very fast, but it isn't shared across instances and is lost on restart. With several instances, I'd move it to Redis, or rely more on the CDN.
- **Images resized on the fly, cached in memory.** Fine for ~1,300 Pokémon × 3 widths. In production I'd pre-generate the images at build or deploy time, or put them in object storage, so a cold start or CDN purge can't trigger a burst of `sharp` work.
- **Search index loaded in memory.** Fast and simple for ~1,300 names. It doesn't scale to large datasets and doesn't do fuzzy matching. It also includes alternate forms (e.g. `pikachu-rock-star`), because the upstream name index does.
- **Detail fetches three upstream endpoints in sequence** (each depends on the previous one). The cold-cache latency is the sum of the three. Mitigated by long TTLs and cache warming.
- **A list page fails as a whole** if one Pokémon on it can't be fetched (502). Batch, by contrast, reports unknown ids in `notFound`. An item that upstream lists but can't return is mapped to 502, not 404, so the home page never turns into a "not found" page.
- **Team stored in `localStorage`.** No backend or auth needed, but it doesn't sync across devices. The server can't see it either, so on the detail page the team button renders "Add" and switches to "Remove" right after hydration, for a Pokémon already in the team. That's correct and mismatch-free, but visible on slow devices.
- **Tailwind instead of plain CSS / CSS modules.** It's faster to build with and keeps spacing, colours and states consistent through one theme. The cost is long class lists in markup, which I handle with components and a few `@apply` primitives. It also adds a build-time dependency.
- **Scroll fade-in via CSS scroll-driven animations instead of JS.** No JS cost, no hydration risk, and it never hides content on its own. Browsers without support (currently Firefox by default) just show the cards without the animation. A card that is only partly in view stays partly faded until scrolled in. That's the effect working as designed, but it's why Lighthouse reports a colour-contrast failure on the home page (Accessibility 96): it measures badge text mid-fade. At rest, every pairing passes 4.5:1.
- **Home grid images are `loading="lazy"`, as the spec requires, including the first row.** Lighthouse flags the LCP image (a first-row card) as lazy-loaded. Making the first 4 cards eager would likely improve home LCP; I kept the spec's rule.
- **Animated sprites are GIFs** because Pokémon Showdown only publishes GIFs. They're small, lazy-loaded and never the LCP image (the hero artwork is), and reduced-motion users never download them.
- **Client navigation keeps the old page for up to 300 ms instead of showing a skeleton immediately.** No skeleton flash on fast connections; on slow ones the skeleton still appears after the delay. A client-side navigation's request isn't aborted when you click elsewhere first; its result is just cached for later.
- **Prev/next comes from the BFF, not `id ± 1` in the browser.** It needs the neighbours' names for canonical URLs and labels, and the real boundaries (#1, #1025, the forms range). The cost is the name index on a cold detail request: one extra upstream call in parallel, cached for 24 h. Hovering or focusing an arrow prefetches that Pokémon, so the click usually renders immediately.
- **Form labels are derived from names, not fetched.** PokéAPI's official form names live on a separate `/pokemon-form` resource (one request per form, e.g. 16 for Pikachu), so the BFF builds them from the variety name ("venusaur-mega" → "Mega Venusaur", "tauros-paldea-combat-breed" → "Paldean Tauros (Combat Breed)"). That covers megas, Gigantamax and regional forms well; unusual names read a bit plainer ("Pikachu (Phd)").
- **Page 1 links to `/`, not `/?page=1`.** One canonical URL, and one CDN cache key, for the landing page. Every other page is `/?page=N`.
- **A page number past the end** (`/?page=999`) renders an empty state ("This page doesn't exist", with a link to the last page) with HTTP 200, not 404.

## Not done yet / future work

- **No real-browser E2E tests** (Playwright). Hydration is tested in jsdom against real `entry-server` output, and Lighthouse in Chrome showed no console errors, but client-side navigation flows aren't covered end to end and nothing runs in a real browser in CI.
- **Accessibility automation is jsdom-only.** axe runs on every page, but contrast is checked from the tokens, not rendered pixels. No screen-reader testing.
- **Lighthouse is run manually**, not in CI.
- **Client-side navigation only updates `<title>`**, not the description/OG meta tags. Crawlers always get a full page load (SSR), so this only affects what a user sees in devtools.
- No rate limiting on `/api/*` (see below).
- No persistent or shared cache (Redis).
- No AVIF variant; `srcset` is only on the home grid (not the detail hero or the small search/team cards).
- No i18n; all UI text and API error messages are English.

## Preparing for high traffic

For a spike like an announcement (hundreds of thousands of users in minutes), the goal is that almost no request reaches the Node process. I'd put a CDN in front of everything and rely on the headers above:

- Hashed assets and images are cached for a year.
- API and HTML are cached at the edge via `s-maxage`. `stale-while-revalidate` means an expiring entry never sends a burst of users to origin at the same moment.
- Before the event, I'd run a **cache-warming** script that requests `/`, the first few list pages, popular detail pages, their images, and the search index through the CDN, so both the edge and the BFF's in-memory cache start hot.
- Behind the CDN, in-flight dedup and the 5-request fan-out limit protect PokéAPI from our own traffic, and the 5 s timeout plus explicit 502/504 errors keep slow upstream calls from piling up.
- Finally, I'd add **rate limiting** per IP on `/api/*` (stricter on `/api/search` and image widths, which are the most expensive), at the CDN/WAF or with middleware. I'd also run several instances behind a load balancer, with a health check and a shared cache once there's more than one instance.
