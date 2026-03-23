import nodemailer from 'nodemailer';
import { getDb } from '../db.js';

export async function sendEmail({
  to,
  subject,
  html,
  templateKey,
}: {
  to: string;
  subject: string;
  html: string;
  templateKey?: string;
}): Promise<boolean> {
  const db = getDb();
  const config = db.prepare('SELECT * FROM smtp_config LIMIT 1').get() as any;

  if (!config?.host) {
    console.warn('[Mailer] No hay configuración SMTP. Email no enviado.');
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port || 587,
      secure: config.use_tls === 1,
      auth: { user: config.user, pass: config.password },
    });

    await transporter.sendMail({
      from: `"${config.from_name || 'Sellia'}" <${config.from_email}>`,
      to,
      subject,
      html,
    });

    db.prepare(
      'INSERT INTO email_log (to_email, subject, template_key, status) VALUES (?, ?, ?, ?)'
    ).run(to, subject, templateKey || null, 'sent');
    return true;
  } catch (err: any) {
    console.error('[Mailer] Error enviando email:', err.message);
    db.prepare(
      'INSERT INTO email_log (to_email, subject, template_key, status, error_message) VALUES (?, ?, ?, ?, ?)'
    ).run(to, subject, templateKey || null, 'error', err.message);
    return false;
  }
}

export function renderTemplate(
  templateKey: string,
  vars: Record<string, string>
): { subject: string; html: string } | null {
  const db = getDb();
  const template = db
    .prepare('SELECT * FROM email_templates WHERE key = ? AND active = 1')
    .get(templateKey) as any;
  if (!template) return null;

  let subject = template.subject;
  let html = template.body_html;

  for (const [key, value] of Object.entries(vars)) {
    const re = new RegExp(`{{${key}}}`, 'g');
    subject = subject.replace(re, value);
    html = html.replace(re, value);
  }

  return { subject, html };
}
