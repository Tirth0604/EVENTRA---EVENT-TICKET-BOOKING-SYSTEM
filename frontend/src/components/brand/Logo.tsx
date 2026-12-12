import { cn } from '@/lib/cn';

/** Eventra wordmark: a torn ticket stub + condensed poster lettering. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 40 28" className="h-6 w-auto" aria-hidden>
        <path d="M2 2h36v8a4 4 0 0 0 0 8v8H2v-8a4 4 0 0 0 0-8z" fill="var(--brand)" />
        <path d="M27 4v20" stroke="var(--canvas)" strokeWidth="2" strokeDasharray="2.5 2.5" />
        <circle cx="14" cy="14" r="5" fill="var(--sun)" />
      </svg>
      <span className="font-display text-[26px] font-black uppercase leading-none tracking-[0.02em]">Eventra</span>
    </span>
  );
}
