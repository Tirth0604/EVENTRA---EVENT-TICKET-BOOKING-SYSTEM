import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto grid min-h-[70vh] max-w-xl place-items-center px-6 text-center">
        <div>
          <h1 className="text-6xl uppercase">This page tripped</h1>
          <p className="mt-4 text-muted">An unexpected error stopped this page from loading. Reloading usually fixes it.</p>
          <Button className="mt-8" onClick={() => location.reload()}>Reload page</Button>
        </div>
      </div>
    );
  }
}

/** Shown by the router when a page throws while rendering. Offers a way out that doesn't depend on the broken URL. */
export function RouteError() {
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-xl place-items-center px-6 text-center">
      <div>
        <h1 className="text-6xl uppercase">This page tripped</h1>
        <p className="mt-4 text-muted">Something in this page or its link stopped it from loading. Reloading or starting from the events list usually fixes it.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={() => location.reload()}>Reload page</Button>
          {/* a full navigation, so a bad query string is dropped */}
          <Button variant="secondary" onClick={() => location.assign('/events')}>Go to events</Button>
        </div>
      </div>
    </div>
  );
}
