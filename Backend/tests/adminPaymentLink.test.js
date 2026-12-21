const assert = require('assert');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const User = require('../models/User');
const jwtMiddleware = require('../middleware/jwtMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const paymentController = require('../controllers/paymentController');
const bookingController = require('../controllers/bookingController');
const { getJwtSecret } = require('../utils/jwtSecret');
const { verifyCheckoutToken } = require('../utils/checkoutToken');

let passed = 0;
let failed = 0;

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function makeQueryMock(value) {
  return {
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    lean: async () => value,
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

async function runMiddlewareChain(middlewares, req, res) {
  let idx = 0;
  let passedAll = false;
  let capturedErr = null;
  let pendingPromise = Promise.resolve();

  function next(err) {
    if (err) {
      capturedErr = err;
      return Promise.resolve();
    }
    const fn = middlewares[idx++];
    if (!fn) {
      passedAll = true;
      return Promise.resolve();
    }
    const step = Promise.resolve().then(() => fn(req, res, next));
    pendingPromise = pendingPromise.then(() => step);
    return step;
  }

  await next();
  let prev = null;
  while (prev !== pendingPromise) {
    prev = pendingPromise;
    await prev;
  }
  return { passed: passedAll, err: capturedErr };
}

async function check(name, fn) {
  const origProvider = process.env.PAYMENT_PROVIDER;
  const origFrontendUrl = process.env.FRONTEND_URL;
  const origUserFindById = User.findById;
  const origBookingSave = Booking.prototype.save;
  const origBookingFind = Booking.find;
  const origBookingFindOne = Booking.findOne;
  const origBookingFindById = Booking.findById;
  const origBookingFindOneAndUpdate = Booking.findOneAndUpdate;
  const origBookingDeleteOne = Booking.deleteOne;
  const origPaymentFind = Payment.find;
  const origPaymentFindOne = Payment.findOne;
  const origPaymentCreate = Payment.create;
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n  ${err.message}`);
  } finally {
    if (origProvider === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = origProvider;
    if (origFrontendUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = origFrontendUrl;
    User.findById = origUserFindById;
    Booking.prototype.save = origBookingSave;
    Booking.find = origBookingFind;
    Booking.findOne = origBookingFindOne;
    Booking.findById = origBookingFindById;
    Booking.findOneAndUpdate = origBookingFindOneAndUpdate;
    Booking.deleteOne = origBookingDeleteOne;
    Payment.find = origPaymentFind;
    Payment.findOne = origPaymentFindOne;
    Payment.create = origPaymentCreate;
  }
}

async function run() {
  await check('1. Route POST /api/admin/payments/link enforces paymentCreateLimiter, jwtMiddleware, and adminMiddleware', async () => {
    const routeSrc = fs.readFileSync(path.join(__dirname, '../routes/route.js'), 'utf8');
    assert.ok(
      /router\.post\(['"]\/api\/admin\/payments\/link['"],\s*paymentCreateLimiter,\s*jwtMiddleware,\s*adminMiddleware,\s*paymentController\.createAdminPaymentLink\)/.test(routeSrc),
      'POST /api/admin/payments/link must use paymentCreateLimiter, jwtMiddleware, and adminMiddleware',
    );

    // Unauthenticated -> 401
    const unauthRes = makeRes();
    const unauthRun = await runMiddlewareChain([jwtMiddleware, adminMiddleware], { headers: {} }, unauthRes);
    assert.strictEqual(unauthRun.passed, false);
    assert.strictEqual(unauthRes.statusCode, 401);

    // Non-admin user JWT -> 403
    const userId = new mongoose.Types.ObjectId().toString();
    const userToken = jwt.sign({ userId, role: 'user' }, getJwtSecret());
    User.findById = () => makeQueryMock({ _id: userId, role: 'user' });
    const userRes = makeRes();
    const userRun = await runMiddlewareChain(
      [jwtMiddleware, adminMiddleware],
      { headers: { authorization: `Bearer ${userToken}` } },
      userRes
    );
    assert.strictEqual(userRun.passed, false);
    assert.strictEqual(userRes.statusCode, 403);

    // Forged admin JWT when DB role is user -> 403
    const forgedToken = jwt.sign({ userId, role: 'admin' }, getJwtSecret());
    const forgedRes = makeRes();
    const forgedRun = await runMiddlewareChain(
      [jwtMiddleware, adminMiddleware],
      { headers: { authorization: `Bearer ${forgedToken}` } },
      forgedRes
    );
    assert.strictEqual(forgedRun.passed, false);
    assert.strictEqual(forgedRes.statusCode, 403);
  });

  await check('2. Validation rejects invalid amount (<=0, >500000, NaN) and invalid non-empty optional fields with 400', async () => {
    const invalidPayloads = [
      { amount: 0 },
      { amount: -50 },
      { amount: 500001 },
      { amount: 'abc' },
      { amount: 500, customerName: 'A' },
      { amount: 500, customerEmail: 'not-an-email' },
      { amount: 500, customerPhone: '123' },
      { amount: 500, customerPhone: '12345678901234567890' },
      { amount: 500, vehicleName: 'X' },
    ];

    for (const body of invalidPayloads) {
      const res = makeRes();
      await paymentController.createAdminPaymentLink({ body }, res, (err) => { if (err) throw err; });
      assert.strictEqual(res.statusCode, 400, `Expected 400 for ${JSON.stringify(body)}`);
    }
  });

  await check('2b. Payment link succeeds with amount only and when each optional field is omitted independently', async () => {
    process.env.PAYMENT_PROVIDER = 'mock';
    process.env.FRONTEND_URL = 'https://www.nextifylimo.com';

    let savedBooking = null;
    Booking.findOne = async () => null;
    Booking.prototype.save = async function saveStub() {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      savedBooking = this;
      return this;
    };
    Booking.findById = async () => savedBooking;
    Booking.findOneAndUpdate = async () => savedBooking;
    Payment.findOne = () => makeQueryMock(null);
    Payment.create = async (doc) => ({
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...doc,
    });

    const cases = [
      { label: 'amount only', body: { amount: 250 } },
      { label: 'empty optional strings', body: { amount: 300, customerName: '', customerEmail: '', customerPhone: '', vehicleName: '', notes: '' } },
      { label: 'omitted name only', body: { amount: 400, customerEmail: 'guest@example.com', customerPhone: '+966551234567', vehicleName: 'Lexus ES 350' } },
      { label: 'omitted email only', body: { amount: 450, customerName: 'Omar', customerPhone: '+966551234567', vehicleName: 'Lexus ES 350' } },
      { label: 'omitted phone only', body: { amount: 500, customerName: 'Omar', customerEmail: 'omar@example.com', vehicleName: 'Lexus ES 350' } },
      { label: 'omitted vehicle only', body: { amount: 550, customerName: 'Omar', customerEmail: 'omar@example.com', customerPhone: '+966551234567' } },
    ];

    for (const tc of cases) {
      savedBooking = null;
      const res = makeRes();
      await paymentController.createAdminPaymentLink({ body: tc.body }, res, (err) => { if (err) throw err; });
      assert.strictEqual(res.statusCode, 201, `Expected 201 for ${tc.label}, got ${res.statusCode}: ${JSON.stringify(res.body)}`);
      assert.strictEqual(savedBooking.isAdminPaymentLink, true);
      assert.strictEqual(savedBooking.pricing.totalAmount, tc.body.amount);
      assert.ok(res.body?.data?.paymentUrl?.includes('#ct='));
    }

    // Verify amount-only fallback labels do not weaken Mongoose required fields
    savedBooking = null;
    const onlyAmountRes = makeRes();
    await paymentController.createAdminPaymentLink({ body: { amount: 150 } }, onlyAmountRes, (err) => { if (err) throw err; });
    assert.strictEqual(onlyAmountRes.statusCode, 201);
    assert.strictEqual(savedBooking.customer.name, 'WhatsApp Customer');
    assert.strictEqual(savedBooking.customer.email, 'whatsapp-link@nextifylimo.invalid');
    assert.strictEqual(savedBooking.customer.mobile, 'N/A');
    assert.strictEqual(savedBooking.vehicle.name, 'Unspecified Vehicle');
  });

  await check('3. Valid admin request creates booking, pending payment, 48h hashed token, normalizes Saudi phone, and omits token hash from response', async () => {
    process.env.PAYMENT_PROVIDER = 'mock';
    process.env.FRONTEND_URL = 'https://www.nextifylimo.com';

    let savedBooking = null;
    let createdPayment = null;

    Booking.findOne = async () => null;
    Booking.prototype.save = async function saveStub() {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      savedBooking = this;
      return this;
    };
    Booking.findById = async () => savedBooking;
    Booking.findOneAndUpdate = async () => savedBooking;
    Payment.findOne = () => makeQueryMock(null);
    Payment.create = async (doc) => {
      createdPayment = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...doc,
      };
      return createdPayment;
    };

    const longNotes = 'A'.repeat(400);
    const beforeMs = Date.now();
    const res = makeRes();
    await paymentController.createAdminPaymentLink(
      {
        body: {
          amount: 1450.5,
          customerName: 'Fahad Al-Qahtani',
          customerEmail: 'FAHAD@Example.com',
          customerPhone: '055 123 4567',
          vehicleName: 'GMC Yukon Denali',
          vehicleType: 'Luxury SUV',
          notes: longNotes,
        },
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.strictEqual(res.statusCode, 201);
    assert.ok(savedBooking, 'Booking should be saved');
    assert.strictEqual(savedBooking.isAdminPaymentLink, true);
    assert.strictEqual(savedBooking.isInternalPaymentTest, false);
    assert.strictEqual(savedBooking.pricing.totalAmount, 1450.5);
    assert.strictEqual(savedBooking.customer.name, 'Fahad Al-Qahtani');
    assert.strictEqual(savedBooking.customer.email, 'fahad@example.com');
    assert.strictEqual(savedBooking.customer.mobile, '+966551234567');
    assert.strictEqual(savedBooking.vehicle.name, 'GMC Yukon Denali');
    assert.strictEqual(savedBooking.specialRequests.length, 300);

    // Expiry should be ~48 hours
    const ttlMs = savedBooking.checkoutTokenExpiresAt.getTime() - beforeMs;
    assert.ok(ttlMs > 47.9 * 60 * 60 * 1000 && ttlMs < 48.1 * 60 * 60 * 1000, 'Expected ~48h TTL');

    // Token hash must NEVER leak in API response
    const serialized = JSON.stringify(res.body);
    assert.ok(!serialized.includes('checkoutTokenHash'));
    assert.ok(!serialized.includes(savedBooking.checkoutTokenHash));

    assert.ok(createdPayment, 'Pending payment should be created');
    assert.strictEqual(createdPayment.amount, 1450.5);
    assert.strictEqual(createdPayment.currency, 'SAR');

    const url = res.body?.data?.paymentUrl || '';
    assert.ok(url.startsWith(`https://www.nextifylimo.com/payment?bookingId=${savedBooking._id}#ct=`));
    const rawToken = decodeURIComponent(url.split('#ct=')[1] || '');
    assert.notStrictEqual(rawToken, savedBooking.checkoutTokenHash, 'Only token hash may be stored in MongoDB');
    assert.strictEqual(
      verifyCheckoutToken(rawToken, savedBooking.checkoutTokenHash, savedBooking.checkoutTokenExpiresAt),
      true,
      'Generated checkout token must verify against saved booking hash'
    );
  });

  await check('4. Duplicate submission within 60 seconds is rejected with 409 and creates no extra booking or payment', async () => {
    let saveCalls = 0;
    Booking.findOne = async () => ({ _id: new mongoose.Types.ObjectId(), bookingNumber: 'NXT-EXISTING' });
    Booking.prototype.save = async function saveStub() {
      saveCalls += 1;
      return this;
    };

    const res = makeRes();
    await paymentController.createAdminPaymentLink(
      {
        body: {
          amount: 1000,
          customerName: 'Nasser',
          customerEmail: 'nasser@example.com',
          customerPhone: '+966551234567',
          vehicleName: 'Mercedes S-Class',
        },
      },
      res,
      (err) => { if (err) throw err; }
    );

    assert.strictEqual(res.statusCode, 409);
    assert.strictEqual(saveCalls, 0);
  });

  await check('5. Orphaned unpaid booking is cleaned up if createOrReuseCheckout throws', async () => {
    process.env.PAYMENT_PROVIDER = 'mock';
    let deletedFilter = null;
    Booking.findOne = async () => null;
    Booking.prototype.save = async function saveStub() {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      return this;
    };
    Booking.findById = async () => { throw new Error('Simulated checkout error'); };
    Booking.deleteOne = async (filter) => {
      deletedFilter = filter;
      return { deletedCount: 1 };
    };

    let caughtErr = null;
    const res = makeRes();
    await paymentController.createAdminPaymentLink(
      {
        body: {
          amount: 800,
          customerName: 'Khalid',
          customerEmail: 'khalid@example.com',
          customerPhone: '+966551234567',
          vehicleName: 'Lexus ES 350',
        },
      },
      res,
      (err) => { caughtErr = err; }
    );

    assert.ok(caughtErr, 'Error should propagate to next(err)');
    assert.ok(deletedFilter && deletedFilter.isAdminPaymentLink === true && deletedFilter.paymentStatus === 'PENDING');
  });

  await check('6. Expired and invalid tokens are rejected with 403 on both getPublicPayBooking and createPayment', async () => {
    process.env.PAYMENT_PROVIDER = 'mock';
    const bookingId = new mongoose.Types.ObjectId();
    const expiredBooking = {
      _id: bookingId,
      bookingNumber: 'NXT-LINK-EXP',
      isAdminPaymentLink: true,
      isInternalPaymentTest: false,
      paymentStatus: 'PENDING',
      bookingStatus: 'PAYMENT_PENDING',
      pricing: { totalAmount: 900, currency: 'SAR' },
      checkoutTokenHash: 'a'.repeat(64),
      checkoutTokenExpiresAt: new Date(Date.now() - 1000), // expired 1s ago
    };

    Booking.findById = () => makeQueryMock(expiredBooking);

    // Expired/wrong token on GET /api/bookings/pay/:id
    const payPageRes = makeRes();
    await bookingController.getPublicPayBooking(
      { params: { id: String(bookingId) }, headers: { 'x-checkout-token': 'some-invalid-or-expired-token-123456' } },
      payPageRes,
      (err) => { if (err) throw err; }
    );
    assert.strictEqual(payPageRes.statusCode, 403);

    // Expired/wrong token on POST /api/payments/create
    const createPayRes = makeRes();
    await paymentController.createPayment(
      { body: { bookingId: String(bookingId) }, headers: { 'x-checkout-token': 'some-invalid-or-expired-token-123456' } },
      createPayRes,
      (err) => { if (err) throw err; }
    );
    assert.strictEqual(createPayRes.statusCode, 403);
  });

  await check('7. Amount tampering in createPayment is ignored and PAID admin payment link rejects duplicate payment with 409', async () => {
    process.env.PAYMENT_PROVIDER = 'mock';
    process.env.FRONTEND_URL = 'https://www.nextifylimo.com';

    let savedBooking = null;
    let createdAmount = null;

    Booking.findOne = async () => null;
    Booking.prototype.save = async function saveStub() {
      if (!this._id) this._id = new mongoose.Types.ObjectId();
      savedBooking = this;
      return this;
    };
    Booking.findById = () => makeQueryMock(savedBooking);
    Booking.findOneAndUpdate = async () => savedBooking;
    Payment.findOne = () => makeQueryMock(null);
    Payment.create = async (doc) => {
      createdAmount = doc.amount;
      return { _id: new mongoose.Types.ObjectId(), createdAt: new Date(), updatedAt: new Date(), ...doc };
    };

    // Create 1,250 SAR link
    const linkRes = makeRes();
    await paymentController.createAdminPaymentLink(
      {
        body: {
          amount: 1250,
          customerName: 'Sami',
          customerEmail: 'sami@example.com',
          customerPhone: '+966551234567',
          vehicleName: 'BMW 7 Series',
        },
      },
      linkRes,
      (err) => { if (err) throw err; }
    );
    const rawToken = decodeURIComponent((linkRes.body?.data?.paymentUrl || '').split('#ct=')[1] || '');

    // Customer tries to tamper amount to 1 SAR in POST /api/payments/create
    createdAmount = null;
    const tamperRes = makeRes();
    await paymentController.createPayment(
      {
        body: { bookingId: String(savedBooking._id), amount: 1, totalAmount: 1, currency: 'USD' },
        headers: { 'x-checkout-token': rawToken },
      },
      tamperRes,
      (err) => { if (err) throw err; }
    );
    assert.ok(tamperRes.statusCode === 200 || tamperRes.statusCode === 201);
    assert.strictEqual(createdAmount, 1250, 'Server must charge stored booking amount, ignoring client-supplied amount');
    assert.strictEqual(tamperRes.body?.data?.payment?.amount, 1250);
    assert.strictEqual(tamperRes.body?.data?.payment?.currency, 'SAR');

    // Once marked PAID, duplicate createPayment must return 409
    savedBooking.paymentStatus = 'PAID';
    savedBooking.bookingStatus = 'CONFIRMED';
    const dupPayRes = makeRes();
    await paymentController.createPayment(
      {
        body: { bookingId: String(savedBooking._id) },
        headers: { 'x-checkout-token': rawToken },
      },
      dupPayRes,
      (err) => { if (err) throw err; }
    );
    assert.strictEqual(dupPayRes.statusCode, 409);
  });

  await check('8. Unpaid admin payment links are excluded from ordinary admin bookings/stats while visible in Recent Payments', async () => {
    let bookingsQuery = null;
    let statsQuery = null;
    Booking.find = (query) => {
      if (!bookingsQuery) bookingsQuery = query;
      else statsQuery = query;
      return makeQueryMock([]);
    };

    const listRes = makeRes();
    await bookingController.getBookings({}, listRes, (err) => { if (err) throw err; });
    assert.strictEqual(listRes.statusCode, 200);
    assert.deepStrictEqual(bookingsQuery.$nor, [{ isAdminPaymentLink: true, paymentStatus: { $nin: ['PAID', 'paid'] } }]);

    const statsRes = makeRes();
    await bookingController.getDashboardStats({}, statsRes, (err) => { if (err) throw err; });
    assert.strictEqual(statsRes.statusCode, 200);
    assert.deepStrictEqual(statsQuery.$nor, [{ isAdminPaymentLink: true, paymentStatus: { $nin: ['PAID', 'paid'] } }]);

    // Admin Recent Payments still includes the pending admin payment link
    Payment.find = () => ({
      populate() {
        return {
          sort: async () => [
            {
              _id: new mongoose.Types.ObjectId(),
              bookingNumber: 'NXT-LINK-1',
              amount: 1200,
              currency: 'SAR',
              status: 'PENDING',
              booking: {
                bookingNumber: 'NXT-LINK-1',
                isInternalPaymentTest: false,
                isAdminPaymentLink: true,
                vehicle: { name: 'GMC Yukon' },
              },
            },
          ],
        };
      },
    });
    const payRes = makeRes();
    await paymentController.getAllPayments({}, payRes, (err) => { if (err) throw err; });
    assert.strictEqual(payRes.statusCode, 200);
    assert.strictEqual(payRes.body?.data?.payments?.length, 1);
    assert.strictEqual(payRes.body.data.payments[0].booking.isAdminPaymentLink, true);
  });

  console.log(`\nAdmin payment link tests: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
