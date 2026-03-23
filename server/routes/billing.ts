import { Router, Response } from 'express';
import { getDb } from '../db.js';
import { AuthRequest } from '../types.js';
import { sendEmail, renderTemplate } from '../lib/mailer.js';

const router = Router();

const PLAN_PRICES: Record<string, number> = { 'Básico': 49, 'Pro': 99, 'Enterprise': 199 };

// GET /api/admin/billing/summary
router.get('/billing/summary', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const rows = db.prepare(`
      SELECT b.billing_status, b.price_monthly, b.next_billing_date
      FROM billing b
      JOIN users u ON u.id = b.user_id
      WHERE u.role NOT IN ('superadmin','subadmin')
    `).all() as any[];

    const mrr = rows
      .filter(r => r.billing_status === 'active')
      .reduce((s, r) => s + (r.price_monthly || 0), 0);
    const arr = Math.round(mrr * 12);
    const activeCount = rows.filter(r => r.billing_status === 'active').length;
    const overdueCount = rows.filter(r => r.billing_status === 'overdue').length;

    const nowPlus7 = new Date(Date.now() + 7 * 86400000).toISOString();
    const nowStr = new Date().toISOString();
    const upcomingCount = rows.filter(
      r => r.billing_status === 'active' && r.next_billing_date >= nowStr && r.next_billing_date <= nowPlus7
    ).length;

    res.json({ mrr, arr, activeCount, overdueCount, upcomingCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/billing
router.get('/billing', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const rows = db.prepare(`
      SELECT b.*, u.name, u.email, u.company,
        COALESCE(f.is_active, 1) as is_active
      FROM billing b
      JOIN users u ON u.id = b.user_id
      LEFT JOIN user_features f ON f.user_id = b.user_id
      WHERE u.role NOT IN ('superadmin','subadmin')
      ORDER BY b.next_billing_date ASC
    `).all();
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/admin/billing/:userId
router.put('/billing/:userId', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const { billingStatus, nextBillingDate, notes } = req.body;
    db.prepare(`
      UPDATE billing SET
        billing_status = COALESCE(?, billing_status),
        next_billing_date = COALESCE(?, next_billing_date),
        notes = COALESCE(?, notes)
      WHERE user_id = ?
    `).run(billingStatus ?? null, nextBillingDate ?? null, notes ?? null, req.params.userId);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/billing/:userId/pay
router.post('/billing/:userId/pay', async (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const nextDate = new Date(Date.now() + 30 * 86400000).toISOString();
    db.prepare(`
      UPDATE billing SET billing_status = 'active', next_billing_date = ? WHERE user_id = ?
    `).run(nextDate, req.params.userId);

    // Reactivate in user_features
    db.prepare("UPDATE user_features SET is_active = 1 WHERE user_id = ?").run(req.params.userId);

    // Send payment reminder email if client has email
    const user = db.prepare('SELECT email, name, company FROM users WHERE id = ?').get(req.params.userId) as any;
    const billing = db.prepare('SELECT plan, price_monthly FROM billing WHERE user_id = ?').get(req.params.userId) as any;
    if (user?.email && billing) {
      const tpl = renderTemplate('payment_reminder', {
        nombre_cliente: user.name || user.company || 'Cliente',
        plan: billing.plan,
        precio: String(billing.price_monthly),
        fecha_vencimiento: nextDate.split('T')[0],
      });
      if (tpl) sendEmail({ to: user.email, ...tpl, templateKey: 'payment_reminder' }).catch(() => {});
    }

    res.json({ success: true, nextBillingDate: nextDate });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/billing/:userId/suspend
router.post('/billing/:userId/suspend', async (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    db.prepare("UPDATE billing SET billing_status = 'cancelled' WHERE user_id = ?").run(req.params.userId);
    db.prepare("UPDATE user_features SET is_active = 0 WHERE user_id = ?").run(req.params.userId);

    const user = db.prepare('SELECT email, name, company FROM users WHERE id = ?').get(req.params.userId) as any;
    const billing = db.prepare('SELECT plan FROM billing WHERE user_id = ?').get(req.params.userId) as any;
    if (user?.email) {
      const tpl = renderTemplate('suspension', {
        nombre_cliente: user.name || user.company || 'Cliente',
        plan: billing?.plan || 'Básico',
      });
      if (tpl) sendEmail({ to: user.email, ...tpl, templateKey: 'suspension' }).catch(() => {});
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/billing/:userId/reactivate
router.post('/billing/:userId/reactivate', async (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const nextDate = new Date(Date.now() + 30 * 86400000).toISOString();
    db.prepare("UPDATE billing SET billing_status = 'active', next_billing_date = ? WHERE user_id = ?").run(nextDate, req.params.userId);
    db.prepare("UPDATE user_features SET is_active = 1 WHERE user_id = ?").run(req.params.userId);

    const user = db.prepare('SELECT email, name, company FROM users WHERE id = ?').get(req.params.userId) as any;
    const billing = db.prepare('SELECT plan FROM billing WHERE user_id = ?').get(req.params.userId) as any;
    if (user?.email) {
      const tpl = renderTemplate('reactivation', {
        nombre_cliente: user.name || user.company || 'Cliente',
        plan: billing?.plan || 'Básico',
      });
      if (tpl) sendEmail({ to: user.email, ...tpl, templateKey: 'reactivation' }).catch(() => {});
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export { PLAN_PRICES };
export default router;
