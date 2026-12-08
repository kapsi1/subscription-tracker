import { AlertType, BillingCycle, ReminderUnit } from '@prisma/client';
import { getTranslatedDefaultCategories } from '@subtracker/shared';
import { calculateNextBillingDate } from '../subscriptions/utils/billing-date.util';

/**
 * Synthetic dataset for demo sessions. Everything is generated relative to `now`
 * so the dashboard, calendar and forecast always look "live".
 *
 * Billing dates are produced by the same `calculateNextBillingDate` used by the
 * payment cron, so demo data follows exactly the same rules as real data.
 */

export const DEMO_CURRENCY = 'USD';
export const DEMO_MONTHLY_BUDGET = 400;

/** Index into DEFAULT_CATEGORIES (shared), resolved to a translated name per language. */
const CAT = {
  entertainment: 0,
  productivity: 1,
  cloud: 2,
  development: 3,
  professional: 4,
  health: 5,
  utilities: 7,
  services: 8,
  education: 9,
  other: 10,
} as const;

interface DemoSubscriptionTemplate {
  name: string;
  amount: number;
  billingCycle: BillingCycle;
  category: number;
  /** First billing date, relative to today. */
  start: { monthsAgo?: number; weeksAgo?: number; dayOffset: number };
  billingDays?: number[];
  isActive?: boolean;
  reminderDays?: number;
}

const TEMPLATES: DemoSubscriptionTemplate[] = [
  {
    name: 'Video Streaming Premium',
    amount: 15.99,
    billingCycle: BillingCycle.monthly,
    category: CAT.entertainment,
    start: { monthsAgo: 5, dayOffset: 2 },
    reminderDays: 3,
  },
  {
    name: 'Music Unlimited',
    amount: 10.99,
    billingCycle: BillingCycle.monthly,
    category: CAT.entertainment,
    start: { monthsAgo: 5, dayOffset: -9 },
  },
  {
    name: 'Cloud Storage 2 TB',
    amount: 9.99,
    billingCycle: BillingCycle.monthly,
    category: CAT.cloud,
    start: { monthsAgo: 4, dayOffset: 12 },
  },
  {
    name: 'Code Hosting Pro',
    amount: 4,
    billingCycle: BillingCycle.monthly,
    category: CAT.development,
    start: { monthsAgo: 3, dayOffset: 6 },
  },
  {
    name: 'Office Suite',
    amount: 99.99,
    billingCycle: BillingCycle.yearly,
    category: CAT.productivity,
    start: { monthsAgo: 9, dayOffset: 0 },
    reminderDays: 7,
  },
  {
    name: 'Password Vault',
    amount: 35.88,
    billingCycle: BillingCycle.yearly,
    category: CAT.productivity,
    start: { monthsAgo: 13, dayOffset: 18 },
  },
  {
    name: 'Gym Membership',
    amount: 39,
    billingCycle: BillingCycle.monthly,
    category: CAT.health,
    start: { monthsAgo: 5, dayOffset: -3 },
  },
  {
    name: 'Language Lessons',
    amount: 12.99,
    billingCycle: BillingCycle.monthly,
    category: CAT.education,
    start: { monthsAgo: 2, dayOffset: 20 },
  },
  {
    name: 'Home Internet',
    amount: 49.99,
    billingCycle: BillingCycle.monthly,
    category: CAT.utilities,
    start: { monthsAgo: 5, dayOffset: 9 },
    reminderDays: 2,
  },
  {
    name: 'Mobile Plan',
    amount: 25,
    billingCycle: BillingCycle.monthly,
    category: CAT.utilities,
    start: { monthsAgo: 5, dayOffset: -14 },
  },
  {
    name: 'Professional Network',
    amount: 29.99,
    billingCycle: BillingCycle.monthly,
    category: CAT.professional,
    start: { monthsAgo: 3, dayOffset: 4 },
  },
  {
    name: 'Coffee Beans Delivery',
    amount: 14.5,
    billingCycle: BillingCycle.weekly,
    category: CAT.other,
    start: { weeksAgo: 8, dayOffset: 1 },
  },
  {
    name: 'Cleaning Service',
    amount: 60,
    billingCycle: BillingCycle.custom,
    category: CAT.services,
    start: { monthsAgo: 3, dayOffset: 0 },
    billingDays: [1, 15],
  },
  {
    name: 'Online Course Platform',
    amount: 29,
    billingCycle: BillingCycle.monthly,
    category: CAT.education,
    start: { monthsAgo: 6, dayOffset: 5 },
    isActive: false,
  },
];

export interface DemoSubscriptionData {
  name: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
  billingDays: number[];
  nextBillingDate: Date;
  category: string;
  isActive: boolean;
  reminderEnabled: boolean;
  reminderDays: number;
  alerts: Array<{ type: AlertType; daysBefore: number; unit: ReminderUnit }>;
  /** Past billing dates, oldest first. */
  paymentDates: Date[];
}

export interface DemoData {
  categories: Array<{ name: string; color: string; icon: string; order: number }>;
  subscriptions: DemoSubscriptionData[];
  standalonePayments: Array<{ subscriptionName: string; amount: number; paidAt: Date }>;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function resolveStartDate(today: Date, template: DemoSubscriptionTemplate): Date {
  const { monthsAgo = 0, weeksAgo = 0, dayOffset } = template.start;

  if (template.billingDays?.length) {
    // Custom cycles start on their first billing day, a few months back.
    const firstDay = Math.min(...template.billingDays);
    return new Date(today.getFullYear(), today.getMonth() - monthsAgo, firstDay);
  }

  const anchor = new Date(today);
  anchor.setDate(anchor.getDate() + dayOffset - weeksAgo * 7);
  // Keep the day of month <= 28 so monthly/yearly steps never need clamping.
  const day = Math.min(anchor.getDate(), 28);
  return new Date(anchor.getFullYear(), anchor.getMonth() - monthsAgo, day);
}

/**
 * Walks the billing schedule from the start date: every date before today becomes
 * a past payment, the first date from today on becomes `nextBillingDate`.
 */
function buildSchedule(today: Date, template: DemoSubscriptionTemplate) {
  const paymentDates: Date[] = [];
  let date = resolveStartDate(today, template);

  // Bounded loop as a safety net against a misconfigured template.
  for (let i = 0; i < 100 && date < today; i++) {
    paymentDates.push(date);
    date = calculateNextBillingDate(
      template.billingCycle,
      date,
      null,
      template.billingDays ?? [],
      1,
      'before',
    );
  }

  return { paymentDates, nextBillingDate: date };
}

export function buildDemoData(now: Date, language: string): DemoData {
  const today = startOfDay(now);
  const translatedCategories = getTranslatedDefaultCategories(language);

  const subscriptions = TEMPLATES.map((template): DemoSubscriptionData => {
    const { paymentDates, nextBillingDate } = buildSchedule(today, template);
    const isActive = template.isActive ?? true;
    // A cancelled subscription keeps its history but stops two cycles ago.
    const history = isActive ? paymentDates : paymentDates.slice(0, -2);
    const reminderEnabled = template.reminderDays !== undefined;

    return {
      name: template.name,
      amount: template.amount,
      currency: DEMO_CURRENCY,
      billingCycle: template.billingCycle,
      billingDays: template.billingDays ?? [],
      nextBillingDate,
      category: translatedCategories[template.category].name,
      isActive,
      reminderEnabled,
      reminderDays: template.reminderDays ?? 3,
      alerts: reminderEnabled
        ? [
            {
              type: AlertType.email,
              daysBefore: template.reminderDays as number,
              unit: ReminderUnit.days,
            },
          ]
        : [],
      paymentDates: history,
    };
  });

  const conferenceDate = new Date(today);
  conferenceDate.setDate(conferenceDate.getDate() - 40);

  return {
    categories: translatedCategories.map((category, order) => ({ ...category, order })),
    subscriptions,
    standalonePayments: [
      { subscriptionName: 'Conference Ticket', amount: 149, paidAt: conferenceDate },
    ],
  };
}
