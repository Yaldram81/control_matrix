// Single-command runner for ControlMatrix API + Web App (no shell invocation).
// Usage: pnpm dev   |   pnpm start
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ALLOWED_MODES = new Set(['dev', 'start']);
const mode = process.argv[2] ?? 'dev';
if (!ALLOWED_MODES.has(mode)) {
  console.error(`Unsupported mode "${mode}". Use "dev" or "start".`);
  process.exit(2);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npmExecPath = process.env.npm_execpath;

const services = [
  { label: 'api', filter: '@controlmatrix/api' },
  { label: 'web', filter: '@controlmatrix/web' },
];

const children = [];
let shuttingDown = false;

function killTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (isWin) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // already exited
    }
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const c of children) killTree(c);
  process.exit(code);
}

function prefixStream(stream, label, target) {
  let buf = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buf += chunk;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`[${label}] ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buf) target.write(`[${label}] ${buf}\n`);
  });
}

console.log(`Starting ControlMatrix (${mode})...`);
console.log('  Web UI:  http://127.0.0.1:3000');
console.log('  API:     http://127.0.0.1:4000/api');
console.log('  Press Ctrl+C to stop both services.\n');

for (const svc of services) {
  const cmd = npmExecPath ? process.execPath : isWin ? 'cmd.exe' : 'pnpm';
  const args = npmExecPath
    ? [npmExecPath, '--filter', svc.filter, mode]
    : isWin
      ? ['/d', '/c', 'pnpm.cmd', '--filter', svc.filter, mode]
      : ['--filter', svc.filter, mode];

  const child = spawn(cmd, args, {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  prefixStream(child.stdout, svc.label, process.stdout);
  prefixStream(child.stderr, svc.label, process.stderr);

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`\n[${svc.label}] exited with code ${code ?? 0}; stopping all services.`);
      shutdown(code ?? 1);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
