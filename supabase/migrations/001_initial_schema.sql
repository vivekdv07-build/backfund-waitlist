-- 001_initial_schema.sql
-- Creates the Matchroom waitlist database schema with strict length checks,
-- UTC timestamps, unique lowercase email enforcement, and audit/rate-limit tables.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Waitlist signups
CREATE TABLE IF NOT EXISTS public.waitlist_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL CHECK (role IN ('Business owner', 'Investor')),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  city text CHECK (city IS NULL OR char_length(city) <= 100),
  phone text CHECK (phone IS NULL OR char_length(phone) <= 24),
  role_answers jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(role_answers) = 'object'
    AND pg_column_size(role_answers) <= 8192
  ),
  expectations text CHECK (expectations IS NULL OR char_length(expectations) <= 1000),
  consent_given boolean NOT NULL CHECK (consent_given = true),
  consent_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  consent_version text NOT NULL CHECK (char_length(consent_version) BETWEEN 1 AND 40),
  marketing_opt_in boolean NOT NULL DEFAULT false,
  confirmed boolean NOT NULL DEFAULT false,
  confirmed_at timestamptz,
  unsubscribed boolean NOT NULL DEFAULT false,
  unsubscribed_at timestamptz,
  confirm_token_hash text CHECK (confirm_token_hash IS NULL OR char_length(confirm_token_hash) = 64),
  confirm_token_expires_at timestamptz,
  unsubscribe_token_hash text CHECK (unsubscribe_token_hash IS NULL OR char_length(unsubscribe_token_hash) = 64),
  unsubscribe_token_expires_at timestamptz,
  email_delivery_status text NOT NULL DEFAULT 'pending' CHECK (
    email_delivery_status IN ('pending', 'sent', 'pending_retry', 'not_required')
  ),
  email_retry_count integer NOT NULL DEFAULT 0 CHECK (email_retry_count >= 0),
  last_email_attempt_at timestamptz,
  is_test boolean NOT NULL DEFAULT false,
  retention_expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS waitlist_signups_email_lower_uidx
  ON public.waitlist_signups (lower(email));

CREATE INDEX IF NOT EXISTS waitlist_signups_confirm_token_hash_idx
  ON public.waitlist_signups (confirm_token_hash)
  WHERE confirm_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS waitlist_signups_unsubscribe_token_hash_idx
  ON public.waitlist_signups (unsubscribe_token_hash)
  WHERE unsubscribe_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS waitlist_signups_retention_expires_idx
  ON public.waitlist_signups (retention_expires_at);

CREATE INDEX IF NOT EXISTS waitlist_signups_before_count_idx
  ON public.waitlist_signups (role, created_at, id)
  WHERE is_test = false;

-- 2. Privacy requests (access, export, correction, deletion, withdrawal)
CREATE TABLE IF NOT EXISTS public.privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type text NOT NULL CHECK (
    request_type IN ('access', 'export', 'correction', 'deletion', 'withdrawal')
  ),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  details text CHECK (details IS NULL OR char_length(details) <= 1500),
  status text NOT NULL DEFAULT 'received' CHECK (
    status IN ('received', 'in_progress', 'completed', 'rejected')
  ),
  alert_delivery_status text NOT NULL DEFAULT 'pending' CHECK (
    alert_delivery_status IN ('pending', 'sent', 'pending_retry')
  ),
  ack_delivery_status text NOT NULL DEFAULT 'pending' CHECK (
    ack_delivery_status IN ('pending', 'sent', 'pending_retry')
  ),
  retention_expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS privacy_requests_email_lower_idx
  ON public.privacy_requests (lower(email));

CREATE INDEX IF NOT EXISTS privacy_requests_retention_expires_idx
  ON public.privacy_requests (retention_expires_at);

-- 3. Rate-limit events (stores hashed IPs only; never raw IP addresses)
CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  scope text NOT NULL CHECK (scope IN ('waitlist', 'privacy_request', 'confirm', 'unsubscribe')),
  ip_hash text NOT NULL CHECK (char_length(ip_hash) = 64),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS rate_limit_events_lookup_idx
  ON public.rate_limit_events (scope, ip_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS rate_limit_events_created_at_idx
  ON public.rate_limit_events (created_at);

-- 4. Operational audit log (counts and event types only; never PII or tokens)
CREATE TABLE IF NOT EXISTS public.audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_type text NOT NULL CHECK (char_length(event_type) BETWEEN 1 AND 80),
  counts jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(counts) = 'object'
    AND pg_column_size(counts) <= 2048
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS audit_log_created_at_idx
  ON public.audit_log (created_at DESC);

-- Shared trigger function to maintain updated_at in UTC
CREATE OR REPLACE FUNCTION public.set_updated_at_utc()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS waitlist_signups_set_updated_at ON public.waitlist_signups;
CREATE TRIGGER waitlist_signups_set_updated_at
  BEFORE UPDATE ON public.waitlist_signups
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at_utc();

DROP TRIGGER IF EXISTS privacy_requests_set_updated_at ON public.privacy_requests;
CREATE TRIGGER privacy_requests_set_updated_at
  BEFORE UPDATE ON public.privacy_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at_utc();
