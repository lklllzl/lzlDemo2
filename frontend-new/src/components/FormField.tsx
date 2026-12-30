import { WarningCircle } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

interface FormFieldProps {
  id: string;
  label: string;
  error?: string | null;
  hint?: string;
  optional?: boolean;
  children: ReactNode;
}

export function FormField({ id, label, error, hint, optional, children }: FormFieldProps) {
  const descriptionId = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <div className="field__top">
        <label htmlFor={id}>{label}</label>
        {optional ? <span className="field__optional">选填</span> : null}
      </div>
      {children}
      {error ? (
        <p className="field__error" id={`${id}-error`} role="alert">
          <WarningCircle size={15} weight="fill" aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      <span className="sr-only" data-describedby={descriptionId ?? ''} />
    </div>
  );
}
