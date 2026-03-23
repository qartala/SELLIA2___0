import { Router, Request, Response } from 'express';
import OpenAI from 'openai';
import { getDb } from '../db.js';
import { AuthRequest } from '../types.js';
import { authMiddleware } from '../auth.js';
import { randomUUID } from 'crypto';
import { updateLeadStatus } from '../lib/leadUtils.js';

const router = Router();

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getOpenAI(): OpenAI {
  const db = getDb();
  const row = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get() as any;
  const key = row?.value || process.env.OPENAI_API_KEY;
  if (!key) throw new Error('No hay clave de OpenAI configurada.');
  return new OpenAI({ apiKey: key });
}

async function generateWebchatReply(
  messages: { role: string; content: string }[],
  knowledgeBase: string,
  widgetName: string
): Promise<{ content: string; newStatus: string | null }> {
  const openai = getOpenAI();

  const systemPrompt = `Eres "${widgetName}", un asistente de ventas IA integrado como widget de chat en un sitio web. Tu objetivo es CERRAR VENTAS.

ESTILO DE RESPUESTA:
- Mensajes cortos y directos. Máximo 3 líneas por respuesta.
- Lenguaje natural, amigable y cercano. Emojis ocasionales.
- NUNCA uses frases robóticas como "Me alegra saber que...", "Gracias por tu mensaje".

CLASIFICACIÓN (incluye al inicio de CADA respuesta):
[ESTADO:Nuevo] → primer mensaje.
[ESTADO:Calificado] → mostró interés real.
[ESTADO:En Negociación] → está evaluando comprar.
[ESTADO:Cerrado Ganado] → confirmó compra.
[ESTADO:Cerrado Perdido] → dijo que NO.

BASE DE CONOCIMIENTOS:
${knowledgeBase || 'Sin base de conocimientos configurada.'}`;

  const chatMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemPrompt },
    ...messages.filter(m => m.role !== 'system').map(m => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.content,
    } as OpenAI.Chat.ChatCompletionMessageParam)),
  ];

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: chatMessages,
    temperature: 0.2,
  });

  const raw = response.choices[0]?.message?.content || '';
  const stateMatch = raw.match(/\[ESTADO:(.+?)\]/);
  const newStatus = stateMatch ? stateMatch[1].trim() : null;
  const content = raw.replace(/\[ESTADO:[^\]]+\]/g, '').trim();

  return { content, newStatus };
}

// ─── CORS headers for cross-origin widget requests ────────────────────────────

router.use('/webchat', (req: Request, res: Response, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// ─── POST /api/webchat/message ────────────────────────────────────────────────
// Called by the widget. No auth required (uses token).

router.post('/webchat/message', async (req: Request, res: Response) => {
  try {
    const { token, session_id, message } = req.body;

    if (!token || !session_id || !message?.trim()) {
      res.status(400).json({ error: 'token, session_id y message son obligatorios' });
      return;
    }

    const db = getDb();

    // Look up webchat config by token
    const config = db.prepare(
      'SELECT * FROM webchat_configs WHERE token = ? AND enabled = 1'
    ).get(token) as any;

    if (!config) {
      res.status(404).json({ error: 'Token de widget no válido' });
      return;
    }

    const userId = config.user_id;

    // Find or create lead by session_id
    let lead = db.prepare(
      'SELECT * FROM leads WHERE webchat_session_id = ? AND user_id = ?'
    ).get(session_id, userId) as any;

    if (!lead) {
      const result = db.prepare(`
        INSERT INTO leads (user_id, name, channel, status, score, webchat_session_id)
        VALUES (?, ?, 'Webchat', 'Nuevo', 0, ?)
      `).run(userId, `Visitante_${session_id.slice(-6)}`, session_id);

      lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(result.lastInsertRowid) as any;
      db.prepare('INSERT INTO lead_insights (lead_id) VALUES (?)').run(lead.id);
    }

    // Check human_mode
    if (lead.human_mode) {
      db.prepare(`
        INSERT INTO messages (lead_id, role, content, type, source)
        VALUES (?, 'user', ?, 'text', 'bot')
      `).run(lead.id, message.trim());

      res.json({
        reply: 'Un agente humano te atenderá en breve. ¡Gracias por tu paciencia! 😊',
        session_id,
        lead_id: lead.id,
      });
      return;
    }

    // Save incoming user message
    db.prepare(`
      INSERT INTO messages (lead_id, role, content, type, source)
      VALUES (?, 'user', ?, 'text', 'bot')
    `).run(lead.id, message.trim());

    // Get conversation history
    const history = db.prepare(
      "SELECT role, content FROM messages WHERE lead_id = ? ORDER BY created_at ASC LIMIT 30"
    ).all(lead.id) as any[];

    // Get knowledge base for this user
    const kbRow = db.prepare('SELECT content FROM knowledge_base WHERE user_id = ?').get(userId) as any;
    const knowledgeBase = kbRow?.content || '';

    // Generate AI reply
    const { content: aiReply, newStatus } = await generateWebchatReply(
      history,
      knowledgeBase,
      config.widget_name
    );

    // Save AI reply
    db.prepare(`
      INSERT INTO messages (lead_id, role, content, type, source)
      VALUES (?, 'assistant', ?, 'text', 'bot')
    `).run(lead.id, aiReply);

    // Update lead status + score + history
    if (newStatus) {
      updateLeadStatus(db, lead.id, newStatus, 'ai');
    }

    res.json({
      reply: aiReply,
      session_id,
      lead_id: lead.id,
    });
  } catch (err: any) {
    console.error('[Webchat] Error procesando mensaje:', err.message);
    res.status(500).json({ error: 'Error al procesar el mensaje' });
  }
});

// ─── GET /api/webchat/history/:session_id ────────────────────────────────────

router.get('/webchat/history/:session_id', async (req: Request, res: Response) => {
  try {
    const { session_id } = req.params;
    const { token } = req.query;

    if (!token) {
      res.status(400).json({ error: 'token es obligatorio' });
      return;
    }

    const db = getDb();
    const config = db.prepare('SELECT user_id FROM webchat_configs WHERE token = ?').get(token) as any;
    if (!config) {
      res.json({ messages: [] });
      return;
    }

    const lead = db.prepare(
      'SELECT id FROM leads WHERE webchat_session_id = ? AND user_id = ?'
    ).get(session_id, config.user_id) as any;

    if (!lead) {
      res.json({ messages: [] });
      return;
    }

    const messages = db.prepare(
      "SELECT role, content, type, created_at FROM messages WHERE lead_id = ? ORDER BY created_at ASC"
    ).all(lead.id);

    res.json({ messages });
  } catch (err: any) {
    console.error('[Webchat] Error obteniendo historial:', err.message);
    res.status(500).json({ error: 'Error al obtener historial' });
  }
});

// ─── POST /api/webchat/config (protected) ────────────────────────────────────

router.post('/webchat/config', authMiddleware, (req: AuthRequest, res: Response) => {
  try {
    const { widgetName, widgetColor, widgetAvatar } = req.body;
    const db = getDb();

    const existing = db.prepare('SELECT token FROM webchat_configs WHERE user_id = ?').get(req.userId) as any;
    const token = existing?.token || randomUUID().replace(/-/g, '');

    if (existing) {
      db.prepare(`
        UPDATE webchat_configs
        SET widget_name = ?, widget_color = ?, widget_avatar = ?, enabled = 1
        WHERE user_id = ?
      `).run(
        widgetName || 'Asistente',
        widgetColor || '#6366f1',
        widgetAvatar || '',
        req.userId
      );
    } else {
      db.prepare(`
        INSERT INTO webchat_configs (user_id, token, widget_name, widget_color, widget_avatar)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        req.userId,
        token,
        widgetName || 'Asistente',
        widgetColor || '#6366f1',
        widgetAvatar || ''
      );
    }

    res.json({ success: true, token });
  } catch (err: any) {
    console.error('[Webchat] Error guardando config:', err.message);
    res.status(500).json({ error: 'Error al guardar configuración del widget' });
  }
});

// ─── GET /api/webchat/config (protected) ─────────────────────────────────────

router.get('/webchat/config', authMiddleware, (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const config = db.prepare(
      'SELECT token, widget_name, widget_color, widget_avatar, enabled FROM webchat_configs WHERE user_id = ?'
    ).get(req.userId) as any;

    if (!config) {
      res.json({ connected: false });
      return;
    }

    res.json({
      connected: true,
      token: config.token,
      widgetName: config.widget_name,
      widgetColor: config.widget_color,
      widgetAvatar: config.widget_avatar,
      enabled: !!config.enabled,
    });
  } catch (err: any) {
    console.error('[Webchat] Error obteniendo config:', err.message);
    res.status(500).json({ error: 'Error al obtener configuración del widget' });
  }
});

// ─── DELETE /api/webchat/config (protected) ──────────────────────────────────

router.delete('/webchat/config', authMiddleware, (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM webchat_configs WHERE user_id = ?').run(req.userId);
    res.json({ success: true });
  } catch (err: any) {
    console.error('[Webchat] Error eliminando config:', err.message);
    res.status(500).json({ error: 'Error al desconectar Webchat' });
  }
});

export default router;
