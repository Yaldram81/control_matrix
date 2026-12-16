import { sha256Hex } from '../common/crypto';

export const GENESIS_HASH = '0'.repeat(64);

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** Deterministic JSON (sorted keys) so hashes survive jsonb key reordering. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new TypeError('Non-finite numbers are not allowed in audit data');
    }
    return JSON.stringify(value ?? null);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export interface HashableEvent {
  tenantId: string;
  seq: number;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  data: unknown;
  prevHash: string;
  createdAt: Date;
}

export function computeEventHash(e: HashableEvent): string {
  return sha256Hex(
    canonicalJson({
      tenantId: e.tenantId,
      seq: e.seq,
      actorId: e.actorId,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId,
      data: e.data,
      prevHash: e.prevHash,
      createdAt: e.createdAt.toISOString(),
    }),
  );
}

/** Returns the seq of the first broken link, or null if the chain is intact. */
export function findChainBreak(events: Array<HashableEvent & { hash: string }>, startPrevHash = GENESIS_HASH, startSeq = 1): number | null {
  let prev = startPrevHash;
  let expectedSeq = startSeq;
  for (const e of events) {
    if (e.seq !== expectedSeq || e.prevHash !== prev || computeEventHash(e) !== e.hash) return e.seq;
    prev = e.hash;
    expectedSeq += 1;
  }
  return null;
}
