import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export default function ForbiddenPage() {
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-2xl place-items-center px-6 text-center">
      <div>
        <p className="font-display text-[10rem] font-black leading-none text-brand">403</p>
        <h1 className="text-5xl uppercase">Staff only</h1>
        <p className="mt-4 text-muted">This area is for Eventra administrators. If you think you should have access, ask an admin to check your account.</p>
        <Button asChild className="mt-8"><Link to="/events">Back to events</Link></Button>
      </div>
    </div>
  );
}
