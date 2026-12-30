import type {
  AdditionalInfo,
  AuthResponse,
  ChatHistory,
  ChatThread,
  InsuranceCategory,
  PlanInterruptPayload,
  Product,
  UserSummary,
} from '../types';
import { AUTH_EXPIRED_EVENT, clearAuth, readAuth } from './session';

const configuredBase = (import.meta.env.VITE_API_BASE as string | undefined)?.trim();
export const API_BASE = configuredBase ? configuredBase.replace(/\/$/, '') : '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions extends RequestInit {
  /** 是否附带登录凭证；登录/注册接口关闭 */
  auth?: boolean;
  /** 收到 401 时是否触发全局退出事件；登录失败不应触发 */
  expireOn401?: boolean;
}

function extractErrorMessage(data: unknown, fallback: string): { message: string; code: string | null } {
  if (!data || typeof data !== 'object') return { message: fallback, code: null };
  const record = data as Record<string, unknown>;
  if (typeof record.message === 'string' && record.message) {
    return {
      message: record.message,
      code: typeof record.code === 'string' ? record.code : null,
    };
  }
  if (typeof record.detail === 'string' && record.detail) {
    return { message: record.detail, code: null };
  }
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const first = record.detail[0] as Record<string, unknown> | undefined;
    if (first && typeof first.msg === 'string') {
      const message = first.msg.replace(/^Value error,\s*/i, '');
      return { message, code: 'VALIDATION_ERROR' };
    }
  }
  return { message: fallback, code: null };
}

async function parseError(response: Response, fallback: string): Promise<ApiError> {
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // 非 JSON 错误响应
  }
  const { message, code } = extractErrorMessage(data, fallback);
  return new ApiError(message, response.status, code);
}

function triggerExpired(): void {
  clearAuth();
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true, expireOn401 = auth, ...init } = options;
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) {
    const stored = readAuth();
    if (stored) {
      headers.set('Authorization', `Bearer ${stored.token}`);
      // 既有业务接口（会话、对话）以 x-user-id 识别用户，保持原接口契约不变
      headers.set('x-user-id', String(stored.user.id));
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('无法连接服务器，请确认后端服务已启动后重试', 0);
  }

  if (!response.ok) {
    if (response.status === 401 && expireOn401) triggerExpired();
    throw await parseError(response, '请求失败，请稍后重试');
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/* ---------------------------- 登录 / 注册 ---------------------------- */

export interface LoginPayload {
  account: string;
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  display_name?: string;
}

export function login(payload: LoginPayload): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
    auth: false,
    expireOn401: false,
  });
}

export function register(payload: RegisterPayload): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
    auth: false,
    expireOn401: false,
  });
}

export function getMe(): Promise<UserSummary> {
  return request<UserSummary>('/auth/me', { expireOn401: false });
}

export function logoutRequest(): Promise<{ message: string }> {
  return request<{ message: string }>('/auth/logout', {
    method: 'POST',
    expireOn401: false,
  });
}

/* ---------------------------- 产品 ---------------------------- */

export function listProducts(
  category?: InsuranceCategory,
  signal?: AbortSignal,
): Promise<Product[]> {
  const query = category ? `?category=${encodeURIComponent(category)}` : '';
  return request<Product[]>(`/products${query}`, { auth: false, signal });
}

/* ---------------------------- 会话 ---------------------------- */

export function listChatThreads(): Promise<ChatThread[]> {
  return request<ChatThread[]>('/chat-threads');
}

export function createChatThread(title = '新咨询'): Promise<ChatThread> {
  return request<ChatThread>('/chat-threads', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function getChatHistory(threadId: string): Promise<ChatHistory> {
  return request<ChatHistory>(`/chat-threads/${encodeURIComponent(threadId)}/messages`);
}

export function renameChatThread(threadId: string, title: string): Promise<ChatThread> {
  return request<ChatThread>(`/chat-threads/${encodeURIComponent(threadId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
}

export function deleteChatThread(threadId: string): Promise<void> {
  return request<void>(`/chat-threads/${encodeURIComponent(threadId)}`, {
    method: 'DELETE',
  });
}

/* ---------------------------- 对话流 ---------------------------- */

export interface StreamHandlers {
  onMessage: (chunk: string) => void;
  onAdditionalInfo?: (raw: unknown) => void;
  /** 后端停在人工确认时回调，例如保存保险方案前需要用户确认 */
  onInterrupt?: (payload: PlanInterruptPayload) => void;
}

/** 用户对人工确认的选择 */
export interface InterruptDecision {
  action: 'approve' | 'reject';
  reject_reason?: string;
}

export async function streamChat(
  threadId: string,
  message: string | null,
  handlers: StreamHandlers,
  signal?: AbortSignal,
  decision?: InterruptDecision,
): Promise<void> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const stored = readAuth();
  if (stored) {
    headers.set('Authorization', `Bearer ${stored.token}`);
    headers.set('x-user-id', String(stored.user.id));
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        thread_id: threadId,
        ...(message ? { message } : {}),
        ...(decision ? { decision } : {}),
      }),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('无法连接服务器，请稍后重试', 0);
  }

  if (!response.ok || !response.body) {
    if (response.status === 401) triggerExpired();
    throw await parseError(response, '消息发送失败，请稍后重试');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? '';
    for (const block of blocks) handleSseBlock(block, handlers);
  }
  buffer += decoder.decode();
  if (buffer.trim()) handleSseBlock(buffer, handlers);
}

function handleSseBlock(block: string, handlers: StreamHandlers): void {
  if (!block.trim() || block.startsWith(':')) return;
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).replace(/^ /, ''));
    }
  }
  if (dataLines.length === 0) return;
  const data = dataLines.join('\n');
  if (event === 'done') return;
  if (event === 'message') {
    handlers.onMessage(unwrapMessageChunk(data));
    return;
  }
  if (event === 'additional_info') {
    try {
      handlers.onAdditionalInfo?.(JSON.parse(data));
    } catch {
      // 忽略无法解析的附加信息，不中断正文流
    }
    return;
  }
  if (event === 'interrupt') {
    try {
      handlers.onInterrupt?.(JSON.parse(data) as PlanInterruptPayload);
    } catch {
      // 忽略无法解析的确认内容
    }
  }
}

function unwrapMessageChunk(data: string): string {
  if (data.startsWith('"') && data.endsWith('"')) {
    try {
      const parsed = JSON.parse(data) as unknown;
      if (typeof parsed === 'string') return parsed;
    } catch {
      // 按原始文本处理
    }
  }
  return data;
}

export type { AdditionalInfo };
