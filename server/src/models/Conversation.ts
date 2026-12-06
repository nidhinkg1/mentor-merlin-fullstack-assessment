import { Document, Schema, Types, model } from 'mongoose';
import { USER_ROLES, UserRole } from '../types/user.types.js';

export interface IConversation {
  guestId: Types.ObjectId;
  lastMessage: string;
  lastMessageSenderRole?: UserRole;
  lastMessageAt: Date;
  guestUnreadCount: number;
  staffUnreadCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IConversationDocument extends IConversation, Document<Types.ObjectId> {}

const conversationSchema = new Schema<IConversationDocument>(
  {
    guestId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Guest reference is required'],
      unique: true,
    },
    lastMessage: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    lastMessageSenderRole: {
      type: String,
      enum: USER_ROLES,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    guestUnreadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    staffUnreadCount: {
      type: Number,
      default: 0,
      min: 0,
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

export const Conversation = model<IConversationDocument>('Conversation', conversationSchema);
