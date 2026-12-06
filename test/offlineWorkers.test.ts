import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { activeWorkerVersion, findOfflineWorker, installSnapshot } from '../src/offline/workerDatabase';

beforeAll(() => Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true }));
const worker = { nationalId: '30207060200295', workerId: 'ME0045', name: 'Test Worker', jobTitle: 'Engineer', company: 'Test', status: 'VALID', terminationReason: '', row: 1 };
async function data(version: string, workers = [worker]) {
  const bytes = new TextEncoder().encode(JSON.stringify({ version, count: workers.length, workers }));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
  return { bytes: bytes.buffer, digest };
}
describe('verified offline worker versions', () => {
  it('keeps the old dataset active when the download fails integrity or validation', async () => {
    const v1 = 'a'.repeat(64), first = await data(v1);
    await installSnapshot(first.bytes, first.digest, v1, 1);
    expect((await findOfflineWorker(worker.nationalId))?.name).toBe('Test Worker');
    expect((await findOfflineWorker('me0045', 'employee'))?.nationalId).toBe(worker.nationalId);
    const v2 = 'b'.repeat(64), second = await data(v2);
    await expect(installSnapshot(second.bytes, '0'.repeat(64), v2, 1)).rejects.toThrow(/checksum/);
    await expect(installSnapshot(second.bytes, second.digest, v2, 2)).rejects.toThrow(/metadata/);
    expect((await activeWorkerVersion())?.version).toBe(v1);
    expect((await findOfflineWorker(worker.nationalId))?.name).toBe('Test Worker');
    await installSnapshot(second.bytes, second.digest, v2, 1);
    expect((await activeWorkerVersion())?.version).toBe(v2);
  });
});
