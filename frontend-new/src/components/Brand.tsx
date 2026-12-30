import { Link } from 'react-router-dom';

interface BrandProps {
  tone?: 'dark' | 'light';
  compact?: boolean;
  to?: string;
}

export function Brand({ tone = 'dark', compact = false, to = '/' }: BrandProps) {
  return (
    <Link
      to={to}
      className={`brand brand--${tone}${compact ? ' brand--compact' : ''}`}
      aria-label="安心保首页"
    >
      <span className="brand__seal" aria-hidden="true">
        安
      </span>
      <span className="brand__type">
        <strong>安心保</strong>
        {compact ? null : <small>ANXINBAO · 保险优选</small>}
      </span>
    </Link>
  );
}
