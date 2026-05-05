import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { modApi, usersApi } from "@/services/api";
import type { Role } from "@/data/mockDb";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Trash2 } from "lucide-react";

export default function ManageUsers() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const users = usersApi.list();
  if (!user) return null;

  const setRole = (id: string, role: Role) => {
    const target = usersApi.get(id);
    usersApi.setRole(id, role);
    modApi.log(user._id, role === "moderator" ? "appoint_mod" : role === "user" ? "remove_mod" : "appoint_mod", { targetUserId: id, reason: `Role → ${role}` });
    toast({ title: "Role updated", description: `${target?.username} is now ${role}` });
    refresh();
  };

  const remove = (id: string) => {
    if (id === user._id) return;
    if (!confirm("Delete this user permanently?")) return;
    usersApi.remove(id);
    refresh();
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <h1 className="mb-6 text-3xl font-bold">Manage users</h1>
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
            {users.map((u) => (
              <tr key={u._id} className="border-t border-border">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Avatar name={u.username} size="sm" online={u.isOnline} />
                    <span className="font-medium">{u.username}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                <td className="px-4 py-3">
                  <span className={u.isOnline ? "text-success" : "text-muted-foreground"}>
                    {u.isOnline ? "● Online" : "○ Offline"}
                  </span>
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
                    <Button variant="ghost" size="sm" onClick={() => remove(u._id)} disabled={u._id === user._id} className="text-destructive hover:bg-destructive/10">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
