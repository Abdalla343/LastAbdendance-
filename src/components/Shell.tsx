import { useOffline } from "../offline/provider";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { useI18n } from "../i18n";
import { SearchBox } from "./SearchDialog";
import { Brand } from "./Brand";

export function LangButton() {
  const { t, toggle } = useI18n();
  return <button type="button" className="btn language-button" onClick={toggle} lang={t("otherLang") === "English" ? "en" : "ar"}>{t("otherLang")}</button>;
}
const icons: Record<string, ReactNode> = {
  "/": <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  "/onsite": <><circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></>,
  "/users": <><circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/></>,
  "/offline": <><path d="M5 12h14M12 5v14"/><circle cx="12" cy="12" r="9"/></>,
  "/scan": <><path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m6 0h4a1 1 0 0 0 1-1v-4M4 12h16"/></>,
};
export function Shell({ children, search, flush }: { children: ReactNode; search?: boolean; flush?: boolean }) {
  const { t, lang } = useI18n(); const { user, logout } = useAuth(); const admin = user?.role === "ADMIN"; const location = useLocation();
  const online = useOffline()?.online ?? navigator.onLine;
  const mode = t(online ? "connectionOnline" : "connectionOffline");
  const nav = [["/", t("navDashboard")], ["/onsite", t("onSiteNow")], ["/users", t("usersTitle")], ["/scan", t("navScanner")], ["/offline", lang === "ar" ? "دون اتصال" : "Offline"]] as const;
  return <div className={`app-shell ${flush ? 'app-shell-scan' : ''}`}>
    <aside className="sidebar"><div className="sidebar-brand"><Brand light /></div><div className="sidebar-caption">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="main">{(admin ? nav : nav.filter(([to]) => to === '/scan' || to === '/offline')).map(([to,label]) => <NavLink key={to} to={to} end className={({isActive}) => `nav-item ${isActive ? 'active' : ''}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[to]}</svg><span>{label}</span></NavLink>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-status"><span className="status-dot"/> {mode}</div><div className="developer-credit">Designed &amp; Developed by<br/><strong>Abdalla Ahmed</strong></div></div>
    </aside>
    <div className="shell-body"><header className="topbar"><div className="mobile-brand"><Brand /></div><div className="topbar-title">{nav.find(([path]) => path === location.pathname)?.[1] || t('navDashboard')}</div><div className="topbar-actions">{search && <SearchBox />}<span role="status" className={`shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${online ? 'bg-ok/10 text-ok' : 'bg-block/10 text-block'}`}>{mode}</span><div className="user-chip"><span className="user-avatar">{(user?.displayName || user?.username || 'U').charAt(0).toUpperCase()}</span><span className="user-name">{user?.displayName || user?.username}</span></div><LangButton /><button type="button" className="btn signout-button" onClick={logout}>{t("signOut")}</button></div></header>
      <main key={location.pathname} className={flush ? 'page-content scan-content' : 'page-content'}>{children}</main>
      {!flush && <footer className="app-footer">Designed &amp; Developed by <strong>Abdalla Ahmed</strong></footer>}
    </div>
    <nav className="mobile-nav" aria-label="main">{(admin ? nav : nav.filter(([to]) => to === '/scan' || to === '/offline')).map(([to,label]) => <NavLink key={to} to={to} end className={({isActive}) => `mobile-nav-item ${isActive ? 'active' : ''}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[to]}</svg><span>{label}</span></NavLink>)}</nav>
  </div>;
}



// import type { ReactNode } from "react";
// import { NavLink, useLocation } from "react-router-dom";
// import { useAuth } from "../auth";
// import { useI18n } from "../i18n";
// import { SearchBox } from "./SearchDialog";
// import { Brand } from "./Brand";

// export function LangButton() {
//   const { t, toggle } = useI18n();
//   return <button type="button" className="btn language-button" onClick={toggle} lang={t("otherLang") === "English" ? "en" : "ar"}>{t("otherLang")}</button>;
// }
// const icons: Record<string, ReactNode> = {
//   "/": <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
//   "/onsite": <><circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></>,
//   "/users": <><circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/></>,
//   "/offline": <><path d="M5 12h14M12 5v14"/><circle cx="12" cy="12" r="9"/></>,
//   "/scan": <><path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m6 0h4a1 1 0 0 0 1-1v-4M4 12h16"/></>,
// };
// export function Shell({ children, search, flush }: { children: ReactNode; search?: boolean; flush?: boolean }) {
//   const { t, lang } = useI18n(); const { user, logout } = useAuth(); const admin = user?.role === "ADMIN"; const location = useLocation();
//   const nav = [["/", t("navDashboard")], ["/onsite", t("onSiteNow")], ["/users", t("usersTitle")], ["/scan", t("navScanner")], ["/offline", lang === "ar" ? "دون اتصال" : "Offline"]] as const;
//   return <div className={`app-shell ${flush ? 'app-shell-scan' : ''}`}>
//     <aside className="sidebar"><div className="sidebar-brand"><Brand light /></div><div className="sidebar-caption">WORKSPACE</div>
//       <nav className="sidebar-nav" aria-label="main">{(admin ? nav : nav.filter(([to]) => to === '/scan' || to === '/offline')).map(([to,label]) => <NavLink key={to} to={to} end className={({isActive}) => `nav-item ${isActive ? 'active' : ''}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[to]}</svg><span>{label}</span></NavLink>)}</nav>
//       <div className="sidebar-bottom"><div className="sidebar-status"><span className="status-dot"/> {t('live')}</div><div className="developer-credit">Designed &amp; Developed by<br/><strong>Abdalla Ahmed</strong></div></div>
//     </aside>
//     <div className="shell-body"><header className="topbar"><div className="mobile-brand"><Brand /></div><div className="topbar-title">{nav.find(([path]) => path === location.pathname)?.[1] || t('navDashboard')}</div><div className="topbar-actions">{search && <SearchBox />}<div className="user-chip"><span className="user-avatar">{(user?.displayName || user?.username || 'U').charAt(0).toUpperCase()}</span><span className="user-name">{user?.displayName || user?.username}</span></div><LangButton /><button type="button" className="btn signout-button" onClick={logout}>{t("signOut")}</button></div></header>
//       <main key={location.pathname} className={flush ? 'page-content scan-content' : 'page-content'}>{children}</main>
//       {!flush && <footer className="app-footer">Designed &amp; Developed by <strong>Abdalla Ahmed</strong></footer>}
//     </div>
//     <nav className="mobile-nav" aria-label="main">{(admin ? nav : nav.filter(([to]) => to === '/scan' || to === '/offline')).map(([to,label]) => <NavLink key={to} to={to} end className={({isActive}) => `mobile-nav-item ${isActive ? 'active' : ''}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[to]}</svg><span>{label}</span></NavLink>)}</nav>
//   </div>;
// }
