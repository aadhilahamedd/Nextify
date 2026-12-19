import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const checkoutPath = path.resolve(import.meta.dirname, '../src/pages/MockPaymentCheckout.jsx');
const src = fs.readFileSync(checkoutPath, 'utf8');

test('MockPaymentCheckout uses mountedRef so setBooking does not cancel in-flight createPaymentAPI', () => {
  assert.match(src, /const mountedRef = useRef\(true\)/);
  assert.match(src, /createPaymentAPI\([\s\S]*?\.then\(\(res\) => \{\s*if \(!mountedRef\.current\) return;/);
  assert.match(src, /getPublicPayBookingAPI\([\s\S]*?\.then\(\(res\) => \{\s*if \(!mountedRef\.current\) return;/);
  // Ensure the bootstrap effect does not set a local cancelled flag on booking state updates
  assert.doesNotMatch(src, /if \(bootstrapped\.current\) return;\s*let cancelled = false;/);
});

test('MockPaymentCheckout only shows Demo payment subtitle for explicit mock provider, never while loading Moyasar', () => {
  assert.match(src, /const subtitle = checkout\?\.provider === 'mock'\s*\?\s*t\('payment\.demo'\)/);
  assert.doesNotMatch(src, /const subtitle = !isMoyasar\s*\?\s*t\('payment\.demo'\)/);
});
