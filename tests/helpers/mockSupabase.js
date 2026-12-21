import crypto from 'node:crypto';
import { RATE_LIMITS } from '../../lib/rateLimit.js';

/**
 * In-memory Supabase simulator matching the PostgreSQL tables, unique index on lower(email),
 * atomic RPCs, retention cleanup, and audit logging.
 */
export function createMockSupabase() {
  const state = {
    waitlist_signups: [],
    privacy_requests: [],
    rate_limit_events: [],
    audit_log: []
  };

  let clockOffsetMs = 0;
  const nowDate = () => new Date(Date.now() + clockOffsetMs);
  const nowIso = () => nowDate().toISOString();

  function computeBeforeCount(signupId) {
    const target = state.waitlist_signups.find((r) => r.id === signupId);
    if (!target) return 0;
    return state.waitlist_signups.filter((row) => {
      if (row.is_test) return false;
      if (row.role !== target.role) return false;
      if (row.created_at < target.created_at) return true;
      if (row.created_at === target.created_at && row.id < target.id) return true;
      return false;
    }).length;
  }

  function buildQuery(tableName) {
    let op = 'select';
    let payload = null;
    let countOnly = false;
    const filters = [];

    const builder = {
      select(_columns, options = {}) {
        countOnly = options.count === 'exact' && options.head === true;
        return builder;
      },
      insert(data) {
        op = 'insert';
        payload = data;
        return builder;
      },
      update(data) {
        op = 'update';
        payload = data;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col, val) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      lt(col, val) {
        filters.push((row) => row[col] < val);
        return builder;
      },
      ilike(col, val) {
        filters.push((row) => String(row[col] ?? '').toLowerCase() === String(val).toLowerCase());
        return builder;
      },
      async maybeSingle() {
        const res = await exec();
        if (res.error) return res;
        return { data: res.data?.[0] ?? null, error: null };
      },
      async single() {
        const res = await exec();
        if (res.error) return res;
        if (!res.data || res.data.length === 0) {
          return { data: null, error: new Error('Row not found') };
        }
        return { data: res.data[0], error: null };
      },
      then(resolve, reject) {
        return exec().then(resolve, reject);
      }
    };

    async function exec() {
      const rows = state[tableName];
      if (!rows) return { data: null, error: new Error(`Unknown table ${tableName}`) };

      if (op === 'insert') {
        const items = Array.isArray(payload) ? payload : [payload];
        const inserted = [];
        for (const item of items) {
          const row = {
            id: item.id || crypto.randomUUID(),
            created_at: item.created_at || nowIso(),
            updated_at: nowIso(),
            ...item
          };
          rows.push(row);
          inserted.push({ ...row });
        }
        return { data: inserted, error: null };
      }

      const matching = rows.filter((r) => filters.every((fn) => fn(r)));

      if (op === 'select') {
        if (countOnly) return { data: null, count: matching.length, error: null };
        return { data: matching.map((r) => ({ ...r })), error: null };
      }

      if (op === 'update') {
        const updated = [];
        for (const r of matching) {
          Object.assign(r, payload, { updated_at: nowIso() });
          updated.push({ ...r });
        }
        return { data: updated, error: null };
      }

      if (op === 'delete') {
        const deleted = matching.map((r) => ({ ...r }));
        state[tableName] = rows.filter((r) => !filters.every((fn) => fn(r)));
        return { data: deleted, error: null };
      }

      return { data: [], error: null };
    }

    return builder;
  }

  return {
    state,
    advanceTimeMs(ms) {
      clockOffsetMs += ms;
    },
    from(tableName) {
      return buildQuery(tableName);
    },
    async rpc(fnName, params = {}) {
      if (fnName === 'register_waitlist_signup') {
        const normEmail = String(params.p_email || '').trim().toLowerCase();
        const existing = state.waitlist_signups.find(
          (r) => r.email.toLowerCase() === normEmail
        );

        if (!existing) {
          const id = crypto.randomUUID();
          const created = nowIso();
          state.waitlist_signups.push({
            id,
            role: params.p_role,
            full_name: params.p_full_name,
            email: normEmail,
            city: params.p_city ?? null,
            phone: params.p_phone ?? null,
            role_answers: params.p_role_answers ?? {},
            expectations: params.p_expectations ?? null,
            consent_given: true,
            consent_at: created,
            consent_version: params.p_consent_version,
            marketing_opt_in: Boolean(params.p_marketing_opt_in),
            confirmed: Boolean(params.p_confirmed),
            confirmed_at: params.p_confirmed ? created : null,
            unsubscribed: false,
            unsubscribed_at: null,
            confirm_token_hash: params.p_confirm_token_hash ?? null,
            confirm_token_expires_at: params.p_confirm_token_expires_at ?? null,
            unsubscribe_token_hash: params.p_unsubscribe_token_hash ?? null,
            unsubscribe_token_expires_at: params.p_unsubscribe_token_expires_at ?? null,
            email_delivery_status: params.p_email_delivery_status || 'pending',
            email_retry_count: 0,
            last_email_attempt_at: null,
            is_test: Boolean(params.p_is_test),
            retention_expires_at: params.p_retention_expires_at,
            created_at: created,
            updated_at: created
          });
          return {
            data: [
              {
                signup_id: id,
                before_count: computeBeforeCount(id),
                is_duplicate: false,
                should_send_email: true
              }
            ],
            error: null
          };
        }

        const shouldSend = !existing.confirmed && !existing.unsubscribed;
        return {
          data: [
            {
              signup_id: existing.id,
              before_count: computeBeforeCount(existing.id),
              is_duplicate: true,
              should_send_email: shouldSend
            }
          ],
          error: null
        };
      }

      if (fnName === 'check_and_record_rate_limit') {
        const now = nowDate().getTime();
        const oneHourAgo = now - 60 * 60 * 1000;
        const oneDayAgo = now - 24 * 60 * 60 * 1000;
        const scope = params.p_scope;
        const ipHash = params.p_ip_hash;

        const limits = RATE_LIMITS[scope] || {};
        const hourlyLimit = params.p_hourly_limit ?? limits.hourlyLimit;
        const dailyLimit = params.p_daily_limit ?? limits.dailyLimit;
        const globalLimit = params.p_global_hourly_limit ?? limits.globalHourlyLimit;

        const scopeEvents = state.rate_limit_events.filter((e) => e.scope === scope);
        const globalCount = scopeEvents.filter(
          (e) => new Date(e.created_at).getTime() >= oneHourAgo
        ).length;
        if (globalCount >= globalLimit) {
          return { data: [{ allowed: false, reason: 'global' }], error: null };
        }

        const ipEvents = scopeEvents.filter((e) => e.ip_hash === ipHash);
        const hourlyCount = ipEvents.filter(
          (e) => new Date(e.created_at).getTime() >= oneHourAgo
        ).length;
        if (hourlyCount >= hourlyLimit) {
          return { data: [{ allowed: false, reason: 'hourly' }], error: null };
        }

        const dailyCount = ipEvents.filter(
          (e) => new Date(e.created_at).getTime() >= oneDayAgo
        ).length;
        if (dailyCount >= dailyLimit) {
          return { data: [{ allowed: false, reason: 'daily' }], error: null };
        }

        state.rate_limit_events.push({
          id: state.rate_limit_events.length + 1,
          scope,
          ip_hash: ipHash,
          created_at: nowIso()
        });
        return { data: [{ allowed: true, reason: 'ok' }], error: null };
      }

      if (fnName === 'run_retention_cleanup') {
        const nowMs = nowDate().getTime();
        const rlDays = Math.max(1, params.p_rate_limit_retention_days ?? 7);
        const rlCutoff = nowMs - rlDays * 24 * 60 * 60 * 1000;

        const beforeSignups = state.waitlist_signups.length;
        state.waitlist_signups = state.waitlist_signups.filter(
          (r) => new Date(r.retention_expires_at).getTime() > nowMs
        );
        const deletedSignups = beforeSignups - state.waitlist_signups.length;

        const beforePr = state.privacy_requests.length;
        state.privacy_requests = state.privacy_requests.filter(
          (r) => new Date(r.retention_expires_at).getTime() > nowMs
        );
        const deletedPr = beforePr - state.privacy_requests.length;

        const beforeRl = state.rate_limit_events.length;
        state.rate_limit_events = state.rate_limit_events.filter(
          (r) => new Date(r.created_at).getTime() > rlCutoff
        );
        const deletedRl = beforeRl - state.rate_limit_events.length;

        let clearedConfirm = 0;
        let clearedUnsub = 0;
        for (const r of state.waitlist_signups) {
          if (
            r.confirm_token_hash &&
            r.confirm_token_expires_at &&
            new Date(r.confirm_token_expires_at).getTime() <= nowMs
          ) {
            r.confirm_token_hash = null;
            r.confirm_token_expires_at = null;
            clearedConfirm += 1;
          }
          if (
            r.unsubscribe_token_hash &&
            r.unsubscribe_token_expires_at &&
            new Date(r.unsubscribe_token_expires_at).getTime() <= nowMs
          ) {
            r.unsubscribe_token_hash = null;
            r.unsubscribe_token_expires_at = null;
            clearedUnsub += 1;
          }
        }

        const counts = {
          deleted_signups: deletedSignups,
          deleted_privacy_requests: deletedPr,
          deleted_rate_limits: deletedRl,
          cleared_confirm_tokens: clearedConfirm,
          cleared_unsubscribe_tokens: clearedUnsub
        };

        state.audit_log.push({
          id: state.audit_log.length + 1,
          event_type: 'retention_cleanup',
          counts,
          created_at: nowIso()
        });

        return { data: counts, error: null };
      }

      return { data: null, error: new Error(`Unknown RPC ${fnName}`) };
    }
  };
}
