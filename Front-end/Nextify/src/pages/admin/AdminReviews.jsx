import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approveReviewAPI,
  getAdminReviewsAPI,
  rejectReviewAPI,
  setReviewVisibilityAPI,
} from '../../Services/allAPI';
import { formatDate, refreshBtnStyle, sectionCardStyle } from './adminHelpers';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending Approval' },
  { id: 'visible', label: 'Visible on Homepage' },
  { id: 'hidden', label: 'Hidden' },
];

function getVisibilityState(review) {
  if (!review.approved) {
    return {
      key: 'pending',
      label: 'Pending Approval',
      bg: 'rgba(238, 176, 18, 0.16)',
      color: '#f6d26e',
    };
  }
  if (review.hidden) {
    return {
      key: 'hidden',
      label: 'Hidden',
      bg: 'rgba(161, 161, 170, 0.18)',
      color: '#d4d4d8',
    };
  }
  return {
    key: 'visible',
    label: 'Visible on Homepage',
    bg: 'rgba(46, 204, 113, 0.16)',
    color: '#7ee2a8',
  };
}

export default function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await getAdminReviewsAPI('all');
    if (res?.status === 200) {
      setReviews(res.data?.reviews || []);
    } else {
      setError(res?.error || 'Failed to load reviews.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getAdminReviewsAPI('all').then((res) => {
      if (cancelled) return;
      if (res?.status === 200) {
        setReviews(res.data?.reviews || []);
      } else {
        setError(res?.error || 'Failed to load reviews.');
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let visible = 0;
    let hidden = 0;
    for (const r of reviews) {
      if (!r.approved) pending += 1;
      else if (r.hidden) hidden += 1;
      else visible += 1;
    }
    return { all: reviews.length, pending, visible, hidden };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (filter === 'all') return reviews;
    return reviews.filter((r) => getVisibilityState(r).key === filter);
  }, [reviews, filter]);

  const handleApprove = async (review) => {
    setBusyId(review._id);
    setError('');
    setNotice('');
    const res = await approveReviewAPI(review._id);
    setBusyId('');
    if (res?.status === 200 && res.data?.review) {
      setReviews((prev) => prev.map((item) => (item._id === review._id ? res.data.review : item)));
      setNotice(`Approved review from ${review.name}. It is now visible on the homepage.`);
    } else {
      setError(res?.error || 'Failed to approve review.');
    }
  };

  const handleToggleVisibility = async (review, nextHidden) => {
    setBusyId(review._id);
    setError('');
    setNotice('');
    const res = await setReviewVisibilityAPI(review._id, nextHidden);
    setBusyId('');
    if (res?.status === 200 && res.data?.review) {
      setReviews((prev) => prev.map((item) => (item._id === review._id ? res.data.review : item)));
      setNotice(
        nextHidden
          ? `Hidden review from ${review.name} without deleting it.`
          : `Restored review from ${review.name} to the homepage.`
      );
    } else {
      setError(res?.error || 'Failed to update review visibility.');
    }
  };

  const handleReject = async (review) => {
    if (!window.confirm(`Permanently reject and remove the review from ${review.name}?`)) return;
    setBusyId(review._id);
    setError('');
    setNotice('');
    const res = await rejectReviewAPI(review._id);
    setBusyId('');
    if (res?.status === 200) {
      setReviews((prev) => prev.filter((item) => item._id !== review._id));
      setNotice(`Rejected review from ${review.name}.`);
    } else {
      setError(res?.error || 'Failed to reject review.');
    }
  };

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Customer Reviews</h1>
          <p>Approve pending submissions and control homepage visibility without deleting reviews</p>
        </div>
        <button type="button" onClick={fetchReviews} style={refreshBtnStyle}>
          Refresh
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(245, 87, 108, 0.12)',
            border: '1px solid rgba(245, 87, 108, 0.35)',
            color: '#fda4af',
            marginBottom: '16px',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(46, 204, 113, 0.12)',
            border: '1px solid rgba(46, 204, 113, 0.35)',
            color: '#7ee2a8',
            marginBottom: '16px',
            fontSize: 13,
          }}
        >
          {notice}
        </div>
      )}

      <div className="d-flex flex-wrap gap-2 mb-4">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              style={{
                padding: '8px 16px',
                borderRadius: 999,
                border: active ? '1px solid #eeb012' : '1px solid rgba(255,255,255,0.14)',
                background: active ? 'rgba(238, 176, 18, 0.16)' : 'rgba(255,255,255,0.04)',
                color: active ? '#f6d26e' : 'rgba(255,255,255,0.75)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {tab.label} ({counts[tab.id] || 0})
            </button>
          );
        })}
      </div>

      <div style={sectionCardStyle}>
        {loading && (
          <p style={{ color: 'rgba(255,255,255,0.5)', textAlign: 'center', margin: '24px 0' }}>
            Loading reviews...
          </p>
        )}

        {!loading && filteredReviews.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'rgba(255,255,255,0.45)' }}>
            <p style={{ margin: 0 }}>No reviews in this category.</p>
          </div>
        )}

        {!loading && filteredReviews.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {filteredReviews.map((review) => {
              const badge = getVisibilityState(review);
              const isBusy = busyId === review._id;
              return (
                <div
                  key={review._id}
                  style={{
                    background: 'rgba(0,0,0,0.28)',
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
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 700, fontSize: 15, color: '#fff' }}>{review.name}</span>
                      {review.role && (
                        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>· {review.role}</span>
                      )}
                      <span style={{ fontSize: 12, color: '#d4d4d8', letterSpacing: 1 }}>
                        {'★'.repeat(Math.max(1, Math.min(5, Number(review.rating) || 5)))}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          padding: '3px 9px',
                          borderRadius: 20,
                          background: badge.bg,
                          color: badge.color,
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p style={{ margin: '8px 0', color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 1.6 }}>
                      &ldquo;{review.quote}&rdquo;
                    </p>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>
                      Submitted {formatDate(review.createdAt)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {!review.approved ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(review)}
                          style={{
                            padding: '8px 14px',
                            borderRadius: 8,
                            border: 'none',
                            background: '#eeb012',
                            color: '#0a0a0a',
                            fontWeight: 700,
                            fontSize: 12,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {isBusy ? 'Saving...' : 'Approve & Show'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReject(review)}
                          style={{
                            padding: '8px 14px',
                            borderRadius: 8,
                            border: '1px solid rgba(245, 87, 108, 0.45)',
                            background: 'rgba(245, 87, 108, 0.12)',
                            color: '#fda4af',
                            fontWeight: 600,
                            fontSize: 12,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          Reject
                        </button>
                      </>
                    ) : review.hidden ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleVisibility(review, false)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: 8,
                          border: '1px solid rgba(46, 204, 113, 0.45)',
                          background: 'rgba(46, 204, 113, 0.14)',
                          color: '#7ee2a8',
                          fontWeight: 600,
                          fontSize: 12,
                          cursor: isBusy ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {isBusy ? 'Saving...' : 'Show on Homepage'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleVisibility(review, true)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: 8,
                          border: '1px solid rgba(212, 212, 216, 0.35)',
                          background: 'rgba(255, 255, 255, 0.06)',
                          color: '#e4e4e7',
                          fontWeight: 600,
                          fontSize: 12,
                          cursor: isBusy ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {isBusy ? 'Saving...' : 'Hide from Homepage'}
                      </button>
                    )}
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
