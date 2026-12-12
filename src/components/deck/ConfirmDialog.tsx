import React, { useEffect, useId, useRef } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'danger';
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Strictly native `<dialog>` confirmation modal opened via `.showModal()`.
 * Focuses the safe Cancel action by default, reads and resets `returnValue` on close,
 * and avoids non-standard ARIA/scroll-lock hacks.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'default',
  onConfirm,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
        cancelBtnRef.current?.focus();
      }
    } else if (dialog.open) {
      dialog.close('cancel');
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    const outcome = dialog?.returnValue ?? '';
    if (dialog) {
      dialog.returnValue = '';
    }
    if (outcome === 'confirm') {
      onConfirm();
    }
    onClose();
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) {
      dialogRef.current.close('cancel');
    }
  };

  const isDanger = variant === 'danger';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={handleClose}
      onClick={handleBackdropClick}
      className={
        isDanger
          ? 'hifi-dialog hifi-dialog-danger w-[min(92vw,28rem)] p-0'
          : 'hifi-dialog w-[min(92vw,28rem)] p-0'
      }
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--hifi-border)] bg-[var(--hifi-surface-recessed,rgba(0,0,0,0.08))]"
            aria-hidden="true"
          >
            {isDanger ? (
              <AlertTriangle className="h-5 w-5 text-[var(--hifi-danger-text)]" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-[var(--hifi-lamp-text)]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1
              id={titleId}
              className="hifi-engraved text-lg font-bold tracking-wider text-[var(--hifi-text)]"
            >
              {title}
            </h1>
            <p
              id={descId}
              className="mt-1.5 text-sm leading-relaxed text-[var(--hifi-text-muted)]"
            >
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--hifi-border)] pt-4">
          <button
            ref={cancelBtnRef}
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close('cancel')}
            className="hifi-btn min-h-[2.5rem] px-4 text-xs font-semibold tracking-wider uppercase"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => dialogRef.current?.close('confirm')}
            className={
              isDanger
                ? 'hifi-btn hifi-btn-danger min-h-[2.5rem] px-4 text-xs font-semibold tracking-wider uppercase'
                : 'hifi-btn hifi-btn-primary min-h-[2.5rem] px-4 text-xs font-semibold tracking-wider uppercase'
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
};
