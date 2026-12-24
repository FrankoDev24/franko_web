/**
 * regionDelivery.mjs — centralized region-based delivery & payment rules.
 *
 * A delivery's administrative region is identified from the GPS
 * (BigDataCloud `principalSubdivision`) value or from an explicit region
 * the customer confirms/picks for a manual address — never inferred from
 * the city/locality (e.g. "Osu, Accra" is in Greater Accra only because
 * the detected `region` says so).
 *
 * Rules (keep all region policy here — do not scatter per-region checks):
 *  - Greater Accra : Free delivery + Cash on Delivery + Mobile Money
 *  - Ashanti       : Free delivery + Mobile Money ONLY (no Cash on Delivery)
 *  - Any other region (or none): no regional rule — existing behaviour
 *    (listed-town fees / "Delivery fee to be confirmed") is preserved.
 *
 * Rules apply to manual/GPS addresses (`isManual`), where the region is
 * known independently of the listed-town fee table. Listed-town
 * deliveries keep their existing `Locations.js` fees and payment options
 * untouched.
 */

export const REGION_FREE_DELIVERY_LABEL = 'Free delivery';

export const REGION_DELIVERY_RULES = Object.freeze({
  'greater accra': Object.freeze({ freeDelivery: true, cashOnDelivery: true }),
  ashanti: Object.freeze({ freeDelivery: true, cashOnDelivery: false }),
});

/**
 * Normalize a region name to a stable lookup key, e.g.
 * "Greater Accra Region" / "greater accra" / "  ASHANTI " all compare
 * equal. Returns '' for missing/non-string input.
 */
export function normalizeRegionName(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.replace(/\s+region$/i, '').trim().toLowerCase();
}

/**
 * Region key for a delivery object. Prefers the explicit `region` field
 * (GPS-detected or customer-confirmed for manual addresses); falls back
 * to parsing a listed-town "Town (Region)" address. The city/locality is
 * NEVER used as a substitute for the region.
 */
export function regionKeyOf(delivery) {
  if (!delivery || typeof delivery !== 'object') return '';
  const explicit = normalizeRegionName(delivery.region);
  if (explicit) return explicit;
  const match = String(delivery.address || '').match(/\(([^)]+)\)\s*$/);
  return match ? normalizeRegionName(match[1]) : '';
}

/**
 * Human-readable region name for display (checkout summary). Returns ''
 * when no region is known. Uses the stored region verbatim, else the
 * parsed "(Region)" suffix of a listed-town address.
 */
export function regionDisplayName(delivery) {
  if (!delivery || typeof delivery !== 'object') return '';
  const explicit = String(delivery.region || '').trim();
  if (explicit) return explicit;
  const match = String(delivery.address || '').match(/\(([^)]+)\)\s*$/);
  return match ? match[1].trim() : '';
}

/**
 * Regional rule for a region name or a delivery object, or null when the
 * region has no special rule (all regions other than the configured
 * ones, and unknown/missing regions).
 */
export function getRegionRule(deliveryOrName) {
  const key =
    typeof deliveryOrName === 'string'
      ? normalizeRegionName(deliveryOrName)
      : regionKeyOf(deliveryOrName);
  return key ? REGION_DELIVERY_RULES[key] || null : null;
}

/**
 * Regional rule for manual/GPS deliveries only. Listed-town deliveries
 * (isManual falsy) return null so their existing fees/payment options
 * are never overridden by regional rules.
 */
export function getManualRegionRule(delivery) {
  if (!delivery || typeof delivery !== 'object' || !delivery.isManual) return null;
  return getRegionRule(delivery);
}

/**
 * Apply the regional free-delivery rule to a manual/GPS delivery: when
 * the region's rule grants free delivery, fee becomes 0 with an explicit
 * "Free delivery" label (so the order summary shows FREE and the amount
 * is excluded from the total). Deliveries without a regional rule are
 * returned unchanged.
 */
export function applyRegionalDeliveryRules(delivery) {
  if (!delivery || typeof delivery !== 'object') return delivery;
  const rule = getManualRegionRule(delivery);
  if (!rule || !rule.freeDelivery) return delivery;
  return {
    ...delivery,
    fee: 0,
    feeDisplay: REGION_FREE_DELIVERY_LABEL,
    isFreeDelivery: true,
  };
}

/**
 * Whether the region rules permit Cash on Delivery for this delivery.
 * Returns false only for regions whose rule explicitly disables COD
 * (Ashanti manual/GPS addresses — Mobile Money only). Regions without a
 * rule impose no restriction (true) and existing COD eligibility decides.
 */
export function isCashOnDeliveryAllowedForRegion(delivery) {
  const rule = getManualRegionRule(delivery);
  if (!rule) return true;
  return rule.cashOnDelivery !== false;
}
