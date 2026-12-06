import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { enqueueOperation, pendingOperations, syncOperations, type OfflineOperation } from '../src/offline/operationQueue';
const op = (id: string, ownerId: number): OfflineOperation => ({operationId: id, ownerId, idNumber: '30207060200295', direction: 'IN', occurredAt: new Date().toISOString(), scanMethod: 'MANUAL', state: 'pending'});
describe('persistent outbox', () => {
  it('retains failed operations, preserves order and stops at conflicts', async () => {
    await enqueueOperation(op('operation_1', 1)); await enqueueOperation(op('operation_2', 1)); await enqueueOperation(op('operation_3', 2));
    const seen: string[] = [];
    await syncOperations(1, async o => { seen.push(o.operationId); return {kind:'retry'}; });
    expect(seen).toEqual(['operation_1']); expect(await pendingOperations(1)).toHaveLength(2);
    await syncOperations(1, async o => o.operationId === 'operation_1' ? {kind:'confirmed'} : {kind:'conflict', message:'server rejected'});
    expect((await pendingOperations(1))[0]).toMatchObject({operationId:'operation_2', state:'conflict'});
    expect(await pendingOperations(2)).toHaveLength(1);
    await expect(enqueueOperation(op('operation_3', 2))).rejects.toThrow();
  });
});
