import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Reservation, PaginatedResponse, RoomReview } from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { StatusBadge } from '../../components/common/StatusBadge.js';
import { Pagination } from '../../components/common/Pagination.js';
import { LoadingSpinner, ErrorMessage, EmptyState } from '../../components/common/Feedback.js';

export const MyReservationsPage: React.FC = () => {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Pagination & Filter States
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(10);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [paginationMeta, setPaginationMeta] = useState<{
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });

  // Cancellation Modal State
  const [cancellingRes, setCancellingRes] = useState<Reservation | null>(null);
  const [cancelLoading, setCancelLoading] = useState<boolean>(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Guest Reviews State
  const [myReviewsMap, setMyReviewsMap] = useState<Record<string, RoomReview>>({});
  const [reviewingRes, setReviewingRes] = useState<Reservation | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewLoading, setReviewLoading] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const fetchMyReservations = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      if (statusFilter) {
        params.append('status', statusFilter);
      }

      const res = await api.get<PaginatedResponse<Reservation>>(`/reservations/my?${params.toString()}`);
      if (res.data) {
        setReservations(res.data);
        if (res.pagination) {
          setPaginationMeta(res.pagination);
        }
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to fetch your reservations.');
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter]);

  const fetchMyReviews = useCallback(async () => {
    try {
      const res = await api.get<{ success: boolean; data: RoomReview[] }>('/reviews/my');
      const map: Record<string, RoomReview> = {};
      for (const rev of res.data || []) {
        map[rev.reservationId] = rev;
      }
      setMyReviewsMap(map);
    } catch {
      // Non-blocking: reservations still display if reviews fail to load
    }
  }, []);

  useEffect(() => {
    fetchMyReservations();
    fetchMyReviews();
  }, [fetchMyReservations, fetchMyReviews]);

  // Execute Cancellation
  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingRes) return;
    setReviewLoading(true);
    setReviewError(null);

    try {
      const res = await api.post<{ success: boolean; message: string; data: RoomReview }>('/reviews', {
        reservationId: reviewingRes._id,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setMyReviewsMap((prev) => ({
        ...prev,
        [reviewingRes._id]: res.data,
      }));
      setSuccessMessage(res.message || `Thank you for reviewing ${reviewingRes.roomTypeId?.name || 'your stay'}!`);
      setReviewingRes(null);
      setReviewComment('');
      setReviewRating(5);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setReviewError(err.message);
      } else {
        setReviewError('Failed to submit review. Please try again.');
      }
    } finally {
      setReviewLoading(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancellingRes) return;
    setCancelLoading(true);
    setCancelError(null);

    try {
      const res = await api.patch<{ success: boolean; message: string; data: Reservation }>(
        `/reservations/${cancellingRes._id}/cancel`
      );

      setSuccessMessage(res.message || `Reservation ${cancellingRes.reservationReference} successfully cancelled.`);
      setCancellingRes(null);
      fetchMyReservations();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setCancelError(err.message);
      } else {
        setCancelError('Failed to cancel reservation. Please try again.');
      }
    } finally {
      setCancelLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div style={{ backgroundColor: '#F8F7F3', minHeight: 'calc(100vh - 66px)', padding: '36px 20px 60px' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        {/* Page Header */}
        <div style={{ marginBottom: '28px' }}>
          <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.025em' }}>
            My Hotel Reservations
          </h1>
          <p style={{ color: '#737873', fontSize: '0.9375rem', marginTop: '6px' }}>
            View, track, and manage all your booked stays at Mentor Merlin Hotel & Resort.
          </p>
        </div>

        {/* Success Notification */}
        {successMessage && (
          <div
            style={{
              backgroundColor: '#f0fdf4',
              color: '#166534',
              border: '1px solid #bbf7d0',
              borderRadius: '6px',
              padding: '12px 16px',
              marginBottom: '20px',
              fontSize: '0.875rem',
              fontWeight: 500,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>✓ {successMessage}</span>
            <button
              onClick={() => setSuccessMessage(null)}
              style={{ background: 'none', border: 'none', color: '#166534', cursor: 'pointer', fontWeight: 700 }}
            >
              ×
            </button>
          </div>
        )}

        {/* Error Notification */}
        {error && <ErrorMessage message={error} onDismiss={() => setError(null)} />}

        {/* Filter Bar */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '8px',
            border: '1px solid #E7E6E0',
            padding: '14px 18px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            boxShadow: '0 1px 3px rgba(41, 45, 43, 0.03)',
          }}
        >
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { label: 'All Bookings', value: '' },
              { label: 'Confirmed', value: 'Confirmed' },
              { label: 'Checked-in', value: 'Checked-in' },
              { label: 'Checked-out', value: 'Checked-out' },
              { label: 'Cancelled', value: 'Cancelled' },
            ].map((tab) => (
              <button
                key={tab.value}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                style={{
                  padding: '6px 14px',
                  borderRadius: '6px',
                  border: '1px solid',
                  borderColor: statusFilter === tab.value ? '#c8d8ce' : 'transparent',
                  backgroundColor: statusFilter === tab.value ? '#f0f4f1' : 'transparent',
                  color: statusFilter === tab.value ? '#294C3A' : '#737873',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: '0.8125rem', color: '#737873' }}>
            Total: <strong style={{ color: '#292D2B' }}>{paginationMeta.total}</strong> reservation(s)
          </div>
        </div>

        {/* Reservations List */}
        {loading ? (
          <LoadingSpinner message="Retrieving your reservation history..." />
        ) : reservations.length === 0 ? (
          <EmptyState
            title="No Reservations Found"
            description={
              statusFilter
                ? `You do not have any reservations currently matching status "${statusFilter}".`
                : "You haven't made any reservations yet. Browse our luxury suites to book your first stay!"
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {reservations.map((res) => {
              const isCancellable = res.status === 'Confirmed' || res.status === 'Pending';

              return (
                <motion.div
                  key={res._id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    border: '1px solid #E7E6E0',
                    padding: '20px 24px',
                    boxShadow: '0 2px 4px rgba(41, 45, 43, 0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '16px',
                  }}
                >
                  {/* Header Row */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: '8px',
                      paddingBottom: '12px',
                      borderBottom: '1px solid #F8F7F3',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontSize: '1.125rem', fontWeight: 800, color: '#294C3A', fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                          {res.reservationReference}
                        </span>
                        <StatusBadge status={res.status} />
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '4px' }}>
                        Booked on {new Date(res.createdAt).toLocaleDateString()}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#292D2B' }}>
                        ${res.totalAmount}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#78866B', fontWeight: 600 }}>
                        ${res.pricePerNightSnapshot} / night
                      </div>
                      {res.promoCode && res.discountAmount ? (
                        <div style={{ fontSize: '0.7rem', color: '#B18A52', fontWeight: 700, marginTop: '2px' }}>
                          Promo {res.promoCode} (−${res.discountAmount} saved)
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                      gap: '16px',
                      fontSize: '0.875rem',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.6875rem', color: '#737873', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Room Category
                      </div>
                      <div style={{ fontWeight: 700, color: '#292D2B', marginTop: '3px' }}>
                        {res.roomTypeId?.name || 'Luxury Suite'}
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: '#737873' }}>
                        {res.roomCount} room(s) · {res.guestCount} guest(s)
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.6875rem', color: '#737873', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Check-In Date
                      </div>
                      <div style={{ fontWeight: 600, color: '#292D2B', marginTop: '3px' }}>
                        {formatDate(res.checkIn)}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.6875rem', color: '#737873', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Check-Out Date
                      </div>
                      <div style={{ fontWeight: 600, color: '#292D2B', marginTop: '3px' }}>
                        {formatDate(res.checkOut)}
                      </div>
                    </div>

                    {res.specialRequests && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <div style={{ fontSize: '0.6875rem', color: '#737873', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Special Requests
                        </div>
                        <div style={{ fontSize: '0.8125rem', color: '#292D2B', marginTop: '2px', fontStyle: 'italic' }}>
                          "{res.specialRequests}"
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions Footer */}
                  {(isCancellable || res.status === 'Checked-out') && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        alignItems: 'center',
                        gap: '10px',
                        paddingTop: '12px',
                        borderTop: '1px solid #F8F7F3',
                      }}
                    >
                      {res.status === 'Checked-out' && (
                        myReviewsMap[res._id] ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '6px 12px',
                              borderRadius: '6px',
                              backgroundColor: '#F8F7F3',
                              border: '1px solid #E7E6E0',
                              color: '#294C3A',
                              fontSize: '0.8125rem',
                              fontWeight: 700,
                            }}
                          >
                            <span style={{ color: '#B18A52' }}>★</span>
                            Reviewed ({myReviewsMap[res._id].rating}/5)
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              setReviewError(null);
                              setReviewRating(5);
                              setReviewComment('');
                              setReviewingRes(res);
                            }}
                            style={{
                              padding: '7px 16px',
                              backgroundColor: '#294C3A',
                              color: '#FFFFFF',
                              border: 'none',
                              borderRadius: '6px',
                              fontSize: '0.8125rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              transition: 'background-color 0.15s ease',
                            }}
                            onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#1f3a2c')}
                            onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#294C3A')}
                          >
                            ★ Rate & Review
                          </button>
                        )
                      )}

                      {isCancellable && (
                        <button
                          onClick={() => {
                            setCancelError(null);
                            setCancellingRes(res);
                          }}
                        style={{
                          padding: '6px 14px',
                          backgroundColor: '#FFFFFF',
                          color: '#991b1b',
                          border: '1px solid #fecaca',
                          borderRadius: '6px',
                          fontSize: '0.8125rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                        onMouseOver={(e) => {
                          e.currentTarget.style.backgroundColor = '#fdf2f2';
                        }}
                        onMouseOut={(e) => {
                          e.currentTarget.style.backgroundColor = '#FFFFFF';
                        }}
                      >
                        Cancel Reservation
                      </button>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}

            {/* Pagination Controls */}
            {paginationMeta.totalPages > 1 && (
              <div style={{ marginTop: '16px' }}>
                <Pagination pagination={paginationMeta} onPageChange={(p) => setPage(p)} />
              </div>
            )}
          </div>
        )}

        {/* Cancellation Confirmation Modal */}
        <AnimatePresence>
          {cancellingRes && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(41, 45, 43, 0.7)',
                backdropFilter: 'blur(3px)',
                zIndex: 110,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '16px',
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget && !cancelLoading) setCancellingRes(null);
              }}
            >
              <motion.div
                data-lenis-prevent
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="modal-container"
                style={{
                  maxWidth: '460px',
                  padding: '24px',
                  boxShadow: '0 20px 25px -5px rgba(41, 45, 43, 0.1)',
                }}
              >
              <div style={{ textAlign: 'center', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#991b1b', margin: 0 }}>
                  Cancel Reservation?
                </h3>
                <p style={{ color: '#737873', fontSize: '0.875rem', marginTop: '8px', lineHeight: 1.5 }}>
                  Are you sure you want to cancel booking{' '}
                  <strong style={{ fontFamily: 'monospace', color: '#292D2B' }}>{cancellingRes.reservationReference}</strong>?
                  <br />
                  The reserved room inventory will be immediately released back to available stock.
                </p>
              </div>

              {cancelError && (
                <div
                  style={{
                    backgroundColor: '#fef2f2',
                    color: '#991b1b',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    marginBottom: '16px',
                    fontSize: '0.8125rem',
                    border: '1px solid #fecaca',
                  }}
                >
                  {cancelError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                <button
                  type="button"
                  disabled={cancelLoading}
                  onClick={() => setCancellingRes(null)}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: '#FFFFFF',
                    color: '#737873',
                    border: '1px solid #E7E6E0',
                    borderRadius: '6px',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: cancelLoading ? 'not-allowed' : 'pointer',
                  }}
                >
                  Keep Reservation
                </button>
                <button
                  type="button"
                  disabled={cancelLoading}
                  onClick={handleConfirmCancel}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: '#991b1b',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    cursor: cancelLoading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {cancelLoading ? 'Cancelling...' : 'Yes, Cancel Booking'}
                </button>
              </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Rate & Review Modal */}
        <AnimatePresence>
          {reviewingRes && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(41, 45, 43, 0.7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1000,
                padding: '16px',
                backdropFilter: 'blur(3px)',
              }}
            >
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  maxWidth: '460px',
                  width: '100%',
                  padding: '24px',
                  boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
                  border: '1px solid #E7E6E0',
                }}
              >
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#292D2B', margin: '0 0 6px' }}>
                  Rate Your Stay
                </h3>
                <p style={{ color: '#737873', fontSize: '0.875rem', margin: '0 0 18px', lineHeight: 1.5 }}>
                  Share your experience in <strong>{reviewingRes.roomTypeId?.name}</strong> (Ref:{' '}
                  <strong>{reviewingRes.reservationReference}</strong>).
                </p>

                <form onSubmit={handleSubmitReview}>
                  <div style={{ marginBottom: '16px' }}>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: '#737873',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        marginBottom: '8px',
                      }}
                    >
                      Star Rating
                    </label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '8px',
                            border: star <= reviewRating ? '1px solid #B18A52' : '1px solid #E7E6E0',
                            backgroundColor: star <= reviewRating ? '#F8F7F3' : '#FFFFFF',
                            color: star <= reviewRating ? '#B18A52' : '#D1D5DB',
                            fontSize: '1.35rem',
                            cursor: 'pointer',
                            transition: 'all 0.12s ease',
                          }}
                          aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: '16px' }}>
                    <label
                      htmlFor="review-comment"
                      style={{
                        display: 'block',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: '#737873',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        marginBottom: '6px',
                      }}
                    >
                      Your Review (Optional)
                    </label>
                    <textarea
                      id="review-comment"
                      rows={4}
                      maxLength={600}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Tell future guests about the room comfort, cleanliness, and service..."
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '6px',
                        border: '1px solid #E7E6E0',
                        fontSize: '0.875rem',
                        color: '#292D2B',
                        resize: 'vertical',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  {reviewError && <ErrorMessage message={reviewError} />}

                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '16px' }}>
                    <button
                      type="button"
                      onClick={() => setReviewingRes(null)}
                      disabled={reviewLoading}
                      style={{
                        padding: '9px 16px',
                        backgroundColor: '#FFFFFF',
                        color: '#292D2B',
                        border: '1px solid #E7E6E0',
                        borderRadius: '6px',
                        fontWeight: 600,
                        fontSize: '0.875rem',
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={reviewLoading}
                      style={{
                        padding: '9px 18px',
                        backgroundColor: reviewLoading ? '#737873' : '#294C3A',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '6px',
                        fontWeight: 700,
                        fontSize: '0.875rem',
                        cursor: reviewLoading ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {reviewLoading ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default MyReservationsPage;
