import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSearchTerm,
  tokenizeSearchQuery,
  productMatchesSearch,
  searchProducts,
  buildSearchPath,
  readSearchQuery,
  collectSearchFacets,
  filterProductsByFacets,
  readSearchFilters,
  readSearchSort,
  sortSearchProducts,
} from './productSearch.mjs';

const PRODUCTS = [
  { productID: '1', productName: 'Samsung Galaxy A55 5G', brandName: 'Samsung', categoryName: 'Phones' },
  { productID: '2', productName: 'Apple iPhone 15 Pro', brandName: 'Apple', categoryName: 'Phones' },
  { productID: '3', productName: 'Tecno Spark 20', brandName: 'Tecno', categoryName: 'Phones' },
  { productID: '4', productName: 'HP Laptop Pavilion 15', brandName: 'HP', categoryName: 'Laptops' },
  { productID: '5', productName: 'JBL Flip Bluetooth Speaker', brandName: 'JBL', categoryName: 'Audio' },
  { productID: '6', productName: 'Vision Plus 43" Smart TV', brandName: 'Vision Plus', categoryName: 'Televisions' },
  { productID: '7', productName: 'Flip 6 Portable', brandName: 'JBL', categoryName: 'Audio' },
];

const ids = (list) => list.map((p) => p.productID);

describe('normalizeSearchTerm / tokenizeSearchQuery', () => {
  it('trims and collapses whitespace', () => {
    assert.equal(normalizeSearchTerm('  Samsung   Galaxy '), 'Samsung Galaxy');
    assert.deepEqual(tokenizeSearchQuery('  Samsung   Galaxy '), ['samsung', 'galaxy']);
  });

  it('empty input tokenizes to nothing', () => {
    assert.deepEqual(tokenizeSearchQuery(''), []);
    assert.deepEqual(tokenizeSearchQuery('   '), []);
    assert.deepEqual(tokenizeSearchQuery(null), []);
  });
});

describe('searchProducts — partial & multi-word matching', () => {
  it('matches a single partial term anywhere in the name', () => {
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'samsung')), ['1']);
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'samsu')), ['1']);
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'iphone')), ['2']);
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'tecno')), ['3']);
  });

  it('is case-insensitive', () => {
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'SAMSUNG GALAXY')), ['1']);
  });

  it('requires every token, in any order (multi-word partial match)', () => {
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'Samsung Galaxy')), ['1']);
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'galaxy samsung')), ['1']);
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'hp laptop')), ['4']);
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'Bluetooth Speaker')), ['5']);
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'smart tv')), ['6'].filter(Boolean));
  });

  it('does not match when tokens only exist across different products', () => {
    assert.deepEqual(searchProducts(PRODUCTS, 'samsung iphone'), []);
  });

  it('matches on brand even when the name omits it', () => {
    // "Flip 6 Portable" has no "JBL" in its name — brandName supplies it.
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'jbl')), ['5', '7']);
  });

  it('empty query matches nothing (never the whole catalogue)', () => {
    assert.deepEqual(searchProducts(PRODUCTS, ''), []);
    assert.deepEqual(searchProducts(PRODUCTS, '   '), []);
  });

  it('no match returns an empty list; bad inputs are safe', () => {
    assert.deepEqual(searchProducts(PRODUCTS, 'nonexistentproduct'), []);
    assert.deepEqual(searchProducts(null, 'samsung'), []);
    assert.deepEqual(searchProducts(undefined, 'samsung'), []);
    assert.equal(productMatchesSearch(null, 'x'), false);
    assert.equal(productMatchesSearch({}, 'x'), false);
    assert.equal(productMatchesSearch({ productName: 'TV' }, ''), false);
  });

  it('preserves catalogue order (newest first from the API)', () => {
    assert.deepEqual(ids(searchProducts(PRODUCTS, 'phones')), ['1', '2', '3']);
  });
});

describe('buildSearchPath / readSearchQuery', () => {
  it('builds an encoded /search?q= path', () => {
    assert.equal(buildSearchPath('Samsung Galaxy'), '/search?q=Samsung%20Galaxy');
    assert.equal(buildSearchPath('  hp laptop  '), '/search?q=hp%20laptop');
  });

  it('returns null for empty terms', () => {
    assert.equal(buildSearchPath(''), null);
    assert.equal(buildSearchPath('   '), null);
    assert.equal(buildSearchPath(null), null);
  });

  it('reads and normalizes the q parameter (refresh/back-forward safe)', () => {
    assert.equal(readSearchQuery(new URLSearchParams('q=hp+laptop')), 'hp laptop');
    assert.equal(readSearchQuery(new URLSearchParams('q=%20iphone%20')), 'iphone');
    assert.equal(readSearchQuery(new URLSearchParams('')), '');
    assert.equal(readSearchQuery(null), '');
  });
});

describe('brand/category facets & filters', () => {
  it('collects brand/category facets with counts, sorted by name', () => {
    const facets = collectSearchFacets(PRODUCTS);
    assert.deepEqual(facets.brands, [
      { name: 'Apple', count: 1 },
      { name: 'HP', count: 1 },
      { name: 'JBL', count: 2 },
      { name: 'Samsung', count: 1 },
      { name: 'Tecno', count: 1 },
      { name: 'Vision Plus', count: 1 },
    ]);
    assert.deepEqual(facets.categories, [
      { name: 'Audio', count: 2 },
      { name: 'Laptops', count: 1 },
      { name: 'Phones', count: 3 },
      { name: 'Televisions', count: 1 },
    ]);
  });

  it('facets merge case/whitespace variants and skip missing values', () => {
    const facets = collectSearchFacets([
      { brandName: ' Samsung ', categoryName: 'Phones' },
      { brandName: 'samsung', categoryName: 'phones' },
      { productName: 'No brand or category here' },
    ]);
    assert.deepEqual(facets.brands, [{ name: 'Samsung', count: 2 }]);
    assert.deepEqual(facets.categories, [{ name: 'Phones', count: 2 }]);
    assert.deepEqual(collectSearchFacets(null), { brands: [], categories: [] });
  });

  it('filterProductsByFacets narrows by brand and/or category (case-insensitive)', () => {
    assert.deepEqual(ids(filterProductsByFacets(PRODUCTS, { brands: ['samsung'] })), ['1']);
    assert.deepEqual(ids(filterProductsByFacets(PRODUCTS, { categories: ['Phones'] })), ['1', '2', '3']);
    assert.deepEqual(ids(filterProductsByFacets(PRODUCTS, { brands: ['JBL'], categories: ['Phones'] })), []);
    assert.deepEqual(ids(filterProductsByFacets(PRODUCTS, { brands: ['JBL'] })), ['5', '7']);
  });

  it('empty facet selection means unrestricted; missing values only pass unrestricted', () => {
    assert.deepEqual(ids(filterProductsByFacets(PRODUCTS, {})), ids(PRODUCTS));
    assert.deepEqual(ids(filterProductsByFacets(PRODUCTS, null)), ids(PRODUCTS));
    const mixed = [
      { productID: 'a', brandName: 'Samsung' },
      { productID: 'b' },
    ];
    assert.deepEqual(ids(filterProductsByFacets(mixed, { brands: ['Samsung'] })), ['a']);
    assert.deepEqual(ids(filterProductsByFacets(mixed, {})), ['a', 'b']);
  });

  it('readSearchFilters reads repeated brand/category params, de-duplicated', () => {
    const params = new URLSearchParams('q=phone&brand=Samsung&brand=Samsung&category=Phones&category=Audio');
    assert.deepEqual(readSearchFilters(params), {
      brands: ['Samsung'],
      categories: ['Phones', 'Audio'],
    });
    assert.deepEqual(readSearchFilters(new URLSearchParams('q=phone')), { brands: [], categories: [] });
    assert.deepEqual(readSearchFilters(null), { brands: [], categories: [] });
  });

  it('buildSearchPath appends brand/category params when filters supplied', () => {
    assert.equal(
      buildSearchPath('phone', { brands: ['Samsung'], categories: ['Phones'] }),
      '/search?q=phone&brand=Samsung&category=Phones'
    );
    assert.equal(buildSearchPath('phone'), '/search?q=phone');
    assert.equal(buildSearchPath('phone', { brands: [], categories: [] }), '/search?q=phone');
  });
});

describe('sortSearchProducts / readSearchSort', () => {
  const priced = [
    { productID: 'a', productName: 'Gamma', price: 30, oldPrice: 60, dateCreated: '2024-01-03T00:00:00Z' },
    { productID: 'b', productName: 'Alpha', price: 10, dateCreated: '2024-01-01T00:00:00Z' },
    { productID: 'c', productName: 'Beta', price: 20, oldPrice: 25, dateCreated: '2024-01-02T00:00:00Z' },
    { productID: 'd' },
  ];

  it('sorts by price (low/high), date (newest/oldest), discount and name', () => {
    assert.deepEqual(ids(sortSearchProducts(priced, 'price-low')), ['d', 'b', 'c', 'a']);
    assert.deepEqual(ids(sortSearchProducts(priced, 'price-high')), ['a', 'c', 'b', 'd']);
    assert.deepEqual(ids(sortSearchProducts(priced, 'newest')), ['a', 'c', 'b', 'd']);
    assert.deepEqual(ids(sortSearchProducts(priced, 'oldest')), ['d', 'b', 'c', 'a']);
    assert.deepEqual(ids(sortSearchProducts(priced, 'discount')), ['a', 'c', 'b', 'd']);
    assert.deepEqual(ids(sortSearchProducts(priced, 'name-az')), ['d', 'b', 'c', 'a']);
    assert.deepEqual(ids(sortSearchProducts(priced, 'name-za')), ['a', 'c', 'b', 'd']);
  });

  it('unknown sorts fall back to newest and never mutate the input', () => {
    const before = ids(priced);
    assert.deepEqual(ids(sortSearchProducts(priced, 'nonsense')), ['a', 'c', 'b', 'd']);
    sortSearchProducts(priced, 'price-low');
    assert.deepEqual(ids(priced), before);
    assert.deepEqual(sortSearchProducts(null, 'price-low'), []);
  });

  it('readSearchSort accepts brand-page values plus legacy aliases', () => {
    assert.equal(readSearchSort(new URLSearchParams('sort=price-low')), 'price-low');
    assert.equal(readSearchSort(new URLSearchParams('sort=price-high')), 'price-high');
    assert.equal(readSearchSort(new URLSearchParams('sort=newest')), 'newest');
    assert.equal(readSearchSort(new URLSearchParams('sort=name-az')), 'name-az');
    assert.equal(readSearchSort(new URLSearchParams('sort=featured')), 'newest');
    assert.equal(readSearchSort(new URLSearchParams('sort=price-asc')), 'price-low');
    assert.equal(readSearchSort(new URLSearchParams('sort=price-desc')), 'price-high');
    assert.equal(readSearchSort(new URLSearchParams('sort=cheapest')), 'newest');
    assert.equal(readSearchSort(new URLSearchParams('')), 'newest');
    assert.equal(readSearchSort(null), 'newest');
  });
});
