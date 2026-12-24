// ── GPS delivery-address detection (pure helpers) ──────────────────────────
// Used by CheckoutForm to:
//   1. read the device position via navigator.geolocation,
//   2. reverse-geocode it with BigDataCloud's FREE client-side API
//      (https://api.bigdatacloud.net/data/reverse-geocode-client) — no API
//      key, no paid service, called directly from the customer's browser
//      with the coordinates from their own GPS fix, per BigDataCloud's
//      fair-use policy for the free endpoint, and
//   3. turn the result into the existing `deliveryInfo` shape so the current
//      checkout workflow, validation and payload contract are preserved.
//
// This module is intentionally dependency-free and browser-API-agnostic
// (geolocation + fetch are injected) so it can be unit-tested with
// `node --test` like the other utils in this folder.

/** BigDataCloud free client-side reverse-geocoding endpoint (keyless, HTTPS). */
export const BIGDATACLOUD_REVERSE_GEOCODE_URL =
  'https://api.bigdatacloud.net/data/reverse-geocode-client';

/** Build the free-API request URL for a coordinate pair (English locality names). */
export function buildReverseGeocodeUrl(latitude, longitude, { localityLanguage = 'en' } = {}) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    localityLanguage,
  });
  return `${BIGDATACLOUD_REVERSE_GEOCODE_URL}?${params}`;
}

const GEO_ERROR_MESSAGES = {
  denied:
    'Location permission denied. Please allow location access in your browser settings, or enter your delivery address manually below.',
  unavailable:
    'Unable to retrieve location. Check that location services (GPS) are turned on, or enter your delivery address manually below.',
  timeout:
    'Location request timed out. Please try again, or enter your delivery address manually below.',
  unsupported:
    "Unable to retrieve location. GPS location detection isn't supported on this browser or device. Please enter your delivery address manually below.",
  insecure:
    'Unable to retrieve location over an insecure connection. Location detection requires a secure (HTTPS) connection — please enter your delivery address manually below.',
  'no-results':
    'Reverse geocoding failed. We could not find an address for your current location. Please enter your delivery address manually below.',
  'geocode-failed':
    'Reverse geocoding failed. We found your location but could not determine your address. Please enter your delivery address manually below, or try again.',
  'geocode-timeout':
    'Reverse geocoding timed out. Please try again, or enter your delivery address manually below.',
  'invalid-coordinates':
    'Unable to retrieve location. Please enter your delivery address manually below.',
};

const makeLocationError = (code) => {
  const error = new Error(GEO_ERROR_MESSAGES[code] || GEO_ERROR_MESSAGES.unavailable);
  error.code = code;
  error.isDeliveryLocationError = true;
  return error;
};

const toFiniteCoordinate = (value) => {
  // Number(null) === 0 and Number('') === 0 would silently accept missing
  // coordinates as (0, 0) in the Gulf of Guinea — reject those explicitly.
  if (value == null || value === '' || typeof value === 'boolean') return NaN;
  return Number(value);
};

/** True when both values are finite numbers inside the valid lat/lng ranges. */
export function isValidCoordinate(latitude, longitude) {
  const lat = toFiniteCoordinate(latitude);
  const lng = toFiniteCoordinate(longitude);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 &&
    lng >= -180 && lng <= 180
  );
}

/**
 * Format coordinates for the existing `geoLocation` string field carried by
 * the order-delivery payload (e.g. "5.603716,-0.187061"). Returns '' when
 * the coordinates are unusable, so callers can fall back to 'N/A'.
 */
export function formatGeoLocation(latitude, longitude) {
  if (!isValidCoordinate(latitude, longitude)) return '';
  const lat = Number(Number(latitude).toFixed(6));
  const lng = Number(Number(longitude).toFixed(6));
  return `${lat},${lng}`;
}

/**
 * Resolve the `geoLocation` value to send with an order from a deliveryInfo
 * object: an explicit valid "lat,lng" string wins, then latitude/longitude
 * fields, otherwise the historical 'N/A' placeholder. Existing payloads are
 * therefore unchanged unless GPS detection actually supplied coordinates.
 */
export function resolveGeoLocation(deliveryInfo) {
  const explicit = String(deliveryInfo?.geoLocation || '').trim();
  if (explicit && explicit !== 'N/A') {
    const [lat, lng] = explicit.split(',').map((part) => Number(String(part).trim()));
    if (isValidCoordinate(lat, lng)) return formatGeoLocation(lat, lng);
  }
  const derived = formatGeoLocation(deliveryInfo?.latitude, deliveryInfo?.longitude);
  return derived || 'N/A';
}

/**
 * Map a browser GeolocationPositionError (or a coded location error) to a
 * friendly { code, message } pair. Codes follow the W3C spec:
 * 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT.
 */
export function describeGeolocationError(error) {
  if (error?.isDeliveryLocationError) {
    return { code: error.code, message: error.message };
  }
  switch (Number(error?.code)) {
    case 1:
      return { code: 'denied', message: GEO_ERROR_MESSAGES.denied };
    case 2:
      return { code: 'unavailable', message: GEO_ERROR_MESSAGES.unavailable };
    case 3:
      return { code: 'timeout', message: GEO_ERROR_MESSAGES.timeout };
    default:
      if (error?.code === 'unsupported' || error?.code === 'insecure') {
        return { code: error.code, message: GEO_ERROR_MESSAGES[error.code] };
      }
      return { code: 'unavailable', message: GEO_ERROR_MESSAGES.unavailable };
  }
}

/**
 * Promise wrapper around navigator.geolocation.getCurrentPosition().
 * Rejects with a coded, user-friendly error for unsupported browsers,
 * insecure (non-HTTPS) contexts, permission denial, unavailable GPS and
 * timeouts — manual address entry stays available in every case.
 */
export function getCurrentPosition({
  geolocation,
  isSecureContext = true,
  timeout = 10000,
  maximumAge = 60000,
  enableHighAccuracy = true,
} = {}) {
  if (isSecureContext === false) return Promise.reject(makeLocationError('insecure'));
  if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
    return Promise.reject(makeLocationError('unsupported'));
  }
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(
      (position) => {
        const latitude = Number(position?.coords?.latitude);
        const longitude = Number(position?.coords?.longitude);
        if (!isValidCoordinate(latitude, longitude)) {
          reject(makeLocationError('unavailable'));
          return;
        }
        resolve({
          latitude,
          longitude,
          accuracy: Number(position.coords?.accuracy) || null,
        });
      },
      (error) => {
        const { code, message } = describeGeolocationError(error);
        const friendly = new Error(message);
        friendly.code = code;
        friendly.isDeliveryLocationError = true;
        reject(friendly);
      },
      { enableHighAccuracy, timeout, maximumAge }
    );
  });
}

// ── BigDataCloud reverse-geocoding response parsing ────────────────────────
// Actual free client-side API response shape (verified against the live
// endpoint for Ghana coordinates):
//   {
//     latitude, longitude, lookupSource, localityLanguageRequested,
//     continent, continentCode,
//     countryName, countryCode,                  // e.g. "Ghana", "GH"
//     principalSubdivision, principalSubdivisionCode, // region, e.g. "Greater Accra", "GH-AA"
//     city,                                      // e.g. "Accra"
//     locality,                                  // suburb/area, e.g. "Dzorwulu Residential Area"
//     postcode,                                  // "" in Ghana — use only when present
//     plusCode,                                  // ignored: not a customer-facing address part
//     localityInfo: { administrative: [{ name, description, isoName,
//                        order, adminLevel, isoCode, ... }], informative: [...] }
//   }
// There is NO street/house-number data in this API — those components stay
// empty and the customer adds them by editing the populated address.
// Every field is optional in practice (e.g. locality often equals city, and
// postcode is empty for Ghana), so nothing is invented: missing parts are
// simply left out of the composed address.

const COMPONENT_KEYS = ['country', 'region', 'city', 'suburb', 'street', 'houseNumber', 'postalCode'];

const pickString = (...values) => {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
};

const unwrapResponse = (raw) => {
  let value = raw;
  for (let i = 0; i < 5; i += 1) {
    if (typeof value === 'string') {
      try { value = JSON.parse(value); continue; } catch { return null; }
    }
    if (Array.isArray(value)) { value = value[0]; continue; }
    if (!value || typeof value !== 'object') return null;
    if (
      // BigDataCloud response markers.
      'countryName' in value || 'principalSubdivision' in value ||
      'localityInfo' in value || 'locality' in value || 'plusCode' in value ||
      'postcode' in value || 'city' in value || 'countryCode' in value ||
      // Bare component object (no formatted address yet — the parser
      // composes one from whatever components are present).
      'country' in value || 'region' in value || 'suburb' in value ||
      'formattedAddress' in value || 'components' in value
    ) {
      return value;
    }
    value = value.data ?? value.result ?? value.response ?? value.payload;
  }
  return null;
};

const administrativeEntries = (data) => {
  const list = data?.localityInfo?.administrative;
  return Array.isArray(list) ? list : [];
};

const adminEntryByIsoCode = (entries, isoCode) => {
  const code = String(isoCode || '').trim().toLowerCase();
  if (!code) return undefined;
  return entries.find((e) => String(e?.isoCode || '').trim().toLowerCase() === code);
};

const samePlace = (a, b) =>
  Boolean(a && b) && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * Extract our components from a BigDataCloud response. Top-level fields are
 * authoritative (`principalSubdivision` is the region/state — for Ghana it
 * matches the region names in the checkout town list, e.g. "Greater Accra",
 * "Ashanti"); `localityInfo.administrative` is only a fallback. Street and
 * house number are never invented — this API does not provide them.
 */
const componentsFromBigDataCloud = (data) => {
  const entries = administrativeEntries(data);

  const countryEntry =
    adminEntryByIsoCode(entries, data.countryCode) || entries[0];
  const country = pickString(data.countryName, countryEntry?.name, countryEntry?.isoName);

  const regionEntry = adminEntryByIsoCode(entries, data.principalSubdivisionCode);
  const region = pickString(data.principalSubdivision, regionEntry?.name, regionEntry?.isoName);

  // City fallback: only an administrative entry actually described as a
  // city — never a district/region name pressed into service as a city.
  const cityEntry = entries.find((e) =>
    /city/i.test(String(e?.description || '')) &&
    !samePlace(e?.name, region) && !samePlace(e?.name, country)
  );
  const city = pickString(data.city, cityEntry?.name);

  // `locality` is the suburb/neighbourhood — unless it merely repeats the
  // city (common outside Accra, e.g. Kumasi), in which case there is no
  // separate suburb to show.
  const locality = pickString(data.locality);
  const suburb = locality && !samePlace(locality, city) ? locality : '';

  return {
    country,
    region,
    city,
    suburb,
    street: '',
    houseNumber: '',
    postalCode: pickString(data.postcode, data.postalCode),
  };
};

const composeAddress = (components) => {
  const seen = new Set();
  // Natural address order: street, suburb, city, region, country.
  return ['street', 'suburb', 'city', 'region', 'country']
    .map((key) => components?.[key])
    .map((value) => String(value ?? '').trim())
    .filter((value) => {
      const key = value.toLowerCase();
      if (!value || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
};

/**
 * Normalize a BigDataCloud reverse-geocode response into
 * { formattedAddress, country, region, city, suburb, street, houseNumber,
 *   components: { country, region, city, suburb, street, houseNumber, postalCode } }
 * `formattedAddress` is composed from whichever components are actually
 * present (suburb, city, region, country — deduplicated). Returns null
 * when the response carries no usable location at all.
 */
export function parseReverseGeocodeResponse(raw) {
  const data = unwrapResponse(raw);
  if (!data) return null;

  const components = componentsFromBigDataCloud(data);
  for (const key of COMPONENT_KEYS) components[key] = components[key] || '';

  let formattedAddress = composeAddress(components);
  if (!formattedAddress) return null;

  return {
    formattedAddress,
    country: components.country,
    region: components.region,
    city: components.city,
    suburb: components.suburb,
    street: components.street,
    houseNumber: components.houseNumber,
    components,
  };
}

/**
 * Reverse-geocode coordinates with BigDataCloud's free client-side API.
 * Called directly from the browser with the customer's own GPS coordinates
 * (the usage the free endpoint is designed for — no API key). `fetchFn` is
 * injectable for tests; production uses the global `fetch` with an
 * AbortController timeout. Throws coded, user-friendly errors on invalid
 * coordinates, request timeout, any non-2xx/API failure, or when the
 * response contains no usable locality.
 */
export async function reverseGeocodeLocation({
  latitude,
  longitude,
  fetchFn,
  timeoutMs = 10000,
  localityLanguage = 'en',
} = {}) {
  if (!isValidCoordinate(latitude, longitude)) {
    throw makeLocationError('invalid-coordinates');
  }
  const doFetch =
    fetchFn || ((...args) => globalThis.fetch(...args));
  if (typeof doFetch !== 'function') throw makeLocationError('geocode-failed');

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  let response;
  try {
    response = await doFetch(
      buildReverseGeocodeUrl(latitude, longitude, { localityLanguage }),
      {
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      }
    );
  } catch (error) {
    if (error?.name === 'AbortError') throw makeLocationError('geocode-timeout');
    throw makeLocationError('geocode-failed');
  } finally {
    if (timer) clearTimeout(timer);
  }

  // BigDataCloud errors are HTTP 400/401/402/500 — treat any non-2xx (or a
  // malformed response) as a reverse-geocoding failure; manual entry stays
  // available and raw error bodies are never shown to the customer.
  if (!response || response.ok === false) {
    throw makeLocationError('geocode-failed');
  }

  let raw;
  try {
    raw = await response.json();
  } catch {
    throw makeLocationError('geocode-failed');
  }

  const parsed = parseReverseGeocodeResponse(raw);
  if (!parsed) throw makeLocationError('no-results');
  return { ...parsed, latitude: Number(latitude), longitude: Number(longitude) };
}

/**
 * Build a `deliveryInfo` entry for a GPS-detected address using the exact
 * shape the existing manual-entry path produces (so fee display, Cash on
 * Delivery eligibility and payload handling behave identically), plus the
 * retained detection metadata: source, coordinates, region and the parsed
 * administrative components for the checkout request / saved address.
 *
 * Note: `isManual: true` deliberately keeps GPS addresses on the existing
 * "delivery fee to be confirmed" path — exactly like typing the same
 * address manually. Listed-town pricing remains available via the picker.
 */
export function buildGpsDeliveryInfo({
  formattedAddress,
  latitude,
  longitude,
  region,
  components = {},
  customerId,
} = {}) {
  const address = String(formattedAddress ?? '').trim();
  if (!address) throw makeLocationError('no-results');

  const locationComponents = {};
  for (const key of COMPONENT_KEYS) locationComponents[key] = pickString(components?.[key]);

  return {
    address,
    fee: 0,
    feeDisplay: 'N/A',
    isManual: true,
    isFreeDelivery: false,
    customerId,
    source: 'gps',
    latitude: isValidCoordinate(latitude, longitude) ? Number(latitude) : null,
    longitude: isValidCoordinate(latitude, longitude) ? Number(longitude) : null,
    region: pickString(region, locationComponents.region),
    geoLocation: formatGeoLocation(latitude, longitude),
    locationComponents,
  };
}
