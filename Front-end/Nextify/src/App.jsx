import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import './App.css'
import Home from './pages/Home'
import Login from './pages/Login'
import AdminLayout from './pages/admin/AdminLayout'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminMessages from './pages/admin/AdminMessages'
import AdminBookings from './pages/admin/AdminBookings'
import AdminFleet from './pages/admin/AdminFleet'
import AdminPricing from './pages/admin/AdminPricing'
import AdminDrivers from './pages/admin/AdminDrivers'
import AdminPayments from './pages/admin/AdminPayments'
import AdminReviews from './pages/admin/AdminReviews'
import Pnf from './components/Pnf'
import Header from './components/Header'
import Footer from './components/Footer'
import About from './components/About'
import Carlist from './components/Carlist'
import Contact from './components/Contact'
import Cardetails from './components/Cardetails'
import Booking from './components/Booking'
import BookingConfirmation from './pages/BookingConfirmation'
import TrackBooking from './pages/TrackBooking'
import MockPaymentCheckout from './pages/MockPaymentCheckout'
import PaymentResult from './pages/PaymentResult'
import QrCodePage from './pages/QrCode'
import PrivacyPolicy from './pages/legal/PrivacyPolicy'
import TermsConditions from './pages/legal/TermsConditions'
import { COMPANY_PHONE, getWhatsAppUrl } from './utils/whatsapp'
import { useLanguage } from './i18n/LanguageContext'
import { BookingAssistantProvider } from './components/booking/BookingAssistant'
import { ensureAuthToken } from './utils/authSession'

function App() {
  const { pathname, hash } = useLocation()
  const isAdminRoute = pathname.startsWith('/admin')
  const { t } = useLanguage()

  useEffect(() => {
    ensureAuthToken()
  }, [])

  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.replace('#', ''))
      const scrollToHash = () => {
        const target = document.getElementById(id)
        if (target) {
          target.scrollIntoView({ behavior: 'auto', block: 'start' })
          return
        }
        window.scrollTo(0, 0)
      }
      const frame = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(scrollToHash)
      })
      return () => window.cancelAnimationFrame(frame)
    }

    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
    return undefined
  }, [pathname, hash])

  return (
    <BookingAssistantProvider>
      {!isAdminRoute && <Header />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="messages" element={<AdminMessages />} />
          <Route path="bookings" element={<AdminBookings />} />
          <Route path="fleet" element={<AdminFleet />} />
          <Route path="pricing" element={<AdminPricing />} />
          <Route path="drivers" element={<AdminDrivers />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="reviews" element={<AdminReviews />} />
        </Route>
        <Route path="/about" element={<About />} />
        <Route path="/carlist" element={<Carlist />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/cardetails" element={<Cardetails />} />
        <Route path="/booking" element={<Booking />} />
        <Route path="/carlist/:id" element={<Booking />} />
        <Route path="/payment" element={<MockPaymentCheckout />} />
        <Route path="/payment-result" element={<PaymentResult />} />
        <Route path="/booking-confirmation/:bookingNumber" element={<BookingConfirmation />} />
        <Route path="/track-booking" element={<TrackBooking />} />
        <Route path="/qr" element={<QrCodePage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-and-conditions" element={<TermsConditions />} />
        <Route path="*" element={<Pnf />} />
      </Routes>
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && (
        <a
          href={getWhatsAppUrl(COMPANY_PHONE, t('wa.help'))}
          target="_blank"
          rel="noreferrer"
          className="whatsapp-float"
          aria-label={t('wa.float')}
        >
          <i className="bi bi-whatsapp"></i>
        </a>
      )}
    </BookingAssistantProvider>
  )
}

export default App
