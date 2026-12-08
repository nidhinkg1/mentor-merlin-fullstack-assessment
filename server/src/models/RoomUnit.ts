import { Document, Schema, Types, model } from 'mongoose';

export type HousekeepingStatus = 'Clean' | 'Dirty' | 'Inspecting' | 'Out of Order';
export type HousekeepingPriority = 'Normal' | 'Urgent Turnover';

export interface IRoomUnit {
  roomNumber: string;
  roomTypeId: Types.ObjectId;
  floor: number;
  status: HousekeepingStatus;
  priority: HousekeepingPriority;
  assignedTo: string;
  notes: string;
  lastCleanedAt?: Date | null;
  lastUpdatedBy?: Types.ObjectId | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IRoomUnitDocument extends IRoomUnit, Document {}

const roomUnitSchema = new Schema<IRoomUnitDocument>(
  {
    roomNumber: {
      type: String,
      required: [true, 'Room number is required'],
      unique: true,
      trim: true,
      maxlength: [20, 'Room number cannot exceed 20 characters'],
    },
    roomTypeId: {
      type: Schema.Types.ObjectId,
      ref: 'RoomType',
      required: [true, 'Room type ID is required'],
      index: true,
    },
    floor: {
      type: Number,
      default: 1,
      min: [1, 'Floor must be at least 1'],
    },
    status: {
      type: String,
      enum: ['Clean', 'Dirty', 'Inspecting', 'Out of Order'],
      default: 'Clean',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Normal', 'Urgent Turnover'],
      default: 'Normal',
    },
    assignedTo: {
      type: String,
      trim: true,
      maxlength: [80, 'Assignee name cannot exceed 80 characters'],
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Notes cannot exceed 300 characters'],
      default: '',
    },
    lastCleanedAt: {
      type: Date,
      default: null,
    },
    lastUpdatedBy: {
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

roomUnitSchema.index({ roomTypeId: 1, roomNumber: 1 });

export const RoomUnit = model<IRoomUnitDocument>('RoomUnit', roomUnitSchema);
