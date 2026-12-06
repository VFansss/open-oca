// Zod must run without generated code (ADR-0002, Decision 3): this module sets
// `jitless` and is the first import of the schema module, so the setting is in
// place before any schema is built.

import { config } from 'zod/mini';

config({ jitless: true });

/** True once Zod is configured; the schema module reads it so the import is never dropped. */
export const ZOD_JITLESS = true;
