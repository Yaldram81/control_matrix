'use client';

import { useEffect, type ReactNode } from 'react';
import { IconX } from './Icons';

/**
 * Enterprise Drawer / Dialog primitive.
 * Defaults to a right-hand Slide-Over Drawer for spacious form & workpaper editing;
 * pass `variant="dialog"` for compact confirmation prompts.
 */
export function Modal({
  title,
  open,
  onClose,
  variant = 'drawer',
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  variant?: 'drawer' | 'dialog';
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isDrawer = variant === 'drawer';

  return (
    <div
      className={isDrawer ? 'drawer-backdrop' : 'modal-backdrop'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={isDrawer ? 'drawer' : 'modal'}>
        <div className="modal-header">
          <h2 id="modal-title" className="modal-title">
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close panel">
            <IconX size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
