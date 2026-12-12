import { cn } from '@/lib/cn';

/** The ticket mark: a notched forest-green stub with a four-point star. */
export function TicketMark({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <svg viewBox="0 0 34 24" className={className} aria-hidden>
      <path d="M0.5 1H33.5V7Q25.5 12 33.5 17V23H0.5V17Q8.5 12 0.5 7Z" fill="var(--brand)" />
      <path d="M16.5 3Q18 10.5 26 12Q18 13.5 16.5 21Q15 13.5 7 12Q15 10.5 16.5 3Z" fill="var(--brand-ink)" />
      {children}
    </svg>
  );
}

/** Eventra wordmark: ticket mark + condensed poster lettering. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <TicketMark className="h-6 w-auto" />
      <span className="font-display text-[26px] font-black uppercase leading-none tracking-[0.02em]">Eventra</span>
    </span>
  );
}
