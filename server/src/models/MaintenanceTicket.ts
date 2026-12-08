import { Document, Schema, Types, model } from 'mongoose';

export type MaintenanceCategory =
  | 'HVAC / AC'
  | 'Plumbing'
  | 'Electrical'
  | 'Lock & Security'
  | 'Furniture'
  | 'Other';

export type MaintenanceSeverity = 'Minor' | 'Critical';
export type MaintenanceStatus = 'Open' | 'In Progress' | 'Resolved';

export interface IMaintenanceTicket {
  roomUnitId: Types.ObjectId;
  roomNumber: string;
  title: string;
  description: string;
  category: MaintenanceCategory;
  severity: MaintenanceSeverity;
  status: MaintenanceStatus;
  assignedCrewId?: Types.ObjectId | null;
  assignedTo: string;
  reportedByName: string;
  resolutionNotes: string;
  resolvedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IMaintenanceTicketDocument extends IMaintenanceTicket, Document {}

const maintenanceTicketSchema = new Schema<IMaintenanceTicketDocument>(
  {
    roomUnitId: {
      type: Schema.Types.ObjectId,
      ref: 'RoomUnit',
      required: [true, 'Room unit ID is required'],
      index: true,
    },
    roomNumber: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Issue title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    category: {
      type: String,
      enum: ['HVAC / AC', 'Plumbing', 'Electrical', 'Lock & Security', 'Furniture', 'Other'],
      default: 'Other',
    },
    severity: {
      type: String,
      enum: ['Minor', 'Critical'],
      default: 'Minor',
    },
    status: {
      type: String,
      enum: ['Open', 'In Progress', 'Resolved'],
      default: 'Open',
      index: true,
    },
    assignedCrewId: {
      type: Schema.Types.ObjectId,
      ref: 'StaffMember',
      default: null,
    },
    assignedTo: {
      type: String,
      trim: true,
      maxlength: [80, 'Assignee cannot exceed 80 characters'],
      default: '',
    },
    reportedByName: {
      type: String,
      trim: true,
      default: 'Front Desk',
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: [400, 'Resolution notes cannot exceed 400 characters'],
      default: '',
    },
    resolvedAt: {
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

maintenanceTicketSchema.index({ status: 1, createdAt: -1 });

export const MaintenanceTicket = model<IMaintenanceTicketDocument>(
  'MaintenanceTicket',
  maintenanceTicketSchema
);
