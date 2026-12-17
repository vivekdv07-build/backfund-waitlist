import { escapeHtml } from '../security.js';
import { createResendAdapter } from './resendAdapter.js';

/**
 * Builds email messages and dispatches them via a swappable provider adapter.
 * Never logs personal data, recipients, or raw tokens.
 */
export function createEmailService({ adapter, siteUrl, privacyAlertTo }) {
  async function sendWaitlistConfirmation({ to, fullName, role, confirmToken, unsubscribeToken }) {
    const confirmUrl = `${siteUrl}/api/confirm?token=${encodeURIComponent(confirmToken)}`;
    const unsubscribeUrl = `${siteUrl}/api/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;

    const subject = 'Confirm your Matchroom waitlist email';
    const text = [
      `Hi ${fullName},`,
      '',
      `Thanks for joining the Matchroom waitlist (${role}).`,
      'Matchroom is being built as an introduction platform connecting Indian business owners seeking funding with Indian investors looking for businesses.',
      'Matchroom does not invest, handle money, provide investment advice or recommendations, take equity, or guarantee introductions, investment, or funding.',
      '',
      'Please confirm your email address using this link (expires in 24 hours):',
      confirmUrl,
      '',
      'If you did not request this or want to remove yourself from the waitlist, use this unsubscribe link:',
      unsubscribeUrl
    ].join('\n');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1a202c; line-height: 1.6; max-width: 560px; margin: 0 auto; padding: 24px;">
        <h1 style="font-size: 20px; margin-bottom: 12px;">Confirm your Matchroom waitlist email</h1>
        <p>Hi ${escapeHtml(fullName)},</p>
        <p>Thanks for joining the Matchroom waitlist as a <strong>${escapeHtml(role)}</strong>.</p>
        <p>Matchroom is being built as an introduction platform connecting Indian business owners seeking funding with Indian investors looking for businesses. Matchroom does not invest, handle money, provide investment advice or recommendations, take equity, or guarantee introductions, investment, or funding.</p>
        <p style="margin: 24px 0;">
          <a href="${escapeHtml(confirmUrl)}" style="display: inline-block; background: #14532d; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600;">Confirm email address</a>
        </p>
        <p style="font-size: 13px; color: #4a5568;">This link expires in 24 hours and can only be used once.</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="font-size: 12px; color: #4a5568;">
          Didn’t request this or want to leave the waitlist?
          <a href="${escapeHtml(unsubscribeUrl)}" style="color: #14532d;">Unsubscribe here</a>.
        </p>
      </div>
    `.trim();

    return adapter.send({
      to,
      subject,
      text,
      html,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
      }
    });
  }

  async function sendPrivacyRequestEmails({ requestId, requestType, fullName, email, details }) {
    const ownerSubject = `[Matchroom Privacy Request] ${requestType} (${requestId})`;
    const ownerText = [
      'A new waitlist privacy request was submitted.',
      `Request ID: ${requestId}`,
      `Type: ${requestType}`,
      `Name: ${fullName}`,
      `Email: ${email}`,
      `Details: ${details || '(none provided)'}`,
      '',
      'Handle this request via the secure export/deletion scripts documented in README.md.'
    ].join('\n');

    const ackSubject = 'We received your Matchroom privacy request';
    const ackText = [
      `Hi ${fullName},`,
      '',
      `We received your ${requestType} request (reference: ${requestId}).`,
      'We will review it and respond using the email address you provided.',
      '',
      'Matchroom Waitlist'
    ].join('\n');

    const [alertRes, ackRes] = await Promise.all([
      adapter.send({
        to: privacyAlertTo,
        subject: ownerSubject,
        text: ownerText,
        html: `<pre style="font-family: monospace; white-space: pre-wrap;">${escapeHtml(ownerText)}</pre>`
      }),
      adapter.send({
        to: email,
        subject: ackSubject,
        text: ackText,
        html: `<p>Hi ${escapeHtml(fullName)},</p><p>We received your <strong>${escapeHtml(requestType)}</strong> request (reference: <code>${escapeHtml(requestId)}</code>). We will review it and follow up by email.</p>`
      })
    ]);

    return {
      alertOk: Boolean(alertRes?.ok),
      ackOk: Boolean(ackRes?.ok)
    };
  }

  return {
    sendWaitlistConfirmation,
    sendPrivacyRequestEmails
  };
}

export function createDefaultEmailService(config) {
  const adapter = createResendAdapter({
    apiKey: config.resendApiKey,
    fromEmail: config.resendFromEmail
  });
  return createEmailService({
    adapter,
    siteUrl: config.siteUrl,
    privacyAlertTo: config.privacyAlertTo
  });
}
