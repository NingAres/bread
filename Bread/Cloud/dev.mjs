import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';

const server = startServer();
const vite = spawn(process.execPath, [fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))], { cwd: new URL('../', import.meta.url), stdio: 'inherit', windowsHide: true });
function stop() { vite.kill(); server.close(); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
vite.on('exit', code => { server.close(); process.exitCode = code ?? 0; });
