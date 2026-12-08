import { Document, Schema, Types, model } from 'mongoose';

export interface IReview {
  reservationId: Types.ObjectId;
  guestId: Types.ObjectId;
  roomTypeId: Types.ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IReviewDocument extends IReview, Document<Types.ObjectId> {}

const reviewSchema = new Schema<IReviewDocument>(
  {
    reservationId: {
      type: Schema.Types.ObjectId,
      ref: 'Reservation',
      required: [true, 'Reservation reference is required'],
      unique: true,
    },
    guestId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Guest reference is required'],
      index: true,
    },
    roomTypeId: {
      type: Schema.Types.ObjectId,
      ref: 'RoomType',
      required: [true, 'Room type reference is required'],
      index: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Rating must be a whole number between 1 and 5',
      },
    },
    comment: {
      type: String,
      default: '',
      trim: true,
      maxlength: [600, 'Review comment cannot exceed 600 characters'],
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

reviewSchema.index({ roomTypeId: 1, createdAt: -1 });

export const Review = model<IReviewDocument>('Review', reviewSchema);
