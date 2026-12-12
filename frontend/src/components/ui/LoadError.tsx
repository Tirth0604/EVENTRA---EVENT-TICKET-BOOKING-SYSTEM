import { Link } from 'react-router';
import { ApiError } from '@/api/client';
import { Button } from './button';
import { EmptyState } from './misc';

/**
 * One failure screen that says what actually went wrong: missing, signed out, offline or a server fault.
 * Only the last two get a retry, since retrying can't fix the first two.
 */
export function LoadError({
  error, thing, notFoundBody, back, onRetry, retrying,
}: {
  error: unknown;
  thing: string;
  notFoundBody: string;
  back: { to: string; label: string };
  onRetry: () => void;
  retrying?: boolean;
}) {
  const e = error instanceof ApiError ? error : null;
  const retry = <Button onClick={onRetry} loading={retrying}>Try again</Button>;
  if (e?.status === 404) {
    return <EmptyState title={`${thing[0]!.toUpperCase()}${thing.slice(1)} not found`} body={notFoundBody} action={<Button asChild><Link to={back.to}>{back.label}</Link></Button>} />;
  }
  if (e?.status === 401) {
    return <EmptyState title="Your session has ended" body="Log in again to continue." action={<Button asChild><Link to="/login">Log in</Link></Button>} />;
  }
  if (e?.isNetwork) {
    return <EmptyState title="You’re offline" body={`We couldn’t reach Eventra to load this ${thing}. Check your connection and try again.`} action={retry} />;
  }
  return (
    <EmptyState
      title={`Couldn’t load this ${thing}`}
      body={`Eventra had a problem${e ? ` (error ${e.status})` : ''}. Your ${thing} is not affected. Try again in a moment.`}
      action={retry}
    />
  );
}
