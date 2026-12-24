import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  getPreviousPath,
  isNewPageNavigation,
  readScrollTop,
  recordRouteChange,
  scrollToY,
} from './scrollTo.js';

test('isNewPageNavigation is true only when the pathname actually changes', () => {
  assert.equal(isNewPageNavigation(null, '/'), true); // first mount / initial load
  assert.equal(isNewPageNavigation('/', '/phones'), true);
  assert.equal(isNewPageNavigation('/phones', '/product/galaxy-a56'), true);
  assert.equal(isNewPageNavigation('/checkout', '/order-received'), true);
  // Same page — search text, filters, pagination or hash changed only.
  assert.equal(isNewPageNavigation('/phones', '/phones'), false);
  assert.equal(isNewPageNavigation('/products', '/products'), false);
  assert.equal(isNewPageNavigation('/', '/'), false);
});

test('recordRouteChange tracks the previous pathname, including product returns', () => {
  const store = new Map();
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  globalThis.sessionStorage = fakeStorage;
  globalThis.window = { sessionStorage: fakeStorage };

  recordRouteChange('/phones');
  assert.equal(getPreviousPath(), ''); // no earlier page yet

  recordRouteChange('/product/samsung-galaxy-a56-5g');
  assert.equal(getPreviousPath(), '/phones');

  // Returning from a product detail — ScrollToTop/listings rely on this.
  recordRouteChange('/phones');
  assert.equal(getPreviousPath(), '/product/samsung-galaxy-a56-5g');

  // Re-recording the same pathname (search/pagination update) changes nothing.
  recordRouteChange('/phones');
  assert.equal(getPreviousPath(), '/product/samsung-galaxy-a56-5g');
});

test('scroll helpers are safe no-throws without a DOM scroller', () => {
  // Node test env: no document; window (set above) has no scrollTo/pageYOffset.
  assert.equal(readScrollTop(), 0);
  assert.doesNotThrow(() => scrollToY(0, 'instant'));
  assert.doesNotThrow(() => scrollToY(0, 'smooth'));
});
