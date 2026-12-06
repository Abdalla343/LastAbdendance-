/** Worker records and the verified active version are committed in one transaction. */
export interface OfflineWorker {
  nationalId: string; workerId: string; name: string; jobTitle: string; company: string;
  status: 'VALID' | 'TERMINATED'; terminationReason: string; row: number;
}
export interface Snapshot { version: string; count: number; workers: OfflineWorker[] }
interface WorkerMeta { version: string; count: number; sha256: string; installedAt: string }
type StoredWorker = OfflineWorker & { owner: string; version: string; card?: string };
const DB = 'abdendance-worker-data-v2';
const digits = (s: string) => s.replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15));
const normalizeCard = (s: string) => digits(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
const normalizeNid = (s: string) => digits(s).replace(/[\s\u200e\u200f-]/g, '');
export function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}
function openDb() {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => {
    const workers = req.result.createObjectStore('workers', { keyPath: ['owner', 'version', 'nationalId'] });
    workers.createIndex('card', ['owner', 'version', 'card'], { unique: true });
    workers.createIndex('version', ['owner', 'version']);
    req.result.createObjectStore('meta');
  };
  return request(req);
}
export async function sha256(bytes: BufferSource) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}
export async function installSnapshot(bytes: ArrayBuffer, expectedSha256: string, version: string, count: number, owner = 'test') {
  if (await sha256(bytes) !== expectedSha256) throw new Error('Worker snapshot checksum mismatch');
  const snapshot = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Snapshot;
  if (!/^[a-f0-9]{64}$/.test(version) || snapshot.version !== version || !Number.isSafeInteger(count) ||
      count < 1 || count > 500_000 || snapshot.count !== count || !Array.isArray(snapshot.workers) ||
      snapshot.workers.length !== count) throw new Error('Worker snapshot metadata mismatch');
  const ids = new Set<string>(), cards = new Set<string>(), rows = new Set<number>();
  for (const w of snapshot.workers) {
    if (!w || !/^\d{14}$/.test(w.nationalId) || !Number.isSafeInteger(w.row) || w.row < 1 ||
      ![w.name, w.workerId, w.jobTitle, w.company, w.terminationReason].every(v => typeof v === 'string') ||
      !w.name.trim() || !['VALID','TERMINATED'].includes(w.status) || ids.has(w.nationalId) || rows.has(w.row)) {
      throw new Error('Invalid worker snapshot');
    }
    ids.add(w.nationalId); rows.add(w.row);
    const card = normalizeCard(w.workerId);
    if (card && cards.has(card)) throw new Error('Duplicate worker card');
    if (card) cards.add(card);
  }
  const db = await openDb();
  try {
    const tx = db.transaction(['workers', 'meta'], 'readwrite');
    const done = committed(tx);
    const store = tx.objectStore('workers');
    store.delete(IDBKeyRange.bound([owner], [owner, []]));
    for (const w of snapshot.workers) store.add({ ...w, owner, version, card: normalizeCard(w.workerId) || undefined });
    const meta: WorkerMeta = { version, count, sha256: expectedSha256, installedAt: new Date().toISOString() };
    tx.objectStore('meta').put(meta, owner);
    await done;
  } finally { db.close(); }
}

export async function activeWorkerVersion(owner = 'test'): Promise<WorkerMeta | undefined> {
  const db = await openDb();
  try { return await request(db.transaction('meta').objectStore('meta').get(owner)); }
  finally { db.close(); }
}

export async function verifyWorkers(owner: string) {
  const db = await openDb();
  try {
    const tx = db.transaction(['workers', 'meta']);
    const meta: WorkerMeta | undefined = await request(tx.objectStore('meta').get(owner));
    if (!meta) throw new Error('workers');
    const rows: StoredWorker[] = await request(tx.objectStore('workers').index('version').getAll([owner, meta.version]));
    if (rows.length !== meta.count || rows.some(w => w.card !== (normalizeCard(w.workerId) || undefined))) throw new Error('workers');
    const workers = rows.sort((a, b) => a.row - b.row).map(({ nationalId, workerId, name, jobTitle, company, status, terminationReason, row }) =>
      ({ nationalId, workerId, name, jobTitle, company, status, terminationReason, row }));
    const bytes = new TextEncoder().encode(JSON.stringify({ version: meta.version, count: meta.count, workers }));
    if (await sha256(bytes) !== meta.sha256) throw new Error('workers');
    return meta;
  } finally { db.close(); }
}

export async function findOfflineWorker(raw: string, type: 'auto' | 'employee' = 'auto', owner = 'test'): Promise<OfflineWorker | undefined> {
  const db = await openDb();
  try {
    const tx = db.transaction(['workers', 'meta']);
    const meta: WorkerMeta | undefined = await request(tx.objectStore('meta').get(owner));
    if (!meta) return;
    const store = tx.objectStore('workers'), nid = normalizeNid(raw), card = normalizeCard(raw);
    if (type === 'auto' && /^\d{14}$/.test(nid)) return await request(store.get([owner, meta.version, nid]));
    if (card) return await request(store.index('card').get([owner, meta.version, card]));
  } finally { db.close(); }
}

function withinOneEdit(a: string, b: string) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

export async function similarOfflineWorkers(raw: string, owner: string): Promise<OfflineWorker[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(['workers', 'meta']);
    const meta: WorkerMeta | undefined = await request(tx.objectStore('meta').get(owner));
    if (!meta) return [];
    const store = tx.objectStore('workers'), nid = normalizeNid(raw);
    if (/^\d{14}$/.test(nid)) {
      const lookups = [];
      for (let i = 0; i < nid.length; i++) {
        for (const digit of '0123456789') {
          if (digit !== nid[i]) lookups.push(request(store.get([owner, meta.version, nid.slice(0, i) + digit + nid.slice(i + 1)])));
        }
      }
      return (await Promise.all(lookups)).filter(Boolean).slice(0, 5);
    }
    const card = normalizeCard(raw);
    if (card.length < 4) return [];
    const records: StoredWorker[] = await request(store.index('version').getAll([owner, meta.version]));
    return records.sort((a, b) => a.row - b.row).filter(w => w.card && withinOneEdit(w.card, card)).slice(0, 5);
  } finally { db.close(); }
}
