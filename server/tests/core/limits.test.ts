// ADR-0013 decision 4: the limits count networks, not addresses.
import { describe, expect, it } from 'vitest';
import { networkOf } from '../../src/core/limits';

describe('networkOf', () => {
  it('is the address itself for IPv4, also written as IPv6', () => {
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
    expect(networkOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(networkOf('unknown')).toBe('unknown');
  });

  it('is the first 64 bits for IPv6, however it is written', () => {
    const net = '2001:db8:1:2::/64';
    for (const ip of ['2001:db8:1:2::1', '2001:0DB8:0001:0002:ffff:ffff:ffff:ffff', '2001:db8:1:2:a::', '2001:db8:1:2::1%eth0']) expect(networkOf(ip), ip).toBe(net);
    expect(networkOf('2001:db8:1:3::1')).not.toBe(net);
    expect(networkOf('::1')).toBe('0:0:0:0::/64');
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::/64');
  });
});
