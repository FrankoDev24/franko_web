// Values that mean "no real data". Deliberately narrow: it does not match
// real addresses such as "Guest House Road".
const PLACEHOLDER_RE = /^\s*(n\/?a|none|null|undefined|guest)\s*$/i;

export const isPlaceholder = (v) => v == null || PLACEHOLDER_RE.test(String(v));

/** Returns a trimmed real value, or '' for placeholders. */
export const cleanField = (v) => (isPlaceholder(v) ? '' : String(v).trim());

/** First real value from a list of candidates ('' if none). */
export const firstReal = (...values) => values.map(cleanField).find(Boolean) || '';

const GUARDED_KEY_RE = /(address|recipient|contact|phone|msisdn|customername|ordernote|note)/i;

/**
 * Walks a payload and returns the path of the first guarded field whose
 * value is a placeholder ("N/A", "NA", "null", "Guest"...), or null.
 */
export function findPlaceholderDeliveryField(value, path = '') {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = findPlaceholderDeliveryField(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      const p = path ? `${path}.${key}` : key;
      if (GUARDED_KEY_RE.test(key) && typeof v === 'string' && isPlaceholder(v)) return p;
      if (v && typeof v === 'object') {
        const hit = findPlaceholderDeliveryField(v, p);
        if (hit) return hit;
      }
    }
  }
  return null;
}
