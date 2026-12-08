'use client';

import { useEffect, useRef } from 'react';
import { useAppTheme } from '@/components/app-theme-provider';
import { useAuth } from '@/components/auth-provider';
import { ACCENT_COLORS, applyAccentColor } from '@/lib/appearance-utils';
import { appStorage } from '@/lib/demo-session';

export function AppearanceInitializer() {
  const { user } = useAuth();
  const { theme, setTheme } = useAppTheme();
  const isInitializedRef = useRef(false);

  // Initial load from localStorage for zero-flicker
  useEffect(() => {
    const cached = appStorage.getItem('app-accent-color');
    if (cached) {
      const found = ACCENT_COLORS.find((c) => c.name === cached);
      if (found) {
        applyAccentColor(found);
      }
    }
  }, []);

  // Synchronize with user settings from backend
  useEffect(() => {
    if (!user || isInitializedRef.current) return;

    if (user.theme && (theme === 'system' || !theme)) {
      if (theme !== user.theme) {
        setTheme(user.theme);
      }
    }

    if (user.accentColor) {
      const found = ACCENT_COLORS.find((c) => c.name === user.accentColor);
      if (found) {
        applyAccentColor(found);
        appStorage.setItem('app-accent-color', found.name);
      }
    }

    isInitializedRef.current = true;
  }, [user, theme, setTheme]);

  return null;
}
