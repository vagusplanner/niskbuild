/** Paths restricted to platform owners (firstparty.admin + VP studio) */
export const PLATFORM_OWNER_PATH_PREFIXES = [
  '/admin/layer-overview',
  '/admin/tenants',
  '/admin/apps',
  '/admin/marketplace',
  '/admin',
  '/admin/users',
  '/admin/support',
  '/admin/insights',
  '/admin/analytics',
  '/admin/social',
  '/builder/vagus-planner',
  '/vagus-planner',
] as const;

/**
 * App Store–required public legal pages under /vagus-planner/*.
 * Must stay unauthenticated and must NOT inherit the /vagus-planner platform-owner gate.
 */
export const VAGUS_PLANNER_PUBLIC_LEGAL_PATHS = [
  '/vagus-planner/privacy',
  '/vagus-planner/terms',
] as const;

export function isVagusPlannerPublicLegalPath(pathname: string) {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return (VAGUS_PLANNER_PUBLIC_LEGAL_PATHS as readonly string[]).includes(normalized);
}

export function isPlatformOwnerPath(pathname: string) {
  if (isVagusPlannerPublicLegalPath(pathname)) return false;
  return PLATFORM_OWNER_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export const PUBLIC_PATHS = [
  '/',
  '/landing',
  '/landing-v2',
  '/login',
  '/signup',
  '/reset-password',
  '/auth/callback',
  '/auth/continue',
  '/pricing',
  '/privacy',
  '/terms',
  '/games',
  '/dev/full-app-preview-spike',
  '/dev/full-app-builder-preview',
  ...VAGUS_PLANNER_PUBLIC_LEGAL_PATHS,
];

/** Public shareable preview pages (no auth) */
export function isPreviewPath(pathname: string) {
  return pathname.startsWith('/preview/');
}

/** Team invite accept links (public so email recipients can open before login) */
export function isInvitePath(pathname: string) {
  return pathname === '/invite' || pathname.startsWith('/invite/');
}

/** VP deploy bundle proxy (public Storage-backed assets, no auth) */
export function isVpDeployBundlePath(pathname: string) {
  return pathname.startsWith('/vp-deploy/');
}

/** Tenant runtime + offline pages + branded PWA manifest (no auth) */
export function isTenantRuntimePath(pathname: string) {
  return (
    pathname === '/system/nodes-offline' ||
    pathname === '/tenant-manifest' ||
    pathname.startsWith('/app-runtime-engines/')
  );
}

/** Paths free users may access before phone verification */
export const PHONE_VERIFY_EXEMPT_PATHS = [
  '/verify-phone',
  '/dashboard/settings',
  '/settings',
  '/docs',
  '/brand',
  '/pricing',
  '/login',
  '/auth/callback',
  '/auth/continue',
  ...PUBLIC_PATHS,
];

export const AUTH_PATH_PREFIXES = ['/dashboard', '/docs', '/nps'];

/** Paid subscription required */
export const PAID_PATH_PREFIXES = ['/marketplace', '/admin'];

export const PAID_TIERS = [
  'starter',
  'key',
  'creator',
  'basic',
  'pro',
  'agency',
  'scale',
  'white_label',
  'team_enterprise',
  'sovereign',
] as const;

export function isPublicPath(pathname: string) {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const publicPaths = PUBLIC_PATHS as readonly string[];
  // /pricing and marketing children (/pricing/compare) must stay pre-signup public
  if (normalized === '/pricing' || normalized.startsWith('/pricing/')) {
    return true;
  }
  return (
    publicPaths.includes(pathname) ||
    publicPaths.includes(normalized) ||
    isVagusPlannerPublicLegalPath(pathname) ||
    isPreviewPath(pathname) ||
    isInvitePath(pathname) ||
    isVpDeployBundlePath(pathname)
  );
}

/** Public files from /public — must not be gated behind auth (PWA manifest, robots, etc.) */
export function isStaticPublicAsset(pathname: string) {
  return (
    pathname === '/site.webmanifest' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    /\.(?:webmanifest|ico|json|txt|xml|woff2?|wasm)$/i.test(pathname)
  );
}

/** Shift AI pages parents/students open without a NiskBuild session. */
export function isShiftAiUnauthenticatedPath(pathname: string) {
  return (
    pathname === '/builder/shift-ai/signup' ||
    pathname.startsWith('/builder/shift-ai/signup/') ||
    pathname.startsWith('/builder/shift-ai/parent/') ||
    pathname.startsWith('/builder/shift-ai/mentor/')
  );
}

/** Paths that must never require NiskBuild login (shared previews, bundle proxy, etc.) */
export function isAuthExemptPath(pathname: string) {
  return (
    isPublicPath(pathname) ||
    isPreviewPath(pathname) ||
    isInvitePath(pathname) ||
    isTenantRuntimePath(pathname) ||
    isVpDeployBundlePath(pathname) ||
    isStaticPublicAsset(pathname) ||
    isShiftAiUnauthenticatedPath(pathname)
  );
}

export function isAuthOnlyPath(pathname: string) {
  return AUTH_PATH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isPaidPath(pathname: string) {
  return PAID_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function hasPaidTier(tier: string | null | undefined) {
  return !!tier && PAID_TIERS.includes(tier as (typeof PAID_TIERS)[number]);
}

export function isPhoneVerifyExemptPath(pathname: string) {
  return PHONE_VERIFY_EXEMPT_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}
