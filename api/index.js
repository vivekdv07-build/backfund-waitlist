import { sendPlainError } from '../lib/security.js';

export default function handler(req, res) {
  return sendPlainError(res, 404, 'Not found.');
}
