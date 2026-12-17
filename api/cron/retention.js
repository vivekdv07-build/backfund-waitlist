import { getServerConfig } from '../../lib/config.js';
import { safeEqualStrings, sendJson, sendPlainError } from '../../lib/security.js';
import { createSupabaseServerClient } from '../../lib/supabaseServer.js';

function extractBearerToken(req) {
  const auth = req.headers?.authorization;
  if (typeof auth !== 'string') return '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export function createRetentionCronHandler(deps = {}) {
  return async function handler(req, res) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return sendPlainError(res, 405, 'Method not allowed.');
    }

    const cfgResult = (deps.getServerConfig || getServerConfig)();
    if (!cfgResult.ok) {
      return sendPlainError(res, 503, 'Service is temporarily unavailable.');
    }
    const config = cfgResult.config;

    const providedSecret = extractBearerToken(req);
    if (!providedSecret || !safeEqualStrings(providedSecret, config.cronSecret)) {
      return sendPlainError(res, 401, 'Unauthorized.');
    }

    const supabase = (deps.createSupabase || createSupabaseServerClient)(config);

    try {
      const { data, error } = await supabase.rpc('run_retention_cleanup', {
        p_rate_limit_retention_days: 7
      });

      if (error) {
        return sendPlainError(res, 500, 'Retention cleanup failed.');
      }

      return sendJson(res, 200, {
        ok: true,
        counts: data || {}
      });
    } catch {
      return sendPlainError(res, 500, 'Retention cleanup failed.');
    }
  };
}

export default createRetentionCronHandler();
