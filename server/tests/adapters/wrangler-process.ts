// The Cloudflare server as a child process: `wrangler dev`, the Workers runtime on this machine,
// no account, on a free port.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RawServerConfig } from '../../src/core/config';

/** `wrangler dev` running. */
export interface WranglerProcess {
  /** `http://127.0.0.1:<port>`. */
  readonly url: string;
  close(): void;
}

/** A port nobody is listening on. */
const freePort = (): Promise<number> => new Promise(resolve => {
  const s = createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => resolve(p)); });
});

/** Starts the Worker on a storage of its own, deleted when it closes, with `config`'s blocks over config.json. */
export async function startWrangler(o: { monitorToken: string; config?: Partial<RawServerConfig> }): Promise<WranglerProcess> {
  const port = await freePort(), inspector = await freePort(), url = `http://127.0.0.1:${port}`, store = mkdtempSync(join(tmpdir(), 'oca-wrangler-'));
  // Wrangler's own script, no shell in between: its process tree is the one to stop.
  const dev = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(inspector), '--persist-to', store,
    '--var', `MONITOR_TOKEN:${o.monitorToken}`, ...(o.config ? ['--var', `OCA_CONFIG:${JSON.stringify(o.config)}`] : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
  // What it says is kept for the error, if it does not start.
  let said = '', over = false;
  for (const s of [dev.stdout, dev.stderr]) s.on('data', d => { said = (said + String(d)).slice(-4000); });
  dev.once('exit', code => { over = true; said += `\n(exit ${code})`; });
  const close = (): void => {
    // Wrangler starts workerd as a child: on Windows the whole tree must go.
    if (process.platform === 'win32' && dev.pid) spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F']);
    else dev.kill();
    // The processes let go of their files a moment after they stop.
    try { rmSync(store, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* the system's temporary folder is cleaned anyway */ }
  };
  for (let i = 0; i < 120 && !over; i++) {
    try { if ((await fetch(`${url}/health`)).ok) return { url, close }; } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  close();
  throw new Error(`wrangler dev did not start:\n${said}`);
}
