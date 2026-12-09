import React, { useCallback, useEffect, useState } from 'react';
import type {
  HousekeepingBoardData,
  HousekeepingStatus,
  HousekeepingSummary,
  MaintenanceCategory,
  MaintenanceSeverity,
  RoomChecklist,
  RoomUnit,
} from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.js';
import { EmptyState, ErrorMessage, LoadingSpinner } from '../../components/common/Feedback.js';

const DEFAULT_CHECKLIST: RoomChecklist = {
  linensChanged: false,
  bathroomSanitized: false,
  towelsReplenished: false,
  minibarRestocked: false,
};

const CHECKLIST_ITEMS: ReadonlyArray<{ key: keyof RoomChecklist; label: string }> = [
  { key: 'linensChanged', label: 'Bed Linens Changed' },
  { key: 'bathroomSanitized', label: 'Bathroom Sanitized' },
  { key: 'towelsReplenished', label: 'Towels Replenished' },
  { key: 'minibarRestocked', label: 'Minibar Restocked' },
];

const STATUS_STYLE: Record<
  HousekeepingStatus,
  { bg: string; color: string; border: string; label: string }
> = {
  Dirty: { bg: '#fef2f2', color: '#991b1b', border: '#fecaca', label: 'Needs Cleaning (Dirty)' },
  Inspecting: { bg: '#fefce8', color: '#854d0e', border: '#fef08a', label: 'Awaiting Inspection' },
  Clean: { bg: '#ecfdf5', color: '#166534', border: '#bbf7d0', label: 'Verified Clean' },
  'Out of Order': { bg: '#f3f4f6', color: '#374151', border: '#d1d5db', label: 'Out of Order (Locked)' },
};

const isChecklistComplete = (cl: RoomChecklist): boolean =>
  cl.linensChanged && cl.bathroomSanitized && cl.towelsReplenished && cl.minibarRestocked;

export const HousekeeperDashboardPage: React.FC = () => {
  const { user } = useAuth();

  const [units, setUnits] = useState<RoomUnit[]>([]);
  const [summary, setSummary] = useState<HousekeepingSummary>({
    totalUnits: 0,
    clean: 0,
    dirty: 0,
    inspecting: 0,
    outOfOrder: 0,
    urgent: 0,
    occupied: 0,
  });
  const [roomTypes, setRoomTypes] = useState<Array<{ _id: string; name: string; totalInventory: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters (default to Dirty so housekeepers immediately see rooms needing cleaning)
  const [statusFilter, setStatusFilter] = useState<string>('Dirty');
  const [occupancyFilter, setOccupancyFilter] = useState<'all' | 'vacant' | 'occupied'>('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Per-card interactive checklist & note drafts
  const [checklistDrafts, setChecklistDrafts] = useState<Record<string, RoomChecklist>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyUnitId, setBusyUnitId] = useState<string | null>(null);

  // Maintenance issue report modal
  const [issueRoom, setIssueRoom] = useState<RoomUnit | null>(null);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueDesc, setIssueDesc] = useState('');
  const [issueCategory, setIssueCategory] = useState<MaintenanceCategory>('HVAC / AC');
  const [issueSeverity, setIssueSeverity] = useState<MaintenanceSeverity>('Critical');
  const [issueSaving, setIssueSaving] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 5000);
  };

  const fetchBoard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (roomTypeFilter) params.append('roomTypeId', roomTypeFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      const qs = params.toString();

      const res = await api.get<{ success: boolean; data: HousekeepingBoardData }>(
        `/housekeeping/units${qs ? `?${qs}` : ''}`
      );
      const nextUnits = res.data?.units || [];
      setUnits(nextUnits);
      setSummary(res.data.summary);
      setRoomTypes(res.data.roomTypes || []);

      const nextChecklists: Record<string, RoomChecklist> = {};
      const nextNotes: Record<string, string> = {};
      nextUnits.forEach((u) => {
        nextChecklists[u._id] = u.checklist ? { ...u.checklist } : { ...DEFAULT_CHECKLIST };
        nextNotes[u._id] = u.notes || '';
      });
      setChecklistDrafts(nextChecklists);
      setNoteDrafts(nextNotes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load housekeeping rooms');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, roomTypeFilter, searchQuery]);

  useEffect(() => {
    void fetchBoard();
  }, [fetchBoard]);

  const toggleChecklistItem = (unitId: string, key: keyof RoomChecklist) => {
    setChecklistDrafts((prev) => {
      const current = prev[unitId] || { ...DEFAULT_CHECKLIST };
      return {
        ...prev,
        [unitId]: {
          ...current,
          [key]: !current[key],
        },
      };
    });
  };

  const handleSaveProgress = async (unit: RoomUnit) => {
    const draft = checklistDrafts[unit._id] || { ...DEFAULT_CHECKLIST };
    const note = (noteDrafts[unit._id] ?? unit.notes ?? '').trim();
    setBusyUnitId(unit._id);
    setError(null);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/units/${unit._id}`,
        { checklist: draft, notes: note }
      );
      showToast(res.message || `Saved checklist progress for Room ${unit.roomNumber}.`);
      await fetchBoard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save cleaning progress');
    } finally {
      setBusyUnitId(null);
    }
  };

  const handleSubmitForInspection = async (unit: RoomUnit) => {
    const draft = checklistDrafts[unit._id] || { ...DEFAULT_CHECKLIST };
    if (!isChecklistComplete(draft)) {
      setError(`Please check all 4 items for Room ${unit.roomNumber} before submitting for inspection.`);
      return;
    }
    const note = (noteDrafts[unit._id] ?? unit.notes ?? '').trim();
    setBusyUnitId(unit._id);
    setError(null);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/units/${unit._id}`,
        {
          status: 'Inspecting',
          checklist: draft,
          notes: note,
        }
      );
      showToast(res.message || `Room ${unit.roomNumber} submitted for Front Desk inspection.`);
      await fetchBoard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit room for inspection');
    } finally {
      setBusyUnitId(null);
    }
  };

  const handleMarkDirty = async (unit: RoomUnit) => {
    setBusyUnitId(unit._id);
    setError(null);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/units/${unit._id}`,
        { status: 'Dirty' }
      );
      showToast(res.message);
      await fetchBoard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to flag room Dirty');
    } finally {
      setBusyUnitId(null);
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueRoom) return;
    setIssueSaving(true);
    setIssueError(null);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/housekeeping/maintenance', {
        roomUnitId: issueRoom._id,
        title: issueTitle.trim(),
        description: issueDesc.trim(),
        category: issueCategory,
        severity: issueSeverity,
      });
      showToast(res.message);
      setIssueRoom(null);
      setIssueTitle('');
      setIssueDesc('');
      await fetchBoard();
    } catch (err) {
      setIssueError(err instanceof ApiError ? err.message : 'Failed to submit maintenance issue');
    } finally {
      setIssueSaving(false);
    }
  };

  // Sort Urgent Turnover rooms first, then floor & room number
  const visibleUnits = units
    .filter((u) => {
      if (occupancyFilter === 'vacant') return !u.currentReservationId;
      if (occupancyFilter === 'occupied') return Boolean(u.currentReservationId);
      return true;
    })
    .sort((a, b) => {
      if (a.priority === 'Urgent Turnover' && b.priority !== 'Urgent Turnover') return -1;
      if (a.priority !== 'Urgent Turnover' && b.priority === 'Urgent Turnover') return 1;
      if (a.floor !== b.floor) return a.floor - b.floor;
      return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
    });

  const filterTabs: Array<{ key: string; label: string; count: number; accent: string }> = [
    { key: 'Dirty', label: 'Needs Cleaning', count: summary.dirty, accent: '#991b1b' },
    { key: 'Inspecting', label: 'Awaiting Inspection', count: summary.inspecting, accent: '#854d0e' },
    { key: 'Clean', label: 'Verified Clean', count: summary.clean, accent: '#166534' },
    { key: '', label: 'All Rooms', count: summary.totalUnits, accent: '#294C3A' },
  ];

  return (
    <main style={{ backgroundColor: '#F8F7F3', minHeight: 'calc(100vh - 66px)', padding: '28px 16px 60px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
          <div>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#B18A52' }}>
              Housekeeping Portal · {user?.name || 'Attendant'}
            </span>
            <h1 style={{ fontSize: '1.625rem', fontWeight: 800, color: '#292D2B', margin: '2px 0 4px', letterSpacing: '-0.02em' }}>
              Room Cleaning &amp; Inspection Queue
            </h1>
            <p style={{ color: '#737873', fontSize: '0.875rem', margin: 0 }}>
              Complete all 4 checklist items on a Dirty room and submit it for Front Desk inspection approval.
              {summary.urgent > 0 && (
                <strong style={{ color: '#b91c1c', marginLeft: '8px' }}>
                  • {summary.urgent} Urgent Turnover{summary.urgent > 1 ? 's' : ''} prioritized
                </strong>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchBoard()}
            disabled={loading}
            style={{
              padding: '9px 16px',
              backgroundColor: '#FFFFFF',
              color: '#294C3A',
              border: '1px solid #294C3A',
              borderRadius: '6px',
              fontWeight: 700,
              fontSize: '0.8125rem',
              cursor: loading ? 'wait' : 'pointer',
            }}
          >
            {loading ? 'Refreshing...' : '↻ Refresh Rooms'}
          </button>
        </div>

        {/* How It Works Simple Banner */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E7E6E0',
            borderLeft: '4px solid #294C3A',
            borderRadius: '8px',
            padding: '12px 16px',
            marginBottom: '18px',
            fontSize: '0.8125rem',
            color: '#292D2B',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'center',
          }}
        >
          <strong style={{ color: '#294C3A' }}>3-Step Quality Rule:</strong>
          <span>1. Check Dirty rooms →</span>
          <span>2. Complete 4/4 Cleaning Checklist →</span>
          <span>3. Click <strong>Submit for Inspection</strong> (Front Desk approves final Clean status).</span>
        </div>

        {/* Summary Filter Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '18px' }}>
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key || 'all'}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                style={{
                  textAlign: 'left',
                  backgroundColor: active ? '#294C3A' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#292D2B',
                  border: active ? '1px solid #294C3A' : '1px solid #E7E6E0',
                  borderRadius: '8px',
                  padding: '14px 16px',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: active ? '#E7E6E0' : '#737873' }}>
                  {tab.label}
                </div>
                <div style={{ fontSize: '1.625rem', fontWeight: 800, marginTop: '4px', color: active ? '#FFFFFF' : tab.accent }}>
                  {tab.count}
                </div>
              </button>
            );
          })}
        </div>

        {/* Search & Filters */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E7E6E0',
            borderRadius: '8px',
            padding: '12px 14px',
            marginBottom: '20px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <select
            value={occupancyFilter}
            onChange={(e) => setOccupancyFilter(e.target.value as 'all' | 'vacant' | 'occupied')}
            aria-label="Filter by occupancy"
            style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', minWidth: '165px' }}
          >
            <option value="all">All Occupancy ({units.length})</option>
            <option value="vacant">Vacant Only ({units.filter((u) => !u.currentReservationId).length})</option>
            <option value="occupied">Occupied Only ({units.filter((u) => Boolean(u.currentReservationId)).length})</option>
          </select>

          <select
            value={roomTypeFilter}
            onChange={(e) => setRoomTypeFilter(e.target.value)}
            aria-label="Filter by room category"
            style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', minWidth: '185px' }}
          >
            <option value="">All Room Categories</option>
            {roomTypes.map((rt) => (
              <option key={rt._id} value={rt._id}>
                {rt.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Search room # or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', flex: 1, minWidth: '180px' }}
          />
        </div>

        {toast && (
          <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '11px 16px', borderRadius: '6px', marginBottom: '16px', fontWeight: 600, fontSize: '0.875rem' }}>
            ✓ {toast}
          </div>
        )}

        {error && <ErrorMessage message={error} onDismiss={() => setError(null)} />}

        {/* Room Cards Grid */}
        {loading ? (
          <LoadingSpinner message="Loading rooms assigned for housekeeping..." />
        ) : visibleUnits.length === 0 ? (
          <EmptyState
            title="No rooms in this view"
            description="Switch tabs above or clear filters to check other rooms."
            actionLabel="View All Rooms"
            onAction={() => {
              setStatusFilter('');
              setOccupancyFilter('all');
              setRoomTypeFilter('');
              setSearchQuery('');
            }}
          />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))', gap: '16px' }}>
            {visibleUnits.map((unit) => {
              const meta = STATUS_STYLE[unit.status];
              const isOccupied = Boolean(unit.currentReservationId);
              const draft = checklistDrafts[unit._id] || { ...DEFAULT_CHECKLIST };
              const doneCount = CHECKLIST_ITEMS.filter((item) => draft[item.key]).length;
              const allDone = isChecklistComplete(draft);
              const isBusy = busyUnitId === unit._id;

              return (
                <article
                  key={unit._id}
                  style={{
                    backgroundColor: '#FFFFFF',
                    border: unit.priority === 'Urgent Turnover' ? '2px solid #fecaca' : '1px solid #E7E6E0',
                    borderRadius: '10px',
                    padding: '18px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '14px',
                    boxShadow: '0 1px 3px rgba(41, 45, 43, 0.04)',
                  }}
                >
                  <div>
                    {/* Top Row: Room # + Badges */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <h2 style={{ fontSize: '1.1875rem', fontWeight: 800, color: '#292D2B', margin: 0 }}>
                          Room {unit.roomNumber}
                        </h2>
                        <div style={{ fontSize: '0.78rem', color: '#737873', fontWeight: 600, marginTop: '2px' }}>
                          {unit.roomTypeId?.name || 'Room'} · Floor {unit.floor}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '5px' }}>
                        <span
                          style={{
                            backgroundColor: isOccupied ? '#eff6ff' : '#f0f4f1',
                            color: isOccupied ? '#1d4ed8' : '#294C3A',
                            border: `1px solid ${isOccupied ? '#bfdbfe' : '#c8d8ce'}`,
                            fontSize: '0.6875rem',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '999px',
                          }}
                        >
                          {isOccupied ? 'Occupied' : 'Vacant'}
                        </span>
                        <span
                          style={{
                            backgroundColor: meta.bg,
                            color: meta.color,
                            border: `1px solid ${meta.border}`,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '3px 9px',
                            borderRadius: '999px',
                          }}
                        >
                          {isOccupied && unit.status === 'Clean' ? 'Clean (Occupied)' : meta.label}
                        </span>
                      </div>
                    </div>

                    {unit.priority === 'Urgent Turnover' && (
                      <div style={{ marginTop: '8px', display: 'inline-block', backgroundColor: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', fontSize: '0.7rem', fontWeight: 800, padding: '3px 8px', borderRadius: '4px', textTransform: 'uppercase' }}>
                        ⚡ Urgent Turnover — Guest Arriving Today
                      </div>
                    )}

                    {/* DIRTY ROOM: Interactive 4-Step Checklist */}
                    {unit.status === 'Dirty' && (
                      <div style={{ marginTop: '14px', backgroundColor: '#F8F7F3', border: '1px solid #E7E6E0', borderRadius: '8px', padding: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#294C3A', textTransform: 'uppercase' }}>
                            Cleaning Checklist
                          </span>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: allDone ? '#166534' : '#991b1b' }}>
                            {doneCount}/4 Done
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '7px' }}>
                          {CHECKLIST_ITEMS.map((item) => (
                            <label
                              key={item.key}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '9px',
                                fontSize: '0.84rem',
                                fontWeight: 600,
                                color: '#292D2B',
                                cursor: 'pointer',
                                padding: '5px 8px',
                                borderRadius: '6px',
                                backgroundColor: draft[item.key] ? '#ecfdf5' : '#FFFFFF',
                                border: draft[item.key] ? '1px solid #bbf7d0' : '1px solid #E7E6E0',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={draft[item.key]}
                                onChange={() => toggleChecklistItem(unit._id, item.key)}
                                disabled={isBusy}
                              />
                              <span>{item.label}</span>
                            </label>
                          ))}
                        </div>

                        <input
                          type="text"
                          placeholder="Optional attendant note..."
                          maxLength={300}
                          value={noteDrafts[unit._id] ?? ''}
                          onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [unit._id]: e.target.value }))}
                          style={{ width: '100%', marginTop: '10px', padding: '7px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.8rem', boxSizing: 'border-box' }}
                        />
                      </div>
                    )}

                    {/* INSPECTING ROOM */}
                    {unit.status === 'Inspecting' && (
                      <div style={{ marginTop: '14px', backgroundColor: '#fefce8', border: '1px solid #fef08a', borderRadius: '8px', padding: '11px 12px', fontSize: '0.8125rem', color: '#854d0e', fontWeight: 600 }}>
                        ✓ 4/4 Cleaning Checklist submitted. Waiting for Front Desk / Supervisor approval to mark Clean.
                      </div>
                    )}

                    {/* CLEAN ROOM */}
                    {unit.status === 'Clean' && (
                      <div style={{ marginTop: '14px', backgroundColor: '#ecfdf5', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '11px 12px', fontSize: '0.8125rem', color: '#166534', fontWeight: 600 }}>
                        ✓ Verified Clean ({doneCount}/4 checklist). Approved by Front Desk.
                      </div>
                    )}

                    {/* OUT OF ORDER */}
                    {unit.status === 'Out of Order' && (
                      <div style={{ marginTop: '14px', backgroundColor: '#f3f4f6', border: '1px solid #d1d5db', borderRadius: '8px', padding: '11px 12px', fontSize: '0.8125rem', color: '#374151', fontWeight: 600 }}>
                        Locked for maintenance. Only Front Desk or Admin can reopen this room.
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div style={{ borderTop: '1px solid #F8F7F3', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {unit.status === 'Dirty' && (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveProgress(unit)}
                          style={{
                            padding: '9px 12px',
                            backgroundColor: '#FFFFFF',
                            color: '#292D2B',
                            border: '1px solid #E7E6E0',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          Save Progress
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || !allDone}
                          onClick={() => void handleSubmitForInspection(unit)}
                          style={{
                            flex: 1,
                            padding: '9px 12px',
                            backgroundColor: allDone ? '#294C3A' : '#d4d2c9',
                            color: '#FFFFFF',
                            border: 'none',
                            borderRadius: '6px',
                            fontSize: '0.8125rem',
                            fontWeight: 700,
                            cursor: isBusy || !allDone ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {isBusy
                            ? 'Submitting...'
                            : allDone
                              ? '✓ Submit for Inspection'
                              : `Check ${4 - doneCount} More Item(s)`}
                        </button>
                      </div>
                    )}

                    {(unit.status === 'Inspecting' || unit.status === 'Clean') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleMarkDirty(unit)}
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          backgroundColor: '#FFFFFF',
                          color: '#991b1b',
                          border: '1px solid #fecaca',
                          borderRadius: '6px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          cursor: isBusy ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {unit.status === 'Inspecting' ? 'Return to Dirty (Needs Re-Cleaning)' : 'Flag as Dirty (Needs Cleaning)'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIssueRoom(unit);
                        setIssueTitle('');
                        setIssueDesc('');
                        setIssueError(null);
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        backgroundColor: '#fef2f2',
                        color: '#991b1b',
                        border: '1px solid #fecaca',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + Report Maintenance Issue
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Maintenance Issue Modal */}
      {issueRoom && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(41, 45, 43, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 1000,
          }}
        >
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', maxWidth: '460px', width: '100%', padding: '22px', border: '1px solid #E7E6E0' }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#292D2B', margin: '0 0 6px' }}>
              Report Issue · Room {issueRoom.roomNumber}
            </h2>
            <p style={{ fontSize: '0.8125rem', color: '#737873', margin: '0 0 14px' }}>
              Critical issues automatically set the room to Out of Order and alert Maintenance.
            </p>
            <form onSubmit={handleReportIssue} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input
                type="text"
                required
                placeholder="Issue summary (e.g. Leaking sink pipe)"
                value={issueTitle}
                onChange={(e) => setIssueTitle(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <select
                  value={issueCategory}
                  onChange={(e) => setIssueCategory(e.target.value as MaintenanceCategory)}
                  style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.85rem' }}
                >
                  <option value="HVAC / AC">HVAC / AC</option>
                  <option value="Plumbing">Plumbing</option>
                  <option value="Electrical">Electrical</option>
                  <option value="Lock & Security">Lock &amp; Security</option>
                  <option value="Furniture">Furniture</option>
                  <option value="Other">Other</option>
                </select>
                <select
                  value={issueSeverity}
                  onChange={(e) => setIssueSeverity(e.target.value as MaintenanceSeverity)}
                  style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.85rem' }}
                >
                  <option value="Critical">Critical (Block Room)</option>
                  <option value="Minor">Minor</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Additional details (optional)..."
                value={issueDesc}
                onChange={(e) => setIssueDesc(e.target.value)}
                style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', resize: 'vertical' }}
              />
              {issueError && <ErrorMessage message={issueError} />}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIssueRoom(null)}
                  disabled={issueSaving}
                  style={{ padding: '8px 14px', backgroundColor: '#FFFFFF', border: '1px solid #E7E6E0', borderRadius: '6px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={issueSaving}
                  style={{ padding: '8px 16px', backgroundColor: '#991b1b', color: '#FFFFFF', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}
                >
                  {issueSaving ? 'Submitting...' : 'Submit Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};

export default HousekeeperDashboardPage;
