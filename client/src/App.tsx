import { RouterProvider } from 'react-router-dom';
import { AppProviders } from '@/components/AppProviders';
import { createAppRouter } from '@/routes/router';

/*
  The Vite entry's app (src/main.tsx), kept working until the migration's
  cleanup stage. Under Next.js the providers live in the root layout
  (src/app/providers.tsx) and the router is created by app-entry.tsx.
*/
const router = createAppRouter();

export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
