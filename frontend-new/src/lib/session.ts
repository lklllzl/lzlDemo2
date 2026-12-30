import type { StoredAuth } from '../types';

export const AUTH_STORAGE_KEY = 'anxinbao.auth.v1';
export const AUTH_EXPIRED_EVENT = 'anxinbao:auth-expired';

export function readAuth(): StoredAuth | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuth>;
    if (
      typeof parsed.token !== 'string' ||
      !parsed.token ||
      !parsed.user ||
      typeof parsed.user.id !== 'number'
    ) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, user: parsed.user };
  } catch {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export function writeAuth(auth: StoredAuth): void {
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

export function clearAuth(): void {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}
