const express = require('express');
const router = express.Router();
console.log("🔥 ROUTE.JS LOADED");

const bookingController = require('../controllers/bookingController');
const authController = require('../controllers/authController');
const messageController = require('../controllers/messageController');
const carController = require('../controllers/carController');
const pricingController = require('../controllers/pricingController');
const driverController = require('../controllers/driverController');
const paymentController = require('../controllers/paymentController');
const whatsappRoutes = require('./whatsappRoutes');
const chatController = require('../controllers/chatController');
const reviewController = require('../controllers/reviewController');
const jwtMiddleware = require('../middleware/jwtMiddleware');
const optionalJwtMiddleware = require('../middleware/optionalJwtMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const {
  authLoginRegisterLimiter,
  authRefreshLimiter,
  trackBookingLimiter,
  paymentCreateLimiter,
  paymentVerifyLimiter,
  paymentReferenceLimiter,
  reviewSubmitLimiter,
} = require('../middleware/rateLimiters');
const Settings = require('../models/Settings');
const { DEFAULT_CONTACT } = require('../services/seedService');
const mapsController = require('../controllers/mapsController');
const { success } = require('../utils/apiResponse');

// ====== Auth routes ======
router.post('/api/register', authLoginRegisterLimiter, authController.register);
router.post('/api/auth/register', authLoginRegisterLimiter, authController.register);
router.post('/api/user/login', authLoginRegisterLimiter, authController.userLogin);
router.post('/api/auth/login', authLoginRegisterLimiter, authController.userLogin);
router.post('/api/admin/login', authLoginRegisterLimiter, authController.adminLogin);
router.get('/api/auth/me', jwtMiddleware, authController.getMe);
router.post('/api/auth/refresh', authRefreshLimiter, authController.refresh);

router.get('/api/contact', async (req, res) => {
  try {
    const setting = await Settings.findOne({ key: 'contact' });
    const contact = setting?.value || DEFAULT_CONTACT;
    return success(res, 200, 'Contact info', { contact });
  } catch {
    return success(res, 200, 'Contact info', { contact: DEFAULT_CONTACT });
  }
});

// ====== Contact messages ======
router.post('/api/messages', messageController.submitMessage);
router.get('/api/messages', jwtMiddleware, adminMiddleware, messageController.getMessages);
router.patch('/api/messages/:id/read', jwtMiddleware, adminMiddleware, messageController.markMessageRead);
router.delete('/api/messages/:id', jwtMiddleware, adminMiddleware, messageController.deleteMessage);

// ====== Pricing ======
router.post('/api/maps/route', mapsController.calculateRoute);
router.get('/api/maps/airports', mapsController.listAirports);
router.get('/api/maps/search', mapsController.searchPlaces);
router.get('/api/maps/reverse', mapsController.reverseGeocode);

router.post('/api/pricing/calculate', pricingController.calculatePrice);
router.get('/api/pricing/summary', pricingController.getPricingSummary);
router.get('/api/pricing', pricingController.getPricing);
router.get('/api/pricing/:id', pricingController.getPricingById);
router.post('/api/pricing', jwtMiddleware, adminMiddleware, pricingController.createPricingRule);
router.put('/api/pricing/:id', jwtMiddleware, adminMiddleware, pricingController.updatePricingRule);
router.delete('/api/pricing/:id', jwtMiddleware, adminMiddleware, pricingController.deletePricingRule);
router.get('/api/pricing-rules', jwtMiddleware, adminMiddleware, pricingController.getAdminPricingRules);
router.post('/api/pricing-rules', jwtMiddleware, adminMiddleware, pricingController.createPricingRule);
router.put('/api/pricing-rules/:id', jwtMiddleware, adminMiddleware, pricingController.updatePricingRule);
router.delete('/api/pricing-rules/:id', jwtMiddleware, adminMiddleware, pricingController.deletePricingRule);

// ====== Bookings (guest + optional auth) ======
router.post('/api/bookings', optionalJwtMiddleware, bookingController.createBooking);
router.get('/api/bookings/pay/:id', paymentCreateLimiter, optionalJwtMiddleware, bookingController.getPublicPayBooking);
router.post('/api/bookings/track', trackBookingLimiter, bookingController.trackBooking);
router.get('/api/bookings', jwtMiddleware, adminMiddleware, bookingController.getBookings);
router.get('/api/bookings/stats', jwtMiddleware, adminMiddleware, bookingController.getDashboardStats);
router.get('/api/bookings/:id', jwtMiddleware, adminMiddleware, bookingController.getBookingById);
router.put('/api/bookings/:id', jwtMiddleware, adminMiddleware, bookingController.updateBooking);
router.post('/api/bookings/:id/assign-driver', jwtMiddleware, adminMiddleware, bookingController.assignDriver);
router.delete('/api/bookings/:id', jwtMiddleware, adminMiddleware, bookingController.deleteBooking);

// ====== Cars ======
router.get('/api/cars', carController.getCars);
router.get('/api/cars/admin', jwtMiddleware, adminMiddleware, carController.getAdminCars);
router.get('/api/cars/:id', carController.getCarById);
router.post('/api/cars', jwtMiddleware, adminMiddleware, carController.addCar);
router.put('/api/cars/:id', jwtMiddleware, adminMiddleware, carController.updateCar);
router.patch('/api/cars/:id/availability', jwtMiddleware, adminMiddleware, carController.toggleCarAvailability);
router.delete('/api/cars/:id', jwtMiddleware, adminMiddleware, carController.deleteCar);

// ====== Drivers ======
router.get('/api/drivers', jwtMiddleware, adminMiddleware, driverController.getDrivers);
router.post('/api/drivers', jwtMiddleware, adminMiddleware, driverController.createDriver);
router.put('/api/drivers/:id', jwtMiddleware, adminMiddleware, driverController.updateDriver);
router.delete('/api/drivers/:id', jwtMiddleware, adminMiddleware, driverController.deleteDriver);

// ====== Payments ======
router.post('/api/payments/create', paymentCreateLimiter, optionalJwtMiddleware, paymentController.createPayment);
router.post('/api/payments/mock/complete', paymentController.mockComplete);
router.post('/api/payments/mock/fail', paymentController.mockFail);
router.post('/api/payments/moyasar/reference', paymentReferenceLimiter, optionalJwtMiddleware, paymentController.attachMoyasarReference);
router.get('/api/payments/verify/:id', paymentVerifyLimiter, optionalJwtMiddleware, paymentController.verifyPayment);
router.get('/api/payment/verify/:paymentId', paymentVerifyLimiter, optionalJwtMiddleware, paymentController.verifyPayment);
router.post('/api/payments/webhook', paymentController.webhook);
router.post('/api/payment/webhook', paymentController.webhook);
router.get('/api/payments/booking/:bookingId', jwtMiddleware, adminMiddleware, paymentController.getPaymentByBooking);
router.get('/api/payments', jwtMiddleware, adminMiddleware, paymentController.getAllPayments);
router.get('/api/admin/payments/live-test', jwtMiddleware, adminMiddleware, paymentController.getAdminLivePaymentTestStatus);
router.post('/api/admin/payments/live-test', paymentCreateLimiter, jwtMiddleware, adminMiddleware, paymentController.createAdminLivePaymentTest);
router.post('/api/admin/payments/link', paymentCreateLimiter, jwtMiddleware, adminMiddleware, paymentController.createAdminPaymentLink);
router.use(whatsappRoutes);

// ====== Reviews ======
router.get('/api/reviews', reviewController.getReviews);
router.post('/api/reviews', reviewSubmitLimiter, reviewController.createReview);
router.get('/api/reviews/admin', jwtMiddleware, adminMiddleware, reviewController.listAdminReviews);
router.patch('/api/reviews/:id/approve', jwtMiddleware, adminMiddleware, reviewController.approveReview);
router.patch('/api/reviews/:id/visibility', jwtMiddleware, adminMiddleware, reviewController.setReviewVisibility);
router.delete('/api/reviews/:id', jwtMiddleware, adminMiddleware, reviewController.rejectReview);

// ====== Chat (FAQ/rules only — no OpenAI) ======
router.post('/api/chat', chatController.chat);

router.get('/api/test', (req, res) => {
  return success(res, 200, 'API route working', { ok: true });
});

module.exports = router;
