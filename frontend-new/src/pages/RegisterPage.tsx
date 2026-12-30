import {
  ArrowRight,
  Check,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  LockSimple,
  User,
  UserCircle,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';

import { AuthFrame } from '../components/AuthFrame';
import { FullScreenLoader, Spinner } from '../components/Feedback';
import { FormField } from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { ApiError } from '../lib/api';
import {
  passwordStrength,
  safeRedirect,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateUsername,
} from '../lib/validators';

interface FormValues {
  username: string;
  email: string;
  displayName: string;
  password: string;
  confirmPassword: string;
}

type FieldName = keyof FormValues;

const EMPTY_VALUES: FormValues = {
  username: '',
  email: '',
  displayName: '',
  password: '',
  confirmPassword: '',
};

const REQUIREMENTS: Array<{ label: string; test: (value: string) => boolean }> = [
  { label: '8–64 位长度', test: (value) => value.length >= 8 && value.length <= 64 },
  { label: '包含字母', test: (value) => /[A-Za-z]/.test(value) },
  { label: '包含数字', test: (value) => /\d/.test(value) },
  { label: '不含空格', test: (value) => value.length > 0 && !/\s/.test(value) },
];

function validateField(name: FieldName, values: FormValues): string | undefined {
  switch (name) {
    case 'username':
      return validateUsername(values.username) ?? undefined;
    case 'email':
      return validateEmail(values.email) ?? undefined;
    case 'displayName':
      return validateDisplayName(values.displayName) ?? undefined;
    case 'password':
      return validatePassword(values.password) ?? undefined;
    case 'confirmPassword':
      if (!values.confirmPassword) return '请再次输入密码';
      return values.confirmPassword === values.password ? undefined : '两次输入的密码不一致';
  }
}

export function RegisterPage() {
  usePageTitle('注册');
  const { status, register } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const target = safeRedirect(searchParams.get('redirect'), '/');
  const redirectParam = searchParams.get('redirect');

  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submitted = useRef(false);
  const refs = {
    username: useRef<HTMLInputElement | null>(null),
    email: useRef<HTMLInputElement | null>(null),
    displayName: useRef<HTMLInputElement | null>(null),
    password: useRef<HTMLInputElement | null>(null),
    confirmPassword: useRef<HTMLInputElement | null>(null),
  };

  useEffect(() => {
    setFormError(null);
  }, []);

  if (status === 'checking') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to={target} replace />;

  const strength = passwordStrength(values.password);
  const requirementsMet = REQUIREMENTS.filter((item) => item.test(values.password)).length;

  function update(name: FieldName, value: string) {
    const nextValues = { ...values, [name]: value };
    setValues(nextValues);
    if (submitted.current) {
      setErrors((current) => {
        const next = { ...current, [name]: validateField(name, nextValues) };
        if (name === 'password' && nextValues.confirmPassword) {
          next.confirmPassword = validateField('confirmPassword', nextValues);
        }
        return next;
      });
    }
  }

  function handleBlur(name: FieldName) {
    if (!submitted.current) return;
    setErrors((current) => ({ ...current, [name]: validateField(name, values) }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    submitted.current = true;
    setFormError(null);
    const nextErrors: Partial<Record<FieldName, string>> = {};
    (Object.keys(values) as FieldName[]).forEach((name) => {
      const message = validateField(name, values);
      if (message) nextErrors[name] = message;
    });
    setErrors(nextErrors);

    const order: FieldName[] = ['username', 'email', 'displayName', 'password', 'confirmPassword'];
    const firstInvalid = order.find((name) => nextErrors[name]);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        username: values.username.trim().toLowerCase(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        display_name: values.displayName.trim() || undefined,
      });
      notify(`账户已创建，欢迎你，${user.display_name || user.username}`, 'success');
      navigate(target, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'USERNAME_ALREADY_EXISTS') {
          setErrors((current) => ({ ...current, username: error.message }));
          refs.username.current?.focus();
        } else if (error.code === 'EMAIL_ALREADY_EXISTS') {
          setErrors((current) => ({ ...current, email: error.message }));
          refs.email.current?.focus();
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError('注册失败，请稍后重试');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFrame>
      <div className="auth-card__head">
        <p className="eyebrow eyebrow--ink">JOIN ANXINBAO</p>
        <h2>创建安心保账户</h2>
        <p>注册后即可保存咨询记录，随时回来继续你的保障规划。</p>
      </div>

      <form className="auth-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        {formError ? (
          <div className="form-alert" role="alert">
            <span className="form-alert__dot" aria-hidden="true" />
            {formError}
          </div>
        ) : null}

        <div className="form-grid">
          <FormField id="register-username" label="用户名" error={errors.username}>
            <div className="input-wrap">
              <User className="input-wrap__icon" size={18} aria-hidden="true" />
              <input
                ref={refs.username}
                id="register-username"
                name="username"
                className="input"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="如 anxin_2026"
                value={values.username}
                onChange={(event) => update('username', event.target.value)}
                onBlur={() => handleBlur('username')}
                aria-invalid={Boolean(errors.username)}
                aria-describedby={errors.username ? 'register-username-error' : undefined}
                disabled={submitting}
                maxLength={30}
                required
              />
            </div>
          </FormField>

          <FormField
            id="register-display-name"
            label="怎么称呼你"
            optional
            error={errors.displayName}
          >
            <div className="input-wrap">
              <UserCircle className="input-wrap__icon" size={18} aria-hidden="true" />
              <input
                ref={refs.displayName}
                id="register-display-name"
                name="displayName"
                className="input"
                type="text"
                autoComplete="name"
                placeholder="如 林女士"
                value={values.displayName}
                onChange={(event) => update('displayName', event.target.value)}
                onBlur={() => handleBlur('displayName')}
                aria-invalid={Boolean(errors.displayName)}
                aria-describedby={errors.displayName ? 'register-display-name-error' : undefined}
                disabled={submitting}
                maxLength={50}
              />
            </div>
          </FormField>
        </div>

        <FormField
          id="register-email"
          label="邮箱"
          error={errors.email}
          hint="用于找回账户，不会展示给其他人"
        >
          <div className="input-wrap">
            <EnvelopeSimple className="input-wrap__icon" size={18} aria-hidden="true" />
            <input
              ref={refs.email}
              id="register-email"
              name="email"
              className="input"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="name@example.com"
              value={values.email}
              onChange={(event) => update('email', event.target.value)}
              onBlur={() => handleBlur('email')}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? 'register-email-error' : 'register-email-hint'
              }
              disabled={submitting}
              maxLength={160}
              required
            />
          </div>
        </FormField>

        <FormField id="register-password" label="密码" error={errors.password}>
          <div className="input-wrap">
            <LockSimple className="input-wrap__icon" size={18} aria-hidden="true" />
            <input
              ref={refs.password}
              id="register-password"
              name="password"
              className="input input--with-action"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="至少 8 位，包含字母和数字"
              value={values.password}
              onChange={(event) => update('password', event.target.value)}
              onBlur={() => handleBlur('password')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? 'register-password-error' : 'register-password-strength'
              }
              disabled={submitting}
              maxLength={64}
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
          <div className="password-meter" id="register-password-strength">
            <div
              className={`password-meter__bars strength-${strength.score}`}
              aria-hidden="true"
            >
              {[1, 2, 3, 4].map((step) => (
                <span key={step} />
              ))}
            </div>
            <span className="password-meter__label">
              {values.password ? `密码强度：${strength.label}` : '用一条不容易被猜到的密码'}
            </span>
          </div>
          <ul className="password-rules" aria-label="密码要求">
            {REQUIREMENTS.map((item) => {
              const met = item.test(values.password);
              return (
                <li key={item.label} className={met ? 'is-met' : ''}>
                  <Check size={13} weight="bold" aria-hidden="true" />
                  {item.label}
                </li>
              );
            })}
          </ul>
          <span className="sr-only" aria-live="polite">
            已满足 {requirementsMet} / {REQUIREMENTS.length} 项密码要求
          </span>
        </FormField>

        <FormField
          id="register-confirm-password"
          label="确认密码"
          error={errors.confirmPassword}
        >
          <div className="input-wrap">
            <LockSimple className="input-wrap__icon" size={18} aria-hidden="true" />
            <input
              ref={refs.confirmPassword}
              id="register-confirm-password"
              name="confirmPassword"
              className="input"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="再输入一次上面的密码"
              value={values.confirmPassword}
              onChange={(event) => update('confirmPassword', event.target.value)}
              onBlur={() => handleBlur('confirmPassword')}
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? 'register-confirm-password-error' : undefined
              }
              disabled={submitting}
              maxLength={64}
              required
            />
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
              <Spinner size={18} label="正在创建账户" />
              正在创建账户…
            </>
          ) : (
            <>
              注册并开始规划
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="auth-switch">
        已经有账户？
        <Link to={`/login${redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : ''}`}>
          直接登录
          <ArrowRight size={14} weight="bold" aria-hidden="true" />
        </Link>
      </p>
    </AuthFrame>
  );
}
