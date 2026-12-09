import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { DashboardStats, Reservation, PaginatedResponse, ReservationStatus, RoomUnit, HousekeepingBoardData } from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { StatCard } from '../../components/common/StatCard.js';
import { StatusBadge } from '../../components/common/StatusBadge.js';
import { Pagination } from '../../components/common/Pagination.js';
import { LoadingSpinner, ErrorMessage, EmptyState } from '../../components/common/Feedback.js';
import { HousekeepingBoard } from '../../components/operations/HousekeepingBoard.js';
import { gsap, createMotionContext } from '../../utils/motion.js';

type DashboardTab = 'overview' | 'arrivals' | 'departures' | 'reservations' | 'housekeeping';

export const StaffDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');

  // KPI Stats State
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState<boolean>(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Today's Arrivals State
  const [arrivals, setArrivals] = useState<Reservation[]>([]);
  const [arrivalsLoading, setArrivalsLoading] = useState<boolean>(false);
  const [arrivalsError, setArrivalsError] = useState<string | null>(null);

  // Today's Departures State
  const [departures, setDepartures] = useState<Reservation[]>([]);
  const [departuresLoading, setDeparturesLoading] = useState<boolean>(false);
  const [departuresError, setDeparturesError] = useState<string | null>(null);

  // Front Desk All Reservations State (Paginated & Filterable)
  const [allReservations, setAllReservations] = useState<Reservation[]>([]);
  const [resLoading, setResLoading] = useState<boolean>(false);
  const [resError, setResError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(10);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('checkIn');
  const [sortOrder, setSortOrder] = useState<string>('asc');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });

  // Action status / feedback
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [roomUnits, setRoomUnits] = useState<RoomUnit[]>([]);
  const [checkInTargetRes, setCheckInTargetRes] = useState<Reservation | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const pageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (statsLoading || !stats) return;
    return createMotionContext(pageRef, () => {
      gsap.from('[data-kpi-card]', {
        y: 12,
        opacity: 0,
        duration: 0.38,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    });
  }, [statsLoading, Boolean(stats)]);

  useEffect(() => {
    return createMotionContext(pageRef, () => {
      gsap.from('[data-tab-panel]', {
        y: 8,
        opacity: 0,
        duration: 0.24,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    });
  }, [activeTab]);

  // Fetch Dashboard Stats
  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const res = await api.get<{ success: boolean; data: DashboardStats }>('/staff/dashboard/stats');
      setStats(res.data);
    } catch (err) {
      setStatsError(err instanceof ApiError ? err.message : 'Failed to load dashboard metrics');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Fetch Today's Arrivals
  const fetchArrivals = useCallback(async () => {
    setArrivalsLoading(true);
    setArrivalsError(null);
    try {
      const res = await api.get<PaginatedResponse<Reservation>>('/staff/arrivals?limit=50');
      setArrivals(res.data);
    } catch (err) {
      setArrivalsError(err instanceof ApiError ? err.message : 'Failed to load arrivals list');
    } finally {
      setArrivalsLoading(false);
    }
  }, []);

  // Fetch Today's Departures
  const fetchDepartures = useCallback(async () => {
    setDeparturesLoading(true);
    setDeparturesError(null);
    try {
      const res = await api.get<PaginatedResponse<Reservation>>('/staff/departures?limit=50');
      setDepartures(res.data);
    } catch (err) {
      setDeparturesError(err instanceof ApiError ? err.message : 'Failed to load departures list');
    } finally {
      setDeparturesLoading(false);
    }
  }, []);

  // Fetch Paginated Reservations
  const fetchAllReservations = useCallback(async () => {
    setResLoading(true);
    setResError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sortBy,
        sortOrder,
      });
      if (statusFilter) params.append('status', statusFilter);
      if (dateFilter) params.append('date', dateFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());

      const res = await api.get<PaginatedResponse<Reservation>>(`/staff/reservations?${params.toString()}`);
      setAllReservations(res.data);
      setPagination(res.pagination);
    } catch (err) {
      setResError(err instanceof ApiError ? err.message : 'Failed to load reservations');
    } finally {
      setResLoading(false);
    }
  }, [page, limit, statusFilter, dateFilter, searchQuery, sortBy, sortOrder]);

  // Fetch Room Units for Check-In Readiness Badges
  const fetchRoomUnits = useCallback(async () => {
    try {
      const res = await api.get<{ success: boolean; data: HousekeepingBoardData }>('/housekeeping/units');
      setRoomUnits(res.data?.units || []);
    } catch {
      // Non-blocking: Front Desk operations still run cleanly
    }
  }, []);

  // Initial Data Load
  useEffect(() => {
    fetchStats();
    fetchArrivals();
    fetchDepartures();
    fetchAllReservations();
    fetchRoomUnits();
  }, [fetchStats, fetchArrivals, fetchDepartures, fetchAllReservations, fetchRoomUnits]);

  const getCleanUnitsForCategory = (roomTypeId?: string): RoomUnit[] => {
    if (!roomTypeId) return [];
    return roomUnits.filter(
      (u) => u.roomTypeId?._id === roomTypeId && u.status === 'Clean' && !u.currentReservationId
    );
  };

  const getVacantTurnoverUnitsForCategory = (roomTypeId?: string): RoomUnit[] => {
    if (!roomTypeId) return [];
    return roomUnits.filter(
      (u) =>
        u.roomTypeId?._id === roomTypeId &&
        !u.currentReservationId &&
        (u.status === 'Dirty' || u.status === 'Inspecting')
    );
  };

  const getOutOfOrderUnitsForCategory = (roomTypeId?: string): RoomUnit[] => {
    if (!roomTypeId) return [];
    return roomUnits.filter(
      (u) => u.roomTypeId?._id === roomTypeId && !u.currentReservationId && u.status === 'Out of Order'
    );
  };

  const getOccupiedUnitsForCategory = (roomTypeId?: string): RoomUnit[] => {
    if (!roomTypeId) return [];
    return roomUnits.filter((u) => u.roomTypeId?._id === roomTypeId && Boolean(u.currentReservationId));
  };

  const getAssignedUnitNumber = (reservationId: string): string | null => {
    const match = roomUnits.find((u) => u.currentReservationId?._id === reservationId);
    return match ? match.roomNumber : null;
  };

  const openCheckInModal = (res: Reservation) => {
    const cleanUnits = getCleanUnitsForCategory(res.roomTypeId?._id);
    setSelectedUnitId(cleanUnits[0]?._id || '');
    setCheckInTargetRes(res);
  };

  const handleAssignUnitOnly = async (reservationId: string, unitId: string) => {
    if (!unitId) return;
    setActionLoadingId(reservationId);
    setActionSuccess(null);
    try {
      const assignRes = await api.post<{ success: boolean; message: string }>(
        `/housekeeping/units/${unitId}/assign-stay`,
        { reservationId }
      );
      setActionSuccess(assignRes.message);
      setCheckInTargetRes(null);
      setTimeout(() => setActionSuccess(null), 5000);
      fetchStats();
      fetchArrivals();
      fetchDepartures();
      fetchAllReservations();
      fetchRoomUnits();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Failed to assign room unit');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Execute Check-in / Check-out Action
  const handleStatusTransition = async (
    reservationId: string,
    newStatus: ReservationStatus,
    assignUnitId?: string
  ) => {
    setActionLoadingId(reservationId);
    setActionSuccess(null);
    try {
      await api.patch<{ success: boolean; message: string }>(`/staff/reservations/${reservationId}/status`, {
        status: newStatus,
      });

      let extraNote = '';
      if (newStatus === 'Checked-in' && assignUnitId) {
        try {
          const assignRes = await api.post<{ success: boolean; message: string }>(
            `/housekeeping/units/${assignUnitId}/assign-stay`,
            { reservationId }
          );
          extraNote = ` · ${assignRes.message}`;
        } catch {
          // Non-blocking
        }
      } else if (newStatus === 'Checked-out') {
        try {
          const releaseRes = await api.post<{ success: boolean; message: string }>(
            '/housekeeping/units/release-by-reservation',
            { reservationId }
          );
          extraNote = ` · ${releaseRes.message}`;
        } catch {
          // Non-blocking
        }
      }

      setActionSuccess(`Reservation transitioned to '${newStatus}' successfully${extraNote}`);
      setCheckInTargetRes(null);
      setTimeout(() => setActionSuccess(null), 5000);

      // Refresh all views
      fetchStats();
      fetchArrivals();
      fetchDepartures();
      fetchAllReservations();
      fetchRoomUnits();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Failed to update reservation status');
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatDate = (isoStr: string) => {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  };

  return (
    <div ref={pageRef} style={{ backgroundColor: '#F8F7F3', minHeight: 'calc(100vh - 66px)', padding: '32px 20px 60px' }}>
      <div style={{ maxWidth: '1280px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '28px', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.025em' }}>
              Front Desk & Operations Terminal
            </h1>
            <p style={{ color: '#737873', fontSize: '0.9375rem', marginTop: '6px' }}>
              Real-time room occupancy, daily arrivals, departures, and operational check-in/out workflows.
            </p>
          </div>
          <button
            onClick={() => {
              fetchStats();
              fetchArrivals();
              fetchDepartures();
              fetchAllReservations();
            }}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E7E6E0',
              color: '#292D2B',
              fontWeight: 600,
              fontSize: '0.8125rem',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(41, 45, 43, 0.04)',
              transition: 'all 0.15s ease',
            }}
            onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#f4f3ef')}
            onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#FFFFFF')}
          >
            ↻ Refresh Operations Data
          </button>
        </div>

        {actionSuccess && (
          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              color: '#166534',
              padding: '12px 16px',
              borderRadius: '6px',
              marginBottom: '20px',
              fontWeight: 600,
              fontSize: '0.875rem',
            }}
          >
            ✓ {actionSuccess}
          </div>
        )}

        {/* KPI Section */}
        {statsLoading ? (
          <LoadingSpinner message="Calculating real-time hotel metrics..." />
        ) : statsError ? (
          <ErrorMessage message={statsError} onRetry={fetchStats} />
        ) : stats ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '16px',
              marginBottom: '32px',
            }}
          >
            <StatCard
              title="Total Room Inventory"
              value={stats.totalRoomInventory}
              subtitle="Across active room types"
              variant="primary"
            />
            <StatCard
              title="Occupied Rooms"
              value={stats.occupiedRooms}
              subtitle={`${stats.occupancyRate}% occupancy`}
              variant="accent"
            />
            <StatCard
              title="Available Rooms"
              value={stats.availableRooms}
              subtitle="Ready for booking"
              variant="secondary"
            />
            <StatCard
              title="Occupancy Rate"
              value={`${stats.occupancyRate}%`}
              subtitle="Current live occupancy"
              variant="primary"
            />
            <StatCard
              title="Today's Arrivals"
              value={stats.todayArrivalsCount}
              subtitle="Scheduled check-ins"
              variant="accent"
            />
            <StatCard
              title="Today's Departures"
              value={stats.todayDeparturesCount}
              subtitle="Scheduled check-outs"
              variant="neutral"
            />
          </div>
        ) : null}

        {/* Tab Navigation */}
        <div className="subnav-tabs" style={{ borderBottom: '1px solid #E7E6E0', marginBottom: '24px' }}>
          {(
            [
              { id: 'overview', label: 'Operations Overview' },
              { id: 'arrivals', label: `Today's Arrivals (${stats?.todayArrivalsCount || 0})` },
              { id: 'departures', label: `Today's Departures (${stats?.todayDeparturesCount || 0})` },
              { id: 'reservations', label: 'Front Desk Master Register' },
              { id: 'housekeeping', label: 'Housekeeping & Rooms' },
            ] as const
          ).map((tab) => {
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  position: 'relative',
                  padding: '10px 18px',
                  fontWeight: 700,
                  fontSize: '0.875rem',
                  border: 'none',
                  color: isTabActive ? '#294C3A' : '#737873',
                  backgroundColor: 'transparent',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {tab.label}
                {isTabActive && (
                  <motion.div
                    layoutId="staff-tab-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: '2px',
                      backgroundColor: '#294C3A',
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* TAB CONTENT: Overview (Arrivals & Departures Split View) */}
        <div key={activeTab} data-tab-panel>
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '24px' }}>
            {/* Quick Arrivals Panel */}
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #E7E6E0', padding: '20px', boxShadow: '0 1px 3px rgba(41, 45, 43, 0.03)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B', margin: 0 }}>
                  Today's Scheduled Arrivals
                </h2>
                <span style={{ fontSize: '0.6875rem', backgroundColor: '#faf5ed', color: '#B18A52', border: '1px solid #ebdcc5', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                  {arrivals.length} Guest(s)
                </span>
              </div>
              {arrivalsError && <ErrorMessage message={arrivalsError} />}
              {arrivalsLoading ? (
                <LoadingSpinner message="Querying arrivals..." />
              ) : arrivals.length === 0 ? (
                <EmptyState title="No Arrivals Scheduled for Today" description="All confirmed guests for today have arrived or no new check-ins are scheduled." />
              ) : (
                <div className="table-responsive">
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #E7E6E0', color: '#737873', fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        <th style={{ padding: '8px' }}>Reference</th>
                        <th style={{ padding: '8px' }}>Guest</th>
                        <th style={{ padding: '8px' }}>Room</th>
                        <th style={{ padding: '8px' }}>Status</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {arrivals.map((res) => (
                        <tr key={res._id} style={{ borderBottom: '1px solid #F8F7F3' }}>
                          <td style={{ padding: '10px 8px', fontWeight: 700, color: '#294C3A', fontFamily: 'monospace' }}>{res.reservationReference}</td>
                          <td style={{ padding: '10px 8px' }}>
                            <div style={{ fontWeight: 600, color: '#292D2B' }}>{res.guestId?.name || 'Guest'}</div>
                            <div style={{ fontSize: '0.75rem', color: '#737873' }}>{res.guestId?.email}</div>
                          </td>
                          <td style={{ padding: '10px 8px' }}>
                            <div style={{ fontWeight: 500, color: '#292D2B' }}>{res.roomTypeId?.name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#737873' }}>
                              {res.roomCount} room(s) · {res.guestCount} guest(s)
                            </div>
                            {res.status === 'Confirmed' && (
                              <div
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  marginTop: '2px',
                                  color: getCleanUnitsForCategory(res.roomTypeId?._id).length > 0 ? '#166534' : '#b91c1c',
                                }}
                              >
                                {getCleanUnitsForCategory(res.roomTypeId?._id).length} Vacant · Clean unit(s) ready
                              </div>
                            )}
                            {res.status === 'Checked-in' && (
                              getAssignedUnitNumber(res._id) ? (
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: '2px', color: '#1d4ed8' }}>
                                  Assigned: Room {getAssignedUnitNumber(res._id)}
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: '2px', color: '#b45309' }}>
                                  Room unit unassigned
                                </div>
                              )
                            )}
                          </td>
                          <td style={{ padding: '10px 8px' }}><StatusBadge status={res.status} /></td>
                          <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                            {res.status === 'Confirmed' && (
                              <button
                                onClick={() => openCheckInModal(res)}
                                disabled={actionLoadingId === res._id}
                                style={{
                                  padding: '5px 12px',
                                  backgroundColor: '#294C3A',
                                  color: '#FFFFFF',
                                  border: 'none',
                                  borderRadius: '4px',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {actionLoadingId === res._id ? 'Updating...' : 'Check In'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Quick Departures Panel */}
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #E7E6E0', padding: '20px', boxShadow: '0 1px 3px rgba(41, 45, 43, 0.03)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B', margin: 0 }}>
                  Today's Scheduled Departures
                </h2>
                <span style={{ fontSize: '0.6875rem', backgroundColor: '#F8F7F3', color: '#737873', border: '1px solid #E7E6E0', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                  {departures.length} Guest(s)
                </span>
              </div>
              {departuresError && <ErrorMessage message={departuresError} />}
              {departuresLoading ? (
                <LoadingSpinner message="Querying departures..." />
              ) : departures.length === 0 ? (
                <EmptyState title="No Departures Scheduled for Today" description="No guests are due to check out on today's business date." />
              ) : (
                <div className="table-responsive">
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #E7E6E0', color: '#737873', fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        <th style={{ padding: '8px' }}>Reference</th>
                        <th style={{ padding: '8px' }}>Guest</th>
                        <th style={{ padding: '8px' }}>Room</th>
                        <th style={{ padding: '8px' }}>Status</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {departures.map((res) => (
                        <tr key={res._id} style={{ borderBottom: '1px solid #F8F7F3' }}>
                          <td style={{ padding: '10px 8px', fontWeight: 700, color: '#292D2B', fontFamily: 'monospace' }}>{res.reservationReference}</td>
                          <td style={{ padding: '10px 8px' }}>
                            <div style={{ fontWeight: 600, color: '#292D2B' }}>{res.guestId?.name || 'Guest'}</div>
                            <div style={{ fontSize: '0.75rem', color: '#737873' }}>{res.guestId?.email}</div>
                          </td>
                          <td style={{ padding: '10px 8px' }}>
                            <div style={{ fontWeight: 500, color: '#292D2B' }}>{res.roomTypeId?.name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#737873' }}>{res.roomCount} room(s)</div>
                            {res.status === 'Checked-in' && (
                              getAssignedUnitNumber(res._id) ? (
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: '2px', color: '#1d4ed8' }}>
                                  Assigned: Room {getAssignedUnitNumber(res._id)}
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: '2px', color: '#b45309' }}>
                                  Room unit unassigned
                                </div>
                              )
                            )}
                          </td>
                          <td style={{ padding: '10px 8px' }}><StatusBadge status={res.status} /></td>
                          <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                            {res.status === 'Checked-in' && (
                              <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                {!getAssignedUnitNumber(res._id) && (
                                  <button
                                    type="button"
                                    onClick={() => openCheckInModal(res)}
                                    disabled={actionLoadingId === res._id}
                                    style={{
                                      padding: '5px 10px',
                                      backgroundColor: '#FFFFFF',
                                      color: '#294C3A',
                                      border: '1px solid #294C3A',
                                      borderRadius: '4px',
                                      fontSize: '0.75rem',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Assign Unit
                                  </button>
                                )}
                                <button
                                  onClick={() => handleStatusTransition(res._id, 'Checked-out')}
                                  disabled={actionLoadingId === res._id}
                                  style={{
                                    padding: '5px 12px',
                                    backgroundColor: '#78866B', // Muted Olive
                                    color: '#FFFFFF',
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  {actionLoadingId === res._id ? 'Updating...' : 'Check Out'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB CONTENT: Front Desk Master Register (Paginated & Filterable) */}
        {(activeTab === 'reservations' || activeTab === 'arrivals' || activeTab === 'departures') && (
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #E7E6E0', padding: '20px', boxShadow: '0 1px 3px rgba(41, 45, 43, 0.03)' }}>
            {/* Controls Bar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ flex: '1 1 240px' }}>
                <input
                  type="text"
                  placeholder="Search reference, guest name or email..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.8125rem',
                    boxSizing: 'border-box',
                    color: '#292D2B',
                  }}
                />
              </div>
              <div>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.8125rem',
                    backgroundColor: '#FFFFFF',
                    color: '#292D2B',
                  }}
                >
                  <option value="">All Statuses</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Checked-in">Checked-in</option>
                  <option value="Checked-out">Checked-out</option>
                  <option value="Cancelled">Cancelled</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
              <div>
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setPage(1);
                  }}
                  style={{
                    padding: '7px 10px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.8125rem',
                    color: '#292D2B',
                  }}
                />
              </div>
              <div>
                <select
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(e) => {
                    const [field, order] = e.target.value.split(':');
                    setSortBy(field || 'checkIn');
                    setSortOrder(order || 'asc');
                    setPage(1);
                  }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    fontSize: '0.8125rem',
                    backgroundColor: '#FFFFFF',
                    color: '#292D2B',
                  }}
                >
                  <option value="checkIn:asc">Check-in: Earliest First</option>
                  <option value="checkIn:desc">Check-in: Latest First</option>
                  <option value="checkOut:asc">Check-out: Earliest First</option>
                  <option value="createdAt:desc">Created: Newest First</option>
                  <option value="totalAmount:desc">Price: Highest First</option>
                </select>
              </div>
              {(statusFilter || dateFilter || searchQuery) && (
                <button
                  onClick={() => {
                    setStatusFilter('');
                    setDateFilter('');
                    setSearchQuery('');
                    setPage(1);
                  }}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '6px',
                    border: '1px solid #E7E6E0',
                    backgroundColor: '#F8F7F3',
                    color: '#737873',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* Table */}
            {resLoading ? (
              <LoadingSpinner message="Querying reservations register..." />
            ) : resError ? (
              <ErrorMessage message={resError} onRetry={fetchAllReservations} />
            ) : allReservations.length === 0 ? (
              <EmptyState
                title="No Reservations Found"
                description="No records match your active search or filtering parameters."
                actionLabel="Reset All Filters"
                onAction={() => {
                  setStatusFilter('');
                  setDateFilter('');
                  setSearchQuery('');
                  setPage(1);
                }}
              />
            ) : (
              <div className="table-responsive" style={{ border: '1px solid #E7E6E0', borderRadius: '6px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem', textAlign: 'left' }}>
                  <thead style={{ backgroundColor: '#F8F7F3', borderBottom: '1px solid #E7E6E0', color: '#737873', fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <tr>
                      <th style={{ padding: '10px 14px' }}>Reference</th>
                      <th style={{ padding: '10px 14px' }}>Guest Details</th>
                      <th style={{ padding: '10px 14px' }}>Room Category</th>
                      <th style={{ padding: '10px 14px' }}>Stay Duration</th>
                      <th style={{ padding: '10px 14px' }}>Configuration</th>
                      <th style={{ padding: '10px 14px' }}>Total Amount</th>
                      <th style={{ padding: '10px 14px' }}>Status</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Front Desk Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allReservations.map((res) => (
                      <tr key={res._id} style={{ borderBottom: '1px solid #F8F7F3' }}>
                        <td style={{ padding: '12px 14px', fontWeight: 700, color: '#294C3A', fontFamily: 'monospace' }}>
                          {res.reservationReference}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 600, color: '#292D2B' }}>{res.guestId?.name || 'Guest'}</div>
                          <div style={{ fontSize: '0.75rem', color: '#737873' }}>{res.guestId?.email}</div>
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: 500, color: '#292D2B' }}>
                          <div>{res.roomTypeId?.name}</div>
                          {res.status === 'Checked-in' && (
                            getAssignedUnitNumber(res._id) ? (
                              <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: '2px', color: '#1d4ed8' }}>
                                Assigned: Room {getAssignedUnitNumber(res._id)}
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: '2px', color: '#b45309' }}>
                                Room unit unassigned
                              </div>
                            )
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: '0.75rem' }}>
                          <div style={{ color: '#292D2B', fontWeight: 600 }}>{formatDate(res.checkIn)}</div>
                          <div style={{ color: '#737873' }}>to {formatDate(res.checkOut)}</div>
                        </td>
                        <td style={{ padding: '12px 14px', color: '#292D2B' }}>
                          <span style={{ fontWeight: 600 }}>{res.roomCount}</span> room(s) · {res.guestCount} guest(s)
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: 700, color: '#292D2B' }}>
                          ${res.totalAmount}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <StatusBadge status={res.status} />
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                          {res.status === 'Confirmed' && (
                            <button
                              onClick={() => openCheckInModal(res)}
                              disabled={actionLoadingId === res._id}
                              style={{
                                padding: '5px 12px',
                                backgroundColor: '#294C3A', // Deep Forest Green
                                color: '#FFFFFF',
                                border: 'none',
                                borderRadius: '4px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {actionLoadingId === res._id ? '...' : 'Check In'}
                            </button>
                          )}
                          {res.status === 'Checked-in' && (
                            <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              {!getAssignedUnitNumber(res._id) && (
                                <button
                                  type="button"
                                  onClick={() => openCheckInModal(res)}
                                  disabled={actionLoadingId === res._id}
                                  style={{
                                    padding: '5px 10px',
                                    backgroundColor: '#FFFFFF',
                                    color: '#294C3A',
                                    border: '1px solid #294C3A',
                                    borderRadius: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Assign Unit
                                </button>
                              )}
                              <button
                                onClick={() => handleStatusTransition(res._id, 'Checked-out')}
                                disabled={actionLoadingId === res._id}
                                style={{
                                  padding: '5px 12px',
                                  backgroundColor: '#78866B', // Muted Olive
                                  color: '#FFFFFF',
                                  border: 'none',
                                  borderRadius: '4px',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {actionLoadingId === res._id ? '...' : 'Check Out'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pagination pagination={pagination} onPageChange={(p) => setPage(p)} />
              </div>
            )}
          </div>
        )}

        {/* TAB CONTENT: Housekeeping & Room Readiness */}
        {activeTab === 'housekeeping' && (
          <HousekeepingBoard />
        )}
        </div>

        {/* Check-In Room Unit Assignment Modal */}
        <AnimatePresence>
          {checkInTargetRes && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(41, 45, 43, 0.72)',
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
                transition={{ duration: 0.22 }}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  maxWidth: '460px',
                  width: '100%',
                  padding: '24px',
                  border: '1px solid #E7E6E0',
                }}
              >
                <h3 style={{ margin: '0 0 6px', fontSize: '1.125rem', fontWeight: 800, color: '#292D2B' }}>
                  {checkInTargetRes.status === 'Checked-in'
                    ? 'Assign Clean Room Unit'
                    : 'Check In Guest & Assign Clean Room'}
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '0.875rem', color: '#737873', lineHeight: 1.5 }}>
                  <strong>{checkInTargetRes.guestId?.name}</strong> ({checkInTargetRes.reservationReference}) ·{' '}
                  {checkInTargetRes.roomTypeId?.name}
                </p>

                {(() => {
                  const categoryId = checkInTargetRes.roomTypeId?._id;
                  const cleanUnits = getCleanUnitsForCategory(categoryId);
                  const dirtyOrInspectingUnits = getVacantTurnoverUnitsForCategory(categoryId);
                  const outOfOrderUnits = getOutOfOrderUnitsForCategory(categoryId);
                  const occupiedUnits = getOccupiedUnitsForCategory(categoryId);
                  const isAlreadyCheckedIn = checkInTargetRes.status === 'Checked-in';

                  return (
                    <div style={{ marginBottom: '18px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                        <span style={{ backgroundColor: '#ecfdf5', color: '#166534', border: '1px solid #bbf7d0', fontSize: '0.7rem', fontWeight: 700, padding: '3px 8px', borderRadius: '999px' }}>
                          {cleanUnits.length} Vacant · Clean
                        </span>
                        <span style={{ backgroundColor: '#fefce8', color: '#854d0e', border: '1px solid #fef08a', fontSize: '0.7rem', fontWeight: 700, padding: '3px 8px', borderRadius: '999px' }}>
                          {dirtyOrInspectingUnits.length} Vacant · Dirty/Inspecting
                        </span>
                        <span style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.7rem', fontWeight: 700, padding: '3px 8px', borderRadius: '999px' }}>
                          {occupiedUnits.length} Occupied
                        </span>
                      </div>

                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#737873', marginBottom: '6px' }}>
                        SELECT ROOM UNIT ({checkInTargetRes.roomTypeId?.name})
                      </label>

                      <select
                        value={selectedUnitId}
                        onChange={(e) => setSelectedUnitId(e.target.value)}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', backgroundColor: '#FFFFFF' }}
                      >
                        <optgroup label={`Ready to Assign — Vacant & Clean (${cleanUnits.length})`}>
                          {cleanUnits.length > 0 ? (
                            cleanUnits.map((u) => (
                              <option key={u._id} value={u._id}>
                                Room {u.roomNumber} · Floor {u.floor} — Vacant · Clean &amp; Ready
                              </option>
                            ))
                          ) : (
                            <option disabled value="__none_clean__">
                              No Vacant &amp; Clean rooms right now
                            </option>
                          )}
                        </optgroup>

                        {dirtyOrInspectingUnits.length > 0 && (
                          <optgroup label={`Vacant — Needs Cleaning / Inspection (${dirtyOrInspectingUnits.length})`}>
                            {dirtyOrInspectingUnits.map((u) => (
                              <option key={u._id} value={u._id} disabled>
                                Room {u.roomNumber} · Floor {u.floor} — Vacant · {u.status} (Clean first)
                              </option>
                            ))}
                          </optgroup>
                        )}

                        {outOfOrderUnits.length > 0 && (
                          <optgroup label={`Out of Order — Maintenance (${outOfOrderUnits.length})`}>
                            {outOfOrderUnits.map((u) => (
                              <option key={u._id} value={u._id} disabled>
                                Room {u.roomNumber} · Floor {u.floor} — Out of Order
                              </option>
                            ))}
                          </optgroup>
                        )}

                        {occupiedUnits.length > 0 && (
                          <optgroup label={`Currently Occupied — In Use (${occupiedUnits.length})`}>
                            {occupiedUnits.map((u) => (
                              <option key={u._id} value={u._id} disabled>
                                Room {u.roomNumber} · Occupied ({u.currentReservationId?.reservationReference || 'Active Stay'})
                              </option>
                            ))}
                          </optgroup>
                        )}

                        {!isAlreadyCheckedIn && (
                          <optgroup label="Skip Assignment">
                            <option value="">Skip room number for now (Assign unit later)</option>
                          </optgroup>
                        )}
                      </select>

                      {cleanUnits.length === 0 && (
                        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '10px 12px', borderRadius: '6px', fontSize: '0.8125rem', fontWeight: 600, marginTop: '10px' }}>
                          No Vacant &amp; Clean rooms in {checkInTargetRes.roomTypeId?.name}.
                          {dirtyOrInspectingUnits.length > 0
                            ? ` ${dirtyOrInspectingUnits.length} vacant room(s) need cleaning in Housekeeping first.`
                            : ' Mark a vacant room Clean in Housekeeping & Rooms.'}
                        </div>
                      )}

                      {!isAlreadyCheckedIn && selectedUnitId === '' && (
                        <div style={{ backgroundColor: '#faf5ed', border: '1px solid #e8dbc5', color: '#92400e', padding: '9px 12px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 600, marginTop: '10px' }}>
                          Tip: Checking in without selecting a unit will mark the guest Checked-in, and you can click &ldquo;Assign Unit&rdquo; anytime afterward.
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setCheckInTargetRes(null)}
                    disabled={actionLoadingId === checkInTargetRes._id}
                    style={{ padding: '8px 16px', backgroundColor: '#FFFFFF', border: '1px solid #E7E6E0', borderRadius: '6px', fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      checkInTargetRes.status === 'Checked-in'
                        ? handleAssignUnitOnly(checkInTargetRes._id, selectedUnitId)
                        : handleStatusTransition(checkInTargetRes._id, 'Checked-in', selectedUnitId || undefined)
                    }
                    disabled={
                      actionLoadingId === checkInTargetRes._id ||
                      (checkInTargetRes.status === 'Checked-in' && !selectedUnitId)
                    }
                    style={{
                      padding: '8px 18px',
                      backgroundColor:
                        checkInTargetRes.status === 'Checked-in' && !selectedUnitId ? '#d4d2c9' : '#294C3A',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: 700,
                      fontSize: '0.875rem',
                      cursor:
                        actionLoadingId === checkInTargetRes._id ||
                        (checkInTargetRes.status === 'Checked-in' && !selectedUnitId)
                          ? 'not-allowed'
                          : 'pointer',
                    }}
                  >
                    {actionLoadingId === checkInTargetRes._id
                      ? 'Saving...'
                      : checkInTargetRes.status === 'Checked-in'
                        ? 'Assign Selected Room'
                        : 'Confirm Check In'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default StaffDashboardPage;
