-- 002_functions_and_rls.sql
-- Adds safe before-count, atomic waitlist registration, rate limiting,
-- retention cleanup, and strict Row Level Security / privilege lockdowns.

-- 1. Safe before-count helper (excludes test rows unless the target row itself is a test row)
CREATE OR REPLACE FUNCTION public.get_waitlist_before_count(p_signup_id uuid)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_created_at timestamptz;
  v_role text;
  v_count bigint;
BEGIN
  SELECT created_at, role
    INTO v_created_at, v_role
  FROM public.waitlist_signups
  WHERE id = p_signup_id;

  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  SELECT count(*)
    INTO v_count
  FROM public.waitlist_signups
  WHERE is_test = false
    AND role = v_role
    AND (
      created_at < v_created_at
      OR (created_at = v_created_at AND id < p_signup_id)
    );

  RETURN COALESCE(v_count, 0);
END;
$$;

-- 2. Atomic signup registration supporting duplicate and simultaneous submissions safely
CREATE OR REPLACE FUNCTION public.register_waitlist_signup(
  p_role text,
  p_full_name text,
  p_email text,
  p_city text,
  p_phone text,
  p_role_answers jsonb,
  p_expectations text,
  p_consent_version text,
  p_marketing_opt_in boolean,
  p_confirm_token_hash text,
  p_confirm_token_expires_at timestamptz,
  p_unsubscribe_token_hash text,
  p_unsubscribe_token_expires_at timestamptz,
  p_is_test boolean,
  p_retention_expires_at timestamptz,
  p_confirmed boolean,
  p_email_delivery_status text
)
RETURNS TABLE (
  signup_id uuid,
  before_count bigint,
  is_duplicate boolean,
  should_send_email boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_confirmed boolean;
  v_unsubscribed boolean;
  v_before bigint;
  v_norm_email text := lower(btrim(p_email));
BEGIN
  INSERT INTO public.waitlist_signups (
    role,
    full_name,
    email,
    city,
    phone,
    role_answers,
    expectations,
    consent_given,
    consent_at,
    consent_version,
    marketing_opt_in,
    confirmed,
    confirmed_at,
    confirm_token_hash,
    confirm_token_expires_at,
    unsubscribe_token_hash,
    unsubscribe_token_expires_at,
    email_delivery_status,
    is_test,
    retention_expires_at
  )
  VALUES (
    p_role,
    p_full_name,
    v_norm_email,
    p_city,
    p_phone,
    COALESCE(p_role_answers, '{}'::jsonb),
    p_expectations,
    true,
    timezone('utc', now()),
    p_consent_version,
    COALESCE(p_marketing_opt_in, false),
    COALESCE(p_confirmed, false),
    CASE WHEN COALESCE(p_confirmed, false) THEN timezone('utc', now()) ELSE NULL END,
    p_confirm_token_hash,
    p_confirm_token_expires_at,
    p_unsubscribe_token_hash,
    p_unsubscribe_token_expires_at,
    p_email_delivery_status,
    COALESCE(p_is_test, false),
    p_retention_expires_at
  )
  ON CONFLICT ((lower(email))) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NOT NULL THEN
    v_before := public.get_waitlist_before_count(v_id);
    RETURN QUERY SELECT v_id, v_before, false, true;
    RETURN;
  END IF;

  -- Duplicate or concurrent submission for an already-present normalized email
  SELECT id, confirmed, unsubscribed
    INTO v_id, v_confirmed, v_unsubscribed
  FROM public.waitlist_signups
  WHERE lower(email) = v_norm_email
  LIMIT 1;

  -- Refresh unconsumed tokens only when still awaiting confirmation and not unsubscribed
  IF v_id IS NOT NULL AND NOT v_confirmed AND NOT v_unsubscribed THEN
    UPDATE public.waitlist_signups
    SET
      confirm_token_hash = COALESCE(p_confirm_token_hash, confirm_token_hash),
      confirm_token_expires_at = COALESCE(p_confirm_token_expires_at, confirm_token_expires_at),
      unsubscribe_token_hash = COALESCE(p_unsubscribe_token_hash, unsubscribe_token_hash),
      unsubscribe_token_expires_at = COALESCE(p_unsubscribe_token_expires_at, unsubscribe_token_expires_at)
    WHERE id = v_id;
  END IF;

  v_before := public.get_waitlist_before_count(v_id);

  RETURN QUERY
  SELECT
    v_id,
    v_before,
    true,
    (v_id IS NOT NULL AND NOT COALESCE(v_confirmed, true) AND NOT COALESCE(v_unsubscribed, true));
END;
$$;

-- 3. Atomic rate-limit check and event recording
CREATE OR REPLACE FUNCTION public.check_and_record_rate_limit(
  p_scope text,
  p_ip_hash text,
  p_hourly_limit integer,
  p_daily_limit integer,
  p_global_hourly_limit integer
)
RETURNS TABLE (
  allowed boolean,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_hourly_count integer;
  v_daily_count integer;
  v_global_count integer;
BEGIN
  SELECT count(*)::integer
    INTO v_global_count
  FROM public.rate_limit_events
  WHERE scope = p_scope
    AND created_at >= (v_now - interval '1 hour');

  IF v_global_count >= p_global_hourly_limit THEN
    RETURN QUERY SELECT false, 'global';
    RETURN;
  END IF;

  SELECT count(*)::integer
    INTO v_hourly_count
  FROM public.rate_limit_events
  WHERE scope = p_scope
    AND ip_hash = p_ip_hash
    AND created_at >= (v_now - interval '1 hour');

  IF v_hourly_count >= p_hourly_limit THEN
    RETURN QUERY SELECT false, 'hourly';
    RETURN;
  END IF;

  SELECT count(*)::integer
    INTO v_daily_count
  FROM public.rate_limit_events
  WHERE scope = p_scope
    AND ip_hash = p_ip_hash
    AND created_at >= (v_now - interval '24 hours');

  IF v_daily_count >= p_daily_limit THEN
    RETURN QUERY SELECT false, 'daily';
    RETURN;
  END IF;

  INSERT INTO public.rate_limit_events (scope, ip_hash, created_at)
  VALUES (p_scope, p_ip_hash, v_now);

  RETURN QUERY SELECT true, 'ok';
END;
$$;

-- 4. Retention cleanup: hard-deletes expired rows, clears expired token hashes, logs counts only
CREATE OR REPLACE FUNCTION public.run_retention_cleanup(
  p_rate_limit_retention_days integer DEFAULT 7
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_deleted_signups integer := 0;
  v_deleted_privacy_requests integer := 0;
  v_deleted_rate_limits integer := 0;
  v_cleared_confirm_tokens integer := 0;
  v_cleared_unsubscribe_tokens integer := 0;
  v_counts jsonb;
BEGIN
  DELETE FROM public.waitlist_signups
  WHERE retention_expires_at <= v_now;
  GET DIAGNOSTICS v_deleted_signups = ROW_COUNT;

  DELETE FROM public.privacy_requests
  WHERE retention_expires_at <= v_now;
  GET DIAGNOSTICS v_deleted_privacy_requests = ROW_COUNT;

  DELETE FROM public.rate_limit_events
  WHERE created_at <= (v_now - make_interval(days => GREATEST(1, p_rate_limit_retention_days)));
  GET DIAGNOSTICS v_deleted_rate_limits = ROW_COUNT;

  UPDATE public.waitlist_signups
  SET confirm_token_hash = NULL,
      confirm_token_expires_at = NULL
  WHERE confirm_token_hash IS NOT NULL
    AND confirm_token_expires_at IS NOT NULL
    AND confirm_token_expires_at <= v_now;
  GET DIAGNOSTICS v_cleared_confirm_tokens = ROW_COUNT;

  UPDATE public.waitlist_signups
  SET unsubscribe_token_hash = NULL,
      unsubscribe_token_expires_at = NULL
  WHERE unsubscribe_token_hash IS NOT NULL
    AND unsubscribe_token_expires_at IS NOT NULL
    AND unsubscribe_token_expires_at <= v_now;
  GET DIAGNOSTICS v_cleared_unsubscribe_tokens = ROW_COUNT;

  v_counts := jsonb_build_object(
    'deleted_signups', v_deleted_signups,
    'deleted_privacy_requests', v_deleted_privacy_requests,
    'deleted_rate_limits', v_deleted_rate_limits,
    'cleared_confirm_tokens', v_cleared_confirm_tokens,
    'cleared_unsubscribe_tokens', v_cleared_unsubscribe_tokens
  );

  INSERT INTO public.audit_log (event_type, counts, created_at)
  VALUES ('retention_cleanup', v_counts, v_now);

  RETURN v_counts;
END;
$$;

-- 5. Enable Row Level Security on every table with zero browser policies
ALTER TABLE public.waitlist_signups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.waitlist_signups FORCE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log FORCE ROW LEVEL SECURITY;

-- 6. Revoke all privileges from PUBLIC, anon, and authenticated roles
REVOKE ALL ON SCHEMA public FROM anon, authenticated;
GRANT USAGE ON SCHEMA public TO service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
