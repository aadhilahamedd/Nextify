import { useEffect, useMemo, useState } from 'react';
import Container from 'react-bootstrap/Container';
import { getReviewsAPI, submitReviewAPI } from '../Services/allAPI';
import { useLanguage } from '../i18n/LanguageContext';
import { formatDateForLang } from '../i18n/format';
import './CustomerReviewsSection.css';

const EMPTY_FORM = {
  name: '',
  role: '',
  rating: 5,
  quote: '',
};

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'N';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ReviewStars({ rating }) {
  const count = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
  return (
    <div className="review-card-stars" aria-label={`${count} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={n <= count ? 'review-star is-filled' : 'review-star is-empty'}
          aria-hidden="true"
        >
          ★
        </span>
      ))}
    </div>
  );
}

function ReviewCard({ item, lang, tabIndex = 0 }) {
  return (
    <article className="review-card" tabIndex={tabIndex}>
      <div className="review-card-top">
        <ReviewStars rating={item.rating} />
        <span className="review-card-mark" aria-hidden="true">&ldquo;</span>
      </div>

      <p className="review-card-quote">&ldquo;{item.quote}&rdquo;</p>

      <div className="review-card-footer">
        <div className="review-card-person">
          <div className="review-card-avatar" aria-hidden="true">
            {getInitials(item.name)}
          </div>
          <div className="review-card-meta">
            <div className="review-card-author">{item.name}</div>
            {item.role ? <div className="review-card-role">{item.role}</div> : null}
          </div>
        </div>
        {item.createdAt ? (
          <span className="review-card-date">
            {formatDateForLang(item.createdAt, lang)}
          </span>
        ) : null}
      </div>
    </article>
  );
}

export default function CustomerReviewsSection() {
  const { t, lang } = useLanguage();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    let cancelled = false;
    getReviewsAPI()
      .then((res) => {
        if (cancelled) return;
        const list = res?.data?.reviews;
        if (res?.status === 200 && Array.isArray(list)) {
          setReviews(list);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  // Only run the continuous marquee when there are at least 3 distinct approved reviews,
  // so 1 or 2 real reviews are never artificially repeated over and over.
  const useMarquee = reviews.length >= 3;
  const animationDurationSec = useMemo(
    () => Math.max(36, reviews.length * 10),
    [reviews.length]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const name = form.name.trim();
    const role = form.role.trim();
    const quote = form.quote.trim();

    if (name.length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (quote.length < 5) {
      setError('Please write a short review (at least 5 characters).');
      return;
    }

    setSaving(true);
    const res = await submitReviewAPI({
      name,
      role,
      quote,
      rating: form.rating,
    });
    setSaving(false);

    if (res?.status === 200 || res?.status === 201) {
      setForm(EMPTY_FORM);
      setFormOpen(false);
      setSuccessMessage('Thank you for your feedback. Your review has been submitted and will appear once approved.');
      return;
    }

    setError(res?.data?.message || res?.error || t('reviews.fail'));
  };

  return (
    <section id="reviews" className="reviews-section py-5" aria-label="Customer Reviews">
      <Container className="py-4">
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-3 mb-4">
          <div>
            <div className="d-flex align-items-center gap-3 mb-2">
              <div className="reviews-kicker-line" aria-hidden="true" />
              <span className="reviews-kicker">{t('reviews.kicker')}</span>
            </div>
            <h2 className="display-5 reviews-title mb-2">Client Experiences</h2>
            <p className="reviews-lead mb-0">
              Verified impressions from passengers who traveled with Nextify across Saudi Arabia.
            </p>
          </div>
          <div>
            <button
              type="button"
              className="reviews-write-btn"
              onClick={() => {
                setError('');
                setSuccessMessage('');
                setFormOpen((v) => !v);
              }}
              aria-expanded={formOpen}
            >
              {formOpen ? 'Close Review Form' : 'Write a Review'}
            </button>
          </div>
        </div>

        {successMessage && (
          <div className="reviews-feedback-ok mb-4" role="status">
            {successMessage}
          </div>
        )}

        {formOpen && (
          <div className="reviews-form-card mb-5">
            <h3 className="h5 mb-3" style={{ fontFamily: 'Georgia, serif', color: '#f4f4f5' }}>
              Share Your Experience
            </h3>
            <form onSubmit={handleSubmit} noValidate>
              <div className="row g-3">
                <div className="col-md-6">
                  <label htmlFor="review-name" className="reviews-form-label">Your Name *</label>
                  <input
                    id="review-name"
                    type="text"
                    className="reviews-form-input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Abdullah Al-Harbi"
                    maxLength={80}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label htmlFor="review-role" className="reviews-form-label">City or Service (optional)</label>
                  <input
                    id="review-role"
                    type="text"
                    className="reviews-form-input"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder="e.g. Riyadh Airport Transfer"
                    maxLength={80}
                  />
                </div>
                <div className="col-12">
                  <span className="reviews-form-label">Rating *</span>
                  <div className="reviews-star-picker" role="group" aria-label="Select rating">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={`reviews-star-btn${star <= form.rating ? ' is-active' : ''}`}
                        onClick={() => setForm({ ...form, rating: star })}
                        aria-label={`${star} out of 5 stars`}
                        aria-pressed={star === form.rating}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                </div>
                <div className="col-12">
                  <div className="d-flex justify-content-between align-items-center">
                    <label htmlFor="review-quote" className="reviews-form-label mb-1">Your Review *</label>
                    <span style={{ fontSize: '0.75rem', color: '#71717a' }}>{form.quote.length}/280</span>
                  </div>
                  <textarea
                    id="review-quote"
                    rows={3}
                    className="reviews-form-input"
                    value={form.quote}
                    onChange={(e) => setForm({ ...form, quote: e.target.value })}
                    placeholder="Share how your chauffeur service went..."
                    maxLength={280}
                    required
                  />
                </div>
              </div>

              {error && (
                <div className="reviews-feedback-err" role="alert">
                  {error}
                </div>
              )}

              <div className="d-flex justify-content-end gap-2 mt-4">
                <button
                  type="button"
                  className="reviews-write-btn"
                  onClick={() => {
                    setFormOpen(false);
                    setError('');
                  }}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lux-btn lux-btn-sm"
                  disabled={saving}
                >
                  {saving ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        )}
      </Container>

      {loading ? (
        <Container>
          <div className="reviews-empty">Loading client reviews...</div>
        </Container>
      ) : reviews.length === 0 ? (
        <Container>
          <div className="reviews-empty">
            <p className="mb-2" style={{ color: '#e4e4e7', fontSize: '1rem' }}>
              No published reviews yet.
            </p>
            <p className="mb-0 small">
              Traveled with Nextify recently? Use &ldquo;Write a Review&rdquo; above to share your experience.
            </p>
          </div>
        </Container>
      ) : useMarquee ? (
        <div
          className="reviews-marquee"
          dir="ltr"
          role="region"
          aria-label="Scrolling customer reviews"
        >
          <div
            className="reviews-marquee-track"
            style={{ '--reviews-duration': `${animationDurationSec}s` }}
          >
            {[0, 1].map((copyIndex) => (
              <div
                key={copyIndex}
                className="reviews-marquee-group"
                aria-hidden={copyIndex === 1 ? 'true' : undefined}
              >
                {reviews.map((item, idx) => (
                  <ReviewCard
                    key={`${copyIndex}-${item.id || idx}`}
                    item={item}
                    lang={lang}
                    tabIndex={copyIndex === 0 ? 0 : -1}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Container>
          <div className="reviews-static-row" role="region" aria-label="Customer reviews">
            {reviews.map((item, idx) => (
              <ReviewCard key={item.id || idx} item={item} lang={lang} />
            ))}
          </div>
        </Container>
      )}
    </section>
  );
}
