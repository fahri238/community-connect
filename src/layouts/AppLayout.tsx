import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Hash, LayoutDashboard, LogOut, Search, Settings, Shield, ShieldCheck, Users, UserCircle, Crown, MessageSquare, Flag } from "lucide-react";
import { Input } from "@/components/ui/input";
import { reportsApi, roomsApi } from "@/services/api";
import { useAuth } from "@/context/AuthContext";
import { useEffect, useState } from "react";
import { socket, EV } from "@/socket/socket";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import type { RoomDoc } from "@/data/mockDb";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [rooms, setRooms] = useState<RoomDoc[]>([]);
  const [openReportsCount, setOpenReportsCount] = useState<number>(0);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!user) return;

    const refresh = async () => {
      try {
        const list = await roomsApi.list();
        setRooms(list);
      } catch (err) {
        console.error("Failed to load rooms:", err);
      }

      if (user.role === "moderator" || user.role === "admin") {
        try {
          const list = await reportsApi.open();
          setOpenReportsCount(list.length);
        } catch (err) {
          console.error("Failed to load reports count:", err);
        }
      }
    };

    refresh();
    const offJoin = socket.on(EV.userJoined, refresh);
    const offLeft = socket.on(EV.userLeft, refresh);
    const offReport = socket.on(EV.reportMessage, refresh);

    return () => {
      offJoin();
      offLeft();
      offReport();
    };
  }, [user]);

  const filteredRooms = rooms.filter((r) => r.roomName.toLowerCase().includes(query.toLowerCase()));

  if (!user) return null;

  const onLogout = () => { logout(); navigate("/login"); };

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Rooms sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-sidebar-border">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
            <MessageSquare className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <p className="text-sm font-semibold text-sidebar-accent-foreground">Hubchat</p>
            <p className="text-[10px] uppercase tracking-wider text-sidebar-foreground">Realtime community</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" active={pathname === "/dashboard"} />

          <p className="mt-5 mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/70">Channels</p>
          <div className="relative mb-2 px-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sidebar-foreground/60" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rooms"
              className="h-8 pl-8 bg-sidebar-accent/40 border-sidebar-border text-sm"
            />
          </div>
          <div className="space-y-0.5">
            {filteredRooms.map((r) => (
              <NavLink
                key={r._id}
                to={`/rooms/${r._id}`}
                className={({ isActive }) => cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                <Hash className="h-4 w-4 opacity-70" />
                <span className="truncate">{r.roomName}</span>
              </NavLink>
            ))}
            {filteredRooms.length === 0 && (
              <p className="px-3 py-2 text-xs text-sidebar-foreground/60">No matches.</p>
            )}
          </div>

          {(user.role === "moderator" || user.role === "admin") && (
            <>
              <p className="mt-5 mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/70">Moderation</p>
              <NavItem to="/moderator" icon={Shield} label="Mod dashboard" active={pathname === "/moderator"} />
              <NavItem to="/moderator/reports" icon={Flag} label="Reports" active={pathname.startsWith("/moderator/reports")} badge={openReportsCount} />
              <NavItem to="/moderator/logs" icon={ShieldCheck} label="Activity logs" active={pathname.startsWith("/moderator/logs")} />
            </>
          )}

          {user.role === "admin" && (
            <>
              <p className="mt-5 mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/70">Admin</p>
              <NavItem to="/admin" icon={Crown} label="Admin dashboard" active={pathname === "/admin"} />
              <NavItem to="/admin/users" icon={Users} label="Manage users" active={pathname.startsWith("/admin/users")} />
              <NavItem to="/admin/rooms" icon={Settings} label="Manage rooms" active={pathname.startsWith("/admin/rooms")} />
            </>
          )}
        </nav>

        <div className="border-t border-sidebar-border p-3">
          <NavLink to="/profile" className="flex items-center gap-3 rounded-md p-2 hover:bg-sidebar-accent/60">
            <Avatar name={user.username} online size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-sidebar-accent-foreground">{user.username}</p>
              <RoleBadge role={user.role} />
            </div>
            <UserCircle className="h-4 w-4 text-sidebar-foreground" />
          </NavLink>
          <button
            onClick={onLogout}
            className="mt-2 flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </aside>

      <main className="flex min-h-screen w-full flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}

function NavItem({ to, icon: Icon, label, active, badge }: { to: string; icon: any; label: string; active: boolean; badge?: number }) {
  return (
    <NavLink
      to={to}
      className={cn(
        "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="flex-1">{label}</span>
      {!!badge && badge > 0 && (
        <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-semibold text-destructive-foreground">{badge}</span>
      )}
    </NavLink>
  );
}
