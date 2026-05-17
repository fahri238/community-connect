import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Flag, Shield, ShieldCheck, MessageCircle } from "lucide-react";
import { messagesApi, modApi, reportsApi, roomsApi, usersApi } from "@/services/api";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";

export default function ModeratorDashboard() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [mutedUsers, setMutedUsers] = useState<any[]>([]);
  const [openReports, setOpenReports] = useState<any[]>([]);
  const [totalActionCount, setTotalActionCount] = useState(0);

  const now = Date.now();

  useEffect(() => {
    const loadData = async () => {
      try {
        const [allLogs, allRooms, allUsers, allReports] = await Promise.all([
          modApi.logs(),
          roomsApi.list(),
          usersApi.list(),
          reportsApi.open(),
        ]);

        setLogs(allLogs.slice(0, 8));
        setTotalActionCount(allLogs.length);
        setOpenReports(allReports);

        const activeMuted = allUsers.filter((u) =>
          Object.values(u.roomMutes ?? {}).some((t) => t > now)
        );
        setMutedUsers(activeMuted);

        // Fetch message count for each room concurrently
        const roomsWithCounts = await Promise.all(
          allRooms.map(async (r) => {
            try {
              const msgs = await messagesApi.byRoom(r._id);
              return { ...r, messageCount: msgs.length };
            } catch {
              return { ...r, messageCount: 0 };
            }
          })
        );
        setRooms(roomsWithCounts);
      } catch (err) {
        console.error("Failed to load moderator stats:", err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-gradient-surface min-h-screen">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading moderator dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Moderator</p>
        <h1 className="text-3xl font-bold">Moderation control center</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-4 mb-8">
        <Link to="/moderator/reports" className="rounded-2xl border border-border bg-card p-5 shadow-elegant hover:border-warning/60 transition">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Open reports</p>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning/15 text-warning"><Flag className="h-5 w-5" /></div>
          </div>
          <p className="mt-3 text-3xl font-bold">{openReports.length}</p>
        </Link>
        <Stat icon={<ShieldCheck className="h-5 w-5" />} label="Mod actions" value={totalActionCount} />
        <Stat icon={<MessageCircle className="h-5 w-5" />} label="Active rooms" value={rooms.length} />
        <Stat icon={<Shield className="h-5 w-5" />} label="Currently muted" value={mutedUsers.length} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent moderation logs</h2>
            <Link to="/moderator/logs" className="text-xs text-primary hover:underline">View all →</Link>
          </div>
          <div className="space-y-3">
            {logs.map((l) => {
              return (
                <div key={l._id} className="flex items-start gap-3 rounded-lg border border-border bg-background p-3">
                  <Avatar name={l.moderatorName ?? "?"} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm">
                      <span className="font-semibold">{l.moderatorName}</span>{" "}
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">{l.actionType.replace("_", " ")}</span>
                      {l.targetUsername && <> on <span className="font-semibold">{l.targetUsername}</span></>}
                    </p>
                    <p className="text-xs text-muted-foreground">{l.reason || "No reason"} · {new Date(l.createdAt).toLocaleString()}</p>
                  </div>
                </div>
              );
            })}
            {logs.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No moderation activity yet.</p>}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <h2 className="mb-4 text-lg font-semibold">Active rooms</h2>
          <div className="space-y-2">
            {rooms.map((r) => {
              return (
                <Link key={r._id} to={`/rooms/${r._id}`} className="flex items-center justify-between rounded-lg border border-border bg-background p-3 hover:border-primary/50">
                  <span className="font-medium">#{r.roomName}</span>
                  <span className="text-xs text-muted-foreground">{r.messageCount} messages</span>
                </Link>
              );
            })}
          </div>
        </section>

        {mutedUsers.length > 0 && (
          <section className="lg:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-elegant">
            <h2 className="mb-4 text-lg font-semibold">Currently muted users</h2>
            <div className="space-y-2">
              {mutedUsers.map((u) => (
                <div key={u._id} className="flex items-center gap-3 rounded-lg border border-border bg-background p-3">
                  <Avatar name={u.username} size="sm" online={u.isOnline} />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{u.username}</p>
                    <RoleBadge role={u.role} />
                  </div>
                  <p className="text-xs text-muted-foreground">In {Object.values(u.roomMutes ?? {}).filter((t) => t > now).length} room(s)</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-elegant">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</div>
      </div>
      <p className="mt-3 text-3xl font-bold">{value}</p>
    </div>
  );
}
