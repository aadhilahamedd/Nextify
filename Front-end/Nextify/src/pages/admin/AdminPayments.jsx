import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createAdminPaymentLinkAPI, getCarsAPI, getPaymentsAPI } from '../../Services/allAPI';
import { PAYMENT_STATUS_COLORS, formatDate, refreshBtnStyle, sectionCardStyle } from './adminHelpers';

const SAR_TO_USD_RATE = 3.75;

const EMPTY_FORM = {
  amount: '',
  customerName: '',
  customerEmail: '',
  customerPhone: '',
  vehicleCarId: '',
  vehicleName: '',
  vehicleType: '',
  notes: '',
};

const primaryGoldBtnStyle = {
  padding: '9px 18px',
  borderRadius: '10px',
  border: 'none',
  background: 'linear-gradient(135deg, #a88448 0%, #c8a261 100%)',
  color: '#0a0a0a',
  fontWeight: 700,
  fontSize: '13px',
  cursor: 'pointer',
};

const inputStyle = {
  width: '100%',
  padding: '10px 14px',
  borderRadius: '10px',
  border: '1px solid rgba(255,255,255,0.14)',
  background: '#0d0d10',
  color: '#ffffff',
  fontSize: '14px',
  boxSizing: 'border-box',
};

const labelStyle = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.6px',
  color: 'rgba(255,255,255,0.68)',
  marginBottom: '6px',
};

function isInternalTestPayment(payment) {
  if (!payment) return false;
  if (payment.booking?.isInternalPaymentTest) return true;
  return String(payment.bookingNumber || '').toUpperCase().startsWith('NXT-TEST-');
}

function normalizeWhatsAppPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('05')) {
    digits = `966${digits.slice(1)}`;
  }
  return digits;
}

function buildCustomerWhatsAppUrl({ phone, customerName, bookingNumber, vehicleName, amount, paymentUrl }) {
  const digits = normalizeWhatsAppPhone(phone);
  const lines = [
    `Hello ${customerName},`,
    '',
    'Thank you for booking with Nextify Limo.',
    `Booking Reference: ${bookingNumber}`,
    `Vehicle: ${vehicleName}`,
    `Amount Due: SAR ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`,
    '',
    'Please complete your secure online payment using the link below:',
    paymentUrl,
  ];
  const encoded = encodeURIComponent(lines.join('\n'));
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export default function AdminPayments() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [cars, setCars] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [generated, setGenerated] = useState(null);
  const [copied, setCopied] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const paymentsRes = await getPaymentsAPI();
    if (paymentsRes?.status === 200) {
      const list = Array.isArray(paymentsRes.data?.payments) ? paymentsRes.data.payments : [];
      setPayments(list.filter((item) => !isInternalTestPayment(item)));
    } else {
      setError(paymentsRes?.error || 'Failed to load payments.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPaymentsAPI().then((paymentsRes) => {
      if (cancelled) return;
      if (paymentsRes?.status === 200) {
        const list = Array.isArray(paymentsRes.data?.payments) ? paymentsRes.data.payments : [];
        setPayments(list.filter((item) => !isInternalTestPayment(item)));
      } else {
        setError(paymentsRes?.error || 'Failed to load payments.');
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!modalOpen || cars.length > 0) return;
    let cancelled = false;
    getCarsAPI().then((res) => {
      if (!cancelled && res?.status === 200 && Array.isArray(res.data)) {
        setCars(res.data);
      }
    });
    return () => { cancelled = true; };
  }, [modalOpen, cars.length]);

  const openModal = () => {
    setForm(EMPTY_FORM);
    setFormError('');
    setGenerated(null);
    setCopied(false);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
  };

  const handleCarSelect = (e) => {
    const selectedId = e.target.value;
    if (!selectedId) {
      setForm((prev) => ({ ...prev, vehicleCarId: '' }));
      return;
    }
    const car = cars.find((c) => String(c.id ?? c._id) === selectedId);
    if (car) {
      setForm((prev) => ({
        ...prev,
        vehicleCarId: Number.isInteger(Number(car.id)) ? String(car.id) : '',
        vehicleName: car.name || prev.vehicleName,
        vehicleType: car.type || '',
      }));
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    const parsedAmount = Number(form.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 500000) {
      setFormError('Please enter a valid amount between 1 and 500,000 SAR.');
      return;
    }
    if (form.customerName.trim().length < 2) {
      setFormError('Please enter the customer name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail.trim())) {
      setFormError('Please enter a valid customer email address.');
      return;
    }
    if (form.customerPhone.replace(/\D/g, '').length < 8) {
      setFormError('Please enter a valid customer phone / WhatsApp number.');
      return;
    }
    if (form.vehicleName.trim().length < 2) {
      setFormError('Please select a vehicle or enter car details.');
      return;
    }

    setSubmitting(true);
    const res = await createAdminPaymentLinkAPI({
      amount: parsedAmount,
      customerName: form.customerName.trim(),
      customerEmail: form.customerEmail.trim(),
      customerPhone: form.customerPhone.trim(),
      vehicleName: form.vehicleName.trim(),
      vehicleType: form.vehicleType.trim(),
      vehicleCarId: form.vehicleCarId ? Number(form.vehicleCarId) : undefined,
      notes: form.notes.trim(),
    });
    setSubmitting(false);

    if (res?.status === 200 || res?.status === 201) {
      setGenerated({
        paymentUrl: res.data?.paymentUrl || '',
        expiresAt: res.data?.expiresAt || null,
        bookingNumber: res.data?.booking?.bookingNumber || res.data?.payment?.bookingNumber || '',
        amount: res.data?.payment?.amount ?? parsedAmount,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        vehicleName: form.vehicleName.trim(),
      });
      setCopied(false);
      fetchAll();
      return;
    }

    setFormError(res?.data?.message || res?.error || 'Could not generate payment link.');
  };

  const handleCopyLink = async () => {
    if (!generated?.paymentUrl) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(generated.paymentUrl);
      } else {
        const area = document.createElement('textarea');
        area.value = generated.paymentUrl;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const parsedPreviewAmount = Number(form.amount);
  const usdPreview =
    Number.isFinite(parsedPreviewAmount) && parsedPreviewAmount > 0
      ? (parsedPreviewAmount / SAR_TO_USD_RATE).toFixed(2)
      : '';

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Recent Payments</h1>
          <p>Customer checkout records linked to bookings</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" onClick={openModal} style={primaryGoldBtnStyle}>
            + Generate Payment Link
          </button>
          <button type="button" onClick={fetchAll} style={refreshBtnStyle}>
            Refresh
          </button>
        </div>
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="generate-payment-link-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(0, 0, 0, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={closeModal}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '560px',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: '#141418',
              border: '1px solid rgba(200, 162, 97, 0.35)',
              borderRadius: '16px',
              padding: '24px',
              color: '#ffffff',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div>
                <h2 id="generate-payment-link-title" style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: '#f6d26e' }}>
                  Generate WhatsApp Payment Link
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'rgba(255,255,255,0.55)' }}>
                  Create a secure Moyasar checkout link for a WhatsApp customer booking.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                style={{
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'transparent',
                  color: '#fff',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  cursor: 'pointer',
                  fontSize: '16px',
                }}
              >
                ×
              </button>
            </div>

            {generated ? (
              <div>
                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    background: 'rgba(46, 204, 113, 0.12)',
                    border: '1px solid rgba(46, 204, 113, 0.35)',
                    color: '#86efac',
                    fontSize: '13px',
                    marginBottom: '16px',
                  }}
                >
                  Payment link generated for <strong>{generated.customerName}</strong> ({generated.bookingNumber}) — <strong>SAR {generated.amount}</strong>.
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={labelStyle}>Customer Payment Link</label>
                  <input
                    type="text"
                    readOnly
                    value={generated.paymentUrl}
                    onFocus={(e) => e.target.select()}
                    style={{ ...inputStyle, fontSize: '12px', color: '#f6d26e' }}
                  />
                  {generated.expiresAt && (
                    <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.45)', marginTop: '6px' }}>
                      Valid until {formatDate(generated.expiresAt)}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '18px' }}>
                  <button type="button" onClick={handleCopyLink} style={primaryGoldBtnStyle}>
                    {copied ? 'Copied!' : 'Copy Payment Link'}
                  </button>
                  <a
                    href={buildCustomerWhatsAppUrl({
                      phone: generated.customerPhone,
                      customerName: generated.customerName,
                      bookingNumber: generated.bookingNumber,
                      vehicleName: generated.vehicleName,
                      amount: generated.amount,
                      paymentUrl: generated.paymentUrl,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      padding: '9px 18px',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#25D366',
                      color: '#081b0f',
                      fontWeight: 700,
                      fontSize: '13px',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    Send via WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setGenerated(null);
                      setForm(EMPTY_FORM);
                      setFormError('');
                    }}
                    style={refreshBtnStyle}
                  >
                    Create Another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleGenerate} noValidate>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                  <div>
                    <label htmlFor="plink-amount" style={labelStyle}>Amount (SAR) *</label>
                    <input
                      id="plink-amount"
                      type="number"
                      min="1"
                      max="500000"
                      step="0.01"
                      required
                      value={form.amount}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      placeholder="e.g. 1200"
                      style={inputStyle}
                    />
                    {usdPreview && (
                      <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.45)', marginTop: '4px' }}>
                        ≈ ${usdPreview} USD
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="plink-name" style={labelStyle}>Customer Name *</label>
                    <input
                      id="plink-name"
                      type="text"
                      required
                      maxLength={100}
                      value={form.customerName}
                      onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                      placeholder="e.g. Mohammed Al-Otaibi"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label htmlFor="plink-email" style={labelStyle}>Customer Email *</label>
                    <input
                      id="plink-email"
                      type="email"
                      required
                      maxLength={160}
                      value={form.customerEmail}
                      onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                      placeholder="customer@example.com"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label htmlFor="plink-phone" style={labelStyle}>Customer Phone (WhatsApp) *</label>
                    <input
                      id="plink-phone"
                      type="tel"
                      required
                      maxLength={32}
                      value={form.customerPhone}
                      onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                      placeholder="+966 5X XXX XXXX"
                      style={inputStyle}
                    />
                  </div>
                </div>

                {cars.length > 0 && (
                  <div style={{ marginTop: '14px' }}>
                    <label htmlFor="plink-fleet" style={labelStyle}>Select Vehicle from Fleet (optional)</label>
                    <select
                      id="plink-fleet"
                      value={form.vehicleCarId}
                      onChange={handleCarSelect}
                      style={inputStyle}
                    >
                      <option value="">— Choose a fleet vehicle or type below —</option>
                      {cars.map((car) => (
                        <option key={car._id || car.id || car.name} value={String(car.id ?? car._id)}>
                          {car.name}{car.type ? ` (${car.type})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div style={{ marginTop: '14px' }}>
                  <label htmlFor="plink-car" style={labelStyle}>Car Details *</label>
                  <input
                    id="plink-car"
                    type="text"
                    required
                    maxLength={120}
                    value={form.vehicleName}
                    onChange={(e) => setForm({ ...form, vehicleName: e.target.value })}
                    placeholder="e.g. GMC Yukon Denali — VIP Chauffeur"
                    style={inputStyle}
                  />
                </div>

                <div style={{ marginTop: '14px' }}>
                  <label htmlFor="plink-notes" style={labelStyle}>Trip / Booking Notes (optional)</label>
                  <textarea
                    id="plink-notes"
                    rows={2}
                    maxLength={300}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="e.g. Riyadh Airport to Olaya — 25 Dec, 8:00 PM"
                    style={{ ...inputStyle, resize: 'vertical' }}
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    style={{
                      marginTop: '14px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'rgba(245, 87, 108, 0.14)',
                      border: '1px solid rgba(245, 87, 108, 0.4)',
                      color: '#fda4af',
                      fontSize: '13px',
                    }}
                  >
                    {formError}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                  <button type="button" onClick={closeModal} style={refreshBtnStyle} disabled={submitting}>
                    Cancel
                  </button>
                  <button type="submit" style={primaryGoldBtnStyle} disabled={submitting}>
                    {submitting ? 'Generating...' : 'Generate Payment Link'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <div style={sectionCardStyle}>
        {loading && (
          <p style={{ color: 'rgba(255,255,255,0.5)', textAlign: 'center', margin: '24px 0' }}>
            Loading payments...
          </p>
        )}

        {error && (
          <div
            style={{
              padding: '14px 18px',
              borderRadius: '10px',
              background: 'rgba(245, 87, 108, 0.12)',
              border: '1px solid rgba(245, 87, 108, 0.35)',
              color: '#8e8e8e',
              marginBottom: '16px',
            }}
          >
            {error}
          </div>
        )}

        {!loading && !error && payments.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'rgba(255,255,255,0.4)' }}>
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>💳</div>
            <p style={{ margin: 0 }}>No payments yet.</p>
          </div>
        )}

        {!loading && payments.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {payments.map((payment) => {
              const status = payment.status || 'PENDING';
              const customer = payment.booking?.customer?.name;
              const vehicleName = payment.booking?.vehicle?.name;
              const isAdminLink = Boolean(payment.booking?.isAdminPaymentLink);
              const canViewBooking = Boolean(payment.bookingNumber) && (!isAdminLink || status === 'PAID');
              return (
                <div
                  key={payment._id}
                  style={{
                    background: 'rgba(0,0,0,0.25)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    padding: '18px 20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '16px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 700, fontSize: 15 }}>{payment.bookingNumber}</span>
                      {isAdminLink && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                            padding: '3px 8px',
                            borderRadius: 20,
                            background: 'rgba(200, 162, 97, 0.2)',
                            color: '#f6d26e',
                          }}
                        >
                          PAYMENT LINK
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          padding: '3px 8px',
                          borderRadius: 20,
                          background: `${PAYMENT_STATUS_COLORS[status] || '#ffffff'}22`,
                          color: PAYMENT_STATUS_COLORS[status] || '#ffffff',
                        }}
                      >
                        {status}
                      </span>
                    </div>
                    <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13 }}>
                      {customer ? `${customer} · ` : ''}
                      {vehicleName ? `${vehicleName} · ` : ''}
                      {payment.provider || 'mock'}
                      {payment.providerReference ? ` · ${payment.providerReference}` : ''}
                    </div>
                    <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12, marginTop: 4 }}>
                      {formatDate(payment.createdAt)}
                      {canViewBooking && (
                        <>
                          {' · '}
                          <Link
                            to={`/admin/bookings?booking=${encodeURIComponent(payment.bookingNumber)}`}
                            style={{ color: '#eeb012', textDecoration: 'none' }}
                          >
                            View booking
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#eeb012' }}>
                    {payment.amount} {payment.currency || 'SAR'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
