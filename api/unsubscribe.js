import { getServerConfig } from '../lib/config.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import {
  clientWantsHtml,
  escapeHtml,
  getClientIp,
  hashIp,
  sendHtml,
  sendJson,
  sendPlainError
} from '../lib/security.js';
import { createSupabaseServerClient } from '../lib/supabaseServer.js';
import { compareTokenHashes, verifySignedToken } from '../lib/tokens.js';

function getTokenFromRequest(req) {
  if (req.query && typeof req.query.token === 'string') {
    return req.query.token;
  }
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    return parsed.searchParams.get('token') || '';
  } catch {
    return '';
  }
}

function renderStatusPage({ title, message, siteUrl, isSuccess }) {
  const accent = isSuccess ? '#14532d' : '#991b1b';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — Matchroom</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8f7f4; color: #1a202c; margin: 0; padding: 32px 16px; }
    main { max-width: 520px; margin: 48px auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px; }
    h1 { font-size: 22px; margin: 0 0 12px; color: ${accent}; }
    p { line-height: 1.6; margin: 0 0 20px; }
    a { color: #14532d; font-weight: 600; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
    <p><a href="${escapeHtml(siteUrl)}">Return to Matchroom waitlist</a></p>
  </main>
</body>
</html>`;
}

export function createUnsubscribeHandler(deps = {}) {
  return async function handler(req, res) {
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return sendPlainError(res, 405, 'Method not allowed.');
    }

    const wantsHtml = req.method === 'GET' && clientWantsHtml(req);
    const cfgResult = (deps.getServerConfig || getServerConfig)();
    if (!cfgResult.ok) {
      return wantsHtml
        ? sendHtml(
            res,
            503,
            renderStatusPage({
              title: 'Service unavailable',
              message: 'Please try again in a few minutes.',
              siteUrl: '/',
              isSuccess: false
            })
          )
        : sendPlainError(res, 503, 'Service is temporarily unavailable.');
    }
    const config = cfgResult.config;

    const respondError = (status, message) => {
      if (wantsHtml) {
        return sendHtml(
          res,
          status,
          renderStatusPage({
            title: 'Unsubscribe link unavailable',
            message,
            siteUrl: config.siteUrl,
            isSuccess: false
          })
        );
      }
      return sendPlainError(res, status, message);
    };

    const supabase = (deps.createSupabase || createSupabaseServerClient)(config);
    const rateLimiter = deps.checkRateLimit || checkRateLimit;
    const nowMs = (deps.now || Date.now)();

    try {
      const ipHash = hashIp(getClientIp(req), config.ipHashSecret);
      const rl = await rateLimiter(supabase, { scope: 'unsubscribe', ipHash });
      if (!rl.allowed) {
        return respondError(429, 'Too many requests. Please try again later.');
      }

      const token = getTokenFromRequest(req);
      const verified = verifySignedToken(token, {
        expectedPurpose: 'unsubscribe',
        secret: config.tokenSigningSecret,
        nowMs
      });

      if (!verified.valid) {
        return respondError(400, 'This unsubscribe link is invalid or has expired.');
      }

      const { data: row, error: fetchError } = await supabase
        .from('waitlist_signups')
        .select('id, unsubscribed, unsubscribe_token_hash, unsubscribe_token_expires_at')
        .eq('id', verified.signupId)
        .maybeSingle();

      if (fetchError || !row) {
        return respondError(400, 'This unsubscribe link is invalid or has expired.');
      }

      if (
        row.unsubscribed ||
        !row.unsubscribe_token_hash ||
        !compareTokenHashes(row.unsubscribe_token_hash, verified.tokenHash)
      ) {
        return respondError(400, 'This unsubscribe link has already been used or is no longer valid.');
      }

      if (
        !row.unsubscribe_token_expires_at ||
        new Date(row.unsubscribe_token_expires_at).getTime() <= nowMs
      ) {
        return respondError(400, 'This unsubscribe link is invalid or has expired.');
      }

      const { data: updated, error: updateError } = await supabase
        .from('waitlist_signups')
        .update({
          unsubscribed: true,
          unsubscribed_at: new Date(nowMs).toISOString(),
          marketing_opt_in: false,
          unsubscribe_token_hash: null,
          unsubscribe_token_expires_at: null,
          confirm_token_hash: null,
          confirm_token_expires_at: null
        })
        .eq('id', verified.signupId)
        .eq('unsubscribe_token_hash', verified.tokenHash)
        .select('id')
        .maybeSingle();

      if (updateError || !updated) {
        return respondError(400, 'This unsubscribe link has already been used or is no longer valid.');
      }

      if (wantsHtml) {
        return sendHtml(
          res,
          200,
          renderStatusPage({
            title: 'Unsubscribed',
            message:
              'You have been unsubscribed from the Matchroom waitlist and will not receive further waitlist emails.',
            siteUrl: config.siteUrl,
            isSuccess: true
          })
        );
      }

      return sendJson(res, 200, { ok: true, status: 'unsubscribed' });
    } catch {
      return respondError(500, 'Unable to process your unsubscribe request right now.');
    }
  };
}

export default createUnsubscribeHandler();
