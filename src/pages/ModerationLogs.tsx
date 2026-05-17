import { useEffect, useState } from "react";
import { modApi } from "@/services/api";
import { Avatar } from "@/components/Avatar";

export default function ModerationLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const data = await modApi.logs();
        setLogs(data);
      } catch (err) {
        console.error("Failed to load moderation logs:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, []);

  if (loading && logs.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center bg-gradient-surface min-h-screen">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading moderation logs...</p>
        </div>
      </div>
    );
  }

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
              return (
                <tr key={l._id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={l.moderatorName ?? "?"} size="sm" />
                      <span>{l.moderatorName ?? "—"}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-muted px-2 py-1 text-xs font-semibold uppercase">
                      {l.actionType.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3">{l.targetUsername ?? "—"}</td>
                  <td className="px-4 py-3">{l.roomName ? `#${l.roomName}` : "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{l.reason || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(l.createdAt).toLocaleString()}</td>
                </tr>
              );
            })}
            {logs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                  No moderation actions yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
