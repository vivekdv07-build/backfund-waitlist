import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const gitDir = path.join(rootDir, '.git');

if (!fs.existsSync(gitDir)) {
  console.error('No .git directory found. Initialize git first (git init) before installing hooks.');
  process.exit(1);
}

const hooksDir = path.join(gitDir, 'hooks');
fs.mkdirSync(hooksDir, { recursive: true });

const preCommitPath = path.join(hooksDir, 'pre-commit');
const hookScript = `#!/bin/sh
set -e
echo "Running Matchroom secret scanner..."
node scripts/scan-secrets.mjs
`;

fs.writeFileSync(preCommitPath, hookScript, { mode: 0o755 });
console.log('Installed pre-commit secret scanner at .git/hooks/pre-commit.');
