import { setVapidDetails, sendNotification } from 'web-push';
import { Types } from 'mongoose';
import { config } from '../config/env.js';
import {
  IPushSubscriptionDocument,
  PushSubscription,
} from '../models/PushSubscription.js';
import { UserRole } from '../types/user.types.js';

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

let vapidInitialized = false;

export const isPushConfigured = (): boolean => {
  return Boolean(config.vapidPublicKey && config.vapidPrivateKey);
};

const ensureVapidInitialized = (): boolean => {
  if (!isPushConfigured()) {
    return false;
  }

  if (!vapidInitialized) {
    try {
      setVapidDetails(
        config.vapidSubject,
        config.vapidPublicKey,
        config.vapidPrivateKey
      );
      vapidInitialized = true;
    } catch (error) {
      console.warn('[Push] Failed to initialize VAPID details:', error);
      return false;
    }
  }

  return true;
};

const sendToSubscriptions = async (
  subscriptions: IPushSubscriptionDocument[],
  payload: PushNotificationPayload
): Promise<{ sent: number; removed: number }> => {
  if (!ensureVapidInitialized() || subscriptions.length === 0) {
    return { sent: 0, removed: 0 };
  }

  const serializedPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/',
    tag: payload.tag || 'mentor-merlin-hotel',
  });

  const staleEndpoints: string[] = [];
  let sent = 0;

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.keys.p256dh,
            auth: sub.keys.auth,
          },
        },
        serializedPayload
      )
    )
  );

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      sent += 1;
      return;
    }

    const err = result.reason as { statusCode?: number; message?: string };
    const sub = subscriptions[index];
    const isPermanentKeyError =
      typeof err?.message === 'string' &&
      (err.message.includes('65 bytes') || err.message.includes('auth key'));
    if (sub && (err?.statusCode === 404 || err?.statusCode === 410 || isPermanentKeyError)) {
      staleEndpoints.push(sub.endpoint);
    } else {
      console.warn('[Push] Delivery failed:', err?.statusCode || err?.message || err);
    }
  });

  if (staleEndpoints.length > 0) {
    await PushSubscription.deleteMany({ endpoint: { $in: staleEndpoints } });
  }

  return { sent, removed: staleEndpoints.length };
};

/**
 * Sends a Web Push notification to all active browser subscriptions for a specific user.
 * Designed to be non-blocking so push failures never interrupt booking transactions.
 */
export const sendPushToUser = async (
  userId: string | Types.ObjectId,
  payload: PushNotificationPayload
): Promise<{ sent: number; removed: number }> => {
  if (!ensureVapidInitialized()) {
    return { sent: 0, removed: 0 };
  }

  const objectId = typeof userId === 'string' ? new Types.ObjectId(userId) : userId;
  const subscriptions = await PushSubscription.find({ userId: objectId });
  return sendToSubscriptions(subscriptions, payload);
};

/**
 * Broadcasts a Web Push notification to all subscribed users holding any of the given roles.
 */
export const sendPushToRoles = async (
  roles: readonly UserRole[],
  payload: PushNotificationPayload
): Promise<{ sent: number; removed: number }> => {
  if (!ensureVapidInitialized() || roles.length === 0) {
    return { sent: 0, removed: 0 };
  }

  const subscriptions = await PushSubscription.find({ role: { $in: roles } });
  return sendToSubscriptions(subscriptions, payload);
};
