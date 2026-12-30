import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  ApiError,
  getMe,
  login as loginRequest,
  logoutRequest,
  register as registerRequest,
  type LoginPayload,
  type RegisterPayload,
} from '../lib/api';
import {
  AUTH_EXPIRED_EVENT,
  AUTH_STORAGE_KEY,
  clearAuth,
  readAuth,
  writeAuth,
} from '../lib/session';
import type { AuthResponse, StoredAuth, UserSummary } from '../types';

export type AuthStatus = 'checking' | 'authenticated' | 'guest';

interface AuthContextValue {
  status: AuthStatus;
  user: UserSummary | null;
  login: (payload: LoginPayload) => Promise<UserSummary>;
  register: (payload: RegisterPayload) => Promise<UserSummary>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<StoredAuth | null>(() => readAuth());
  const [status, setStatus] = useState<AuthStatus>(() =>
    readAuth() ? 'checking' : 'guest',
  );

  const adopt = useCallback((next: StoredAuth) => {
    writeAuth(next);
    setAuth(next);
    setStatus('authenticated');
  }, []);

  const adoptResponse = useCallback(
    (response: AuthResponse) => {
      adopt({ token: response.access_token, user: response.user });
      return response.user;
    },
    [adopt],
  );

  // 首次加载：用已保存的 token 调 /auth/me 验证登录态
  useEffect(() => {
    const stored = readAuth();
    if (!stored) {
      setStatus('guest');
      return;
    }
    let cancelled = false;
    getMe()
      .then((user) => {
        if (cancelled) return;
        adopt({ token: stored.token, user });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          clearAuth();
          setAuth(null);
          setStatus('guest');
          return;
        }
        // 网络不可用时不贸然清除本地登录态，保留缓存用户供恢复后继续使用
        setStatus('authenticated');
      });
    return () => {
      cancelled = true;
    };
  }, [adopt]);

  // 任意业务请求返回 401，或其它标签页退出登录时，同步本页状态
  useEffect(() => {
    const handleExpired = () => {
      clearAuth();
      setAuth(null);
      setStatus('guest');
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_STORAGE_KEY && event.key !== null) return;
      const next = readAuth();
      setAuth(next);
      setStatus(next ? 'authenticated' : 'guest');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const login = useCallback(
    async (payload: LoginPayload) => adoptResponse(await loginRequest(payload)),
    [adoptResponse],
  );

  const register = useCallback(
    async (payload: RegisterPayload) => adoptResponse(await registerRequest(payload)),
    [adoptResponse],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // 服务端不可达时也要清掉本地凭证，保证仍能退出
    }
    clearAuth();
    setAuth(null);
    setStatus('guest');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: auth?.user ?? null,
      login,
      register,
      logout,
    }),
    [auth?.user, login, logout, register, status],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return context;
}
