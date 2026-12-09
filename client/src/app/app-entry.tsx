'use client';

import { useEffect } from 'react';
import App from '@/App';

/*
  What src/main.tsx did as the Vite entry, for the Next.js shell:
  render the app (React StrictMode comes from reactStrictMode in
  next.config.mjs) and tell the boot panel the app is alive. The fallback
  head tags are cleared by client-app.tsx just before this first renders.
*/
export default function AppEntry() {
  useEffect(() => {
    window.__ARTINUMounted = true;
  }, []);

  return <App />;
}
