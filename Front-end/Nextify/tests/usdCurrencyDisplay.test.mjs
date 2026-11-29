import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAR_PER_USD,
  parseOptionalPositiveUsd,
  resolveUsdDisplay,
  sarToUsd,
} from '../src/utils/currency.js';
import { formatCarDayPriceForLang } from '../src/i18n/format.js';
import { getEliteCollectionCars, initialCars } from '../src/utils/carsStorage.js';

test('Home Our Elite Collection preserves original SAR rates and converts USD at 3.75 to 2 decimals', () => {
  assert.equal(SAR_PER_USD, 3.75);
  assert.equal(sarToUsd(1400), 373.33);
  assert.equal(sarToUsd(1200), 320);
  assert.equal(sarToUsd(1000), 266.67);
  assert.equal(sarToUsd(800), 213.33);

  // Even when DB Car.price contains legacy seedService strings ("675 SAR/day", "750 SAR/day", "1050 SAR/day"),
  // known fleet vehicles keep their original official SAR rates and convert USD accurately.
  const yukon = { id: 10, name: 'GMC Yukon', price: 'SAR 1400', priceUsd: '' };
  const taurus = { id: 9, name: 'Ford Taurus', price: '675 SAR/day', priceUsd: '' };
  const lexus = { id: 2, name: 'Lexus ES 350', price: '750 SAR/day', priceUsd: '' };
  const sClass = { id: 8, name: 'Mercedes-Benz S-Class', price: '1050 SAR/day', priceUsd: '' };

  assert.equal(formatCarDayPriceForLang(yukon, 'en'), 'SAR 1,400 · $373.33');
  assert.equal(formatCarDayPriceForLang(taurus, 'en'), 'SAR 1,200 · $320.00');
  assert.equal(formatCarDayPriceForLang(lexus, 'en'), 'SAR 1,200 · $320.00');
  assert.equal(formatCarDayPriceForLang(sClass, 'en'), 'SAR 3,000 · $800.00');
});

test('Home Our Elite Collection uses active API/database full-day pricing rules when available', () => {
  const dbRules = [
    { serviceType: 'chauffeur', durationType: 'full_day', vehicleCategory: 'gmc', pricingMode: 'fixed', price: 1400, priceUsd: null, active: true },
    { serviceType: 'chauffeur', durationType: 'full_day', vehicleCategory: 'ford_taurus', pricingMode: 'fixed', price: 1000, priceUsd: null, active: true },
    { serviceType: 'chauffeur', durationType: 'full_day', vehicleCategory: 'lexus_es', pricingMode: 'fixed', price: 800, priceUsd: null, active: true },
  ];

  const yukon = { id: 10, name: 'GMC Yukon', category: 'gmc', price: '675 SAR/day', priceUsd: '' };
  const taurus = { id: 9, name: 'Ford Taurus', category: 'ford_taurus', price: '675 SAR/day', priceUsd: '' };
  const lexus = { id: 2, name: 'Lexus ES 350', category: 'lexus_es', price: '750 SAR/day', priceUsd: '' };

  assert.equal(formatCarDayPriceForLang(yukon, 'en', dbRules), 'SAR 1,400 · $373.33');
  assert.equal(formatCarDayPriceForLang(taurus, 'en', dbRules), 'SAR 1,000 · $266.67');
  assert.equal(formatCarDayPriceForLang(lexus, 'en', dbRules), 'SAR 800 · $213.33');
});

test('Admin manual USD override displays override and clearing returns to automatic 3.75 conversion', () => {
  const yukonOverride = { id: 10, name: 'GMC Yukon', price: 'SAR 1400', priceUsd: '300' };
  assert.equal(formatCarDayPriceForLang(yukonOverride, 'en'), 'SAR 1,400 · $300.00');
  assert.deepEqual(resolveUsdDisplay('SAR 1400', '300'), { amount: 300, isOverride: true });

  const yukonCleared = { id: 10, name: 'GMC Yukon', price: 'SAR 1400', priceUsd: '' };
  assert.equal(formatCarDayPriceForLang(yukonCleared, 'en'), 'SAR 1,400 · $373.33');
  assert.deepEqual(resolveUsdDisplay('SAR 1400', ''), { amount: 373.33, isOverride: false });
});

test('Custom vehicles and initialCars Elite Collection display consistent SAR and 3.75 USD conversion', () => {
  const customCar = { id: 99, name: 'Custom Luxury', price: 'SAR 1000', priceUsd: '' };
  assert.equal(formatCarDayPriceForLang(customCar, 'en'), 'SAR 1,000 · $266.67');

  const elite = getEliteCollectionCars(initialCars);
  const seededYukon = elite.find((c) => c.name === 'GMC Yukon');
  assert.ok(seededYukon);
  assert.equal(seededYukon.priceUsd, '');
  assert.equal(formatCarDayPriceForLang(seededYukon, 'en'), 'SAR 1,400 · $373.33');

  for (const bad of ['abc', '-10', '0', 'NaN', '-0.5']) {
    assert.equal(parseOptionalPositiveUsd(bad).valid, false, `${bad} must be rejected`);
  }
  assert.deepEqual(parseOptionalPositiveUsd(''), { valid: true, value: null });
  assert.deepEqual(parseOptionalPositiveUsd('373.33'), { valid: true, value: 373.33 });
});
