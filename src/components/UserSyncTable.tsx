import { useI18n } from "../i18n";
import type { UserSyncStatus } from "../types";

export function UserSyncTable({ users, stale }: { users: UserSyncStatus[]; stale: boolean }) {
  const { t, lang } = useI18n();
  const dateTime = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
    dateStyle: "short", timeStyle: "medium",
  });
  const stamp = (value: string | null, empty: string) => value
    ? <time className="whitespace-nowrap" dateTime={value}>{dateTime.format(new Date(value))}</time>
    : empty;
  return <section aria-labelledby="user-sync-title">
    <h2 id="user-sync-title" className="section-title">{t("userSyncTitle")}</h2>
    <p className="mb-3 text-sm text-ink-2">{t("syncHelp")}</p>
    {stale && <p role="status" className="mb-3 text-sm text-block">{t("syncDashboardStale")}</p>}
    <div className="overflow-x-auto">
      <table className="w-full min-w-[500px] text-start">
        <thead><tr className="border-b border-ink">
          <th className="py-2 pe-3 text-start">{t("usersTitle")}</th>
          <th className="py-2 pe-3 text-start">{t("syncPending")}</th>
          <th className="py-2 pe-3 text-start">{t("syncLast")}</th>
          <th className="py-2 text-start">{t("syncLastSeen")}</th>
        </tr></thead>
        <tbody>{users.map(user => <tr key={user.id} className="rule-row align-top">
          <td className="py-2 pe-3"><bdi>{user.displayName || user.username}</bdi>
            {user.displayName && user.displayName !== user.username && <div className="text-xs text-ink-2"><bdi>{user.username}</bdi></div>}
            {!user.active && <div className="text-xs text-ink-2">{t("syncInactive")}</div>}
          </td>
          <td className="py-2 pe-3">
            {user.pendingCount === null ? "—" : <span className="num">{user.pendingCount}</span>}
            {Boolean(user.pendingCount) && <div className="text-xs font-semibold text-block">{t("syncPendingState")}</div>}
            {user.unknownDevices > 0 || stale ? <div className="text-xs text-ink-2">{t("syncStale")}</div>
              : user.pendingCount === 0 ? <div className="text-xs text-ink-2">{t("syncClear")}</div> : null}
          </td>
          <td className="py-2 pe-3 text-sm">{stamp(user.lastSyncAt, t("syncNever"))}</td>
          <td className="py-2 text-sm">{stamp(user.lastSeenAt, t("syncNoReport"))}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
