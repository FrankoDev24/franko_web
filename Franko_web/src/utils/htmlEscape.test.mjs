import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from './htmlEscape.mjs';

describe('escapeHtml', () => {
  it('leaves ordinary text unchanged', () => {
    assert.equal(escapeHtml('Franko Trading - Order #1234'), 'Franko Trading - Order #1234');
    assert.equal(escapeHtml('Kwame Mensah (Accra)'), 'Kwame Mensah (Accra)');
    assert.equal(escapeHtml(''), '');
  });

  it('neutralizes markup injection', () => {
    assert.equal(
      escapeHtml('<script>alert(1)</script>'),
      '&lt;script&gt;alert(1)&lt;/script&gt;'
    );
    assert.equal(
      escapeHtml('<img src=x onerror="alert(1)">'),
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'
    );
  });

  it('escapes ampersands and quotes', () => {
    assert.equal(escapeHtml(`Fish & Chips "best" it's`), 'Fish &amp; Chips &quot;best&quot; it&#39;s');
  });

  it('handles nullish and non-string values', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(42), '42');
    assert.equal(escapeHtml(0), '0');
  });
});
