import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { arrayUnion, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { db } from '../firebase.config';

export type ExpoPushTokenString = string;

export async function configureNotificationHandler(): Promise<void> {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      // SDK 53 types expect these as well
      shouldShowBanner: true,
      shouldShowList: true,
    } as any),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
}

export async function registerForPushNotificationsAsync(userId: string): Promise<ExpoPushTokenString | null> {
  try {
    // Skip registration inside Expo Go (remote push not supported in SDK 53)
    if ((Constants as any)?.appOwnership === 'expo') {
      console.log('Skipping push token registration in Expo Go');
      return null;
    }
    if (!Device.isDevice) {
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const token = (await Notifications.getExpoPushTokenAsync()).data;

    // Store the token in Firestore under the user document
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, { expoPushTokens: [token] }, { merge: true } as any);
    } else {
      await updateDoc(userRef, { expoPushTokens: arrayUnion(token) });
    }

    return token;
  } catch (e) {
    console.error('Failed to register for push notifications', e);
    return null;
  }
}

export async function sendPushNotifications(tokens: ExpoPushTokenString[], title: string, body: string): Promise<void> {
  if (!tokens || tokens.length === 0) return;
  try {
    const messages = tokens.map(token => ({
      to: token,
      sound: 'default',
      title,
      body,
      data: {},
    }));

    // Chunk messages (Expo supports up to 100 per request)
    const chunkSize = 100;
    for (let i = 0; i < messages.length; i += chunkSize) {
      const chunk = messages.slice(i, i + chunkSize);
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      });
    }
  } catch (e) {
    console.error('Failed to send push notifications', e);
  }
}


