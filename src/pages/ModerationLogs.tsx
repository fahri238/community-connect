import { modApi, roomsApi, usersApi } from "@/services/api";
import { Avatar } from "@/components/Avatar";

export default function ModerationLogs() {
  const logs = modApi.logs();
  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <h1 className="mb-6 text-3xl font-bold">Moderation logs</h1>
      <div className="rounded-2xl border border-border bg-card shadow-elegant overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">Moderator</th>
              <th className="px-4 py-3 text-left">Action</th>
              <th className="px-4 py-3 text-left">Target</th>
              <th className="px-4 py-3 text-left">Room</th>
              <th className="px-4 py-3 text-left">Reason</th>
              <th className="px-4 py-3 text-left">When</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => {
              const mod = usersApi.get(l.moderatorId);
              const target = l.targetUserId ? usersApi.get(l.targetUserId) : null;
              const room = l.roomId ? roomsApi.get(l.roomId) : null;
              return (
                <tr key={l._id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={mod?.username ?? "?"} size="sm" />
                      <span>{mod?.username ?? "—"}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3"><span className="rounded bg-muted px-2 py-1 text-xs font-semibold uppercase">{l.actionType.replace("_", " ")}</span></td>
                  <td className="px-4 py-3">{target?.username ?? "—"}</td>
                  <td className="px-4 py-3">{room ? `#${room.roomName}` : "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{l.reason || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(l.createdAt).toLocaleString()}</td>
                </tr>
              );
            })}
            {logs.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">No moderation actions yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
