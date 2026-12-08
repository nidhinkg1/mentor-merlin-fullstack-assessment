import { ClientSession } from 'mongoose';
import { PromoCode, IPromoCodeDocument } from '../models/PromoCode.js';
import { BadRequestError, ConflictError, NotFoundError } from '../errors/AppError.js';

export interface ValidatedPromoSummary {
  promo: IPromoCodeDocument;
  discountAmount: number;
  finalTotal: number;
}

const DEFAULT_STARTER_PROMOS = [
  {
    code: 'MERLIN10',
    description: 'Seasonal Welcome Privilege — 10% off your entire stay',
    discountType: 'percentage' as const,
    discountValue: 10,
    minNights: 1,
    minSubtotal: 0,
    maxRedemptions: null,
    usedCount: 0,
    isActive: true,
    isPublicFeatured: true,
  },
  {
    code: 'VIPSTAY50',
    description: 'Extended Resort Offer — $50 off stays of 3+ nights',
    discountType: 'fixed' as const,
    discountValue: 50,
    minNights: 3,
    minSubtotal: 200,
    maxRedemptions: 100,
    usedCount: 0,
    isActive: true,
    isPublicFeatured: true,
  },
];

export const ensureDefaultPromosSeeded = async (): Promise<void> => {
  const existingCount = await PromoCode.countDocuments();
  if (existingCount === 0) {
    await PromoCode.insertMany(DEFAULT_STARTER_PROMOS, { ordered: false }).catch(() => undefined);
  }
};

export const validatePromoForSubtotal = async (params: {
  code: string;
  nights: number;
  subtotal: number;
  session?: ClientSession;
}): Promise<ValidatedPromoSummary> => {
  const normalizedCode = params.code.trim().toUpperCase();
  if (!normalizedCode) {
    throw new BadRequestError('Promo code cannot be empty');
  }

  const query = PromoCode.findOne({ code: normalizedCode });
  if (params.session) query.session(params.session);
  const promo = await query;

  if (!promo) {
    throw new NotFoundError(`Promo code '${normalizedCode}' was not found`);
  }

  if (!promo.isActive) {
    throw new BadRequestError(`Promo code '${promo.code}' is currently paused or inactive`);
  }

  const now = Date.now();
  if (promo.validFrom && now < new Date(promo.validFrom).getTime()) {
    throw new BadRequestError(`Promo code '${promo.code}' is not active until ${new Date(promo.validFrom).toLocaleDateString()}`);
  }
  if (promo.validUntil) {
    const endOfDay = new Date(promo.validUntil);
    endOfDay.setUTCHours(23, 59, 59, 999);
    if (now > endOfDay.getTime()) {
      throw new BadRequestError(`Promo code '${promo.code}' has expired`);
    }
  }

  if (params.nights < promo.minNights) {
    throw new BadRequestError(
      `Promo code '${promo.code}' requires a minimum stay of ${promo.minNights} night(s)`
    );
  }

  if (params.subtotal < promo.minSubtotal) {
    throw new BadRequestError(
      `Promo code '${promo.code}' requires a minimum stay total of $${promo.minSubtotal}`
    );
  }

  if (promo.maxRedemptions !== null && promo.usedCount >= promo.maxRedemptions) {
    throw new ConflictError(`Promo code '${promo.code}' has reached its maximum redemption limit`);
  }

  const rawDiscount =
    promo.discountType === 'percentage'
      ? Math.round(params.subtotal * (promo.discountValue / 100) * 100) / 100
      : promo.discountValue;

  // Keep final amount strictly >= $1 to preserve Reservation positive total invariants
  const discountAmount = Math.min(rawDiscount, Math.max(0, Math.round((params.subtotal - 1) * 100) / 100));
  const finalTotal = Math.round((params.subtotal - discountAmount) * 100) / 100;

  return { promo, discountAmount, finalTotal };
};

/**
 * Atomically consumes 1 redemption inside an active booking transaction.
 */
export const redeemPromoInTransaction = async (
  promoId: IPromoCodeDocument['_id'],
  session: ClientSession
): Promise<void> => {
  const updated = await PromoCode.findOneAndUpdate(
    {
      _id: promoId,
      isActive: true,
      $or: [
        { maxRedemptions: null },
        { $expr: { $lt: ['$usedCount', '$maxRedemptions'] } },
      ],
    },
    { $inc: { usedCount: 1 } },
    { session, new: true }
  );

  if (!updated) {
    throw new ConflictError('Promo code redemption limit was just reached. Please re-validate or proceed without it.');
  }
};
