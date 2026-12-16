/** Returns only the keys whose values changed, as {before, after} for audit records. */
export function diff<T extends Record<string, unknown>>(before: T, patch: Partial<T>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const key of Object.keys(patch) as Array<keyof T & string>) {
    if (patch[key] === undefined) continue;
    if (before[key] !== patch[key]) {
      b[key] = before[key] ?? null;
      a[key] = patch[key] ?? null;
    }
  }
  return { before: b, after: a, changed: Object.keys(a).length > 0 };
}
