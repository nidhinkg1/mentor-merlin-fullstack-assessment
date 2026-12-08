import { Document, Schema, model } from 'mongoose';

export type SupplyCategory = 'Linens' | 'Amenities' | 'Minibar' | 'Maintenance';

export interface ISupplyItem {
  name: string;
  category: SupplyCategory;
  quantity: number;
  minThreshold: number;
  unit: string;
  lastRestockedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ISupplyItemDocument extends ISupplyItem, Document {}

const supplyItemSchema = new Schema<ISupplyItemDocument>(
  {
    name: {
      type: String,
      required: [true, 'Supply item name is required'],
      unique: true,
      trim: true,
      maxlength: [100, 'Supply name cannot exceed 100 characters'],
    },
    category: {
      type: String,
      enum: ['Linens', 'Amenities', 'Minibar', 'Maintenance'],
      required: true,
      default: 'Amenities',
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Quantity cannot be negative'],
    },
    minThreshold: {
      type: Number,
      required: true,
      default: 10,
      min: [0, 'Minimum threshold cannot be negative'],
    },
    unit: {
      type: String,
      trim: true,
      default: 'units',
      maxlength: [30, 'Unit cannot exceed 30 characters'],
    },
    lastRestockedAt: {
      type: Date,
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

export const SupplyItem = model<ISupplyItemDocument>('SupplyItem', supplyItemSchema);
