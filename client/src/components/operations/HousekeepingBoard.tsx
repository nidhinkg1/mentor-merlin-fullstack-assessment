import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  HousekeepingBoardData,
  HousekeepingPriority,
  HousekeepingStatus,
  HousekeepingSummary,
  RoomUnit,
} from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { useSmoothScroll } from '../../context/SmoothScrollContext.js';
import { EmptyState, ErrorMessage, LoadingSpinner } from '../common/Feedback.js';

const STATUS_META: Record<
  HousekeepingStatus,
  { bg: string; color: string; border: string; label: string }
> = {
  Clean: {
    bg: '#ecfdf5',
    color: '#166534',
    border: '#bbf7d0',
    label: 'Clean & Ready',
  },
  Dirty: {
    bg: '#fef2f2',
    color: '#991b1b',
    border: '#fecaca',
    label: 'Dirty / Turnover',
  },
  Inspecting: {
    bg: '#fefce8',
    color: '#854d0e',
    border: '#fef08a',
    label: 'Inspecting',
  },
  'Out of Order': {
    bg: '#f3f4f6',
    color: '#374151',
    border: '#d1d5db',
    label: 'Out of Order',
  },
};

const ALL_STATUSES: HousekeepingStatus[] = ['Clean', 'Dirty', 'Inspecting', 'Out of Order'];

export const HousekeepingBoard: React.FC = () => {
  const { stopScroll, startScroll } = useSmoothScroll();

  const [units, setUnits] = useState<RoomUnit[]>([]);
  const [summary, setSummary] = useState<HousekeepingSummary>({
    totalUnits: 0,
    clean: 0,
    dirty: 0,
    inspecting: 0,
    outOfOrder: 0,
    urgent: 0,
  });
  const [roomTypes, setRoomTypes] = useState<Array<{ _id: string; name: string; totalInventory: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Quick action / sync / bulk selection
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  // Edit Drawer / Modal
  const [editingUnit, setEditingUnit] = useState<RoomUnit | null>(null);
  const [editStatus, setEditStatus] = useState<HousekeepingStatus>('Clean');
  const [editPriority, setEditPriority] = useState<HousekeepingPriority>('Normal');
  const [editAssignee, setEditAssignee] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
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
      setUnits(res.data.units || []);
      setSummary(
        res.data.summary || {
          totalUnits: 0,
          clean: 0,
          dirty: 0,
          inspecting: 0,
          outOfOrder: 0,
          urgent: 0,
        }
      );
      setRoomTypes(res.data.roomTypes || []);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load housekeeping board');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, roomTypeFilter, searchQuery]);

  useEffect(() => {
    fetchBoard();
  }, [fetchBoard]);

  useEffect(() => {
    if (editingUnit) {
      stopScroll();
      return () => startScroll();
    }
    return undefined;
  }, [editingUnit, stopScroll, startScroll]);

  const handleQuickStatusChange = async (unitId: string, nextStatus: HousekeepingStatus) => {
    setUpdatingId(unitId);
    try {
      const res = await api.patch<{ success: boolean; message: string; data: RoomUnit }>(
        `/housekeeping/units/${unitId}`,
        { status: nextStatus }
      );
      showToast(res.message);
      await fetchBoard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update room status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSyncUnits = async () => {
    setSyncLoading(true);
    setError(null);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/housekeeping/units/sync', {});
      showToast(res.message);
      await fetchBoard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to synchronize units');
    } finally {
      setSyncLoading(false);
    }
  };

  const handleBulkUpdate = async (nextStatus: HousekeepingStatus) => {
    if (selectedIds.length === 0) return;
    setBulkLoading(true);
    setError(null);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        '/housekeeping/units/bulk-status',
        { unitIds: selectedIds, status: nextStatus }
      );
      showToast(res.message);
      await fetchBoard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Bulk room update failed');
    } finally {
      setBulkLoading(false);
    }
  };

  const openEditModal = (unit: RoomUnit) => {
    setEditingUnit(unit);
    setEditStatus(unit.status);
    setEditPriority(unit.priority);
    setEditAssignee(unit.assignedTo || '');
    setEditNotes(unit.notes || '');
    setSaveError(null);
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    setSaveLoading(true);
    setSaveError(null);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/units/${editingUnit._id}`,
        {
          status: editStatus,
          priority: editPriority,
          assignedTo: editAssignee.trim(),
          notes: editNotes.trim(),
        }
      );
      showToast(res.message);
      setEditingUnit(null);
      await fetchBoard();
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Failed to save unit details');
    } finally {
      setSaveLoading(false);
    }
  };

  const toggleSelect = (unitId: string) => {
    setSelectedIds((prev) =>
      prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
    );
  };

  const summaryChips: Array<{
    key: string;
    label: string;
    count: number;
    accent: string;
  }> = [
    { key: '', label: 'All Units', count: summary.totalUnits, accent: '#294C3A' },
    { key: 'Clean', label: 'Clean & Ready', count: summary.clean, accent: '#166534' },
    { key: 'Dirty', label: 'Dirty / Turnover', count: summary.dirty, accent: '#991b1b' },
    { key: 'Inspecting', label: 'Inspecting', count: summary.inspecting, accent: '#854d0e' },
    { key: 'Out of Order', label: 'Out of Order', count: summary.outOfOrder, accent: '#374151' },
  ];

  return (
    <div>
      {/* Header & Sync Action */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '20px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.02em' }}>
            Housekeeping & Room Readiness Tracker
          </h2>
          <p style={{ color: '#737873', fontSize: '0.875rem', margin: '4px 0 0' }}>
            Live unit turnover status, inspection readiness, urgent priority flags, and attendant assignments.
            {summary.urgent > 0 && (
              <span style={{ color: '#b91c1c', fontWeight: 700, marginLeft: '8px' }}>
                • {summary.urgent} Urgent Turnover{summary.urgent > 1 ? 's' : ''}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSyncUnits}
          disabled={syncLoading}
          style={{
            padding: '9px 16px',
            backgroundColor: '#FFFFFF',
            color: '#294C3A',
            border: '1px solid #294C3A',
            borderRadius: '6px',
            fontWeight: 700,
            fontSize: '0.8125rem',
            cursor: syncLoading ? 'not-allowed' : 'pointer',
          }}
        >
          {syncLoading ? 'Syncing Units...' : '↻ Sync Units from Inventory'}
        </button>
      </div>

      {feedback && (
        <div
          style={{
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#166534',
            padding: '11px 16px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontWeight: 600,
            fontSize: '0.875rem',
          }}
        >
          ✓ {feedback}
        </div>
      )}

      {error && <ErrorMessage message={error} onRetry={fetchBoard} />}

      {/* Status Filter Summary Pills */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        {summaryChips.map((chip) => {
          const isSelected = statusFilter === chip.key;
          return (
            <button
              key={chip.key || 'all'}
              type="button"
              onClick={() => setStatusFilter(chip.key)}
              style={{
                textAlign: 'left',
                backgroundColor: isSelected ? '#294C3A' : '#FFFFFF',
                color: isSelected ? '#FFFFFF' : '#292D2B',
                border: isSelected ? '1px solid #294C3A' : '1px solid #E7E6E0',
                borderRadius: '8px',
                padding: '12px 14px',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <div
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: isSelected ? '#E7E6E0' : '#737873',
                }}
              >
                {chip.label}
              </div>
              <div
                style={{
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  marginTop: '4px',
                  color: isSelected ? '#FFFFFF' : chip.accent,
                }}
              >
                {chip.count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Category / Search Filter & Bulk Actions Bar */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          border: '1px solid #E7E6E0',
          borderRadius: '8px',
          padding: '14px 16px',
          marginBottom: '20px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', flex: 1 }}>
          <select
            value={roomTypeFilter}
            onChange={(e) => setRoomTypeFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #E7E6E0',
              fontSize: '0.875rem',
              backgroundColor: '#FFFFFF',
              color: '#292D2B',
              minWidth: '200px',
            }}
          >
            <option value="">All Room Categories</option>
            {roomTypes.map((rt) => (
              <option key={rt._id} value={rt._id}>
                {rt.name} ({rt.totalInventory} units)
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Search room # or housekeeper..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #E7E6E0',
              fontSize: '0.875rem',
              color: '#292D2B',
              minWidth: '210px',
              flex: 1,
              maxWidth: '300px',
            }}
          />
        </div>

        {selectedIds.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#294C3A' }}>
              {selectedIds.length} selected:
            </span>
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => handleBulkUpdate('Clean')}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#166534',
                color: '#FFFFFF',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Mark Clean
            </button>
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => handleBulkUpdate('Dirty')}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#991b1b',
                color: '#FFFFFF',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Mark Dirty
            </button>
          </div>
        )}
      </div>

      {/* Room Unit Readiness Grid */}
      {loading ? (
        <LoadingSpinner message="Loading room unit readiness statuses..." />
      ) : units.length === 0 ? (
        <EmptyState
          title="No room units match your filters"
          description="Try clearing your search or click 'Sync Units from Inventory' to generate physical rooms."
          actionLabel="Clear Filters"
          onAction={() => {
            setStatusFilter('');
            setRoomTypeFilter('');
            setSearchQuery('');
          }}
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: '16px',
          }}
        >
          {units.map((unit) => {
            const meta = STATUS_META[unit.status];
            const isSelected = selectedIds.includes(unit._id);
            const isBusy = updatingId === unit._id;

            return (
              <motion.div
                key={unit._id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                style={{
                  backgroundColor: '#FFFFFF',
                  border: isSelected ? '2px solid #294C3A' : '1px solid #E7E6E0',
                  borderRadius: '10px',
                  padding: '16px',
                  boxShadow: '0 1px 3px rgba(41, 45, 43, 0.04)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div>
                  {/* Card Top Row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(unit._id)}
                        aria-label={`Select room ${unit.roomNumber}`}
                      />
                      <div>
                        <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#292D2B', letterSpacing: '-0.02em' }}>
                          Room {unit.roomNumber}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#737873', fontWeight: 600 }}>
                          {unit.roomTypeId?.name || 'Standard Room'} · Floor {unit.floor}
                        </div>
                      </div>
                    </label>

                    <span
                      style={{
                        backgroundColor: meta.bg,
                        color: meta.color,
                        border: `1px solid ${meta.border}`,
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: '999px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {meta.label}
                    </span>
                  </div>

                  {/* Priority / Assignee / Notes */}
                  <div style={{ marginTop: '12px', fontSize: '0.8125rem', color: '#292D2B', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {unit.priority === 'Urgent Turnover' && (
                      <span
                        style={{
                          alignSelf: 'flex-start',
                          backgroundColor: '#fef2f2',
                          color: '#b91c1c',
                          border: '1px solid #fecaca',
                          fontSize: '0.6875rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '4px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          marginBottom: '2px',
                        }}
                      >
                        Urgent Turnover
                      </span>
                    )}
                    <div style={{ color: '#737873' }}>
                      Attendant:{' '}
                      <strong style={{ color: '#292D2B' }}>
                        {unit.assignedTo ? unit.assignedTo : 'Unassigned'}
                      </strong>
                    </div>
                    {unit.notes && (
                      <div
                        style={{
                          backgroundColor: '#F8F7F3',
                          border: '1px solid #E7E6E0',
                          borderRadius: '6px',
                          padding: '6px 9px',
                          fontSize: '0.75rem',
                          color: '#4B5563',
                          marginTop: '4px',
                        }}
                      >
                        {unit.notes}
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Transition Controls & Details Button */}
                <div style={{ borderTop: '1px solid #F8F7F3', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {ALL_STATUSES.map((st) => {
                      const active = unit.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={active || isBusy}
                          onClick={() => handleQuickStatusChange(unit._id, st)}
                          style={{
                            flex: 1,
                            minWidth: '64px',
                            padding: '5px 6px',
                            fontSize: '0.6875rem',
                            fontWeight: 700,
                            borderRadius: '5px',
                            border: active ? '1px solid #294C3A' : '1px solid #E7E6E0',
                            backgroundColor: active ? '#294C3A' : '#FFFFFF',
                            color: active ? '#FFFFFF' : '#292D2B',
                            cursor: active || isBusy ? 'default' : 'pointer',
                            opacity: isBusy && !active ? 0.6 : 1,
                          }}
                        >
                          {st === 'Out of Order' ? 'Maint.' : st}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditModal(unit)}
                    style={{
                      width: '100%',
                      padding: '6px 10px',
                      backgroundColor: '#F8F7F3',
                      color: '#294C3A',
                      border: '1px solid #E7E6E0',
                      borderRadius: '6px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Assign Attendant & Notes
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Edit Room Unit Modal */}
      <AnimatePresence>
        {editingUnit && (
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
              data-lenis-prevent
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '12px',
                maxWidth: '460px',
                width: '100%',
                maxHeight: '90vh',
                overflowY: 'auto',
                padding: '24px',
                boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
                border: '1px solid #E7E6E0',
              }}
            >
              <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#292D2B', margin: '0 0 4px' }}>
                Room {editingUnit.roomNumber} Readiness Details
              </h3>
              <p style={{ color: '#737873', fontSize: '0.8125rem', margin: '0 0 18px' }}>
                {editingUnit.roomTypeId?.name} · Floor {editingUnit.floor}
              </p>

              <form onSubmit={handleSaveDetails}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                      STATUS
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as HousekeepingStatus)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                    >
                      {ALL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                      PRIORITY
                    </label>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as HousekeepingPriority)}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                    >
                      <option value="Normal">Normal</option>
                      <option value="Urgent Turnover">Urgent Turnover</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                    ASSIGNED HOUSEKEEPER / SHIFT
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={editAssignee}
                    onChange={(e) => setEditAssignee(e.target.value)}
                    placeholder="e.g. Maria G. (Morning Shift)"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                    INSPECTION / MAINTENANCE NOTES
                  </label>
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Minibar restocked, fresh linens placed, AC checked..."
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', resize: 'vertical', boxSizing: 'border-box' }}
                  />
                </div>

                {saveError && <ErrorMessage message={saveError} />}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setEditingUnit(null)}
                    disabled={saveLoading}
                    style={{
                      padding: '8px 16px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E7E6E0',
                      borderRadius: '6px',
                      color: '#292D2B',
                      fontWeight: 600,
                      fontSize: '0.875rem',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saveLoading}
                    style={{
                      padding: '8px 18px',
                      backgroundColor: saveLoading ? '#737873' : '#294C3A',
                      border: 'none',
                      borderRadius: '6px',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '0.875rem',
                      cursor: saveLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {saveLoading ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
