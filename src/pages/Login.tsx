import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { MessageSquare } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate("/dashboard");
    } catch (err: any) {
      toast({ title: "Login failed", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const quick = (e: string, p: string) => { setEmail(e); setPassword(p); };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-surface px-4">
      <div className="w-full max-w-md">
        <header className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-primary shadow-glow">
            <MessageSquare className="h-7 w-7 text-primary-foreground" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in to your community workspace.</p>
        </header>

        <form onSubmit={onSubmit} className="rounded-2xl border border-border bg-card p-6 shadow-elegant space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@chat.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <Button type="submit" disabled={submitting} className="w-full bg-gradient-primary hover:opacity-90">
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            New here? <Link to="/register" className="text-primary hover:underline">Create an account</Link>
          </p>
        </form>

        <div className="mt-5 rounded-xl border border-dashed border-border bg-card/50 p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Demo accounts</p>
          <div className="grid gap-2 text-xs">
            <button type="button" onClick={() => quick("admin@chat.com", "admin123")} className="flex justify-between rounded-md px-2 py-1 hover:bg-muted">
              <span>👑 Admin</span><span className="text-muted-foreground">admin@chat.com / admin123</span>
            </button>
            <button type="button" onClick={() => quick("mod@chat.com", "mod123")} className="flex justify-between rounded-md px-2 py-1 hover:bg-muted">
              <span>🛡️ Moderator</span><span className="text-muted-foreground">mod@chat.com / mod123</span>
            </button>
            <button type="button" onClick={() => quick("user@chat.com", "user123")} className="flex justify-between rounded-md px-2 py-1 hover:bg-muted">
              <span>👤 User</span><span className="text-muted-foreground">user@chat.com / user123</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
