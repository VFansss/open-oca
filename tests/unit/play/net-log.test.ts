// design/gdd/network.md rule 12: what a connection found and why it failed, in plain words.
// The addresses come from the SDP each side writes; the reason from what both sides found.
import { describe, expect, it } from 'vitest';
import { candidateKinds, failureReason, NetLog, type CandidateCount } from '../../../src/play/net-log';

const SDP = [
  'v=0',
  'a=candidate:1 1 udp 2122260223 4f1c0a2e-1111-2222-3333-444455556666.local 54321 typ host generation 0',
  'a=candidate:2 1 udp 2122260223 192.168.1.20 54322 typ host generation 0',
  'a=candidate:3 1 udp 1686052607 93.40.1.2 61000 typ srflx raddr 0.0.0.0 rport 0',
  'a=candidate:4 1 udp 41885439 172.65.0.9 3478 typ relay raddr 93.40.1.2 rport 61000',
  'a=candidate:5 1 udp 2122260223 fd7a:115c:a1e0::1 54323 typ host',
  'a=end-of-candidates',
].join('\r\n');

const count = (c: Partial<CandidateCount>): CandidateCount => ({ hidden: 0, local: 0, public: 0, relay: 0, ...c });

describe('candidateKinds', () => {
  it('counts hidden (.local), local, public (srflx) and relay addresses', () => {
    expect(candidateKinds(SDP)).toEqual({ hidden: 1, local: 2, public: 1, relay: 1 });
  });

  it('finds nothing in an SDP with no candidates', () => {
    expect(candidateKinds('v=0\r\ns=-\r\n')).toEqual(count({}));
  });
});

describe('failureReason', () => {
  it('blames the relay when either side had one', () => {
    expect(failureReason(count({ relay: 1, public: 1 }), count({ public: 1 }))).toBe('net_fail_relay');
  });

  it('names hidden addresses when no side found a public one and a side only had hidden ones', () => {
    expect(failureReason(count({ hidden: 2 }), count({ local: 1 }))).toBe('net_fail_hidden');
  });

  it('says no public address was found when both sides had only local ones', () => {
    expect(failureReason(count({ local: 1 }), count({ local: 2 }))).toBe('net_fail_no_public');
  });

  it('says the networks refused a direct connection when public addresses were there', () => {
    expect(failureReason(count({ public: 1, hidden: 1 }), count({ public: 1 }))).toBe('net_fail_direct');
  });

  it('judges from this side alone when the other side is not known', () => {
    expect(failureReason(count({ hidden: 1 }), null)).toBe('net_fail_hidden');
  });
});

describe('NetLog', () => {
  it('stamps each line with the seconds since it started', () => {
    let now = 1000;
    const log = new NetLog(() => now);
    log.add('ice: checking');
    now = 3500;
    log.add('ice: failed');
    expect(log.text()).toBe('+0.0s ice: checking\n+2.5s ice: failed');
  });

  it('writes a count of addresses in one line', () => {
    const log = new NetLog(() => 0);
    log.addresses('local', count({ hidden: 1, public: 1 }));
    expect(log.text()).toBe('+0.0s local addresses: hidden 1, local 0, public 1, relay 0');
  });
});
