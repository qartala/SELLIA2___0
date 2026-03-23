import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'sellia.db');

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    _db = new Database(DB_PATH);
    _db.pragma('journal_mode = WAL');
    _db.pragma('foreign_keys = ON');
    runMigrations(_db);
  }
  return _db;
}

function runMigrations(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'Admin',
      avatar_url TEXT,
      timezone TEXT NOT NULL DEFAULT 'America/Santiago',
      language TEXT NOT NULL DEFAULT 'es',
      date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
      currency TEXT NOT NULL DEFAULT 'USD',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      channel TEXT NOT NULL DEFAULT 'WhatsApp',
      status TEXT NOT NULL DEFAULT 'Nuevo',
      score INTEGER NOT NULL DEFAULT 0,
      human_mode INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lead_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      tag TEXT NOT NULL,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lead_insights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER UNIQUE NOT NULL,
      demographics TEXT NOT NULL DEFAULT 'Sin datos suficientes',
      interests TEXT NOT NULL DEFAULT '[]',
      pain_points TEXT NOT NULL DEFAULT '[]',
      needs TEXT NOT NULL DEFAULT '[]',
      opportunities TEXT NOT NULL DEFAULT '[]',
      buying_intent TEXT NOT NULL DEFAULT 'Desconocida',
      platform_params TEXT NOT NULL DEFAULT '{"meta":"","google":"","linkedin":""}',
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'Meta Ads',
      status TEXT NOT NULL DEFAULT 'Active',
      spend REAL NOT NULL DEFAULT 0,
      revenue REAL NOT NULL DEFAULT 0,
      reach INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      conversions INTEGER NOT NULL DEFAULT 0,
      roas REAL NOT NULL DEFAULT 0,
      cpa REAL NOT NULL DEFAULT 0,
      ctr REAL NOT NULL DEFAULT 0,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS automations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Activo',
      runs INTEGER NOT NULL DEFAULT 0,
      flow_data TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL DEFAULT 'message',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS knowledge_base (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

  `);

  // Add agent_name to knowledge_base if it doesn't exist yet
  const cols = db.prepare("PRAGMA table_info(knowledge_base)").all() as any[];
  if (!cols.find((c: any) => c.name === 'agent_name')) {
    db.exec("ALTER TABLE knowledge_base ADD COLUMN agent_name TEXT NOT NULL DEFAULT 'Agente IA'");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS integrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'disconnected',
      icon TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      config TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ad_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      source TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ad_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      metric TEXT NOT NULL,
      condition TEXT NOT NULL,
      value TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Normal',
      active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Ventas',
      status TEXT NOT NULL DEFAULT 'Invitado',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      action_color TEXT NOT NULL DEFAULT 'blue',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      last_used TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_prefs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      new_leads_email INTEGER NOT NULL DEFAULT 1,
      daily_summary INTEGER NOT NULL DEFAULT 1,
      billing_alerts INTEGER NOT NULL DEFAULT 1,
      push_notifications INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_features (
      user_id INTEGER PRIMARY KEY,
      has_dashboard INTEGER NOT NULL DEFAULT 1,
      has_chats INTEGER NOT NULL DEFAULT 1,
      has_flows INTEGER NOT NULL DEFAULT 1,
      has_ads INTEGER NOT NULL DEFAULT 1,
      has_integrations INTEGER NOT NULL DEFAULT 1,
      has_settings INTEGER NOT NULL DEFAULT 1,
      plan TEXT NOT NULL DEFAULT 'Básico',
      is_active INTEGER NOT NULL DEFAULT 1,
      gemini_api_key TEXT,
      openai_api_key TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS global_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS whatsapp_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      phone_number_id TEXT NOT NULL,
      access_token TEXT NOT NULL,
      business_account_id TEXT NOT NULL DEFAULT '',
      display_name TEXT NOT NULL DEFAULT '',
      verify_token TEXT NOT NULL DEFAULT 'sellia_wh_verify',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_datetime TEXT NOT NULL,
      end_datetime TEXT NOT NULL,
      all_day INTEGER NOT NULL DEFAULT 0,
      type TEXT NOT NULL DEFAULT 'meeting',
      color TEXT NOT NULL DEFAULT '#6366f1',
      lead_id INTEGER,
      google_event_id TEXT,
      location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS google_calendar_tokens (
      user_id INTEGER PRIMARY KEY,
      access_token TEXT NOT NULL,
      refresh_token TEXT NOT NULL DEFAULT '',
      expiry_date TEXT NOT NULL DEFAULT '',
      calendar_id TEXT NOT NULL DEFAULT 'primary',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Performance indexes
    CREATE INDEX IF NOT EXISTS idx_leads_user ON leads(user_id);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
    CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id);
    CREATE INDEX IF NOT EXISTS idx_campaigns_user ON campaigns(user_id);
    CREATE INDEX IF NOT EXISTS idx_campaigns_date ON campaigns(date);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
    CREATE INDEX IF NOT EXISTS idx_automations_user ON automations(user_id);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_user ON activity_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_user ON calendar_events(user_id);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_start ON calendar_events(start_datetime);
  `);

  // Migrate existing DBs: add columns if not present
  try { db.exec('ALTER TABLE user_features ADD COLUMN gemini_api_key TEXT'); } catch (_) {}
  try { db.exec('ALTER TABLE user_features ADD COLUMN openai_api_key TEXT'); } catch (_) {}
  try { db.exec('ALTER TABLE leads ADD COLUMN phone_number TEXT'); } catch (_) {}
  try { db.exec('ALTER TABLE leads ADD COLUMN wa_message_id TEXT'); } catch (_) {}
  try { db.exec("ALTER TABLE leads ADD COLUMN updated_at TEXT"); } catch (_) {}
  try { db.exec("UPDATE leads SET updated_at = created_at WHERE updated_at IS NULL"); } catch (_) {}
  try { db.exec('ALTER TABLE calendar_events ADD COLUMN location TEXT NOT NULL DEFAULT ""'); } catch (_) {}
  try { db.exec('ALTER TABLE calendar_events ADD COLUMN google_event_id TEXT'); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN source TEXT NOT NULL DEFAULT 'bot'"); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN wa_message_id TEXT"); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN wa_status TEXT NOT NULL DEFAULT 'sent'"); } catch (_) {}

  // Lead email field migration
  try { db.exec('ALTER TABLE leads ADD COLUMN email TEXT'); } catch (_) {}

  // Messages: type, read, media_url for multi-media inbox (Mejora 1)
  try { db.exec("ALTER TABLE messages ADD COLUMN type TEXT NOT NULL DEFAULT 'text'"); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN read INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN media_url TEXT"); } catch (_) {}

  // Webchat widget channel (Mejora 3)
  db.exec(`
    CREATE TABLE IF NOT EXISTS webchat_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      token TEXT NOT NULL UNIQUE,
      widget_name TEXT NOT NULL DEFAULT 'Asistente',
      widget_color TEXT NOT NULL DEFAULT '#6366f1',
      widget_avatar TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
  try { db.exec('ALTER TABLE leads ADD COLUMN webchat_session_id TEXT'); } catch (_) {}

  // Pending flow steps for Delay nodes (Mejora 4)
  db.exec(`
    CREATE TABLE IF NOT EXISTS pending_flow_steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      automation_id INTEGER NOT NULL,
      lead_id INTEGER,
      node_id TEXT NOT NULL,
      resume_at TEXT NOT NULL,
      flow_data TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (automation_id) REFERENCES automations(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_pending_flow_steps_resume ON pending_flow_steps(resume_at);
  `);

  // Instagram DM channel (Mejora 2)
  db.exec(`
    CREATE TABLE IF NOT EXISTS instagram_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      business_account_id TEXT NOT NULL,
      access_token TEXT NOT NULL,
      verify_token TEXT NOT NULL DEFAULT 'sellia_ig_verify',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
  try { db.exec('ALTER TABLE leads ADD COLUMN instagram_sender_id TEXT'); } catch (_) {}

  // Collection AI prompt per user (stored in knowledge_base for simplicity)
  try { db.exec("ALTER TABLE knowledge_base ADD COLUMN collection_prompt TEXT NOT NULL DEFAULT ''"); } catch (_) {}

  // Missing updated_at columns in whatsapp_configs and knowledge_base
  try { db.exec("ALTER TABLE whatsapp_configs ADD COLUMN updated_at TEXT"); } catch (_) {}
  try { db.exec("ALTER TABLE knowledge_base ADD COLUMN updated_at TEXT"); } catch (_) {}

  // SMTP & notification preferences migrations
  try { db.exec("ALTER TABLE notification_prefs ADD COLUMN booking_email INTEGER NOT NULL DEFAULT 1"); } catch (_) {}
  try { db.exec("ALTER TABLE notification_prefs ADD COLUMN sale_email INTEGER NOT NULL DEFAULT 1"); } catch (_) {}
  try { db.exec("ALTER TABLE notification_prefs ADD COLUMN notify_email TEXT NOT NULL DEFAULT ''"); } catch (_) {}

  // Seed default SMTP global_settings keys (empty = not configured)
  const smtpKeys = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_secure', 'smtp_from_name', 'smtp_from_email', 'smtp_enabled'];
  const insertSetting = db.prepare("INSERT OR IGNORE INTO global_settings (key, value) VALUES (?, '')");
  for (const k of smtpKeys) insertSetting.run(k);

  // Collections / Cobranza Automatizada
  db.exec(`
    CREATE TABLE IF NOT EXISTS payment_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      lead_id INTEGER,
      name TEXT NOT NULL,
      debtor_name TEXT NOT NULL,
      debtor_phone TEXT NOT NULL DEFAULT '',
      total_amount REAL NOT NULL DEFAULT 0,
      installments_count INTEGER NOT NULL DEFAULT 1,
      payment_link TEXT NOT NULL DEFAULT '',
      bank_info TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payment_installments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      installment_number INTEGER NOT NULL,
      amount REAL NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      paid_at TEXT,
      FOREIGN KEY (plan_id) REFERENCES payment_plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS collection_messages_sent (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      installment_id INTEGER NOT NULL,
      message_type TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (installment_id) REFERENCES payment_installments(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_payment_plans_user ON payment_plans(user_id);
    CREATE INDEX IF NOT EXISTS idx_payment_installments_plan ON payment_installments(plan_id);
    CREATE INDEX IF NOT EXISTS idx_collection_messages_installment ON collection_messages_sent(installment_id);
  `);

  // Onboarding tracking (default 1 = no necesita onboarding, ya configurado por admin)
  try { db.exec("ALTER TABLE users ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 1"); } catch (_) {}

  // Multi-canal en leads
  try { db.exec("ALTER TABLE leads ADD COLUMN instagram_sender_id TEXT"); } catch (_) {}
  try { db.exec("ALTER TABLE leads ADD COLUMN webchat_session_id TEXT"); } catch (_) {}
  try { db.exec("ALTER TABLE leads ADD COLUMN phone_number TEXT"); } catch (_) {}

  // Tipo, media y duración en mensajes
  try { db.exec("ALTER TABLE messages ADD COLUMN type TEXT NOT NULL DEFAULT 'text'"); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN media_url TEXT"); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN duration_seconds INTEGER"); } catch (_) {}
  try { db.exec("ALTER TABLE messages ADD COLUMN read INTEGER NOT NULL DEFAULT 0"); } catch (_) {}

  // Instagram config por cliente
  db.exec(`
    CREATE TABLE IF NOT EXISTS instagram_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      business_account_id TEXT NOT NULL DEFAULT '',
      access_token TEXT NOT NULL DEFAULT '',
      verify_token TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Webchat config por cliente
  db.exec(`
    CREATE TABLE IF NOT EXISTS webchat_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      widget_token TEXT NOT NULL,
      agent_name TEXT NOT NULL DEFAULT 'Asistente',
      primary_color TEXT NOT NULL DEFAULT '#6366f1',
      welcome_message TEXT NOT NULL DEFAULT '¡Hola! ¿En qué puedo ayudarte?',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Historial de cambios de estado de leads
  db.exec(`
    CREATE TABLE IF NOT EXISTS lead_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_by TEXT NOT NULL DEFAULT 'ai',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );
  `);

  // Pasos de flujo pendientes (Delay nodes)
  db.exec(`
    CREATE TABLE IF NOT EXISTS pending_flow_steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      automation_id INTEGER NOT NULL,
      lead_id INTEGER,
      node_id TEXT NOT NULL,
      resume_at TEXT NOT NULL,
      flow_data TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (automation_id) REFERENCES automations(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_pending_flow_steps_resume ON pending_flow_steps(resume_at);
  `);

  // ── Billing / Cobranza ───────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS billing (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      plan TEXT NOT NULL DEFAULT 'Básico',
      price_monthly REAL NOT NULL DEFAULT 49,
      billing_status TEXT NOT NULL DEFAULT 'active',
      billing_cycle_start TEXT NOT NULL DEFAULT (datetime('now')),
      next_billing_date TEXT NOT NULL DEFAULT (datetime('now', '+30 days')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // ── Email / SMTP ─────────────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS smtp_config (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      host TEXT NOT NULL DEFAULT '',
      port INTEGER NOT NULL DEFAULT 587,
      user TEXT NOT NULL DEFAULT '',
      password TEXT NOT NULL DEFAULT '',
      from_email TEXT NOT NULL DEFAULT '',
      from_name TEXT NOT NULL DEFAULT 'Sellia',
      use_tls INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_html TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      threshold INTEGER,
      notify_email TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS email_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      template_key TEXT,
      status TEXT NOT NULL DEFAULT 'sent',
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // ── KB Versions ──────────────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS kb_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      agent_name TEXT NOT NULL DEFAULT 'Agente IA',
      saved_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // ── Safe ALTER TABLE migrations ──────────────────────────────────────────
  try { db.exec("ALTER TABLE users ADD COLUMN last_login TEXT"); } catch (_) {}

  // Seed default email templates if missing
  const tmplCount = (db.prepare('SELECT COUNT(*) as c FROM email_templates').get() as any).c;
  if (tmplCount === 0) {
    const tStmt = db.prepare('INSERT OR IGNORE INTO email_templates (key,name,subject,body_html) VALUES (?,?,?,?)');
    tStmt.run('welcome', 'Bienvenida', 'Bienvenido a Sellia, {{nombre_cliente}}',
      '<h2>Bienvenido, {{nombre_cliente}}</h2><p>Tu cuenta en Sellia está lista. Plan: <b>{{plan}}</b>.</p>');
    tStmt.run('payment_reminder', 'Recordatorio de pago', 'Recordatorio: tu plan {{plan}} vence pronto',
      '<p>Hola {{nombre_cliente}}, tu suscripción al plan <b>{{plan}}</b> (${{precio}}/mes) vence el <b>{{fecha_vencimiento}}</b>.</p>');
    tStmt.run('suspension', 'Cuenta suspendida', 'Tu cuenta en Sellia ha sido suspendida',
      '<p>Hola {{nombre_cliente}}, tu cuenta ha sido suspendida por falta de pago. Contáctanos para reactivarla.</p>');
    tStmt.run('reactivation', 'Cuenta reactivada', '¡Tu cuenta en Sellia está activa nuevamente!',
      '<p>Hola {{nombre_cliente}}, tu cuenta ha sido reactivada. Bienvenido de vuelta al plan <b>{{plan}}</b>.</p>');
  }

  // Seed default notification rules if missing
  const ruleCount = (db.prepare('SELECT COUNT(*) as c FROM notification_rules').get() as any).c;
  if (ruleCount === 0) {
    const rStmt = db.prepare('INSERT OR IGNORE INTO notification_rules (key,label,active,threshold,notify_email) VALUES (?,?,?,?,?)');
    rStmt.run('inactive_lead', 'Lead sin respuesta (horas)', 1, 24, '');
    rStmt.run('high_lead_volume', 'Supera X leads en un día', 1, 50, '');
    rStmt.run('openai_error', 'Error de API key de OpenAI', 1, null, '');
    rStmt.run('new_client', 'Nuevo cliente registrado', 1, null, '');
    rStmt.run('daily_summary', 'Resumen diario por email', 0, 8, '');
  }

  seedSuperAdmin(db);
}

function seedSuperAdmin(db: Database.Database) {
  const existing = db.prepare("SELECT id FROM users WHERE email = 'admin@sellia.com'").get();
  if (existing) return;

  const hash = bcrypt.hashSync('Sellia2024!', 10);
  const result = db.prepare(
    "INSERT INTO users (email, password_hash, name, company, role) VALUES (?, ?, ?, ?, ?)"
  ).run('admin@sellia.com', hash, 'Super Admin', 'Sellia', 'superadmin');

  const adminId = result.lastInsertRowid as number;
  db.prepare('INSERT INTO user_features (user_id, plan) VALUES (?, ?)').run(adminId, 'Enterprise');
}

export function seedIntegrations(userId: number) {
  const db = getDb();
  const existing = db.prepare('SELECT COUNT(*) as count FROM integrations WHERE user_id = ?').get(userId) as any;
  if (existing.count > 0) return;

  const integrations = [
    { name: 'WhatsApp Business API', category: 'Canales', status: 'connected', icon: '💬', desc: 'Conecta tu número oficial de WhatsApp.' },
    { name: 'Instagram Direct', category: 'Canales', status: 'connected', icon: '📸', desc: 'Automatiza respuestas en Instagram.' },
    { name: 'Facebook Messenger', category: 'Canales', status: 'connected', icon: '📘', desc: 'Atiende clientes desde tu Fanpage.' },
    { name: 'HubSpot CRM', category: 'CRM', status: 'disconnected', icon: '🟧', desc: 'Sincroniza leads y actividades.' },
    { name: 'Salesforce', category: 'CRM', status: 'disconnected', icon: '☁️', desc: 'Integración bidireccional de datos.' },
    { name: 'Stripe', category: 'Pagos', status: 'disconnected', icon: '💳', desc: 'Procesa pagos directamente en el chat.' },
    { name: 'Google Calendar', category: 'Productividad', status: 'connected', icon: '📅', desc: 'Permite a los leads agendar citas.' },
    { name: 'Meta Ads', category: 'Marketing', status: 'connected', icon: '🎯', desc: 'Sincroniza audiencias y conversiones.' },
    { name: 'Google Ads', category: 'Marketing', status: 'disconnected', icon: '🔍', desc: 'Optimiza campañas con datos offline.' },
  ];

  const stmt = db.prepare('INSERT INTO integrations (user_id, name, category, status, icon, description) VALUES (?, ?, ?, ?, ?, ?)');
  const insertMany = db.transaction((items: typeof integrations) => {
    for (const i of items) {
      stmt.run(userId, i.name, i.category, i.status, i.icon, i.desc);
    }
  });
  
  insertMany(integrations);
}
