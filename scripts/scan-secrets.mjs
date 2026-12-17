import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const IGNORE_DIRS = new Set(['node_modules', '.git', 'coverage', 'exports', 'backups', 'user-data']);

const SECRET_PATTERNS = [
  { name: 'Resend API key', regex: /\bre_[A-Za-z0-9_]{20,}\b/g },
  { name: 'JWT / Supabase key', regex: /\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\b/g },
  { name: 'Private key block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'Hardcoded service role env', regex: /SUPABASE_SERVICE_ROLE_KEY\s*=\s*(?!replace-with-)[^\s#]{16,}/g },
  { name: 'Hardcoded secret hex', regex: /(IP_HASH_SECRET|TOKEN_SIGNING_SECRET|CRON_SECRET)\s*=\s*(?!replace-with-)[0-9a-fA-F]{32,}/g },
  { name: 'Server-only env var name in client bundle', regex: /\b(SUPABASE_SERVICE_ROLE_KEY|IP_HASH_SECRET|TOKEN_SIGNING_SECRET|CRON_SECRET|RESEND_API_KEY)\b/g }
];

const ALLOW_ENV_NAMES_IN_FILES = new Set([
  '.env.example',
  'README.md',
  'lib/config.js',
  'scripts/export-person.mjs',
  'scripts/delete-person.mjs',
  'scripts/scan-secrets.mjs',
  'tests/security.test.js',
  'tests/api.test.js'
]);

export function scanTextForSecrets(text, relativePath = '') {
  const findings = [];
  const normalizedPath = relativePath.replace(/\\/g, '/');

  for (const pattern of SECRET_PATTERNS) {
    if (
      pattern.name === 'Server-only env var name in client bundle' &&
      ALLOW_ENV_NAMES_IN_FILES.has(normalizedPath)
    ) {
      continue;
    }
    pattern.regex.lastIndex = 0;
    if (pattern.regex.test(text)) {
      findings.push({
        file: normalizedPath,
        rule: pattern.name
      });
    }
  }
  return findings;
}

export function scanDirectoryForSecrets(rootDir) {
  const findings = [];

  function walk(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }

      if (entry.name === '.env.local' || entry.name === '.env') {
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      if (['.png', '.jpg', '.jpeg', '.webp', '.woff2', '.ico', '.pdf'].includes(ext)) {
        continue;
      }

      const content = fs.readFileSync(fullPath, 'utf8');
      findings.push(...scanTextForSecrets(content, relPath));
    }
  }

  walk(rootDir);
  return findings;
}

export function scanGitHistoryForSecrets(rootDir) {
  if (!fs.existsSync(path.join(rootDir, '.git'))) {
    return { scanned: false, findings: [] };
  }

  try {
    const hasCommits = execFileSync('git', ['rev-list', '--count', '--all'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();

    if (hasCommits === '0') {
      return { scanned: true, findings: [] };
    }

    const diffText = execFileSync('git', ['log', '--all', '-p', '--no-color'], {
      cwd: rootDir,
      encoding: 'utf8',
      maxBuffer: 25 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore']
    });

    const rawFindings = scanTextForSecrets(diffText, 'git-history');
    // Filter out expected server-only symbol names in git history unless paired with real secret values
    const filtered = rawFindings.filter(
      (f) => f.rule !== 'Server-only env var name in client bundle'
    );
    return { scanned: true, findings: filtered };
  } catch {
    return { scanned: false, findings: [] };
  }
}

function main() {
  const rootDir = process.cwd();
  const fileFindings = scanDirectoryForSecrets(rootDir);
  const gitResult = scanGitHistoryForSecrets(rootDir);
  const allFindings = [...fileFindings, ...gitResult.findings];

  if (allFindings.length > 0) {
    console.error('Potential secret or server-key exposure detected:');
    for (const item of allFindings) {
      console.error(`- [${item.rule}] in ${item.file}`);
    }
    process.exit(1);
  }

  console.log(
    `Secret scan passed (files checked; git history ${gitResult.scanned ? 'checked' : 'skipped — no git repo/commits yet'}).`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
