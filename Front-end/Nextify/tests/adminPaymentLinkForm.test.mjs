import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerWhatsAppMessage,
  buildCustomerWhatsAppUrl,
  validateAdminPaymentLinkForm,
} from '../src/pages/admin/adminPaymentLinkHelpers.js';

test('validateAdminPaymentLinkForm accepts amount-only submissions and empty optional fields', () => {
  const res = validateAdminPaymentLinkForm({
    amount: '350',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    vehicleName: '',
    vehicleType: '',
    notes: '',
  });
  assert.equal(res.ok, true);
  assert.equal(res.payload.amount, 350);
  assert.equal(res.payload.customerName, '');
  assert.equal(res.payload.customerEmail, '');
  assert.equal(res.payload.customerPhone, '');
  assert.equal(res.payload.vehicleName, '');
});

test('validateAdminPaymentLinkForm rejects invalid amounts and invalid non-empty optional fields', () => {
  assert.equal(validateAdminPaymentLinkForm({ amount: '' }).ok, false);
  assert.equal(validateAdminPaymentLinkForm({ amount: 0 }).ok, false);
  assert.equal(validateAdminPaymentLinkForm({ amount: -10 }).ok, false);
  assert.equal(validateAdminPaymentLinkForm({ amount: 500001 }).ok, false);
  assert.equal(validateAdminPaymentLinkForm({ amount: 200, customerName: 'A' }).ok, false);
  assert.equal(validateAdminPaymentLinkForm({ amount: 200, customerEmail: 'bad-email' }).ok, false);
  assert.equal(validateAdminPaymentLinkForm({ amount: 200, customerPhone: '12345' }).ok, false);
  assert.equal(validateAdminPaymentLinkForm({ amount: 200, vehicleName: 'X' }).ok, false);
});

test('validateAdminPaymentLinkForm accepts full valid customer and vehicle details', () => {
  const res = validateAdminPaymentLinkForm({
    amount: '1250.5',
    customerName: 'Fahad Al-Harbi',
    customerEmail: 'fahad@example.com',
    customerPhone: '055 123 4567',
    vehicleName: 'GMC Yukon Denali',
    vehicleType: 'Luxury SUV',
    notes: 'Riyadh Airport',
  });
  assert.equal(res.ok, true);
  assert.equal(res.payload.amount, 1250.5);
  assert.equal(res.payload.customerName, 'Fahad Al-Harbi');
});

test('WhatsApp message omits empty greeting and vehicle lines, and URL works without phone', () => {
  const minimalMsg = buildCustomerWhatsAppMessage({
    customerName: '',
    bookingNumber: 'NXT-20261221-TEST1',
    vehicleName: '',
    amount: 500,
    paymentUrl: 'https://www.nextifylimo.com/payment?bookingId=123#ct=abc',
  });
  assert.ok(!minimalMsg.includes('Hello '));
  assert.ok(!minimalMsg.includes('Vehicle:'));
  assert.ok(minimalMsg.includes('Booking Reference: NXT-20261221-TEST1'));
  assert.ok(minimalMsg.includes('Amount Due: SAR 500'));

  const urlNoPhone = buildCustomerWhatsAppUrl({
    phone: '',
    customerName: '',
    bookingNumber: 'NXT-20261221-TEST1',
    vehicleName: '',
    amount: 500,
    paymentUrl: 'https://www.nextifylimo.com/payment?bookingId=123#ct=abc',
  });
  assert.ok(urlNoPhone.startsWith('https://wa.me/?text='));

  const urlWithSaudiPhone = buildCustomerWhatsAppUrl({
    phone: '055 123 4567',
    customerName: 'Sami',
    bookingNumber: 'NXT-20261221-TEST2',
    vehicleName: 'Mercedes S-Class',
    amount: 1200,
    paymentUrl: 'https://www.nextifylimo.com/payment?bookingId=456#ct=def',
  });
  assert.ok(urlWithSaudiPhone.startsWith('https://wa.me/966551234567?text='));
  const decoded = decodeURIComponent(urlWithSaudiPhone.split('?text=')[1]);
  assert.ok(decoded.includes('Hello Sami,'));
  assert.ok(decoded.includes('Vehicle: Mercedes S-Class'));
});
