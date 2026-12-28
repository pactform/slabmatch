/**
 * SlabMatch Auto-Sourcing Notification API (Vercel Serverless Function)
 *
 * Triggered automatically when a customer searches a real stone photo that is
 * NOT available in our inventory (or out of stock):
 *   1. Uploads the customer's searched stone photo to cPanel media storage
 *      (designvault.org/slabmatch-api/api.php?action=upload_media) to get a
 *      public HTTPS URL.
 *   2. Sends an automatic WhatsApp notification + stone image directly to Ziqi
 *      via the configured WhatsApp API provider (Fonnte / Meta Cloud API /
 *      Twilio / Wablas) using Vercel Environment Variables.
 *   3. Returns { ok, photoUrl, notified, provider } so the frontend can also
 *      attach photoUrl to the customer's "Chat with our sourcing team" WA link.
 */

import crypto from 'node:crypto';

const UPLOAD_ENDPOINT = process.env.SLABMATCH_UPLOAD_URL || 'https://designvault.org/slabmatch-api/api.php?action=upload_media';
const DEFAULT_ZIQI_WA = '8613660311316';

// In-memory deduplication (10 min TTL) so re-renders never send duplicate WA alerts
const recentHashes = new Map();
const DEDUP_TTL_MS = 10 * 60 * 1000;

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function cleanOldHashes(now) {
  for (const [k, ts] of recentHashes.entries()) {
    if (now - ts > DEDUP_TTL_MS) recentHashes.delete(k);
  }
}

function parseDataUrl(dataUrl) {
  const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || '').trim());
  if (!m) return null;
  const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
  const ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
  const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
  if (!buf.length || buf.length > 6 * 1024 * 1024) return null;
  return { mime, ext, buf };
}

async function uploadPhotoToMediaHost(parsed) {
  const form = new FormData();
  const blob = new Blob([parsed.buf], { type: parsed.mime });
  form.append('file', blob, `sourcing_ref.${parsed.ext}`);

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
  try {
    const resp = await fetch(UPLOAD_ENDPOINT, {
      method: 'POST',
      body: form,
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!resp.ok) return null;
    const json = await resp.json().catch(() => null);
    if (json && json.ok && typeof json.url === 'string' && json.url.startsWith('http')) {
      return json.url;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const VALID_PROVIDERS = new Set(['fonnte', 'meta', 'twilio', 'wablas']);

function detectProvider() {
  const explicit = String(process.env.WHATSAPP_PROVIDER || '').trim().toLowerCase();
  if (VALID_PROVIDERS.has(explicit)) return explicit;
  if (process.env.FONNTE_TOKEN) return 'fonnte';
  if (process.env.META_WA_TOKEN && process.env.META_WA_PHONE_ID) return 'meta';
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WA_FROM) return 'twilio';
  if (process.env.WABLAS_DOMAIN && process.env.WABLAS_TOKEN) return 'wablas';
  return null;
}

async function sendWhatsAppAlert(provider, targetRaw, caption, photoUrl, metaFields = {}) {
  const target = String(targetRaw || DEFAULT_ZIQI_WA).replace(/[^\d]/g, '');
  if (!target) return { sent: false, detail: 'missing_target' };

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null;

  try {
    if (provider === 'fonnte') {
      const token = process.env.FONNTE_TOKEN;
      if (!token) return { sent: false, detail: 'missing_fonnte_token' };
      const sendFonnte = async (attachUrl) => {
        const body = new URLSearchParams();
        body.set('target', target);
        body.set('message', caption);
        if (attachUrl) body.set('url', attachUrl);
        const r = await fetch('https://api.fonnte.com/send', {
          method: 'POST',
          headers: { Authorization: token },
          body,
          signal: ctrl ? ctrl.signal : undefined,
        });
        const txt = await r.text().catch(() => '');
        let parsed = null;
        try { parsed = JSON.parse(txt); } catch {}
        const ok = r.ok && (parsed ? parsed.status === true : true);
        return { ok, status: r.status, reason: parsed?.reason || parsed?.detail || txt.slice(0, 140) };
      };
      // Try with image attachment first; if Fonnte Free plan rejects file/url attachments,
      // automatically fall back to text message (which already contains the photo URL!)
      let res1 = await sendFonnte(photoUrl || '');
      if (!res1.ok && photoUrl) {
        const res2 = await sendFonnte('');
        if (res2.ok) {
          return { sent: true, status: res2.status, detail: 'sent_text_fallback' };
        }
        return { sent: false, status: res2.status, detail: `media:${res1.reason} | text:${res2.reason}`.slice(0, 180) };
      }
      return { sent: res1.ok, status: res1.status, detail: res1.ok ? 'sent' : res1.reason };
    }

    if (provider === 'meta') {
      const token = process.env.META_WA_TOKEN;
      const phoneId = process.env.META_WA_PHONE_ID;
      if (!token || !phoneId) return { sent: false, detail: 'missing_meta_credentials' };
      const templateName = String(process.env.META_WA_TEMPLATE_NAME || '').trim();
      const templateLang = String(process.env.META_WA_TEMPLATE_LANG || 'en_US').trim();
      let payload;
      if (templateName) {
        const components = [];
        if (photoUrl) {
          components.push({
            type: 'header',
            parameters: [{ type: 'image', image: { link: photoUrl } }],
          });
        }
        components.push({
          type: 'body',
          parameters: [
            { type: 'text', text: String(metaFields.stoneName || 'Natural Stone').slice(0, 80) },
            { type: 'text', text: String(metaFields.details || 'Reference photo').slice(0, 140) },
            { type: 'text', text: String(metaFields.alts || 'Closest slabs shown on website').slice(0, 140) },
          ],
        });
        payload = {
          messaging_product: 'whatsapp',
          to: target,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang },
            components,
          },
        };
      } else {
        payload = photoUrl
          ? {
              messaging_product: 'whatsapp',
              to: target,
              type: 'image',
              image: { link: photoUrl, caption },
            }
          : {
              messaging_product: 'whatsapp',
              to: target,
              type: 'text',
              text: { body: caption },
            };
      }
      const r = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined,
      });
      const txt = await r.text().catch(() => '');
      return { sent: r.ok, status: r.status, detail: txt.slice(0, 140) };
    }

    if (provider === 'twilio') {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const auth = process.env.TWILIO_AUTH_TOKEN;
      const from = process.env.TWILIO_WA_FROM;
      if (!sid || !auth || !from) return { sent: false, detail: 'missing_twilio_credentials' };
      const body = new URLSearchParams();
      body.set('To', `whatsapp:+${target}`);
      body.set('From', from.startsWith('whatsapp:') ? from : `whatsapp:${from}`);
      body.set('Body', caption);
      if (photoUrl) body.set('MediaUrl', photoUrl);
      const basic = Buffer.from(`${sid}:${auth}`).toString('base64');
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
        signal: ctrl ? ctrl.signal : undefined,
      });
      const txt = await r.text().catch(() => '');
      return { sent: r.ok, status: r.status, detail: txt.slice(0, 140) };
    }

    if (provider === 'wablas') {
      const domain = String(process.env.WABLAS_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const token = process.env.WABLAS_TOKEN;
      if (!domain || !token) return { sent: false, detail: 'missing_wablas_credentials' };
      const url = photoUrl ? `https://${domain}/api/send-image` : `https://${domain}/api/send-message`;
      const payload = photoUrl
        ? { phone: target, image: photoUrl, caption }
        : { phone: target, message: caption };
      const r = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined,
      });
      const txt = await r.text().catch(() => '');
      return { sent: r.ok, status: r.status, detail: txt.slice(0, 140) };
    }

    return { sent: false, detail: 'unsupported_provider' };
  } catch (err) {
    return { sent: false, detail: String(err?.message || err).slice(0, 120) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendEmailAlert({ toRaw, customerName, customerPhone, customerWaLink, stoneName, stoneType, details, statusLabel, alts, photoUrl }) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const toList = String(toRaw || process.env.ALERT_EMAIL_TO || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.includes('@'));
  if (!apiKey || !toList.length) {
    return { sent: false, detail: !apiKey ? 'missing_resend_api_key' : 'missing_alert_email_to' };
  }
  const from = String(process.env.ALERT_EMAIL_FROM || 'SlabMatch Sourcing <onboarding@resend.dev>').trim();
  const subject = `[SlabMatch] Sourcing Request: ${stoneName}${customerName ? ` — ${customerName}` : ''}`;
  const replyText = encodeURIComponent(
    `Hello ${customerName || 'there'}, this is the SlabMatch sourcing team following up on the ${stoneName} stone you searched on slabmatch.online.`
  );
  const waBtnHref = customerWaLink ? `${customerWaLink}?text=${replyText}` : '';

  const html = `
  <div style="background:#0a0a09;color:#f3f0ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:28px 20px;">
    <div style="max-width:580px;margin:0 auto;border:1px solid #262420;background:#11100e;padding:28px;">
      <p style="margin:0 0 8px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#bfa066;">SLABMATCH · ${escapeHtml(statusLabel)}</p>
      <h2 style="margin:0 0 18px;font-size:22px;font-weight:500;color:#ffffff;">New Stone Sourcing Request</h2>
      ${photoUrl ? `<div style="margin:0 0 20px;"><img src="${escapeHtml(photoUrl)}" alt="Searched stone" style="display:block;width:100%;max-height:360px;object-fit:cover;border:1px solid #2a2722;"></div>` : ''}
      <table style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.55;margin-bottom:22px;">
        ${customerName ? `<tr><td style="padding:7px 0;color:#9b968d;width:140px;border-bottom:1px solid #1e1c19;">Customer</td><td style="padding:7px 0;color:#ffffff;font-weight:600;border-bottom:1px solid #1e1c19;">${escapeHtml(customerName)}</td></tr>` : ''}
        ${customerPhone ? `<tr><td style="padding:7px 0;color:#9b968d;border-bottom:1px solid #1e1c19;">WhatsApp / Phone</td><td style="padding:7px 0;color:#ffffff;border-bottom:1px solid #1e1c19;">${escapeHtml(customerPhone)}</td></tr>` : ''}
        <tr><td style="padding:7px 0;color:#9b968d;border-bottom:1px solid #1e1c19;">Identified Stone</td><td style="padding:7px 0;color:#ffffff;border-bottom:1px solid #1e1c19;">${escapeHtml(stoneName)}${stoneType && stoneType.toLowerCase() !== stoneName.toLowerCase() ? ` (${escapeHtml(stoneType)})` : ''}</td></tr>
        ${details ? `<tr><td style="padding:7px 0;color:#9b968d;border-bottom:1px solid #1e1c19;">Characteristics</td><td style="padding:7px 0;color:#d6d2c9;border-bottom:1px solid #1e1c19;">${escapeHtml(details)}</td></tr>` : ''}
        ${alts ? `<tr><td style="padding:7px 0;color:#9b968d;border-bottom:1px solid #1e1c19;">Closest Shown</td><td style="padding:7px 0;color:#d6d2c9;border-bottom:1px solid #1e1c19;">${escapeHtml(alts)}</td></tr>` : ''}
      </table>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        ${waBtnHref ? `<a href="${escapeHtml(waBtnHref)}" style="display:inline-block;background:#bfa066;color:#0a0a09;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:12px 20px;">Chat Customer on WhatsApp →</a>` : ''}
        ${photoUrl ? `<a href="${escapeHtml(photoUrl)}" style="display:inline-block;border:1px solid #3a362f;color:#e5e1d8;text-decoration:none;font-size:12px;font-weight:500;letter-spacing:.6px;text-transform:uppercase;padding:12px 18px;">Open Full Photo</a>` : ''}
      </div>
    </div>
  </div>`;

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: toList, subject, html }),
      signal: ctrl ? ctrl.signal : undefined,
    });
    const txt = await r.text().catch(() => '');
    return { sent: r.ok, status: r.status, detail: r.ok ? 'email_sent' : txt.slice(0, 140) };
  } catch (err) {
    return { sent: false, detail: String(err?.message || err).slice(0, 120) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const mode = String(body.mode || 'submit_lead').trim().toLowerCase();
    const existingPhotoUrl = typeof body.existingPhotoUrl === 'string' && body.existingPhotoUrl.startsWith('https://')
      ? body.existingPhotoUrl.trim()
      : '';
    const parsed = body.imageDataUrl ? parseDataUrl(body.imageDataUrl) : null;
    if (!parsed && !existingPhotoUrl) {
      return res.status(400).json({ ok: false, error: 'Invalid or missing stone image' });
    }

    const now = Date.now();
    cleanOldHashes(now);

    // 1. Upload the customer's searched stone photo (or reuse existing uploaded URL)
    const photoUrl = existingPhotoUrl || (parsed ? await uploadPhotoToMediaHost(parsed) : null);

    if (mode === 'upload_only') {
      return res.status(200).json({
        ok: true,
        photoUrl,
        notified: false,
        provider: detectProvider() || null,
        detail: 'uploaded_only',
      });
    }

    const customerName = String(body.customerName || '').trim().slice(0, 80);
    const customerPhone = String(body.customerPhone || '').trim().slice(0, 40);
    const customerPhoneDigits = customerPhone.replace(/[^\d]/g, '');
    const customerWaLink = customerPhoneDigits.length >= 7
      ? `https://wa.me/${customerPhoneDigits}`
      : '';

    const dedupSeed = `${photoUrl || ''}|${customerPhoneDigits || customerName}`;
    const imgHash = crypto.createHash('sha1').update(dedupSeed).digest('hex').slice(0, 16);

    // 2. Deduplicate background WA alerts for the same lead + image within 10 minutes
    const alreadySent = recentHashes.has(imgHash);
    if (!alreadySent) recentHashes.set(imgHash, now);

    const stoneName = String(body.stoneName || body.stoneType || 'Natural Stone').trim().slice(0, 80);
    const stoneType = String(body.stoneType || '').trim().slice(0, 60);
    const details = String(body.details || '').trim().slice(0, 140);
    const statusLabel = body.inventoryStatus === 'out_of_stock'
      ? 'Currently Out of Stock'
      : 'Not Available in Inventory';
    const alts = Array.isArray(body.alternatives)
      ? body.alternatives.slice(0, 3).map((s) => String(s).trim()).filter(Boolean).join(', ')
      : '';

    const lines = [
      `[SlabMatch Sourcing Request · ${statusLabel}]`,
    ];
    if (customerName) lines.push(`Customer: ${customerName}`);
    if (customerPhone) lines.push(`WhatsApp / Phone: ${customerPhone}`);
    if (customerWaLink) lines.push(`Chat customer: ${customerWaLink}`);
    lines.push(`Stone: ${stoneName}${stoneType && stoneType.toLowerCase() !== stoneName.toLowerCase() ? ` (${stoneType})` : ''}`);
    if (details) lines.push(`Characteristics: ${details}`);
    if (alts) lines.push(`Closest shown: ${alts}`);
    if (photoUrl) lines.push(`Searched stone photo: ${photoUrl}`);
    const caption = lines.join('\n');

    const provider = detectProvider();
    const hasEmailConfig = Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_TO);
    let notified = false;
    let emailNotified = false;
    let notifyDetail = 'notification_not_configured';

    if (alreadySent) {
      notifyDetail = 'deduplicated';
    } else {
      const detailsParts = [];
      if (hasEmailConfig) {
        const emailRes = await sendEmailAlert({
          toRaw: process.env.ALERT_EMAIL_TO,
          customerName,
          customerPhone,
          customerWaLink,
          stoneName,
          stoneType,
          details,
          statusLabel,
          alts,
          photoUrl,
        });
        emailNotified = Boolean(emailRes.sent);
        if (emailNotified) notified = true;
        detailsParts.push(`email:${emailRes.detail}`);
      }
      if (provider) {
        const target = process.env.ZIQI_WA_NUMBER || DEFAULT_ZIQI_WA;
        const templateDetails = [
          customerName ? `Customer: ${customerName}` : '',
          customerPhone ? `WA: ${customerPhone}` : '',
          details,
        ].filter(Boolean).join(' · ');
        const sendRes = await sendWhatsAppAlert(provider, target, caption, photoUrl, {
          stoneName,
          details: templateDetails,
          alts: customerWaLink ? `Chat: ${customerWaLink}` : alts,
        });
        if (sendRes.sent) notified = true;
        detailsParts.push(`wa:${sendRes.sent ? 'sent' : (sendRes.detail || 'send_failed')}`);
      }
      if (detailsParts.length) notifyDetail = detailsParts.join(' | ');
    }

    return res.status(200).json({
      ok: true,
      photoUrl,
      customerWaLink,
      notified,
      emailNotified,
      emailConfigured: hasEmailConfig,
      provider: provider || null,
      detail: notifyDetail,
    });
  } catch (err) {
    return res.status(200).json({
      ok: false,
      error: String(err?.message || err).slice(0, 140),
    });
  }
}
