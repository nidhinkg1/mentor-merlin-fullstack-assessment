import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { PromoCode, PromoDiscountType } from '../models/PromoCode.js';
import { RoomType } from '../models/RoomType.js';
import { ensureDefaultPromosSeeded, validatePromoForSubtotal } from '../services/promoService.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../errors/AppError.js';

const VALID_DISCOUNT_TYPES: ReadonlySet<PromoDiscountType> = new Set(['percentage', 'fixed']);

/**
 * GET /api/promos/active (Public)
 * Returns currently valid, publicly featured seasonal offers for guests.
 */
export const getActivePublicPromos = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await ensureDefaultPromosSeeded();

    const now = new Date();
    const promos = await PromoCode.find({
      isActive: true,
      isPublicFeatured: true,
      $and: [
        { $or: [{ validFrom: null }, { validFrom: { $lte: now } }] },
        { $or: [{ validUntil: null }, { validUntil: { $gte: now } }] },
        {
          $or: [
            { maxRedemptions: null },
            { $expr: { $lt: ['$usedCount', '$maxRedemptions'] } },
          ],
        },
      ],
    })
      .select('code description discountType discountValue minNights minSubtotal validUntil')
      .sort({ discountValue: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      data: promos,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/promos/validate (Public)
 * Server-authoritative promo code preview against live RoomType pricing.
 */
export const validatePromoPreview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { code, roomTypeId, nights, roomCount } = req.body as {
      code?: unknown;
      roomTypeId?: unknown;
      nights?: unknown;
      roomCount?: unknown;
    };

    if (typeof code !== 'string' || !code.trim()) {
      throw new BadRequestError('Please enter a promo code to apply');
    }
    if (typeof roomTypeId !== 'string' || !Types.ObjectId.isValid(roomTypeId)) {
      throw new BadRequestError('Valid roomTypeId is required');
    }

    const numNights = Math.max(1, Math.round(Number(nights) || 1));
    const numRooms = Math.max(1, Math.round(Number(roomCount) || 1));

    const room = await RoomType.findOne({ _id: roomTypeId, isActive: true }).select('pricePerNight name');
    if (!room) {
      throw new NotFoundError('Room type not found or inactive');
    }

    const subtotal = Math.round(room.pricePerNight * numNights * numRooms * 100) / 100;
    const { promo, discountAmount, finalTotal } = await validatePromoForSubtotal({
      code,
      nights: numNights,
      subtotal,
    });

    res.status(200).json({
      success: true,
      message: `Applied ${promo.code}: saved $${discountAmount}!`,
      data: {
        code: promo.code,
        description: promo.description,
        discountType: promo.discountType,
        discountValue: promo.discountValue,
        subtotal,
        discountAmount,
        finalTotal,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/promos (Admin Only)
 * Lists all promo & VIP campaigns with live usage statistics.
 */
export const getAllPromosAdmin = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await ensureDefaultPromosSeeded();
    const promos = await PromoCode.find().sort({ isActive: -1, createdAt: -1 });
    res.status(200).json({
      success: true,
      data: promos,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/promos (Admin Only)
 * Creates a new public seasonal or private VIP promo campaign.
 */
export const createPromoAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      code,
      description,
      discountType,
      discountValue,
      minNights,
      minSubtotal,
      maxRedemptions,
      validUntil,
      isPublicFeatured,
    } = req.body as {
      code?: unknown;
      description?: unknown;
      discountType?: unknown;
      discountValue?: unknown;
      minNights?: unknown;
      minSubtotal?: unknown;
      maxRedemptions?: unknown;
      validUntil?: unknown;
      isPublicFeatured?: unknown;
    };

    if (typeof code !== 'string' || code.trim().length < 3) {
      throw new BadRequestError('Promo code must be at least 3 characters');
    }
    const cleanCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(cleanCode)) {
      throw new BadRequestError('Promo code must be 3–24 letters, numbers, hyphens, or underscores');
    }

    const existing = await PromoCode.findOne({ code: cleanCode });
    if (existing) {
      throw new ConflictError(`Promo code '${cleanCode}' already exists`);
    }

    if (typeof discountType !== 'string' || !VALID_DISCOUNT_TYPES.has(discountType as PromoDiscountType)) {
      throw new BadRequestError('discountType must be percentage or fixed');
    }

    const value = Number(discountValue);
    if (!Number.isFinite(value) || value < 1) {
      throw new BadRequestError('Discount value must be at least 1');
    }
    if (discountType === 'percentage' && value > 80) {
      throw new BadRequestError('Percentage discount cannot exceed 80%');
    }

    const parsedMinNights = Math.max(1, Math.round(Number(minNights ?? 1) || 1));
    const parsedMinSubtotal = Math.max(0, Number(minSubtotal ?? 0) || 0);

    let parsedMaxRedemptions: number | null = null;
    if (maxRedemptions !== undefined && maxRedemptions !== null && maxRedemptions !== '') {
      const n = Math.round(Number(maxRedemptions));
      if (!Number.isFinite(n) || n < 1) {
        throw new BadRequestError('maxRedemptions must be a positive integer');
      }
      parsedMaxRedemptions = n;
    }

    let parsedValidUntil: Date | null = null;
    if (typeof validUntil === 'string' && validUntil.trim()) {
      const d = new Date(validUntil);
      if (isNaN(d.getTime())) throw new BadRequestError('Invalid validUntil date');
      d.setUTCHours(23, 59, 59, 999);
      parsedValidUntil = d;
    }

    const created = await PromoCode.create({
      code: cleanCode,
      description: typeof description === 'string' ? description.trim().slice(0, 200) : '',
      discountType,
      discountValue: Math.round(value * 100) / 100,
      minNights: parsedMinNights,
      minSubtotal: parsedMinSubtotal,
      maxRedemptions: parsedMaxRedemptions,
      usedCount: 0,
      validFrom: null,
      validUntil: parsedValidUntil,
      isActive: true,
      isPublicFeatured: isPublicFeatured === undefined ? true : Boolean(isPublicFeatured),
      createdBy: req.user ? new Types.ObjectId(req.user.id) : null,
    });

    res.status(201).json({
      success: true,
      message: `Promo campaign '${created.code}' created successfully.`,
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/promos/:id (Admin Only)
 */
export const updatePromoAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid promo ID is required');
    }

    const { isActive, isPublicFeatured, maxRedemptions, validUntil } = req.body as {
      isActive?: unknown;
      isPublicFeatured?: unknown;
      maxRedemptions?: unknown;
      validUntil?: unknown;
    };

    const updates: Record<string, unknown> = {};
    if (typeof isActive === 'boolean') updates['isActive'] = isActive;
    if (typeof isPublicFeatured === 'boolean') updates['isPublicFeatured'] = isPublicFeatured;
    if (maxRedemptions === null || maxRedemptions === '') {
      updates['maxRedemptions'] = null;
    } else if (maxRedemptions !== undefined) {
      const n = Math.round(Number(maxRedemptions));
      if (!Number.isFinite(n) || n < 1) throw new BadRequestError('maxRedemptions must be positive');
      updates['maxRedemptions'] = n;
    }
    if (validUntil === null || validUntil === '') {
      updates['validUntil'] = null;
    } else if (typeof validUntil === 'string' && validUntil.trim()) {
      const d = new Date(validUntil);
      if (isNaN(d.getTime())) throw new BadRequestError('Invalid validUntil date');
      d.setUTCHours(23, 59, 59, 999);
      updates['validUntil'] = d;
    }

    const updated = await PromoCode.findByIdAndUpdate(id, updates, { new: true });
    if (!updated) throw new NotFoundError('Promo code not found');

    res.status(200).json({
      success: true,
      message: `Campaign '${updated.code}' updated.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/promos/:id (Admin Only)
 */
export const deletePromoAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestError('Valid promo ID is required');
    }

    const promo = await PromoCode.findById(id);
    if (!promo) throw new NotFoundError('Promo code not found');

    await PromoCode.findByIdAndDelete(id);
    res.status(200).json({
      success: true,
      message: `Promo campaign '${promo.code}' deleted.`,
    });
  } catch (error) {
    next(error);
  }
};
