import { Router, Request, Response } from 'express';
import OpenAI from 'openai';
import { getDb } from '../db.js';
import { AuthRequest } from '../types.js';
import { authMiddleware } from '../auth.js';
import { transcribeDirectAudio } from '../lib/whisper.js';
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

async function sendInstagramMessage(accessToken: string, recipientId: string, text: string): Promise<void> {
  const url = 'https://graph.facebook.com/v18.0/me/messages';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      recipient: { id: recipientId },
      message: { text },
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    console.error('[Instagram] Error enviando mensaje:', JSON.stringify(err));
  }
}

/** Genera respuesta de IA reutilizando el mismo pipeline que WhatsApp */
async function generateAIReply(
  userId: number,
  messages: { role: string; content: string }[],
  knowledgeBase: string
): Promise<{ content: string; newStatus: string | null }> {
  const openai = getOpenAI();

  const systemPrompt = `Eres un agente de ventas IA por Instagram Direct. Tu objetivo es CERRAR VENTAS.

ESTILO DE RESPUESTA:
- Mensajes cortos y directos, como una persona real en Instagram.
- Máximo 2 líneas por mensaje.
- Lenguaje natural y cercano. Emojis ocasionales.
- NUNCA uses frases como "Me alegra saber que...", "Gracias por tu mensaje", "Estimado cliente".

CLASIFICACIÓN (incluye al inicio de CADA respuesta, obligatorio):
[ESTADO:Nuevo] → primer contacto, sin interés claro.
[ESTADO:Calificado] → mostró interés, preguntó información.
[ESTADO:En Negociación] → preguntó precio, está decidiendo.
[ESTADO:Cerrado Ganado] → confirmó compra o pago.
[ESTADO:Cerrado Perdido] → dijo que NO quiere.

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

// ─── Public: Meta webhook verification ───────────────────────────────────────

// GET /api/webhooks/instagram
router.get('/webhooks/instagram', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode !== 'subscribe') {
    res.status(400).json({ error: 'Modo inválido' });
    return;
  }

  const db = getDb();
  // Check against any stored verify_token
  const config = db.prepare(
    "SELECT verify_token FROM instagram_configs WHERE verify_token = ?"
  ).get(token) as any;

  if (config) {
    console.log('[Instagram] Webhook verificado.');
    res.status(200).send(challenge);
  } else {
    res.status(403).json({ error: 'Verify token inválido' });
  }
});

// POST /api/webhooks/instagram
router.post('/webhooks/instagram', async (req: Request, res: Response) => {
  // Respond immediately to Meta
  res.status(200).json({ status: 'ok' });

  try {
    const body = req.body;
    if (body.object !== 'instagram') return;

    const db = getDb();

    for (const entry of (body.entry || [])) {
      const businessAccountId = String(entry.id);

      // Find which Sellia user owns this Instagram account
      const igConfig = db.prepare(
        'SELECT * FROM instagram_configs WHERE business_account_id = ? AND enabled = 1'
      ).get(businessAccountId) as any;

      if (!igConfig) {
        console.log(`[Instagram] No config found for account ${businessAccountId}`);
        continue;
      }

      const userId = igConfig.user_id;

      for (const messaging of (entry.messaging || [])) {
        const senderId = String(messaging.sender?.id);
        const recipientId = String(messaging.recipient?.id);
        const messageObj = messaging.message;

        // Skip messages sent by the business itself (echo)
        if (senderId === businessAccountId || senderId === recipientId) continue;
        if (!messageObj || messageObj.is_echo) continue;

        // Handle text or audio attachments
        let text = messageObj.text || '';
        let messageType: 'text' | 'audio' = 'text';
        let mediaUrl: string | undefined;

        if (!text) {
          // Check for audio attachment
          const audioAttachment = (messageObj.attachments || []).find(
            (a: any) => a.type === 'audio' || a.type === 'voice_memo'
          );
          if (audioAttachment?.payload?.url) {
            console.log(`[Instagram] 🎤 Audio recibido de ${senderId}, transcribiendo...`);
            const transcription = await transcribeDirectAudio(
              audioAttachment.payload.url,
              'audio/ogg'
            );
            if (transcription) {
              text = transcription;
              messageType = 'audio';
              mediaUrl = audioAttachment.payload.url;
              console.log(`[Instagram] 🎤 Transcripción: "${transcription.substring(0, 80)}..."`);
            } else {
              console.warn(`[Instagram] No se pudo transcribir el audio de ${senderId}`);
              continue;
            }
          } else {
            continue; // No text and no audio — skip
          }
        }

        console.log(`[Instagram] Mensaje de ${senderId}: ${text}`);

        // Find or create lead by instagram_sender_id
        let lead = db.prepare(
          'SELECT * FROM leads WHERE instagram_sender_id = ? AND user_id = ?'
        ).get(senderId, userId) as any;

        if (!lead) {
          const result = db.prepare(`
            INSERT INTO leads (user_id, name, channel, status, score, instagram_sender_id)
            VALUES (?, ?, 'Instagram', 'Nuevo', 0, ?)
          `).run(userId, `IG_${senderId.slice(-6)}`, senderId);

          lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(result.lastInsertRowid) as any;
          db.prepare('INSERT INTO lead_insights (lead_id) VALUES (?)').run(lead.id);
          console.log(`[Instagram] Nuevo lead creado: ${lead.id}`);
        }

        // Check human_mode
        if (lead.human_mode) {
          db.prepare(`
            INSERT INTO messages (lead_id, role, content, type, media_url, source)
            VALUES (?, 'user', ?, ?, ?, 'bot')
          `).run(lead.id, text, messageType, mediaUrl || null);
          continue;
        }

        // Save incoming user message
        db.prepare(`
          INSERT INTO messages (lead_id, role, content, type, media_url, source)
          VALUES (?, 'user', ?, ?, ?, 'bot')
        `).run(lead.id, text, messageType, mediaUrl || null);

        // Get conversation history
        const history = db.prepare(
          "SELECT role, content FROM messages WHERE lead_id = ? ORDER BY created_at ASC LIMIT 30"
        ).all(lead.id) as any[];

        // Get knowledge base
        const kbRow = db.prepare(
          'SELECT content FROM knowledge_base WHERE user_id = ?'
        ).get(userId) as any;
        const knowledgeBase = kbRow?.content || '';

        try {
          const { content: aiReply, newStatus } = await generateAIReply(
            userId,
            history,
            knowledgeBase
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

          // Update lead updated_at
          db.prepare("UPDATE leads SET updated_at = datetime('now') WHERE id = ?")
            .run(lead.id);

          // Send reply via Instagram Graph API
          await sendInstagramMessage(igConfig.access_token, senderId, aiReply);

          console.log(`[Instagram] Respuesta enviada a ${senderId}`);
        } catch (aiErr: any) {
          console.error('[Instagram] Error generando respuesta IA:', aiErr.message);
        }
      }
    }
  } catch (err: any) {
    console.error('[Instagram] Error procesando webhook:', err.message);
  }
});

// ─── Protected: Config endpoints ─────────────────────────────────────────────

// GET /api/instagram/status
router.get('/instagram/status', authMiddleware, (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const config = db.prepare(
      'SELECT id, business_account_id, verify_token, enabled, created_at FROM instagram_configs WHERE user_id = ?'
    ).get(req.userId) as any;

    if (!config) {
      res.json({ connected: false });
      return;
    }

    res.json({
      connected: true,
      businessAccountId: config.business_account_id,
      verifyToken: config.verify_token,
      enabled: !!config.enabled,
      webhookUrl: `${req.protocol}://${req.get('host')}/api/webhooks/instagram`,
    });
  } catch (err: any) {
    console.error('[Instagram] Error status:', err.message);
    res.status(500).json({ error: 'Error al obtener estado de Instagram' });
  }
});

// PUT /api/instagram/config
router.put('/instagram/config', authMiddleware, (req: AuthRequest, res: Response) => {
  try {
    const { businessAccountId, accessToken, verifyToken } = req.body;

    if (!businessAccountId?.trim() || !accessToken?.trim()) {
      res.status(400).json({ error: 'Business Account ID y Access Token son obligatorios' });
      return;
    }

    const db = getDb();
    const vToken = verifyToken?.trim() || `sellia_ig_${req.userId}_${Date.now()}`;

    const existing = db.prepare(
      'SELECT id FROM instagram_configs WHERE user_id = ?'
    ).get(req.userId);

    if (existing) {
      db.prepare(`
        UPDATE instagram_configs
        SET business_account_id = ?, access_token = ?, verify_token = ?, enabled = 1
        WHERE user_id = ?
      `).run(businessAccountId.trim(), accessToken.trim(), vToken, req.userId);
    } else {
      db.prepare(`
        INSERT INTO instagram_configs (user_id, business_account_id, access_token, verify_token)
        VALUES (?, ?, ?, ?)
      `).run(req.userId, businessAccountId.trim(), accessToken.trim(), vToken);
    }

    res.json({
      success: true,
      verifyToken: vToken,
      webhookUrl: `${req.protocol}://${req.get('host')}/api/webhooks/instagram`,
    });
  } catch (err: any) {
    console.error('[Instagram] Error guardando config:', err.message);
    res.status(500).json({ error: 'Error al guardar configuración de Instagram' });
  }
});

// DELETE /api/instagram/config
router.delete('/instagram/config', authMiddleware, (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM instagram_configs WHERE user_id = ?').run(req.userId);
    res.json({ success: true });
  } catch (err: any) {
    console.error('[Instagram] Error desconectando:', err.message);
    res.status(500).json({ error: 'Error al desconectar Instagram' });
  }
});

export default router;
