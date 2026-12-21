/**
 * Zero-network inline SVG placeholders for missing or failed product images.
 * Replaces external via.placeholder.com requests so broken/missing images
 * never stall rendering or trigger failed third-party DNS/TLS fetches.
 */
export const PRODUCT_PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'%3E%3Crect width='300' height='300' fill='%23f5f5f5'/%3E%3Cpath d='M105 188l32-38 24 28 18-22 26 32H105z' fill='%23d4d4d4'/%3E%3Ccircle cx='128' cy='122' r='14' fill='%23d4d4d4'/%3E%3C/svg%3E";
