import { validatePrivacyRequest } from '../shared/waitlistValidation.js';
import { getServerConfig } from '../lib/config.js';
import { createDefaultEmailService } from '../lib/email/index.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import {
  getClientIp,
  hashIp,
  isSameOriginRequest,
  readJsonBody,
  sendJson,
  sendPlainError
} from '../lib/security.js';
import { createSupabaseServerClient } from '../lib/supabaseServer.js';

export function createPrivacyRequestHandler(deps = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendPlainError(res, 405, 'Method not allowed.');
    }

    const cfgResult = (deps.getServerConfig || getServerConfig)();
    if (!cfgResult.ok) {
      return sendPlainError(res, 503, 'Service is temporarily unavailable.');
    }
    const config = cfgResult.config;

    if (!isSameOriginRequest(req, config.siteUrl)) {
      return sendPlainError(res, 403, 'Request origin is not permitted.');
    }

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) {
      return sendPlainError(res, bodyResult.status, bodyResult.error);
    }

    const validation = validatePrivacyRequest(bodyResult.data);
    if (validation.isHoneypot) {
      return sendPlainError(res, 400, 'Unable to process submission.');
    }
    if (!validation.ok) {
      return sendJson(res, 400, {
        ok: false,
        error: validation.error,
        fieldErrors: validation.fieldErrors
      });
    }

    const supabase = (deps.createSupabase || createSupabaseServerClient)(config);
    const rateLimiter = deps.checkRateLimit || checkRateLimit;
    const emailService = (deps.createEmailService || createDefaultEmailService)(config);
    const nowMs = (deps.now || Date.now)();

    try {
      const ipHash = hashIp(getClientIp(req), config.ipHashSecret);
      const rl = await rateLimiter(supabase, { scope: 'privacy_request', ipHash });
      if (!rl.allowed) {
        return sendPlainError(res, 429, 'Too many requests. Please try again later.');
      }

      const data = validation.data;
      const retentionExpiresAt = new Date(
        nowMs + config.retentionDays * 24 * 60 * 60 * 1000
      ).toISOString();

      const { data: inserted, error: insertError } = await supabase
        .from('privacy_requests')
        .insert({
          request_type: data.requestType,
          full_name: data.fullName,
          email: data.email,
          details: data.details,
          status: 'received',
          alert_delivery_status: 'pending',
          ack_delivery_status: 'pending',
          retention_expires_at: retentionExpiresAt
        })
        .select('id')
        .single();

      if (insertError || !inserted?.id) {
        return sendPlainError(res, 500, 'Unable to record your privacy request right now.');
      }

      let alertOk = false;
      let ackOk = false;
      try {
        const mailResult = await emailService.sendPrivacyRequestEmails({
          requestId: inserted.id,
          requestType: data.requestType,
          fullName: data.fullName,
          email: data.email,
          details: data.details
        });
        alertOk = Boolean(mailResult?.alertOk);
        ackOk = Boolean(mailResult?.ackOk);
      } catch {
        alertOk = false;
        ackOk = false;
      }

      await supabase
        .from('privacy_requests')
        .update({
          alert_delivery_status: alertOk ? 'sent' : 'pending_retry',
          ack_delivery_status: ackOk ? 'sent' : 'pending_retry'
        })
        .eq('id', inserted.id);

      return sendJson(res, 200, {
        ok: true,
        requestId: inserted.id
      });
    } catch {
      return sendPlainError(res, 500, 'Unable to record your privacy request right now.');
    }
  };
}

export default createPrivacyRequestHandler();
