import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVED_DELIVERY_KEY,
  buildSavedDeliveryRecord,
  saveSavedDeliveryDetails,
  loadSavedDeliveryDetails,
  clearSavedDeliveryDetails,
  deliveryInfoFromSaved,
} from './savedDelivery.mjs';
function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

const throwingStorage = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('denied'); },
  removeItem() { throw new Error('denied'); },
};

const GPS_DELIVERY = {
  address: 'Dzorwulu Residential Area, Accra, Greater Accra, Ghana',
  fee: 0,
  feeDisplay: 'Free delivery',
  isManual: true,
  isFreeDelivery: true,
  source: 'gps',
  region: 'Greater Accra',
  latitude: 5.603716,
  longitude: -0.187061,
  locationComponents: { city: 'Accra', locality: 'Dzorwulu Residential Area', region: 'Greater Accra' },
};

describe('buildSavedDeliveryRecord', () => {
  it('keeps only delivery fields (no payment/token data)', () => {
    const record = buildSavedDeliveryRecord({
      ...GPS_DELIVERY,
      accessToken: 'should-not-be-saved',
      paymentMode: 'Cash on Delivery',
      recipientContactNumber: '0240000000',
    });
    assert.equal(record.address, GPS_DELIVERY.address);
    assert.equal(record.region, 'Greater Accra');
    assert.equal(record.city, 'Accra');
    assert.equal(record.locality, 'Dzorwulu Residential Area');
    assert.equal(record.latitude, 5.603716);
    assert.equal(record.geoLocation, '5.603716,-0.187061');
    assert.equal(record.version, 1);
    assert.equal('accessToken' in record, false);
    assert.equal('paymentMode' in record, false);
    assert.equal('recipientContactNumber' in record, false);
  });

  it('returns null without a usable address', () => {
    assert.equal(buildSavedDeliveryRecord({}), null);
    assert.equal(buildSavedDeliveryRecord({ address: '   ' }), null);
    assert.equal(buildSavedDeliveryRecord(null), null);
    assert.equal(buildSavedDeliveryRecord(undefined), null);
  });

  it('tolerates missing GPS/manual fields', () => {
    const record = buildSavedDeliveryRecord({ address: 'Osu (Greater Accra)', fee: 0, feeDisplay: 'Free delivery' });
    assert.equal(record.latitude, null);
    assert.equal(record.longitude, null);
    assert.equal(record.geoLocation, '');
    assert.equal(record.isManual, false);
  });
});

describe('save / load / clear round-trip', () => {
  it('writes under the versioned key and reads back equal data', () => {
    const store = fakeStorage();
    assert.equal(saveSavedDeliveryDetails(store, GPS_DELIVERY), true);
    const raw = store.getItem(SAVED_DELIVERY_KEY);
    assert.equal(typeof raw, 'string');
    const loaded = loadSavedDeliveryDetails(store);
    assert.equal(loaded.address, GPS_DELIVERY.address);
    assert.equal(loaded.region, 'Greater Accra');
    assert.equal(loaded.latitude, 5.603716);
  });

  it('remove clears the saved record', () => {
    const store = fakeStorage();
    saveSavedDeliveryDetails(store, GPS_DELIVERY);
    assert.equal(clearSavedDeliveryDetails(store), true);
    assert.equal(loadSavedDeliveryDetails(store), null);
    assert.equal(store.getItem(SAVED_DELIVERY_KEY), null);
  });

  it('load with nothing saved returns null', () => {
    assert.equal(loadSavedDeliveryDetails(fakeStorage()), null);
  });

  it('save with no address writes nothing', () => {
    const store = fakeStorage();
    assert.equal(saveSavedDeliveryDetails(store, { fee: 0 }), false);
    assert.equal(store.getItem(SAVED_DELIVERY_KEY), null);
  });
});

describe('corrupted / unavailable storage is handled gracefully', () => {
  it('corrupted JSON loads as null and is removed', () => {
    const store = fakeStorage({ [SAVED_DELIVERY_KEY]: '{not json' });
    assert.equal(loadSavedDeliveryDetails(store), null);
    assert.equal(store.getItem(SAVED_DELIVERY_KEY), null);
  });

  it('wrong shape or version loads as null', () => {
    const store = fakeStorage({
      [SAVED_DELIVERY_KEY]: JSON.stringify({ version: 99, address: 'X' }),
    });
    assert.equal(loadSavedDeliveryDetails(store), null);
    const store2 = fakeStorage({
      [SAVED_DELIVERY_KEY]: JSON.stringify({ version: 1, address: '' }),
    });
    assert.equal(loadSavedDeliveryDetails(store2), null);
    const store3 = fakeStorage({
      [SAVED_DELIVERY_KEY]: JSON.stringify(['array']),
    });
    assert.equal(loadSavedDeliveryDetails(store3), null);
  });

  it('throwing storage never throws back', () => {
    assert.equal(saveSavedDeliveryDetails(throwingStorage, GPS_DELIVERY), false);
    assert.equal(loadSavedDeliveryDetails(throwingStorage), null);
    assert.equal(clearSavedDeliveryDetails(throwingStorage), false);
  });

  it('null storage (unavailable) is a graceful no-op', () => {
    assert.equal(saveSavedDeliveryDetails(null, GPS_DELIVERY), false);
    assert.equal(loadSavedDeliveryDetails(null), null);
    assert.equal(clearSavedDeliveryDetails(null), false);
  });
});

describe('deliveryInfoFromSaved (restore)', () => {
  it('restores a GPS Greater Accra address as free delivery', () => {
    const info = deliveryInfoFromSaved(buildSavedDeliveryRecord(GPS_DELIVERY));
    assert.equal(info.address, GPS_DELIVERY.address);
    assert.equal(info.region, 'Greater Accra');
    assert.equal(info.feeDisplay, 'Free delivery');
    assert.equal(info.isFreeDelivery, true);
    assert.equal(info.source, 'gps');
    assert.equal(info.latitude, 5.603716);
    assert.equal(info.geoLocation, '5.603716,-0.187061');
  });

  it('Ashanti saved GPS address restores free (COD restriction lives in checkout)', () => {
    const info = deliveryInfoFromSaved(
      buildSavedDeliveryRecord({
        address: 'Kumasi, Ashanti, Ghana',
        fee: 0,
        feeDisplay: 'N/A',
        isManual: true,
        source: 'gps',
        region: 'Ashanti',
        latitude: 6.6885,
        longitude: -1.6244,
      })
    );
    assert.equal(info.feeDisplay, 'Free delivery');
    assert.equal(info.isFreeDelivery, true);
  });

  it('listed-town saved address restores its saved fee fields unchanged', () => {
    const info = deliveryInfoFromSaved(
      buildSavedDeliveryRecord({
        address: 'Konongo (Ashanti)',
        fee: 150,
        feeDisplay: '₵150',
        isManual: false,
        isFreeDelivery: false,
      })
    );
    assert.equal(info.fee, 150);
    assert.equal(info.feeDisplay, '₵150');
    assert.equal(info.isManual, false);
  });

  it('returns null for unusable records', () => {
    assert.equal(deliveryInfoFromSaved(null), null);
    assert.equal(deliveryInfoFromSaved({ version: 1 }), null);
    assert.equal(deliveryInfoFromSaved('nope'), null);
  });
});
