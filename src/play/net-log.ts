// What a connection found and did, for the debug mode's diary (design/gdd/network.md rule 12).
// The addresses are read from the SDP each side writes: browsers hide a device's own address behind a random `.local` name (mDNS), which another
// device resolves only on the same local network.

/** The addresses one side offered, by kind. */
export interface CandidateCount {
  /** Own addresses hidden as `.local` names: reachable only on the same local network. */
  readonly hidden: number;
  /** Own addresses in the clear (a LAN or VPN address). */
  readonly local: number;
  /** The public address a STUN server saw (srflx, prflx). */
  readonly public: number;
  /** An address on a relay (TURN) server. */
  readonly relay: number;
}

/** Counts the candidates in an SDP by kind. */
export function candidateKinds(sdp: string): CandidateCount {
  const c = { hidden: 0, local: 0, public: 0, relay: 0 };
  for (const line of sdp.split(/\r?\n/)) {
    const m = /^a=candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ (\S+)/.exec(line);
    if (!m) continue;
    const [, address, type] = m;
    if (type === 'host') c[address.endsWith('.local') ? 'hidden' : 'local']++;
    else if (type === 'srflx' || type === 'prflx') c.public++;
    else if (type === 'relay') c.relay++;
  }
  return c;
}

/** A connection's diary, each line stamped with the seconds since it started. */
export class NetLog {
  private readonly lines: string[] = [];
  private readonly start: number;

  /** @param now the clock in milliseconds (`performance.now` on the page). */
  constructor(private readonly now: () => number) {
    this.start = now();
  }

  /** Adds one line. */
  add(text: string): void {
    this.lines.push(`+${((this.now() - this.start) / 1000).toFixed(1)}s ${text}`);
  }

  /** Adds one side's addresses as a line. */
  addresses(side: 'local' | 'remote', c: CandidateCount): void {
    this.add(`${side} addresses: hidden ${c.hidden}, local ${c.local}, public ${c.public}, relay ${c.relay}`);
  }

  /** The whole diary, one line each. */
  text(): string {
    return this.lines.join('\n');
  }
}
