const API_URL = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api')).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor({ status, code, message, errors }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }

  get fieldErrors() {
    if (!Array.isArray(this.errors)) return {};
    return Object.fromEntries(this.errors.map(({ field, message }) => [field, message]));
  }
}

let onSessionExpired = () => {};

export const setSessionExpiredHandler = (handler) => {
  onSessionExpired = handler;
};

export async function api(path, { method = 'GET', body, query, signal } = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, Array.isArray(value) ? value.join(',') : String(value));
    }
  }
  const search = params.size ? `?${params}` : '';

  let response;
  try {
    response = await fetch(`${API_URL}${path}${search}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the CampusSpace API. Check the backend connection and try again.',
    });
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError({
      status: response.status,
      code: 'INVALID_RESPONSE',
      message: 'The CampusSpace API returned an unreadable response.',
    });
  }

  if (!response.ok || payload?.success === false) {
    const error = new ApiError({
      status: response.status,
      code: payload?.code,
      message: payload?.message || `Request failed with status ${response.status}.`,
      errors: payload?.errors,
    });
    if (response.status === 401 && ['TOKEN_EXPIRED', 'TOKEN_INVALID', 'TOKEN_REVOKED'].includes(error.code)) {
      onSessionExpired();
    }
    throw error;
  }

  return payload;
}
