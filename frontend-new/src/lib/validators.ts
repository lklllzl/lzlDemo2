export const USERNAME_PATTERN = /^[a-z\u4e00-\u9fff][a-z0-9_\u4e00-\u9fff]{2,29}$/;
export const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validateUsername(value: string): string | null {
  const username = normalizeUsername(value);
  if (!username) return '请输入用户名';
  if (!USERNAME_PATTERN.test(username)) {
    return '用户名需为 3–30 位字母、数字、下划线或中文，且以字母或中文开头';
  }
  return null;
}

export function validateEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (!email) return '请输入邮箱';
  if (email.length > 160 || !EMAIL_PATTERN.test(email)) return '请输入有效的邮箱地址';
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return '请输入密码';
  if (value.length < 8 || value.length > 64) return '密码长度需为 8–64 位';
  if (/\s/.test(value)) return '密码不能包含空格';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return '密码需同时包含字母和数字';
  return null;
}

export function validateDisplayName(value: string): string | null {
  if (value.trim().length > 50) return '称呼最多 50 个字';
  return null;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
}

export function passwordStrength(value: string): PasswordStrength {
  if (!value) return { score: 0, label: '' };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  const bounded = Math.min(score, 4) as 0 | 1 | 2 | 3 | 4;
  const labels = ['', '偏弱', '一般', '良好', '很强'];
  return { score: bounded, label: labels[bounded] };
}

/** 只允许站内路径，避免 open redirect */
export function safeRedirect(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return raw;
}
