import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import {
  scanDirectoryForSecrets,
  scanGitHistoryForSecrets,
  scanTextForSecrets
} from '../scripts/scan-secrets.mjs';

describe('Security and privacy checks', () => {
  it('contains no secret-like values or server-only env names in frontend or project files', () => {
    const rootDir = process.cwd();
    const findings = scanDirectoryForSecrets(rootDir);
    expect(findings).toEqual([]);

    const gitResult = scanGitHistoryForSecrets(rootDir);
    expect(gitResult.findings).toEqual([]);
  });

  it('detects synthetic secret exposures accurately', () => {
    const fakeResend = `const key = "re_${'A'.repeat(24)}";`;
    expect(scanTextForSecrets(fakeResend, 'src/bad.js')).toEqual([
      { file: 'src/bad.js', rule: 'Resend API key' }
    ]);

    const fakeEnvInFrontend = 'const k = process.env.SUPABASE_SERVICE_ROLE_KEY;';
    expect(scanTextForSecrets(fakeEnvInFrontend, 'src/bad.js')).toEqual([
      { file: 'src/bad.js', rule: 'Server-only env var name in client bundle' }
    ]);
  });

  it('contains no server-only secrets inside built dist/ files if dist exists', () => {
    const distDir = path.join(process.cwd(), 'dist');
    if (!fs.existsSync(distDir)) {
      return;
    }
    const findings = scanDirectoryForSecrets(distDir);
    expect(findings).toEqual([]);
  });

  const hasAnonTestCreds = Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY
  );

  it.skipIf(!hasAnonTestCreds)(
    'denies Supabase anon read, insert, update, and delete on all waitlist tables',
    async () => {
      const anonClient = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_ANON_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } }
      );

      for (const table of [
        'waitlist_signups',
        'privacy_requests',
        'rate_limit_events',
        'audit_log'
      ]) {
        const readRes = await anonClient.from(table).select('*').limit(1);
        expect(readRes.error).toBeTruthy();

        const insertRes = await anonClient.from(table).insert({});
        expect(insertRes.error).toBeTruthy();

        const updateRes = await anonClient.from(table).update({}).eq('id', '00000000-0000-0000-0000-000000000000');
        expect(updateRes.error).toBeTruthy();

        const deleteRes = await anonClient.from(table).delete().eq('id', '00000000-0000-0000-0000-000000000000');
        expect(deleteRes.error).toBeTruthy();
      }
    }
  );
});
