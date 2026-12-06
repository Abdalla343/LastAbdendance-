import { useState } from "react";
import { Navigate } from "react-router-dom";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { LangButton } from "../components/Shell";
import { Brand, WorkspaceLoading } from "../components/Brand";
import { useI18n } from "../i18n";

export default function Login() {
  const { t, lang } = useI18n(); const { user, login, loading } = useAuth();
  const [u, setU] = useState(""); const [p, setP] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [show, setShow] = useState(false);
  if (loading) return <WorkspaceLoading label={t('loading')} />;
  if (user) return <Navigate to="/" replace />;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await login(u.trim(), p); }
    catch (x) { setErr(x instanceof ApiError ? (x.status === 429 ? t("tooMany") : x.status === 401 ? t("badCredentials") : t("serverDown")) : t("serverDown")); }
    finally { setBusy(false); }
  }
  return <div className="login-layout"><div className="login-story"><Brand light /><div className="story-content"><div className="story-eyebrow"><span className="status-dot"/> WORKFORCE MANAGEMENT</div><h1>{lang === 'ar' ? 'حضور أوضح.\nعمل أكثر سلاسة.' : <>A clearer view of<br/><em>every arrival.</em></>}</h1><p>{lang === 'ar' ? 'مساحة واحدة لإدارة الحضور ومتابعة فريق العمل بثقة.' : 'One focused workspace for attendance, identity, and the people who keep your operation moving.'}</p><div className="story-graphic" aria-hidden="true"><div className="graphic-ring ring-one"/><div className="graphic-ring ring-two"/><div className="graphic-core"><Brand compact light /></div><span className="graphic-dot dot-one"/><span className="graphic-dot dot-two"/></div></div><div className="story-bottom">ABDENDANCE <span> / </span> WORKFORCE OPERATIONS</div></div>
    <div className="login-main"><div className="login-top"><div className="login-mobile-brand"><Brand /></div><LangButton /></div><div className="login-form-wrap"><div className="form-kicker">ABDENDANCE / SECURE ACCESS</div><h2>{lang === 'ar' ? 'مرحباً بعودتك' : 'Welcome back'}</h2><p className="login-intro">{lang === 'ar' ? 'سجّل الدخول للمتابعة إلى مساحة العمل.' : 'Sign in to continue to your workspace.'}</p><form onSubmit={submit} className="login-form"><label htmlFor="u">{t('username')}</label><input id="u" className="field" autoComplete="username" autoCapitalize="none" dir="ltr" value={u} onChange={e => setU(e.target.value)} required /><label htmlFor="p">{t('password')}</label><div className="password-wrap"><input id="p" className="field" type={show ? 'text' : 'password'} autoComplete="current-password" dir="ltr" value={p} onChange={e => setP(e.target.value)} required /><button type="button" className="password-toggle" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg></button></div><div role="alert" className="login-error">{err}</div><button type="submit" className="btn btn-solid login-submit" disabled={busy}>{busy ? t('signingIn') : t('signIn')} <span aria-hidden="true">→</span></button></form></div><div className="login-footer">Designed &amp; Developed by <strong>Abdalla Ahmed</strong></div></div></div>;
}
