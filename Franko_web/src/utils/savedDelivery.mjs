/**
 * savedDelivery.mjs — opt-in "save my delivery details" for checkout.
 *
 * Regular customers only (agents never use this — see CheckoutShared's
 * `!isAgent` gates). When a customer ticks "Save my delivery details for
 * future purchases" and an order completes successfully, ONLY the
 * delivery details below are stored under a versioned localStorage key:
 *
 *   address, region, city/locality, GPS latitude/longitude (when the
 *   address came from GPS detection), fee display fields, savedAt.
 *
 * Payment details, credentials and tokens are never part of the record.
 * Loading uses safe JSON parsing with shape validation: unavailable or
 * corrupted storage yields null (and a corrupted entry is removed),
 * never an exception.
 *
 * The storage backend is injectable for tests; by default the browser's
 * localStorage is used when available.
 */

import { formatGeoLocation } from './deliveryLocation.mjs';
import { applyRegionalDeliveryRules } from './regionDelivery.mjs';

export const SAVED_DELIVERY_KEY = 'franko_saved_delivery_details';
export const SAVED_DELIVERY_VERSION = 1;

const finiteOrNull = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && value !== null && value !== '' ? n : null;
};

const stringOrEmpty = (value) =>
  typeof value === 'string' ? value : value == null ? '' : String(value);

/** Browser localStorage when accessible, otherwise null (SSR/tests/denied). */
export function defaultSavedDeliveryStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Build the storable record from a checkout delivery object. Returns
 * null when there is no usable delivery address to save.
 */
export function buildSavedDeliveryRecord(delivery, now = new Date()) {
  const address = stringOrEmpty(delivery?.address).trim();
  if (!address) return null;

  const latitude = finiteOrNull(delivery?.latitude);
  const longitude = finiteOrNull(delivery?.longitude);
  const components =
    delivery?.locationComponents && typeof delivery.locationComponents === 'object'
      ? delivery.locationComponents
      : {};

  return {
    version: SAVED_DELIVERY_VERSION,
    savedAt: now instanceof Date ? now.toISOString() : String(now),
    address,
    region: stringOrEmpty(delivery?.region).trim(),
    city: stringOrEmpty(delivery?.city || components.city).trim(),
    locality: stringOrEmpty(delivery?.locality || components.locality).trim(),
    latitude,
    longitude,
    geoLocation:
      latitude !== null && longitude !== null
        ? formatGeoLocation(latitude, longitude)
        : '',
    isManual: delivery?.isManual === true,
    source: stringOrEmpty(delivery?.source).trim(),
    fee: finiteOrNull(delivery?.fee) ?? 0,
    feeDisplay: stringOrEmpty(delivery?.feeDisplay).trim() || 'N/A',
    isFreeDelivery: delivery?.isFreeDelivery === true,
  };
}

/** Validate/normalize a parsed record. Returns null when unusable. */
export function normalizeSavedDeliveryRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.version !== SAVED_DELIVERY_VERSION) return null;
  const address = stringOrEmpty(raw.address).trim();
  if (!address) return null;

  const latitude = finiteOrNull(raw.latitude);
  const longitude = finiteOrNull(raw.longitude);
  return {
    version: SAVED_DELIVERY_VERSION,
    savedAt: stringOrEmpty(raw.savedAt),
    address,
    region: stringOrEmpty(raw.region).trim(),
    city: stringOrEmpty(raw.city).trim(),
    locality: stringOrEmpty(raw.locality).trim(),
    latitude,
    longitude,
    geoLocation:
      latitude !== null && longitude !== null
        ? formatGeoLocation(latitude, longitude)
        : stringOrEmpty(raw.geoLocation).trim(),
    isManual: raw.isManual === true,
    source: stringOrEmpty(raw.source).trim(),
    fee: finiteOrNull(raw.fee) ?? 0,
    feeDisplay: stringOrEmpty(raw.feeDisplay).trim() || 'N/A',
    isFreeDelivery: raw.isFreeDelivery === true,
  };
}

/**
 * Persist the delivery details. Returns true when written. A missing
 * address or unavailable storage returns false — saving must never
 * throw into the order-completion path.
 */
export function saveSavedDeliveryDetails(storage, delivery, now) {
  const store = storage ?? defaultSavedDeliveryStorage();
  if (!store) return false;
  const record = buildSavedDeliveryRecord(delivery, now);
  if (!record) return false;
  try {
    store.setItem(SAVED_DELIVERY_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/**
 * Load saved delivery details, or null when none/corrupt/unavailable.
 * A corrupted entry is removed so checkout does not trip over it again.
 */
export function loadSavedDeliveryDetails(storage) {
  const store = storage ?? defaultSavedDeliveryStorage();
  if (!store) return null;
  let rawText;
  try {
    rawText = store.getItem(SAVED_DELIVERY_KEY);
  } catch {
    return null;
  }
  if (!rawText) return null;
  try {
    const record = normalizeSavedDeliveryRecord(JSON.parse(rawText));
    if (!record) throw new Error('Invalid saved delivery details');
    return record;
  } catch {
    try {
      store.removeItem(SAVED_DELIVERY_KEY);
    } catch {
      /* best effort */
    }
    return null;
  }
}

/** Remove saved delivery details. Returns true when the call succeeded. */
export function clearSavedDeliveryDetails(storage) {
  const store = storage ?? defaultSavedDeliveryStorage();
  if (!store) return false;
  try {
    store.removeItem(SAVED_DELIVERY_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Rebuild a checkout deliveryInfo object from a saved record (for the
 * "Use saved details" action). Regional free-delivery rules are applied
 * for manual/GPS addresses exactly as at detection/save time; listed
 * towns keep their saved fee fields. Returns null for unusable records.
 */
export function deliveryInfoFromSaved(record) {
  const clean = normalizeSavedDeliveryRecord(record);
  if (!clean) return null;
  const hasCoords = clean.latitude !== null && clean.longitude !== null;
  const info = {
    address: clean.address,
    fee: clean.fee,
    feeDisplay: clean.feeDisplay,
    isManual: clean.isManual,
    isFreeDelivery: clean.isFreeDelivery,
    source: clean.source || (hasCoords ? 'gps' : clean.isManual ? 'manual' : ''),
    region: clean.region,
    latitude: clean.latitude,
    longitude: clean.longitude,
    locationComponents: {
      city: clean.city,
      locality: clean.locality,
      region: clean.region,
    },
  };
  if (hasCoords) info.geoLocation = formatGeoLocation(clean.latitude, clean.longitude);
  return applyRegionalDeliveryRules(info);
}
