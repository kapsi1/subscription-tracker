'use client';

import { useSyncExternalStore } from 'react';
import { DEMO_SESSION_EVENT, isDemoSession } from '@/lib/demo-session';

function subscribe(onChange: () => void) {
  window.addEventListener(DEMO_SESSION_EVENT, onChange);
  return () => window.removeEventListener(DEMO_SESSION_EVENT, onChange);
}

/** Reactive "is this tab running a demo session" flag (always false during SSR). */
export function useIsDemoSession(): boolean {
  return useSyncExternalStore(subscribe, isDemoSession, () => false);
}
