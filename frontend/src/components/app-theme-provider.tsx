'use client';

import { ThemeProvider, useTheme } from 'next-themes';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useIsDemoSession } from '@/hooks/use-demo-session';
import { DEMO_THEME_KEY } from '@/lib/demo-session';

/**
 * next-themes (0.4.x) always persists `setTheme` to localStorage and reads its
 * storage key only on mount. In a demo session the theme must live only as long
 * as the tab, so we keep it in sessionStorage and apply it via `forcedTheme`,
 * which next-themes renders without touching localStorage.
 */

interface DemoThemeContextValue {
  isDemo: boolean;
  demoTheme: string;
  setDemoTheme: (theme: string) => void;
}

const DemoThemeContext = createContext<DemoThemeContextValue | null>(null);

function readDemoTheme(): string {
  try {
    return window.sessionStorage.getItem(DEMO_THEME_KEY) || 'system';
  } catch {
    return 'system';
  }
}

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const isDemo = useIsDemoSession();
  const [demoTheme, setDemoThemeState] = useState('system');

  useEffect(() => {
    setDemoThemeState(isDemo ? readDemoTheme() : 'system');
  }, [isDemo]);

  const setDemoTheme = useCallback((theme: string) => {
    setDemoThemeState(theme);
    try {
      window.sessionStorage.setItem(DEMO_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo(
    () => ({ isDemo, demoTheme, setDemoTheme }),
    [isDemo, demoTheme, setDemoTheme],
  );

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem={true}
      forcedTheme={isDemo ? demoTheme : undefined}
    >
      <DemoThemeContext.Provider value={value}>{children}</DemoThemeContext.Provider>
    </ThemeProvider>
  );
}

/** Drop-in replacement for next-themes' `useTheme` that respects demo sessions. */
export function useAppTheme() {
  const nextTheme = useTheme();
  const demo = useContext(DemoThemeContext);

  if (!demo?.isDemo) {
    return {
      theme: nextTheme.theme,
      resolvedTheme: nextTheme.resolvedTheme,
      setTheme: nextTheme.setTheme as (theme: string) => void,
    };
  }

  // forcedTheme 'system' resolves to the OS preference (systemTheme).
  const resolvedTheme = demo.demoTheme === 'system' ? nextTheme.systemTheme : demo.demoTheme;
  return { theme: demo.demoTheme, resolvedTheme, setTheme: demo.setDemoTheme };
}
