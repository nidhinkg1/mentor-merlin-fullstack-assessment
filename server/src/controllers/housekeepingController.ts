import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import {
  RoomUnit,
  HousekeepingPriority,
  HousekeepingStatus,
  IRoomChecklist,
} from '../models/RoomUnit.js';
import { RoomType } from '../models/RoomType.js';
import { Reservation } from '../models/Reservation.js';
import { StaffMember, CrewDepartment, CrewShift } from '../models/StaffMember.js';
import { SupplyItem, SupplyCategory } from '../models/SupplyItem.js';
import {
  MaintenanceTicket,
  MaintenanceCategory,
  MaintenanceSeverity,
  MaintenanceStatus,
} from '../models/MaintenanceTicket.js';
import { getTodayMidnightUtc } from '../utils/dateUtils.js';
import { emitToHousekeepers, emitToStaff } from '../socket/socketServer.js';
import { sendPushToRoles } from '../services/pushService.js';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/auth.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../errors/AppError.js';

const VALID_STATUSES: ReadonlySet<HousekeepingStatus> = new Set([
  'Clean',
  'Dirty',
  'Inspecting',
  'Out of Order',
]);

const VALID_PRIORITIES: ReadonlySet<HousekeepingPriority> = new Set([
  'Normal',
  'Urgent Turnover',
]);

const VALID_DEPARTMENTS: ReadonlySet<CrewDepartment> = new Set([
  'Housekeeping',
  'Maintenance',
  'Inspection',
]);

const VALID_SHIFTS: ReadonlySet<CrewShift> = new Set(['Morning', 'Afternoon', 'Night']);

const VALID_SUPPLY_CATEGORIES: ReadonlySet<SupplyCategory> = new Set([
  'Linens',
  'Amenities',
  'Minibar',
  'Maintenance',
]);

const VALID_MAINT_CATEGORIES: ReadonlySet<MaintenanceCategory> = new Set([
  'HVAC / AC',
  'Plumbing',
  'Electrical',
  'Lock & Security',
  'Furniture',
  'Other',
]);

const VALID_MAINT_SEVERITIES: ReadonlySet<MaintenanceSeverity> = new Set(['Minor', 'Critical']);
const VALID_MAINT_STATUSES: ReadonlySet<MaintenanceStatus> = new Set([
  'Open',
  'In Progress',
  'Resolved',
]);

const isValidStatus = (v: unknown): v is HousekeepingStatus =>
  typeof v === 'string' && VALID_STATUSES.has(v as HousekeepingStatus);

const isValidPriority = (v: unknown): v is HousekeepingPriority =>
  typeof v === 'string' && VALID_PRIORITIES.has(v as HousekeepingPriority);

const isChecklistComplete = (checklist?: Partial<IRoomChecklist> | null): boolean =>
  Boolean(
    checklist?.linensChanged &&
      checklist?.bathroomSanitized &&
      checklist?.towelsReplenished &&
      checklist?.minibarRestocked
  );

export const ensureDefaultHousekeeperUser = async (): Promise<void> => {
  const existing = await User.exists({ email: 'housekeeper@hotel.com' });
  if (existing) return;
  const passwordHash = await hashPassword('Password@123');
  await User.create({
    name: 'Housekeeping Attendant',
    email: 'housekeeper@hotel.com',
    passwordHash,
    role: 'housekeeper',
  }).catch(() => undefined);
};

const DEFAULT_CREW: Array<{
  name: string;
  department: CrewDepartment;
  shift: CrewShift;
  phone: string;
}> = [
  { name: 'Maria Gonzalez', department: 'Housekeeping', shift: 'Morning', phone: 'Ext. 201' },
  { name: 'Priya Sharma', department: 'Housekeeping', shift: 'Afternoon', phone: 'Ext. 202' },
  { name: 'Elena Vance', department: 'Inspection', shift: 'Morning', phone: 'Ext. 205' },
  { name: 'Carlos Mendez', department: 'Maintenance', shift: 'Morning', phone: 'Ext. 301' },
  { name: 'David Park', department: 'Maintenance', shift: 'Night', phone: 'Ext. 302' },
];

const DEFAULT_SUPPLIES: Array<{
  name: string;
  category: SupplyCategory;
  quantity: number;
  minThreshold: number;
  unit: string;
}> = [
  { name: 'King Cotton Sheet Sets', category: 'Linens', quantity: 42, minThreshold: 15, unit: 'sets' },
  { name: 'Plush Bath Towel Bundles', category: 'Linens', quantity: 55, minThreshold: 20, unit: 'bundles' },
  { name: 'Signature Bath Amenity Kits', category: 'Amenities', quantity: 64, minThreshold: 20, unit: 'kits' },
  { name: 'Luxury Minibar Refresh Packs', category: 'Minibar', quantity: 28, minThreshold: 12, unit: 'packs' },
  { name: 'HEPA AC Filter & Keycard Pack', category: 'Maintenance', quantity: 14, minThreshold: 8, unit: 'units' },
];

/**
 * Ensures active RoomType inventory is mapped 1:1 to numbered RoomUnits idempotently.
 */
const syncUnitsFromInventoryHelper = async (): Promise<{ createdCount: number }> => {
  const [roomTypes, existingUnits] = await Promise.all([
    RoomType.find({ isActive: true }).sort({ createdAt: 1, _id: 1 }).select('_id totalInventory'),
    RoomUnit.find().select('roomNumber roomTypeId'),
  ]);

  const usedNumbers = new Set(existingUnits.map((u) => u.roomNumber));
  const countByType = new Map<string, number>();
  for (const unit of existingUnits) {
    const key = unit.roomTypeId.toString();
    countByType.set(key, (countByType.get(key) || 0) + 1);
  }

  const unitsToInsert: Array<Record<string, unknown>> = [];

  roomTypes.forEach((rt, idx) => {
    const floor = idx + 1;
    const typeKey = rt._id.toString();
    const existingCount = countByType.get(typeKey) || 0;
    const needed = Math.max(0, rt.totalInventory - existingCount);

    let seq = 1;
    let addedForType = 0;
    while (addedForType < needed && seq <= 999) {
      const candidate = `${floor}${String(seq).padStart(2, '0')}`;
      seq += 1;
      if (usedNumbers.has(candidate)) continue;

      usedNumbers.add(candidate);
      addedForType += 1;
      unitsToInsert.push({
        roomNumber: candidate,
        roomTypeId: rt._id,
        floor,
        status: 'Clean',
        priority: 'Normal',
        lastCleanedAt: new Date(),
        activityLog: [
          {
            action: 'Unit Initialized',
            detail: 'Created from active room category inventory',
            actorName: 'System',
            createdAt: new Date(),
          },
        ],
      });
    }
  });

  if (unitsToInsert.length === 0) {
    return { createdCount: 0 };
  }

  try {
    await RoomUnit.insertMany(unitsToInsert, { ordered: false });
  } catch (err: unknown) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? (err as { code?: number }).code : undefined;
    if (code !== 11000) throw err;
  }

  return { createdCount: unitsToInsert.length };
};

const ensureOperationalDefaults = async (): Promise<void> => {
  const [unitCount, crewCount, supplyCount] = await Promise.all([
    RoomUnit.countDocuments(),
    StaffMember.countDocuments(),
    SupplyItem.countDocuments(),
  ]);

  const tasks: Array<Promise<unknown>> = [];
  if (unitCount === 0) tasks.push(syncUnitsFromInventoryHelper());
  if (crewCount === 0) {
    tasks.push(StaffMember.insertMany(DEFAULT_CREW, { ordered: false }).catch(() => undefined));
  }
  if (supplyCount === 0) {
    tasks.push(SupplyItem.insertMany(DEFAULT_SUPPLIES, { ordered: false }).catch(() => undefined));
  }
  if (tasks.length > 0) await Promise.all(tasks);
};

const resolveCrewAssignment = async (
  assignedCrewId: unknown,
  assignedTo: unknown
): Promise<{ crewId: Types.ObjectId | null; assigneeName: string } | null> => {
  if (assignedCrewId === undefined && assignedTo === undefined) return null;

  if (typeof assignedCrewId === 'string' && assignedCrewId.trim()) {
    if (!Types.ObjectId.isValid(assignedCrewId)) {
      throw new BadRequestError('Invalid assignedCrewId');
    }
    const crew = await StaffMember.findById(assignedCrewId);
    if (!crew) {
      throw new NotFoundError('Crew member not found');
    }
    return { crewId: crew._id, assigneeName: crew.name };
  }

  if (assignedCrewId === null || assignedCrewId === '') {
    if (typeof assignedTo === 'string' && assignedTo.trim()) {
      return { crewId: null, assigneeName: assignedTo.trim().slice(0, 80) };
    }
    return { crewId: null, assigneeName: '' };
  }

  if (typeof assignedTo === 'string') {
    return { crewId: null, assigneeName: assignedTo.trim().slice(0, 80) };
  }

  return null;
};

const notifyStaffUrgentClean = (roomNumber: string, roomTypeName: string): void => {
  const title = `Room ${roomNumber} Ready for Check-In`;
  const body = `Urgent Turnover ${roomTypeName || 'room'} (${roomNumber}) has been marked Clean & Ready.`;
  emitToStaff('notification:new', { title, body, url: '/staff/dashboard', type: 'housekeeping' });
  void sendPushToRoles(['staff', 'admin'], {
    title,
    body,
    url: '/staff/dashboard',
    tag: `hk-ready-${roomNumber}`,
  }).catch(() => undefined);
};

const notifyStaffInspectionRequested = (roomNumber: string, roomTypeName: string): void => {
  const title = `Room ${roomNumber} Ready for Inspection`;
  const body = `${roomTypeName || 'Room'} (${roomNumber}) completed 4/4 cleaning and awaits inspection approval.`;
  emitToStaff('notification:new', { title, body, url: '/staff/dashboard', type: 'housekeeping' });
  void sendPushToRoles(['staff', 'admin'], {
    title,
    body,
    url: '/staff/dashboard',
    tag: `hk-inspect-${roomNumber}`,
  }).catch(() => undefined);
};

const notifyHousekeepersRoomDirty = (
  roomNumber: string,
  roomTypeName: string,
  priority: HousekeepingPriority
): void => {
  const title =
    priority === 'Urgent Turnover'
      ? `Urgent Cleaning: Room ${roomNumber}`
      : `Room ${roomNumber} Needs Cleaning`;
  const body = `${roomTypeName || 'Room'} (${roomNumber}) is marked Dirty (${priority}).`;
  emitToHousekeepers('notification:new', { title, body, url: '/housekeeping', type: 'housekeeping' });
  void sendPushToRoles(['housekeeper'], {
    title,
    body,
    url: '/housekeeping',
    tag: `hk-dirty-${roomNumber}`,
  }).catch(() => undefined);
};

export const getHousekeepingUnits = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await ensureOperationalDefaults();

    const { status, roomTypeId, search, assignedCrewId } = req.query as {
      status?: string;
      roomTypeId?: string;
      search?: string;
      assignedCrewId?: string;
    };

    const filter: Record<string, unknown> = {};
    if (status) {
      if (!isValidStatus(status)) throw new BadRequestError('Invalid housekeeping status filter');
      filter['status'] = status;
    }
    if (roomTypeId) {
      if (!Types.ObjectId.isValid(roomTypeId)) throw new BadRequestError('Invalid roomTypeId filter');
      filter['roomTypeId'] = new Types.ObjectId(roomTypeId);
    }
    if (assignedCrewId) {
      if (!Types.ObjectId.isValid(assignedCrewId)) throw new BadRequestError('Invalid assignedCrewId filter');
      filter['assignedCrewId'] = new Types.ObjectId(assignedCrewId);
    }
    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter['$or'] = [{ roomNumber: regex }, { assignedTo: regex }, { notes: regex }];
    }

    const [units, summaryAgg, roomTypes, openTicketsCount, lowStockCount] = await Promise.all([
      RoomUnit.find(filter)
        .populate('roomTypeId', 'name capacity pricePerNight')
        .populate('assignedCrewId', 'name department shift')
        .populate('currentReservationId', 'reservationReference status checkIn checkOut')
        .sort({ floor: 1, roomNumber: 1 }),
      RoomUnit.aggregate<{
        _id: null;
        totalUnits: number;
        clean: number;
        dirty: number;
        inspecting: number;
        outOfOrder: number;
        urgent: number;
        occupied: number;
      }>([
        {
          $group: {
            _id: null,
            totalUnits: { $sum: 1 },
            clean: { $sum: { $cond: [{ $eq: ['$status', 'Clean'] }, 1, 0] } },
            dirty: { $sum: { $cond: [{ $eq: ['$status', 'Dirty'] }, 1, 0] } },
            inspecting: { $sum: { $cond: [{ $eq: ['$status', 'Inspecting'] }, 1, 0] } },
            outOfOrder: { $sum: { $cond: [{ $eq: ['$status', 'Out of Order'] }, 1, 0] } },
            urgent: { $sum: { $cond: [{ $eq: ['$priority', 'Urgent Turnover'] }, 1, 0] } },
            occupied: { $sum: { $cond: [{ $ne: ['$currentReservationId', null] }, 1, 0] } },
          },
        },
      ]),
      RoomType.find({ isActive: true }).sort({ createdAt: 1, _id: 1 }).select('name totalInventory'),
      MaintenanceTicket.countDocuments({ status: { $in: ['Open', 'In Progress'] } }),
      SupplyItem.countDocuments({ $expr: { $lte: ['$quantity', '$minThreshold'] } }),
    ]);

    const aggRow = summaryAgg[0];
    const summary = {
      totalUnits: aggRow?.totalUnits || 0,
      clean: aggRow?.clean || 0,
      dirty: aggRow?.dirty || 0,
      inspecting: aggRow?.inspecting || 0,
      outOfOrder: aggRow?.outOfOrder || 0,
      urgent: aggRow?.urgent || 0,
      occupied: aggRow?.occupied || 0,
      openMaintenanceCount: openTicketsCount,
      lowStockSuppliesCount: lowStockCount,
    };

    res.status(200).json({
      success: true,
      data: {
        units,
        summary,
        roomTypes,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const syncRoomUnits = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { createdCount } = await syncUnitsFromInventoryHelper();
    res.status(200).json({
      success: true,
      message:
        createdCount > 0
          ? `Synchronized ${createdCount} new room unit(s) from active inventory.`
          : 'All room units are already in sync with active room inventory.',
      data: { createdCount },
    });
  } catch (error) {
    next(error);
  }
};

export const updateRoomUnit = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');

    const { id } = req.params;
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid room unit ID is required');
    }

    const existing = await RoomUnit.findById(id).populate('roomTypeId', 'name');
    if (!existing) throw new NotFoundError('Room unit not found');

    const { status, priority, assignedCrewId, assignedTo, notes, checklist } = req.body as {
      status?: unknown;
      priority?: unknown;
      assignedCrewId?: unknown;
      assignedTo?: unknown;
      notes?: unknown;
      checklist?: Partial<IRoomChecklist>;
    };

    const setUpdates: Record<string, unknown> = {
      lastUpdatedBy: new Types.ObjectId(req.user.id),
    };
    const logParts: string[] = [];
    const isHousekeeper = req.user.role === 'housekeeper';

    const mergedChecklist: IRoomChecklist = {
      linensChanged: Boolean(checklist?.linensChanged ?? existing.checklist?.linensChanged),
      bathroomSanitized: Boolean(checklist?.bathroomSanitized ?? existing.checklist?.bathroomSanitized),
      towelsReplenished: Boolean(checklist?.towelsReplenished ?? existing.checklist?.towelsReplenished),
      minibarRestocked: Boolean(checklist?.minibarRestocked ?? existing.checklist?.minibarRestocked),
    };

    if (status !== undefined) {
      if (!isValidStatus(status)) {
        throw new BadRequestError('Status must be Clean, Dirty, Inspecting, or Out of Order');
      }

      if (isHousekeeper) {
        if (status === 'Clean') {
          throw new ForbiddenError(
            'Housekeepers cannot mark a room Clean directly. Complete all 4 checklist items and submit the room for Inspection.'
          );
        }
        if (status === 'Out of Order' || existing.status === 'Out of Order') {
          throw new ForbiddenError(
            'Only Front Desk or Management can change Out of Order maintenance status. Report a maintenance issue instead.'
          );
        }
        if (status === 'Inspecting' && !isChecklistComplete(mergedChecklist)) {
          throw new BadRequestError(
            `Complete all 4 turnover checklist items for Room ${existing.roomNumber} before submitting for Inspection.`
          );
        }
      }

      if (status === 'Clean' && existing.status !== 'Clean') {
        const criticalTickets = await MaintenanceTicket.countDocuments({
          roomUnitId: existing._id,
          severity: 'Critical',
          status: { $in: ['Open', 'In Progress'] },
        });
        if (criticalTickets > 0) {
          throw new BadRequestError(
            `Cannot mark Room ${existing.roomNumber} Clean while an open Critical maintenance ticket exists.`
          );
        }
        if (!isChecklistComplete(mergedChecklist)) {
          throw new BadRequestError(
            `Complete all 4 turnover checklist items before marking Room ${existing.roomNumber} Clean.`
          );
        }
      }

      setUpdates['status'] = status;
      if (status !== existing.status) {
        logParts.push(`Status: ${existing.status} -> ${status}`);
      }
      if (status === 'Clean') {
        setUpdates['lastCleanedAt'] = new Date();
        if (priority === undefined) setUpdates['priority'] = 'Normal';
      } else if (status === 'Dirty' && checklist === undefined && existing.status !== 'Dirty') {
        setUpdates['checklist'] = {
          linensChanged: false,
          bathroomSanitized: false,
          towelsReplenished: false,
          minibarRestocked: false,
        };
      }
    }

    if (priority !== undefined) {
      if (isHousekeeper && priority !== existing.priority) {
        throw new ForbiddenError('Only Front Desk or Management can change turnover priority.');
      }
      if (!isValidPriority(priority)) {
        throw new BadRequestError('Priority must be Normal or Urgent Turnover');
      }
      setUpdates['priority'] = priority;
      if (priority !== existing.priority) logParts.push(`Priority: ${priority}`);
    }

    const assignment = await resolveCrewAssignment(assignedCrewId, assignedTo);
    if (assignment !== null) {
      if (isHousekeeper) {
        throw new ForbiddenError('Only Front Desk or Management can change crew assignment.');
      }
      setUpdates['assignedCrewId'] = assignment.crewId;
      setUpdates['assignedTo'] = assignment.assigneeName;
      if (assignment.assigneeName !== existing.assignedTo) {
        logParts.push(
          assignment.assigneeName
            ? `Assigned to ${assignment.assigneeName}`
            : 'Cleared assignee'
        );
      }
    }

    if (notes !== undefined) {
      if (typeof notes !== 'string') throw new BadRequestError('Notes must be a string');
      const trimmedNotes = notes.trim();
      if (trimmedNotes.length > 300) throw new BadRequestError('Notes cannot exceed 300 characters');
      setUpdates['notes'] = trimmedNotes;
    }

    if (checklist && typeof checklist === 'object') {
      setUpdates['checklist'] = mergedChecklist;
    }

    const updateQuery: Record<string, unknown> = { $set: setUpdates };
    if (logParts.length > 0) {
      updateQuery['$push'] = {
        activityLog: {
          $each: [
            {
              action: status && status !== existing.status ? `Marked ${status}` : 'Updated Unit',
              detail: logParts.join(' · '),
              actorName: req.user.name || req.user.email,
              createdAt: new Date(),
            },
          ],
          $slice: -25,
        },
      };
    }

    const updated = await RoomUnit.findByIdAndUpdate(id, updateQuery, {
      new: true,
      runValidators: true,
    })
      .populate('roomTypeId', 'name capacity pricePerNight')
      .populate('assignedCrewId', 'name department shift')
      .populate('currentReservationId', 'reservationReference status checkIn checkOut');

    if (updated && existing.status !== updated.status) {
      const rtName = (existing.roomTypeId as unknown as { name?: string })?.name || 'Room';
      if (existing.priority === 'Urgent Turnover' && updated.status === 'Clean') {
        notifyStaffUrgentClean(updated.roomNumber, rtName);
      } else if (updated.status === 'Inspecting') {
        notifyStaffInspectionRequested(updated.roomNumber, rtName);
      } else if (updated.status === 'Dirty') {
        notifyHousekeepersRoomDirty(updated.roomNumber, rtName, updated.priority);
      }
    }

    res.status(200).json({
      success: true,
      message: `Room ${existing.roomNumber} updated to ${updated?.status || existing.status}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const bulkUpdateRoomUnitStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');

    const { unitIds, status } = req.body as { unitIds?: unknown; status?: unknown };
    if (!Array.isArray(unitIds) || unitIds.length === 0) {
      throw new BadRequestError('Provide at least one room unit ID to update');
    }

    const validIds = unitIds.filter(
      (item): item is string => typeof item === 'string' && Types.ObjectId.isValid(item)
    );
    if (validIds.length !== unitIds.length) {
      throw new BadRequestError('One or more unitIds are invalid');
    }
    if (!isValidStatus(status)) {
      throw new BadRequestError('Status must be Clean, Dirty, Inspecting, or Out of Order');
    }

    const objectIds = validIds.map((id) => new Types.ObjectId(id));

    if (status === 'Clean') {
      const [targetUnits, criticalCount] = await Promise.all([
        RoomUnit.find({ _id: { $in: objectIds } }).select('roomNumber status checklist'),
        MaintenanceTicket.countDocuments({
          roomUnitId: { $in: objectIds },
          severity: 'Critical',
          status: { $in: ['Open', 'In Progress'] },
        }),
      ]);

      if (criticalCount > 0) {
        throw new BadRequestError('One or more selected rooms have open Critical maintenance tickets.');
      }

      const unverified = targetUnits.filter(
        (u) => (u.status !== 'Inspecting' && u.status !== 'Clean') || !isChecklistComplete(u.checklist)
      );
      if (unverified.length > 0) {
        const list = unverified.map((u) => u.roomNumber).join(', ');
        throw new BadRequestError(
          `Cannot bulk-mark Dirty or unverified rooms Clean (${list}). Rooms must complete all 4 checklist items and Inspection first.`
        );
      }
    }

    const setDoc: Record<string, unknown> = {
      status,
      lastUpdatedBy: new Types.ObjectId(req.user.id),
    };
    if (status === 'Clean') {
      setDoc['lastCleanedAt'] = new Date();
      setDoc['priority'] = 'Normal';
    } else if (status === 'Dirty') {
      setDoc['checklist'] = {
        linensChanged: false,
        bathroomSanitized: false,
        towelsReplenished: false,
        minibarRestocked: false,
      };
    }

    const result = await RoomUnit.updateMany(
      { _id: { $in: objectIds } },
      {
        $set: setDoc,
        $push: {
          activityLog: {
            $each: [
              {
                action: `Bulk ${status}`,
                detail: `Batch updated to ${status}`,
                actorName: req.user.name || req.user.email,
                createdAt: new Date(),
              },
            ],
            $slice: -25,
          },
        },
      }
    );

    res.status(200).json({
      success: true,
      message: `Updated ${result.modifiedCount} room unit(s) to ${status}.`,
      data: { modifiedCount: result.modifiedCount, status },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/housekeeping/units/:id/assign-stay
 * Links a physical Clean unit to a guest reservation upon Front Desk Check-In.
 */
export const assignStayToRoomUnit = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');

    const { id } = req.params;
    const { reservationId } = req.body as { reservationId?: unknown };

    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid room unit ID is required');
    }
    if (typeof reservationId !== 'string' || !Types.ObjectId.isValid(reservationId)) {
      throw new BadRequestError('Valid reservationId is required');
    }

    const [unit, reservation] = await Promise.all([
      RoomUnit.findById(id),
      Reservation.findById(reservationId).select('reservationReference roomTypeId status'),
    ]);

    if (!unit) throw new NotFoundError('Room unit not found');
    if (!reservation) throw new NotFoundError('Reservation not found');
    if (unit.status !== 'Clean') {
      throw new BadRequestError(`Room ${unit.roomNumber} is currently '${unit.status}' and not Clean & Ready.`);
    }
    if (unit.currentReservationId && unit.currentReservationId.toString() !== reservationId) {
      throw new BadRequestError(`Room ${unit.roomNumber} is already occupied by another active stay.`);
    }

    // Release any previously linked unit for this reservation cleanly
    await RoomUnit.updateMany(
      { currentReservationId: reservation._id, _id: { $ne: unit._id } },
      { $set: { currentReservationId: null } }
    );

    const updated = await RoomUnit.findByIdAndUpdate(
      unit._id,
      {
        $set: {
          currentReservationId: reservation._id,
          lastUpdatedBy: new Types.ObjectId(req.user.id),
        },
        $push: {
          activityLog: {
            $each: [
              {
                action: 'Check-In Assigned',
                detail: `Guest stay ${reservation.reservationReference} checked into Room ${unit.roomNumber}`,
                actorName: req.user.name || req.user.email,
                createdAt: new Date(),
              },
            ],
            $slice: -25,
          },
        },
      },
      { new: true }
    )
      .populate('roomTypeId', 'name capacity pricePerNight')
      .populate('currentReservationId', 'reservationReference status');

    res.status(200).json({
      success: true,
      message: `Assigned Room ${unit.roomNumber} to ${reservation.reservationReference}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/housekeeping/units/release-by-reservation
 * Releases any unit(s) linked to a reservation at Check-Out and marks them Dirty
 * (auto-flagging Urgent Turnover when same-day arrivals are awaiting that room type).
 */
export const releaseUnitByReservation = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');

    const { reservationId } = req.body as { reservationId?: unknown };
    if (typeof reservationId !== 'string' || !Types.ObjectId.isValid(reservationId)) {
      throw new BadRequestError('Valid reservationId is required');
    }

    const reservation = await Reservation.findById(reservationId).select(
      'reservationReference roomTypeId roomCount'
    );
    if (!reservation) throw new NotFoundError('Reservation not found');

    const today = getTodayMidnightUtc();
    const tomorrow = new Date(today.getTime() + 86400000);
    const sameDayConfirmed = await Reservation.countDocuments({
      roomTypeId: reservation.roomTypeId,
      status: 'Confirmed',
      checkIn: { $gte: today, $lt: tomorrow },
    });

    const priority: HousekeepingPriority = sameDayConfirmed > 0 ? 'Urgent Turnover' : 'Normal';
    let targetUnits = await RoomUnit.find({ currentReservationId: reservation._id });

    // If check-in skipped explicit unit selection, release the top Clean unit of that room type
    if (targetUnits.length === 0) {
      targetUnits = await RoomUnit.find({
        roomTypeId: reservation.roomTypeId,
        status: 'Clean',
        currentReservationId: null,
      })
        .sort({ floor: 1, roomNumber: 1 })
        .limit(reservation.roomCount || 1);
    }

    const unitIds = targetUnits.map((u) => u._id);
    if (unitIds.length > 0) {
      await RoomUnit.updateMany(
        { _id: { $in: unitIds } },
        {
          $set: {
            currentReservationId: null,
            status: 'Dirty',
            priority,
            lastUpdatedBy: new Types.ObjectId(req.user.id),
            checklist: {
              linensChanged: false,
              bathroomSanitized: false,
              towelsReplenished: false,
              minibarRestocked: false,
            },
          },
          $push: {
            activityLog: {
              $each: [
                {
                  action: 'Check-Out -> Dirty',
                  detail: `Stay ${reservation.reservationReference} checked out (${priority})`,
                  actorName: req.user.name || req.user.email,
                  createdAt: new Date(),
                },
              ],
              $slice: -25,
            },
          },
        }
      );

      const roomList = targetUnits.map((u) => u.roomNumber).join(', ');
      emitToHousekeepers('notification:new', {
        title:
          priority === 'Urgent Turnover'
            ? `Urgent Turnover: Room ${roomList}`
            : 'Checkout Room Needs Cleaning',
        body: `Room ${roomList} checked out (${priority}).`,
        url: '/housekeeping',
        type: 'housekeeping',
      });
      void sendPushToRoles(['housekeeper'], {
        title: `Room ${roomList} Needs Cleaning`,
        body: `Checkout completed (${priority}).`,
        url: '/housekeeping',
        tag: `hk-checkout-${reservation.reservationReference}`,
      }).catch(() => undefined);
    }

    res.status(200).json({
      success: true,
      message:
        unitIds.length > 0
          ? `Released ${unitIds.length} room unit(s) to Housekeeping (${priority}).`
          : 'Checkout recorded (no linked room unit required release).',
      data: {
        releasedRoomNumbers: targetUnits.map((u) => u.roomNumber),
        priority,
      },
    });
  } catch (error) {
    next(error);
  }
};

/* ---------------- CREW ROSTER ---------------- */

export const getCrewMembers = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await ensureOperationalDefaults();

    const [crew, roomWorkload, ticketWorkload] = await Promise.all([
      StaffMember.find().sort({ isActive: -1, department: 1, name: 1 }),
      RoomUnit.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { assignedCrewId: { $ne: null }, status: { $ne: 'Clean' } } },
        { $group: { _id: '$assignedCrewId', count: { $sum: 1 } } },
      ]),
      MaintenanceTicket.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { assignedCrewId: { $ne: null }, status: { $in: ['Open', 'In Progress'] } } },
        { $group: { _id: '$assignedCrewId', count: { $sum: 1 } } },
      ]),
    ]);

    const roomCountMap = new Map(roomWorkload.map((r) => [r._id.toString(), r.count]));
    const ticketCountMap = new Map(ticketWorkload.map((t) => [t._id.toString(), t.count]));

    const enriched = crew.map((member) => {
      const idStr = member._id.toString();
      return {
        ...member.toJSON(),
        activeRoomsCount: roomCountMap.get(idStr) || 0,
        activeTicketsCount: ticketCountMap.get(idStr) || 0,
      };
    });

    res.status(200).json({
      success: true,
      data: enriched,
    });
  } catch (error) {
    next(error);
  }
};

export const createCrewMember = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, department, shift, phone } = req.body as {
      name?: unknown;
      department?: unknown;
      shift?: unknown;
      phone?: unknown;
    };

    if (typeof name !== 'string' || name.trim().length < 2) {
      throw new BadRequestError('Crew member name must be at least 2 characters');
    }
    const dept: CrewDepartment =
      typeof department === 'string' && VALID_DEPARTMENTS.has(department as CrewDepartment)
        ? (department as CrewDepartment)
        : 'Housekeeping';
    const memberShift: CrewShift =
      typeof shift === 'string' && VALID_SHIFTS.has(shift as CrewShift)
        ? (shift as CrewShift)
        : 'Morning';

    const created = await StaffMember.create({
      name: name.trim(),
      department: dept,
      shift: memberShift,
      phone: typeof phone === 'string' ? phone.trim().slice(0, 30) : '',
      isActive: true,
    });

    res.status(201).json({
      success: true,
      message: `Added ${created.name} (${created.department}) to crew roster.`,
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

export const updateCrewMember = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid crew member ID is required');
    }

    const { isActive, department, shift, phone } = req.body as {
      isActive?: unknown;
      department?: unknown;
      shift?: unknown;
      phone?: unknown;
    };

    const updates: Record<string, unknown> = {};
    if (typeof isActive === 'boolean') updates['isActive'] = isActive;
    if (typeof department === 'string' && VALID_DEPARTMENTS.has(department as CrewDepartment)) {
      updates['department'] = department;
    }
    if (typeof shift === 'string' && VALID_SHIFTS.has(shift as CrewShift)) {
      updates['shift'] = shift;
    }
    if (typeof phone === 'string') updates['phone'] = phone.trim().slice(0, 30);

    const updated = await StaffMember.findByIdAndUpdate(id, updates, { new: true });
    if (!updated) throw new NotFoundError('Crew member not found');

    res.status(200).json({
      success: true,
      message: `Updated crew member ${updated.name}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/* ---------------- MAINTENANCE WORK ORDERS ---------------- */

export const getMaintenanceTickets = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { status } = req.query as { status?: string };
    const filter: Record<string, unknown> = {};
    if (status) {
      if (!VALID_MAINT_STATUSES.has(status as MaintenanceStatus)) {
        throw new BadRequestError('Invalid maintenance ticket status filter');
      }
      filter['status'] = status;
    }

    const tickets = await MaintenanceTicket.find(filter)
      .populate('roomUnitId', 'roomNumber floor status')
      .populate('assignedCrewId', 'name department shift')
      .sort({ status: 1, createdAt: -1 });

    res.status(200).json({
      success: true,
      data: tickets,
    });
  } catch (error) {
    next(error);
  }
};

export const createMaintenanceTicket = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');

    const { roomUnitId, title, description, category, severity, assignedCrewId, assignedTo } =
      req.body as {
        roomUnitId?: unknown;
        title?: unknown;
        description?: unknown;
        category?: unknown;
        severity?: unknown;
        assignedCrewId?: unknown;
        assignedTo?: unknown;
      };

    if (typeof roomUnitId !== 'string' || !Types.ObjectId.isValid(roomUnitId)) {
      throw new BadRequestError('Valid roomUnitId is required');
    }
    if (typeof title !== 'string' || title.trim().length < 3) {
      throw new BadRequestError('Issue title must be at least 3 characters');
    }

    const unit = await RoomUnit.findById(roomUnitId);
    if (!unit) throw new NotFoundError('Room unit not found');

    const cat: MaintenanceCategory =
      typeof category === 'string' && VALID_MAINT_CATEGORIES.has(category as MaintenanceCategory)
        ? (category as MaintenanceCategory)
        : 'Other';
    const sev: MaintenanceSeverity =
      typeof severity === 'string' && VALID_MAINT_SEVERITIES.has(severity as MaintenanceSeverity)
        ? (severity as MaintenanceSeverity)
        : 'Minor';

    const assignment = await resolveCrewAssignment(assignedCrewId, assignedTo);

    const ticket = await MaintenanceTicket.create({
      roomUnitId: unit._id,
      roomNumber: unit.roomNumber,
      title: title.trim().slice(0, 120),
      description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
      category: cat,
      severity: sev,
      status: 'Open',
      assignedCrewId: assignment?.crewId || null,
      assignedTo: assignment?.assigneeName || '',
      reportedByName: req.user.name || req.user.email,
    });

    const actor = req.user.name || req.user.email;
    if (sev === 'Critical') {
      await RoomUnit.findByIdAndUpdate(unit._id, {
        $set: {
          status: 'Out of Order',
          notes: `Maintenance: ${ticket.title}`,
          lastUpdatedBy: new Types.ObjectId(req.user.id),
        },
        $push: {
          activityLog: {
            $each: [
              {
                action: 'Out of Order (Maintenance)',
                detail: `${cat}: ${ticket.title}`,
                actorName: actor,
                createdAt: new Date(),
              },
            ],
            $slice: -25,
          },
        },
      });
    } else {
      await RoomUnit.findByIdAndUpdate(unit._id, {
        $push: {
          activityLog: {
            $each: [
              {
                action: 'Maintenance Reported',
                detail: `${sev} ${cat}: ${ticket.title}`,
                actorName: actor,
                createdAt: new Date(),
              },
            ],
            $slice: -25,
          },
        },
      });
    }

    const populated = await MaintenanceTicket.findById(ticket._id)
      .populate('roomUnitId', 'roomNumber floor status')
      .populate('assignedCrewId', 'name department shift');

    res.status(201).json({
      success: true,
      message:
        sev === 'Critical'
          ? `Maintenance ticket opened and Room ${unit.roomNumber} marked Out of Order.`
          : `Maintenance ticket logged for Room ${unit.roomNumber}.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

export const updateMaintenanceTicket = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');

    const { id } = req.params;
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid ticket ID is required');
    }

    const existing = await MaintenanceTicket.findById(id);
    if (!existing) throw new NotFoundError('Maintenance ticket not found');

    const { status, assignedCrewId, assignedTo, resolutionNotes } = req.body as {
      status?: unknown;
      assignedCrewId?: unknown;
      assignedTo?: unknown;
      resolutionNotes?: unknown;
    };

    const updates: Record<string, unknown> = {};
    if (status !== undefined) {
      if (!VALID_MAINT_STATUSES.has(status as MaintenanceStatus)) {
        throw new BadRequestError('Status must be Open, In Progress, or Resolved');
      }
      updates['status'] = status;
      if (status === 'Resolved') {
        updates['resolvedAt'] = new Date();
      }
    }

    const assignment = await resolveCrewAssignment(assignedCrewId, assignedTo);
    if (assignment !== null) {
      updates['assignedCrewId'] = assignment.crewId;
      updates['assignedTo'] = assignment.assigneeName;
    }

    if (typeof resolutionNotes === 'string') {
      updates['resolutionNotes'] = resolutionNotes.trim().slice(0, 400);
    }

    const updated = await MaintenanceTicket.findByIdAndUpdate(id, updates, { new: true })
      .populate('roomUnitId', 'roomNumber floor status')
      .populate('assignedCrewId', 'name department shift');

    // Post-repair safety workflow: move Out of Order room -> Dirty (never straight to Clean)
    if (status === 'Resolved' && existing.status !== 'Resolved') {
      const remainingCritical = await MaintenanceTicket.countDocuments({
        roomUnitId: existing.roomUnitId,
        _id: { $ne: existing._id },
        severity: 'Critical',
        status: { $in: ['Open', 'In Progress'] },
      });

      const unit = await RoomUnit.findById(existing.roomUnitId);
      if (unit && unit.status === 'Out of Order' && remainingCritical === 0) {
        await RoomUnit.findByIdAndUpdate(unit._id, {
          $set: {
            status: 'Dirty',
            notes: `Repair resolved (${existing.title}) — needs cleaning inspection`,
            lastUpdatedBy: new Types.ObjectId(req.user.id),
            checklist: {
              linensChanged: false,
              bathroomSanitized: false,
              towelsReplenished: false,
              minibarRestocked: false,
            },
          },
          $push: {
            activityLog: {
              $each: [
                {
                  action: 'Repair Resolved -> Dirty',
                  detail: `${existing.title} fixed; sent to Housekeeping`,
                  actorName: req.user.name || req.user.email,
                  createdAt: new Date(),
                },
              ],
              $slice: -25,
            },
          },
        });
      }
    }

    res.status(200).json({
      success: true,
      message:
        status === 'Resolved'
          ? `Ticket resolved for Room ${existing.roomNumber}; room queued for Housekeeping inspection.`
          : `Maintenance ticket updated for Room ${existing.roomNumber}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/* ---------------- SUPPLIES & AMENITIES INVENTORY ---------------- */

export const getSupplyItems = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await ensureOperationalDefaults();
    const items = await SupplyItem.find().sort({ category: 1, name: 1 });
    res.status(200).json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
};

export const createSupplyItem = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, category, quantity, minThreshold, unit } = req.body as {
      name?: unknown;
      category?: unknown;
      quantity?: unknown;
      minThreshold?: unknown;
      unit?: unknown;
    };

    if (typeof name !== 'string' || name.trim().length < 2) {
      throw new BadRequestError('Supply name must be at least 2 characters');
    }
    const cat: SupplyCategory =
      typeof category === 'string' && VALID_SUPPLY_CATEGORIES.has(category as SupplyCategory)
        ? (category as SupplyCategory)
        : 'Amenities';

    const qty = typeof quantity === 'number' ? quantity : Number(quantity ?? 0);
    const min = typeof minThreshold === 'number' ? minThreshold : Number(minThreshold ?? 10);
    if (!Number.isFinite(qty) || qty < 0) throw new BadRequestError('Valid non-negative quantity required');
    if (!Number.isFinite(min) || min < 0) throw new BadRequestError('Valid non-negative minThreshold required');

    const created = await SupplyItem.create({
      name: name.trim().slice(0, 100),
      category: cat,
      quantity: Math.round(qty),
      minThreshold: Math.round(min),
      unit: typeof unit === 'string' && unit.trim() ? unit.trim().slice(0, 30) : 'units',
      lastRestockedAt: qty > 0 ? new Date() : null,
    });

    res.status(201).json({
      success: true,
      message: `Added supply item '${created.name}'.`,
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

export const adjustSupplyStock = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { delta } = req.body as { delta?: unknown };

    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid supply item ID is required');
    }
    const numericDelta = typeof delta === 'number' ? delta : Number(delta);
    if (!Number.isInteger(numericDelta) || numericDelta === 0) {
      throw new BadRequestError('Non-zero integer stock delta is required');
    }

    const item = await SupplyItem.findById(id);
    if (!item) throw new NotFoundError('Supply item not found');

    const nextQty = item.quantity + numericDelta;
    if (nextQty < 0) {
      throw new BadRequestError(`Insufficient stock: only ${item.quantity} ${item.unit} available.`);
    }

    item.quantity = nextQty;
    if (numericDelta > 0) {
      item.lastRestockedAt = new Date();
    }
    await item.save();

    res.status(200).json({
      success: true,
      message: `${item.name}: ${numericDelta > 0 ? '+' : ''}${numericDelta} ${item.unit} (now ${item.quantity}).`,
      data: item,
    });
  } catch (error) {
    next(error);
  }
};

export const getOperationsAccounts = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const accounts = await User.find({ role: { $in: ['housekeeper', 'staff'] } })
      .select('name email role createdAt')
      .sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      data: accounts,
    });
  } catch (error) {
    next(error);
  }
};

export const createOperationsAccount = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, email, password, role } = req.body as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
      role?: unknown;
    };

    if (typeof name !== 'string' || name.trim().length < 2) {
      throw new BadRequestError('Name must be at least 2 characters long');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (typeof email !== 'string' || !emailRegex.test(email.trim())) {
      throw new BadRequestError('Please provide a valid email address');
    }
    if (typeof password !== 'string' || password.length < 6) {
      throw new BadRequestError('Password must be at least 6 characters long');
    }
    if (role !== 'housekeeper' && role !== 'staff') {
      throw new BadRequestError("Operations account role must be 'housekeeper' or 'staff'");
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new ConflictError('An account with this email address already exists');
    }

    const passwordHash = await hashPassword(password);
    const created = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
    });

    res.status(201).json({
      success: true,
      message: `Created ${role} login account for ${created.email}.`,
      data: {
        _id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        createdAt: created.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};
