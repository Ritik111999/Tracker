import axios, {AxiosError, AxiosRequestConfig, AxiosResponse} from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL_KEY = 'goasplit.apiBase';
const DEFAULT_BASE_URL = 'http://10.0.2.2:8000/api/v1';

let authToken: string | null = null;
let baseUrl = DEFAULT_BASE_URL;
let unauthorizedHandler: (() => void) | null = null;

export const api = axios.create({
  timeout: 30000,
  headers: {Accept: 'application/json'},
});

export async function initApi(): Promise<string> {
  const saved = await AsyncStorage.getItem(BASE_URL_KEY);
  if (saved && saved.startsWith('http')) {
    baseUrl = saved.replace(/\/$/, '');
  }
  api.defaults.baseURL = baseUrl;
  return baseUrl;
}

export function getApiBaseUrl(): string {
  return baseUrl;
}

export function setApiBaseUrl(next: string): void {
  const clean = next.trim().replace(/\/$/, '');
  if (!clean) {
    return;
  }
  baseUrl = clean;
  api.defaults.baseURL = clean;
  AsyncStorage.setItem(BASE_URL_KEY, clean).catch(() => undefined);
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

api.interceptors.request.use(config => {
  if (authToken) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  return config;
});

api.interceptors.response.use(
  response => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && authToken) {
      unauthorizedHandler?.();
    }
    return Promise.reject(error);
  },
);

export interface ApiValidationError {
  message?: string;
  code?: string;
  errors?: Record<string, string[]>;
  duplicates?: Array<Record<string, unknown>>;
}

export function errorPayload(error: unknown): ApiValidationError {
  const axiosError = error as AxiosError<ApiValidationError>;
  if (axiosError?.response?.data && typeof axiosError.response.data === 'object') {
    return axiosError.response.data;
  }
  if (axiosError?.code === 'ECONNABORTED') {
    return {message: 'The request timed out. Check your connection and retry.'};
  }
  if ((error as Error)?.message) {
    return {message: (error as Error).message};
  }
  return {message: 'Something went wrong. Please try again.'};
}

export function errorMessage(error: unknown): string {
  const payload = errorPayload(error);
  if (payload.errors) {
    const first = Object.values(payload.errors)[0];
    if (first?.length) {
      return first[0];
    }
  }
  return payload.message ?? 'Something went wrong. Please try again.';
}

export function errorFieldMap(error: unknown): Record<string, string> {
  const payload = errorPayload(error);
  const map: Record<string, string> = {};
  if (payload.errors) {
    for (const [key, messages] of Object.entries(payload.errors)) {
      if (messages.length) {
        map[key] = messages[0];
      }
    }
  }
  return map;
}

export function isDuplicateError(error: unknown): boolean {
  const axiosError = error as AxiosError<ApiValidationError>;
  return axiosError?.response?.status === 409 && errorPayload(error).code === 'duplicate_expense';
}

export function isNetworkError(error: unknown): boolean {
  const axiosError = error as AxiosError;
  return !axiosError?.response;
}

export function isConflictError(error: unknown): boolean {
  const axiosError = error as AxiosError<ApiValidationError>;
  return axiosError?.response?.status === 409;
}

export function unwrapData<T>(response: AxiosResponse<{data: T}>): T {
  return response.data.data;
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) {
    try {
      const url = new URL(path);
      return `${baseUrl}${url.pathname.replace(/^\/api\/v1/, '')}`;
    } catch {
      return path;
    }
  }
  if (path.startsWith('/')) {
    const origin = baseUrl.replace(/\/api\/v1\/?$/, '');
    return `${origin}${path}`;
  }
  return `${baseUrl}/${path}`;
}

export function authHeaders(): Record<string, string> {
  return authToken ? {Authorization: `Bearer ${authToken}`} : {};
}

export type RequestOptions = AxiosRequestConfig;
