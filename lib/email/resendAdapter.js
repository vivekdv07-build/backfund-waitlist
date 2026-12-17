import { Resend } from 'resend';

/**
 * Small swappable Resend email adapter.
 * Never logs recipient addresses, message bodies, or tokens.
 */
export function createResendAdapter({ apiKey, fromEmail }) {
  const client = new Resend(apiKey);

  return {
    async send({ to, subject, text, html, headers }) {
      const result = await client.emails.send({
        from: fromEmail,
        to,
        subject,
        text,
        html,
        headers
      });

      if (result?.error) {
        return { ok: false };
      }

      return { ok: true, id: result?.data?.id ?? null };
    }
  };
}
