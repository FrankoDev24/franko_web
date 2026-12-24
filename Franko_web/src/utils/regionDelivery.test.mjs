import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRegionName,
  regionKeyOf,
  regionDisplayName,
  getRegionRule,
  getManualRegionRule,
  applyRegionalDeliveryRules,
  isCashOnDeliveryAllowedForRegion,
} from './regionDelivery.mjs';

describe('normalizeRegionName', () => {
  it('strips a trailing "Region" and lower-cases', () => {
    assert.equal(normalizeRegionName('Greater Accra Region'), 'greater accra');
    assert.equal(normalizeRegionName('Ashanti Region'), 'ashanti');
    assert.equal(normalizeRegionName('GREATER ACCRA'), 'greater accra');
  });

  it('trims and collapses whitespace', () => {
    assert.equal(normalizeRegionName('  Greater   Accra  '), 'greater accra');
  });

  it('returns empty for missing/non-string input', () => {
    assert.equal(normalizeRegionName(''), '');
    assert.equal(normalizeRegionName('   '), '');
    assert.equal(normalizeRegionName(null), '');
    assert.equal(normalizeRegionName(undefined), '');
    assert.equal(normalizeRegionName(42), '');
  });
});

describe('regionKeyOf', () => {
  it('prefers the explicit region field (GPS / confirmed)', () => {
    assert.equal(regionKeyOf({ region: 'Greater Accra' }), 'greater accra');
    assert.equal(regionKeyOf({ region: 'Ashanti Region' }), 'ashanti');
  });

  it('parses a listed-town "Town (Region)" address', () => {
    assert.equal(regionKeyOf({ address: 'Osu (Greater Accra)' }), 'greater accra');
    assert.equal(regionKeyOf({ address: 'Konongo (Ashanti)' }), 'ashanti');
  });

  it('never substitutes the city/locality for the region', () => {
    // A GPS address in Osu/Accra without a detected region must NOT be
    // classified as Greater Accra (or anything else) from the city name.
    assert.equal(regionKeyOf({ address: 'Osu, Accra, Ghana', city: 'Accra' }), '');
    assert.equal(
      regionKeyOf({ address: 'Dzorwulu Residential Area, Accra', locality: 'Accra' }),
      ''
    );
  });

  it('handles missing input gracefully', () => {
    assert.equal(regionKeyOf(null), '');
    assert.equal(regionKeyOf(undefined), '');
    assert.equal(regionKeyOf({}), '');
  });
});

describe('regional rules lookup', () => {
  it('Greater Accra: free delivery + Cash on Delivery allowed', () => {
    const rule = getRegionRule('Greater Accra');
    assert.equal(rule.freeDelivery, true);
    assert.equal(rule.cashOnDelivery, true);
    assert.equal(getRegionRule('greater accra region'), rule);
  });

  it('Ashanti: free delivery + Cash on Delivery disabled', () => {
    const rule = getRegionRule('Ashanti');
    assert.equal(rule.freeDelivery, true);
    assert.equal(rule.cashOnDelivery, false);
    assert.equal(getRegionRule({ region: 'Ashanti Region' }), rule);
  });

  it('other regions have no regional rule (existing behaviour preserved)', () => {
    assert.equal(getRegionRule('Eastern'), null);
    assert.equal(getRegionRule('Western Region'), null);
    assert.equal(getRegionRule(''), null);
    assert.equal(getRegionRule(null), null);
  });

  it('manual-region rule ignores listed-town deliveries', () => {
    // Listed towns keep their Locations.js fees/payment options even in
    // Ashanti — regional rules scope to manual/GPS addresses only.
    assert.equal(getManualRegionRule({ isManual: false, region: 'Ashanti' }), null);
    assert.equal(getManualRegionRule({ isManual: true, region: 'Ashanti' }).cashOnDelivery, false);
    assert.equal(getManualRegionRule(null), null);
  });
});

describe('applyRegionalDeliveryRules', () => {
  const gpsInfo = (region) => ({
    address: 'Somewhere, Ghana',
    fee: 0,
    feeDisplay: 'N/A',
    isManual: true,
    isFreeDelivery: false,
    source: 'gps',
    region,
  });

  it('Greater Accra GPS address becomes Free delivery', () => {
    const applied = applyRegionalDeliveryRules(gpsInfo('Greater Accra'));
    assert.equal(applied.fee, 0);
    assert.equal(applied.feeDisplay, 'Free delivery');
    assert.equal(applied.isFreeDelivery, true);
  });

  it('Ashanti GPS address becomes Free delivery', () => {
    const applied = applyRegionalDeliveryRules(gpsInfo('Ashanti'));
    assert.equal(applied.feeDisplay, 'Free delivery');
    assert.equal(applied.isFreeDelivery, true);
  });

  it('other-region manual addresses are unchanged (fee to be confirmed)', () => {
    const applied = applyRegionalDeliveryRules(gpsInfo('Eastern'));
    assert.equal(applied.feeDisplay, 'N/A');
    assert.equal(applied.isFreeDelivery, false);
  });

  it('manual addresses without a known region are unchanged', () => {
    const delivery = { address: 'Unknown town', fee: 0, feeDisplay: 'N/A', isManual: true };
    assert.deepEqual(applyRegionalDeliveryRules(delivery), delivery);
  });

  it('listed-town deliveries are never rewritten', () => {
    const delivery = {
      address: 'Konongo (Ashanti)',
      fee: 150,
      feeDisplay: '₵150',
      isManual: false,
      isFreeDelivery: false,
    };
    assert.deepEqual(applyRegionalDeliveryRules(delivery), delivery);
  });

  it('passes through nullish input', () => {
    assert.equal(applyRegionalDeliveryRules(null), null);
    assert.equal(applyRegionalDeliveryRules(undefined), undefined);
  });
});

describe('isCashOnDeliveryAllowedForRegion', () => {
  it('Ashanti manual/GPS: Cash on Delivery NOT allowed (Mobile Money only)', () => {
    assert.equal(
      isCashOnDeliveryAllowedForRegion({ isManual: true, source: 'gps', region: 'Ashanti' }),
      false
    );
    assert.equal(
      isCashOnDeliveryAllowedForRegion({ isManual: true, region: 'Ashanti Region' }),
      false
    );
  });

  it('Greater Accra manual/GPS: Cash on Delivery allowed', () => {
    assert.equal(
      isCashOnDeliveryAllowedForRegion({ isManual: true, source: 'gps', region: 'Greater Accra' }),
      true
    );
  });

  it('no regional restriction outside the configured manual rules', () => {
    assert.equal(isCashOnDeliveryAllowedForRegion({ isManual: true, region: 'Eastern' }), true);
    assert.equal(isCashOnDeliveryAllowedForRegion({ isManual: true }), true);
    assert.equal(isCashOnDeliveryAllowedForRegion({ isManual: false, fee: 150 }), true);
    assert.equal(isCashOnDeliveryAllowedForRegion(null), true);
  });
});

describe('regionDisplayName', () => {
  it('shows the stored region, else the parsed "(Region)" suffix', () => {
    assert.equal(regionDisplayName({ region: 'Greater Accra' }), 'Greater Accra');
    assert.equal(regionDisplayName({ address: 'Osu (Greater Accra)' }), 'Greater Accra');
    assert.equal(regionDisplayName({ address: 'Osu, Accra' }), '');
    assert.equal(regionDisplayName(null), '');
  });
});
