import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from '../errors/AppError.js';
import { emitToStaff, emitToUser } from '../socket/socketServer.js';
import { sendPushToRoles, sendPushToUser } from '../services/pushService.js';

export const getConversations = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    if (req.user.role === 'guest') {
      const conversations = await Conversation.find({
        guestId: new Types.ObjectId(req.user.id),
      })
        .populate('guestId', 'name email role')
        .sort({ lastMessageAt: -1 });

      const totalUnreadCount = conversations.reduce((sum, c) => sum + c.guestUnreadCount, 0);

      res.status(200).json({
        success: true,
        data: conversations,
        totalUnreadCount,
      });
      return;
    }

    const filter: Record<string, unknown> = {};
    if (typeof req.query.search === 'string' && req.query.search.trim().length > 0) {
      const term = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(term, 'i');
      const matchedGuests = await User.find({
        role: 'guest',
        $or: [{ name: regex }, { email: regex }],
      }).select('_id');
      filter['guestId'] = { $in: matchedGuests.map((g) => g._id) };
    }

    const conversations = await Conversation.find(filter)
      .populate('guestId', 'name email role')
      .sort({ lastMessageAt: -1 });

    const totalUnreadCount = conversations.reduce((sum, c) => sum + c.staffUnreadCount, 0);

    res.status(200).json({
      success: true,
      data: conversations,
      totalUnreadCount,
    });
  } catch (error) {
    next(error);
  }
};

export const getConversationMessages = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { conversationId } = req.params;
    if (!conversationId || !Types.ObjectId.isValid(conversationId)) {
      throw new BadRequestError('Invalid conversation ID format');
    }

    const conversation = await Conversation.findById(conversationId).populate(
      'guestId',
      'name email role'
    );
    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    const guestObj = conversation.guestId as unknown as { _id?: Types.ObjectId } | Types.ObjectId;
    const ownerId =
      guestObj && typeof guestObj === 'object' && '_id' in guestObj && guestObj._id
        ? guestObj._id.toString()
        : conversation.guestId.toString();

    if (req.user.role === 'guest' && ownerId !== req.user.id) {
      throw new ForbiddenError('You are not authorized to access this conversation');
    }

    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit as string, 10) || 100));
    const messages = await Message.find({ conversationId: conversation._id })
      .sort({ createdAt: 1 })
      .limit(limit);

    res.status(200).json({
      success: true,
      data: {
        conversation,
        messages,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const sendMessage = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { conversationId, guestId, body } = req.body as {
      conversationId?: string;
      guestId?: string;
      body?: string;
    };

    const trimmedBody = typeof body === 'string' ? body.trim() : '';
    if (!trimmedBody) {
      throw new BadRequestError('Message body is required');
    }
    if (trimmedBody.length > 2000) {
      throw new BadRequestError('Message cannot exceed 2000 characters');
    }

    let conversation;

    if (req.user.role === 'guest') {
      if (conversationId) {
        if (!Types.ObjectId.isValid(conversationId)) {
          throw new BadRequestError('Invalid conversation ID format');
        }
        const target = await Conversation.findById(conversationId);
        if (target && target.guestId.toString() !== req.user.id) {
          throw new ForbiddenError('You are not authorized to message another guest conversation');
        }
      }

      conversation = await Conversation.findOneAndUpdate(
        { guestId: new Types.ObjectId(req.user.id) },
        { $setOnInsert: { guestId: new Types.ObjectId(req.user.id) } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    } else {
      if (conversationId) {
        if (!Types.ObjectId.isValid(conversationId)) {
          throw new BadRequestError('Invalid conversation ID format');
        }
        conversation = await Conversation.findById(conversationId);
        if (!conversation) {
          throw new NotFoundError('Conversation not found');
        }
      } else if (guestId) {
        if (!Types.ObjectId.isValid(guestId)) {
          throw new BadRequestError('Invalid guest ID format');
        }
        const guestUser = await User.findById(guestId);
        if (!guestUser || guestUser.role !== 'guest') {
          throw new NotFoundError('Target guest user not found');
        }
        conversation = await Conversation.findOneAndUpdate(
          { guestId: guestUser._id },
          { $setOnInsert: { guestId: guestUser._id } },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
      } else {
        throw new BadRequestError('conversationId or guestId is required for staff replies');
      }
    }

    const message = await Message.create({
      conversationId: conversation._id,
      senderId: new Types.ObjectId(req.user.id),
      senderName: req.user.name,
      senderRole: req.user.role,
      body: trimmedBody,
    });

    const isFromGuest = req.user.role === 'guest';
    const updatedConversation = await Conversation.findByIdAndUpdate(
      conversation._id,
      {
        $set: {
          lastMessage: trimmedBody.slice(0, 500),
          lastMessageSenderRole: req.user.role,
          lastMessageAt: message.createdAt,
        },
        $inc: isFromGuest ? { staffUnreadCount: 1 } : { guestUnreadCount: 1 },
      },
      { new: true }
    ).populate('guestId', 'name email role');

    const targetGuestId = conversation.guestId.toString();

    const messagePayload = {
      conversation: updatedConversation,
      message,
    };

    emitToUser(targetGuestId, 'message:new', messagePayload);
    emitToStaff('message:new', messagePayload);

    if (isFromGuest) {
      emitToStaff('notification:new', {
        title: `New Message from ${req.user.name}`,
        body: trimmedBody.slice(0, 120),
        url: '/messages',
        type: 'message',
      });

      void sendPushToRoles(['staff', 'admin'], {
        title: `New Message from ${req.user.name}`,
        body: trimmedBody.slice(0, 120),
        url: '/messages',
        tag: `msg-${conversation._id.toString()}`,
      }).catch((err) => {
        console.warn('[Push] Failed to dispatch staff message alert:', err);
      });
    } else {
      emitToUser(targetGuestId, 'notification:new', {
        title: 'Front Desk Reply',
        body: trimmedBody.slice(0, 120),
        url: '/messages',
        type: 'message',
      });

      void sendPushToUser(targetGuestId, {
        title: 'Hotel Front Desk Reply',
        body: trimmedBody.slice(0, 120),
        url: '/messages',
        tag: `msg-${conversation._id.toString()}`,
      }).catch((err) => {
        console.warn('[Push] Failed to dispatch guest message alert:', err);
      });
    }

    res.status(201).json({
      success: true,
      data: {
        conversation: updatedConversation,
        message,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const markConversationRead = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { conversationId } = req.params;
    if (!conversationId || !Types.ObjectId.isValid(conversationId)) {
      throw new BadRequestError('Invalid conversation ID format');
    }

    const existing = await Conversation.findById(conversationId);
    if (!existing) {
      throw new NotFoundError('Conversation not found');
    }

    const targetGuestId = existing.guestId.toString();
    if (req.user.role === 'guest' && targetGuestId !== req.user.id) {
      throw new ForbiddenError('You are not authorized to update this conversation');
    }

    const updateField =
      req.user.role === 'guest' ? { guestUnreadCount: 0 } : { staffUnreadCount: 0 };

    const updated = await Conversation.findByIdAndUpdate(
      conversationId,
      { $set: updateField },
      { new: true }
    ).populate('guestId', 'name email role');

    emitToUser(targetGuestId, 'conversation:updated', updated);
    emitToStaff('conversation:updated', updated);

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const getUnreadCount = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    if (req.user.role === 'guest') {
      const convo = await Conversation.findOne({
        guestId: new Types.ObjectId(req.user.id),
      }).select('guestUnreadCount');

      res.status(200).json({
        success: true,
        data: { unreadCount: convo?.guestUnreadCount || 0 },
      });
      return;
    }

    const conversations = await Conversation.find({}).select('staffUnreadCount');
    const unreadCount = conversations.reduce((sum, c) => sum + c.staffUnreadCount, 0);

    res.status(200).json({
      success: true,
      data: { unreadCount },
    });
  } catch (error) {
    next(error);
  }
};
