import { Document, Schema, Types, model } from 'mongoose';
import { USER_ROLES, UserRole } from '../types/user.types.js';

export interface IPushSubscription {
  userId: Types.ObjectId;
  role: UserRole;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPushSubscriptionDocument extends IPushSubscription, Document<Types.ObjectId> {}

const pushSubscriptionSchema = new Schema<IPushSubscriptionDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required'],
      index: true,
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Role must be one of: guest, staff, housekeeper, admin',
      },
      required: true,
      index: true,
    },
    endpoint: {
      type: String,
      required: [true, 'Push subscription endpoint is required'],
      unique: true,
      trim: true,
    },
    keys: {
      p256dh: {
        type: String,
        required: [true, 'p256dh key is required'],
      },
      auth: {
        type: String,
        required: [true, 'auth key is required'],
      },
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 300,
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

export const PushSubscription = model<IPushSubscriptionDocument>(
  'PushSubscription',
  pushSubscriptionSchema
);
