import { Router, Response } from 'express';
import { getDb } from '../db.js';
import { AuthRequest } from '../types.js';
import { sendEmail } from '../lib/mailer.js';

const router = Router();

// GET /api/admin/email/smtp
router.get('/email/smtp', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT id, host, port, user, from_email, from_name, use_tls, updated_at FROM smtp_config LIMIT 1').get() as any;
    res.json(row || { host: '', port: 587, user: '', from_email: '', from_name: 'Sellia', use_tls: 1 });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/admin/email/smtp
router.put('/email/smtp', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const { host, port, user, password, from_email, from_name, use_tls } = req.body;
    const existing = db.prepare('SELECT id FROM smtp_config LIMIT 1').get() as any;
    if (existing) {
      db.prepare(`
        UPDATE smtp_config SET
          host = COALESCE(?, host),
          port = COALESCE(?, port),
          user = COALESCE(?, user),
          password = CASE WHEN ? != '' THEN ? ELSE password END,
          from_email = COALESCE(?, from_email),
          from_name = COALESCE(?, from_name),
          use_tls = COALESCE(?, use_tls),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(host, port, user, password || '', password || '', from_email, from_name, use_tls !== undefined ? (use_tls ? 1 : 0) : null, existing.id);
    } else {
      db.prepare(
        'INSERT INTO smtp_config (host, port, user, password, from_email, from_name, use_tls) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(host || '', port || 587, user || '', password || '', from_email || '', from_name || 'Sellia', use_tls ? 1 : 0);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/email/test
router.post('/email/test', async (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const admin = db.prepare("SELECT email FROM users WHERE role = 'superadmin' LIMIT 1").get() as any;
    const to = req.body.to || admin?.email;
    if (!to) {
      res.status(400).json({ error: 'No hay destinatario de prueba' });
      return;
    }
    const ok = await sendEmail({
      to,
      subject: 'Prueba de configuración SMTP — Sellia',
      html: '<h2>¡Funciona!</h2><p>Tu configuración SMTP está correcta. Este es un email de prueba de Sellia.</p>',
    });
    res.json({ success: ok, message: ok ? 'Email enviado correctamente' : 'Error al enviar (revisa la config SMTP)' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/email/templates
router.get('/email/templates', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM email_templates ORDER BY id ASC').all();
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/admin/email/templates/:key
router.put('/email/templates/:key', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const { name, subject, body_html, active } = req.body;
    const existing = db.prepare('SELECT id FROM email_templates WHERE key = ?').get(req.params.key) as any;
    if (existing) {
      db.prepare(`
        UPDATE email_templates SET
          name = COALESCE(?, name),
          subject = COALESCE(?, subject),
          body_html = COALESCE(?, body_html),
          active = COALESCE(?, active),
          updated_at = datetime('now')
        WHERE key = ?
      `).run(name ?? null, subject ?? null, body_html ?? null, active !== undefined ? (active ? 1 : 0) : null, req.params.key);
    } else {
      db.prepare(
        'INSERT INTO email_templates (key, name, subject, body_html, active) VALUES (?, ?, ?, ?, ?)'
      ).run(req.params.key, name || '', subject || '', body_html || '', active ? 1 : 0);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/email/rules
router.get('/email/rules', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM notification_rules ORDER BY id ASC').all();
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/admin/email/rules
router.put('/email/rules', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const rules: any[] = req.body;
    if (!Array.isArray(rules)) {
      res.status(400).json({ error: 'Se espera un array de reglas' });
      return;
    }
    const stmt = db.prepare(`
      UPDATE notification_rules SET active = ?, threshold = ?, notify_email = ? WHERE key = ?
    `);
    for (const r of rules) {
      stmt.run(r.active ? 1 : 0, r.threshold ?? null, r.notify_email || '', r.key);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/email/log
router.get('/email/log', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM email_log ORDER BY created_at DESC LIMIT 50').all();
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
