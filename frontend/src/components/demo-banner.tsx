'use client';

import { FlaskConical } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';

/** Persistent notice shown on every page of a demo session. */
export function DemoBanner() {
  const { t } = useTranslation();
  const { isDemo, logout } = useAuth();
  const router = useRouter();

  if (!isDemo) return null;

  const handleCreateAccount = () => {
    logout();
    router.push('/login?mode=register');
  };

  return (
    <div
      role="status"
      data-testid="demo-banner"
      className="w-full border-b bg-primary/10 text-sm flex justify-center"
    >
      <div className="flex w-full max-w-[1055px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <FlaskConical className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            <strong className="font-semibold">{t('demo.badge')}</strong>
            <span className="text-muted-foreground"> · {t('demo.bannerText')}</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="default" className="h-8" onClick={handleCreateAccount}>
            {t('demo.createAccount')}
          </Button>
          <Button size="sm" variant="outline" className="h-8" onClick={logout}>
            {t('demo.end')}
          </Button>
        </div>
      </div>
    </div>
  );
}
