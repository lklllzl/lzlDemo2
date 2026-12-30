import { ArrowClockwise, WarningCircle } from '@phosphor-icons/react';

export function Spinner({ size = 18, label = '加载中' }: { size?: number; label?: string }) {
  return (
    <span className="spinner" aria-label={label} role="status">
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.6" />
        <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function FullScreenLoader({ message = '正在确认登录状态…' }: { message?: string }) {
  return (
    <div className="full-loader" role="status" aria-live="polite">
      <span className="full-loader__seal" aria-hidden="true">
        安
      </span>
      <Spinner size={22} label={message} />
      <p>{message}</p>
    </div>
  );
}

export function InlineError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="inline-error" role="alert">
      <WarningCircle size={22} weight="duotone" aria-hidden="true" />
      <div>
        <strong>没有成功加载</strong>
        <p>{message}</p>
      </div>
      {onRetry ? (
        <button type="button" className="button button--small button--outline" onClick={onRetry}>
          <ArrowClockwise size={15} aria-hidden="true" />
          重新加载
        </button>
      ) : null}
    </div>
  );
}
