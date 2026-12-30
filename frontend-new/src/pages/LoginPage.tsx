import {
  ArrowRight,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  LockSimple,
  User,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { AuthFrame } from '../components/AuthFrame';
import { FullScreenLoader, Spinner } from '../components/Feedback';
import { FormField } from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { ApiError } from '../lib/api';
import { safeRedirect } from '../lib/validators';

interface FormValues {
  account: string;
  password: string;
}

interface FormErrors {
  account?: string;
  password?: string;
}

export function LoginPage() {
  usePageTitle('登录');
  const { status, login } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const target = safeRedirect(searchParams.get('redirect'), '/');
  const redirectParam = searchParams.get('redirect');

  const [values, setValues] = useState<FormValues>({ account: '', password: '' });
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submitted = useRef(false);
  const accountRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFormError(null);
  }, [location.key]);

  if (status === 'checking') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to={target} replace />;

  function validate(): FormErrors {
    const next: FormErrors = {};
    if (!values.account.trim()) next.account = '请输入用户名或邮箱';
    if (!values.password) next.password = '请输入密码';
    return next;
  }

  function validateField(name: keyof FormValues): string | undefined {
    if (name === 'account') return values.account.trim() ? undefined : '请输入用户名或邮箱';
    return values.password ? undefined : '请输入密码';
  }

  function update(name: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    if (submitted.current && errors[name]) {
      setErrors((current) => ({ ...current, [name]: undefined }));
    }
  }

  function handleBlur(name: keyof FormValues) {
    if (!submitted.current) return;
    setErrors((current) => ({ ...current, [name]: validateField(name) }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    submitted.current = true;
    const nextErrors = validate();
    setErrors(nextErrors);
    setFormError(null);
    if (nextErrors.account) {
      accountRef.current?.focus();
      return;
    }
    if (nextErrors.password) {
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({
        account: values.account.trim(),
        password: values.password,
      });
      notify(`欢迎回来，${user.display_name || user.username}`, 'success');
      navigate(target, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError('登录失败，请稍后重试');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFrame>
      <div className="auth-card__head">
        <p className="eyebrow eyebrow--ink">WELCOME BACK</p>
        <h2>欢迎回来</h2>
        <p>登录后继续你的保障规划，咨询记录都在这里。</p>
      </div>

      <form className="auth-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        {formError ? (
          <div className="form-alert" role="alert">
            <span className="form-alert__dot" aria-hidden="true" />
            {formError}
          </div>
        ) : null}

        <FormField id="login-account" label="用户名或邮箱" error={errors.account}>
          <div className="input-wrap">
            <User className="input-wrap__icon" size={18} aria-hidden="true" />
            <input
              ref={accountRef}
              id="login-account"
              name="account"
              className="input"
              type="text"
              inputMode="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="输入用户名或邮箱"
              value={values.account}
              onChange={(event) => update('account', event.target.value)}
              onBlur={() => handleBlur('account')}
              aria-invalid={Boolean(errors.account)}
              aria-describedby={errors.account ? 'login-account-error' : undefined}
              disabled={submitting}
              required
            />
          </div>
        </FormField>

        <FormField id="login-password" label="密码" error={errors.password}>
          <div className="input-wrap">
            <LockSimple className="input-wrap__icon" size={18} aria-hidden="true" />
            <input
              ref={passwordRef}
              id="login-password"
              name="password"
              className="input input--with-action"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="输入密码"
              value={values.password}
              onChange={(event) => update('password', event.target.value)}
              onBlur={() => handleBlur('password')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              disabled={submitting}
              required
            />
            <button
              type="button"
              className="input-action"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
              aria-pressed={showPassword}
              tabIndex={-1}
            >
              {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </FormField>

        <button
          type="submit"
          className="button button--pine button--large auth-submit"
          disabled={submitting}
          aria-busy={submitting}
        >
          {submitting ? (
            <>
              <Spinner size={18} label="正在登录" />
              正在登录…
            </>
          ) : (
            <>
              登录
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="auth-switch">
        还没有账户？
        <Link to={`/register${redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : ''}`}>
          立即注册
          <ArrowRight size={14} weight="bold" aria-hidden="true" />
        </Link>
      </p>
      <p className="auth-note">
        <EnvelopeSimple size={15} aria-hidden="true" />
        忘记密码？请联系平台管理员协助重置。
      </p>
    </AuthFrame>
  );
}
