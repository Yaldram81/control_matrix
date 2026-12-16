import { Prisma } from '@prisma/client';

/** Allocates the next human-readable reference (e.g. R-0007) atomically per tenant. */
export async function nextRefId(
  tx: Prisma.TransactionClient,
  tenantId: string,
  sequence:
    | 'risk'
    | 'control'
    | 'test'
    | 'issue'
    | 'evidence'
    | 'pbc'
    | 'rule'
    | 'exception'
    | 'kri'
    | 'campaign'
    | 'engagement'
    | 'workpaper'
    | 'finding'
    | 'policy'
    | 'waiver'
    | 'vendor'
    | 'reg'
    | 'grant',
  prefix: string,
): Promise<string> {
  const row = await tx.tenantSequence.upsert({
    where: { tenantId_name: { tenantId, name: sequence } },
    create: { tenantId, name: sequence, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-${String(row.value).padStart(4, '0')}`;
}
