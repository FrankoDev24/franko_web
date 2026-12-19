# Franko brand colors

Sampled directly from the official logo (`src/assets/frankoIcon.png`, identical to the
uploaded brand artwork — pixel-compared, 600×416):

| Role | Exact logo color | Where it came from |
|------|------------------|--------------------|
| **Franko Green** (primary) | **`#006738`** | dominant fill of the logo plate (29.7 k px, mode of the histogram) |
| **Franko Red** (accent) | **`#BF1E30`** | border/dots ring (mode of the red family) |
| Black | `#000000` | logotype |
| White | `#FFFFFF` | outline / background |

## How they are used across the app

1. **Canonical tokens** — `tailwind.config.js` now defines:
   - `brand.green = #006738`, `brand.red = #BF1E30` (use via `bg-brand-green`, `text-brand-red`, …)
   - the entire Tailwind `green` and `red` utility scales are **re-derived from the logo
     colors** (same lightness hierarchy, re-hued/saturated to the logo). The exact logo
     green sits on `green-900` (the role the site already used as primary, formerly
     `#14532d`) and the exact logo red sits on `red-600` (formerly `#dc2626`).

2. **Literal hex sweep** — 1,406 replacements across 53 files moved every off-brand
   green/red hex to the new palette. Highlights:

   | Old (approximations & Tailwind copies) | New | Role |
   |----------------------------------------|-----|------|
   | `#14532d` (green-900 copy), `#2c5e48`, `#006830`, `#007a3d` | **`#006738`** | primary buttons, headers, countdown chips, section accents |
   | `#166534` (green-800), `#15803d` (green-700) | `#007A41` / `#00874B` | hover / secondary green |
   | `#16a34a`, `#52c41a`, `#4caf50`, `#28a745`, `#10b981`, `#059669` | `#00914E` | success / mid green |
   | `#22c55e`, `#4ade80`, `#34d399` | `#00A057` / `#26B36B` | accents, score bars |
   | `#dc2626`, `#e50914`, `#e11d48`, `#e81820` | **`#BF1E30`** | primary red: CTAs, wishlist hearts, Black-Friday/Telecel reds |
   | `#b91c1c`, `#bb1420`, `#c00812`, `#cf1322` | `#A51A28` | hover/dark red |
   | `#a80f1b`, `#991b1b`, `#a3111b`, `#9c1016` | `#8F1624` | darkest red |
   | `#ef4444`, `#ff4d4f`, `#fd1d1d` | `#D6263B` | light red |
   | green/red tints (`#f0fdf4`, `#dcfce7`, `#bbf7d0`, `#fef2f2`, `#fecaca`, …) | re-derived mixes of the logo colors with white | banners, notices, success/error boxes |
   | muted brand grays/reds (`#e7f0eb`, `#d7e6de`, `#8c3d45`, `#e4cfd1`, …) | re-hued to the logo hue at the same lightness | category-page surfaces/borders |

3. **Intentionally untouched**
   - `src/assets/logos.js` — carrier/partner marks (MTN, Telecel, AT …) keep their own colors.
   - Warning/amber colors (`#f59e0b`, `#fde68a`, `#92400e`, `#9a3412`, …) and the
     Black-Friday yellow `#ffd400` — semantic, not brand-surface colors.
   - Neutral grays, carrier PNG artwork, the logo image itself.

## Verification

- zero residual old-palette hexes anywhere in `src/`, `index.html`, `tailwind.config.js`
  (excluding `logos.js` by design);
- built `dist/` contains **372× `#006738`** and **85× `#bf1e30`**, zero old hexes;
- `npx eslint` 0 errors · `npm test` 69/69 · `npm run build` exit 0;
- before/after screenshots of Home & Phones compared (layout unchanged, palette only).
