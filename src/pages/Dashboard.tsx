import { Link } from "react-router-dom";
import { Hash, MessageCircle, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { messagesApi, roomsApi, usersApi } from "@/services/api";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";

export default function Dashboard() {
  const { user } = useAuth();
  if (!user) return null;
  const myRooms = roomsApi.forUser(user._id);
  const recent = messagesApi.recentForUser(user._id, 6);
  const online = usersApi.online();

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Dashboard</p>
          <h1 className="mt-1 text-3xl font-bold">Welcome back, {user.username} 👋</h1>
          <p className="mt-1 text-sm text-muted-foreground">Here's what's happening in your communities.</p>
        </div>
        <RoleBadge role={user.role} className="text-xs" />
      </header>

      <div className="grid gap-4 md:grid-cols-3 mb-8">
        <Stat icon={<Hash className="h-5 w-5" />} label="Joined rooms" value={myRooms.length} />
        <Stat icon={<Users className="h-5 w-5" />} label="Online users" value={online.length} />
        <Stat icon={<MessageCircle className="h-5 w-5" />} label="Recent messages" value={recent.length} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <h2 className="mb-4 text-lg font-semibold">Your channels</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {myRooms.map((r) => (
              <Link key={r._id} to={`/rooms/${r._id}`} className="group rounded-xl border border-border bg-background p-4 transition-all hover:border-primary/50 hover:shadow-glow">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-primary text-primary-foreground">
                    <Hash className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold group-hover:text-primary transition-colors">#{r.roomName}</p>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{r.description}</p>
                  </div>
                </div>
              </Link>
            ))}
            {myRooms.length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-muted-foreground">You haven't joined any rooms yet.</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <h2 className="mb-4 text-lg font-semibold">Online now</h2>
          <div className="space-y-3">
            {online.map((u) => (
              <div key={u._id} className="flex items-center gap-3">
                <Avatar name={u.username} size="sm" online />
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium">{u.username}</p>
                  <RoleBadge role={u.role} />
                </div>
              </div>
            ))}
            {online.length === 0 && <p className="text-sm text-muted-foreground">No one is online.</p>}
          </div>
        </section>

        <section className="lg:col-span-3 rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <h2 className="mb-4 text-lg font-semibold">Recent messages</h2>
          <div className="space-y-3">
            {recent.map((m) => {
              const sender = usersApi.get(m.senderId);
              const room = roomsApi.get(m.roomId);
              return (
                <Link key={m._id} to={`/rooms/${m.roomId}`} className="flex items-start gap-3 rounded-lg p-2 hover:bg-muted/60">
                  <Avatar name={sender?.username ?? "?"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">{sender?.username}</span> in <span className="text-primary">#{room?.roomName}</span>
                    </p>
                    <p className="truncate text-sm">{m.message}</p>
                  </div>
                </Link>
              );
            })}
            {recent.length === 0 && <p className="text-sm text-muted-foreground">No recent messages.</p>}
          </div>
        </section>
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
