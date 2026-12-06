import { api, request } from '../services/api.js';

const SW_PATH = '/sw.js';
let pendingDisablePromise: Promise<void> | null = null;

interface VapidKeyResponse {
  success: boolean;
  enabled: boolean;
  publicKey: string | null;
}

interface TestPushResponse {
  success: boolean;
  message: string;
  data?: {
    sent: number;
    removed: number;
  };
}

const urlBase64ToUint8Array = (base64String: string): Uint8Array<ArrayBuffer> => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
};

export const isPushSupported = (): boolean => {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
};

export const getCurrentPushSubscription = async (): Promise<PushSubscription | null> => {
  if (!isPushSupported()) {
    return null;
  }

  const registration = await navigator.serviceWorker.getRegistration(SW_PATH);
  if (!registration) {
    return null;
  }

  return registration.pushManager.getSubscription();
};

const sendSubscriptionToServer = async (subscription: PushSubscription): Promise<void> => {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('Browser returned an incomplete push subscription');
  }

  await api.post('/push/subscribe', {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
  });
};

export const enablePushNotifications = async (): Promise<PushSubscription> => {
  if (pendingDisablePromise) {
    await pendingDisablePromise;
  }
  if (!isPushSupported()) {
    throw new Error('Push notifications are not supported by this browser');
  }

  if (Notification.permission === 'denied') {
    throw new Error('Notifications are blocked in your browser settings. Please allow them for this site.');
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted');
  }

  const keyRes = await api.get<VapidKeyResponse>('/push/vapid-public-key');
  if (!keyRes.enabled || !keyRes.publicKey) {
    throw new Error('Push notifications are not configured on the server');
  }

  await navigator.serviceWorker.register(SW_PATH);
  const registration = await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey),
    });
  }

  await sendSubscriptionToServer(subscription);
  return subscription;
};

export const disablePushNotifications = async (explicitToken?: string): Promise<void> => {
  const run = async (): Promise<void> => {
    const subscription = await getCurrentPushSubscription();
    if (!subscription) {
      return;
    }

    try {
      if (explicitToken) {
        await request('/push/unsubscribe', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${explicitToken}`,
          },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
      } else {
        await api.post('/push/unsubscribe', { endpoint: subscription.endpoint });
      }
    } catch {
      // Proceed with browser unsubscribe even if backend cleanup fails
    }

    await subscription.unsubscribe();
  };

  pendingDisablePromise = run().finally(() => {
    pendingDisablePromise = null;
  });
  return pendingDisablePromise;
};

export const syncExistingPushSubscription = async (): Promise<void> => {
  if (pendingDisablePromise) {
    await pendingDisablePromise;
  }
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return;
  }

  const subscription = await getCurrentPushSubscription();
  if (!subscription) {
    return;
  }

  await sendSubscriptionToServer(subscription);
};

export const sendTestPushNotification = async (): Promise<TestPushResponse> => {
  return api.post<TestPushResponse>('/push/test');
};
