// The Bun server as a child process, for checks that run on Node (Vitest, Playwright): it is
// started on a free port with the monitor in memory, and stopped with its process.
// Needs `bun` on the PATH (https://bun.sh).

import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RawServerConfig } from '../../src/core/config';

/** The server/ folder. */
const SERVER_DIR = fileURLToPath(new URL('../..', import.meta.url));

/** server/config.json, to start from. */
export function rawConfig(): RawServerConfig {
  return JSON.parse(readFileSync(join(SERVER_DIR, 'config.json'), 'utf8')) as RawServerConfig;
}

/** A Bun server running in its own process. */
export interface BunProcess {
  /** `http://127.0.0.1:<port>`. */
  readonly url: string;
  close(): Promise<void>;
}

/** Starts `bun src/bun/main.ts` with `config` (server/config.json by default) and resolves once it listens. */
export async function startBun(o: { config?: RawServerConfig; monitorToken?: string; tickMs?: number } = {}): Promise<BunProcess> {
  const dir = mkdtempSync(join(tmpdir(), 'oca-server-'));
  const file = join(dir, 'config.json');
  writeFileSync(file, JSON.stringify(o.config ?? rawConfig()));
  const child: ChildProcess = spawn('bun', ['src/bun/main.ts'], {
    cwd: SERVER_DIR,
    stdio: ['ignore', 'pipe', 'inherit'],
    env: {
      ...process.env, PORT: '0', HOST: '127.0.0.1', OCA_CONFIG: file, OCA_DB: ':memory:',
      MONITOR_TOKEN: o.monitorToken ?? '', TICK_MS: String(o.tickMs ?? 1000),
    },
  });
  const url = await new Promise<string>((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error('the Bun server did not start')), 15_000);
    child.once('error', e => { clearTimeout(timer); reject(e); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`the Bun server exited (${code})`)); });
    child.stdout!.on('data', d => {
      out += String(d);
      const m = /server on (http:\/\/\S+)/.exec(out);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });
  return {
    url,
    close: () => new Promise<void>(resolve => {
      if (child.exitCode !== null) { rmSync(dir, { recursive: true, force: true }); resolve(); return; }
      child.once('exit', () => { rmSync(dir, { recursive: true, force: true }); resolve(); });
      child.kill();
    }),
  };
}
