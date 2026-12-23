import { CONTACT } from '@artinu/shared';
import { Wordmark } from '@/components/layout/SiteHeader';

/*
  The redesigned site's footer, for the pages still built in the app (see
  site-frame.css): the same lines, columns and links as the footer on the
  redesigned pages, without their 3D logo and drawing canvases.
*/
const COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Spaces',
    links: [
      { href: '/lets-talk', label: 'Book a wall visit' },
      { href: '/spaces#how-it-works', label: 'How it works' },
      { href: '/spaces', label: 'Spaces we transform' },
      { href: '/signin?as=space', label: 'Space sign in' },
    ],
  },
  {
    title: 'Artists',
    links: [
      { href: '/join', label: 'Join as an artist' },
      { href: '/gallery', label: 'Browse the gallery' },
      { href: '/artists', label: 'Meet the artists' },
      { href: '/signin?as=artist', label: 'Artist sign in' },
    ],
  },
  {
    title: 'ARTINU',
    links: [
      { href: '/about', label: 'About us' },
      { href: '/help', label: 'Help & support' },
      { href: '/signin?as=staff', label: 'Staff sign in' },
    ],
  },
];

export function SiteFooter() {
  const whatsapp = `https://wa.me/${CONTACT.phoneRaw}?text=${encodeURIComponent(
    "Hi ARTINU - I'd like to know more about art for my space.",
  )}`;
  return (
    <footer className="rdf-foot">
      <div className="rdf-ft-top">
        <a className="rdf-ft-line" href="/lets-talk?type=cafe">
          <span className="t">Got a wall?</span>
          <span className="g">Book a wall visit →</span>
        </a>
        <a className="rdf-ft-line" href="/join">
          <span className="t">Made something?</span>
          <span className="g">Join as an artist →</span>
        </a>
      </div>
      <div className="rdf-fg">
        <div>
          <p className="rdf-tag">
            Local art that keeps <em>your walls alive.</em>
          </p>
          <div className="rdf-soc">
            <a href={CONTACT.social.instagram} aria-label="ARTINU on Instagram">
              Instagram<small>@artinu.in</small>
            </a>
            <a href={CONTACT.social.linkedin} aria-label="ARTINU on LinkedIn">
              LinkedIn<small>Connect</small>
            </a>
          </div>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h2>{col.title}</h2>
            <ul>
              {col.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href}>{l.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <h2>Talk to us</h2>
          <ul>
            <li>
              <a href={`tel:${CONTACT.phoneRaw}`}>{CONTACT.phone}</a>
            </li>
            <li>
              <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
            </li>
            <li>
              <a href={whatsapp}>Chat on WhatsApp</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="rdf-legal">
        <span>© {new Date().getFullYear()} ARTINU, Bengaluru</span>
        <div>
          <a href="/legal/privacy">Privacy</a>
          <a href="/legal/terms">Terms</a>
          <a href="/legal/community">Community guidelines</a>
        </div>
      </div>
      <div className="rdf-mark" aria-hidden="true">
        <Wordmark />
      </div>
    </footer>
  );
}
