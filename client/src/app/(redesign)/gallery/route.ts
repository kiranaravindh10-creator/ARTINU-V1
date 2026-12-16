import { serveLiveGallery } from '@/redesign/serve';

// The redesigned gallery page (see src/redesign/serve.ts and live-gallery.ts):
// the designed 25 photographs plus every other published one, rebuilt from the
// catalogue at most every ten minutes.
export const revalidate = 600;

export function GET() {
  return serveLiveGallery();
}
