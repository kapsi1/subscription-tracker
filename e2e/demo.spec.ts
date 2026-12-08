import { expect, type Page, test } from '@playwright/test';
import { Client } from 'pg';
import { cleanupUser } from './test-utils';

const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5433/subscription_tracker?schema=public';

async function countUsers(email: string): Promise<number> {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    const res = await client.query('SELECT COUNT(*)::int AS n FROM "User" WHERE email = $1', [email]);
    return res.rows[0].n;
  } finally {
    await client.end();
  }
}

const API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:3001';

/** Starts a demo from the login page and returns the demo user's email (from the JWT). */
async function startDemo(page: Page): Promise<string> {
  await page.goto('/login');
  const responsePromise = page.waitForResponse(
    (resp) => resp.url().endsWith('/auth/demo') && resp.request().method() === 'POST',
  );
  await page.getByTestId('start-demo').click();
  const response = await responsePromise;
  expect(response.status()).toBe(201);
  const { accessToken } = await response.json();
  const payload = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString());
  await page.waitForURL('**/dashboard', { timeout: 30000 });
  return payload.email as string;
}

test.describe('Demo mode', () => {
  const demoEmails: string[] = [];

  test.afterAll(async () => {
    for (const email of demoEmails) {
      await cleanupUser(email);
    }
  });

  test('starts from the login page with synthetic data and a banner', async ({ page }) => {
    demoEmails.push(await startDemo(page));

    await expect(page.getByTestId('demo-banner')).toBeVisible();
    await page.goto('/manage/subscriptions');
    await expect(page.getByText('Video Streaming Premium').first()).toBeVisible();
    await expect(page.getByText('Cleaning Service').first()).toBeVisible();
  });

  test('keeps changes for the tab only: survive reload, not a new tab', async ({
    page,
    context,
  }) => {
    demoEmails.push(await startDemo(page));

    await page.goto('/settings/preferences');
    const patchPromise = page.waitForResponse(
      (resp) => resp.url().includes('/users/settings') && resp.request().method() === 'PATCH',
    );
    await page.getByTitle('Crimson').click();
    await patchPromise;

    const storage = await page.evaluate(() => ({
      session: sessionStorage.getItem('app-accent-color'),
      local: localStorage.getItem('app-accent-color'),
      localToken: localStorage.getItem('accessToken'),
    }));
    expect(storage.session).toBe('Crimson');
    expect(storage.local).toBeNull();
    expect(storage.localToken).toBeNull();

    // Same tab: the demo (and its changes) survive a reload.
    await page.reload();
    await expect(page.getByTestId('demo-banner')).toBeVisible();
    const accent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
    );
    expect(accent).not.toBe('');

    // A new tab has its own sessionStorage: no demo session there.
    const otherTab = await context.newPage();
    await otherTab.goto('/dashboard');
    await otherTab.waitForURL('**/login', { timeout: 30000 });
    await expect(otherTab.getByTestId('start-demo')).toBeVisible();
  });

  test('does not replace a real session signed in in another tab', async ({ page, context }) => {
    const realEmail = `testuser-demo-${Date.now()}-${Math.floor(Math.random() * 1000)}@example.com`;
    try {
      await page.goto('/login');
      await page.getByRole('button', { name: 'Switch to Register' }).click();
      await page.getByLabel('Full Name').fill('Real User');
      await page.getByLabel('Email').fill(realEmail);
      await page.getByLabel('Password').fill('StrongPassword123!');
      await page.getByRole('button', { name: 'Create Account' }).click();
      await page.waitForURL('**/dashboard', { timeout: 30000 });
      const realToken = await page.evaluate(() => localStorage.getItem('accessToken'));

      // A second tab of the same browser shares localStorage with the real session.
      const demoTab = await context.newPage();
      demoEmails.push(await startDemo(demoTab));
      await expect(demoTab.getByTestId('demo-banner')).toBeVisible();

      await page.reload();
      await expect(page.getByTestId('demo-banner')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('accessToken'))).toBe(realToken);
    } finally {
      await cleanupUser(realEmail);
    }
  });

  test('restricts credential changes and ends the demo removing its data', async ({ page }) => {
    const email = await startDemo(page);
    demoEmails.push(email);

    await page.goto('/settings/profile');
    await expect(page.getByTestId('demo-profile-notice')).toBeVisible();
    await expect(page.getByLabel('Current Password')).toHaveCount(0);

    // The API refuses restricted actions for demo users as well.
    const demoToken = await page.evaluate(() => sessionStorage.getItem('accessToken'));
    const res = await page.request.patch(`${API_URL}/users/change-password`, {
      headers: { Authorization: `Bearer ${demoToken}` },
      data: { currentPassword: 'x', newPassword: 'whatever123' },
    });
    expect(res.status()).toBe(403);

    await page.getByRole('button', { name: 'End demo' }).click();
    await page.waitForURL('**/login', { timeout: 30000 });
    await expect.poll(() => countUsers(email), { timeout: 10000 }).toBe(0);
    expect(await page.evaluate(() => sessionStorage.getItem('accessToken'))).toBeNull();
  });
});
