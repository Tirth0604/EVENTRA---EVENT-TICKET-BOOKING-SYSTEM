import { useEffect, useRef, type ReactNode } from 'react';
import { Dialog as D, AlertDialog as AD } from 'radix-ui';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './button';

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Centered dialog on desktop, bottom sheet on mobile. Focus is trapped and restored by Radix. */
export function Modal({ open, onOpenChange, title, description, children, className }: ModalProps) {
  const restore = useReturnFocus(open);
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <D.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-[rgb(35_27_21_/_0.45)] backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </D.Overlay>
            <D.Content asChild forceMount onCloseAutoFocus={restore}>
              <motion.div
                className={cn(
                  'fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-3xl bg-surface p-6 ring-1 ring-line sm:bottom-auto sm:left-1/2 sm:right-auto sm:top-[10vh] sm:ml-[calc(min(92vw,520px)/-2)] sm:max-h-[80vh] sm:w-[min(92vw,520px)] sm:rounded-3xl sm:p-8',
                  className,
                )}
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 40 }}
                transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              >
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <D.Title className="font-display text-3xl font-extrabold leading-none">{title}</D.Title>
                    {description ? (
                      <D.Description className="mt-2 text-[15px] leading-relaxed text-muted">{description}</D.Description>
                    ) : (
                      <D.Description className="sr-only">{title}</D.Description>
                    )}
                  </div>
                  <D.Close asChild>
                    <Button variant="ghost" size="icon" aria-label="Close" className="-mr-2 -mt-2 shrink-0">
                      <X />
                    </Button>
                  </D.Close>
                </div>
                {children}
              </motion.div>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}

interface ConfirmProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  loading?: boolean;
  destructive?: boolean;
  children?: ReactNode;
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel, onConfirm, loading, destructive, children }: ConfirmProps) {
  const restore = useReturnFocus(open);
  return (
    <AD.Root open={open} onOpenChange={onOpenChange}>
      <AD.Portal>
        <AD.Overlay className="fixed inset-0 z-50 bg-[rgb(35_27_21_/_0.45)] backdrop-blur-sm motion-reduce:animate-none data-[state=open]:animate-[fade_.2s_ease]" />
        <AD.Content onCloseAutoFocus={restore} className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-surface p-7 ring-1 ring-line motion-reduce:animate-none data-[state=open]:animate-[pop_.28s_var(--ease-stage)]">
          <AD.Title className="font-display text-3xl font-extrabold leading-none">{title}</AD.Title>
          <AD.Description asChild>
            <div className="mt-3 text-[15px] leading-relaxed text-muted">{description}</div>
          </AD.Description>
          {children}
          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <AD.Cancel asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </AD.Cancel>
            <Button
              variant={destructive ? 'danger' : 'primary'}
              loading={loading}
              onClick={(e) => {
                e.preventDefault();
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AD.Content>
      </AD.Portal>
    </AD.Root>
  );
}

/**
 * Our dialogs open from code (URL state, row actions), not a Radix Trigger, so Radix has nothing to
 * return focus to and focus fell to <body>. Remember what was focused when the dialog opened.
 */
function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) opener.current = document.activeElement;
  }, [open]);
  return (e: Event) => {
    if (opener.current?.isConnected) {
      e.preventDefault();
      opener.current.focus();
    }
    opener.current = null;
  };
}
