import { serveRedesign } from '@/redesign/serve';

// The redesigned home page (see src/redesign/serve.ts), prerendered at build time.
export const dynamic = 'force-static';

export function GET() {
  return serveRedesign('home', '/');
}
