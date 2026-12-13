// Starts the Node server from the command line (ADR-0013): `npm run start` after
// `npm run build:node`, or the Docker image. Settings from the environment:
//   PORT (8787) · HOST (127.0.0.1; 0.0.0.0 in a container) · OCA_CONFIG (config.json)
//   OCA_DB (monitor.sqlite) · MONITOR_TOKEN (none: monitor off) · TRUST_PROXY (1 behind a proxy)

import { readFileSync } from 'node:fs';
import { mapServerConfig, type RawServerConfig } from '../core/config';
import { startServer } from './server';

const env = process.env;
const config = mapServerConfig(JSON.parse(readFileSync(env.OCA_CONFIG ?? 'config.json', 'utf8')) as RawServerConfig);
const server = await startServer({
  config,
  port: Number(env.PORT ?? 8787),
  host: env.HOST ?? '127.0.0.1',
  dbPath: env.OCA_DB ?? 'monitor.sqlite',
  monitorToken: env.MONITOR_TOKEN || undefined,
  trustProxy: env.TRUST_PROXY === '1',
});
console.log(`open-oca server on ${server.url} (monitor ${env.MONITOR_TOKEN ? 'on' : 'off'})`);

const stop = (): void => { void server.close().then(() => process.exit(0)); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
