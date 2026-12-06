import { ApiError, API_URL, getToken, post } from '../api';
import { availableQueue, type OfflineOperation, type SyncResult } from './operationQueue';
import { saveOfflineSession, type OfflineSession, type Setup } from './session';
import { activeWorkerVersion, findOfflineWorker, installSnapshot, verifyWorkers } from './workerDatabase';
import type { User } from '../types';
import type { ScanView } from '../lib/scanApi';

export async function setupWorkers(setup: Setup, user: User, account: string, token: string, progress: (n: number) => void) {
  if (!['block', 'warn', 'allow'].includes(setup.mode) || !Array.isArray(setup.baseline) || !setup.grant) throw new Error('configuration');
  new Intl.DateTimeFormat('en', { timeZone: setup.timezone }).format();
  let local = await activeWorkerVersion(account);
  if (local?.version === setup.version) local = await verifyWorkers(account).catch(() => undefined);
  if (!local || local.version !== setup.version || local.count !== setup.count) {
    const res = await fetch(API_URL + '/api/workers/offline-snapshot?version=' + encodeURIComponent(setup.version), {
      headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new ApiError(res.status, null);
    if (res.headers.get('X-Worker-Version') !== setup.version || Number(res.headers.get('X-Worker-Count')) !== setup.count) {
      throw new Error('Worker snapshot metadata mismatch');
    }
    const length = Number(res.headers.get('Content-Length'));
    const reader = res.body?.getReader();
    if (!reader) throw new Error('workers');
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 120 * 1024 * 1024) { await reader.cancel(); throw new Error('workers'); }
      parts.push(value);
      if (length > 0) progress(Math.min(80, 45 + Math.floor(35 * size / length)));
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
    if (token !== getToken()) throw new Error('session');
    progress(85);
    await installSnapshot(bytes.buffer, res.headers.get('X-Content-SHA256') ?? '',
      setup.version, setup.count, account);
  }
  await availableQueue();
  return saveOfflineSession(setup, user, token);
}

export async function sendBatch(rows: OfflineOperation[], token: string): Promise<SyncResult[]> {
  if (getToken() !== token) throw new Error('session');
  const { results } = await post<{ results: { operationId: string; kind: SyncResult['kind']; code?: string; view?: ScanView }[] }>(
    '/api/scans/offline-sync', { operations: rows.map(({ operationId, idNumber, occurredAt, direction, gateId, deviceId, idType, scanMethod, grant, local }) =>
      ({ operationId, idNumber, occurredAt, direction, gateId, deviceId, idType, scanMethod, grant, localOutcome: local?.rejectionReason === "NO_CHECK_IN" ? undefined : local?.outcome })) },
  );
  return results.map((result, i) => {
    if (result.operationId !== rows[i]?.operationId) throw new Error('Unexpected replay response');
    if (result.kind === 'conflict') return { kind: 'conflict', message: result.code ?? 'CONFLICT', view: result.view };
    if (result.kind === 'confirmed') return { kind: 'confirmed', view: result.view };
    return { kind: 'retry' };
  });
}

export async function localResult(session: OfflineSession, op: OfflineOperation, history: (nid: string) => Promise<OfflineOperation[]>) {
  const worker = await findOfflineWorker(op.idNumber, op.idType, session.account);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: session.timezone, year: 'numeric',
    month: '2-digit', day: '2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' })
    .formatToParts(new Date(op.occurredAt)).map(part => [part.type, part.value]));
  const date = `${parts.day}-${parts.month}-${parts.year}`, day = `${parts.year}-${parts.month}-${parts.day}`;
  const view: ScanView = { operationId: op.operationId, state: 'PENDING', outcome: 'NOT_FOUND',
    direction: op.direction, date, time: `${parts.hour}:${parts.minute}`, scanMethod: op.scanMethod, worker };
  if (!worker) return view;
  if (worker.status === 'TERMINATED') { view.outcome = 'NOT_APPROVED'; return view; }
  const baseline = session.baseline.find(row => row.nationalId === worker.nationalId);
  let latest = baseline && baseline.occurredAt <= op.occurredAt ? baseline : undefined;
  for (const row of await history(worker.nationalId)) {
    const event = row.server ?? (row.state === 'pending' ? row.local : undefined);
    if (event?.outcome !== 'APPROVED' || row.occurredAt > op.occurredAt || (latest && row.occurredAt < latest.occurredAt)) continue;
    latest = { nationalId: worker.nationalId, direction: event.direction, occurredAt: row.occurredAt,
      day: event.date.split('-').reverse().join('-'), time: event.time };
  }
  view.outcome = 'APPROVED';
  if (latest?.day === day && latest.direction === op.direction && session.mode !== 'allow') {
    view.previous = latest.direction + ' ' + latest.time;
    if (session.mode === 'block') view.outcome = 'ALREADY_REGISTERED';
    else view.warning = 'ALREADY_REGISTERED';
  }
  if (op.direction === 'OUT' && view.outcome === 'APPROVED') {
    view.checkInVerificationStatus = latest?.direction === 'IN' ? 'VERIFIED' : 'UNVERIFIED_CHECK_IN';
  }
  return view;
}
