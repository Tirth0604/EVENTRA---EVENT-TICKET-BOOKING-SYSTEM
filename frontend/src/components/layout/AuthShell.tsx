import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Poster } from '@/components/events/Poster';

export function AuthShell({ title, intro, children, image, caption }: { title: string; intro: ReactNode; children: ReactNode; image: string; caption: string }) {
  return (
    <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-10 sm:px-8 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-2 lg:items-center lg:py-6">
      <div className="mx-auto w-full max-w-md">
        <h1 className="text-[clamp(3.25rem,7vw,5.5rem)] uppercase">{title}</h1>
        <div className="mt-3 text-muted">{intro}</div>
        <div className="mt-8">{children}</div>
      </div>
      <motion.figure
        className="relative hidden h-[min(78vh,760px)] lg:block"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="notch-r h-full">
          <Poster src={image} alt="" code="AUTH" category="CONCERT" width={900} eager className="h-full rounded-[28px]" />
        </div>
        <div className="absolute inset-0 rounded-[28px] bg-gradient-to-t from-canvas/90 via-transparent to-transparent" />
        <figcaption className="absolute bottom-10 left-10 right-16 font-display text-5xl font-black uppercase leading-[0.9]">{caption}</figcaption>
      </motion.figure>
    </div>
  );
}
