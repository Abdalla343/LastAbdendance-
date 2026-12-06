import { API_URL, getToken } from '../api';
import type { User } from '../types';
import { committed, request, sha256 } from './workerDatabase';

export interface Presence {
  nationalId: string; direction: 'IN' | 'OUT'; occurredAt: string; day: string; time: string;
}
export interface Setup {
  grant: string; issuedAt: number; expiresAt: number; version: string; count: number;
  timezone: string; mode: 'block' | 'warn' | 'allow'; baseline: Presence[];
}
export interface OfflineSession extends Setup { account: string; user: User; tokenHash: string; api: string; checkedAt: number }
const KEY = 'att.offline-session';
const apiScope = () => new URL(API_URL || location.origin, location.origin).href;

function tokenExpiry(token: string) {
  const part = token.split('.')[1];
  if (!part) return 0;
  return Number(JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).exp) * 1000;
}

async function sessionDb() {
  const open = indexedDB.open('abdendance-offline-session', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('sessions');
  return request(open);
}

async function readSession(): Promise<OfflineSession | undefined> {
  const marker = localStorage.getItem(KEY);
  if (!marker) return;
  const db = await sessionDb();
  try { return await request(db.transaction('sessions').objectStore('sessions').get(marker)); }
  finally { db.close(); }
}

export async function acceptsToken(session: OfflineSession, token: string | null) {
  if (!token || token !== getToken()) return false;
  try {
    if (session.api !== apiScope() || Date.now() >= Math.min(tokenExpiry(token), session.expiresAt) ||
        Date.now() < session.checkedAt - 120_000 || localStorage.getItem(KEY) !== session.tokenHash) return false;
    return await sha256(new TextEncoder().encode(token)) === session.tokenHash && token === getToken();
  } catch { return false; }
}

export async function validOfflineSession(token = getToken()): Promise<OfflineSession | undefined> {
  try {
    const session = await readSession();
    if (session && await acceptsToken(session, token)) return session;
  } catch { return undefined; }
}

export function accountFor(user: User) { return JSON.stringify([apiScope(), user.id, user.username.toLowerCase()]); }

export async function saveOfflineSession(setup: Setup, user: User, token: string) {
  const tokenHash = await sha256(new TextEncoder().encode(token));
  const expiresAt = Math.min(setup.expiresAt, tokenExpiry(token));
  if (token !== getToken() || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new Error('session');
  const session: OfflineSession = {
    ...setup, expiresAt, account: accountFor(user), user, tokenHash, api: apiScope(), checkedAt: Date.now(),
  };
  const db = await sessionDb();
  try {
    const tx = db.transaction('sessions', 'readwrite'), done = committed(tx);
    tx.objectStore('sessions').put(session, tokenHash);
    await done;
    if (token !== getToken()) throw new Error('session');
    localStorage.setItem(KEY, tokenHash);
  } finally { db.close(); }
  return session;
}

export function clearOfflineSession() { localStorage.removeItem(KEY); }
