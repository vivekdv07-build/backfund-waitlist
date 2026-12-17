import { getServerConfig } from '../lib/config.js';
import { sendJson, sendPlainError } from '../lib/security.js';

export function createHealthHandler(deps = {}) {
  return async function handler(req, res) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return sendPlainError(res, 405, 'Method not allowed.');
    }

    const cfgResult = (deps.getServerConfig || getServerConfig)();
    if (!cfgResult.ok) {
      return sendJson(res, 503, { ok: false, status: 'unavailable' });
    }

    return sendJson(res, 200, { ok: true, status: 'ok' });
  };
}

export default createHealthHandler();
