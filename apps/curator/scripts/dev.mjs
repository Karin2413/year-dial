// Starts the API (127.0.0.1:5174) and the UI (127.0.0.1:5173) together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import process from 'node:process';

const commands = [
  ['tsx', 'watch', '--clear-screen=false', 'server/main.ts'],
  ['vite', '--open'],
];

const children = commands.map((args) =>
  spawn('npm', ['exec', '--', ...args], { stdio: 'inherit', shell: true }),
);

function stopAll(code) {
  for (const child of children) child.kill();
  process.exit(code);
}

for (const child of children) child.on('exit', (code) => stopAll(code ?? 0));
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
