export function Brand({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return <span className={`brand ${light ? 'brand-light' : ''}`} aria-label="Abdendance">
    <svg className="brand-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true"><rect x="1" y="1" width="42" height="42" rx="14" fill="currentColor"/><path d="M12 28.5 21.8 12l10.1 16.5h-5.3L21.8 20l-4.7 8.5H12Z" fill="var(--brand-cut, white)"/><path d="m19 27 2.6 2.6 4.7-5" stroke="#54DFC5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
    {!compact && <span className="brand-name">Abdendance<span className="brand-dot">.</span></span>}
  </span>;
}
export function WorkspaceLoading({ label }: { label: string }) {
  return <div className="workspace-loading" role="status"><div className="loading-orbit"><Brand compact /></div><Brand /><div className="loading-track"><span /></div><p>{label}</p></div>;
}
export function Skeleton() {
  return <div className="skeleton-layout" role="status" aria-label="Loading"><div className="skeleton skeleton-heading"/><div className="skeleton-grid"><div className="skeleton"/><div className="skeleton"/><div className="skeleton"/></div><div className="skeleton skeleton-large"/></div>;
}
