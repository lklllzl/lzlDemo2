import { X } from '@phosphor-icons/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** 使用原生 dialog 的模态框，自带焦点约束与 Esc 关闭 */
export function Dialog({ open, onClose, title, children, className = '' }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    document.documentElement.classList.toggle('scroll-locked', open);
    return () => {
      document.documentElement.classList.remove('scroll-locked');
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={`dialog ${className}`}
      aria-labelledby={title ? titleId : undefined}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      {open ? (
        <div className="dialog__panel">
          <header className="dialog__head">
            {title ? <h2 id={titleId}>{title}</h2> : <span />}
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label="关闭弹窗"
            >
              <X size={19} weight="bold" />
            </button>
          </header>
          <div className="dialog__body">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
