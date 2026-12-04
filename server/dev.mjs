import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function run(args) {
  return spawn(npx, args, { cwd: root, stdio: 'inherit' });
}

const server = run(['tsx', 'server/index.ts']);
const web = run(['vite']);

function stop() {
  server.kill();
  web.kill();
}

process.on('SIGINT', () => {
  stop();
  process.exit(0);
});
process.on('SIGTERM', stop);
server.on('exit', (code) => {
  if (code) {
    web.kill();
    process.exit(code);
  }
});
