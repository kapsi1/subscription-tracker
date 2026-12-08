'use client';

import { FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Replaces credential and account-deletion sections while a demo session is active. */
export function DemoProfileNotice() {
  const { t } = useTranslation();

  return (
    <Card className="shadow-sm" data-testid="demo-profile-notice">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <FlaskConical className="w-5 h-5 text-primary" />
          </div>
          <div>
            <CardTitle>{t('demo.profileTitle')}</CardTitle>
            <CardDescription>{t('demo.profileDesc')}</CardDescription>
          </div>
        </div>
      </CardHeader>
    </Card>
  );
}
