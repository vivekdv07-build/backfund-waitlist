import { CONSENT_VERSION } from '../shared/waitlistOptions.js';
import { validateWaitlistSubmission } from '../shared/waitlistValidation.js';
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
import {
  CONFIRM_TOKEN_TTL_SECONDS,
  UNSUBSCRIBE_TOKEN_TTL_SECONDS,
  createSignedToken
} from '../lib/tokens.js';

function addDaysIso(days, nowMs = Date.now()) {
  return new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();
}

async function countEarlierRegistrations(supabase, signupId) {
  try {
    const { data: signup, error: signupError } = await supabase.from('waitlist_signups')
      .select('created_at').eq('id', signupId).single();
    if (signupError || !signup?.created_at) return null;
    const [earlier, tied] = await Promise.all([
      supabase.from('waitlist_signups').select('id', { count: 'exact', head: true })
        .eq('is_test', false).lt('created_at', signup.created_at),
      supabase.from('waitlist_signups').select('id', { count: 'exact', head: true })
        .eq('is_test', false).eq('created_at', signup.created_at).lt('id', signupId)
    ]);
    if (earlier.error || tied.error || !Number.isSafeInteger(earlier.count) || !Number.isSafeInteger(tied.count)) return null;
    return earlier.count + tied.count;
  } catch {
    return null;
  }
}

export function createWaitlistHandler(deps = {}) {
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

    const validation = validateWaitlistSubmission(bodyResult.data);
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
      const rl = await rateLimiter(supabase, { scope: 'waitlist', ipHash });
      if (!rl.allowed) {
        return sendPlainError(res, 429, 'Too many requests. Please try again later.');
      }

      const data = validation.data;
      const requireConfirm = config.requireConfirmation;
      const retentionDays = requireConfirm
        ? config.unconfirmedRetentionDays
        : config.retentionDays;

      const { data: regRows, error: regError } = await supabase.rpc('register_waitlist_signup', {
        p_role: data.role,
        p_full_name: data.name,
        p_email: data.email,
        p_city: data.city,
        p_phone: data.phone,
        p_role_answers: data.roleAnswers,
        p_expectations: data.expectations,
        p_consent_version: CONSENT_VERSION,
        p_marketing_opt_in: data.marketingOptIn,
        p_confirm_token_hash: null,
        p_confirm_token_expires_at: null,
        p_unsubscribe_token_hash: null,
        p_unsubscribe_token_expires_at: null,
        p_is_test: Boolean(deps.isTest),
        p_retention_expires_at: addDaysIso(retentionDays, nowMs),
        p_confirmed: !requireConfirm,
        p_email_delivery_status: requireConfirm ? 'pending' : 'not_required'
      });

      if (regError) {
        return sendPlainError(res, 500, 'Unable to save your waitlist request right now.');
      }

      const reg = Array.isArray(regRows) ? regRows[0] : regRows;
      if (!reg || !reg.signup_id) {
        return sendPlainError(res, 500, 'Unable to save your waitlist request right now.');
      }

      const beforeCount = await countEarlierRegistrations(supabase, reg.signup_id);

      if (requireConfirm && reg.should_send_email) {
        const confirmTok = createSignedToken({
          purpose: 'confirm',
          signupId: reg.signup_id,
          ttlSeconds: CONFIRM_TOKEN_TTL_SECONDS,
          secret: config.tokenSigningSecret,
          nowMs
        });
        const unsubTok = createSignedToken({
          purpose: 'unsubscribe',
          signupId: reg.signup_id,
          ttlSeconds: UNSUBSCRIBE_TOKEN_TTL_SECONDS,
          secret: config.tokenSigningSecret,
          nowMs
        });

        await supabase
          .from('waitlist_signups')
          .update({
            confirm_token_hash: confirmTok.tokenHash,
            confirm_token_expires_at: confirmTok.expiresAtIso,
            unsubscribe_token_hash: unsubTok.tokenHash,
            unsubscribe_token_expires_at: unsubTok.expiresAtIso
          })
          .eq('id', reg.signup_id);

        let emailSent = false;
        try {
          const emailResult = await emailService.sendWaitlistConfirmation({
            to: data.email,
            fullName: data.name,
            role: data.role,
            confirmToken: confirmTok.token,
            unsubscribeToken: unsubTok.token
          });
          emailSent = Boolean(emailResult?.ok);
        } catch {
          emailSent = false;
        }

        await supabase
          .from('waitlist_signups')
          .update({
            email_delivery_status: emailSent ? 'sent' : 'pending_retry',
            email_retry_count: emailSent ? 0 : 1,
            last_email_attempt_at: new Date(nowMs).toISOString()
          })
          .eq('id', reg.signup_id);
      }

      return sendJson(res, 200, {
        ok: true,
        before: beforeCount
      });
    } catch {
      return sendPlainError(res, 500, 'Unable to save your waitlist request right now.');
    }
  };
}

export default createWaitlistHandler();
