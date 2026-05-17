import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { modApi, usersApi } from "@/services/api";
import type { Role, UserDoc } from "@/data/mockDb";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Ban, Search, ShieldOff, Trash2 } from "lucide-react";
import { socket, EV } from "@/socket/socket";

export default function ManageUsers() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tick, setTick] = useState(0);
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = () => setTick((t) => t + 1);

  useEffect(() => {
    if (!user) return;
    const fetchUsers = async () => {
      try {
        const data = await usersApi.search(query);
        setUsers(data);
      } catch (err) {
        console.error("Failed to fetch users:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
  }, [query, tick, user]);

  if (!user) return null;

  const setRole = async (id: string, role: Role) => {
    try {
      const target = await usersApi.get(id);
      if (!target) return;
      const wasMod = target.role === "moderator";
      await usersApi.setRole(id, role);
      const action = role === "moderator" ? "appoint_mod" : wasMod ? "remove_mod" : "appoint_mod";
      await modApi.log(user._id, action, { targetUserId: id, reason: `Role → ${role}` });
      toast({ title: "Role updated", description: `${target.username} is now ${role}` });
      socket.emit("role_changed", { userId: id, newRole: role });
      refresh();
    } catch (err: any) {
      toast({ title: "Role update failed", description: err.message, variant: "destructive" });
    }
  };

  const remove = async (id: string) => {
    if (id === user._id) return;
    if (!confirm("Delete this user permanently?")) return;
    try {
      await usersApi.remove(id);
      toast({ title: "User removed", description: "Successfully deleted user." });
      refresh();
    } catch (err: any) {
      toast({ title: "Failed to remove user", description: err.message, variant: "destructive" });
    }
  };

  const toggleBan = async (id: string) => {
    try {
      const target = await usersApi.get(id);
      if (!target) return;
      const isBanned = !!(target.bannedUntil && target.bannedUntil > Date.now());
      if (isBanned) {
        await usersApi.unban(id);
        await modApi.log(user._id, "unban_user", { targetUserId: id, reason: "Suspension lifted" });
        toast({ title: "User unbanned", description: target.username });
        socket.emit(EV.banUser, { userId: id, unban: true });
      } else {
        const hoursStr = prompt("Suspend for how many hours?", "24");
        const hours = Number(hoursStr);
        if (!hours || hours <= 0) return;
        await usersApi.ban(id, hours);
        await modApi.log(user._id, "ban_user", { targetUserId: id, reason: `Suspended ${hours}h` });
        toast({ title: "User suspended", description: `${target.username} banned for ${hours}h`, variant: "destructive" });
        socket.emit(EV.banUser, { userId: id });
      }
      refresh();
    } catch (err: any) {
      toast({ title: "Ban toggle failed", description: err.message, variant: "destructive" });
    }
  };

  const mutedRoomCount = (u: { roomMutes?: Record<string, number> }) => {
    const now = Date.now();
    return Object.values(u.roomMutes ?? {}).filter((t) => t > now).length;
  };

  if (loading && users.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center bg-gradient-surface min-h-screen">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading users...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <header className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Manage users</h1>
        <div className="relative max-w-xs flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search users…" className="pl-9 bg-input" />
        </div>
      </header>

      <div className="rounded-2xl border border-border bg-card shadow-elegant overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">User</th>
              <th className="px-4 py-3 text-left">Email</th>
              <th className="px-4 py-3 text-left">Role</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isBanned = !!(u.bannedUntil && u.bannedUntil > Date.now());
              const mutedRooms = mutedRoomCount(u);
              return (
                <tr key={u._id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={u.username} size="sm" online={u.isOnline} />
                      <span className="font-medium">{u.username}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                  <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                  <td className="px-4 py-3 space-y-1">
                    <p className={u.isOnline ? "text-success" : "text-muted-foreground"}>
                      {u.isOnline ? "● Online" : "○ Offline"}
                    </p>
                    {isBanned && <p className="text-xs text-destructive">Banned · {new Date(u.bannedUntil!).toLocaleString()}</p>}
                    {mutedRooms > 0 && <p className="text-xs text-warning">Muted in {mutedRooms} room{mutedRooms > 1 ? "s" : ""}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <select
                        value={u.role}
                        onChange={(e) => setRole(u._id, e.target.value as Role)}
                        disabled={u._id === user._id}
                        className="rounded-md border border-border bg-input px-2 py-1 text-xs"
                      >
                        <option value="user">user</option>
                        <option value="moderator">moderator</option>
                        <option value="admin">admin</option>
                      </select>
                      <Button variant="ghost" size="sm" onClick={() => toggleBan(u._id)} disabled={u._id === user._id} title={isBanned ? "Unban" : "Suspend"} className={isBanned ? "text-success" : "text-warning"}>
                        {isBanned ? <ShieldOff className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(u._id)} disabled={u._id === user._id} className="text-destructive hover:bg-destructive/10">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {users.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">No users match your search.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
