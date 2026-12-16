import { canonicalJson, computeEventHash, findChainBreak, GENESIS_HASH } from './audit-hash';

function chain(n: number) {
  const events = [];
  let prev = GENESIS_HASH;
  for (let seq = 1; seq <= n; seq++) {
    const e = {
      tenantId: 't1',
      seq,
      actorId: 'u1',
      action: 'risk.created',
      entityType: 'risk',
      entityId: `r${seq}`,
      data: { title: `Risk ${seq}`, score: seq },
      prevHash: prev,
      createdAt: new Date(Date.UTC(2026, 0, seq)),
    };
    const hash = computeEventHash(e);
    events.push({ ...e, hash });
    prev = hash;
  }
  return events;
}

describe('audit hash chain', () => {
  it('produces key-order independent canonical JSON', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, { f: 1, e: 0 }] } })).toBe(
      canonicalJson({ a: { c: [3, { e: 0, f: 1 }], d: 2 }, b: 1 }),
    );
  });

  it('verifies an intact chain', () => {
    expect(findChainBreak(chain(5))).toBeNull();
  });

  it('detects modified data', () => {
    const events = chain(5);
    events[2]!.data = { title: 'tampered', score: 3 };
    expect(findChainBreak(events)).toBe(3);
  });

  it('detects a deleted event', () => {
    const events = chain(5);
    events.splice(1, 1);
    expect(findChainBreak(events)).toBe(3);
  });

  it('detects a recomputed but re-linked forgery', () => {
    const events = chain(3);
    const forged = { ...events[1]!, data: { title: 'forged', score: 99 } };
    forged.hash = computeEventHash(forged);
    events[1] = forged;
    // Next event still points at the original hash -> break at seq 3.
    expect(findChainBreak(events)).toBe(3);
  });
});
