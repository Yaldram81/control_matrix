// Runs the Prisma CLI with the privileged migrator connection string.
// The runtime API never receives these credentials.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Strict allow-list of Prisma sub-commands this wrapper may run.
const ALLOWED = new Set(['migrate deploy', 'migrate dev', 'migrate status', 'db seed']);
const args = process.argv.slice(2);
if (!ALLOWED.has(args.join(' '))) {
  console.error(`Refusing to run: prisma ${args.join(' ')}`);
  process.exit(2);
}

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error('MIGRATION_DATABASE_URL is not set (see apps/api/.env.example)');
  process.exit(1);
}

const prismaBin = join(root, 'node_modules', 'prisma', 'build', 'index.js');
const result = spawnSync(process.execPath, [prismaBin, ...args], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: url },
});
process.exit(result.status ?? 1);
