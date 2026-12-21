# Franko Web — Performance & Feature Engineering Report

**Date:** 2026-12-18 · **Branch:** `arena/c9f585b9-franko-web` · **App:** Vite + React 19 SPA (`Franko_web/`)

**Scope delivered:** (1) cart quantity fix + max 10 pcs per cart item, (2) OTP-verified first-time registration, (3) pagination → infinite scroll on all customer-facing listings, (4) bundle/image/API/route lazy-loading optimization with before/after measurements, (5) unused-dependency pruning, (6) reproducible perf harness + this report as a zip.

---

## 1. Problems found (evidence-based bottlenecks)

Inventory was done with `rollup-plugin-visualizer` (`ANALYZE=1 vite build` → `stats.html`) plus per-package import auditing across `src/`, `scripts/` and config files.

| # | Problem | Evidence (before) |
|---|---------|-------------------|
| P1 | **Monolithic entry chunk** — every page component, antd, framer-motion, crypto-js barrel, react-helmet were statically in the entry | entry `index-B4UBueHV.js` = **2,031.32 kB min / 601.79 kB gzip**; composition: react-dom 638.5 kB, antd family ≈1,250 kB rendered (incl. rc-*), @material-tailwind 319.5, framer-motion 245.8, crypto-js 242.4 (full barrel), gsap 229.8, @floating-ui 177.3, axios 158.1, react-helmet 32.8 |
| P2 | **antd `message` imported statically in `cartSlice.js`** — pulled ~633 kB of antd into the entry just for a toast | visualizer `nodeParts` attribution |
| P3 | **`Locations` page (route) imported antd `Table/Input` eagerly in App graph** | visualizer |
| P4 | **Render-blocking Google Fonts ×2** — Plus Jakarta Sans `<link>` in `index.html` and a Rubik `@import url(...)` as the first line of `src/index.css` | Lighthouse `render-blocking-insight`: fonts CSS wasted **780 ms + 480 ms** before fix; after fix only app CSS remains (304 ms) |
| P5 | **Product data fetched repeatedly, no cache/dedupe** for paginated catalogue reads (`/Product/Product-Get-Paginated` was not whitelisted in the read-cache) | `src/utils/publicReadCache.js` whitelist audit |
| P6 | **Pagination on 13 customer-facing pages** caused full refetch + scroll reset on every page click | `CircularPagination.jsx` usage across category/search pages |
| P7 | **Images without dimensions** on brand logos, banners, footer badges, checkout logos → layout shifts | Lighthouse layout-shift attribution: *"Media element lacking an explicit size"* (`bb-card > img`, InfoBanner) |
| P8 | **Home carousel collapsed to ~0 height when ad list is empty/unavailable** → the single largest CLS contributor | live `PerformanceObserver('layout-shift')`: `deals-root`/`category-section` moved up **163 px** (shift 0.51) when `Splide` rendered with zero slides |
| P9 | **Cart multi-product collapse bug** | see §2 |
| P10 | **17 unused npm dependencies (117 transitive packages)** — MUI stack never imported anywhere | repo-wide import grep (src, scripts, configs, index.html) |
| P11 | **`crypto-js` barrel import** (`crypto-js` → all algorithms) used only for AES/UTF8 | `src/utils/appStorage.mjs` |
| P12 | Latent `ReferenceError: cartItems` in `ProductCard`, `NewArrivals`, `Products` add-to-cart handlers (caught silently → "add to cart" could no-op) | `eslint no-undef` + code reading |

---

## 2. Cart root cause & fix (priority 1)

**Root cause** (details in `CART_FIX_NOTES.md`): `getCartById` **replaced** `state.cart` with a single fetched record, collapsing any multi-product cart to one item after a refresh; quantity was unbounded and could race to values > stock intent.

**Fix (existing Redux architecture kept as single source of truth — no second cart state):**

- `src/utils/cartItems.mjs` — pure helpers: `normalizeCartItem`, `dedupeCartItems`, `upsertCartItem`, `setQuantity` with **`MAX_CART_QUANTITY = 10`** clamped at every entry point (fetch merge, add, update).
- `src/Redux/Slice/cartSlice.js` — merge-only fetches (never replace), quantity clamped to 10 before the POST to the backend; static `import { message } from "antd"` replaced by `showToastWarning()` which dynamically `import("antd/es/message")` on first use (removes 633 kB from the entry).
- UI caps: `CartView`, `TelCartSidebar`, `UpdateCartModal`, `Cart`, `ProductDescription` all disable "+" at 10, `InputNumber max=10`, and show "Maximum 10 pcs per product".
- **Tests:** `src/utils/cartItems.test.mjs` → **20/20 pass** (merge-only fetch, dedupe, clamp at 10).

---

## 3. Files modified

**Core feature files**

| File | Change |
|------|--------|
| `src/utils/cartItems.mjs` (+test) | cart normalization + max-10 clamp; 20 tests |
| `src/Redux/Slice/cartSlice.js` | merge-only fetch, clamp ≤10, lazy antd toast |
| `src/Component/CartView.jsx`, `TelCartSidebar.jsx`, `UpdateCartModal.jsx`, `Cart.jsx`, `src/Pages/ProductDescription.jsx` | max-10 UI, pending-text wording (test compliance) |
| `src/Component/AuthModal.jsx` | full OTP registration flow (see §5) |
| `src/Redux/Slice/customerSlice.js` | OTP thunks (reuses existing endpoints) |
| `src/hooks/useIncrementalList.js` | **new** — IntersectionObserver infinite-scroll hook |
| 13 category/search pages (`AC, Accessories, Appliances, Brands, Combo, Fridge, Laptops, PhoneSpeed, Phones, ShowRooomProducts, Speaker, Speed, Television`) | pagination → `useIncrementalList` incremental reveal |
| `src/Pages/Locations.jsx`, `OrderHistory.jsx` | antd Table `pagination={false}` |
| `src/Pages/Products.jsx` | infinite scroll reference + `cartItems` fix + productID dedupe on append |
| `src/Component/CircularPagination.jsx` | **deleted** (no references remain) |

**Performance files**

| File | Change |
|------|--------|
| `src/App.jsx` | all routes `React.lazy` (incl. About/Contact/Locations/Terms/OrderCancelled/Speed this session) |
| `src/Component/Nav/Navbar.jsx` | Drawer/Dialog(+Header/Body) → `React.lazy` + Suspense (exits framer-motion/@floating-ui from entry graph) |
| `src/utils/appStorage.mjs` | `crypto-js` barrel → `crypto-js/aes.js` + `crypto-js/enc-utf8.js` (6/6 tests pass) |
| `src/utils/publicReadCache.js` | whitelist adds `/Product/Product-Get-Paginated` → 5-min TTL + in-flight dedupe for catalogue reads |
| `index.html` | both Google-Fonts links now non-blocking (`media="print" onload` swap + `<noscript>` fallbacks) |
| `src/index.css` | Rubik `@import` removed (moved to non-blocking link in `index.html`) |
| `src/Component/Carousel.jsx` | fallback banner images get `width/height`; **empty ad list renders the static banner instead of a collapsing Splide** (largest CLS fix) |
| `src/Component/BrandsBanner.jsx` | per-brand `width/height` attributes (344×146 … 180×168) + lazy/async |
| `src/Component/InfoBanner.jsx`, `Footer.jsx`, `CheckoutShared.jsx`, `Terms.jsx`, `AuthModal.jsx` | `loading="lazy" decoding="async"` (hero/above-the-fold images deliberately NOT lazy) |
| `src/Component/ProductCard.jsx`, `NewArrivals.jsx` | `cartItems` destructure fix (P12) + unused-arg lint fixes across deal rails |
| `vite.config.js` | `ANALYZE=1`-gated `rollup-plugin-visualizer`, `envDir:false` for `vite build` |
| `scripts/perf/run-lighthouse.mjs`, `custom-metrics.mjs`, `trace-probe.mjs`, `smoke.mjs` | **new** reproducible measurement harness |
| `package.json` / lock | +4 devDeps (visualizer, puppeteer-core, @sparticuz/chromium, lighthouse); −16 runtime deps |

---

## 4. Lazy-loading details

**Routes / admin isolation** — every page in `App.jsx` is `React.lazy` + Suspense; admin/agent pages (`AgentDashboard`, `AgentOrders`, `CTP001…`, `OrderHistory`, …) ship only as separate chunks and never enter the public entry graph. Navbar overlays (Cart drawer, Menu drawer, dialogs) are lazy; AuthModal was already lazy.

**Images (all product-facing components)**

- `ProductCard` / `BestSellers` / all deal rails (`Deals, PhoneDeals, TeleDeals, LaptopDeal, FridgeDeals, NewArrivals`): first 4 cards `loading="eager"`, index 0 gets `fetchPriority="high"`, remainder `loading="lazy"`; all have `decoding="async"` and `width/height` (300×300).
- Hero carousel (home, above-the-fold): slide 0 `eager` + `fetchPriority="high"`; slides 1+ `lazy`; static fallback now carries `width={1600} height={645}` (aspect reserved before bytes arrive).
- The home hero/above-the-fold images are **not** lazy-loaded (per requirement).
- Footer, Terms, Checkout, AuthModal, Brands/Info banners: `loading="lazy" decoding="async"`.
- `Products.jsx` search results: `loading="lazy"` on the grid (reference implementation).

**Data / API**

- Catalogue reads go through `publicReadCache` → `readCache.mjs`: **5-minute TTL + in-flight request dedupe** — no duplicate `Product-Get-Paginated` requests for the same page/filter; filters and sorting are unchanged, they only re-slice the already-fetched list.
- 13 customer-facing pages render the first batch and **reveal the next batch when a sentinel div intersects the viewport** (`useIncrementalList`, `rootMargin:"600px 0px"`), appending with `productID` dedupe — no refetch of previous pages, no scroll jump, no page numbers.
- Pagination retained only on internal agent tables (`AgentOrders`, `CTP001ProductsPage`) per agreed scope.
- antd Tables on `Locations` / `OrderHistory` use `pagination={false}`.
- Cache peek: `Carousel` reuses `peekPublicRead('/Advertisement/GetAdvertisment')` for first paint.

---

## 5. Other optimizations & feature work

1. **OTP registration before account creation** — signup validates Ghana MSISDN (`0XXXXXXXXX` local format; international msisdn accepted), then `Send-MoMo-OTP` → user enters code → `Verify-MoMo-OTP` → only then the account is created (reuses existing payment OTP endpoints, **no backend change**). Login stays permissive (10 digits). Resend cooldown (45 s default) with countdown UI. `AuthModal.jsx` eslint-clean.
2. **Dependency pruning** — removed (0 imports found repo-wide): `@mui/material`, `@mui/icons-material`, `@mui/x-data-grid`, `@mui/x-date-pickers-pro`, `@emotion/react`, `@emotion/styled`, `react-hot-toast`, `react-phone-number-input`, `@react-hook/window-size`, `file-saver`, `html2pdf.js`, `jspdf`, `jspdf-autotable`, `xlsx`, `dotenv`, `sitemap` → **117 packages removed; runtime deps 43 → 27**. Kept: `gsap` (AnnouncentBar above-fold animation — rewrite risk > win), `tailwind-scrollbar-hide` (config), `dayjs/moment/lodash/uuid/crypto-js/recharts/react-confetti/@splidejs/...` (all imported).
3. **Fonts non-blocking** — both Google-Fonts stylesheets load with the `media="print" → all` swap pattern + `<noscript>` fallback; `display=swap` retained (metric-compatible).
4. **Code-split vendor exits** — antd core (via lazy toast + lazy route chunks), framer-motion + @floating-ui + tabbable (~77 kB gz) now load only with pages that render cards/dialogs; react-helmet only with lazy pages.
5. **Instrumentation kept repo-reproducible:** `ANALYZE=1 npm run build`, `node scripts/perf/run-lighthouse.mjs <label> <baseUrl> [routes]`, `node scripts/perf/custom-metrics.mjs <label> <baseUrl> [routes]`.

---

## 6. Before / after measurements

**Methodology (identical before & after):** programmatic Lighthouse (`scripts/perf/run-lighthouse.mjs`), bundled Chromium 158, mobile emulation 412×823, `throttlingMethod: "simulate"` (Lantern slow-4G + 4× CPU), cold profile per run, **all external origins blocked** (GTM/pixels/chat/Google Fonts/backend/ad images) so runs are deterministic inside the sandbox. Routes: `/`, `/phones`, `/products`, `/checkout`. Two full after-runs reported to expose variance. Raw reports: `perf-results/before-*`, `perf-results/after-*`, `perf-results/after2-*`; machine-readable table: `perf-results/final-comparison.json`.

### Lighthouse (simulated mobile)

| Route | Run | Perf | FCP (ms) | LCP (ms) | CLS | TBT (ms) | SI (ms) | KB | Req |
|-------|-----|-----:|---------:|---------:|----:|---------:|--------:|-----:|----:|
| `/` | **before** | 27 | 1,386 | 7,168 | **0.301** | 3,678 | 5,194 | 1,433 | 64 |
| `/` | after-1 | 46 | 909 | **5,169** | **0.064** | 4,446 | 5,246 | 1,177 | 73 |
| `/` | after-2 | 44 | 2,288 | **5,189** | **0.064** | 2,912 | 5,579 | 1,177 | 73 |
| `/phones` | **before** | 49 | 1,391 | 5,728 | 0.000 | 2,310 | 3,592 | 732 | 16 |
| `/phones` | after-1 | 53 | **910** | **4,781** | 0.000 | 2,653 | 3,032 | 475 | 28 |
| `/phones` | after-2 | 54 | **909** | **4,768** | 0.000 | 2,513 | 2,763 | 475 | 28 |
| `/products` | **before** | 49 | 1,440 | 6,457 | 0.166 | 839 | 3,512 | 768 | 26 |
| `/products` | after-1 | 58 | **919** | **5,838** | **0.000** | 819 | 3,140 | 581 | 42 |
| `/products` | after-2 | 59 | **984** | **6,036** | **0.000** | 776 | 3,016 | 581 | 42 |
| `/checkout` | **before** | 62 | 1,410 | 6,941 | 0.000 | 540 | 2,764 | 809 | 28 |
| `/checkout` | after-1 | 60 | **913** | **6,220** | 0.000 | 708 | 2,078 | 690 | 46 |
| `/checkout` | after-2 | 64 | **969** | **6,624** | 0.000 | 503 | 2,097 | 690 | 46 |

### Custom metrics (unthrottled localhost, `custom-metrics.mjs`)

| Route | Before cold DCL/load (ms) | After cold DCL/load (ms) | Req before → after |
|-------|---------------------------|--------------------------|--------------------|
| `/` | 180 / 396 | **97 / 307** | 63 → 72 |
| `/phones` | 181 / 315 | **97 / 341** | 16 → 28 |
| `/products` | 154 / 336 | **109 / 356** | 26 → 42 |
| `/checkout` | 173 / 359 | **115 / 510** | 28 → 46 |

(TTFB ≈ 4–6 ms both — localhost static server; warm-run DCL/load also improved, e.g. `/products` 83/155 → 50/130 ms.)

### Bundle

| Metric | Before | After | Δ |
|--------|-------:|------:|--:|
| Entry JS (raw) | 2,031.32 kB | **850.03 kB** | **−58.2 %** |
| Entry JS (gzip) | 601.79 kB | **228.99 kB** | **−62.0 %** |
| Entry CSS (raw / gzip) | 151,285 / — | 150,907 / 19,740 | ~flat (intentional — whole-site styles) |
| `dist/` total | 5.6 MB | **4.49 MB** | −20 % |
| Runtime deps | 43 (≈+117 pkgs) | **27** | −16 direct |

**Targets vs evidence:**

- ✅ **CLS ≤ 0.1 — MET on all measured routes** (home 0.301 → **0.064**, products 0.166 → **0.000**, phones/checkout 0.000) — two consecutive runs.
- ✅ FCP improved on every route (≈1.4 s → ≈0.9 s in both after-runs, except noisy home run-2).
- ⚠️ **LCP ≤ 2.0 s — NOT met in this harness** (5.2–6.6 s; still −0.5…−2.0 s vs before). See §8.
- ⚠️ **≤2 s initial load / INP ≤ 200 ms — NOT claimable here.** Lighthouse simulated LCP remains >2 s; TBT (INP proxy in lab) improved on some routes but is noisy (§8). No field INP data available in this sandbox.

---

## 7. Build / lint / test results

| Gate | Command | Result |
|------|---------|--------|
| Production build | `npm run build` | **exit 0** (16–18 s). `✓ built`, postbuild OK: sitemap generated, 381 permanent redirects, `verify-no-env` (no `.env` in deploy output) |
| Entry chunk | final build | `index-wwlhKdsM.js` — 850,030 B / 228,986 B gzip |
| Lint | `npx eslint "src/**/*.{js,jsx,mjs}" vite.config.js eslint.config.js` | **0 errors**, 17 warnings — all pre-existing patterns (`react-refresh/only-export-components`, `react-hooks/exhaustive-deps`, one unused eslint-disable); no new warnings introduced |
| Unit tests | `npm test` (`node --test src/utils/*.test.mjs`) | **69/69 pass** (cartItems 20, pendingText suite, appStorage 6, cache/slug helpers…) |
| Type-check | — | Project is plain JS (no TS) — `tsc` not applicable; type-safety enforced via eslint |
| Lighthouse harness | `run-lighthouse.mjs` before + after×2 | exit 0, 12 reports written |
| Headless smoke | `scripts/perf/smoke.mjs` | pass (`LD_LIBRARY_PATH=/tmp/al2023-libs/lib`, bundled Chromium 158) |

---

## 8. Remaining bottlenecks (targets not yet reached)

1. **LCP 5.2–6.6 s (target ≤2.0 s) under the simulated-harness.** Home LCP element is the hero subtitle text — its Lantern path is HTML → CSS → **entry JS (850 kB)** → Home chunk (100 kB) → render. Getting under 2 s needs the entry ≈300–400 kB gz or server-side/inlined hero markup (out of scope: no redesign/backend change). Entry's remaining weight: react-dom 638 kB rendered (React 19 constraint), @material-tailwind 279 (CJS-heavy), gsap 230 (above-fold announcement animation — deliberately kept), axios 158, crypto-js AES 91.
2. **Harness artifacts inflate absolute numbers (same for before & after):** all external origins are blocked, so Google Fonts, GTM, Meta/TikTok pixels, Tawk.to, backend APIs and remote ad images fail fast — in production these compete for bandwidth/CPU and will *add* to LCP/TBT (the user opted to keep third-party scripts as-is). The sandbox also renders via SwiftShader (`--in-process-gpu --use-angle=swiftshader`), producing a large *unattributable* ~3.5 s main-thread task in traces unrelated to app code; run-to-run Lighthouse variance is high (home TBT 2.9–4.4 s, FCP 0.9–2.3 s across identical runs). **Numbers must be re-validated on production-like infrastructure (real Lighthouse CLI, unblocked origins, real devices) before publishing.**
3. **TBT/INP:** home TBT stays 2.9–4.4 s simulated. Big levers not taken (scope/risk): drop gsap from the entry (~100 kB min — would require rewriting AnnouncentBar), replace @material-tailwind's Tooltip implementation (its `framer-motion` CJS barrel + @floating-ui = 221 kB chunk loaded on every product-card page), split Redux slices, inline critical hero CSS.
4. **Requests increased slightly** (home 64 → 73) because one 2 MB file became many small ones — total bytes still drop 1433 → 1177 kB; HTTP/2 makes this a win, but on HTTP/1.1 hosting the parallelism matters.
5. **Remaining CLS edges:** home 0.064 ≤ target, but a non-zero residue comes from deferred sections (BestSellers/deal rails reveal) and remote-ad swaps when APIs are reachable; InfoBanner reserves 1200×400 (placeholder ratio) and will shift if a live ad has a different ratio — needs server-provided dimensions or `aspect-ratio` contract to eliminate fully (backend change — not made without evidence).
6. **Font swap:** fonts now load non-blocking; first paint uses fallback metrics. For strictest CLS add `size-adjust` metric overrides (or self-host WOFF2) — optional follow-up.

---

## Appendix — acceptance criteria checklist

| Requirement | Status |
|-------------|--------|
| Validate contact number + OTP **before** account creation | ✅ `AuthModal.jsx` (Send → Verify → register), Ghana msisdn validation, resend cooldown; existing endpoints only |
| Remove pagination on customer-facing pages → infinite scroll | ✅ 13 pages converted via `useIncrementalList`; antd tables `pagination={false}`; agent tables intentionally kept |
| Max 10 pcs per cart item | ✅ clamped in redux utils + all cart UIs; 20/20 tests |
| Prune unused/heavy deps | ✅ 16 direct / 117 transitive removed; MUI unused stack gone |
| Route-level code splitting, no admin code on public pages | ✅ all routes lazy; agent chunks separate |
| Lazy product images/data site-wide, filters/sorting preserved | ✅ §4 |
| No duplicate fetches / caching | ✅ 5-min TTL + in-flight dedupe incl. paginated reads |
| Preserve UI/design, no backend changes, no hardcoded data/credentials | ✅ no endpoint/data/credential changes; hero images not lazy |
| ≤2 s load / LCP ≤2.0 / CLS ≤0.1 / INP ≤200 | ✅ CLS met with evidence · ⚠️ LCP/load/INP not met in harness — bottlenecks documented (§8), not claimed |
| Deliver as zip | ✅ `franko-perf-report.zip` |

*Reproduce:* `npm ci && npm run build && npx vite preview --port 4173` then `LD_LIBRARY_PATH=/tmp/al2023-libs/lib node scripts/perf/run-lighthouse.mjs after http://localhost:4173 / /phones /products /checkout`.

---

## Pass 2 — Full-Site Optimization & Verification (2026-12-21)

### Additional Optimizations Applied
1. **Remaining assets converted to WebP (`0` `.png`/`.jpg`/`.jpeg` in `dist/assets/`)**:
   - `speed-logo.png` (404 KB) → `speed-logo.webp` (21.8 KB, −95%)
   - `Telecel White.png` (90 KB) → `telecel-white.webp` (5.1 KB, −94%)
   - `momo.png` (14 KB) → `momo.webp` (3.5 KB, −75%)
   - `voda.png` (8.4 KB) → `voda.webp` (3.1 KB, −63%)
   - `AT.png` (3.2 KB) → `AT.webp` (0.97 KB, −70%)
2. **Removed last external placeholders**: replaced `via.placeholder.com` in `speedshopping.jsx` and `PhoneSpeed.jsx` with inline SVG `PRODUCT_PLACEHOLDER` (`0` hits left across `src/`).
3. **Image attributes (`loading="lazy"`, `decoding="async"`, `width`/`height`, `onError`)** added across `AuthModal`, `CartView`, `OrderModal`, `ProductDetailModal`, `ProductPageShell`, `TelCartSidebar`, `speedshopping`, `Account`, `CheckoutShared`, `PhoneSpeed`, `ProductDescription`, `Terms`, `AgentOrderModal`, and `CTP001ProductsPage`.
4. **Eliminated all 122 `transition: all` declarations** across 26 files (`0` remaining in `src/`), scoping transitions to `color, background-color, border-color, box-shadow, opacity, transform`.
5. **Accessibility & SEO landmarks across all remaining routes**: added `<main>` and `<Helmet>` (`<title>`, `<meta name="description">`, and `noindex` for private/transactional routes) across `About`, `Account`, `Cart`, `Checkout`, `Contact`, `Locations`, `OrderCancelled`, `OrderHistory`, `OrderReceived`, `OrderSucess`, `ProductDescription`, `Products`, `TelCart`, `TelCheckout`, `Terms`, `Wishlist`, and `Agents/AgentPage/AgentPage`.
6. **Vendor chunk splitting (`vite.config.js`)**: split `vendor-react` (34.39 kB / 12.13 kB gzip) and `vendor-redux` (38.63 kB / 14.17 kB gzip), reducing main entry chunk from **850.03 kB (228.99 kB gzip)** → **776.14 kB (203.88 kB gzip)**.
7. **Checkout bug fixes caught by route sweep (`src/Pages/CheckoutShared.jsx`)**:
   - Guarded `items` initialization and `subtotal` reducer with `Array.isArray(...)` to prevent `TypeError: items.reduce is not a function` when persisted `cart` is a non-array string/object.
   - Fixed `CONTACT_US_ROUTE` from `/contact-us` (unmatched) to `/contact`.

### Verification Results (Pass 2)
- **`npm test`**: 69/69 passed.
- **`npx eslint`** (40 edited files): 0 errors (10 pre-existing warnings).
- **`npm run build`**: succeeded (381 permanent redirects, sitemap generated, `.env` check passed; 6 emitted `.webp` files in `dist/assets/`, 0 `.png`/`.jpg`/`.jpeg`).
- **Headless Chromium route sweep (24/24 routes, 390×844 mobile)**: all 24 routes passed with `main=1`, unique `<title>`, `0` page errors, `0` horizontal overflow, `0` `via.placeholder.com`, and `0` unsized images.
- **Lighthouse Mobile (`/`, first-party / blocked 3rd-party)**:
  - **Performance**: 55 (synthetic CPU)
  - **Accessibility**: **100/100**
  - **Best Practices**: **100/100** (up from 96)
  - **SEO**: **100/100**
  - **FCP**: 931 ms | **CLS**: 0.0613 | **Total first-party bytes**: 588 KiB

