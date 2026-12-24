# Security Audit — Franko Trading Storefront (Frontend)

Date: 2026-12-23 · Scope: `Franko_web/src`, `index.html`, Vite/build configuration, deployment artifacts in `dist/`.
Method: source grep review (secrets, XSS sinks, storage, console output, URLs), configuration review, production-bundle inspection after fixes.

**Guiding principle:** JavaScript running in a customer's browser is inspectable by anyone. Minification/obfuscation is not security, and no value compiled into the bundle (`VITE_*` included) can be treated as secret. Findings that only a backend change can truly fix are marked **OPEN (backend)** rather than disguised as fixed.

## Findings summary

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| F1 | **High** | Hardcoded branch `x-api-key` in source/bundle (incl. order submission) | Mitigated in code; **rotation + scoping required (backend)** |
| F2 | **High** | Customer auth tokens in localStorage, "encrypted" with a browser-bundled (or known fallback) key | **Open (backend)** |
| F3 | Medium | XSS via navbar search highlighting (`dangerouslySetInnerHTML` + unescaped regex) | **Fixed** |
| F4 | Medium | HTML injection in print/invoice windows (`document.write` with unescaped order data) | **Fixed** |
| F5 | Medium | FlixMedia `srcdoc` string interpolation breakout; unsandboxed third-party iframe | Escaping **fixed**; iframe `sandbox` pending vendor verification |
| F6 | Medium | `VITE_CMS_API_KEY` is public in the bundle | **Open (backend scoping)** |
| F7 | Low–Med | Missing HTTP security headers | **Fixed** via `public/_headers`; nginx/CSP follow-up noted |
| F8 | Low | Console logs with order identifiers/values | **Fixed** (targeted removal; rest reviewed clean) |
| F9 | Info | Production build hygiene verified (no source maps, env handling, no `.env` in repo/output) | Verified good |
| F10 | Info | Some thunks surface raw backend error payloads to the UI | **Open (backend hygiene)**, low risk |
| F11 | Info | Third-party script surface (GTM/pixels/chat/Flix); delivery PII in browser storage | Acknowledged; see notes |

---

## F1 — Hardcoded branch API key · **High**

- **Files:** `src/Redux/Slice/branchProductSlice.js`, `src/Redux/Slice/branchOrderSlice.js` — `x-api-key: 462a06ad-…` sent to `ftetpsapi.salesmate.app` (`GET CTP001_3_PO/GetProductByBranch`, `POST CTP001_3_PO/AddOrder`).
- **Impact:** the key is readable by every visitor from the JS bundle. Anyone can call the branch endpoints directly — including submitting orders — outside the intended UI. Treat the current key as **compromised**.
- **Frontend change made:** the key now reads `import.meta.env.VITE_BRANCH_API_KEY` (documented in `.env.example`). A temporary fallback to the old value remains **only** so branch pages keep working until rotation; it is not a security fix and must be deleted after rotation.
- **Required (backend/infra, in order):**
  1. Rotate the branch key now.
  2. Set `VITE_BRANCH_API_KEY` (new value) in the hosting environment; redeploy; then remove the fallback line in a follow-up change.
  3. Scope the key: least-privilege endpoints, origin/referrer allowlisting if the gateway supports it, rate limiting and audit logging on `AddOrder`.
  4. Long-term: proxy branch calls through the Lambda backend holding the key server-side, so no credential ships to browsers.

## F2 — Auth tokens in localStorage with a public encryption key · **High**

- **Files:** `src/Redux/Slice/customerSlice.js` (customer record incl. `accessToken` persisted via app storage), `src/Redux/Slice/AxiosInstance.js` (Bearer token read back from storage), `src/utils/secureLocalStorageInit.js` (`VITE_SECRET_KEY || 'your-secret-key'`), `src/utils/appStorage.mjs` (AES).
- **Impact:** any XSS anywhere on the site can read the token and impersonate the customer. The AES key is compiled into the public bundle — or, if the hosting platform does not set `VITE_SECRET_KEY`, is the known literal `'your-secret-key'`. This "encryption" is obfuscation only.
- **Frontend:** no safe frontend-only fix exists without changing the auth contract (and F3–F5 fixes shrink the XSS surface that could exploit this).
- **Required (backend/infra):** move access/refresh tokens to `HttpOnly; Secure; SameSite` cookies issued by the API; verify `VITE_SECRET_KEY` is set in production hosting and rotate it (rotation invalidates existing stored sessions — plan a forced re-login).

## F3 — XSS in search suggestion highlighting · **Fixed**

- **File:** `src/Component/Nav/Navbar.jsx` (`highlightText` + `dangerouslySetInnerHTML`).
- **Impact:** product names were injected as raw HTML; the search term was also interpolated into a `RegExp` unescaped (breaking on characters like `(`).
- **Fix:** highlighting now renders React text nodes inside `<mark>` elements; the query is regex-escaped. `dangerouslySetInnerHTML` occurrences in `src/`: **0**.

## F4 — HTML injection in print/invoice windows · **Fixed**

- **Files:** `src/Pages/OrderHistory.jsx`, `src/Component/OrderModal.jsx`, `src/Pages/Agents/AgentPage/AgentOrders.jsx`, `src/Pages/Agents/AgentPage/AgentOrderModal.jsx` (all build HTML strings and call `document.write`).
- **Impact:** customer/recipient names, addresses, order notes, product names and similar fields were interpolated unescaped; markup in such a field would execute in the print window (same origin — access to localStorage, compounding F2).
- **Fix:** new `src/utils/htmlEscape.mjs`; every data interpolation in the four builders is escaped (names, phones, addresses, notes, codes, statuses, payment modes, product names/SKUs, dates). Output for ordinary data is unchanged, so agent printing behaviour is preserved exactly.
- **Note:** `<style>` blocks and other static template content are developer-authored constants, not data; they were left as-is.

## F5 — FlixMedia iframe (`srcdoc`) interpolation · **Partially fixed**

- **File:** `src/Pages/ProductDescription.jsx`.
- **Impact:** catalogue fields (brand, MPN, EAN, distributor, language) were interpolated inside a `<script>` string in an unsandboxed `srcdoc` iframe (which inherits the parent origin). A breakout character could have executed script with full storefront privileges, and the third-party Flix loader runs unrestricted.
- **Fix applied:** all five attributes now use `JSON.stringify(...)` (safe string literals); the `postMessage` handler now checks `event.origin`.
- **Follow-up (verify with vendor):** add `sandbox="allow-scripts …"` to the Flix iframe after confirming the widget still works (it may require additional tokens such as `allow-popups`/`allow-forms`).

## F6 — CMS API key is public by design · **Open (backend)**

- **File:** `src/Redux/Slice/ctp001Slice.js` sends `x-api-key: VITE_CMS_API_KEY` to `cms.frankotrading.com`. Like every `VITE_*` variable, the value is compiled into the public bundle.
- **Required (backend):** confirm the key is scoped to read-only catalogue access, restrict by origin/referrer if supported, and rotate it if it carries any write/admin privilege.

## F7 — Missing HTTP security headers · **Fixed (platform-dependent)**

- **Added:** `public/_headers` (Netlify/Cloudflare Pages format) shipped in the build output:
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `X-Frame-Options: SAMEORIGIN`
  - `Permissions-Policy: geolocation=(self), camera=(), microphone=()` (GPS feature keeps working for self; camera/mic denied)
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- **If production is nginx** (a generated `seo-redirects.nginx.conf` exists): apply the same headers in the server block — infra task.
- **CSP (staged, not yet enforced):** the page legitimately loads inline bootstraps (GTM, Facebook/TikTok pixels, Tawk chat) and third-party scripts, and injects `<style>` blocks, so a strict CSP needs a report-only phase first. Proposed starting point (verify hosts — the Lambda base URL is environment-configured — before enforcing):
  `default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com https://embed.tawk.to https://media.flixfacts.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://*.salesmate.app https://cms.frankotrading.com https://api.bigdatacloud.net https://www.google-analytics.com https://www.facebook.com https://analytics.tiktok.com https://embed.tawk.to wss://*.tawk.to; frame-src https://www.googletagmanager.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`
  Medium-term: move inline bootstraps out of `index.html` (hashed/external) to drop `'unsafe-inline'` for scripts.

## F8 — Console output · **Fixed (targeted)**

- `src/utils/metaPixel.js` logged order IDs and transaction values — both `console.log` calls removed.
- The rest of `src/` was reviewed: remaining `console.error/warn` calls log error objects/messages only. Grep found **no** logs of tokens, passwords, OTPs, or payment payloads. Recommendation: keep it that way; optionally strip `console.*` in production via the build later.

## F9 — Production build hygiene · **Verified good**

- **Source maps:** `vite.config.js` does not enable `build.sourcemap` (Vite default `false`); the production `dist/` was inspected — no `.map` files ship.
- **Environment:** builds use `envDir: false` (local `.env` files are ignored; values come from the hosting platform) and a postbuild step (`scripts/verify-no-env.mjs`) asserts no `.env` files reach the output. `.env` is git-ignored; `.env.example` contains only blank placeholders. No `.env` exists in the repository.
- **Secrets scan:** no hardcoded passwords, database connection strings, or private keys found. All API/media URLs in code are HTTPS (the only `http://` strings are SVG XML namespaces).
- **Debug tooling:** the bundle analyzer runs only with `ANALYZE=1`. `src/Component/MigrationDebugger.jsx` exists but is imported nowhere, so it is not bundled — recommend deleting the dead component.
- `eval`/`document.write`: none beyond the print windows (F4) and a static loading-spinner `innerHTML` string with no interpolated data (`ProductDescription.jsx`, safe).

## F10 — Backend error payloads surfaced in UI · **Open (backend hygiene), Low**

- ~20 thunks (`cartSlice`, `productSlice`, `showRoomSlice`, …) use `rejectWithValue(error.response?.data …)`, which can display raw server messages. Keep backend error `message` fields user-safe (no stack traces, SQL, or internal codes); no secrets were observed in these flows.

## F11 — Third-party scripts & browser-stored PII · **Acknowledged**

- `index.html` loads Google Tag Manager, Facebook Pixel, TikTok Pixel and Tawk.to, and product pages load the FlixMedia widget. Each is third-party code running with page privileges — govern via the staged CSP (F7) and vendor review; no change made to marketing integrations in this pass.
- Delivery/checkout PII (`deliveryInfo`, `checkoutDetails`, `orderAddressDetails`) persists in localStorage via the AES adapter in F2 (obfuscation only). The new opt-in saved-delivery record (`franko_saved_delivery_details`, see `src/utils/savedDelivery.mjs`) stores address/region/city/coords only — never payment data, passwords, or tokens — and can be removed by the customer from checkout. Long-term mitigation is the F2 cookie-based session model.

---

## Backend / infrastructure action checklist (priority order)

1. **Rotate the branch `x-api-key`**; set `VITE_BRANCH_API_KEY` in hosting; redeploy; delete the temporary fallback in `branchProductSlice.js`/`branchOrderSlice.js`. Scope the key and rate-limit `AddOrder`. (F1)
2. **Move auth tokens to HttpOnly cookies**; verify `VITE_SECRET_KEY` is set in production and rotate it. (F2)
3. **Scope the CMS key** to read-only + origin/referrer restrictions; rotate if privileged. (F6)
4. **Apply the F7 headers in nginx** if nginx serves production; run CSP in report-only mode, then enforce.
5. **Verify `sandbox` on the Flix iframe** with the vendor. (F5)
6. Delete dead `MigrationDebugger.jsx`; keep backend error messages user-safe. (F9/F10)

## Verification performed for this audit

- Source greps: hardcoded-secret patterns, `dangerouslySetInnerHTML` (now 0), `console.*` review, `http://` URLs, storage keys, `VITE_*` inventory.
- Build config review (`vite.config.js`, `index.html`, postbuild scripts) and production `dist/` inspection (no source maps; `_headers` shipped; branch-key fallback behaviour as documented).
- Unit tests (`npm test`) and ESLint on changed files; production build passes.
