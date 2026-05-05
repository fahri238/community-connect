import { useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { modApi, usersApi } from "@/services/api";
import type { Role } from "@/data/mockDb";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Ban, Search, ShieldOff, Trash2, VolumeX } from "lucide-react";

export default function ManageUsers() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setTick] = useState(0);
  const [query, setQuery] = useState("");
  const refresh = () => setTick((t) => t + 1);
  if (!user) return null;
  const users = useMemo(() => usersApi.search(query), [query]);

  const setRole = (id: string, role: Role) => {
    const target = usersApi.get(id);
    if (!target) return;
    const wasMod = target.role === "moderator";
    usersApi.setRole(id, role);
    const action = role === "moderator" ? "appoint_mod" : wasMod ? "remove_mod" : "appoint_mod";
    modApi.log(user._id, action, { targetUserId: id, reason: `Role → ${role}` });
    toast({ title: "Role updated", description: `${target.username} is now ${role}` });
    refresh();
  };

  const remove = (id: string) => {
    if (id === user._id) return;
    if (!confirm("Delete this user permanently?")) return;
    usersApi.remove(id);
    refresh();
  };

  const toggleBan = (id: string) => {
    const target = usersApi.get(id);
    if (!target) return;
    const isBanned = !!(target.bannedUntil && target.bannedUntil > Date.now());
    if (isBanned) {
      usersApi.unban(id);
      modApi.log(user._id, "unban_user", { targetUserId: id, reason: "Suspension lifted" });
      toast({ title: "User unbanned", description: target.username });
    } else {
      const hoursStr = prompt("Suspend for how many hours?", "24");
      const hours = Number(hoursStr);
      if (!hours || hours <= 0) return;
      usersApi.ban(id, hours);
      modApi.log(user._id, "ban_user", { targetUserId: id, reason: `Suspended ${hours}h` });
      toast({ title: "User suspended", description: `${target.username} banned for ${hours}h`, variant: "destructive" });
    }
    refresh();
  };

  const toggleMute = (id: string) => {
    const target = usersApi.get(id);
    if (!target) return;
    const isMuted = !!(target.mutedUntil && target.mutedUntil > Date.now());
    if (isMuted) {
      usersApi.unmute(id);
      modApi.log(user._id, "unmute", { targetUserId: id });
    } else {
      usersApi.mute(id, 30);
      modApi.log(user._id, "mute", { targetUserId: id, reason: "30 min mute" });
    }
    refresh();
  };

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
              const isMuted = !!(u.mutedUntil && u.mutedUntil > Date.now());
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
                    {isMuted && <p className="text-xs text-warning">Muted · {new Date(u.mutedUntil!).toLocaleTimeString()}</p>}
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
                      <Button variant="ghost" size="sm" onClick={() => toggleMute(u._id)} disabled={u._id === user._id} title={isMuted ? "Unmute" : "Mute 30 min"} className={isMuted ? "text-warning" : ""}>
                        <VolumeX className="h-4 w-4" />
                      </Button>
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
