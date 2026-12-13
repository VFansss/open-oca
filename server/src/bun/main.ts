// Starts the Bun server from the command line (ADR-0013): `bun src/bun/main.ts`, or the
// container. Settings from the environment:
//   PORT (8787; 0 picks a free one) · HOST (127.0.0.1; 0.0.0.0 in a container)
//   OCA_CONFIG (config.json) · OCA_DB (monitor.sqlite) · MONITOR_TOKEN (none: monitor off)
//   TRUST_PROXY (1 behind a proxy) · TICK_MS (5000: how often rooms are checked)
// Its first line on stdout says where it listens: `open-oca server on <url> …`.

import { mapServerConfig, type RawServerConfig } from '../core/config';
import { startServer } from './server';

const env = Bun.env;
const config = mapServerConfig(await Bun.file(env.OCA_CONFIG ?? 'config.json').json() as RawServerConfig);
const server = startServer({
  config,
  port: Number(env.PORT ?? 8787),
  host: env.HOST ?? '127.0.0.1',
  dbPath: env.OCA_DB ?? 'monitor.sqlite',
  monitorToken: env.MONITOR_TOKEN || undefined,
  trustProxy: env.TRUST_PROXY === '1',
  tickMs: Number(env.TICK_MS ?? 5000),
});
console.log(`open-oca server on ${server.url} (monitor ${env.MONITOR_TOKEN ? 'on' : 'off'})`);

const stop = (): void => { void server.close().then(() => process.exit(0)); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
