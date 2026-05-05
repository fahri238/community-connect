import { Link } from "react-router-dom";
import { Crown, Hash, MessageCircle, Users } from "lucide-react";
import { messagesApi, roomsApi, usersApi } from "@/services/api";

export default function AdminDashboard() {
  const users = usersApi.list();
  const rooms = roomsApi.list();
  const totalMsgs = messagesApi.total();
  const admins = users.filter((u) => u.role === "admin").length;
  const mods = users.filter((u) => u.role === "moderator").length;

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Admin</p>
        <h1 className="text-3xl font-bold flex items-center gap-2"><Crown className="h-7 w-7 text-warning" /> Admin overview</h1>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <Stat icon={<Users />} label="Total users" value={users.length} />
        <Stat icon={<Hash />} label="Total rooms" value={rooms.length} />
        <Stat icon={<MessageCircle />} label="Total messages" value={totalMsgs} />
        <Stat icon={<Crown />} label="Admins / mods" value={`${admins} / ${mods}`} />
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
