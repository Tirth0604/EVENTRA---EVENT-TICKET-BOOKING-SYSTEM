import { useEffect, useRef, useState } from 'react';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

interface Gsi {
  accounts: {
    id: {
      initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: 'popup' }): void;
      renderButton(el: HTMLElement, o: Record<string, unknown>): void;
    };
  };
}
declare global {
  interface Window {
    google?: Gsi;
  }
}

let script: Promise<Gsi> | null = null;
function loadGsi() {
  script ??= new Promise<Gsi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google ? resolve(window.google) : reject(new Error('gsi missing')));
    s.onerror = () => {
      script = null; // allow a retry on the next mount
      reject(new Error('gsi failed'));
    };
    document.head.appendChild(s);
  });
  return script;
}

export const googleEnabled = Boolean(CLIENT_ID);

/** Google's own "Continue with Google" button (Google Identity Services). Renders nothing when not configured. */
export function GoogleButton({ onCredential, text = 'continue_with' }: { onCredential: (credential: string) => void; text?: 'continue_with' | 'signup_with' }) {
  const box = useRef<HTMLDivElement>(null);
  const handler = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    handler.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let live = true;
    loadGsi().then(
      (g) => {
        if (!live || !box.current) return;
        g.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => handler.current(r.credential), ux_mode: 'popup' });
        g.accounts.id.renderButton(box.current, {
          theme: 'outline', size: 'large', shape: 'pill', text, logo_alignment: 'center',
          width: Math.min(400, box.current.offsetWidth || 400),
        });
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [text]);

  if (!CLIENT_ID) return null;
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3 text-sm text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <div ref={box} className="flex min-h-11 justify-center" />
      {failed && <p role="status" className="text-center text-sm text-muted">Google sign-in couldn’t load. Check your connection, or use your email and password.</p>}
    </div>
  );
}
