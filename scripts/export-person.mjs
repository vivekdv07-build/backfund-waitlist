import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return '';
  return process.argv[idx + 1];
}

async function main() {
  loadEnvLocal();
  const rawEmail = getArg('--email');
  const outArg = getArg('--out') || path.join('exports', `person-export-${Date.now()}.json`);

  if (!rawEmail) {
    console.error('Usage: npm run person:export -- --email user@example.com [--out exports/file.json]');
    process.exit(1);
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment/.env.local.');
    process.exit(1);
  }

  const email = rawEmail.trim().toLowerCase();
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: signups, error: signupErr } = await supabase
    .from('waitlist_signups')
    .select(
      'id, role, full_name, email, city, phone, role_answers, expectations, consent_given, consent_at, consent_version, marketing_opt_in, confirmed, confirmed_at, unsubscribed, unsubscribed_at, email_delivery_status, retention_expires_at, created_at, updated_at'
    )
    .ilike('email', email);

  if (signupErr) {
    console.error('Failed to query waitlist_signups.');
    process.exit(1);
  }

  const { data: requests, error: reqErr } = await supabase
    .from('privacy_requests')
    .select('id, request_type, full_name, email, details, status, created_at, updated_at')
    .ilike('email', email);

  if (reqErr) {
    console.error('Failed to query privacy_requests.');
    process.exit(1);
  }

  const outPath = path.resolve(process.cwd(), outArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        exportedAtUtc: new Date().toISOString(),
        waitlistSignups: signups || [],
        privacyRequests: requests || []
      },
      null,
      2
    ),
    { mode: 0o600 }
  );

  await supabase.from('audit_log').insert({
    event_type: 'person_export',
    counts: {
      waitlist_records: (signups || []).length,
      privacy_request_records: (requests || []).length
    }
  });

  console.log(
    `Export complete. Wrote ${(signups || []).length} waitlist record(s) and ${(requests || []).length} privacy request(s) to ${path.relative(process.cwd(), outPath)}.`
  );
}

main();
