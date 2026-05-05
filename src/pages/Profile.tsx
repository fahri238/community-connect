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
  const [email, setEmail] = useState(user?.email ?? "");
  if (!user) return null;

  const onSave = () => {
    usersApi.update(user._id, { username: username.trim(), email: email.trim() });
    refresh();
    toast({ title: "Profile updated" });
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
            <Label htmlFor="e">Email</Label>
            <Input id="e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button onClick={onSave} className="bg-gradient-primary hover:opacity-90">Save changes</Button>
        </div>
      </div>
    </div>
  );
}
