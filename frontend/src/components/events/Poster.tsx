import { useState } from 'react';
import { cn } from '@/lib/cn';
import { CATEGORY_LABEL } from '@/lib/format';
import type { Category } from '@/types/api';

/** Optimised Unsplash sizing; other hosts are used as-is. */
export function sized(url: string, w: number) {
  if (!url.includes('images.unsplash.com')) return url;
  const u = new URL(url);
  u.searchParams.set('w', String(w));
  u.searchParams.set('q', '70');
  u.searchParams.set('auto', 'format');
  u.searchParams.set('fit', 'crop');
  return u.toString();
}

/**
 * Event artwork. When an event has no image (or it fails to load) a generated riso poster is
 * drawn from the event code instead, so cards never show a broken image.
 */
export function Poster({
  src, alt, code, category, className, imgClassName, width = 800, eager, priority,
}: {
  src: string | null; alt: string; code: string; category: Category; className?: string; imgClassName?: string; width?: number; eager?: boolean;
  /** Likely the largest thing on screen: fetch it first. */
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const seed = [...code].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <div className={cn('grain relative overflow-hidden bg-raised', className)}>
      {src && !failed ? (
        <img
          src={sized(src, width)}
          srcSet={`${sized(src, Math.round(width / 2))} ${Math.round(width / 2)}w, ${sized(src, width)} ${width}w, ${sized(src, width * 2)} ${width * 2}w`}
          sizes={`(max-width: 640px) 100vw, ${width}px`}
          alt={alt}
          loading={eager || priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          onError={() => setFailed(true)}
          className={cn('size-full object-cover', imgClassName)}
        />
      ) : (
        <div
          // An empty alt means decorative (e.g. beside the event name): hide it instead of an unnamed image.
          {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
          className="absolute inset-0 grid place-items-end p-5"
          style={{
            background: `radial-gradient(circle at ${20 + (seed % 60)}% ${30 + (seed % 40)}%, var(--brand) 0 18%, transparent 19%), radial-gradient(circle at ${70 - (seed % 30)}% 70%, var(--sun) 0 14%, transparent 15%), var(--surface)`,
          }}
        >
          <span className="font-display text-5xl font-black uppercase leading-none text-fg/90">{CATEGORY_LABEL[category]}</span>
        </div>
      )}
    </div>
  );
}
