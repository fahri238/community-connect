import { cn } from "@/lib/utils";
import type { Role } from "@/data/mockDb";
import { Crown, Shield, User } from "lucide-react";

const styles: Record<Role, string> = {
  admin: "bg-warning/15 text-warning border-warning/30",
  moderator: "bg-primary/15 text-primary border-primary/30",
  user: "bg-muted text-muted-foreground border-border",
};

const icons: Record<Role, typeof Crown> = {
  admin: Crown,
  moderator: Shield,
  user: User,
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const Icon = icons[role];
  return (
    <span className={cn(
      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
      styles[role],
      className,
    )}>
      <Icon className="h-3 w-3" />
      {role}
    </span>
  );
}
