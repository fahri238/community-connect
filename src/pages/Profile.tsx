import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { usersApi } from "@/services/api";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

export default function Profile() {
  const { user, refresh } = useAuth();
  const { toast } = useToast();
  const [username, setUsername] = useState(user?.username ?? "");
  const [email] = useState(user?.email ?? "");

  if (!user) return null;

  const onSave = async () => {
    if (!username.trim()) return;
    try {
      await usersApi.update(user._id, { username: username.trim() });
      await refresh();
      toast({ title: "Profile updated" });
    } catch (err: any) {
      toast({ title: "Failed to update profile", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <h1 className="mb-6 text-3xl font-bold">Your profile</h1>
      <div className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-elegant">
        <div className="flex items-center gap-4">
          <Avatar name={user.username} size="lg" online />
          <div>
            <p className="text-lg font-semibold">{user.username}</p>
            <p className="text-sm text-muted-foreground">{user.email}</p>
            <RoleBadge role={user.role} className="mt-1" />
          </div>
        </div>
        <div className="mt-6 space-y-4">
          <div>
            <Label htmlFor="u">Username</Label>
            <Input id="u" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={24} />
          </div>
          <div>
            <Label htmlFor="e">Email Address</Label>
            <Input id="e" type="email" value={email} disabled className="bg-muted text-muted-foreground cursor-not-allowed" />
            <p className="text-[11px] text-muted-foreground mt-1">Email address cannot be changed.</p>
          </div>
          <Button onClick={onSave} className="bg-gradient-primary hover:opacity-90">Save changes</Button>
        </div>
      </div>
    </div>
  );
}
