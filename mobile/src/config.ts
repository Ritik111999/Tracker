import { NativeModules, Platform } from 'react-native';

export const APP_NAME = 'Tracker';
export const APP_SCHEME = 'goasplit';
export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

// Bump general API timeout to 60s so cold starts on free hosting complete cleanly.
export const REQUEST_TIMEOUT_MS = 60_000;
export const UPLOAD_TIMEOUT_MS = 90_000;

export const MAX_RECEIPT_MB = 10;
export const MAX_AVATAR_MB = 4;

// Set your live Render URL here (without trailing slash) before building a release APK,
// e.g. 'https://tracker-api.onrender.com'. Leave empty during local development.
export const PRODUCTION_API_ORIGIN = '';

const scriptUrl =
  (NativeModules?.SourceCode?.scriptURL as string | undefined) ?? '';
const bundleHost = scriptUrl.match(/^https?:\/\/([^/:]+)/i)?.[1];

const developmentHost =
  bundleHost && bundleHost !== 'localhost'
    ? bundleHost
    : Platform.select({
        android: '127.0.0.1',
        ios: '127.0.0.1',
        default: '127.0.0.1',
      });

const configuredProdOrigin = PRODUCTION_API_ORIGIN.trim().replace(/\/+$/, '');

export const API_ORIGIN =
  !__DEV__ && configuredProdOrigin
    ? configuredProdOrigin
    : `http://${developmentHost}:8001`;
export const API_BASE_URL = `${API_ORIGIN}/api/v1`;

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}
