const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeWhatsAppPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('05')) {
    digits = `966${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Validates the Admin Generate Payment Link form.
 * Only `amount` (1–500,000 SAR) is required; all other fields are optional
 * and validated only when non-empty.
 */
export function validateAdminPaymentLinkForm(form = {}) {
  const parsedAmount = Number(form.amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 500000) {
    return { ok: false, error: 'Please enter a valid amount between 1 and 500,000 SAR.' };
  }

  const customerName = String(form.customerName || '').trim();
  const customerEmail = String(form.customerEmail || '').trim();
  const customerPhone = String(form.customerPhone || '').trim();
  const vehicleName = String(form.vehicleName || '').trim();
  const vehicleType = String(form.vehicleType || '').trim();
  const notes = String(form.notes || '').trim();
  const phoneDigits = normalizeWhatsAppPhone(customerPhone);

  if (customerName && customerName.length < 2) {
    return { ok: false, error: 'Customer name must be at least 2 characters when provided.' };
  }
  if (customerEmail && !EMAIL_RE.test(customerEmail)) {
    return { ok: false, error: 'Please enter a valid customer email address.' };
  }
  if (customerPhone && (phoneDigits.length < 8 || phoneDigits.length > 15)) {
    return { ok: false, error: 'Please enter a valid customer phone / WhatsApp number.' };
  }
  if (vehicleName && vehicleName.length < 2) {
    return { ok: false, error: 'Car details must be at least 2 characters when provided.' };
  }

  return {
    ok: true,
    payload: {
      amount: parsedAmount,
      customerName,
      customerEmail,
      customerPhone,
      vehicleName,
      vehicleType,
      vehicleCarId: form.vehicleCarId ? Number(form.vehicleCarId) : undefined,
      notes,
    },
  };
}

export function buildCustomerWhatsAppMessage({ customerName, bookingNumber, vehicleName, amount, paymentUrl }) {
  const cleanName = String(customerName || '').trim();
  const cleanVehicle = String(vehicleName || '').trim();
  const lines = [];

  if (cleanName) {
    lines.push(`Hello ${cleanName},`, '');
  }

  lines.push('Thank you for booking with Nextify Limo.');
  if (bookingNumber) {
    lines.push(`Booking Reference: ${bookingNumber}`);
  }
  if (cleanVehicle) {
    lines.push(`Vehicle: ${cleanVehicle}`);
  }
  lines.push(
    `Amount Due: SAR ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`,
    '',
    'Please complete your secure online payment using the link below:',
    paymentUrl
  );

  return lines.join('\n');
}

export function buildCustomerWhatsAppUrl({ phone, customerName, bookingNumber, vehicleName, amount, paymentUrl }) {
  const digits = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(
    buildCustomerWhatsAppMessage({ customerName, bookingNumber, vehicleName, amount, paymentUrl })
  );
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
