import { BillingCycle } from '@prisma/client';
import { getTranslatedDefaultCategories } from '@subtracker/shared';
import { buildDemoData, DEMO_CURRENCY } from './demo-data';

describe('buildDemoData', () => {
  // Mid-month date far from month boundaries plus one near the end of a month.
  const dates = [new Date(2026, 11, 8, 14, 30), new Date(2027, 0, 31, 9, 0)];

  it.each(dates)('schedules every active subscription from today on (%s)', (now) => {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const { subscriptions } = buildDemoData(now, 'en');

    for (const sub of subscriptions.filter((s) => s.isActive)) {
      expect(sub.nextBillingDate.getTime()).toBeGreaterThanOrEqual(today.getTime());
    }
  });

  it.each(dates)('only creates past payments, oldest first (%s)', (now) => {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const { subscriptions } = buildDemoData(now, 'en');

    for (const sub of subscriptions) {
      const times = sub.paymentDates.map((d) => d.getTime());
      expect(times.every((t) => t < today.getTime())).toBe(true);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
    }
  });

  it('covers every billing cycle, has history and an inactive subscription', () => {
    const { subscriptions, standalonePayments } = buildDemoData(dates[0], 'en');

    const cycles = new Set(subscriptions.map((s) => s.billingCycle));
    expect(cycles).toEqual(
      new Set([
        BillingCycle.weekly,
        BillingCycle.monthly,
        BillingCycle.yearly,
        BillingCycle.custom,
      ]),
    );
    expect(subscriptions.some((s) => !s.isActive)).toBe(true);
    expect(subscriptions.every((s) => s.currency === DEMO_CURRENCY)).toBe(true);
    expect(subscriptions.filter((s) => s.paymentDates.length > 0).length).toBeGreaterThan(5);
    expect(standalonePayments.length).toBeGreaterThan(0);
  });

  it('has at least one payment due within the next week', () => {
    const now = dates[0];
    const inAWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
    const { subscriptions } = buildDemoData(now, 'en');

    expect(subscriptions.some((s) => s.isActive && s.nextBillingDate < inAWeek)).toBe(true);
  });

  it('creates reminders only for subscriptions with reminders enabled', () => {
    const { subscriptions } = buildDemoData(dates[0], 'en');

    for (const sub of subscriptions) {
      expect(sub.alerts.length > 0).toBe(sub.reminderEnabled);
    }
    expect(subscriptions.some((s) => s.reminderEnabled)).toBe(true);
  });

  it('uses translated category names that match the created categories', () => {
    const { categories, subscriptions } = buildDemoData(dates[0], 'pl');
    const expected = getTranslatedDefaultCategories('pl').map((c) => c.name);

    expect(categories.map((c) => c.name)).toEqual(expected);
    for (const sub of subscriptions) {
      expect(expected).toContain(sub.category);
    }
  });
});
