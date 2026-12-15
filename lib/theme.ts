export type ThemePreference = 'dark' | 'light' | 'system';

export const THEME_STORAGE_KEY = 'niskbuild-theme';

export function resolveTheme(_pref: ThemePreference): 'light' {
  return 'light';
}

export function getStoredTheme(): ThemePreference {
  return 'light';
}

export const APPEARANCE_STORAGE_KEY = 'nb:appearance';

/** App areas shown off-white by default (dark top bar like the Marketplace). */
export const PARCHMENT_PATH_PREFIXES = [
  '/dashboard',
  '/projects',
  '/deployments',
  '/settings',
  '/marketplace',
  '/templates',
  '/docs',
  '/tips',
  '/brand',
  '/admin',
  '/invite',
  '/nps',
];

export function isParchmentPath(pathname: string): boolean {
  return PARCHMENT_PATH_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

/** stored: 'dark' means the user chose dark; anything else uses the default (off-white). */
export function appearanceForPath(pathname: string, stored: string | null): 'parchment' | null {
  if (!isParchmentPath(pathname)) return null;
  return stored === 'dark' ? null : 'parchment';
}
