import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

const control =
  'w-full rounded-xl bg-ink-2 px-4 text-[15px] text-paper ring-1 ring-inset ring-line placeholder:text-muted/70 transition-shadow duration-200 hover:ring-paper/30 focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-pink aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-bad disabled:opacity-50';

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  id: string;
  children: ReactNode;
  className?: string;
}

export function FieldShell({ label, error, hint, id, children, className }: FieldShellProps) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-paper">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-bad">
          {error}
        </p>
      ) : hint ? (
        <div id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: ReactNode; wrapperClassName?: string };

export const TextField = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, id: idProp, className, wrapperClassName, type = 'text', ...props }, ref) => {
    const auto = useId();
    const id = idProp ?? auto;
    const [visible, setVisible] = useState(false);
    const isPassword = type === 'password';
    return (
      <FieldShell label={label} error={error} hint={hint} id={id} className={wrapperClassName}>
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={isPassword && visible ? 'text' : type}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
            className={cn(control, 'h-12', isPassword && 'pr-12', className)}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              className="absolute inset-y-0 right-1 my-auto grid size-10 place-items-center rounded-lg text-muted hover:text-paper"
              aria-label={visible ? 'Hide password' : 'Show password'}
              aria-pressed={visible}
            >
              {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
            </button>
          )}
        </div>
      </FieldShell>
    );
  },
);
TextField.displayName = 'TextField';

type AreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: ReactNode };
export const TextArea = forwardRef<HTMLTextAreaElement, AreaProps>(({ label, error, hint, id: idProp, className, ...props }, ref) => {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell label={label} error={error} hint={hint} id={id}>
      <textarea
        ref={ref}
        id={id}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(control, 'min-h-28 py-3 leading-relaxed', className)}
        {...props}
      />
    </FieldShell>
  );
});
TextArea.displayName = 'TextArea';

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; hideLabel?: boolean };
export const SelectField = forwardRef<HTMLSelectElement, SelectProps>(({ label, error, id: idProp, className, children, hideLabel, ...props }, ref) => {
  const auto = useId();
  const id = idProp ?? auto;
  const select = (
    <select
      ref={ref}
      id={id}
      aria-label={hideLabel ? label : undefined}
      aria-invalid={!!error || undefined}
      className={cn(control, 'h-12 appearance-none bg-[length:14px] bg-[right_14px_center] bg-no-repeat pr-10', className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23b3aee0' stroke-width='2.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...props}
    >
      {children}
    </select>
  );
  if (hideLabel) return select;
  return (
    <FieldShell label={label} error={error} id={id}>
      {select}
    </FieldShell>
  );
});
SelectField.displayName = 'SelectField';
