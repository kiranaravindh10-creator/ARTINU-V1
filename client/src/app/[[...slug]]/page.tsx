import { ClientApp } from './client-app';

/*
  Every path, while React Router still owns navigation (Stage 1 of the Next.js
  migration). The page is the same empty shell for every address - the app
  mounts in the browser and routes from window.location - so it is built once
  and served statically, as index.html was.
*/
export const dynamic = 'force-static';

export default function CatchAllPage() {
  return <ClientApp />;
}
