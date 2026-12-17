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
  const confirmed = process.argv.includes('--confirm');

  if (!rawEmail || !confirmed) {
    console.error('Usage: npm run person:delete -- --email user@example.com --confirm');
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

  const { data: deletedSignups, error: delSignupErr } = await supabase
    .from('waitlist_signups')
    .delete()
    .ilike('email', email)
    .select('id');

  if (delSignupErr) {
    console.error('Failed to delete from waitlist_signups.');
    process.exit(1);
  }

  const { data: deletedRequests, error: delReqErr } = await supabase
    .from('privacy_requests')
    .delete()
    .ilike('email', email)
    .select('id');

  if (delReqErr) {
    console.error('Failed to delete from privacy_requests.');
    process.exit(1);
  }

  const signupCount = (deletedSignups || []).length;
  const requestCount = (deletedRequests || []).length;

  await supabase.from('audit_log').insert({
    event_type: 'person_deletion',
    counts: {
      deleted_waitlist_records: signupCount,
      deleted_privacy_requests: requestCount
    }
  });

  console.log(
    `Database deletion complete: removed ${signupCount} waitlist record(s) and ${requestCount} privacy request(s).`
  );
  console.log(
    'Manual follow-up required: check your Resend dashboard for any retained email logs or suppression entries for this person and remove them manually per Resend data-deletion controls.'
  );
}

main();
