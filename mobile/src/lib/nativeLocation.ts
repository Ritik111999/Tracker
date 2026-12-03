import type { LngLat } from '@maplibre/maplibre-react-native';
import {
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Vibration,
} from 'react-native';

import { distanceKm } from './offlineMaps';

export interface NativeLocationUpdate {
  latitude: number;
  longitude: number;
  accuracy: number;
  speed: number;
  heading: number;
  timestamp: number;
}

interface GoaSplitLocationNative {
  startForegroundTracking(
    title: string,
    body: string,
    intervalMs: number,
  ): Promise<boolean>;
  stopForegroundTracking(): Promise<boolean>;
  isTrackingRunning(): Promise<boolean>;
  startAlertAlarm(title: string, message: string): Promise<boolean>;
  stopAlertAlarm(): Promise<boolean>;
  isLocationServicesEnabled(): Promise<boolean>;
  openLocationSettings(): Promise<boolean>;
  getCurrentDeviceLocation(): Promise<NativeLocationUpdate | null>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const nativeModule = NativeModules.GoaSplitLocationModule as
  | GoaSplitLocationNative
  | undefined;

const emitter =
  nativeModule && Platform.OS === 'android'
    ? new NativeEventEmitter(nativeModule)
    : null;

export async function requestTrackingPermissions(
  askBackground = false,
): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const fineGranted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: 'Location permission',
      message:
        'Tracker uses GPS to record your trip journey and share your live position with your trip group.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    },
  );

  if (fineGranted !== PermissionsAndroid.RESULTS.GRANTED) {
    return false;
  }

  if (Platform.Version >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    ).catch(() => undefined);
  }

  if (
    askBackground &&
    Platform.Version >= 29 &&
    PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION
  ) {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
    ).catch(() => undefined);
  }

  return true;
}

export async function startNativeForegroundTracking(
  title: string,
  body: string,
  intervalMs = 5000,
): Promise<boolean> {
  if (Platform.OS !== 'android' || !nativeModule) {
    return false;
  }
  try {
    return await nativeModule.startForegroundTracking(title, body, intervalMs);
  } catch {
    return false;
  }
}

export async function stopNativeForegroundTracking(): Promise<void> {
  if (Platform.OS === 'android' || !nativeModule) {
    // noop check handled below
  }
  if (Platform.OS !== 'android' || !nativeModule) {
    return;
  }
  try {
    await nativeModule.stopForegroundTracking();
  } catch {
    // Ignore stop failures
  }
}

export async function isAndroidLocationEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  if (!nativeModule?.isLocationServicesEnabled) {
    return true;
  }
  try {
    return await nativeModule.isLocationServicesEnabled();
  } catch {
    return true;
  }
}

export async function openDeviceLocationSettings(): Promise<void> {
  if (Platform.OS === 'android' && nativeModule?.openLocationSettings) {
    try {
      await nativeModule.openLocationSettings();
    } catch {
      // Ignore settings launch error
    }
  }
}

export async function getReliableDeviceLocation(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  if (Platform.OS === 'android' && nativeModule?.getCurrentDeviceLocation) {
    try {
      const fix = await nativeModule.getCurrentDeviceLocation();
      if (
        fix &&
        Number.isFinite(fix.latitude) &&
        Number.isFinite(fix.longitude) &&
        (fix.latitude !== 0 || fix.longitude !== 0)
      ) {
        return { latitude: fix.latitude, longitude: fix.longitude };
      }
    } catch {
      // Fall through cleanly
    }
  }
  return null;
}

export function subscribeNativeLocationUpdates(
  listener: (update: NativeLocationUpdate) => void,
): () => void {
  if (!emitter) {
    return () => undefined;
  }
  const sub = emitter.addListener('GoaSplitLocationUpdate', event => {
    listener(event as NativeLocationUpdate);
  });
  return () => sub.remove();
}

export async function startNativeAlertAlarm(
  title: string,
  message: string,
): Promise<void> {
  if (Platform.OS === 'android' && nativeModule) {
    try {
      const ok = await nativeModule.startAlertAlarm(title, message);
      if (ok) {
        return;
      }
    } catch {
      // Fallback to RN Vibration below
    }
  }
  Vibration.vibrate([0, 600, 300, 600, 300], true);
}

export async function stopNativeAlertAlarm(): Promise<void> {
  Vibration.cancel();
  if (Platform.OS === 'android' && nativeModule) {
    try {
      await nativeModule.stopAlertAlarm();
    } catch {
      // Ignore
    }
  }
}

export function computeJourneyDistanceMeters(
  points: Array<{ lat: number; lng: number }>,
): number {
  let meters = 0;
  for (let i = 1; i < points.length; i += 1) {
    meters +=
      distanceKm(
        points[i - 1].lat,
        points[i - 1].lng,
        points[i].lat,
        points[i].lng,
      ) * 1000;
  }
  return Math.round(meters);
}

export function formatStopwatch(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function buildCirclePolygon(
  latitude: number,
  longitude: number,
  radiusMeters: number,
  steps = 48,
): LngLat[] {
  const earthRadius = 6371000;
  const latRad = (latitude * Math.PI) / 180;
  const lngRad = (longitude * Math.PI) / 180;
  const angularDist = radiusMeters / earthRadius;
  const coords: LngLat[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const bearing = (2 * Math.PI * i) / steps;
    const pLat = Math.asin(
      Math.sin(latRad) * Math.cos(angularDist) +
        Math.cos(latRad) * Math.sin(angularDist) * Math.cos(bearing),
    );
    const pLng =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDist) * Math.cos(latRad),
        Math.cos(angularDist) - Math.sin(latRad) * Math.sin(pLat),
      );
    coords.push([(pLng * 180) / Math.PI, (pLat * 180) / Math.PI]);
  }
  return coords;
}
