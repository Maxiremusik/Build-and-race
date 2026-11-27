import { spawn } from 'node:child_process';
const processes = [
  spawn(process.execPath, ['server/index.js'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: '3001',
      DATA_DIR: process.env.DATA_DIR || './data-dev',
    },
  }),
  spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', ...process.argv.slice(2)],
    { stdio: 'inherit' },
  ),
];
function stop(code = 0) {
  for (const p of processes) p.kill();
  process.exit(code);
}
for (const p of processes) p.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
