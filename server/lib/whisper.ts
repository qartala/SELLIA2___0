import OpenAI from 'openai';
import { getDb } from '../db.js';

function getOpenAI(): OpenAI {
  const db = getDb();
  const row = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get() as any;
  const key = row?.value || process.env.OPENAI_API_KEY;
  if (!key) throw new Error('No hay clave de OpenAI configurada.');
  return new OpenAI({ apiKey: key });
}

/**
 * Downloads a media file from Meta Graph API and transcribes it with OpenAI Whisper.
 * @param mediaId  - WhatsApp/Instagram media object ID
 * @param accessToken - Meta access token for the account
 * @param apiVersion  - Graph API version (default v21.0)
 * @returns Transcription text, or null if transcription failed
 */
export async function transcribeMetaAudio(
  mediaId: string,
  accessToken: string,
  apiVersion = 'v21.0'
): Promise<string | null> {
  try {
    // Step 1: Retrieve media URL from Graph API
    const metaRes = await fetch(`https://graph.facebook.com/${apiVersion}/${mediaId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!metaRes.ok) {
      console.error('[Whisper] Error obteniendo URL de media:', await metaRes.text());
      return null;
    }
    const mediaInfo = await metaRes.json() as { url?: string; mime_type?: string };
    const downloadUrl = mediaInfo.url;
    if (!downloadUrl) return null;

    // Step 2: Download the audio file
    const audioRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!audioRes.ok) {
      console.error('[Whisper] Error descargando audio:', audioRes.status);
      return null;
    }

    const audioBuffer = await audioRes.arrayBuffer();
    const mimeType = mediaInfo.mime_type || 'audio/ogg';

    // Determine file extension from mime type
    const ext = mimeType.includes('mp4') ? 'mp4'
      : mimeType.includes('mpeg') ? 'mp3'
      : mimeType.includes('wav') ? 'wav'
      : mimeType.includes('webm') ? 'webm'
      : mimeType.includes('m4a') ? 'm4a'
      : 'ogg';

    // Step 3: Transcribe with Whisper
    const openai = getOpenAI();
    const file = new File([audioBuffer], `audio.${ext}`, { type: mimeType });

    const transcription = await openai.audio.transcriptions.create({
      model: 'whisper-1',
      file,
      language: 'es',
    });

    return transcription.text?.trim() || null;
  } catch (err: any) {
    console.error('[Whisper] Error en transcripción:', err.message);
    return null;
  }
}

/**
 * Downloads audio from a direct URL (e.g. Instagram CDN) and transcribes with Whisper.
 * @param audioUrl - Direct URL to the audio file
 * @param mimeType - MIME type of the audio (e.g. 'audio/ogg')
 */
export async function transcribeDirectAudio(
  audioUrl: string,
  mimeType = 'audio/ogg'
): Promise<string | null> {
  try {
    const audioRes = await fetch(audioUrl);
    if (!audioRes.ok) {
      console.error('[Whisper] Error descargando audio directo:', audioRes.status);
      return null;
    }

    const audioBuffer = await audioRes.arrayBuffer();
    const ext = mimeType.includes('mp4') ? 'mp4'
      : mimeType.includes('mpeg') ? 'mp3'
      : mimeType.includes('wav') ? 'wav'
      : mimeType.includes('webm') ? 'webm'
      : mimeType.includes('m4a') ? 'm4a'
      : 'ogg';

    const openai = getOpenAI();
    const file = new File([audioBuffer], `audio.${ext}`, { type: mimeType });

    const transcription = await openai.audio.transcriptions.create({
      model: 'whisper-1',
      file,
      language: 'es',
    });

    return transcription.text?.trim() || null;
  } catch (err: any) {
    console.error('[Whisper] Error en transcripción directa:', err.message);
    return null;
  }
}
