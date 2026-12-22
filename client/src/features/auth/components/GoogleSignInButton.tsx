import * as React from 'react';
import { authService } from '@/services/auth.service';

/**
 * "Continue with Google", using Google's own button (Google Identity
 * Services), as Google's branding rules ask. Picking an account hands back a
 * signed ID token, which the API checks and turns into an ARTINU session.
 *
 * The button only appears once the API says Google sign-in is switched on
 * (GOOGLE_CLIENT_ID is set there); until then nothing renders, and the page is
 * exactly as before. Asking also wakes the API early, so the sign-in itself is
 * quick.
 */

interface GoogleIdApi {
  initialize(options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
    },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleIdApi } };
  }
}

let loading: Promise<GoogleIdApi> | null = null;
function loadGoogle(): Promise<GoogleIdApi> {
  const ready = window.google?.accounts?.id;
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<GoogleIdApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('Google sign-in did not load')));
    script.onerror = () => {
      loading = null;
      reject(new Error('Google sign-in did not load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export function GoogleSignInButton({
  onCredential,
  busy = false,
}: {
  onCredential: (credential: string) => void;
  busy?: boolean;
}) {
  const [clientId, setClientId] = React.useState<string | null>(null);
  const box = React.useRef<HTMLDivElement>(null);
  const handler = React.useRef(onCredential);
  handler.current = onCredential;

  React.useEffect(() => {
    let live = true;
    authService
      .googleConfig()
      .then((config) => live && setClientId(config.clientId))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  React.useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    loadGoogle()
      .then((google) => {
        const parent = box.current;
        if (cancelled || !parent) return;
        google.initialize({
          client_id: clientId,
          callback: (response) => response.credential && handler.current(response.credential),
          auto_select: false,
          cancel_on_tap_outside: true,
          context: 'signin',
        });
        const width = Math.round(Math.min(400, Math.max(220, parent.getBoundingClientRect().width)));
        google.renderButton(parent, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          logo_alignment: 'center',
          width,
        });
      })
      .catch(() => !cancelled && setClientId(null));
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (!clientId) return null;
  return (
    <div className="mb-5">
      <div
        ref={box}
        className={busy ? 'pointer-events-none flex min-h-[44px] justify-center opacity-60' : 'flex min-h-[44px] justify-center'}
        aria-busy={busy}
      />
      {busy && <p className="mt-2 text-center text-xs text-subtle">Signing you in with Google…</p>}
      <div className="mt-5 flex items-center gap-3 text-[0.75rem] text-subtle">
        <span className="h-px flex-1 bg-line" />
        or sign in with email
        <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
