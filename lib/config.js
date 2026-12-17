// Server-only environment configuration loader.
// Never exposes missing variable names or secret values to browser responses.

const REQUIRED_ENV_VARS = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'IP_HASH_SECRET',
  'TOKEN_SIGNING_SECRET',
  'CRON_SECRET',
  'RESEND_API_KEY',
  'RESEND_FROM_EMAIL',
  'PRIVACY_ALERT_TO',
  'SITE_URL'
];

function parsePositiveInt(value, fallback) {
  const num = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

/**
 * Loads and validates server configuration from process.env (or an injected env object in tests).
 * Returns { ok: false } if any required setting is missing or invalid.
 */
export function getServerConfig(env = process.env) {
  for (const key of REQUIRED_ENV_VARS) {
    const val = env[key];
    if (typeof val !== 'string' || val.trim() === '') {
      return { ok: false };
    }
  }

  let siteOrigin;
  try {
    const parsedUrl = new URL(env.SITE_URL.trim());
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return { ok: false };
    }
    siteOrigin = parsedUrl.origin;
  } catch {
    return { ok: false };
  }

  return {
    ok: true,
    config: {
      supabaseUrl: env.SUPABASE_URL.trim(),
      supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY.trim(),
      ipHashSecret: env.IP_HASH_SECRET.trim(),
      tokenSigningSecret: env.TOKEN_SIGNING_SECRET.trim(),
      cronSecret: env.CRON_SECRET.trim(),
      resendApiKey: env.RESEND_API_KEY.trim(),
      resendFromEmail: env.RESEND_FROM_EMAIL.trim(),
      privacyAlertTo: env.PRIVACY_ALERT_TO.trim(),
      siteUrl: siteOrigin,
      requireConfirmation: String(env.REQUIRE_CONFIRMATION ?? 'true').toLowerCase() !== 'false',
      retentionDays: parsePositiveInt(env.RETENTION_DAYS, 365),
      unconfirmedRetentionDays: parsePositiveInt(env.UNCONFIRMED_RETENTION_DAYS, 30)
    }
  };
}
