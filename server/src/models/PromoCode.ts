import { Document, Schema, Types, model } from 'mongoose';

export type PromoDiscountType = 'percentage' | 'fixed';

export interface IPromoCode {
  code: string;
  description: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minNights: number;
  minSubtotal: number;
  maxRedemptions: number | null;
  usedCount: number;
  validFrom: Date | null;
  validUntil: Date | null;
  isActive: boolean;
  isPublicFeatured: boolean;
  createdBy?: Types.ObjectId | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IPromoCodeDocument extends IPromoCode, Document {}

const promoCodeSchema = new Schema<IPromoCodeDocument>(
  {
    code: {
      type: String,
      required: [true, 'Promo code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [3, 'Promo code must be at least 3 characters'],
      maxlength: [24, 'Promo code cannot exceed 24 characters'],
      match: [/^[A-Z0-9_-]+$/, 'Promo code can only contain letters, numbers, hyphens, and underscores'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'Description cannot exceed 200 characters'],
      default: '',
    },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed'],
      required: true,
      default: 'percentage',
    },
    discountValue: {
      type: Number,
      required: [true, 'Discount value is required'],
      min: [1, 'Discount value must be at least 1'],
    },
    minNights: {
      type: Number,
      default: 1,
      min: [1, 'Minimum nights must be at least 1'],
    },
    minSubtotal: {
      type: Number,
      default: 0,
      min: [0, 'Minimum subtotal cannot be negative'],
    },
    maxRedemptions: {
      type: Number,
      default: null,
      min: [1, 'Max redemptions must be at least 1'],
    },
    usedCount: {
      type: Number,
      default: 0,
      min: [0, 'Used count cannot be negative'],
    },
    validFrom: {
      type: Date,
      default: null,
    },
    validUntil: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isPublicFeatured: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret['__v'];
        return ret;
      },
    },
  }
);

export const PromoCode = model<IPromoCodeDocument>('PromoCode', promoCodeSchema);
