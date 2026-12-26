// Whether the Rulesets of a pack that ask for a ghost challenge suit one (GDD 33, G3; ADR-0015
// decisions 2 and 3), found out a slice at a time between two frames and remembered by pack hash
// and game version, so a page is never held up and a pack is judged once.

import type { AiTuning } from '../game/ai';
import { ghostProblem, suitabilitySteps, type GhostLimits, type Suitability } from '../game/ghost';
import type { Pack } from '../game/pack';

/** Where the verdicts are kept. */
export interface FitMemory {
  fit(key: string): unknown;
  setFit(key: string, verdict: unknown): void;
}

interface Job { readonly key: string; readonly steps: Generator<void, Suitability> }

/** The verdicts on the packs' Rulesets, worked out in the background. */
export class GhostFit {
  private readonly known = new Map<string, Suitability>();
  private jobs: Job[] = [];

  constructor(private readonly memory: FitMemory, private readonly gameVersion: string, private readonly ai: AiTuning, private readonly limits: GhostLimits) {}

  /** The pack now in play: what it asks for is judged next; another pack's work is dropped. */
  watch(pack: Pack): void {
    this.jobs = [...pack.rulesets.values()].filter(r => r.ghost && !this.verdict(pack, r.id))
      .map(r => ({ key: this.key(pack, r.id), steps: suitabilitySteps(pack, r.id, this.ai, this.limits) }));
  }

  /** The verdict on a Ruleset, or null while it is not known. */
  verdict(pack: Pack, ruleset: string): Suitability | null {
    const key = this.key(pack, ruleset);
    const known = this.known.get(key) ?? verdictOf(this.memory.fit(key));
    if (known) this.known.set(key, known);
    return known;
  }

  /** Works for `budgetMs` at most, by the clock `now`; true when a verdict has just come. */
  step(budgetMs: number, now: () => number): boolean {
    const job = this.jobs[0];
    if (!job) return false;
    const end = now() + budgetMs;
    do {
      const r = job.steps.next();
      if (!r.done) continue;
      this.jobs.shift();
      this.known.set(job.key, r.value);
      this.memory.setFit(job.key, r.value);
      return true;
    } while (now() < end);
    return false;
  }

  /** Decision 3: the warnings of the Rulesets of `pack` judged so far that asked for a challenge and get none. */
  warnings(pack: Pack, language: string): string[] {
    return [...pack.rulesets.values()].flatMap(r => {
      const v = r.ghost ? this.verdict(pack, r.id) : null;
      const p = v && ghostProblem(pack, r.id, v, this.limits, language);
      return p ? [`${p.message}  (${p.file})`] : [];
    });
  }

  /** The limits are in the key too: changing them in data/config.json judges again. */
  private key(pack: Pack, ruleset: string): string {
    const l = this.limits;
    return `${pack.hash}|${this.gameVersion}|${l.pairs}/${l.sameLuckMin}/${l.skillMin}|${ruleset}`;
  }
}

/** A remembered verdict, if it looks like one. */
function verdictOf(v: unknown): Suitability | null {
  const s = v as Partial<Suitability> | null | undefined;
  return typeof s?.ok === 'boolean' && typeof s.sameLuck === 'number' && typeof s.skill === 'number' && (s.ok || typeof s.reason === 'string') ? s as Suitability : null;
}
