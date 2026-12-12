import { useId } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  value: number;
  max: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  label?: string;
}

/** Ticket quantity stepper. Clamps to 1…max; the server re-validates everything. */
export function QuantitySelector({ value, max, onChange, disabled, label = 'Tickets' }: Props) {
  const id = useId();
  const clamp = (n: number) => Math.max(1, Math.min(max, Math.floor(n)));
  const atMin = value <= 1;
  const atMax = value >= max;
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <div className="flex items-center gap-1 rounded-full bg-raised p-1 ring-1 ring-line">
        <Button type="button" variant="ghost" size="icon" className="size-11" onClick={() => onChange(clamp(value - 1))} disabled={disabled || atMin} aria-label="Remove one ticket">
          <Minus />
        </Button>
        <div className="relative h-11 w-14 overflow-hidden">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={value}
              aria-hidden
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -24, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              className="pointer-events-none absolute inset-0 grid place-items-center font-display text-3xl font-black"
            >
              {value}
            </motion.span>
          </AnimatePresence>
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={1}
            max={max}
            value={value}
            disabled={disabled}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n) && e.target.value !== '') onChange(clamp(n));
            }}
            className="absolute inset-0 w-full bg-transparent text-center text-transparent caret-brand outline-none [appearance:textfield] focus-visible:rounded-full focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-inner-spin-button]:appearance-none"
          />
        </div>
        <Button type="button" variant="ghost" size="icon" className="size-11" onClick={() => onChange(clamp(value + 1))} disabled={disabled || atMax} aria-label="Add one ticket">
          <Plus />
        </Button>
      </div>
    </div>
  );
}
