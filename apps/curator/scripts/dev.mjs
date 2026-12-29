// Starts the API (127.0.0.1:5174) and the UI (127.0.0.1:5173) together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import process from 'node:process';

// Fixed command lines, no user input. A shell is needed on Windows to run npm.
const commands = [
  'npm exec -- tsx watch --clear-screen=false server/main.ts',
  'npm exec -- vite --open',
];

const children = commands.map((command) => spawn(command, { stdio: 'inherit', shell: true }));

function stopAll(code) {
  for (const child of children) child.kill();
  process.exit(code);
}

for (const child of children) child.on('exit', (code) => stopAll(code ?? 0));
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
