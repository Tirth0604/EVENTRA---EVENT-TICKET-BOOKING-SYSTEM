import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-2xl place-items-center px-6 text-center">
      <div>
        <p className="font-display text-[10rem] font-black leading-none text-sun-fg">404</p>
        <h1 className="text-5xl uppercase">Wrong venue</h1>
        <p className="mt-4 text-muted">There’s no page at this address. It may have moved, or the link may be mistyped.</p>
        <Button asChild className="mt-8"><Link to="/">Go home</Link></Button>
      </div>
    </div>
  );
}
