import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** Build browser assets with the same storage and sync environment as the production Worker. */
for (const [entry, args] of [
  ['../../node_modules/typescript/bin/tsc', ['--noEmit']],
  ['../../node_modules/vite/bin/vite.js', ['build']],
]) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(entry, import.meta.url)), ...args], {
    cwd: new URL('../', import.meta.url), stdio: 'inherit',
    env: { ...process.env, VITE_APP_ENVIRONMENT: 'bread-production' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
