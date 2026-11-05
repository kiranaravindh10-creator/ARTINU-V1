import {
  Activity,
  Bell,
  ClipboardCheck,
  Compass,
  Frame,
  Images,
  LayoutDashboard,
  Map as MapIcon,
  MapPin,
  Newspaper,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import { DashboardFooter } from '@/components/layout/DashboardFooter';
import { DashboardShell, type DashboardNavGroup } from '@/components/layout/DashboardShell';

/**
 * Artist Experience — SDD Module 3.
 *
 * The community sits inside the Studio (/studio/community, StudioCommunityLayout)
 * rather than behind a link out of it: the feed, discovery, the map, ARTINU in
 * Spaces and your activity, each with its own icon in the rail.
 */
const groups: DashboardNavGroup[] = [
  {
    items: [
      { to: '/studio', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/studio/upload', label: 'Upload Work', icon: Upload },
      { to: '/studio/portfolio', label: 'My Gallery', icon: Images },
      { to: '/studio/submissions', label: 'Uploaded Works', icon: ClipboardCheck },
      { to: '/studio/recently-deleted', label: 'Recently Deleted', icon: Trash2 },
    ],
  },
  {
    title: 'Community',
    items: [
      // Owns the feed, posts, themes and collections; the rows below claim their own pages.
      { to: '/studio/community', label: 'Community', icon: Newspaper },
      { to: '/studio/community/discover', label: 'Discover Photographers', icon: Compass },
      { to: '/studio/community/explore', label: 'Explore Map', icon: MapIcon },
      { to: '/studio/community/spaces', label: 'ARTINU in Spaces', icon: Frame },
      { to: '/studio/community/activity', label: 'My Activity', icon: Activity },
    ],
  },
  {
    title: 'Your work out there',
    items: [
      { to: '/studio/installations', label: 'Installations', icon: MapPin },
      { to: '/studio/insights', label: 'Insights', icon: Sparkles },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/studio/notifications', label: 'Notifications', icon: Bell, badgeKey: 'notifications' },
      { to: '/studio/profile', label: 'Profile', icon: UserRound },
      { to: '/studio/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export default function ArtistLayout() {
  return (
    <DashboardShell
      area="Studio"
      basePath="/studio"
      groups={groups}
      /*
        The Studio had no footer, and that matters more here than it looks.
        DashboardFooter is where the phone number, the WhatsApp link and the
        support address live, and the artist area has no support route at all -
        a photographer's only route to a human was a pane buried in their
        profile page.
      */
      footer={
        <DashboardFooter
          note="Stuck on an upload, unsure whether a photograph will work on a wall, or waiting on a decision? Message us - we would rather answer than have you guess."
          links={[
            { to: '/studio/upload', label: 'Upload photographs' },
            { to: '/studio/portfolio', label: 'Your portfolio' },
            { to: '/studio/installations', label: 'Where your work is hanging' },
            { to: '/gallery', label: 'Browse the gallery' },
          ]}
        />
      }
    />
  );
}
