import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Hash, MessageCircle, Plus, Search, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { messagesApi, roomsApi, usersApi } from "@/services/api";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { socket, EV } from "@/socket/socket";
import { useToast } from "@/hooks/use-toast";
import type { RoomDoc, MessageDoc, UserDoc } from "@/data/mockDb";

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [myRooms, setMyRooms] = useState<RoomDoc[]>([]);
  const [available, setAvailable] = useState<RoomDoc[]>([]);
  const [recent, setRecent] = useState<MessageDoc[]>([]);
  const [online, setOnline] = useState<UserDoc[]>([]);

  const refresh = async () => {
    if (!user) return;
    try {
      const [roomsForUser, availRooms, recentMsgs, onlineUsers] = await Promise.all([
        roomsApi.forUser(user._id),
        roomsApi.available(user._id),
        messagesApi.recentForUser(user._id, 6),
        usersApi.online(),
      ]);
      setMyRooms(roomsForUser);
      setAvailable(availRooms);
      setRecent(recentMsgs);
      setOnline(onlineUsers);
    } catch (err) {
      console.error("Dashboard refresh error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    refresh();

    // Listen to real-time events to update the dashboard dynamically
    const offJoin = socket.on(EV.userJoined, refresh);
    const offLeft = socket.on(EV.userLeft, refresh);
    const offPresence = socket.on(EV.presence, refresh);
    const offMsg = socket.on(EV.receiveMessage, refresh);

    return () => {
      offJoin();
      offLeft();
      offPresence();
      offMsg();
    };
  }, [user]);

  const filteredMine = useMemo(
    () => myRooms.filter((r) => r.roomName.toLowerCase().includes(query.toLowerCase()) || r.description.toLowerCase().includes(query.toLowerCase())),
    [myRooms, query],
  );
  const filteredAvail = useMemo(
    () => available.filter((r) => r.roomName.toLowerCase().includes(query.toLowerCase()) || r.description.toLowerCase().includes(query.toLowerCase())),
    [available, query],
  );

  if (!user) return null;

  const onJoin = async (roomId: string, name: string) => {
    try {
      await roomsApi.join(roomId, user._id);
      socket.emit(EV.userJoined, { roomId, userId: user._id, username: user.username });
      toast({ title: "Joined", description: `Welcome to #${name}` });
      await refresh();
      navigate(`/rooms/${roomId}`);
    } catch (err: any) {
      toast({ title: "Error joining room", description: err.message, variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-gradient-surface min-h-screen">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <header className="mb-8 flex items-center justify-between gap-4">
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

      <div className="mb-6 relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search rooms…" className="pl-9 bg-input" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <h2 className="mb-4 text-lg font-semibold">Your channels</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredMine.map((r) => (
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
            {filteredMine.length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-muted-foreground">No matching joined rooms.</p>
            )}
          </div>

          <h2 className="mt-8 mb-4 text-lg font-semibold">Discover rooms</h2>
          <div className="space-y-2">
            {filteredAvail.map((r) => (
              <div key={r._id} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Hash className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">#{r.roomName}</p>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{r.description || "No description"}</p>
                </div>
                <Button size="sm" onClick={() => onJoin(r._id, r.roomName)} className="bg-gradient-primary">
                  <Plus className="h-3.5 w-3.5 mr-1" /> Join
                </Button>
              </div>
            ))}
            {filteredAvail.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">You've joined every room. Nice!</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 shadow-elegant h-fit">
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
            {recent.map((m: any) => {
              return (
                <Link key={m._id} to={`/rooms/${m.roomId}`} className="flex items-start gap-3 rounded-lg p-2 hover:bg-muted/60">
                  <Avatar name={m.senderName ?? "?"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">{m.senderName ?? "Unknown"}</span> in <span className="text-primary">#{m.roomName ?? "room"}</span>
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
