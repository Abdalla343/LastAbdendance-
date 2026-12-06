import { committed, request } from './workerDatabase';
import type { ScanView } from '../lib/scanApi';

export interface OfflineOperation {
  operationId: string; ownerId: number; account?: string; username?: string; idNumber: string;
  direction: 'IN' | 'OUT'; occurredAt: string; scanMethod: 'SCANNER' | 'MANUAL' | 'UNKNOWN';
  gateId?: string; deviceId?: string; idType?: 'auto' | 'employee'; grant?: string;
  state: 'pending' | 'conflict' | 'confirmed'; conflict?: string; sequence?: number;
  local?: ScanView; server?: ScanView; syncedAt?: string;
}
export type SyncResult = ({ kind: 'confirmed' } | { kind: 'retry' } | { kind: 'conflict'; message: string }) & { view?: ScanView };
function open() {
  const req = indexedDB.open('abdendance-offline-outbox', 2);
  req.onupgradeneeded = event => {
    const s = event.oldVersion === 0
      ? req.result.createObjectStore('operations', { keyPath: 'sequence', autoIncrement: true })
      : req.transaction!.objectStore('operations');
    if (event.oldVersion === 0) {
      s.createIndex('id', 'operationId', { unique: true });
      s.createIndex('owner', 'ownerId');
    }
    s.createIndex('account', 'account');
    s.createIndex('worker', ['account', 'local.worker.nationalId']);
  };
  return request(req);
}

export async function enqueueOperation(op: OfflineOperation) {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(op.operationId) || !Number.isSafeInteger(op.ownerId) ||
      op.ownerId < 1 || !Number.isFinite(Date.parse(op.occurredAt)) || !op.idNumber.trim() ||
      op.state !== 'pending' || op.sequence !== undefined) throw new Error('Invalid offline operation');
  const db = await open();
  try {
    const tx = db.transaction('operations', 'readwrite'), done = committed(tx);
    tx.objectStore('operations').add(op);
    await done;
  } finally { db.close(); }
}

export async function availableQueue() {
  const db = await open();
  try { const tx = db.transaction('operations', 'readwrite'); await committed(tx); }
  finally { db.close(); }
}

async function records(index: string, key: IDBValidKey): Promise<OfflineOperation[]> {
  const db = await open();
  try { return await request(db.transaction('operations').objectStore('operations').index(index).getAll(key)); }
  finally { db.close(); }
}
export async function operationById(operationId: string, account: string): Promise<OfflineOperation | undefined> {
  const db = await open();
  try {
    const row: OfflineOperation | undefined = await request(db.transaction('operations').objectStore('operations').index('id').get(operationId));
    if (row?.account === account) return row;
  } finally { db.close(); }
}
export const accountOperations = (account: string) => records('account', account);
export const pendingOperations = (ownerId: number) => records('owner', ownerId).then(rows => rows.filter(row => row.state !== 'confirmed'));
export const workerOperations = (account: string, nationalId: string) => records('worker', [account, nationalId]);

async function finish(operations: OfflineOperation[], results: SyncResult[]) {
  const db = await open();
  try {
    const tx = db.transaction('operations', 'readwrite'), done = committed(tx), store = tx.objectStore('operations');
    operations.forEach((op, i) => {
      const result = results[i];
      if (!result || result.kind === 'retry') return;
      const read = store.get(op.sequence!);
      read.onsuccess = () => {
        if (read.result?.state !== 'pending') return;
        store.put({ ...op, state: result.kind, server: result.view, syncedAt: new Date().toISOString(),
          conflict: result.kind === 'conflict' ? result.message : undefined });
      };
    });
    await done;
  } finally { db.close(); }
}

export function orderedWork<T>(account: string, task: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return Promise.reject(new Error('Web Locks unavailable'));
  return navigator.locks.request('abdendance:' + account, task);
}

/** Confirmed and disputed originals are retained for audit. A transient error stops the batch. */
export async function syncAccount(account: string, send: (batch: OfflineOperation[]) => Promise<SyncResult[]>) {
  await orderedWork(account, () => flushAccount(account, send));
}

export async function flushAccount(account: string, send: (batch: OfflineOperation[]) => Promise<SyncResult[]>) {
    const pending = (await accountOperations(account)).filter(op => op.state === 'pending')
      .sort((a,b) => a.occurredAt.localeCompare(b.occurredAt) || a.sequence! - b.sequence!);
    for (let i = 0; i < pending.length; i += 10) {
      const batch = pending.slice(i, i + 10);
      const results = await send(batch);
      await finish(batch, results);
      if (results.length !== batch.length || results.some(result => result.kind === 'retry')) break;
    }
}

export async function syncOperations(ownerId: number, send: (op: OfflineOperation) => Promise<SyncResult>) {
  for (const op of await pendingOperations(ownerId)) {
    if (op.state === 'conflict') break;
    const result = await send(op);
    await finish([op], [result]);
    if (result.kind !== 'confirmed') break;
  }
}
