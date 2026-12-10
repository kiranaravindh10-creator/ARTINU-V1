import { TOKEN_KEY } from '@/lib/api';

/*
  A signed-in visitor's pages, before their session is restored.

  Sign-in lives in the browser (a token in localStorage or sessionStorage), so a
  page rendered on the server is always rendered signed out: the navigation's
  "Sign In", the community's "Join the ARTINU community" card. In the
  single-page app those showed only for the moment between the app starting
  and the session request answering. A server-rendered page is on screen
  seconds earlier, so for a signed-in visitor they would read "Sign In" for
  seconds - on a slow phone, until the page hydrates and the session returns.

  This runs in the <head>, before anything is painted: if a token is stored,
  the page is marked as restoring a session, and the controls only a signed-out
  visitor should see (data-signed-out-only) stay hidden - their space kept,
  nothing moves - until components/SessionRestoreSignal.tsx sees the session
  settle, either way, and lifts the mark. A visitor with no token is not
  marked, and sees the page exactly as before.

  The same check as tokenStore.get() in lib/api.ts, with the same key.
*/
export const SESSION_RESTORE_SCRIPT = `(function () {
  try {
    var key = ${JSON.stringify(TOKEN_KEY)};
    if (localStorage.getItem(key) || sessionStorage.getItem(key)) {
      document.documentElement.setAttribute('data-session', 'restoring');
    }
  } catch (e) {}
})();`;
