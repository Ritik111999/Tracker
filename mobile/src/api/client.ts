import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosRequestConfig,
  type RawAxiosHeaders,
} from 'axios';

import {
  API_BASE_URL,
  API_ORIGIN,
  REQUEST_TIMEOUT_MS,
  UPLOAD_TIMEOUT_MS,
} from '../config';
import { newUuid } from '../lib/uuid';
import type { ApiErrorBody, DuplicateCandidate, LocalFile } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly errors?: Record<string, string[]>;
  readonly duplicates?: DuplicateCandidate[];
  readonly body?: ApiErrorBody;

  constructor(message: string, status: number, body?: ApiErrorBody) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = body?.code;
    this.errors = body?.errors;
    this.duplicates = body?.duplicates;
    this.body = body;
  }
}

let authToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;
let unauthorizedHandled = false;

export function setAuthToken(token: string | null): void {
  authToken = token;
  unauthorizedHandled = false;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function authHeaders(): Record<string, string> {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

http.interceptors.request.use(config => {
  if (authToken) {
    config.headers.set('Authorization', `Bearer ${authToken}`);
  }

  return config;
});

http.interceptors.response.use(
  response => response,
  (error: AxiosError<ApiErrorBody>) => {
    const status = error.response?.status ?? 0;
    const body = error.response?.data;

    if (status === 401 && authToken && !unauthorizedHandled) {
      unauthorizedHandled = true;
      unauthorizedHandler?.();
    }

    return Promise.reject(new ApiError(errorText(error, body), status, body));
  },
);

function errorText(
  error: AxiosError<ApiErrorBody>,
  body?: ApiErrorBody,
): string {
  const validation = body?.errors
    ? Object.values(body.errors).flat()[0]
    : undefined;

  if (validation) {
    return validation;
  }

  if (statusOf(error) === 0) {
    return 'Cannot reach GoaSplit. Check your connection and try again.';
  }

  if (body?.message) {
    return body.message;
  }

  if (statusOf(error) === 429) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  return error.message || 'Something went wrong. Please try again.';
}

function statusOf(error: AxiosError): number {
  return error.response?.status ?? 0;
}

export type MutationOptions = AxiosRequestConfig & {
  idempotencyKey?: string;
};

function withIdempotency(options?: MutationOptions): AxiosRequestConfig {
  const { idempotencyKey, ...rest } = options ?? {};
  const headers = AxiosHeaders.from(
    rest.headers as RawAxiosHeaders | undefined,
  );
  headers.set('Idempotency-Key', idempotencyKey ?? newUuid());

  return { ...rest, headers };
}

export async function get<T>(
  path: string,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await http.get<T>(path, config);

  return response.data;
}

export async function getResource<T>(
  path: string,
  config?: AxiosRequestConfig,
): Promise<T> {
  const body = await get<{ data: T }>(path, config);

  return body.data;
}

export async function post<T>(
  path: string,
  data?: unknown,
  options?: MutationOptions,
): Promise<T> {
  const response = await http.post<T>(path, data, withIdempotency(options));

  return response.data;
}

export async function postResource<T>(
  path: string,
  data?: unknown,
  options?: MutationOptions,
): Promise<T> {
  const body = await post<{ data: T }>(path, data, options);

  return body.data;
}

export async function patch<T>(
  path: string,
  data?: unknown,
  options?: MutationOptions,
): Promise<T> {
  const response = await http.patch<T>(path, data, withIdempotency(options));

  return response.data;
}

export async function patchResource<T>(
  path: string,
  data?: unknown,
  options?: MutationOptions,
): Promise<T> {
  const body = await patch<{ data: T }>(path, data, options);

  return body.data;
}

export async function put<T>(
  path: string,
  data?: unknown,
  options?: MutationOptions,
): Promise<T> {
  const response = await http.put<T>(path, data, withIdempotency(options));

  return response.data;
}

export async function del<T>(
  path: string,
  options?: MutationOptions,
): Promise<T> {
  const response = await http.delete<T>(path, withIdempotency(options));

  return response.data;
}

export type UploadOptions = MutationOptions & {
  field?: string;
  fields?: Record<string, string | number | boolean | null | undefined>;
  method?: 'post' | 'patch';
};

export async function upload<T>(
  path: string,
  file: LocalFile,
  options: UploadOptions = {},
): Promise<T> {
  const {
    field = 'file',
    fields,
    method = 'post',
    timeout,
    ...rest
  } = options;
  const form = new FormData();

  form.append(
    field,
    {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob,
  );

  Object.entries(fields ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      form.append(key, String(value));
    }
  });

  if (method === 'patch') {
    form.append('_method', 'PATCH');
  }

  const config = withIdempotency({
    timeout: timeout ?? UPLOAD_TIMEOUT_MS,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    ...rest,
  });
  const response = await http.post<T>(path, form, config);

  return response.data;
}

export function unwrap<T>(body: { data: T }): T {
  return body.data;
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function resolveAssetUrl(url?: string | null): string | undefined {
  if (!url) {
    return undefined;
  }

  if (!/^https?:\/\//i.test(url)) {
    return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
  }

  return url.replace(/^https?:\/\/[^/]+/i, API_ORIGIN);
}
