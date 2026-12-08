import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { ExecutiveAnalyticsData } from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { LoadingSpinner, ErrorMessage } from '../common/Feedback.js';

export const ExecutiveAnalyticsSection: React.FC = () => {
  const [data, setData] = useState<ExecutiveAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadAnalytics = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.get<{ success: boolean; data: ExecutiveAnalyticsData }>(
          '/analytics/overview'
        );
        if (active && res.data) {
          setData(res.data);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Failed to load analytics');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAnalytics();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <LoadingSpinner message="Aggregating revenue & occupancy analytics..." />;
  }

  if (error) {
    return <ErrorMessage message={error} />;
  }

  if (!data) return null;

  const { summary, revenueByRoomType, statusBreakdown, dailyTrend } = data;
  const maxRoomRevenue = Math.max(1, ...revenueByRoomType.map((r) => r.revenue));
  const maxDailyRevenue = Math.max(1, ...dailyTrend.map((d) => d.revenue));
  const totalStatusCount = Math.max(
    1,
    statusBreakdown.reduce((sum, s) => sum + s.count, 0)
  );

  const statusColorMap: Record<string, string> = {
    Confirmed: '#294C3A',
    'Checked-in': '#B18A52',
    'Checked-out': '#78866B',
    Pending: '#64748b',
    Cancelled: '#b91c1c',
  };

  return (
    <div style={{ marginTop: '28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Revenue & Efficiency Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E7E6E0',
            borderTop: '3px solid #294C3A',
            borderRadius: '8px',
            padding: '18px 20px',
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase' }}>
            Gross Active & Completed Revenue
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#294C3A', marginTop: '6px' }}>
            ${summary.totalRevenue.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '4px' }}>
            Across {summary.totalBookings} non-cancelled bookings
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E7E6E0',
            borderTop: '3px solid #B18A52',
            borderRadius: '8px',
            padding: '18px 20px',
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase' }}>
            Realized In-House & Completed
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#B18A52', marginTop: '6px' }}>
            ${summary.realizedRevenue.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '4px' }}>
            Checked-in & Checked-out stays
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E7E6E0',
            borderTop: '3px solid #78866B',
            borderRadius: '8px',
            padding: '18px 20px',
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase' }}>
            Avg. Booking Value / Stay
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#292D2B', marginTop: '6px' }}>
            ${summary.averageBookingValue.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '4px' }}>
            Avg. length: {summary.averageStayNights} night(s)
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))',
          gap: '20px',
        }}
      >
        {/* 14-Day Booking Revenue Trend */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E7E6E0',
            borderRadius: '8px',
            padding: '20px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#292D2B' }}>
                14-Day Booking Revenue Trend
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#737873' }}>
                Daily non-cancelled booking revenue (UTC)
              </p>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(14, 1fr)',
              gap: '6px',
              alignItems: 'end',
              height: '150px',
              paddingTop: '12px',
              borderBottom: '1px solid #E7E6E0',
            }}
          >
            {dailyTrend.map((day, idx) => {
              const heightPct = day.revenue > 0 ? Math.max(8, (day.revenue / maxDailyRevenue) * 100) : 3;
              return (
                <div
                  key={day.date}
                  title={`${day.date}: $${day.revenue} (${day.bookings} bookings)`}
                  style={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                  }}
                >
                  <motion.div
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.35, delay: idx * 0.02, ease: 'easeOut' }}
                    style={{
                      width: '100%',
                      height: `${heightPct}%`,
                      backgroundColor: day.revenue > 0 ? '#294C3A' : '#E7E6E0',
                      borderRadius: '4px 4px 0 0',
                      transformOrigin: 'bottom',
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginTop: '6px',
              fontSize: '0.6875rem',
              color: '#737873',
            }}
          >
            <span>{dailyTrend[0]?.date.slice(5)}</span>
            <span>Last 14 days</span>
            <span>{dailyTrend[dailyTrend.length - 1]?.date.slice(5)}</span>
          </div>
        </div>

        {/* Revenue by Room Category */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E7E6E0',
            borderRadius: '8px',
            padding: '20px',
          }}
        >
          <h3 style={{ margin: '0 0 14px', fontSize: '1rem', fontWeight: 800, color: '#292D2B' }}>
            Revenue by Room Category
          </h3>

          {revenueByRoomType.length === 0 ? (
            <div style={{ fontSize: '0.85rem', color: '#737873', padding: '24px 0' }}>
              No booking revenue recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {revenueByRoomType.map((room, idx) => {
                const widthPct = Math.max(4, Math.round((room.revenue / maxRoomRevenue) * 100));
                return (
                  <div key={room.roomTypeId}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.8125rem',
                        marginBottom: '4px',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: '#292D2B' }}>{room.name}</span>
                      <span style={{ fontWeight: 700, color: '#294C3A' }}>
                        ${room.revenue.toLocaleString()}{' '}
                        <span style={{ color: '#737873', fontWeight: 500 }}>
                          ({room.bookingsCount} stays)
                        </span>
                      </span>
                    </div>
                    <div
                      style={{
                        height: '8px',
                        backgroundColor: '#F8F7F3',
                        borderRadius: '999px',
                        overflow: 'hidden',
                      }}
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${widthPct}%` }}
                        transition={{ duration: 0.45, delay: idx * 0.05, ease: 'easeOut' }}
                        style={{
                          height: '100%',
                          backgroundColor: idx === 0 ? '#294C3A' : '#B18A52',
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Reservation Status Mix */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          border: '1px solid #E7E6E0',
          borderRadius: '8px',
          padding: '20px',
        }}
      >
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 800, color: '#292D2B' }}>
          Reservation Lifecycle Mix
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          {statusBreakdown.map((item) => {
            const pct = Math.round((item.count / totalStatusCount) * 100);
            const dotColor = statusColorMap[item.status] || '#294C3A';
            return (
              <div
                key={item.status}
                style={{
                  flex: '1 1 160px',
                  border: '1px solid #E7E6E0',
                  borderRadius: '8px',
                  padding: '12px 14px',
                  backgroundColor: '#F8F7F3',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 700, color: '#737873' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: dotColor }} />
                  <span>{item.status}</span>
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#292D2B', marginTop: '4px' }}>
                  {item.count} <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#737873' }}>({pct}%)</span>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#737873' }}>
                  ${item.amount.toLocaleString()}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ExecutiveAnalyticsSection;
