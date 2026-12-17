import crypto from 'node:crypto';

export const MAX_BODY_BYTES = 20 * 1024; // 20 KB strict limit

export function applySecurityHeaders(res, { isHtml = false } = {}) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  if (isHtml) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    );
  } else {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    );
  }
}

export function sendJson(res, statusCode, payload) {
  applySecurityHeaders(res, { isHtml: false });
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function sendHtml(res, statusCode, html) {
  applySecurityHeaders(res, { isHtml: true });
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(html);
}

export function sendPlainError(res, statusCode, message) {
  sendJson(res, statusCode, { ok: false, error: message });
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function clientWantsHtml(req) {
  const accept = String(req.headers?.accept ?? '').toLowerCase();
  return accept.includes('text/html') && !accept.includes('application/json');
}

/**
 * Verifies that a state-changing request comes from the configured site origin.
 */
export function isSameOriginRequest(req, expectedOrigin) {
  const headers = req.headers || {};
  const originHeader = headers.origin;
  const refererHeader = headers.referer;
  const secFetchSite = String(headers['sec-fetch-site'] ?? '').toLowerCase();

  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false;
  }

  if (typeof originHeader === 'string' && originHeader.trim() !== '') {
    try {
      return new URL(originHeader.trim()).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  if (typeof refererHeader === 'string' && refererHeader.trim() !== '') {
    try {
      return new URL(refererHeader.trim()).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Reads and parses a strict JSON request body up to maxBytes (default 20 KB).
 */
export async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  const contentType = String(req.headers?.['content-type'] ?? '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return { ok: false, status: 415, error: 'Unsupported content type.' };
  }

  const contentLengthHeader = req.headers?.['content-length'];
  if (contentLengthHeader !== undefined) {
    const declaredLength = Number.parseInt(String(contentLengthHeader), 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload is too large.' };
    }
  }

  // Handle pre-parsed bodies (for serverless runtimes or test harnesses)
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return { ok: false, status: 413, error: 'Request payload is too large.' };
      }
      try {
        return { ok: true, data: JSON.parse(req.body) };
      } catch {
        return { ok: false, status: 400, error: 'Invalid JSON request body.' };
      }
    }

    if (typeof req.body === 'object') {
      try {
        const serialized = JSON.stringify(req.body);
        if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
          return { ok: false, status: 413, error: 'Request payload is too large.' };
        }
        return { ok: true, data: req.body };
      } catch {
        return { ok: false, status: 400, error: 'Invalid JSON request body.' };
      }
    }

    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }

  return new Promise((resolve) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (result) => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };

    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        finish({ ok: false, status: 413, error: 'Request payload is too large.' });
        if (typeof req.destroy === 'function') {
          req.destroy();
        }
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        finish({ ok: false, status: 400, error: 'Request body is required.' });
        return;
      }
      try {
        finish({ ok: true, data: JSON.parse(raw) });
      } catch {
        finish({ ok: false, status: 400, error: 'Invalid JSON request body.' });
      }
    });

    req.on('error', () => {
      finish({ ok: false, status: 400, error: 'Unable to read request body.' });
    });
  });
}

/**
 * Extracts client IP for hashing; never log or store the raw IP.
 */
export function getClientIp(req) {
  const headers = req.headers || {};
  const cfIp = headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const forwarded = headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function hashIp(ip, secret) {
  return crypto.createHmac('sha256', secret).update(String(ip || 'unknown')).digest('hex');
}

export function safeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
