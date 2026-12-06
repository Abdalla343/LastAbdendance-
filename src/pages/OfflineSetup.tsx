import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, post } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { maskId } from '../lib/format';
import { useOffline } from '../offline/provider';
import { installPrompt } from '../offline/serviceWorker';

const messages: Record<string, [string, string]> = {
  READY: ['Offline ready', 'جاهز للعمل دون اتصال'],
  VERIFYING: ['Verifying offline files and data', 'جارٍ التحقق من الملفات والبيانات'],
  DOWNLOADING: ['Downloading worker data', 'جارٍ تنزيل بيانات العمال'],
  PARTIALLY_READY: ['Offline setup incomplete', 'إعداد العمل دون اتصال غير مكتمل'],
  DOWNLOAD_FAILED: ['Offline setup failed. Reconnect and retry.', 'تعذّر الإعداد. أعد الاتصال وحاول مرة أخرى.'],
  UPDATE_REQUIRED: ['Application update available', 'يتوفر تحديث للتطبيق'],
  activation: ['Service Worker not activated', 'لم يُفعّل عامل الخدمة'],
  assets: ['Application files could not be verified', 'تعذّر التحقق من ملفات التطبيق'],
  workers: ['Worker data missing or damaged', 'بيانات العمال مفقودة أو تالفة'],
  session: ['Online sign-in and offline authorization required', 'يلزم تسجيل الدخول عبر الإنترنت وتفويض العمل دون اتصال'],
  configuration: ['HTTPS or localhost and a browser with Web Locks are required', 'يلزم HTTPS أو تشغيل محلي ومتصفح يدعم Web Locks'],
  queue: ['Local attendance storage unavailable', 'تخزين عمليات الحضور محليًا غير متاح'],
  authorization: ['Offline access has not been enabled for this account', 'العمل دون اتصال غير مفعّل لهذا الحساب'],
  CAPTURE_NOT_AUTHORIZED: ['Capture authorization expired or revoked', 'انتهى تفويض التسجيل أو أُلغي'],
  OPERATION_DELETED: ['The operation was removed by an administrator', 'أزال مسؤول هذه العملية'],
  OPERATION_ID_CONFLICT: ['Operation identifier conflict', 'تعارض في معرّف العملية'],
  OFFLINE_OUT_OF_ORDER: ['A newer operation was already recorded', 'سُجلت عملية أحدث بالفعل'],
  NO_CHECK_IN: ['No completed check-in', 'لا يوجد دخول مكتمل'],
  NOT_FOUND: ['Worker not found', 'العامل غير موجود'],
  NOT_APPROVED: ['Worker not approved', 'العامل غير مصرح له'],
  ALREADY_REGISTERED: ['Already registered', 'مسجل بالفعل'],
  LOCAL_RESULT_CHANGED: ['The server result differed from the local result', 'تختلف نتيجة الخادم عن النتيجة المحلية'],
};
function useWords() {
  const { lang } = useI18n();
  const word = (en: string, ar: string) => lang === 'ar' ? ar : en;
  const label = (code: string) => messages[code]?.[lang === 'ar' ? 1 : 0] ?? code;
  return { word, label };
}
export function OfflineBadge() {
  const state = useOffline();
  const { word, label } = useWords();
  if (!state) return null;
  const pending = state.operations.filter(op => op.state === 'pending').length;
  return <Link to="/offline" className="block shrink-0 bg-paper px-3 py-2 text-sm text-ink" aria-label={word('Offline setup', 'إعداد العمل دون اتصال')}>
    {state.online ? word('Online', 'متصل') : word('Offline', 'غير متصل')} · {label(state.status)}
    {pending > 0 && <> · {word('Pending', 'بانتظار المزامنة')} {pending}</>}
  </Link>;
}

interface Conflict {
  userId: number; operationId: string; receivedAt: string; code: string; payload: string; acknowledgedAt?: string;
}
export default function OfflineSetup() {
  const state = useOffline()!;
  const { user } = useAuth();
  const { word, label } = useWords();
  const [, invalidateInstall] = useState(0);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [adminError, setAdminError] = useState(false);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const change = () => invalidateInstall(n => n + 1);
    window.addEventListener('abdendance-install', change);
    return () => window.removeEventListener('abdendance-install', change);
  }, []);
  useEffect(() => {
    if (user?.role !== 'ADMIN' || !state.online) return;
    let active = true;
    api<{ conflicts: Conflict[] }>('/api/admin/offline-conflicts?offset=' + offset).then(result => {
      if (active) { setConflicts(result.conflicts); setAdminError(false); }
    }).catch(() => { if (active) setAdminError(true); });
    return () => { active = false; };
  }, [user?.role, state.online, state.syncing, offset]);
  async function acknowledge(row: Conflict) {
    try {
      await post('/api/admin/offline-conflicts/acknowledge', { userId: row.userId, operationId: row.operationId });
      setConflicts(rows => rows.map(item => item === row ? { ...item, acknowledgedAt: new Date().toISOString() } : item));
    } catch { setAdminError(true); }
  }
  const installed = matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const pending = state.operations.filter(op => op.state === 'pending');
  const disputed = state.operations.filter(op => op.state === 'conflict');
  const lastSync = state.operations.filter(op => op.state === 'confirmed').map(op => op.syncedAt ?? '').sort().at(-1);
  const prompt = installPrompt();
  return <section className="mx-auto max-w-3xl space-y-5 p-4">
    <Link className="btn" to="/scan">{word('Back to scanner', 'العودة إلى المسح')}</Link>
    <h1 className="text-2xl font-semibold">{word('Offline setup and recovery', 'إعداد واستعادة العمل دون اتصال')}</h1>
    <div role="status" className="rounded border border-rule bg-paper p-4">
      <p>{state.online ? word('Online', 'متصل') : word('Offline', 'غير متصل')} · <strong>{label(state.status)}</strong></p>
      <label htmlFor="offline-progress">{word('Preparation and verification', 'التنزيل والتحقق')} {state.progress}%</label>
      <progress id="offline-progress" className="block w-full" max={100} value={state.progress} />
      <dl className="my-4 grid grid-cols-[auto_1fr] gap-2">
        <dt>{word('Installation', 'التثبيت')}</dt><dd>{installed ? word('Standalone', 'مثبت') : word('Browser', 'داخل المتصفح')}</dd>
        <dt>{word('Workers', 'عدد العمال')}</dt><dd>{state.workerMeta?.count ?? '—'}</dd>
        <dt>{word('Worker version', 'إصدار بيانات العمال')}</dt><dd className="break-all" dir="ltr">{state.workerMeta?.version ?? '—'}</dd>
        <dt>{word('Application version', 'إصدار التطبيق')}</dt><dd dir="ltr">{state.appVersion || '—'}</dd>
        <dt>{word('Pending operations', 'عمليات بانتظار المزامنة')}</dt><dd>{pending.length}</dd>
        <dt>{word('Operations requiring review', 'عمليات تحتاج إلى مراجعة')}</dt><dd>{disputed.length}</dd>
        <dt>{word('Last successful sync', 'آخر مزامنة ناجحة')}</dt><dd>{lastSync ? new Date(lastSync).toLocaleString() : '—'}</dd>
        <dt>{word('Offline access expires', 'انتهاء تفويض العمل دون اتصال')}</dt><dd>{state.session ? new Date(state.session.expiresAt).toLocaleString() : '—'}</dd>
      </dl>
      {state.missing.length > 0 && <ul className="list-disc ps-5">{state.missing.map((item, i) => <li key={item + i}>{label(item)}</li>)}</ul>}
      {state.refreshFailed && state.ready && <p role="alert">{word('Refresh failed. The last verified worker list is still active.', 'تعذّر التحديث. قائمة العمال السابقة التي تم التحقق منها ما زالت فعالة.')}</p>}
      {state.syncFailed && <p role="alert">{word('Some scans are still pending. Reconnect and retry.', 'بعض العمليات ما زالت معلقة. أعد الاتصال وحاول المزامنة.')}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn" onClick={() => void state.refresh()}>{word('Verify and refresh workers', 'التحقق وتحديث العمال')}</button>
        <button className="btn" disabled={state.syncing || !state.online} onClick={() => void state.sync()}>{state.syncing ? word('Synchronizing…', 'جارٍ المزامنة…') : word('Sync now', 'المزامنة الآن')}</button>
        {state.waiting && <button className="btn" onClick={state.activateUpdate}>{word('Apply update', 'تطبيق التحديث')}</button>}
        {prompt && !installed && <button className="btn" onClick={() => void prompt.prompt()}>{word('Install Abdendance', 'تثبيت Abdendance')}</button>}
      </div>
    </div>
    {!installed && <p>{word('Android Chrome → menu → Install app. iPhone Safari → Share → Add to Home Screen.',
      'في Chrome على أندرويد، افتح القائمة واختر تثبيت التطبيق. في Safari على آيفون، اختر مشاركة ثم إضافة إلى الشاشة الرئيسية.')}</p>}
    {disputed.length > 0 && <div>
      <h2>{word('Scans requiring review on this device', 'عمليات تحتاج إلى مراجعة على هذا الجهاز')}</h2>
      <ul>{disputed.slice(-50).reverse().map(op => <li key={op.operationId}><bdi>{maskId(op.idNumber)}</bdi> · {new Date(op.occurredAt).toLocaleString()} · {label(op.conflict ?? '')}</li>)}</ul>
    </div>}
    {user?.role === 'ADMIN' && <div>
      <h2 className="font-semibold">{word('Server conflict log', 'سجل التعارضات في الخادم')}</h2>
      {adminError && <p role="alert">{word('The conflict log could not be updated.', 'تعذّر تحديث سجل التعارضات.')}</p>}
      {!conflicts.length && !adminError && <p>{word('No conflicts loaded.', 'لا توجد تعارضات معروضة.')}</p>}
      <ul className="space-y-2">{conflicts.map(row => {
        const payload = JSON.parse(row.payload) as { username: string; idNumber: string; occurredAt: string; direction: 'IN' | 'OUT' };
        return <li className="rounded border border-rule p-3" key={row.userId + row.operationId}>
          <bdi>{payload.username}</bdi> · <bdi>{maskId(payload.idNumber)}</bdi> · {new Date(payload.occurredAt).toLocaleString()} ·
          {' '}{payload.direction === 'IN' ? word('Entry', 'دخول') : word('Exit', 'خروج')} · {label(row.code)}
          <div dir="ltr" className="break-all text-xs">{row.operationId}</div>
          {row.acknowledgedAt ? <span>{word('Reviewed', 'تمت المراجعة')}</span> :
            <button className="btn mt-2" onClick={() => void acknowledge(row)}>{word('Mark reviewed', 'تأكيد المراجعة')}</button>}
        </li>;
      })}</ul>
      <div className="flex gap-2">
        <button className="btn" disabled={!offset} onClick={() => setOffset(n => n - 50)}>{word('Previous', 'السابق')}</button>
        <button className="btn" disabled={conflicts.length < 50} onClick={() => setOffset(n => n + 50)}>{word('Next', 'التالي')}</button>
      </div>
    </div>}
  </section>;
}
