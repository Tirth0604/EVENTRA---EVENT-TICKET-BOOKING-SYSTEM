import type { ReactNode } from 'react';

/** Plain reading layout for policy and help pages. */
export function PolicyPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-[68ch] px-5 py-14 sm:px-8">
      <h1 className="text-[clamp(3rem,7vw,5rem)] uppercase">{title}</h1>
      {updated && <p className="mt-2 text-sm text-muted">Last updated {updated}</p>}
      <div className="mt-8 grid gap-6 text-lg leading-relaxed text-muted [&_h2]:mt-4 [&_h2]:font-sans [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-fg [&_h3]:-mb-4 [&_h3]:font-semibold [&_h3]:text-fg [&_a]:font-semibold [&_a]:text-brand [&_a]:underline-offset-4 hover:[&_a]:underline [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2 [&_ul]:pl-6">
        {children}
      </div>
    </article>
  );
}
