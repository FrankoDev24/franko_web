import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { buildOrderDetails } from './checkoutFlow.mjs';
import {
  BIGDATACLOUD_REVERSE_GEOCODE_URL,
  buildReverseGeocodeUrl,
  isValidCoordinate,
  formatGeoLocation,
  resolveGeoLocation,
  describeGeolocationError,
  getCurrentPosition,
  parseReverseGeocodeResponse,
  reverseGeocodeLocation,
  buildGpsDeliveryInfo,
} from './deliveryLocation.mjs';

// Real BigDataCloud free client-side responses (structure verified live).
const ACCRA_RESPONSE = {
  latitude: 5.603716,
  lookupSource: 'coordinates',
  longitude: -0.187061,
  localityLanguageRequested: 'en',
  continent: 'Africa',
  continentCode: 'AF',
  countryName: 'Ghana',
  countryCode: 'GH',
  principalSubdivision: 'Greater Accra',
  principalSubdivisionCode: 'GH-AA',
  city: 'Accra',
  locality: 'Dzorwulu Residential Area',
  postcode: '',
  plusCode: '6CQXJR37+F5',
  localityInfo: {
    administrative: [
      { name: 'Ghana', description: 'country in West Africa', isoName: 'Ghana', order: 3, adminLevel: 2, isoCode: 'GH' },
      { name: 'Greater Accra', description: 'administrative region in Ghana', isoName: 'Greater Accra', order: 4, adminLevel: 4, isoCode: 'GH-AA' },
      { name: 'Accra', description: 'capital city of Ghana', order: 5, adminLevel: 8 },
      { name: 'Dzorwulu Residential Area', description: 'town in Greater Accra Region, Ghana', order: 6, adminLevel: 6 },
      { name: 'Ayawaso West Municipal District', description: 'Municipal District in Ghana', order: 7, adminLevel: 6 },
    ],
    informative: [{ name: 'Africa', description: 'continent', isoName: 'Africa', order: 1, isoCode: 'AF' }],
  },
};

const KUMASI_RESPONSE = {
  latitude: 6.6885,
  lookupSource: 'coordinates',
  longitude: -1.6244,
  localityLanguageRequested: 'en',
  continent: 'Africa',
  continentCode: 'AF',
  countryName: 'Ghana',
  countryCode: 'GH',
  principalSubdivision: 'Ashanti',
  principalSubdivisionCode: 'GH-AH',
  city: 'Kumasi',
  locality: 'Kumasi',
  postcode: '',
  plusCode: '6CRWM9QG+C6',
  localityInfo: {
    administrative: [
      { name: 'Ghana', isoCode: 'GH', adminLevel: 2 },
      { name: 'Ashanti', isoCode: 'GH-AH', adminLevel: 4 },
      { name: 'Kumasi', description: 'capital city of Ashanti Region', adminLevel: 6 },
      { name: 'Kumasi Metropolitan District', description: 'administrative district in the Ashanti Region of Ghana', adminLevel: 6 },
    ],
  },
};

test('uses the free keyless BigDataCloud client endpoint over HTTPS (no Google, no key)', () => {
  assert.equal(BIGDATACLOUD_REVERSE_GEOCODE_URL, 'https://api.bigdatacloud.net/data/reverse-geocode-client');
  const url = buildReverseGeocodeUrl(5.603716, -0.187061);
  assert.match(url, /^https:\/\/api\.bigdatacloud\.net\/data\/reverse-geocode-client\?/);
  assert.match(url, /latitude=5\.603716/);
  assert.match(url, /longitude=-0\.187061/);
  assert.match(url, /localityLanguage=en/);
  assert.equal(url.includes('key='), false);
  assert.equal(url.includes('google'), false);
});

test('coordinate validation accepts Ghana and rejects out-of-range/non-finite values', () => {
  assert.equal(isValidCoordinate(5.603716, -0.187061), true); // Accra
  assert.equal(isValidCoordinate('5.603716', '-0.187061'), true);
  assert.equal(isValidCoordinate(91, 0), false);
  assert.equal(isValidCoordinate(0, 181), false);
  assert.equal(isValidCoordinate(NaN, 0), false);
  assert.equal(isValidCoordinate(null, null), false);
  assert.equal(isValidCoordinate(undefined, 0), false);
});

test('formatGeoLocation produces the lat,lng string for the existing payload field', () => {
  assert.equal(formatGeoLocation(5.603716, -0.187061), '5.603716,-0.187061');
  assert.equal(formatGeoLocation(5.6, -0.18), '5.6,-0.18');
  assert.equal(formatGeoLocation(999, 0), '');
  assert.equal(formatGeoLocation(null, null), '');
});

test('resolveGeoLocation prefers an explicit geoLocation, then lat/lng, then N/A', () => {
  assert.equal(resolveGeoLocation({ geoLocation: '5.603716,-0.187061' }), '5.603716,-0.187061');
  assert.equal(resolveGeoLocation({ latitude: 5.603716, longitude: -0.187061 }), '5.603716,-0.187061');
  assert.equal(resolveGeoLocation({ geoLocation: 'N/A' }), 'N/A');
  assert.equal(resolveGeoLocation({}), 'N/A');
  assert.equal(resolveGeoLocation({ geoLocation: '999,0', latitude: 5.6, longitude: -0.18 }), '5.6,-0.18');
  assert.equal(resolveGeoLocation(null), 'N/A');
});

test('geolocation errors map to the required friendly states', () => {
  assert.equal(describeGeolocationError({ code: 1 }).code, 'denied');
  assert.match(describeGeolocationError({ code: 1 }).message, /Location permission denied/i);
  assert.equal(describeGeolocationError({ code: 2 }).code, 'unavailable');
  assert.match(describeGeolocationError({ code: 2 }).message, /Unable to retrieve location/i);
  assert.equal(describeGeolocationError({ code: 3 }).code, 'timeout');
  assert.match(describeGeolocationError({ code: 3 }).message, /timed out/i);
  assert.match(describeGeolocationError({ code: 3 }).message, /manually/i);
  assert.equal(describeGeolocationError({ code: 'unsupported' }).code, 'unsupported');
  assert.equal(describeGeolocationError(new Error('boom')).code, 'unavailable');
});

const fakeGeolocation = (behavior) => ({
  getCurrentPosition(success, error) {
    behavior(success, error);
  },
});

test('getCurrentPosition resolves coordinates on permission grant + GPS fix', async () => {
  const geo = fakeGeolocation((success) =>
    success({ coords: { latitude: 5.603716, longitude: -0.187061, accuracy: 12 } })
  );
  const pos = await getCurrentPosition({ geolocation: geo, isSecureContext: true });
  assert.equal(pos.latitude, 5.603716);
  assert.equal(pos.longitude, -0.187061);
});

test('getCurrentPosition rejects with a denied error when permission is refused', async () => {
  const geo = fakeGeolocation((_success, error) => error({ code: 1, message: 'denied' }));
  await assert.rejects(
    getCurrentPosition({ geolocation: geo, isSecureContext: true }),
    (error) => error.code === 'denied' && /permission denied/i.test(error.message) && /manually/i.test(error.message)
  );
});

test('getCurrentPosition rejects with timeout/unavailable for codes 3 and 2', async () => {
  const timeoutGeo = fakeGeolocation((_s, error) => error({ code: 3 }));
  await assert.rejects(getCurrentPosition({ geolocation: timeoutGeo }), (e) => e.code === 'timeout');
  const unavailableGeo = fakeGeolocation((_s, error) => error({ code: 2 }));
  await assert.rejects(getCurrentPosition({ geolocation: unavailableGeo }), (e) => e.code === 'unavailable');
});

test('getCurrentPosition rejects unsupported browsers and insecure contexts', async () => {
  await assert.rejects(getCurrentPosition({ geolocation: undefined }), (e) => e.code === 'unsupported');
  await assert.rejects(
    getCurrentPosition({ geolocation: fakeGeolocation(() => {}), isSecureContext: false }),
    (e) => e.code === 'insecure'
  );
});

test('parser extracts country/region/city/suburb from a real Accra (Ghana) response', () => {
  const parsed = parseReverseGeocodeResponse(ACCRA_RESPONSE);
  assert.equal(parsed.country, 'Ghana');
  assert.equal(parsed.region, 'Greater Accra'); // principalSubdivision — matches checkout town-list region names
  assert.equal(parsed.city, 'Accra');
  assert.equal(parsed.suburb, 'Dzorwulu Residential Area'); // locality, distinct from city
  assert.equal(parsed.street, ''); // free-to-city API has no street data — never invented
  assert.equal(parsed.houseNumber, '');
  assert.equal(parsed.components.postalCode, ''); // Ghana postcode is empty in the response
  assert.equal(parsed.formattedAddress, 'Dzorwulu Residential Area, Accra, Greater Accra, Ghana');
});

test('parser deduplicates locality when it equals the city (Kumasi)', () => {
  const parsed = parseReverseGeocodeResponse(KUMASI_RESPONSE);
  assert.equal(parsed.region, 'Ashanti');
  assert.equal(parsed.city, 'Kumasi');
  assert.equal(parsed.suburb, ''); // locality repeats the city — no separate suburb claimed
  assert.equal(parsed.formattedAddress, 'Kumasi, Ashanti, Ghana');
});

test('parser retains a postcode when the API provides one, without forcing it into the address', () => {
  // Sample response shape from the official BigDataCloud documentation.
  const parsed = parseReverseGeocodeResponse({
    latitude: 37.42159,
    longitude: -122.0837,
    lookupSource: 'coordinates',
    countryName: 'United States of America',
    countryCode: 'US',
    principalSubdivision: 'California',
    principalSubdivisionCode: 'US-CA',
    city: 'San Jose',
    locality: 'Mountain View',
    postcode: '94043',
    plusCode: '849VCWC8+JG',
    localityInfo: { administrative: [] },
  });
  assert.equal(parsed.region, 'California');
  assert.equal(parsed.city, 'San Jose');
  assert.equal(parsed.suburb, 'Mountain View');
  assert.equal(parsed.components.postalCode, '94043');
  assert.equal(parsed.formattedAddress, 'Mountain View, San Jose, California, United States of America');
});

test('parser composes an address from whichever components exist and returns null for unusable payloads', () => {
  const partial = parseReverseGeocodeResponse({ countryName: 'Ghana', principalSubdivision: 'Ashanti' });
  assert.equal(partial.formattedAddress, 'Ashanti, Ghana');
  assert.equal(partial.city, '');
  assert.equal(parseReverseGeocodeResponse({}), null);
  assert.equal(parseReverseGeocodeResponse(null), null);
  assert.equal(parseReverseGeocodeResponse('not json'), null);
  assert.equal(parseReverseGeocodeResponse({ statusCode: 402, error: 'client-side only' }), null);
});

const okJson = (body) => ({ ok: true, status: 200, json: async () => body });

test('reverseGeocodeLocation calls BigDataCloud with coordinates and returns parsed locality + coords', async () => {
  let requestedUrl = null;
  const result = await reverseGeocodeLocation({
    latitude: 5.603716,
    longitude: -0.187061,
    fetchFn: async (url) => { requestedUrl = url; return okJson(ACCRA_RESPONSE); },
  });
  assert.match(requestedUrl, /^https:\/\/api\.bigdatacloud\.net\/data\/reverse-geocode-client\?latitude=5\.603716&longitude=-0\.187061&localityLanguage=en$/);
  assert.equal(requestedUrl.includes('key='), false);
  assert.equal(result.formattedAddress, 'Dzorwulu Residential Area, Accra, Greater Accra, Ghana');
  assert.equal(result.region, 'Greater Accra');
  assert.equal(result.latitude, 5.603716);
});

test('reverseGeocodeLocation fails gracefully on network failure, HTTP errors and bad JSON', async () => {
  await assert.rejects(
    reverseGeocodeLocation({ latitude: 5.6, longitude: -0.18, fetchFn: async () => { throw new TypeError('Failed to fetch'); } }),
    (e) => e.code === 'geocode-failed' && /Reverse geocoding failed/i.test(e.message)
  );
  await assert.rejects(
    reverseGeocodeLocation({ latitude: 5.6, longitude: -0.18, fetchFn: async () => ({ ok: false, status: 500, json: async () => ({}) }) }),
    (e) => e.code === 'geocode-failed'
  );
  await assert.rejects(
    reverseGeocodeLocation({
      latitude: 5.6, longitude: -0.18,
      fetchFn: async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } }),
    }),
    (e) => e.code === 'geocode-failed'
  );
  await assert.rejects(
    reverseGeocodeLocation({ latitude: 5.6, longitude: -0.18, fetchFn: async () => okJson({}) }),
    (e) => e.code === 'no-results' && /manually/i.test(e.message)
  );
});

test('reverseGeocodeLocation aborts and reports a timeout when the API is too slow', async () => {
  const slowFetch = (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => {
      const error = new Error('The operation was aborted');
      error.name = 'AbortError';
      reject(error);
    });
  });
  await assert.rejects(
    reverseGeocodeLocation({ latitude: 5.6, longitude: -0.18, fetchFn: slowFetch, timeoutMs: 20 }),
    (e) => e.code === 'geocode-timeout' && /timed out/i.test(e.message)
  );
});

test('reverseGeocodeLocation rejects invalid coordinates without calling the API', async () => {
  let called = false;
  await assert.rejects(
    reverseGeocodeLocation({
      latitude: 999,
      longitude: 0,
      fetchFn: async () => { called = true; return okJson(ACCRA_RESPONSE); },
    }),
    (e) => e.code === 'invalid-coordinates'
  );
  assert.equal(called, false);
});

test('buildGpsDeliveryInfo matches the manual-entry deliveryInfo shape and retains detection metadata', () => {
  const info = buildGpsDeliveryInfo({
    formattedAddress: 'Dzorwulu Residential Area, Accra, Greater Accra, Ghana',
    latitude: 5.603716,
    longitude: -0.187061,
    region: 'Greater Accra',
    components: { country: 'Ghana', region: 'Greater Accra', city: 'Accra', suburb: 'Dzorwulu Residential Area', street: '', houseNumber: '', postalCode: '' },
    customerId: 'Customer-7',
  });
  assert.equal(info.address, 'Dzorwulu Residential Area, Accra, Greater Accra, Ghana');
  assert.equal(info.fee, 0);
  assert.equal(info.feeDisplay, 'N/A');
  assert.equal(info.isManual, true); // same fee-to-confirm treatment as manual entry
  assert.equal(info.isFreeDelivery, false);
  assert.equal(info.customerId, 'Customer-7');
  assert.equal(info.source, 'gps');
  assert.equal(info.latitude, 5.603716);
  assert.equal(info.longitude, -0.187061);
  assert.equal(info.region, 'Greater Accra');
  assert.equal(info.geoLocation, '5.603716,-0.187061');
  assert.equal(info.locationComponents.city, 'Accra');
  assert.equal(info.locationComponents.street, ''); // not available from the API — left for the customer to add
  assert.throws(() => buildGpsDeliveryInfo({ formattedAddress: '  ' }), /could not find an address/i);
});

test('manually editing a GPS-filled address retains coordinates for the checkout request', () => {
  const detected = buildGpsDeliveryInfo({
    formattedAddress: 'Dzorwulu Residential Area, Accra, Greater Accra, Ghana',
    latitude: 5.603716,
    longitude: -0.187061,
    region: 'Greater Accra',
    customerId: 'Customer-7',
  });
  // Customer edits in a house/landmark detail before saving (modal manual mode).
  const edited = { ...detected, address: `House 4, ${detected.address}, adjacent to Shell Station` };
  assert.equal(resolveGeoLocation(edited), '5.603716,-0.187061');
  // A non-GPS (town/manual) deliveryInfo carries no coordinates and stays 'N/A'.
  assert.equal(resolveGeoLocation({ address: 'Madina (Greater Accra)', fee: 0, feeDisplay: 'Free delivery' }), 'N/A');
});

test('simulated GPS checkout flow: detect → populate → edit → order payload (the exact handler chain)', async () => {
  // Mirrors CheckoutForm.detectCurrentLocation('field') using the same
  // production functions the button calls, with a granted GPS fix in Accra
  // and the real BigDataCloud response shape.
  const geolocation = {
    getCurrentPosition: (success) =>
      success({ coords: { latitude: 5.603716, longitude: -0.187061, accuracy: 15 } }),
  };
  const position = await getCurrentPosition({ geolocation, isSecureContext: true });
  const detected = await reverseGeocodeLocation({
    latitude: position.latitude,
    longitude: position.longitude,
    fetchFn: async (url) => {
      assert.match(url, /api\.bigdatacloud\.net/);
      return okJson(ACCRA_RESPONSE);
    },
  });
  const deliveryInfo = buildGpsDeliveryInfo({ ...detected, customerId: 'Customer-7' });
  assert.equal(deliveryInfo.address, 'Dzorwulu Residential Area, Accra, Greater Accra, Ghana');
  assert.equal(deliveryInfo.region, 'Greater Accra');

  // Manual edit in the picker (house/landmark detail appended before save).
  const editedInfo = { ...deliveryInfo, address: `House 4, ${deliveryInfo.address}, adjacent to Shell Station` };

  // CheckoutShared.begin() → buildOrderDetails submission payload.
  const { delivery } = buildOrderDetails({
    cartId: 'Cart-1', customerId: 'Customer-7', orderId: 'ORD-7444-456',
    paymentMode: 'Cash on Delivery', contact: '0241112222', accountType: 'Customer',
    subtotal: 125, recipientName: 'Ama Mensah', recipientContactNumber: '0241112222',
    orderNote: '', orderDate: '2026-12-23T09:00:00Z',
    address: editedInfo.address, geoLocation: resolveGeoLocation(editedInfo),
  });
  assert.equal(delivery.address, 'House 4, Dzorwulu Residential Area, Accra, Greater Accra, Ghana, adjacent to Shell Station');
  assert.equal(delivery.geoLocation, '5.603716,-0.187061');
  assert.deepEqual(Object.keys(delivery), ['orderCode', 'OrderCode', 'address', 'Customerid', 'recipientName', 'recipientContactNumber', 'orderNote', 'geoLocation']);
});
