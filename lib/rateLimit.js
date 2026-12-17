// Rate limit thresholds per endpoint scope.
// Uses HMAC-hashed IPs and a global hourly emergency cap stored in rate_limit_events.

export const RATE_LIMITS = {
  waitlist: {
    hourlyLimit: 5,
    dailyLimit: 12,
    globalHourlyLimit: 300
  },
  privacy_request: {
    hourlyLimit: 3,
    dailyLimit: 8,
    globalHourlyLimit: 100
  },
  confirm: {
    hourlyLimit: 20,
    dailyLimit: 60,
    globalHourlyLimit: 1000
  },
  unsubscribe: {
    hourlyLimit: 20,
    dailyLimit: 60,
    globalHourlyLimit: 1000
  }
};

export async function checkRateLimit(supabase, { scope, ipHash }) {
  const limits = RATE_LIMITS[scope];
  if (!limits) {
    throw new Error('Unknown rate-limit scope.');
  }

  const { data, error } = await supabase.rpc('check_and_record_rate_limit', {
    p_scope: scope,
    p_ip_hash: ipHash,
    p_hourly_limit: limits.hourlyLimit,
    p_daily_limit: limits.dailyLimit,
    p_global_hourly_limit: limits.globalHourlyLimit
  });

  if (error) {
    throw new Error('Rate-limit check failed.');
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    allowed: Boolean(row?.allowed),
    reason: row?.reason || 'unknown'
  };
}
