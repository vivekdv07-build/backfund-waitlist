import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createWaitlistHandler } from '../api/waitlist.js';
import { createConfirmHandler } from '../api/confirm.js';
import { createUnsubscribeHandler } from '../api/unsubscribe.js';
import { createPrivacyRequestHandler } from '../api/privacy-request.js';
import { createRetentionCronHandler } from '../api/cron/retention.js';
import { createHealthHandler } from '../api/health.js';
import notFoundHandler from '../api/[...path].js';
import { createSignedToken, CONFIRM_TOKEN_TTL_SECONDS } from '../lib/tokens.js';
import { createMockSupabase } from './helpers/mockSupabase.js';

const TEST_CONFIG = {
  supabaseUrl: 'https://example.supabase.co',
  supabaseServiceRoleKey: 'test-service-role-key',
  ipHashSecret: 'a'.repeat(64),
  tokenSigningSecret: 'b'.repeat(64),
  cronSecret: 'c'.repeat(64),
  resendApiKey: 're_test_key',
  resendFromEmail: 'Matchroom <waitlist@example.com>',
  privacyAlertTo: 'privacy@example.com',
  siteUrl: 'https://waitlist.example.com',
  requireConfirmation: true,
  retentionDays: 365,
  unconfirmedRetentionDays: 30
};

function makeRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    bodyText: '',
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
    end(chunk = '') {
      this.bodyText += String(chunk);
    },
    json() {
      return JSON.parse(this.bodyText);
    }
  };
}

function makeReq({
  method = 'POST',
  url = '/api/waitlist',
  headers = {},
  body,
  rawStreamBody,
  ip = '203.0.113.10'
} = {}) {
  const normalizedHeaders = {
    origin: TEST_CONFIG.siteUrl,
    'content-type': 'application/json',
    'x-forwarded-for': ip,
    ...headers
  };

  if (rawStreamBody !== undefined) {
    const stream = Readable.from([rawStreamBody]);
    stream.method = method;
    stream.url = url;
    stream.headers = normalizedHeaders;
    return stream;
  }

  return {
    method,
    url,
    headers: normalizedHeaders,
    body,
    socket: { remoteAddress: ip }
  };
}

function makeEmailRecorder({ shouldFail = false } = {}) {
  const sentConfirmations = [];
  const sentPrivacy = [];
  return {
    sentConfirmations,
    sentPrivacy,
    factory() {
      return {
        async sendWaitlistConfirmation(payload) {
          sentConfirmations.push(payload);
          return { ok: !shouldFail };
        },
        async sendPrivacyRequestEmails(payload) {
          sentPrivacy.push(payload);
          return { alertOk: !shouldFail, ackOk: !shouldFail };
        }
      };
    }
  };
}

describe('Waitlist API routes', () => {
  it('handles both Business owner and Investor submissions with accurate per-role before counts', async () => {
    const supabase = createMockSupabase();
    const emails = makeEmailRecorder();
    const handler = createWaitlistHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      createEmailService: emails.factory
    });

    const res1 = makeRes();
    await handler(
      makeReq({
        body: {
          role: 'Business owner',
          name: 'Ananya Sharma',
          email: 'Ananya@Example.com',
          consent: 'yes',
          marketing_opt_in: true,
          stage: 'Seed',
          sector: 'Manufacturing',
          amount_seeking: '₹50 lakh – ₹1 crore'
        }
      }),
      res1
    );

    expect(res1.statusCode).toBe(200);
    expect(res1.json()).toEqual({ ok: true, before: 0 });
    expect(res1.getHeader('cache-control')).toContain('no-store');
    expect(emails.sentConfirmations).toHaveLength(1);

    const res2 = makeRes();
    await handler(
      makeReq({
        ip: '203.0.113.11',
        body: {
          role: 'Business owner',
          name: 'Karan Mehta',
          email: 'karan@example.com',
          consent: true
        }
      }),
      res2
    );
    expect(res2.statusCode).toBe(200);
    expect(res2.json()).toEqual({ ok: true, before: 1 });

    const res3 = makeRes();
    await handler(
      makeReq({
        ip: '203.0.113.12',
        body: {
          role: 'Investor',
          name: 'Vikram Desai',
          email: 'vikram@example.com',
          consent: true,
          investor_type: ['Family office'],
          stages_invested: ['Seed'],
          cheque_size: '₹1–5 crore'
        }
      }),
      res3
    );

    expect(res3.statusCode).toBe(200);
    expect(res3.json()).toEqual({ ok: true, before: 0 });
    expect(emails.sentConfirmations).toHaveLength(3);
  });

  it('handles duplicate and simultaneous submissions safely without revealing email existence', async () => {
    const supabase = createMockSupabase();
    const emails = makeEmailRecorder();
    const handler = createWaitlistHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      createEmailService: emails.factory
    });

    const payload = {
      role: 'Business owner',
      name: 'Riya Patel',
      email: 'riya@example.com',
      consent: true
    };

    const [resA, resB] = [makeRes(), makeRes()];
    await Promise.all([
      handler(makeReq({ body: payload, ip: '203.0.113.20' }), resA),
      handler(makeReq({ body: payload, ip: '203.0.113.21' }), resB)
    ]);

    expect(resA.statusCode).toBe(200);
    expect(resB.statusCode).toBe(200);
    expect(resA.json()).toEqual({ ok: true, before: 0 });
    expect(resB.json()).toEqual({ ok: true, before: 0 });
    expect(supabase.state.waitlist_signups).toHaveLength(1);
  });

  it('rejects honeypot submissions without saving or sending email', async () => {
    const supabase = createMockSupabase();
    const emails = makeEmailRecorder();
    const handler = createWaitlistHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      createEmailService: emails.factory
    });

    const res = makeRes();
    await handler(
      makeReq({
        body: {
          role: 'Investor',
          name: 'Spam Bot',
          email: 'spam@example.com',
          consent: true,
          'bot-field': 'filled'
        }
      }),
      res
    );

    expect(res.statusCode).toBe(400);
    expect(supabase.state.waitlist_signups).toHaveLength(0);
    expect(emails.sentConfirmations).toHaveLength(0);
  });

  it('preserves signup and marks pending_retry if Resend fails', async () => {
    const supabase = createMockSupabase();
    const emails = makeEmailRecorder({ shouldFail: true });
    const handler = createWaitlistHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      createEmailService: emails.factory
    });

    const res = makeRes();
    await handler(
      makeReq({
        body: {
          role: 'Business owner',
          name: 'Devika Joshi',
          email: 'devika@example.com',
          consent: true
        }
      }),
      res
    );

    expect(res.statusCode).toBe(200);
    expect(supabase.state.waitlist_signups).toHaveLength(1);
    expect(supabase.state.waitlist_signups[0].email_delivery_status).toBe('pending_retry');
    expect(supabase.state.waitlist_signups[0].email_retry_count).toBe(1);
  });

  it('enforces rate limits, oversized bodies (>20KB), invalid JSON, wrong method, wrong content type, and bad origin', async () => {
    const supabase = createMockSupabase();
    const emails = makeEmailRecorder();
    const handler = createWaitlistHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      createEmailService: emails.factory
    });

    const wrongMethod = makeRes();
    await handler(makeReq({ method: 'GET' }), wrongMethod);
    expect(wrongMethod.statusCode).toBe(405);

    const missingCfgHandler = createWaitlistHandler({
      getServerConfig: () => ({ ok: false })
    });
    const missingCfgRes = makeRes();
    await missingCfgHandler(makeReq({ body: {} }), missingCfgRes);
    expect(missingCfgRes.statusCode).toBe(503);
    expect(missingCfgRes.bodyText).not.toContain('SUPABASE');

    const badOrigin = makeRes();
    await handler(
      makeReq({
        headers: { origin: 'https://evil.example.com' },
        body: { role: 'Investor', name: 'A', email: 'a@b.com', consent: true }
      }),
      badOrigin
    );
    expect(badOrigin.statusCode).toBe(403);

    const badCt = makeRes();
    await handler(
      makeReq({
        headers: { 'content-type': 'text/plain' },
        body: 'hello'
      }),
      badCt
    );
    expect(badCt.statusCode).toBe(415);

    const badJson = makeRes();
    await handler(makeReq({ rawStreamBody: '{"role":' }), badJson);
    expect(badJson.statusCode).toBe(400);

    const oversized = makeRes();
    await handler(
      makeReq({
        rawStreamBody: JSON.stringify({
          role: 'Investor',
          name: 'Big Payload',
          email: 'big@example.com',
          consent: true,
          expectations: 'x'.repeat(21 * 1024)
        })
      }),
      oversized
    );
    expect(oversized.statusCode).toBe(413);

    for (let i = 0; i < 5; i += 1) {
      const okRes = makeRes();
      await handler(
        makeReq({
          ip: '198.51.100.77',
          body: {
            role: 'Investor',
            name: `Person ${i}`,
            email: `person${i}@example.com`,
            consent: true
          }
        }),
        okRes
      );
      expect(okRes.statusCode).toBe(200);
    }
    const limitedRes = makeRes();
    await handler(
      makeReq({
        ip: '198.51.100.77',
        body: {
          role: 'Investor',
          name: 'Person 6',
          email: 'person6@example.com',
          consent: true
        }
      }),
      limitedRes
    );
    expect(limitedRes.statusCode).toBe(429);
  });

  it('handles confirmation and unsubscribe tokens: valid, expired, replayed, and tampered', async () => {
    const supabase = createMockSupabase();
    const emails = makeEmailRecorder();
    const nowMs = Date.UTC(2026, 11, 15, 12, 0, 0);

    const waitlistHandler = createWaitlistHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      createEmailService: emails.factory,
      now: () => nowMs
    });

    const confirmHandler = createConfirmHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      now: () => nowMs
    });

    const unsubscribeHandler = createUnsubscribeHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      now: () => nowMs
    });

    await waitlistHandler(
      makeReq({
        body: {
          role: 'Business owner',
          name: 'Meera Iyer',
          email: 'meera@example.com',
          consent: true,
          marketing_opt_in: true
        }
      }),
      makeRes()
    );

    const { confirmToken, unsubscribeToken } = emails.sentConfirmations[0];

    const tamperedConfirm = makeRes();
    await confirmHandler(
      makeReq({
        method: 'GET',
        url: `/api/confirm?token=${encodeURIComponent(`${confirmToken}x`)}`
      }),
      tamperedConfirm
    );
    expect(tamperedConfirm.statusCode).toBe(400);

    const validConfirm = makeRes();
    await confirmHandler(
      makeReq({
        method: 'GET',
        url: `/api/confirm?token=${encodeURIComponent(confirmToken)}`
      }),
      validConfirm
    );
    expect(validConfirm.statusCode).toBe(200);
    expect(supabase.state.waitlist_signups[0].confirmed).toBe(true);

    const replayConfirm = makeRes();
    await confirmHandler(
      makeReq({
        method: 'GET',
        url: `/api/confirm?token=${encodeURIComponent(confirmToken)}`
      }),
      replayConfirm
    );
    expect(replayConfirm.statusCode).toBe(400);

    const expiredConfirmHandler = createConfirmHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      now: () => nowMs + (CONFIRM_TOKEN_TTL_SECONDS + 60) * 1000
    });
    const freshToken = createSignedToken({
      purpose: 'confirm',
      signupId: supabase.state.waitlist_signups[0].id,
      ttlSeconds: CONFIRM_TOKEN_TTL_SECONDS,
      secret: TEST_CONFIG.tokenSigningSecret,
      nowMs
    });
    const expiredRes = makeRes();
    await expiredConfirmHandler(
      makeReq({
        method: 'GET',
        url: `/api/confirm?token=${encodeURIComponent(freshToken.token)}`
      }),
      expiredRes
    );
    expect(expiredRes.statusCode).toBe(400);

    const validUnsub = makeRes();
    await unsubscribeHandler(
      makeReq({
        method: 'POST',
        url: `/api/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`
      }),
      validUnsub
    );
    expect(validUnsub.statusCode).toBe(200);
    expect(supabase.state.waitlist_signups[0].unsubscribed).toBe(true);
    expect(supabase.state.waitlist_signups[0].marketing_opt_in).toBe(false);

    const replayUnsub = makeRes();
    await unsubscribeHandler(
      makeReq({
        method: 'GET',
        url: `/api/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`
      }),
      replayUnsub
    );
    expect(replayUnsub.statusCode).toBe(400);
  });

  it('records privacy requests and dispatches owner alert + requester acknowledgement', async () => {
    const supabase = createMockSupabase();
    const emails = makeEmailRecorder();
    const handler = createPrivacyRequestHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase,
      createEmailService: emails.factory
    });

    const res = makeRes();
    await handler(
      makeReq({
        url: '/api/privacy-request',
        body: {
          requestType: 'export',
          fullName: 'Arjun Malhotra',
          email: 'arjun@example.com',
          details: 'Please send a JSON copy of my details.'
        }
      }),
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    expect(supabase.state.privacy_requests).toHaveLength(1);
    expect(supabase.state.privacy_requests[0].alert_delivery_status).toBe('sent');
    expect(emails.sentPrivacy).toHaveLength(1);
  });

  it('requires cron authorization and performs retention cleanup with counts-only audit log', async () => {
    const supabase = createMockSupabase();
    const nowMs = Date.UTC(2026, 11, 15, 12, 0, 0);

    supabase.state.waitlist_signups.push(
      {
        id: '00000000-0000-4000-8000-000000000001',
        role: 'Business owner',
        full_name: 'Expired User',
        email: 'expired@example.com',
        confirmed: false,
        retention_expires_at: new Date(nowMs - 1000).toISOString(),
        created_at: new Date(nowMs - 40 * 86400 * 1000).toISOString()
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        role: 'Investor',
        full_name: 'Active User',
        email: 'active@example.com',
        confirmed: true,
        confirm_token_hash: 'd'.repeat(64),
        confirm_token_expires_at: new Date(nowMs - 1000).toISOString(),
        retention_expires_at: new Date(nowMs + 300 * 86400 * 1000).toISOString(),
        created_at: new Date(nowMs - 2 * 86400 * 1000).toISOString()
      }
    );
    supabase.state.rate_limit_events.push({
      id: 1,
      scope: 'waitlist',
      ip_hash: 'e'.repeat(64),
      created_at: new Date(nowMs - 10 * 86400 * 1000).toISOString()
    });

    const cronHandler = createRetentionCronHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG }),
      createSupabase: () => supabase
    });

    const unauth = makeRes();
    await cronHandler(makeReq({ method: 'GET', url: '/api/cron/retention' }), unauth);
    expect(unauth.statusCode).toBe(401);

    const wrongToken = makeRes();
    await cronHandler(
      makeReq({
        method: 'GET',
        url: '/api/cron/retention',
        headers: { authorization: 'Bearer wrong' }
      }),
      wrongToken
    );
    expect(wrongToken.statusCode).toBe(401);

    const authorized = makeRes();
    await cronHandler(
      makeReq({
        method: 'GET',
        url: '/api/cron/retention',
        headers: { authorization: `Bearer ${TEST_CONFIG.cronSecret}` }
      }),
      authorized
    );
    expect(authorized.statusCode).toBe(200);
    const body = authorized.json();
    expect(body.ok).toBe(true);
    expect(body.counts.deleted_signups).toBe(1);
    expect(body.counts.deleted_rate_limits).toBe(1);
    expect(body.counts.cleared_confirm_tokens).toBe(1);
    expect(supabase.state.waitlist_signups).toHaveLength(1);
    expect(supabase.state.waitlist_signups[0].confirm_token_hash).toBeNull();
    expect(supabase.state.audit_log).toHaveLength(1);
    expect(JSON.stringify(supabase.state.audit_log[0])).not.toContain('@example.com');
  });

  it('serves health check and plain 404 for unknown API routes', async () => {
    const health = createHealthHandler({
      getServerConfig: () => ({ ok: true, config: TEST_CONFIG })
    });
    const healthRes = makeRes();
    await health(makeReq({ method: 'GET', url: '/api/health' }), healthRes);
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toEqual({ ok: true, status: 'ok' });

    const notFoundRes = makeRes();
    notFoundHandler(makeReq({ method: 'GET', url: '/api/unknown' }), notFoundRes);
    expect(notFoundRes.statusCode).toBe(404);
    expect(notFoundRes.json()).toEqual({ ok: false, error: 'Not found.' });
  });
});
