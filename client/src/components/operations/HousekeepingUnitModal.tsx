import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  CrewMember,
  HousekeepingPriority,
  HousekeepingStatus,
  RoomChecklist,
  RoomUnit,
} from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { useSmoothScroll } from '../../context/SmoothScrollContext.js';
import { ErrorMessage } from '../common/Feedback.js';

interface HousekeepingUnitModalProps {
  unit: RoomUnit | null;
  crew: CrewMember[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const ALL_STATUSES: HousekeepingStatus[] = ['Clean', 'Dirty', 'Inspecting', 'Out of Order'];

const DEFAULT_CHECKLIST: RoomChecklist = {
  linensChanged: true,
  bathroomSanitized: true,
  towelsReplenished: true,
  minibarRestocked: true,
};

export const HousekeepingUnitModal: React.FC<HousekeepingUnitModalProps> = ({
  unit,
  crew,
  onClose,
  onSaved,
}) => {
  const { stopScroll, startScroll } = useSmoothScroll();

  const [status, setStatus] = useState<HousekeepingStatus>('Clean');
  const [priority, setPriority] = useState<HousekeepingPriority>('Normal');
  const [assignedCrewId, setAssignedCrewId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [checklist, setChecklist] = useState<RoomChecklist>(DEFAULT_CHECKLIST);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!unit) return;
    setStatus(unit.status);
    setPriority(unit.priority);
    setAssignedCrewId(unit.assignedCrewId?._id || '');
    setNotes(unit.notes || '');
    setChecklist(unit.checklist ? { ...unit.checklist } : { ...DEFAULT_CHECKLIST });
    setError(null);
    stopScroll();
    return () => startScroll();
  }, [unit, stopScroll, startScroll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.patch<{ success: boolean; message: string }>(
        `/housekeeping/units/${unit._id}`,
        {
          status,
          priority,
          assignedCrewId: assignedCrewId || null,
          notes: notes.trim(),
          checklist,
        }
      );
      onSaved(res.message);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save unit details');
    } finally {
      setSaving(false);
    }
  };

  const housekeepingCrew = crew.filter((c) => c.isActive);
  const recentLog = unit?.activityLog ? [...unit.activityLog].reverse().slice(0, 8) : [];
  const allChecklistDone =
    checklist.linensChanged &&
    checklist.bathroomSanitized &&
    checklist.towelsReplenished &&
    checklist.minibarRestocked;
  const requiresChecklistForSave =
    Boolean(unit) && status === 'Clean' && unit?.status !== 'Clean' && !allChecklistDone;

  return (
    <AnimatePresence>
      {unit && (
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
              maxWidth: '540px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '24px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
              border: '1px solid #E7E6E0',
            }}
          >
            <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#292D2B', margin: '0 0 4px' }}>
              Room {unit.roomNumber} · Readiness, Crew & Audit Log
            </h3>
            <p style={{ color: '#737873', fontSize: '0.8125rem', margin: '0 0 18px' }}>
              {unit.roomTypeId?.name} · Floor {unit.floor}
              {unit.currentReservationId && ` · Stay ${unit.currentReservationId.reservationReference}`}
            </p>

            <form onSubmit={handleSave}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                    ROOM STATUS
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as HousekeepingStatus)}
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
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                    TURNOVER PRIORITY
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as HousekeepingPriority)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent Turnover">Urgent Turnover</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                  ASSIGN TO CREW PERSON
                </label>
                <select
                  value={assignedCrewId}
                  onChange={(e) => setAssignedCrewId(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', backgroundColor: '#FFFFFF' }}
                >
                  <option value="">Unassigned</option>
                  {housekeepingCrew.map((member) => (
                    <option key={member._id} value={member._id}>
                      {member.name} — {member.department} ({member.shift} Shift)
                    </option>
                  ))}
                </select>
              </div>

              {/* 4-Point Inspection Checklist */}
              <div
                style={{
                  backgroundColor: '#F8F7F3',
                  border: '1px solid #E7E6E0',
                  borderRadius: '8px',
                  padding: '12px 14px',
                  marginBottom: '14px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#294C3A', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    4-Point Turnover Checklist
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setChecklist({
                        linensChanged: true,
                        bathroomSanitized: true,
                        towelsReplenished: true,
                        minibarRestocked: true,
                      })
                    }
                    style={{
                      padding: '2px 8px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      borderRadius: '4px',
                      border: '1px solid #c8d8ce',
                      backgroundColor: '#f0f4f1',
                      color: '#294C3A',
                      cursor: 'pointer',
                    }}
                  >
                    Verify All 4/4
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.8125rem' }}>
                  {(
                    [
                      ['linensChanged', 'Bed Linens Changed'],
                      ['bathroomSanitized', 'Bathroom Sanitized'],
                      ['towelsReplenished', 'Towels Replenished'],
                      ['minibarRestocked', 'Minibar Restocked'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '7px', cursor: 'pointer', color: '#292D2B' }}>
                      <input
                        type="checkbox"
                        checked={checklist[key]}
                        onChange={(e) =>
                          setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#737873', marginBottom: '5px' }}>
                  SUPERVISOR / ATTENDANT NOTES
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Inspection remarks, extra requests, or handoff notes..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', resize: 'vertical', boxSizing: 'border-box' }}
                />
              </div>

              {recentLog.length > 0 && (
                <div style={{ marginBottom: '14px' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Recent Activity Log
                  </div>
                  <div style={{ maxHeight: '130px', overflowY: 'auto', border: '1px solid #E7E6E0', borderRadius: '6px', padding: '8px 10px', backgroundColor: '#FFFFFF' }}>
                    {recentLog.map((entry, idx) => (
                      <div
                        key={`${entry.createdAt}-${idx}`}
                        style={{
                          fontSize: '0.75rem',
                          padding: '5px 0',
                          borderBottom: idx < recentLog.length - 1 ? '1px solid #F8F7F3' : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#294C3A' }}>
                          <span>{entry.action}</span>
                          <span style={{ color: '#737873', fontWeight: 500 }}>
                            {entry.actorName} · {new Date(entry.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        {entry.detail && <div style={{ color: '#4B5563', marginTop: '2px' }}>{entry.detail}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {requiresChecklistForSave && (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '9px 12px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600, marginBottom: '10px' }}>
                  To mark a room Clean, all 4 checklist items above must be verified first.
                </div>
              )}

              {error && <ErrorMessage message={error} />}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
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
                  disabled={saving || requiresChecklistForSave}
                  style={{
                    padding: '8px 18px',
                    backgroundColor: saving || requiresChecklistForSave ? '#737873' : '#294C3A',
                    border: 'none',
                    borderRadius: '6px',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '0.875rem',
                    cursor: saving || requiresChecklistForSave ? 'not-allowed' : 'pointer',
                  }}
                >
                  {saving ? 'Saving...' : 'Save Room Details'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
