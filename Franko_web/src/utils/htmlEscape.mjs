/**
 * htmlEscape.mjs — escape interpolated values before they are placed
 * into HTML strings (e.g. the printable invoice/order-history documents
 * built with template literals and `document.write`).
 *
 * Order data (customer names, addresses, product names) originates from
 * accounts and the backend catalogue; if such a value contained markup
 * like `<script>` or `<img onerror=…>`, unescaped document.write would
 * execute it in the print window — same origin as the storefront, with
 * access to localStorage. Escaping neutralizes the markup while leaving
 * ordinary text (the overwhelmingly common case) byte-for-byte intact.
 */

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}
