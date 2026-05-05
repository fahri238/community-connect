import { cn } from "@/lib/utils";

interface Props {
  name: string;
  online?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizes = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-16 w-16 text-xl",
};

export function Avatar({ name, online, size = "md", className }: Props) {
  const initial = name?.slice(0, 1).toUpperCase() ?? "?";
  return (
    <div className={cn("relative inline-flex shrink-0", className)}>
      <div className={cn(
        "flex items-center justify-center rounded-full bg-gradient-primary font-semibold text-primary-foreground shadow-glow",
        sizes[size],
      )}>
        {initial}
      </div>
      {online !== undefined && (
        <span className={cn(
          "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-background",
          online ? "bg-success" : "bg-muted-foreground",
        )} />
      )}
    </div>
  );
}
