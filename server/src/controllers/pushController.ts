import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { config } from '../config/env.js';
import { BadRequestError, UnauthorizedError } from '../errors/AppError.js';
import { PushSubscription } from '../models/PushSubscription.js';
import { isPushConfigured, sendPushToUser } from '../services/pushService.js';

const BASE64_PATTERN = /^[A-Za-z0-9+/_-]+={0,2}$/;

const decodeBase64Length = (value: string): number => {
  if (!BASE64_PATTERN.test(value)) {
    return -1;
  }
  return Buffer.from(value, 'base64url').length;
};

export const getVapidPublicKey = (
  _req: Request,
  res: Response
): void => {
  res.status(200).json({
    success: true,
    enabled: isPushConfigured(),
    publicKey: config.vapidPublicKey || null,
  });
};

export const subscribePush = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required to subscribe to push notifications');
    }

    const { endpoint, keys } = req.body as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
    };

    const trimmedEndpoint = typeof endpoint === 'string' ? endpoint.trim() : '';
    if (!trimmedEndpoint) {
      throw new BadRequestError('Push subscription endpoint is required');
    }

    let parsedEndpoint: URL;
    try {
      parsedEndpoint = new URL(trimmedEndpoint);
    } catch {
      throw new BadRequestError('Push subscription endpoint must be a valid URL');
    }
    if (parsedEndpoint.protocol !== 'https:') {
      throw new BadRequestError('Push subscription endpoint must use HTTPS');
    }

    const p256dh = typeof keys?.p256dh === 'string' ? keys.p256dh.trim() : '';
    const auth = typeof keys?.auth === 'string' ? keys.auth.trim() : '';
    if (!p256dh || !auth) {
      throw new BadRequestError('Push subscription keys (p256dh and auth) are required');
    }
    if (decodeBase64Length(p256dh) !== 65) {
      throw new BadRequestError('Invalid push subscription p256dh key: must decode to 65 bytes');
    }
    if (decodeBase64Length(auth) < 16) {
      throw new BadRequestError('Invalid push subscription auth key: must decode to at least 16 bytes');
    }

    const userAgentHeader = req.headers['user-agent'];
    const userAgent = typeof userAgentHeader === 'string' ? userAgentHeader.slice(0, 300) : undefined;

    const subscription = await PushSubscription.findOneAndUpdate(
      { endpoint: trimmedEndpoint },
      {
        $set: {
          userId: new Types.ObjectId(req.user.id),
          role: req.user.role,
          endpoint: trimmedEndpoint,
          keys: {
            p256dh,
            auth,
          },
          userAgent,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    );

    res.status(201).json({
      success: true,
      message: 'Push notifications enabled for this device',
      data: subscription,
    });
  } catch (error) {
    next(error);
  }
};

export const unsubscribePush = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    const { endpoint } = req.body as { endpoint?: string };

    const trimmedEndpoint = typeof endpoint === 'string' ? endpoint.trim() : '';
    if (!trimmedEndpoint) {
      throw new BadRequestError('Push subscription endpoint is required');
    }

    await PushSubscription.deleteOne({
      endpoint: trimmedEndpoint,
      userId: new Types.ObjectId(req.user.id),
    });

    res.status(200).json({
      success: true,
      message: 'Push notifications disabled for this device',
    });
  } catch (error) {
    next(error);
  }
};

export const sendTestNotification = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    if (!isPushConfigured()) {
      throw new BadRequestError('Web Push VAPID keys are not configured on the server');
    }

    const targetUrl =
      req.user.role === 'admin'
        ? '/admin/dashboard'
        : req.user.role === 'staff'
        ? '/staff/dashboard'
        : req.user.role === 'housekeeper'
        ? '/housekeeping'
        : '/my-reservations';

    const result = await sendPushToUser(req.user.id, {
      title: 'Mentor Merlin Hotel',
      body: `Test notification for ${req.user.name} (${req.user.role}). Web Push is working!`,
      url: targetUrl,
      tag: 'push-test',
    });

    res.status(200).json({
      success: true,
      message:
        result.sent > 0
          ? 'Test push notification sent'
          : 'No active push subscription found for your account on this device',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
