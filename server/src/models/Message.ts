import { Document, Schema, Types, model } from 'mongoose';
import { USER_ROLES, UserRole } from '../types/user.types.js';

export interface IMessage {
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMessageDocument extends IMessage, Document<Types.ObjectId> {}

const messageSchema = new Schema<IMessageDocument>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: [true, 'Conversation reference is required'],
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Sender reference is required'],
    },
    senderName: {
      type: String,
      required: [true, 'Sender name is required'],
      trim: true,
      maxlength: 120,
    },
    senderRole: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Sender role must be one of: guest, staff, admin',
      },
      required: true,
    },
    body: {
      type: String,
      required: [true, 'Message text is required'],
      trim: true,
      minlength: [1, 'Message cannot be empty'],
      maxlength: [2000, 'Message cannot exceed 2000 characters'],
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

messageSchema.index({ conversationId: 1, createdAt: 1 });

export const Message = model<IMessageDocument>('Message', messageSchema);
