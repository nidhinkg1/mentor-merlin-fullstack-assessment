import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import {
  RoomUnit,
  HousekeepingPriority,
  HousekeepingStatus,
} from '../models/RoomUnit.js';
import { RoomType } from '../models/RoomType.js';
import {
  BadRequestError,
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

const isValidStatus = (value: unknown): value is HousekeepingStatus =>
  typeof value === 'string' && VALID_STATUSES.has(value as HousekeepingStatus);

const isValidPriority = (value: unknown): value is HousekeepingPriority =>
  typeof value === 'string' && VALID_PRIORITIES.has(value as HousekeepingPriority);

/**
 * Synchronizes numbered RoomUnit documents for all active RoomTypes
 * up to each category's totalInventory without overwriting existing statuses.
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

  const unitsToInsert: Array<{
    roomNumber: string;
    roomTypeId: Types.ObjectId;
    floor: number;
    status: HousekeepingStatus;
    priority: HousekeepingPriority;
    lastCleanedAt: Date;
  }> = [];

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
      });
    }
  });

  if (unitsToInsert.length === 0) {
    return { createdCount: 0 };
  }

  try {
    await RoomUnit.insertMany(unitsToInsert, { ordered: false });
  } catch (err: unknown) {
    // Ignore duplicate key races on concurrent initial loads; throw any other DB error
    const code = typeof err === 'object' && err !== null && 'code' in err ? (err as { code?: number }).code : undefined;
    if (code !== 11000) {
      throw err;
    }
  }

  return { createdCount: unitsToInsert.length };
};

export const getHousekeepingUnits = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const totalExisting = await RoomUnit.countDocuments();
    if (totalExisting === 0) {
      await syncUnitsFromInventoryHelper();
    }

    const { status, roomTypeId, search } = req.query as {
      status?: string;
      roomTypeId?: string;
      search?: string;
    };

    const filter: Record<string, unknown> = {};
    if (status) {
      if (!isValidStatus(status)) {
        throw new BadRequestError('Invalid housekeeping status filter');
      }
      filter['status'] = status;
    }
    if (roomTypeId) {
      if (!Types.ObjectId.isValid(roomTypeId)) {
        throw new BadRequestError('Invalid roomTypeId filter');
      }
      filter['roomTypeId'] = new Types.ObjectId(roomTypeId);
    }
    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter['$or'] = [{ roomNumber: regex }, { assignedTo: regex }, { notes: regex }];
    }

    const [units, summaryAgg, roomTypes] = await Promise.all([
      RoomUnit.find(filter)
        .populate('roomTypeId', 'name capacity pricePerNight')
        .sort({ floor: 1, roomNumber: 1 }),
      RoomUnit.aggregate<{
        _id: null;
        totalUnits: number;
        clean: number;
        dirty: number;
        inspecting: number;
        outOfOrder: number;
        urgent: number;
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
          },
        },
      ]),
      RoomType.find({ isActive: true }).sort({ createdAt: 1, _id: 1 }).select('name totalInventory'),
    ]);

    const aggRow = summaryAgg[0];
    const summary = {
      totalUnits: aggRow?.totalUnits || 0,
      clean: aggRow?.clean || 0,
      dirty: aggRow?.dirty || 0,
      inspecting: aggRow?.inspecting || 0,
      outOfOrder: aggRow?.outOfOrder || 0,
      urgent: aggRow?.urgent || 0,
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
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { id } = req.params;
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid room unit ID is required');
    }

    const { status, priority, assignedTo, notes } = req.body as {
      status?: unknown;
      priority?: unknown;
      assignedTo?: unknown;
      notes?: unknown;
    };

    const updates: Record<string, unknown> = {
      lastUpdatedBy: new Types.ObjectId(req.user.id),
    };

    if (status !== undefined) {
      if (!isValidStatus(status)) {
        throw new BadRequestError('Status must be Clean, Dirty, Inspecting, or Out of Order');
      }
      updates['status'] = status;
      if (status === 'Clean') {
        updates['lastCleanedAt'] = new Date();
        if (priority === undefined) {
          updates['priority'] = 'Normal';
        }
      }
    }

    if (priority !== undefined) {
      if (!isValidPriority(priority)) {
        throw new BadRequestError('Priority must be Normal or Urgent Turnover');
      }
      updates['priority'] = priority;
    }

    if (assignedTo !== undefined) {
      if (typeof assignedTo !== 'string') {
        throw new BadRequestError('Assigned housekeeper name must be a string');
      }
      const trimmedAssignee = assignedTo.trim();
      if (trimmedAssignee.length > 80) {
        throw new BadRequestError('Assignee name cannot exceed 80 characters');
      }
      updates['assignedTo'] = trimmedAssignee;
    }

    if (notes !== undefined) {
      if (typeof notes !== 'string') {
        throw new BadRequestError('Notes must be a string');
      }
      const trimmedNotes = notes.trim();
      if (trimmedNotes.length > 300) {
        throw new BadRequestError('Notes cannot exceed 300 characters');
      }
      updates['notes'] = trimmedNotes;
    }

    const updated = await RoomUnit.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).populate('roomTypeId', 'name capacity pricePerNight');

    if (!updated) {
      throw new NotFoundError('Room unit not found');
    }

    res.status(200).json({
      success: true,
      message: `Room ${updated.roomNumber} updated to ${updated.status}.`,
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
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { unitIds, status } = req.body as {
      unitIds?: unknown;
      status?: unknown;
    };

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

    const updateDoc: Record<string, unknown> = {
      status,
      lastUpdatedBy: new Types.ObjectId(req.user.id),
    };
    if (status === 'Clean') {
      updateDoc['lastCleanedAt'] = new Date();
      updateDoc['priority'] = 'Normal';
    }

    const result = await RoomUnit.updateMany(
      { _id: { $in: validIds.map((id) => new Types.ObjectId(id)) } },
      { $set: updateDoc }
    );

    res.status(200).json({
      success: true,
      message: `Updated ${result.modifiedCount} room unit(s) to ${status}.`,
      data: {
        modifiedCount: result.modifiedCount,
        status,
      },
    });
  } catch (error) {
    next(error);
  }
};
