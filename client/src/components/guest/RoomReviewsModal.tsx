import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { RoomReview, RoomRatingSummary, RoomType } from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { useSmoothScroll } from '../../context/SmoothScrollContext.js';
import { LoadingSpinner, ErrorMessage, EmptyState } from '../common/Feedback.js';

interface RoomReviewsModalProps {
  room: RoomType | null;
  isOpen: boolean;
  onClose: () => void;
}

export const RoomReviewsModal: React.FC<RoomReviewsModalProps> = ({ room, isOpen, onClose }) => {
  const { stopScroll, startScroll } = useSmoothScroll();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<RoomRatingSummary>({ averageRating: 0, reviewCount: 0 });
  const [reviews, setReviews] = useState<RoomReview[]>([]);

  useEffect(() => {
    if (!isOpen || !room) return;
    stopScroll();
    let active = true;

    const loadReviews = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.get<{
          success: boolean;
          data: { summary: RoomRatingSummary; reviews: RoomReview[] };
        }>(`/reviews/room/${room._id}`);
        if (active && res.data) {
          setSummary(res.data.summary);
          setReviews(res.data.reviews || []);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Failed to load guest reviews');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadReviews();

    return () => {
      active = false;
      startScroll();
    };
  }, [isOpen, room, stopScroll, startScroll]);

  return (
    <AnimatePresence>
      {isOpen && room && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(41, 45, 43, 0.72)',
            backdropFilter: 'blur(3px)',
            zIndex: 115,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <motion.div
            data-lenis-prevent
            data-active-modal="true"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="modal-container"
            style={{ maxWidth: '580px' }}
          >
            <div
              style={{
                backgroundColor: '#294C3A',
                color: '#FFFFFF',
                padding: '18px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 800, color: '#FFFFFF' }}>
                  Verified Guest Reviews — {room.name}
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: '#E7E6E0' }}>
                  {summary.reviewCount > 0
                    ? `★ ${summary.averageRating.toFixed(1)} / 5.0 · ${summary.reviewCount} verified stay(s)`
                    : 'Open guest feedback from completed stays'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#E7E6E0',
                  fontSize: '1.5rem',
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>

            <div className="modal-scroll-body" data-lenis-prevent style={{ maxHeight: '65vh' }}>
              {loading ? (
                <LoadingSpinner message="Loading verified guest reviews..." />
              ) : error ? (
                <ErrorMessage message={error} />
              ) : reviews.length === 0 ? (
                <EmptyState
                  title="No Reviews Yet"
                  description="Be the first guest to review this room after completing your stay."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {reviews.map((rev) => {
                    const guestName =
                      typeof rev.guestId === 'object' && rev.guestId?.name
                        ? rev.guestId.name
                        : 'Verified Guest';
                    return (
                      <div
                        key={rev._id}
                        style={{
                          border: '1px solid #E7E6E0',
                          borderRadius: '8px',
                          padding: '14px 16px',
                          backgroundColor: '#F8F7F3',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px',
                            marginBottom: '6px',
                          }}
                        >
                          <span style={{ fontWeight: 700, fontSize: '0.875rem', color: '#292D2B' }}>
                            {guestName}
                          </span>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: '#B18A52',
                              backgroundColor: '#faf5ed',
                              border: '1px solid #ebdcc5',
                              borderRadius: '4px',
                              padding: '2px 8px',
                            }}
                          >
                            {'★'.repeat(rev.rating)}
                            {'☆'.repeat(5 - rev.rating)} ({rev.rating}/5)
                          </span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: '#292D2B', lineHeight: 1.5 }}>
                          {rev.comment || 'Rated stay with no written comment.'}
                        </p>
                        <div style={{ marginTop: '6px', fontSize: '0.72rem', color: '#737873' }}>
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default RoomReviewsModal;
