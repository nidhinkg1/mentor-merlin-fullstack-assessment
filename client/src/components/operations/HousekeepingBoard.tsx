import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  CrewDepartment,
  CrewMember,
  CrewShift,
  HousekeepingBoardData,
  HousekeepingStatus,
  HousekeepingSummary,
  MaintenanceCategory,
  MaintenanceSeverity,
  MaintenanceTicket,
  OperationsAccount,
  RoomUnit,
  SupplyCategory,
  SupplyItem,
} from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.js';
import { useSmoothScroll } from '../../context/SmoothScrollContext.js';
import { EmptyState, ErrorMessage, LoadingSpinner } from '../common/Feedback.js';
import { HousekeepingUnitModal } from './HousekeepingUnitModal.js';

type SubPanel = 'rooms' | 'maintenance' | 'crew' | 'supplies';

const STATUS_META: Record<
  HousekeepingStatus,
  { bg: string; color: string; border: string; label: string }
> = {
  Clean: { bg: '#ecfdf5', color: '#166534', border: '#bbf7d0', label: 'Clean & Ready' },
  Dirty: { bg: '#fef2f2', color: '#991b1b', border: '#fecaca', label: 'Dirty / Turnover' },
  Inspecting: { bg: '#fefce8', color: '#854d0e', border: '#fef08a', label: 'Inspecting' },
  'Out of Order': { bg: '#f3f4f6', color: '#374151', border: '#d1d5db', label: 'Out of Order' },
};

const ALL_STATUSES: HousekeepingStatus[] = ['Clean', 'Dirty', 'Inspecting', 'Out of Order'];

export const HousekeepingBoard: React.FC = () => {
  const { user } = useAuth();
  const { stopScroll, startScroll } = useSmoothScroll();
  const [subPanel, setSubPanel] = useState<SubPanel>('rooms');

  const [units, setUnits] = useState<RoomUnit[]>([]);
  const [summary, setSummary] = useState<HousekeepingSummary>({
    totalUnits: 0,
    clean: 0,
    dirty: 0,
    inspecting: 0,
    outOfOrder: 0,
    urgent: 0,
    occupied: 0,
    openMaintenanceCount: 0,
    lowStockSuppliesCount: 0,
  });
  const [roomTypes, setRoomTypes] = useState<Array<{ _id: string; name: string; totalInventory: number }>>([]);
  const [crew, setCrew] = useState<CrewMember[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [supplies, setSupplies] = useState<SupplyItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Room filters
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [occupancyFilter, setOccupancyFilter] = useState<'all' | 'vacant' | 'occupied'>('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('');
  const [crewFilter, setCrewFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Quick room actions
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  // Unit Modal
  const [editingUnit, setEditingUnit] = useState<RoomUnit | null>(null);

  // Maintenance Modal State
  const [ticketRoom, setTicketRoom] = useState<RoomUnit | null>(null);
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [ticketCategory, setTicketCategory] = useState<MaintenanceCategory>('HVAC / AC');
  const [ticketSeverity, setTicketSeverity] = useState<MaintenanceSeverity>('Critical');
  const [ticketCrewId, setTicketCrewId] = useState('');
  const [ticketSaving, setTicketSaving] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);

  // New Crew Form State
  const [newCrewName, setNewCrewName] = useState('');
  const [newCrewDept, setNewCrewDept] = useState<CrewDepartment>('Housekeeping');
  const [newCrewShift, setNewCrewShift] = useState<CrewShift>('Morning');
  const [newCrewPhone, setNewCrewPhone] = useState('');
  const [crewSubmitting, setCrewSubmitting] = useState(false);

  // New Supply Form State
  const [newSupplyName, setNewSupplyName] = useState('');
  const [newSupplyCategory, setNewSupplyCategory] = useState<SupplyCategory>('Amenities');
  const [newSupplyQty, setNewSupplyQty] = useState(20);
  const [newSupplyMin, setNewSupplyMin] = useState(10);
  const [newSupplyUnit, setNewSupplyUnit] = useState('units');
  const [supplySubmitting, setSupplySubmitting] = useState(false);

  // Admin Operations Login Provisioning
  const [opsAccounts, setOpsAccounts] = useState<OperationsAccount[]>([]);
  const [newAccName, setNewAccName] = useState('');
  const [newAccEmail, setNewAccEmail] = useState('');
  const [newAccPassword, setNewAccPassword] = useState('');
  const [newAccRole, setNewAccRole] = useState<'housekeeper' | 'staff'>('housekeeper');
  const [accSubmitting, setAccSubmitting] = useState(false);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4500);
  };

  const fetchRoomsAndCrew = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (roomTypeFilter) params.append('roomTypeId', roomTypeFilter);
      if (crewFilter) params.append('assignedCrewId', crewFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());

      const qs = params.toString();
      const [unitsRes, crewRes, ticketsRes, suppliesRes, accountsRes] = await Promise.all([
        api.get<{ success: boolean; data: HousekeepingBoardData }>(`/housekeeping/units${qs ? `?${qs}` : ''}`),
        api.get<{ success: boolean; data: CrewMember[] }>('/housekeeping/crew'),
        api.get<{ success: boolean; data: MaintenanceTicket[] }>('/housekeeping/maintenance'),
        api.get<{ success: boolean; data: SupplyItem[] }>('/housekeeping/supplies'),
        user?.role === 'admin'
          ? api
              .get<{ success: boolean; data: OperationsAccount[] }>('/housekeeping/accounts')
              .catch(() => ({ success: true, data: [] as OperationsAccount[] }))
          : Promise.resolve({ success: true, data: [] as OperationsAccount[] }),
      ]);

      setUnits(unitsRes.data.units || []);
      setSummary(unitsRes.data.summary);
      setRoomTypes(unitsRes.data.roomTypes || []);
      setCrew(crewRes.data || []);
      setTickets(ticketsRes.data || []);
      setSupplies(suppliesRes.data || []);
      setOpsAccounts(accountsRes.data || []);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load housekeeping operations');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, roomTypeFilter, crewFilter, searchQuery, user?.role]);

  useEffect(() => {
    fetchRoomsAndCrew();
  }, [fetchRoomsAndCrew]);

  useEffect(() => {
    if (ticketRoom) {
      stopScroll();
      return () => startScroll();
    }
    return undefined;
  }, [ticketRoom, stopScroll, startScroll]);

  const handleQuickStatusChange = async (unitId: string, nextStatus: HousekeepingStatus) => {
    const targetUnit = units.find((u) => u._id === unitId);
    if (nextStatus === 'Clean' && targetUnit && targetUnit.status !== 'Clean') {
      const cl = targetUnit.checklist;
      const isVerified = Boolean(
        cl?.linensChanged && cl?.bathroomSanitized && cl?.towelsReplenished && cl?.minibarRestocked
      );
      if (!isVerified || targetUnit.status === 'Dirty') {
        setEditingUnit(targetUnit);
        setError(
          `Room ${targetUnit.roomNumber} must pass the 4-point checklist and Inspection before marking Clean.`
        );
        return;
      }
    }

    setUpdatingId(unitId);
    setError(null);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/units/${unitId}`,
        { status: nextStatus }
      );
      showToast(res.message);
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update room status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCreateOperationsAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim() || !newAccEmail.trim() || !newAccPassword) return;
    setAccSubmitting(true);
    setError(null);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/housekeeping/accounts', {
        name: newAccName.trim(),
        email: newAccEmail.trim(),
        password: newAccPassword,
        role: newAccRole,
      });
      showToast(res.message);
      setNewAccName('');
      setNewAccEmail('');
      setNewAccPassword('');
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create login account');
    } finally {
      setAccSubmitting(false);
    }
  };

  const handleSyncUnits = async () => {
    setSyncLoading(true);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/housekeeping/units/sync', {});
      showToast(res.message);
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to synchronize room units');
    } finally {
      setSyncLoading(false);
    }
  };

  const handleBulkUpdate = async (nextStatus: HousekeepingStatus) => {
    if (selectedIds.length === 0) return;
    setBulkLoading(true);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        '/housekeeping/units/bulk-status',
        { unitIds: selectedIds, status: nextStatus }
      );
      showToast(res.message);
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Batch status update failed');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleOpenMaintenanceModal = (unit: RoomUnit) => {
    setTicketRoom(unit);
    setTicketTitle('');
    setTicketDesc('');
    setTicketCategory('HVAC / AC');
    setTicketSeverity('Critical');
    const firstTech = crew.find((c) => c.isActive && c.department === 'Maintenance');
    setTicketCrewId(firstTech?._id || '');
    setTicketError(null);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketRoom) return;
    setTicketSaving(true);
    setTicketError(null);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/housekeeping/maintenance', {
        roomUnitId: ticketRoom._id,
        title: ticketTitle.trim(),
        description: ticketDesc.trim(),
        category: ticketCategory,
        severity: ticketSeverity,
        assignedCrewId: ticketCrewId || null,
      });
      showToast(res.message);
      setTicketRoom(null);
      await fetchRoomsAndCrew();
    } catch (err) {
      setTicketError(err instanceof ApiError ? err.message : 'Failed to open maintenance ticket');
    } finally {
      setTicketSaving(false);
    }
  };

  const handleTicketTransition = async (
    ticketId: string,
    status: 'In Progress' | 'Resolved'
  ) => {
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/maintenance/${ticketId}`,
        {
          status,
          resolutionNotes: status === 'Resolved' ? 'Fixed and handed off for final cleaning' : undefined,
        }
      );
      showToast(res.message);
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update maintenance ticket');
    }
  };

  const handleAddCrew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCrewName.trim()) return;
    setCrewSubmitting(true);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/housekeeping/crew', {
        name: newCrewName.trim(),
        department: newCrewDept,
        shift: newCrewShift,
        phone: newCrewPhone.trim(),
      });
      showToast(res.message);
      setNewCrewName('');
      setNewCrewPhone('');
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add crew member');
    } finally {
      setCrewSubmitting(false);
    }
  };

  const handleToggleCrewActive = async (member: CrewMember) => {
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/crew/${member._id}`,
        { isActive: !member.isActive }
      );
      showToast(res.message);
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update crew status');
    }
  };

  const handleAdjustSupply = async (supplyId: string, delta: number) => {
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/supplies/${supplyId}/adjust`,
        { delta }
      );
      showToast(res.message);
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to adjust supply stock');
    }
  };

  const handleAddSupply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupplyName.trim()) return;
    setSupplySubmitting(true);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/housekeeping/supplies', {
        name: newSupplyName.trim(),
        category: newSupplyCategory,
        quantity: newSupplyQty,
        minThreshold: newSupplyMin,
        unit: newSupplyUnit.trim() || 'units',
      });
      showToast(res.message);
      setNewSupplyName('');
      await fetchRoomsAndCrew();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add supply item');
    } finally {
      setSupplySubmitting(false);
    }
  };

  const toggleSelect = (unitId: string) => {
    setSelectedIds((prev) =>
      prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
    );
  };

  const summaryChips: Array<{ key: string; label: string; count: number; accent: string }> = [
    { key: '', label: 'All Units', count: summary.totalUnits, accent: '#294C3A' },
    { key: 'Clean', label: 'Clean & Ready', count: summary.clean, accent: '#166534' },
    { key: 'Dirty', label: 'Dirty / Turnover', count: summary.dirty, accent: '#991b1b' },
    { key: 'Inspecting', label: 'Inspecting', count: summary.inspecting, accent: '#854d0e' },
    { key: 'Out of Order', label: 'Out of Order', count: summary.outOfOrder, accent: '#374151' },
  ];

  const openMaintCount = summary.openMaintenanceCount ?? tickets.filter((t) => t.status !== 'Resolved').length;
  const lowStockCount = summary.lowStockSuppliesCount ?? supplies.filter((s) => s.quantity <= s.minThreshold).length;
  const occupiedCount = summary.occupied ?? units.filter((u) => Boolean(u.currentReservationId)).length;
  const vacantCount = Math.max(0, summary.totalUnits - occupiedCount);
  const displayedUnits = units.filter((u) => {
    if (occupancyFilter === 'vacant') return !u.currentReservationId;
    if (occupancyFilter === 'occupied') return Boolean(u.currentReservationId);
    return true;
  });

  return (
    <div>
      {/* Header & Sub-Tab Pills */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.02em' }}>
            Housekeeping, Maintenance & Operations Hub
          </h2>
          <p style={{ color: '#737873', fontSize: '0.875rem', margin: '4px 0 0' }}>
            Coordinate room turnover, crew assignments, maintenance work orders, and housekeeping stock.
            <span style={{ color: '#294C3A', fontWeight: 700, marginLeft: '8px' }}>
              • {vacantCount} Vacant · {occupiedCount} Occupied
            </span>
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
          {syncLoading ? 'Syncing...' : '↻ Sync Units from Inventory'}
        </button>
      </div>

      {/* Operational Sub-Navigation */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
        {(
          [
            { id: 'rooms', label: `Rooms & Readiness (${summary.totalUnits})` },
            { id: 'maintenance', label: `Maintenance Work Orders (${openMaintCount} Open)` },
            { id: 'crew', label: `Crew & Workload (${crew.filter((c) => c.isActive).length})` },
            { id: 'supplies', label: `Supplies Inventory (${lowStockCount} Low Stock)` },
          ] as const
        ).map((tab) => {
          const active = subPanel === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubPanel(tab.id)}
              style={{
                padding: '8px 14px',
                borderRadius: '999px',
                border: active ? '1px solid #294C3A' : '1px solid #E7E6E0',
                backgroundColor: active ? '#294C3A' : '#FFFFFF',
                color: active ? '#FFFFFF' : '#292D2B',
                fontWeight: 700,
                fontSize: '0.8125rem',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          );
        })}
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

      {error && <ErrorMessage message={error} onRetry={fetchRoomsAndCrew} />}

      {/* PANEL 1: ROOMS & READINESS */}
      {subPanel === 'rooms' && (
        <div>
          {summary.inspecting > 0 && statusFilter !== 'Inspecting' && (
            <div
              style={{
                backgroundColor: '#fefce8',
                border: '1px solid #fef08a',
                borderRadius: '8px',
                padding: '11px 16px',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#854d0e' }}>
                {summary.inspecting} room(s) cleaned by Housekeeping (4/4 checklist) and awaiting your inspection approval.
              </span>
              <button
                type="button"
                onClick={() => setStatusFilter('Inspecting')}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#854d0e',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Review Inspecting ({summary.inspecting})
              </button>
            </div>
          )}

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
                  }}
                >
                  <div style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: isSelected ? '#E7E6E0' : '#737873' }}>
                    {chip.label}
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: '4px', color: isSelected ? '#FFFFFF' : chip.accent }}>
                    {chip.count}
                  </div>
                </button>
              );
            })}
          </div>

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
                value={occupancyFilter}
                onChange={(e) => setOccupancyFilter(e.target.value as 'all' | 'vacant' | 'occupied')}
                aria-label="Filter by room occupancy"
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', minWidth: '170px' }}
              >
                <option value="all">All Occupancy ({units.length})</option>
                <option value="vacant">Vacant Only ({units.filter((u) => !u.currentReservationId).length})</option>
                <option value="occupied">Occupied Only ({units.filter((u) => Boolean(u.currentReservationId)).length})</option>
              </select>

              <select
                value={roomTypeFilter}
                onChange={(e) => setRoomTypeFilter(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', minWidth: '190px' }}
              >
                <option value="">All Room Categories</option>
                {roomTypes.map((rt) => (
                  <option key={rt._id} value={rt._id}>
                    {rt.name} ({rt.totalInventory})
                  </option>
                ))}
              </select>

              <select
                value={crewFilter}
                onChange={(e) => setCrewFilter(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', minWidth: '185px' }}
              >
                <option value="">All Assigned Crew</option>
                {crew.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.department})
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Search room #, crew, notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', flex: 1, minWidth: '180px', maxWidth: '280px' }}
              />
            </div>

            {selectedIds.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#294C3A' }}>
                  {selectedIds.length} selected:
                </span>
                <button
                  type="button"
                  disabled={bulkLoading}
                  onClick={() => handleBulkUpdate('Clean')}
                  style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#166534', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Mark Clean
                </button>
                <button
                  type="button"
                  disabled={bulkLoading}
                  onClick={() => handleBulkUpdate('Dirty')}
                  style={{ padding: '6px 12px', borderRadius: '6px', border: 'none', backgroundColor: '#991b1b', color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Mark Dirty
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <LoadingSpinner message="Loading live housekeeping & readiness units..." />
          ) : displayedUnits.length === 0 ? (
            <EmptyState
              title="No room units match your filters"
              description="Clear filters or sync units from active hotel room inventory."
              actionLabel="Clear Filters"
              onAction={() => {
                setStatusFilter('');
                setOccupancyFilter('all');
                setRoomTypeFilter('');
                setCrewFilter('');
                setSearchQuery('');
              }}
            />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
              {displayedUnits.map((unit) => {
                const meta = STATUS_META[unit.status];
                const isOccupied = Boolean(unit.currentReservationId);
                const readinessLabel =
                  isOccupied && unit.status === 'Clean' ? 'Clean (In Use)' : meta.label;
                const isSelected = selectedIds.includes(unit._id);
                const isBusy = updatingId === unit._id;
                const doneChecks = unit.checklist
                  ? Object.values(unit.checklist).filter(Boolean).length
                  : 4;

                return (
                  <motion.div
                    key={unit._id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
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
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                          <input type="checkbox" checked={isSelected} onChange={() => toggleSelect(unit._id)} />
                          <div>
                            <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#292D2B', letterSpacing: '-0.02em' }}>
                              Room {unit.roomNumber}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#737873', fontWeight: 600 }}>
                              {unit.roomTypeId?.name || 'Room'} · Floor {unit.floor}
                            </div>
                          </div>
                        </label>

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
                              whiteSpace: 'nowrap',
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
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {readinessLabel}
                          </span>
                        </div>
                      </div>

                      <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {unit.currentReservationId && (
                          <span style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.6875rem', fontWeight: 700, padding: '2px 7px', borderRadius: '4px' }}>
                            Guest Stay: {unit.currentReservationId.reservationReference}
                          </span>
                        )}
                        {unit.priority === 'Urgent Turnover' && (
                          <span style={{ backgroundColor: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', fontSize: '0.6875rem', fontWeight: 700, padding: '2px 7px', borderRadius: '4px', textTransform: 'uppercase' }}>
                            Urgent Turnover
                          </span>
                        )}
                        <span style={{ backgroundColor: '#F8F7F3', color: '#737873', border: '1px solid #E7E6E0', fontSize: '0.6875rem', fontWeight: 600, padding: '2px 7px', borderRadius: '4px' }}>
                          Checklist: {doneChecks}/4
                        </span>
                      </div>

                      <div style={{ marginTop: '10px', fontSize: '0.8125rem', color: '#737873' }}>
                        Assigned Crew:{' '}
                        <strong style={{ color: '#292D2B' }}>
                          {unit.assignedCrewId?.name || unit.assignedTo || 'Unassigned'}
                        </strong>
                        {unit.assignedCrewId?.department && (
                          <span style={{ fontSize: '0.72rem', color: '#B18A52', marginLeft: '5px', fontWeight: 700 }}>
                            ({unit.assignedCrewId.department})
                          </span>
                        )}
                      </div>

                      {unit.notes && (
                        <div style={{ backgroundColor: '#F8F7F3', border: '1px solid #E7E6E0', borderRadius: '6px', padding: '6px 9px', fontSize: '0.75rem', color: '#4B5563', marginTop: '8px' }}>
                          {unit.notes}
                        </div>
                      )}
                    </div>

                    <div style={{ borderTop: '1px solid #F8F7F3', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {unit.status === 'Inspecting' && doneChecks === 4 && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickStatusChange(unit._id, 'Clean')}
                          style={{
                            width: '100%',
                            padding: '7px 10px',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: '#166534',
                            color: '#FFFFFF',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: isBusy ? 'wait' : 'pointer',
                          }}
                        >
                          {isBusy ? 'Approving...' : '✓ Approve Inspection → Mark Clean'}
                        </button>
                      )}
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
                                minWidth: '62px',
                                padding: '5px 6px',
                                fontSize: '0.6875rem',
                                fontWeight: 700,
                                borderRadius: '5px',
                                border: active ? '1px solid #294C3A' : '1px solid #E7E6E0',
                                backgroundColor: active ? '#294C3A' : '#FFFFFF',
                                color: active ? '#FFFFFF' : '#292D2B',
                                cursor: active || isBusy ? 'default' : 'pointer',
                              }}
                            >
                              {st === 'Out of Order' ? 'Maint.' : st}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => setEditingUnit(unit)}
                          style={{
                            flex: 1,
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
                          Crew & Checklist
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenMaintenanceModal(unit)}
                          style={{
                            padding: '6px 10px',
                            backgroundColor: '#fef2f2',
                            color: '#991b1b',
                            border: '1px solid #fecaca',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          + Issue
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PANEL 2: MAINTENANCE WORK ORDERS */}
      {subPanel === 'maintenance' && (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
                Engineering & Maintenance Work Orders
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: '#737873' }}>
                Critical repairs automatically block rooms as Out of Order; resolving a repair sends the room to Housekeeping (Dirty).
              </p>
            </div>
            {units.length > 0 && (
              <button
                type="button"
                onClick={() => handleOpenMaintenanceModal(units[0] as RoomUnit)}
                style={{ padding: '8px 14px', backgroundColor: '#294C3A', color: '#FFFFFF', border: 'none', borderRadius: '6px', fontSize: '0.8125rem', fontWeight: 700, cursor: 'pointer' }}
              >
                + Log New Maintenance Ticket
              </button>
            )}
          </div>

          {tickets.length === 0 ? (
            <EmptyState
              title="No maintenance work orders logged"
              description="All guest rooms are clear of engineering defects. Log an issue from any room card when a repair is required."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {tickets.map((t) => (
                <div
                  key={t._id}
                  style={{
                    border: '1px solid #E7E6E0',
                    borderRadius: '8px',
                    padding: '14px 16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                    backgroundColor: t.status === 'Resolved' ? '#F8F7F3' : '#FFFFFF',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, color: '#294C3A' }}>Room {t.roomNumber}</span>
                      <span style={{ fontWeight: 700, color: '#292D2B' }}>{t.title}</span>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          backgroundColor: t.severity === 'Critical' ? '#fef2f2' : '#fefce8',
                          color: t.severity === 'Critical' ? '#991b1b' : '#854d0e',
                          border: t.severity === 'Critical' ? '1px solid #fecaca' : '1px solid #fef08a',
                        }}
                      >
                        {t.severity} · {t.category}
                      </span>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          backgroundColor: t.status === 'Resolved' ? '#ecfdf5' : '#eff6ff',
                          color: t.status === 'Resolved' ? '#166534' : '#1d4ed8',
                        }}
                      >
                        {t.status}
                      </span>
                    </div>
                    {t.description && <div style={{ fontSize: '0.8125rem', color: '#4B5563', marginTop: '4px' }}>{t.description}</div>}
                    <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '6px' }}>
                      Tech: <strong>{t.assignedCrewId?.name || t.assignedTo || 'Unassigned'}</strong> · Reported by {t.reportedByName} · {new Date(t.createdAt).toLocaleDateString()}
                    </div>
                  </div>

                  {t.status !== 'Resolved' && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {t.status === 'Open' && (
                        <button
                          type="button"
                          onClick={() => handleTicketTransition(t._id, 'In Progress')}
                          style={{ padding: '6px 12px', backgroundColor: '#F8F7F3', border: '1px solid #E7E6E0', borderRadius: '6px', color: '#292D2B', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          Start Repair
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleTicketTransition(t._id, 'Resolved')}
                        style={{ padding: '6px 12px', backgroundColor: '#294C3A', border: 'none', borderRadius: '6px', color: '#FFFFFF', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                      >
                        Resolve → Queue Housekeeping
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PANEL 3: CREW ROSTER & WORKLOAD */}
      {subPanel === 'crew' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: '20px' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
              Active Crew & Shift Workload
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {crew.map((m) => (
                <div
                  key={m._id}
                  style={{
                    border: '1px solid #E7E6E0',
                    borderRadius: '8px',
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    opacity: m.isActive ? 1 : 0.6,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, color: '#292D2B' }}>{m.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '2px' }}>
                      <strong style={{ color: '#294C3A' }}>{m.department}</strong> · {m.shift} Shift {m.phone ? `· ${m.phone}` : ''}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#B18A52', fontWeight: 700, marginTop: '4px' }}>
                      {m.activeRoomsCount || 0} pending rooms · {m.activeTicketsCount || 0} open repairs
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setCrewFilter(m._id);
                        setSubPanel('rooms');
                      }}
                      style={{ padding: '5px 10px', backgroundColor: '#F8F7F3', border: '1px solid #E7E6E0', borderRadius: '5px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', color: '#294C3A' }}
                    >
                      Rooms
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCrewActive(m)}
                      style={{ padding: '5px 10px', backgroundColor: m.isActive ? '#FFFFFF' : '#ecfdf5', border: '1px solid #E7E6E0', borderRadius: '5px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', color: m.isActive ? '#737873' : '#166534' }}
                    >
                      {m.isActive ? 'Set Off-Duty' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px', alignSelf: 'start' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
              Add Housekeeping / Maintenance Person
            </h3>
            <form onSubmit={handleAddCrew} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="text"
                required
                placeholder="Full name (e.g. Lucia Patel)"
                value={newCrewName}
                onChange={(e) => setNewCrewName(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <select
                  value={newCrewDept}
                  onChange={(e) => setNewCrewDept(e.target.value as CrewDepartment)}
                  style={{ padding: '9px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                >
                  <option value="Housekeeping">Housekeeping</option>
                  <option value="Inspection">Inspection</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
                <select
                  value={newCrewShift}
                  onChange={(e) => setNewCrewShift(e.target.value as CrewShift)}
                  style={{ padding: '9px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                >
                  <option value="Morning">Morning Shift</option>
                  <option value="Afternoon">Afternoon Shift</option>
                  <option value="Night">Night Shift</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Extension / phone (optional)"
                value={newCrewPhone}
                onChange={(e) => setNewCrewPhone(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
              />
              <button
                type="submit"
                disabled={crewSubmitting}
                style={{ padding: '9px 16px', backgroundColor: '#294C3A', color: '#FFFFFF', border: 'none', borderRadius: '6px', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer' }}
              >
                {crewSubmitting ? 'Adding...' : '+ Add to Crew Roster'}
              </button>
            </form>
          </div>

          {user?.role === 'admin' && (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px', gridColumn: '1 / -1' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '20px' }}>
                <div>
                  <h3 style={{ margin: '0 0 6px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
                    Create Housekeeper / Front Desk Login
                  </h3>
                  <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: '#737873' }}>
                    Housekeeper accounts log into /housekeeping and must submit 4/4 checklists for inspection before rooms become Clean.
                  </p>
                  <form onSubmit={handleCreateOperationsAccount} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <input
                      type="text"
                      required
                      placeholder="Full name (e.g. Meera Nair)"
                      value={newAccName}
                      onChange={(e) => setNewAccName(e.target.value)}
                      style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email (e.g. meera@hotel.com)"
                      value={newAccEmail}
                      onChange={(e) => setNewAccEmail(e.target.value)}
                      style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <input
                        type="password"
                        required
                        minLength={6}
                        placeholder="Password (min 6 chars)"
                        value={newAccPassword}
                        onChange={(e) => setNewAccPassword(e.target.value)}
                        style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                      />
                      <select
                        value={newAccRole}
                        onChange={(e) => setNewAccRole(e.target.value as 'housekeeper' | 'staff')}
                        style={{ padding: '9px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                      >
                        <option value="housekeeper">Housekeeper Login</option>
                        <option value="staff">Front Desk Staff Login</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={accSubmitting}
                      style={{ padding: '9px 16px', backgroundColor: '#294C3A', color: '#FFFFFF', border: 'none', borderRadius: '6px', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer' }}
                    >
                      {accSubmitting ? 'Creating...' : '+ Create Operations Login'}
                    </button>
                  </form>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 10px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
                    Active Operations Accounts ({opsAccounts.length})
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
                    {opsAccounts.map((acc) => (
                      <div
                        key={acc._id}
                        style={{
                          border: '1px solid #E7E6E0',
                          borderRadius: '8px',
                          padding: '10px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, color: '#292D2B', fontSize: '0.875rem' }}>{acc.name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#737873' }}>{acc.email}</div>
                        </div>
                        <span
                          style={{
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '0.6875rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            backgroundColor: acc.role === 'housekeeper' ? '#fefce8' : '#f0f4f1',
                            color: acc.role === 'housekeeper' ? '#854d0e' : '#294C3A',
                            border: `1px solid ${acc.role === 'housekeeper' ? '#fef08a' : '#c8d8ce'}`,
                          }}
                        >
                          {acc.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PANEL 4: SUPPLIES & STOCK INVENTORY */}
      {subPanel === 'supplies' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: '20px' }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
              Linens, Amenities & Maintenance Stock
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {supplies.map((s) => {
                const isLow = s.quantity <= s.minThreshold;
                return (
                  <div
                    key={s._id}
                    style={{
                      border: isLow ? '1px solid #fecaca' : '1px solid #E7E6E0',
                      backgroundColor: isLow ? '#fffafa' : '#FFFFFF',
                      borderRadius: '8px',
                      padding: '12px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 800, color: '#292D2B' }}>{s.name}</span>
                        {isLow && (
                          <span style={{ backgroundColor: '#fef2f2', color: '#991b1b', fontSize: '0.6875rem', fontWeight: 700, padding: '2px 7px', borderRadius: '999px' }}>
                            Low Stock
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '2px' }}>
                        {s.category} · On Hand: <strong style={{ color: isLow ? '#991b1b' : '#294C3A' }}>{s.quantity} {s.unit}</strong> (Min {s.minThreshold})
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => handleAdjustSupply(s._id, -1)}
                        style={{ padding: '5px 10px', backgroundColor: '#FFFFFF', border: '1px solid #E7E6E0', borderRadius: '5px', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                      >
                        -1 Use
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjustSupply(s._id, 5)}
                        style={{ padding: '5px 10px', backgroundColor: '#F8F7F3', border: '1px solid #E7E6E0', borderRadius: '5px', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', color: '#294C3A' }}
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjustSupply(s._id, 20)}
                        style={{ padding: '5px 10px', backgroundColor: '#294C3A', border: 'none', borderRadius: '5px', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer', color: '#FFFFFF' }}
                      >
                        +20 Restock
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px', alignSelf: 'start' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
              Register New Supply Item
            </h3>
            <form onSubmit={handleAddSupply} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="text"
                required
                placeholder="Supply item name"
                value={newSupplyName}
                onChange={(e) => setNewSupplyName(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <select
                  value={newSupplyCategory}
                  onChange={(e) => setNewSupplyCategory(e.target.value as SupplyCategory)}
                  style={{ padding: '9px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                >
                  <option value="Linens">Linens</option>
                  <option value="Amenities">Amenities</option>
                  <option value="Minibar">Minibar</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
                <input
                  type="text"
                  placeholder="Unit (e.g. sets, kits)"
                  value={newSupplyUnit}
                  onChange={(e) => setNewSupplyUnit(e.target.value)}
                  style={{ padding: '9px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#737873' }}>
                  INITIAL STOCK
                  <input
                    type="number"
                    min={0}
                    value={newSupplyQty}
                    onChange={(e) => setNewSupplyQty(Number(e.target.value))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', boxSizing: 'border-box' }}
                  />
                </label>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#737873' }}>
                  ALERT THRESHOLD
                  <input
                    type="number"
                    min={0}
                    value={newSupplyMin}
                    onChange={(e) => setNewSupplyMin(Number(e.target.value))}
                    style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', boxSizing: 'border-box' }}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={supplySubmitting}
                style={{ padding: '9px 16px', backgroundColor: '#294C3A', color: '#FFFFFF', border: 'none', borderRadius: '6px', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer' }}
              >
                {supplySubmitting ? 'Adding...' : '+ Add Supply Item'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Room Checklist, Crew Assignment & Log Modal */}
      <HousekeepingUnitModal
        unit={editingUnit}
        crew={crew}
        onClose={() => setEditingUnit(null)}
        onSaved={(msg) => {
          showToast(msg);
          void fetchRoomsAndCrew();
        }}
      />

      {/* Maintenance Ticket Creation Modal */}
      <AnimatePresence>
        {ticketRoom && (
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
                Report Maintenance Issue — Room {ticketRoom.roomNumber}
              </h3>
              <p style={{ margin: '0 0 16px', fontSize: '0.8125rem', color: '#737873' }}>
                Critical issues automatically block the room as Out of Order until repaired and re-cleaned.
              </p>

              <form onSubmit={handleCreateTicket} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <input
                  type="text"
                  required
                  placeholder="Issue summary (e.g. AC compressor noisy)"
                  value={ticketTitle}
                  onChange={(e) => setTicketTitle(e.target.value)}
                  style={{ padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value as MaintenanceCategory)}
                    style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                  >
                    <option value="HVAC / AC">HVAC / AC</option>
                    <option value="Plumbing">Plumbing</option>
                    <option value="Electrical">Electrical</option>
                    <option value="Lock & Security">Lock & Security</option>
                    <option value="Furniture">Furniture</option>
                    <option value="Other">Other</option>
                  </select>
                  <select
                    value={ticketSeverity}
                    onChange={(e) => setTicketSeverity(e.target.value as MaintenanceSeverity)}
                    style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                  >
                    <option value="Critical">Critical (Block Room)</option>
                    <option value="Minor">Minor (Keep Sellable)</option>
                  </select>
                </div>

                <select
                  value={ticketCrewId}
                  onChange={(e) => setTicketCrewId(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                >
                  <option value="">Assign Technician Later</option>
                  {crew
                    .filter((c) => c.isActive)
                    .map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} — {c.department} ({c.shift})
                      </option>
                    ))}
                </select>

                <textarea
                  rows={3}
                  placeholder="Details for engineering team..."
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', resize: 'vertical' }}
                />

                {ticketError && <ErrorMessage message={ticketError} />}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={() => setTicketRoom(null)}
                    style={{ padding: '8px 16px', backgroundColor: '#FFFFFF', border: '1px solid #E7E6E0', borderRadius: '6px', fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={ticketSaving}
                    style={{ padding: '8px 16px', backgroundColor: '#991b1b', color: '#FFFFFF', border: 'none', borderRadius: '6px', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer' }}
                  >
                    {ticketSaving ? 'Submitting...' : 'Submit Ticket'}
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
