import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { EventStatus } from '@/types/api';

export function Skeleton({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn('rounded-xl bg-[linear-gradient(90deg,var(--raised)_25%,var(--line)_50%,var(--raised)_75%)] bg-[length:200%_100%] animate-[shimmer_1.6s_linear_infinite]', className)}
      {...p}
    />
  );
}

const STATUS: Record<EventStatus, { label: string; cls: string; dot: string }> = {
  AVAILABLE: { label: 'Available', cls: 'text-ok', dot: 'bg-ok' },
  LIMITED: { label: 'Limited seats', cls: 'text-sun-fg', dot: 'bg-sun-fg' },
  SOLD_OUT: { label: 'Sold out', cls: 'text-bad', dot: 'bg-bad' },
  ENDED: { label: 'Event ended', cls: 'text-muted', dot: 'bg-muted' },
};

/** Status is always conveyed by text, with colour as reinforcement only. */
export function StatusTag({ status, className }: { status: EventStatus; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-semibold', s.cls, className)}>
      <span className={cn('size-2 rounded-full', s.dot, status === 'LIMITED' && 'animate-pulse')} aria-hidden />
      {s.label}
    </span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full bg-fg/10 px-3 py-1 text-[13px] font-semibold text-fg backdrop-blur', className)}>{children}</span>;
}

export function EmptyState({ title, body, action, icon }: { title: string; body: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-3xl border-2 border-dashed border-line px-6 py-16 text-center">
      {icon && <div className="mb-5 text-brand [&_svg]:size-10">{icon}</div>}
      <h2 className="text-4xl">{title}</h2>
      <div className="mt-3 max-w-md text-muted">{body}</div>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageHeading({ title, children, className }: { title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={cn('mb-8 flex flex-wrap items-end justify-between gap-4', className)}>
      <h1 className="text-[clamp(2.75rem,6vw,4.75rem)] uppercase">{title}</h1>
      {children}
    </header>
  );
}
