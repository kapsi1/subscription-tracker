/**
 * Demo session storage routing.
 *
 * A demo session lives only as long as the browser tab: its token and every
 * client-side preference (accent, theme, language) go to `sessionStorage`
 * instead of `localStorage`. This also keeps a demo running in one tab from
 * overwriting the real account that may be signed in in another tab.
 */

const DEMO_FLAG_KEY = 'demoSession';
const ACCESS_TOKEN_KEY = 'accessToken';
const REFRESH_TOKEN_KEY = 'refreshToken';
export const DEMO_SESSION_EVENT = 'demo-session-change';
export const DEMO_THEME_KEY = 'demo-theme';

function safeStorage(kind: 'local' | 'session'): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return kind === 'local' ? globalThis.localStorage : globalThis.sessionStorage;
  } catch {
    return null;
  }
}

export function isDemoSession(): boolean {
  try {
    return safeStorage('session')?.getItem(DEMO_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

/** Storage for the current session: per-tab in demo mode, persistent otherwise. */
function activeStorage(): Storage | null {
  return isDemoSession() ? safeStorage('session') : safeStorage('local');
}

export const appStorage = {
  getItem(key: string): string | null {
    try {
      return activeStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      activeStorage()?.setItem(key, value);
    } catch {
      // Storage full or blocked: preferences are a convenience, ignore.
    }
  },
  removeItem(key: string): void {
    try {
      activeStorage()?.removeItem(key);
    } catch {
      // ignore
    }
  },
};

export function getAccessToken(): string | null {
  return appStorage.getItem(ACCESS_TOKEN_KEY);
}

/** Stores tokens of a regular (non-demo) sign-in. */
export function setAuthTokens(accessToken: string, refreshToken?: string): void {
  // A real sign-in always replaces a demo session running in this tab.
  if (isDemoSession()) endDemoSession();
  appStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) appStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

/** Clears the tokens of the current session only (never touches the other mode). */
export function clearAuthTokens(): void {
  appStorage.removeItem(ACCESS_TOKEN_KEY);
  appStorage.removeItem(REFRESH_TOKEN_KEY);
}

function notifyChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DEMO_SESSION_EVENT));
  }
}

export function startDemoSession(accessToken: string): void {
  const session = safeStorage('session');
  if (!session) throw new Error('sessionStorage is not available');
  session.setItem(DEMO_FLAG_KEY, '1');
  session.setItem(ACCESS_TOKEN_KEY, accessToken);
  notifyChange();
}

/** Drops everything the demo stored in this tab. */
export function endDemoSession(): void {
  const session = safeStorage('session');
  if (session && isDemoSession()) {
    // Keep unrelated per-tab keys (e.g. backend_ready) but remove demo data.
    for (const key of [
      DEMO_FLAG_KEY,
      ACCESS_TOKEN_KEY,
      REFRESH_TOKEN_KEY,
      DEMO_THEME_KEY,
      'app-accent-color',
      'app-accent-history',
      'i18nextLng',
    ]) {
      session.removeItem(key);
    }
  }
  notifyChange();
}
