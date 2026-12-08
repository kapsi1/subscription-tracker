import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  appStorage,
  clearAuthTokens,
  DEMO_SESSION_EVENT,
  endDemoSession,
  getAccessToken,
  isDemoSession,
  setAuthTokens,
  startDemoSession,
} from './demo-session';

/** Minimal in-memory Storage: the jsdom one is shadowed by Node's global in some versions. */
function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, String(value));
    },
  };
}

describe('demo-session', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses localStorage outside of a demo session', () => {
    setAuthTokens('real-token', 'real-refresh');
    appStorage.setItem('app-accent-color', 'Rose');

    expect(isDemoSession()).toBe(false);
    expect(getAccessToken()).toBe('real-token');
    expect(localStorage.getItem('refreshToken')).toBe('real-refresh');
    expect(localStorage.getItem('app-accent-color')).toBe('Rose');
    expect(sessionStorage.length).toBe(0);
  });

  it('keeps the demo token and preferences in sessionStorage only', () => {
    localStorage.setItem('accessToken', 'real-token');
    localStorage.setItem('app-accent-color', 'Rose');

    startDemoSession('demo-token');
    appStorage.setItem('app-accent-color', 'Emerald');
    appStorage.setItem('i18nextLng', 'pl');

    expect(isDemoSession()).toBe(true);
    expect(getAccessToken()).toBe('demo-token');
    expect(appStorage.getItem('app-accent-color')).toBe('Emerald');
    // The real account in other tabs is untouched.
    expect(localStorage.getItem('accessToken')).toBe('real-token');
    expect(localStorage.getItem('app-accent-color')).toBe('Rose');
    expect(localStorage.getItem('i18nextLng')).toBeNull();
  });

  it('clearAuthTokens in a demo session never removes the real token', () => {
    localStorage.setItem('accessToken', 'real-token');
    startDemoSession('demo-token');

    clearAuthTokens();

    expect(sessionStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('accessToken')).toBe('real-token');
  });

  it('endDemoSession removes demo data but keeps unrelated per-tab keys', () => {
    sessionStorage.setItem('backend_ready', 'true');
    startDemoSession('demo-token');
    appStorage.setItem('app-accent-color', 'Emerald');

    endDemoSession();

    expect(isDemoSession()).toBe(false);
    expect(sessionStorage.getItem('accessToken')).toBeNull();
    expect(sessionStorage.getItem('app-accent-color')).toBeNull();
    expect(sessionStorage.getItem('backend_ready')).toBe('true');
  });

  it('a real sign-in replaces a demo session in the same tab', () => {
    startDemoSession('demo-token');

    setAuthTokens('real-token');

    expect(isDemoSession()).toBe(false);
    expect(sessionStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('accessToken')).toBe('real-token');
  });

  it('notifies listeners when the demo session starts and ends', () => {
    const listener = vi.fn();
    window.addEventListener(DEMO_SESSION_EVENT, listener);

    startDemoSession('demo-token');
    endDemoSession();

    expect(listener).toHaveBeenCalledTimes(2);
    window.removeEventListener(DEMO_SESSION_EVENT, listener);
  });
});
