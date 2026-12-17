import { sendPlainError } from '../lib/security.js';

/**
 * Catch-all handler returning a plain 404 for unknown /api/* routes.
 */
export default function handler(req, res) {
  return sendPlainError(res, 404, 'Not found.');
}
