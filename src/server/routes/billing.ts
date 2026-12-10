import { Hono } from 'hono';
import { desc, eq, and } from 'drizzle-orm';
import { invoices, subscriptions, users } from '../db/schema';
import { newId } from '../lib/crypto';
import { nowSec } from '../lib/time';
import { logEvent } from '../lib/events';
import { ApiError, readJson, requireUser, type AppEnv } from '../http';
import { PLANS, isPlanId } from '../../shared/plans';
import { effectivePlan } from './account';

const r = new Hono<AppEnv>();

const providersOf = (p: AppEnv['Bindings']['payments']) => ({ click: !!p.click, payme: !!p.payme, uzum: !!p.uzum });

r.get('/billing', async (c) => {
  const u = requireUser(c);
  const sub = await c.env.db.select().from(subscriptions).where(and(eq(subscriptions.userId, u.id), eq(subscriptions.status, 'active'))).orderBy(desc(subscriptions.createdAt)).get();
  const inv = await c.env.db.select().from(invoices).where(eq(invoices.userId, u.id)).orderBy(desc(invoices.createdAt)).limit(100);
  return c.json({
    plan: effectivePlan(u), planUntil: u.planUntil,
    subscription: sub ? { plan: sub.plan, period: sub.period, status: sub.status, currentPeriodEnd: sub.currentPeriodEnd } : null,
    invoices: inv.map((i) => ({ id: i.id, number: i.number, plan: i.plan, period: i.period, amount: i.amount / 100, status: i.status, provider: i.provider, createdAt: i.createdAt, paidAt: i.paidAt })),
    providers: providersOf(c.env.payments),
  });
});

/**
 * Оформление оплаты. Пока мерчант-ключей нет — честный 503 payments_unavailable,
 * счёт не создаётся и тариф не меняется.
 */
r.post('/billing/checkout', async (c) => {
  const u = requireUser(c);
  const b = await readJson(c);
  if (!isPlanId(b.plan) || b.plan === 'free') throw new ApiError(422, 'plan_invalid');
  if (b.period !== 'month' && b.period !== 'year') throw new ApiError(422, 'period_invalid');
  const provider = b.provider;
  if (provider !== 'click' && provider !== 'payme' && provider !== 'uzum') throw new ApiError(422, 'provider_invalid');
  const impl = c.env.payments[provider];
  if (!impl) throw new ApiError(503, 'payments_unavailable');
  const plan = PLANS[b.plan];
  const months = b.period === 'year' ? 12 : 1;
  const amount = (b.period === 'year' ? plan.priceYearMonthly : plan.priceMonth) * months * 100;
  const id = newId();
  const now = nowSec();
  const number = `QR2-${new Date(now * 1000).getUTCFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  await c.env.db.insert(invoices).values({ id, number, userId: u.id, plan: plan.id, period: b.period, amount, status: 'pending', provider, createdAt: now });
  const returnUrl = `https://${c.env.selfHosts[0]}/app/billing?invoice=${id}`;
  const url = await impl.createPaymentUrl({ id, number, amount, plan: plan.id, period: b.period }, returnUrl);
  return c.json({ invoiceId: id, number, url }, 201);
});

r.get('/billing/invoices/:id', async (c) => {
  const u = requireUser(c);
  const i = await c.env.db.select().from(invoices).where(and(eq(invoices.id, c.req.param('id')), eq(invoices.userId, u.id))).get();
  if (!i) throw new ApiError(404, 'not_found');
  return c.json({ id: i.id, number: i.number, status: i.status, amount: i.amount / 100, plan: i.plan, period: i.period });
});

/** Уведомления платёжных систем. Тариф включается только здесь — по подтверждению провайдера. */
r.post('/billing/callback/:provider', async (c) => {
  const p = c.req.param('provider');
  const impl = p === 'click' || p === 'payme' || p === 'uzum' ? c.env.payments[p] : undefined;
  if (!impl) throw new ApiError(404, 'not_found');
  const { response, paidInvoiceId, providerTx } = await impl.handleCallback(c.req.raw);
  if (paidInvoiceId) {
    const inv = await c.env.db.select().from(invoices).where(eq(invoices.id, paidInvoiceId)).get();
    if (!inv) throw new Error(`provider ${p} confirmed unknown invoice ${paidInvoiceId}`);
    if (inv.status !== 'paid') {
      const now = nowSec();
      const u = await c.env.db.select().from(users).where(eq(users.id, inv.userId)).get();
      if (!u) throw new Error(`invoice ${inv.id} owner missing`);
      const base = u.plan === inv.plan && u.planUntil && u.planUntil > now ? u.planUntil : now;
      const until = base + (inv.period === 'year' ? 365 : 30) * 86400;
      await c.env.db.update(invoices).set({ status: 'paid', paidAt: now, providerTx }).where(eq(invoices.id, inv.id));
      await c.env.db.update(subscriptions).set({ status: 'cancelled' }).where(and(eq(subscriptions.userId, u.id), eq(subscriptions.status, 'active')));
      await c.env.db.insert(subscriptions).values({ id: newId(), userId: u.id, plan: inv.plan, period: inv.period, status: 'active', currentPeriodEnd: until, createdAt: now });
      await c.env.db.update(users).set({ plan: inv.plan, planUntil: until }).where(eq(users.id, u.id));
      logEvent(c.env, u.id, 'payment', { plan: inv.plan, period: inv.period, amount: inv.amount / 100, provider: p });
      logEvent(c.env, u.id, 'plan_change', { plan: inv.plan, until, by: 'payment' });
    }
  }
  return response;
});

export default r;
