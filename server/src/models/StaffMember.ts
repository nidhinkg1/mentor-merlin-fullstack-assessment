import { Document, Schema, model } from 'mongoose';

export type CrewDepartment = 'Housekeeping' | 'Maintenance' | 'Inspection';
export type CrewShift = 'Morning' | 'Afternoon' | 'Night';

export interface IStaffMember {
  name: string;
  department: CrewDepartment;
  shift: CrewShift;
  phone: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IStaffMemberDocument extends IStaffMember, Document {}

const staffMemberSchema = new Schema<IStaffMemberDocument>(
  {
    name: {
      type: String,
      required: [true, 'Crew member name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    department: {
      type: String,
      enum: ['Housekeeping', 'Maintenance', 'Inspection'],
      required: true,
      default: 'Housekeeping',
      index: true,
    },
    shift: {
      type: String,
      enum: ['Morning', 'Afternoon', 'Night'],
      required: true,
      default: 'Morning',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, 'Phone cannot exceed 30 characters'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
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

export const StaffMember = model<IStaffMemberDocument>('StaffMember', staffMemberSchema);
