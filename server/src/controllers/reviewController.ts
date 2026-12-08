import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { Review } from '../models/Review.js';
import { Reservation } from '../models/Reservation.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../errors/AppError.js';

export const getReviewSummary = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const aggregated = await Review.aggregate<{
      _id: Types.ObjectId;
      averageRating: number;
      reviewCount: number;
    }>([
      {
        $group: {
          _id: '$roomTypeId',
          averageRating: { $avg: '$rating' },
          reviewCount: { $sum: 1 },
        },
      },
    ]);

    const summary: Record<string, { averageRating: number; reviewCount: number }> = {};
    for (const row of aggregated) {
      summary[row._id.toString()] = {
        averageRating: Math.round(row.averageRating * 10) / 10,
        reviewCount: row.reviewCount,
      };
    }

    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};

export const getRoomReviews = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { roomTypeId } = req.params;
    if (!roomTypeId || !Types.ObjectId.isValid(roomTypeId)) {
      throw new BadRequestError('Invalid room type ID format');
    }

    const roomObjectId = new Types.ObjectId(roomTypeId);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 20));

    const [reviews, stats] = await Promise.all([
      Review.find({ roomTypeId: roomObjectId })
        .populate('guestId', 'name')
        .sort({ createdAt: -1 })
        .limit(limit),
      Review.aggregate<{ averageRating: number; reviewCount: number }>([
        { $match: { roomTypeId: roomObjectId } },
        {
          $group: {
            _id: '$roomTypeId',
            averageRating: { $avg: '$rating' },
            reviewCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const summary = stats[0]
      ? {
          averageRating: Math.round(stats[0].averageRating * 10) / 10,
          reviewCount: stats[0].reviewCount,
        }
      : { averageRating: 0, reviewCount: 0 };

    res.status(200).json({
      success: true,
      data: {
        summary,
        reviews,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMyReviews = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const reviews = await Review.find({ guestId: new Types.ObjectId(req.user.id) }).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      data: reviews,
    });
  } catch (error) {
    next(error);
  }
};

export const createReview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required to submit a review');
    }

    const { reservationId, rating, comment } = req.body as {
      reservationId?: unknown;
      rating?: unknown;
      comment?: unknown;
    };

    if (typeof reservationId !== 'string' || !Types.ObjectId.isValid(reservationId)) {
      throw new BadRequestError('Valid reservationId is required');
    }

    const numericRating = typeof rating === 'number' ? rating : Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      throw new BadRequestError('Rating must be a whole number between 1 and 5');
    }

    const trimmedComment = typeof comment === 'string' ? comment.trim() : '';
    if (trimmedComment.length > 600) {
      throw new BadRequestError('Review comment cannot exceed 600 characters');
    }

    const reservation = await Reservation.findById(reservationId);
    if (!reservation) {
      throw new NotFoundError('Reservation not found');
    }

    if (reservation.guestId.toString() !== req.user.id) {
      throw new ForbiddenError('You can only review your own reservations');
    }

    if (reservation.status !== 'Checked-out') {
      throw new BadRequestError('Only completed (Checked-out) reservations can be reviewed');
    }

    const existing = await Review.findOne({ reservationId: reservation._id });
    if (existing) {
      throw new ConflictError('A review has already been submitted for this reservation');
    }

    const review = await Review.create({
      reservationId: reservation._id,
      guestId: new Types.ObjectId(req.user.id),
      roomTypeId: reservation.roomTypeId,
      rating: numericRating,
      comment: trimmedComment,
    });

    const populated = await review.populate('guestId', 'name');

    res.status(201).json({
      success: true,
      message: 'Thank you for your review!',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};
