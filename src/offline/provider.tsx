import { scannerDeviceId } from "../lib/scanApi";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, getToken } from '../api';
import { useAuth } from '../auth';
import type { Direction, IdType, ScanMethod, ScanView } from '../lib/scanApi';
import { accountOperations, availableQueue, enqueueOperation, flushAccount, operationById, orderedWork, workerOperations, type OfflineOperation } from './operationQueue';
import { acceptsToken, accountFor, clearOfflineSession, validOfflineSession, type OfflineSession, type Setup } from './session';
import { localResult, sendBatch, setupWorkers } from './attendance';
import { activeWorkerVersion, verifyWorkers } from './workerDatabase';
import { verifyAssets } from './serviceWorker';

type Status = 'VERIFYING' | 'DOWNLOADING' | 'READY' | 'PARTIALLY_READY' | 'UPDATE_REQUIRED' | 'DOWNLOAD_FAILED';
function useOfflineState() {
  const { user } = useAuth();
  const account = user ? accountFor(user) : '';
  const [status, setStatus] = useState<Status>('PARTIALLY_READY');
  const [progress, setProgress] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const [session, setSession] = useState<OfflineSession>();
  const [workerMeta, setWorkerMeta] = useState<Awaited<ReturnType<typeof activeWorkerVersion>>>();
  const [appVersion, setAppVersion] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [waiting, setWaiting] = useState<ServiceWorker>();
  const [operations, setOperations] = useState<OfflineOperation[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const checkInFlight = useRef(false);
  const syncInFlight = useRef(false);
  const reportInFlight = useRef(false);
  const identity = useRef(account);
  identity.current = account;

  const loadQueue = useCallback(async () => {
    if (!account) return;
    const rows = await accountOperations(account);
    if (identity.current === account) setOperations(rows);
  }, [account]);

  const verify = useCallback(async (refresh: boolean) => {
    const token = getToken();
    if (!user || !token || checkInFlight.current) return;
    checkInFlight.current = true;
    const valid = () => identity.current === account && getToken() === token;
    const report = (n: number) => { if (valid()) setProgress(n); };
    setStatus('VERIFYING'); setProgress(0); setMissing([]);
    if (refresh) setRefreshFailed(false);
    let issues: string[] = [], provisionFailed = false;
    try {
      if (refresh && import.meta.env.PROD && !navigator.serviceWorker?.controller && navigator.onLine) {
        void navigator.serviceWorker?.register('/sw.js', { updateViaCache: 'none' }).then(reg => reg.update()).catch(() => {});
      }
      const assets = await verifyAssets(report).catch(e => ({ version: '', missing: [e.message] }));
      if (!valid()) return;
      setAppVersion(assets.version);
      issues = assets.missing;
      if (refresh && navigator.onLine && !issues.length) {
        try {
          const setup = await api<Setup>('/api/workers/offline-setup', { signal: AbortSignal.timeout(8000) });
          if (!valid()) return;
          setOnline(true); setStatus('DOWNLOADING');
          await setupWorkers(setup, user, account, token, report);
        } catch (error) {
          if (error instanceof ApiError && error.status === 403 && valid()) {
            clearOfflineSession();
            issues.push('authorization');
          } else {
            provisionFailed = true;
            if (error instanceof ApiError && error.status === 0 && valid()) setOnline(false);
          }
        }
      }
      if (!valid()) return;
      setStatus('VERIFYING'); report(90);
      const [lease, workers, queue] = await Promise.all([
        validOfflineSession(token),
        verifyWorkers(account).catch(() => undefined),
        availableQueue().then(() => true, () => false),
      ]);
      if (!valid()) return;
      if (!lease || lease.account !== account) issues.push('session');
      if (!workers || (lease && (workers.version !== lease.version || workers.count !== lease.count))) issues.push('workers');
      if (!queue) issues.push('queue');
      if (!window.isSecureContext || !crypto.subtle || !navigator.locks) issues.push('configuration');
      if (refresh) setRefreshFailed(provisionFailed);
      setWorkerMeta(workers); setSession(lease); setMissing(issues);
      if (!issues.length) { setProgress(100); setStatus('READY'); }
      else setStatus(provisionFailed ? 'DOWNLOAD_FAILED' : 'PARTIALLY_READY');
    } finally { checkInFlight.current = false; }
  }, [account, user]);

  const reportDevice = useCallback(async (token: string) => {
    if (reportInFlight.current || getToken() !== token || identity.current !== account || !navigator.onLine) return;
    reportInFlight.current = true;
    try {
      const pendingCount = await accountOperations(account)
// import { scannerDeviceId } from "../lib/scanApi";
// import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
// import { api, ApiError, getToken } from '../api';
// import { useAuth } from '../auth';
// import type { Direction, IdType, ScanMethod, ScanView } from '../lib/scanApi';
// import { accountOperations, availableQueue, enqueueOperation, flushAccount, operationById, orderedWork, workerOperations, type OfflineOperation } from './operationQueue';
// import { acceptsToken, accountFor, clearOfflineSession, validOfflineSession, type OfflineSession, type Setup } from './session';
// import { localResult, sendBatch, setupWorkers } from './attendance';
// import { activeWorkerVersion, verifyWorkers } from './workerDatabase';
// import { verifyAssets } from './serviceWorker';

// type Status = 'VERIFYING' | 'DOWNLOADING' | 'READY' | 'PARTIALLY_READY' | 'UPDATE_REQUIRED' | 'DOWNLOAD_FAILED';
// function useOfflineState() {
//   const { user } = useAuth();
//   const account = user ? accountFor(user) : '';
//   const [status, setStatus] = useState<Status>('PARTIALLY_READY');
//   const [progress, setProgress] = useState(0);
//   const [missing, setMissing] = useState<string[]>([]);
//   const [session, setSession] = useState<OfflineSession>();
//   const [workerMeta, setWorkerMeta] = useState<Awaited<ReturnType<typeof activeWorkerVersion>>>();
//   const [appVersion, setAppVersion] = useState('');
//   const [online, setOnline] = useState(navigator.onLine);
//   const [waiting, setWaiting] = useState<ServiceWorker>();
//   const [operations, setOperations] = useState<OfflineOperation[]>([]);
//   const [syncing, setSyncing] = useState(false);
//   const [syncFailed, setSyncFailed] = useState(false);
//   const [refreshFailed, setRefreshFailed] = useState(false);
//   const checkInFlight = useRef(false);
//   const syncInFlight = useRef(false);
//   const identity = useRef(account);
//   identity.current = account;

//   const loadQueue = useCallback(async () => {
//     if (!account) return;
//     const rows = await accountOperations(account);
//     if (identity.current === account) setOperations(rows);
//   }, [account]);

//   const verify = useCallback(async (refresh: boolean) => {
//     const token = getToken();
//     if (!user || !token || checkInFlight.current) return;
//     checkInFlight.current = true;
//     const valid = () => identity.current === account && getToken() === token;
//     const report = (n: number) => { if (valid()) setProgress(n); };
//     setStatus('VERIFYING'); setProgress(0); setMissing([]);
//     if (refresh) setRefreshFailed(false);
//     let issues: string[] = [], provisionFailed = false;
//     try {
//       if (refresh && import.meta.env.PROD && !navigator.serviceWorker?.controller && navigator.onLine) {
//         void navigator.serviceWorker?.register('/sw.js', { updateViaCache: 'none' }).then(reg => reg.update()).catch(() => {});
//       }
//       const assets = await verifyAssets(report).catch(e => ({ version: '', missing: [e.message] }));
//       if (!valid()) return;
//       setAppVersion(assets.version);
//       issues = assets.missing;
//       if (refresh && navigator.onLine && !issues.length) {
//         try {
//           const setup = await api<Setup>('/api/workers/offline-setup', { signal: AbortSignal.timeout(8000) });
//           if (!valid()) return;
//           setOnline(true); setStatus('DOWNLOADING');
//           await setupWorkers(setup, user, account, token, report);
//         } catch (error) {
//           if (error instanceof ApiError && error.status === 403 && valid()) {
//             clearOfflineSession();
//             issues.push('authorization');
//           } else {
//             provisionFailed = true;
//             if (error instanceof ApiError && error.status === 0 && valid()) setOnline(false);
//           }
//         }
//       }
//       if (!valid()) return;
//       setStatus('VERIFYING'); report(90);
//       const [lease, workers, queue] = await Promise.all([
//         validOfflineSession(token),
//         verifyWorkers(account).catch(() => undefined),
//         availableQueue().then(() => true, () => false),
//       ]);
//       if (!valid()) return;
//       if (!lease || lease.account !== account) issues.push('session');
//       if (!workers || (lease && (workers.version !== lease.version || workers.count !== lease.count))) issues.push('workers');
//       if (!queue) issues.push('queue');
//       if (!window.isSecureContext || !crypto.subtle || !navigator.locks) issues.push('configuration');
//       if (refresh) setRefreshFailed(provisionFailed);
//       setWorkerMeta(workers); setSession(lease); setMissing(issues);
//       if (!issues.length) { setProgress(100); setStatus('READY'); }
//       else setStatus(provisionFailed ? 'DOWNLOAD_FAILED' : 'PARTIALLY_READY');
//     } finally { checkInFlight.current = false; }
//   }, [account, user]);

//   const sync = useCallback(async (operationId?: string): Promise<ScanView | undefined> => {
//     const token = getToken();
//     if (!account || !token || !navigator.onLine || syncInFlight.current) return;
//     syncInFlight.current = true;
//     setSyncing(true); setSyncFailed(false);
//     try {
//       await orderedWork(account, () => flushAccount(account, batch => sendBatch(batch, token)));
//       if (identity.current === account) {
//         await loadQueue();
//         const remaining = await accountOperations(account);
//         if (remaining.some(row => row.state === 'pending')) setSyncFailed(true);
//         return remaining.find(row => row.operationId === operationId)?.server;
//       }
//     } catch (error) {
//       if (identity.current === account) {
//         setSyncFailed(true);
//         if (error instanceof ApiError && error.status === 0) setOnline(false);
//         await loadQueue().catch(() => {});
//       }
//     } finally { syncInFlight.current = false; setSyncing(false); }
//   }, [account, loadQueue]);

//   useEffect(() => {
//     if (!account) return;
//     void loadQueue().catch(() => {});
//     void verify(true);
//     void sync();
//     const reconnect = () => { setOnline(true); void sync(); void verify(true); };
//     const disconnect = () => setOnline(false);
//     const foreground = () => {
//       if (document.visibilityState !== 'visible') return;
//       void sync();
//       void verify(false);
//       void navigator.serviceWorker?.getRegistration().then(reg => reg?.update()).catch(() => {});
//     };
//     const controller = () => { setWaiting(undefined); void verify(true); };
//     let registration: ServiceWorkerRegistration | undefined, watched: ServiceWorker | null = null, alive = true;
//     const update = () => {
//       if (registration?.waiting) setWaiting(registration.waiting);
//       watched?.removeEventListener('statechange', update);
//       watched = registration?.installing ?? null;
//       watched?.addEventListener('statechange', update);
//     };
//     void navigator.serviceWorker?.ready.then(reg => {
//       if (!alive) return;
//       registration = reg;
//       update();
//       reg.addEventListener('updatefound', update);
//       void reg.update().catch(() => {});
//     });
//     window.addEventListener('online', reconnect);
//     window.addEventListener('offline', disconnect);
//     document.addEventListener('visibilitychange', foreground);
//     navigator.serviceWorker?.addEventListener('controllerchange', controller);
//     const timer = window.setInterval(() => { void sync(); }, 20_000);
//     const onlineAuth = window.setInterval(() => {
//       if (document.visibilityState === 'visible' && navigator.onLine) {
//         void api('/api/auth/me', { signal: AbortSignal.timeout(6000) }).catch(() => {});
//       }
//     }, 60_000);
//     const expiry = window.setInterval(() => {
//       void validOfflineSession().then(lease => { if (alive && !lease) setSession(undefined); });
//     }, 15_000);
//     return () => {
//       alive = false;
//       registration?.removeEventListener('updatefound', update);
//       watched?.removeEventListener('statechange', update);
//       window.removeEventListener('online', reconnect);
//       window.removeEventListener('offline', disconnect);
//       document.removeEventListener('visibilitychange', foreground);
//       navigator.serviceWorker?.removeEventListener('controllerchange', controller);
//       clearInterval(timer); clearInterval(expiry); clearInterval(onlineAuth);
//     };
//   }, [account, loadQueue, sync, verify]);

//   const capture = async (operationId: string, idNumber: string, direction: Direction, gateId: string,
//     idType: IdType, scanMethod: ScanMethod, occurredAt: string) => {
//     const token = getToken(), active = session;
//     if (!token || !active || !user || active.account !== account || status !== 'READY' || !await acceptsToken(active, token)) return;
//     const result = await orderedWork(account, async () => {
//       const existing = await operationById(operationId, account);
//       if (existing?.local) return existing.server ?? existing.local;
//       if (token !== getToken()) throw new Error('session');
//       const op: OfflineOperation = { operationId, ownerId: user.id, account, username: user.username,
//         idNumber, direction, gateId, deviceId: scannerDeviceId(), idType, scanMethod, occurredAt, grant: active.grant, state: 'pending' };
//       const view = await localResult(active, op, nid => workerOperations(account, nid));
//       if (token !== getToken()) throw new Error('session');
//       await enqueueOperation({ ...op, local: view });
//       return view;
//     });
//     if (!result) throw new Error('queue');
//     await loadQueue();
//     return result;
//   };

//   function activateUpdate() {
//     if (!waiting) return;
//     navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
//     waiting.postMessage('activate-update');
//   }

//   return { status: waiting ? 'UPDATE_REQUIRED' : !session && status === 'READY' ? 'PARTIALLY_READY' : status,
//     ready: status === 'READY' && session?.account === account, progress: !waiting && (session || progress < 100) ? progress : Math.min(progress, 99),
//     missing, session, workerMeta, appVersion, online, waiting, activateUpdate, operations, syncing, syncFailed, refreshFailed,
//     sync, capture, refresh: () => { void navigator.storage?.persist?.().catch(() => false); return verify(true); } };
// }
// const OfflineContext = createContext<ReturnType<typeof useOfflineState> | null>(null);
// export function OfflineProvider({ children }: { children: ReactNode }) {
//   const state = useOfflineState();
//   return <OfflineContext.Provider value={state}>{children}</OfflineContext.Provider>;
// }
// export function useOffline() { return useContext(OfflineContext); }
