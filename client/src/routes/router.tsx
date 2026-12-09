import { INTERNAL_ROLES, type Role } from '@artinu/shared';
import * as React from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { GuestOnlyRoute, ModuleRoute, PermissionRoute, ProtectedRoute } from '@/routes/guards';
import { RouteError, RouteFallback } from '@/routes/route-states';

/**
 * Every screen is a default-exported component, lazily loaded. The route tree
 * mirrors the SDD modules: public website, Space Experience, Artist Experience
 * and the ARTINU Console.
 */
const lazyPage = (loader: () => Promise<{ default: React.ComponentType }>) => {
  const Component = React.lazy(loader);
  return (
    <React.Suspense fallback={<RouteFallback />}>
      <Component />
    </React.Suspense>
  );
};

const INTERNAL = INTERNAL_ROLES as unknown as Role[];

// ── Public website (SDD Module 1) ────────────────────────────────────────────
const publicRoutes: RouteObject = {
  element: <PublicLayout />,
  errorElement: <RouteError />,
  children: [
    { index: true, element: lazyPage(() => import('@/features/public/pages/HomePage')) },
    { path: 'spaces', element: lazyPage(() => import('@/features/public/pages/SpacesPage')) },
    { path: 'gallery', element: lazyPage(() => import('@/features/public/pages/GalleryPage')) },
    {
      path: 'gallery/:artworkId',
      element: lazyPage(() => import('@/features/public/pages/ArtworkDetailPage')),
    },
    { path: 'artists', element: lazyPage(() => import('@/features/public/pages/ArtistsPage')) },
    {
      path: 'artists/:slug',
      element: lazyPage(() => import('@/features/public/pages/ArtistProfilePage')),
    },
    { path: 'about', element: lazyPage(() => import('@/features/public/pages/AboutPage')) },
    { path: 'lets-talk', element: lazyPage(() => import('@/features/public/pages/LetsTalkPage')) },
    { path: 'join', element: lazyPage(() => import('@/features/public/pages/JoinPage')) },
    { path: 'join/apply', element: lazyPage(() => import('@/features/public/pages/ApplyPage')) },
    {
      path: 'join/submitted',
      element: lazyPage(() => import('@/features/public/pages/ApplicationSubmittedPage')),
    },
    { path: 'in-spaces', element: lazyPage(() => import('@/features/public/pages/ArtinuInSpacesPage')) },
    { path: 'in-spaces/:slug', element: lazyPage(() => import('@/features/public/pages/SpaceLocationPage')) },
    { path: 'legal/:document', element: lazyPage(() => import('@/features/public/pages/LegalPage')) },
    { path: 'help', element: lazyPage(() => import('@/features/public/pages/HelpPage')) },
    { path: '*', element: lazyPage(() => import('@/features/public/pages/NotFoundPage')) },
  ],
};

// ── Authentication ───────────────────────────────────────────────────────────
const authRoutes: RouteObject = {
  element: <GuestOnlyRoute />,
  errorElement: <RouteError />,
  children: [
    { path: 'signin', element: lazyPage(() => import('@/features/auth/pages/SignInPage')) },
    { path: 'signin/verify', element: lazyPage(() => import('@/features/auth/pages/VerifyOtpPage')) },
    {
      path: 'forgot-password',
      element: lazyPage(() => import('@/features/auth/pages/ForgotPasswordPage')),
    },
    { path: 'register', element: <Navigate to="/register/artist" replace /> },
    {
      path: 'register/artist',
      element: lazyPage(() => import('@/features/auth/pages/ArtistRegisterPage')),
    },
    {
      path: 'register/artphiles',
      element: lazyPage(() => import('@/features/auth/pages/ArtPhilesRegisterPage')),
    },
    /*
      Space owner sign-up.

      This was `<Navigate to="/lets-talk" />` — the page and the API endpoint both
      existed, but the route sent anyone who reached it to the consultation form
      instead, so there was no way to actually register a space owner.
    */
    {
      path: 'register/space',
      element: lazyPage(() => import('@/features/auth/pages/SpaceRegisterPage')),
    },
  ],
};

/**
 * Signed-in but role-agnostic. `/account/password` is the one page a space
 * owner holding an ARTINU-issued password may reach before changing it, so it
 * cannot sit under any role-scoped branch — ProtectedRoute lets exactly this
 * path through when `mustChangePassword` is set.
 */
const accountRoutes: RouteObject = {
  path: 'account',
  element: <ProtectedRoute />,
  errorElement: <RouteError />,
  children: [
    {
      path: 'password',
      element: lazyPage(() => import('@/features/auth/pages/ChangePasswordPage')),
    },
  ],
};

// ── Space Experience (SDD Module 2) ──────────────────────────────────────────
const spaceRoutes: RouteObject = {
  path: 'space',
  element: <ProtectedRoute roles={['space_owner']} />,
  errorElement: <RouteError />,
  children: [
    {
      element: lazyPage(() => import('@/features/space/SpaceLayout')),
      children: [
        { index: true, element: lazyPage(() => import('@/features/space/pages/SpaceDashboardPage')) },
        {
          path: 'register-space',
          element: lazyPage(() => import('@/features/space/pages/RegisterSpacePage')),
        },
        {
          path: 'collections',
          element: lazyPage(() => import('@/features/space/pages/CollectionsPage')),
        },
        { path: 'wishlist', element: lazyPage(() => import('@/features/space/pages/WishlistPage')) },
        { path: 'cart', element: lazyPage(() => import('@/features/space/pages/CartPage')) },
        { path: 'checkout', element: lazyPage(() => import('@/features/space/pages/CheckoutPage')) },
        {
          path: 'payment/:paymentId',
          element: lazyPage(() => import('@/features/space/pages/PaymentPage')),
        },
        { path: 'orders', element: lazyPage(() => import('@/features/space/pages/OrdersPage')) },
        {
          path: 'orders/:orderId',
          element: lazyPage(() => import('@/features/space/pages/OrderTrackingPage')),
        },
        { path: 'rotation', element: lazyPage(() => import('@/features/space/pages/RotationPage')) },
        { path: 'invoices', element: lazyPage(() => import('@/features/space/pages/InvoicesPage')) },
        { path: 'support', element: lazyPage(() => import('@/features/space/pages/SupportPage')) },
        {
          path: 'notifications',
          element: lazyPage(() => import('@/features/shared/pages/NotificationsPage')),
        },
        { path: 'profile', element: lazyPage(() => import('@/features/shared/pages/ProfilePage')) },
      ],
    },
  ],
};

/*
  The photographer community's pages. Mounted twice: on the public site at
  /community, in its own three-column shell, and inside a photographer's Studio
  at /studio/community, so the feed, discovery, the map and ARTINU in Spaces sit
  in the Studio's own navigation instead of sending photographers out of it.
*/
const communityPages: RouteObject[] = [
  { index: true, element: lazyPage(() => import('@/features/community/pages/CommunityFeedPage')) },
  { path: 'discover', element: lazyPage(() => import('@/features/community/pages/DiscoverPage')) },
  { path: 'explore', element: lazyPage(() => import('@/features/community/pages/ExploreMapPage')) },
  { path: 'spaces', element: lazyPage(() => import('@/features/community/pages/CommunitySpacesPage')) },
  { path: 'themes', element: lazyPage(() => import('@/features/community/pages/ThemesPage')) },
  { path: 'themes/:slug', element: lazyPage(() => import('@/features/community/pages/ThemeDetailPage')) },
  { path: 'saved', element: lazyPage(() => import('@/features/community/pages/SavedPage')) },
  { path: 'activity', element: lazyPage(() => import('@/features/community/pages/ActivityPage')) },
  { path: 'p/:artworkId', element: lazyPage(() => import('@/features/community/pages/CommunityPostPage')) },
];

// ── Artist Experience (SDD Module 3) ─────────────────────────────────────────
const artistRoutes: RouteObject = {
  path: 'studio',
  element: <ProtectedRoute roles={['artist']} />,
  errorElement: <RouteError />,
  children: [
    {
      element: lazyPage(() => import('@/features/artist/ArtistLayout')),
      children: [
        {
          index: true,
          element: lazyPage(() => import('@/features/artist/pages/ArtistWorkspacePage')),
        },
        { path: 'upload', element: lazyPage(() => import('@/features/artist/pages/ArtistUploadPage')) },
        {
          path: 'submissions',
          element: lazyPage(() => import('@/features/artist/pages/ArtistSubmissionsPage')),
        },
        {
          path: 'portfolio',
          element: lazyPage(() => import('@/features/artist/pages/ArtistPortfolioPage')),
        },
        {
          path: 'recently-deleted',
          element: lazyPage(() => import('@/features/artist/pages/ArtistRecentlyDeletedPage')),
        },
        {
          path: 'installations',
          element: lazyPage(() => import('@/features/artist/pages/ArtistInstallationsPage')),
        },
        { path: 'insights', element: lazyPage(() => import('@/features/artist/pages/ArtistInsightsPage')) },
        {
          path: 'notifications',
          element: lazyPage(() => import('@/features/shared/pages/NotificationsPage')),
        },
        { path: 'profile', element: lazyPage(() => import('@/features/shared/pages/ProfilePage')) },
        // The same account page, opened on its settings rather than the profile.
        {
          path: 'settings',
          element: lazyPage(() =>
            import('@/features/shared/pages/ProfilePage').then((module) => ({
              default: () => <module.default initialPane="account" />,
            })),
          ),
        },
        {
          path: 'community',
          element: lazyPage(() => import('@/features/community/StudioCommunityLayout')),
          children: [...communityPages, { path: '*', element: <Navigate to="/studio/community" replace /> }],
        },
      ],
    },
  ],
};

// ── ARTINU Console (SDD Module 4) ────────────────────────────────────────────
const consoleRoutes: RouteObject = {
  path: 'console',
  element: <ProtectedRoute roles={INTERNAL} />,
  errorElement: <RouteError />,
  children: [
    {
      element: lazyPage(() => import('@/features/console/ConsoleLayout')),
      children: [
        {
          index: true,
          element: lazyPage(() => import('@/features/console/pages/ConsoleOverviewPage')),
        },
        {
          path: 'orders',
          children: [
            {
              index: true,
              element: <ModuleRoute module="orders">{lazyPage(() => import('@/features/console/pages/ConsoleOrdersPage'))}</ModuleRoute>,
            },
            {
              // Finance opens a single order too: Accounts approves prices and
              // records payments. Status, scheduling and costs stay with Orders.
              path: ':orderId',
              element: (
                <ModuleRoute module={['orders', 'finance']}>
                  {lazyPage(() => import('@/features/console/pages/ConsoleOrderDetailPage'))}
                </ModuleRoute>
              ),
            },
          ],
        },
        {
          path: 'moderation',
          element: <ModuleRoute module="moderation" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleModerationPage')),
            },
          ],
        },
        {
          path: 'artists',
          element: <ModuleRoute module="artists" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleArtistsPage')),
            },
            {
              path: 'featured',
              element: lazyPage(() => import('@/features/console/pages/ConsoleFeaturedArtistsPage')),
            },
            {
              path: 'applications',
              element: lazyPage(() => import('@/features/console/pages/ConsoleApplicationsPage')),
            },
            {
              // One photographer's Community Guidelines record: warnings,
              // enforcement, and what they have uploaded. Reached from the
              // artists list rather than the sidebar — it is about a person,
              // not a section.
              path: ':artistId/moderation',
              element: lazyPage(
                () => import('@/features/console/pages/ConsoleModerationCasePage'),
              ),
            },
          ],
        },
        {
          path: 'spaces',
          element: <ModuleRoute module="spaces" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleSpacesPage')),
            },
            {
              path: 'consultations',
              element: lazyPage(() => import('@/features/console/pages/ConsoleConsultationsPage')),
            },
          ],
        },
        {
          path: 'printing',
          element: <ModuleRoute module="printing" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsolePrintingPage')),
            },
          ],
        },
        {
          path: 'payments',
          element: <ModuleRoute module="payments" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsolePaymentsPage')),
            },
          ],
        },
        {
          path: 'expenses',
          element: <ModuleRoute module="expenses" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleExpensesPage')),
            },
            {
              path: 'approvals',
              element: lazyPage(() => import('@/features/console/pages/ConsoleExpenseApprovalsPage')),
            },
          ],
        },
        {
          // The money view: dashboard and exports, the transaction register,
          // and the invoices issued. CEO and accounts.
          path: 'finance',
          element: <ModuleRoute module="finance" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleFinancePage')),
            },
            {
              path: 'transactions',
              element: lazyPage(() => import('@/features/console/pages/ConsoleTransactionsPage')),
            },
            {
              path: 'invoices',
              element: lazyPage(() => import('@/features/console/pages/ConsoleInvoicesPage')),
            },
          ],
        },
        {
          /*
            The GST page. GST is off in this version (GST_FEATURE_ENABLED on
            the server), so the page - GST collected by month - would only
            ever show zeroes. The address goes to Finance instead; the page
            stays in the code for when GST is turned on.
          */
          path: 'accounts',
          element: <ModuleRoute module="accounts" />,
          children: [{ index: true, element: <Navigate to="/console/finance" replace /> }],
        },
        {
          path: 'reports',
          element: <ModuleRoute module="reports" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleReportsPage')),
            },
          ],
        },
        {
          path: 'users',
          element: <ModuleRoute module="users" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleUsersPage')),
            },
            {
              path: 'employees',
              element: lazyPage(() => import('@/features/console/pages/ConsoleEmployeesPage')),
            },
            {
              path: 'audit',
              element: lazyPage(() => import('@/features/console/pages/ConsoleAuditPage')),
            },
            {
              // After the two fixed paths above, so "employees" and "audit"
              // are never read as a user id.
              path: ':userId',
              element: lazyPage(() => import('@/features/console/pages/ConsoleUserDetailPage')),
            },
          ],
        },
        {
          path: 'frames',
          element: <ModuleRoute module="printing" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleFramesPage')),
            },
          ],
        },
        {
          /*
            Administration → Notifications: sending one to an audience. It was
            mounted at `notifications`, the same path as the personal inbox
            below, and being declared first it always won - the inbox (and the
            bell, which links there) could not be reached from the Console.
          */
          path: 'send-notifications',
          element: <ModuleRoute module="announcements" />,
          children: [
            {
              index: true,
              element: lazyPage(
                () => import('@/features/console/pages/ConsoleAnnouncementsPage'),
              ),
            },
          ],
        },
        {
          path: 'content',
          element: <ModuleRoute module="content" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleContentPage')),
            },
            {
              path: 'manager',
              element: lazyPage(() => import('@/features/console/pages/ConsoleContentManagerPage')),
            },
            {
              path: 'sign-in-page',
              element: lazyPage(() => import('@/features/console/pages/ConsoleSigninPage')),
            },
            {
              // Under `content` because that is the only module manager, IT and
              // CEO all have — the three roles the announcement feature is for.
              path: 'announcements',
              element: lazyPage(
                () => import('@/features/console/pages/ConsoleAnnouncementsPage'),
              ),
            },
          ],
        },
        {
          path: 'locations',
          element: <ModuleRoute module="locations" />,
          children: [{ index: true, element: lazyPage(() => import('@/features/console/pages/ConsoleLocationsPage')) }],
        },
        {
          path: 'installations',
          element: <ModuleRoute module="locations" />,
          children: [{ index: true, element: lazyPage(() => import('@/features/console/pages/ConsoleInstallationsPage')) }],
        },
        {
          path: 'community',
          element: <ModuleRoute module="community" />,
          children: [
            { index: true, element: lazyPage(() => import('@/features/console/pages/ConsoleCommunityPage')) },
            {
              path: 'insights',
              // The CEO's alone (community.insights) inside a module the manager also has.
              element: (
                <PermissionRoute permission="community.insights" label="community insights">
                  {lazyPage(() => import('@/features/console/pages/ConsoleCommunityInsightsPage'))}
                </PermissionRoute>
              ),
            },
          ],
        },
        {
          path: 'system',
          element: <ModuleRoute module="system" />,
          children: [
            {
              index: true,
              element: lazyPage(() => import('@/features/console/pages/ConsoleSystemPage')),
            },
            {
              path: 'mail',
              element: lazyPage(() => import('@/features/console/pages/ConsoleMailPage')),
            },
          ],
        },
        {
          path: 'notifications',
          element: lazyPage(() => import('@/features/shared/pages/NotificationsPage')),
        },
        { path: 'profile', element: lazyPage(() => import('@/features/shared/pages/ProfilePage')) },
      ],
    },
  ],
};

/*
  Email confirmation, outside every guard.

  Two things had to be true and neither was. First, the route has to exist: the
  verification email has always linked to `/verify-email?token=…` and nothing was
  registered for that path, so every "Confirm email" button ARTINU ever sent
  landed on the 404 page.

  Second, it must not be guest-only. Registration signs the new owner in
  immediately, so the person clicking the link in their inbox is almost always
  already authenticated — inside `authRoutes` the GuestOnlyRoute wrapper would
  have redirected them away from the page whose entire job is to consume their
  token. It gets its own entry rather than joining a group for that reason.
*/
const verifyEmailRoute: RouteObject = {
  path: 'verify-email',
  errorElement: <RouteError />,
  element: lazyPage(() => import('@/features/auth/pages/VerifyEmailPage')),
};

/*
  Setting a new password, for exactly the same reason as verify-email above.

  This lived inside `authRoutes`, wrapped in GuestOnlyRoute, and the guard is
  wrong here. "Guest only" assumes anyone resetting a password is signed out,
  and that is not who clicks these links. The person who clicks is very often
  signed in already - on this machine, on an old session, or on the wrong
  account entirely, which is frequently WHY they are resetting. GuestOnlyRoute
  redirects them straight to a dashboard, the token is never consumed, and the
  reset link looks broken while being perfectly valid. The token then expires an
  hour later having never been used.

  `forgot-password` stays guest-only: that one you reach by choosing it, and if
  you are already signed in you do not need it.
*/
const resetPasswordRoute: RouteObject = {
  path: 'reset-password',
  errorElement: <RouteError />,
  element: lazyPage(() => import('@/features/auth/pages/ResetPasswordPage')),
};

/*
  Confirming an email address corrected by ARTINU support. Outside every guard
  for the same reasons as verify-email: the person clicking may be signed in,
  signed out, or signed in as someone else, and the token has to be spent
  either way.
*/
const confirmEmailChangeRoute: RouteObject = {
  path: 'confirm-email-change',
  errorElement: <RouteError />,
  element: lazyPage(() => import('@/features/auth/pages/ConfirmEmailChangePage')),
};

/*
  The photographer community: open to everyone - the feed, discovery, the map
  and ARTINU in Spaces work signed out - with its own three-column shell.
  Pages that need an account (activity, collections) say so themselves.
*/
const communityRoutes: RouteObject = {
  path: 'community',
  errorElement: <RouteError />,
  element: lazyPage(() => import('@/features/community/CommunityLayout')),
  children: [...communityPages, { path: '*', element: <Navigate to="/community" replace /> }],
};

export const router = createBrowserRouter([
  verifyEmailRoute,
  resetPasswordRoute,
  confirmEmailChangeRoute,
  authRoutes,
  accountRoutes,
  spaceRoutes,
  artistRoutes,
  consoleRoutes,
  communityRoutes,
  { path: '/', ...publicRoutes },
]);
