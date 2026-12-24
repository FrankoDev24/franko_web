/**
 * productSearch.mjs — keyword matching for the dedicated search page.
 *
 * Matching is client-side over the catalogue the app already loads for
 * browsing (there is no server-side search endpoint to call — see
 * productSlice / catalogueCache). A product matches when EVERY
 * whitespace-separated query token appears (case-insensitively) in its
 * searchable text, so partial and multi-word queries work:
 *   "Samsung"        -> Samsung Galaxy …
 *   "Samsung Galaxy" -> Samsung Galaxy … (any token order)
 *   "samsu"          -> Samsung Galaxy …
 *   "hp laptop"      -> HP Laptop …
 * This mirrors the navbar's existing `productName.includes(term)`
 * suggestion filter, extended to multi-token queries and the product's
 * brand/category (products whose names omit the brand still match it).
 */

export function normalizeSearchTerm(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function tokenizeSearchQuery(value) {
  const term = normalizeSearchTerm(value).toLowerCase();
  return term ? term.split(' ') : [];
}

/** Lower-cased searchable text for a product (name + brand + category). */
export function productSearchText(product) {
  if (!product || typeof product !== 'object') return '';
  return [product.productName, product.brandName, product.categoryName]
    .filter((part) => typeof part === 'string' && part.trim())
    .join(' ')
    .toLowerCase();
}

export function productMatchesSearch(product, query) {
  const tokens = tokenizeSearchQuery(query);
  if (!tokens.length) return false;
  const haystack = productSearchText(product);
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}

/**
 * Products matching `query`, in their existing (newest-first) order.
 * An empty query matches nothing — the search page shows a prompt
 * instead of the whole catalogue.
 */
export function searchProducts(products, query) {
  const list = Array.isArray(products) ? products : [];
  if (!tokenizeSearchQuery(query).length) return [];
  return list.filter((product) => productMatchesSearch(product, query));
}

/** `/search?q=<term>` for a non-empty term, else null. Brand/category
 * filters (SearchResults page) append repeated `brand`/`category`
 * params when supplied; omitting them (navbar live search) resets to a
 * plain query search. */
export function buildSearchPath(term, filters) {
  const q = normalizeSearchTerm(term);
  if (!q) return null;
  const parts = [`q=${encodeURIComponent(q)}`];
  for (const brand of filters?.brands || []) {
    const value = normalizeSearchTerm(brand);
    if (value) parts.push(`brand=${encodeURIComponent(value)}`);
  }
  for (const category of filters?.categories || []) {
    const value = normalizeSearchTerm(category);
    if (value) parts.push(`category=${encodeURIComponent(value)}`);
  }
  return `/search?${parts.join('&')}`;
}

/** Trimmed `q` parameter from a URLSearchParams-like object ('' if absent). */
export function readSearchQuery(searchParams) {
  try {
    return normalizeSearchTerm(searchParams?.get?.('q') ?? '');
  } catch {
    return '';
  }
}

/* ── Brand/category facets (SearchResults filter panel) ────────────── */

/** Trimmed brand name for a product ('' when absent). */
export function getProductBrand(product) {
  const value = product?.brandName;
  return typeof value === 'string' ? value.trim() : '';
}

/** Trimmed category name for a product ('' when absent). */
export function getProductCategory(product) {
  const value = product?.categoryName;
  return typeof value === 'string' ? value.trim() : '';
}

const facetKey = (value) => String(value ?? '').trim().toLowerCase();

/**
 * Brand/category facets for a product list (e.g. the query matches):
 * `{ brands: [{ name, count }], categories: [{ name, count }] }`,
 * groups merged case-insensitively, sorted by name. Products without a
 * brand/category contribute to no facet.
 */
export function collectSearchFacets(products) {
  const list = Array.isArray(products) ? products : [];
  const tally = (getter) => {
    const byKey = new Map();
    for (const product of list) {
      const name = getter(product);
      if (!name) continue;
      const key = facetKey(name);
      const existing = byKey.get(key);
      if (existing) existing.count += 1;
      else byKey.set(key, { name, count: 1 });
    }
    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
  };
  return { brands: tally(getProductBrand), categories: tally(getProductCategory) };
}

/**
 * Narrow products to the selected brands/categories (case-insensitive).
 * An empty selection per facet means "no restriction" for that facet;
 * products lacking a brand/category only pass while that facet is
 * unrestricted. Order is preserved.
 */
export function filterProductsByFacets(products, filters) {
  const list = Array.isArray(products) ? products : [];
  const brands = new Set((filters?.brands || []).map(facetKey).filter(Boolean));
  const categories = new Set((filters?.categories || []).map(facetKey).filter(Boolean));
  if (!brands.size && !categories.size) return list;
  return list.filter((product) => {
    if (brands.size && !brands.has(facetKey(getProductBrand(product)))) return false;
    if (categories.size && !categories.has(facetKey(getProductCategory(product)))) return false;
    return true;
  });
}

/** Selected `brand`/`category` params from a URLSearchParams-like object
 * (repeated params, de-duplicated): `{ brands, categories }`. */
export function readSearchFilters(searchParams) {
  const clean = (values) =>
    [...new Set(values.map((v) => normalizeSearchTerm(v)).filter(Boolean))];
  try {
    const getAll = (key) =>
      typeof searchParams?.getAll === 'function' ? searchParams.getAll(key) : [];
    return { brands: clean(getAll('brand')), categories: clean(getAll('category')) };
  } catch {
    return { brands: [], categories: [] };
  }
}

/* ── Sort (SearchResults "Sort by" control) ────────────────────────── */

export const SEARCH_SORTS = [
  'newest',
  'oldest',
  'price-low',
  'price-high',
  'discount',
  'name-az',
  'name-za',
];

// Earlier search URLs used featured/price-asc/price-desc — keep them working.
const SORT_ALIASES = {
  featured: 'newest',
  'price-asc': 'price-low',
  'price-desc': 'price-high',
};

/** Validated `sort` param from a URLSearchParams-like object (same values
 * as the brand/category pages; anything unknown -> 'newest'). */
export function readSearchSort(searchParams) {
  try {
    const raw = String(searchParams?.get?.('sort') || '').trim().toLowerCase();
    const value = SORT_ALIASES[raw] || raw;
    return SEARCH_SORTS.includes(value) ? value : 'newest';
  } catch {
    return 'newest';
  }
}

const discountOf = (product) => {
  const price = Number(product?.price) || 0;
  const oldPrice = Number(product?.oldPrice) || 0;
  return oldPrice > price && oldPrice > 0
    ? Math.round(((oldPrice - price) / oldPrice) * 100)
    : 0;
};

/**
 * Order products for display with the same sort options as the
 * brand/category pages: newest/oldest (dateCreated), price-low/high,
 * discount (biggest first), name-az/za. Unknown values fall back to
 * newest. Always returns a new array — the input is never mutated.
 */
export function sortSearchProducts(products, sort) {
  const list = Array.isArray(products) ? [...products] : [];
  const byDate = (product) => {
    const time = new Date(product?.dateCreated || 0).getTime();
    return Number.isFinite(time) ? time : 0;
  };
  const byPrice = (product) => Number(product?.price) || 0;
  const byName = (product) => String(product?.productName || '');
  switch (sort) {
    case 'oldest':
      return list.sort((a, b) => byDate(a) - byDate(b));
    case 'price-low':
      return list.sort((a, b) => byPrice(a) - byPrice(b));
    case 'price-high':
      return list.sort((a, b) => byPrice(b) - byPrice(a));
    case 'discount':
      return list.sort((a, b) => discountOf(b) - discountOf(a));
    case 'name-az':
      return list.sort((a, b) => byName(a).localeCompare(byName(b)));
    case 'name-za':
      return list.sort((a, b) => byName(b).localeCompare(byName(a)));
    case 'newest':
    default:
      return list.sort((a, b) => byDate(b) - byDate(a));
  }
}
