import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Crown, Hash, MessageCircle, Users } from "lucide-react";
import { messagesApi, roomsApi, usersApi } from "@/services/api";

export default function AdminDashboard() {
  const [usersCount, setUsersCount] = useState(0);
  const [roomsCount, setRoomsCount] = useState(0);
  const [totalMsgs, setTotalMsgs] = useState(0);
  const [adminCount, setAdminCount] = useState(0);
  const [modCount, setModCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const [usersList, roomsList, totalResult] = await Promise.all([
          usersApi.list(),
          roomsApi.list(),
          messagesApi.total(),
        ]);
        setUsersCount(usersList.length);
        setRoomsCount(roomsList.length);
        setTotalMsgs(totalResult);
        setAdminCount(usersList.filter((u) => u.role === "admin").length);
        setModCount(usersList.filter((u) => u.role === "moderator").length);
      } catch (err) {
        console.error("Failed to load admin stats:", err);
      } finally {
        setLoading(false);
      }
    };
    loadStats();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-gradient-surface min-h-screen">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading overview...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Admin</p>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Crown className="h-7 w-7 text-warning" /> Admin overview
        </h1>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <Stat icon={<Users />} label="Total users" value={usersCount} />
        <Stat icon={<Hash />} label="Total rooms" value={roomsCount} />
        <Stat icon={<MessageCircle />} label="Total messages" value={totalMsgs} />
        <Stat icon={<Crown />} label="Admins / mods" value={`${adminCount} / ${modCount}`} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Link to="/admin/users" className="group rounded-2xl border border-border bg-card p-6 shadow-elegant hover:border-primary/50 hover:shadow-glow transition">
          <Users className="h-6 w-6 text-primary mb-3" />
          <h2 className="text-lg font-semibold group-hover:text-primary">Manage users</h2>
          <p className="mt-1 text-sm text-muted-foreground">Change roles, appoint moderators or remove accounts.</p>
        </Link>
        <Link to="/admin/rooms" className="group rounded-2xl border border-border bg-card p-6 shadow-elegant hover:border-primary/50 hover:shadow-glow transition">
          <Hash className="h-6 w-6 text-primary mb-3" />
          <h2 className="text-lg font-semibold group-hover:text-primary">Manage rooms</h2>
          <p className="mt-1 text-sm text-muted-foreground">Create new channels or delete existing ones.</p>
        </Link>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-elegant">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary [&>svg]:h-5 [&>svg]:w-5">{icon}</div>
      </div>
      <p className="mt-3 text-3xl font-bold">{value}</p>
    </div>
  );
}
