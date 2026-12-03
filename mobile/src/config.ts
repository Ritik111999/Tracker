import { Platform } from 'react-native';

export const APP_NAME = 'GoaSplit';
export const APP_SCHEME = 'goasplit';
export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export const REQUEST_TIMEOUT_MS = 20_000;
export const UPLOAD_TIMEOUT_MS = 60_000;

export const MAX_RECEIPT_MB = 10;
export const MAX_AVATAR_MB = 4;

const developmentHost = Platform.select({
  android: '10.0.2.2',
  ios: '127.0.0.1',
  default: '127.0.0.1',
});

export const API_ORIGIN = `http://${developmentHost}:8000`;
export const API_BASE_URL = `${API_ORIGIN}/api/v1`;

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}
