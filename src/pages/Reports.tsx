import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { messagesApi, modApi, reportsApi, roomsApi, usersApi } from "@/services/api";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { socket, EV } from "@/socket/socket";
import { useToast } from "@/hooks/use-toast";
import { Check, Flag, Trash2, X } from "lucide-react";

export default function Reports() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<"open" | "all">("open");
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  if (!user) return null;

  const reports = (tab === "open" ? reportsApi.open() : reportsApi.list());

  const deleteAndResolve = (rid: string, messageId: string, roomId: string, targetUserId: string) => {
    messagesApi.remove(messageId);
    modApi.log(user._id, "delete_message", { targetUserId, roomId, reason: "Resolved report" });
    socket.emit(EV.messageDeleted, { messageId, roomId });
    reportsApi.resolve(rid, user._id);
    modApi.log(user._id, "resolve_report", { targetUserId, roomId });
    toast({ title: "Report resolved", description: "Message deleted." });
    refresh();
  };

  const dismiss = (rid: string, targetUserId: string, roomId: string) => {
    reportsApi.resolve(rid, user._id, true);
    modApi.log(user._id, "dismiss_report", { targetUserId, roomId });
    refresh();
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Moderation</p>
          <h1 className="text-3xl font-bold flex items-center gap-2"><Flag className="h-7 w-7 text-warning" /> User reports</h1>
        </div>
        <div className="flex gap-2">
          <Button variant={tab === "open" ? "default" : "ghost"} size="sm" onClick={() => setTab("open")}>Open ({reportsApi.open().length})</Button>
          <Button variant={tab === "all" ? "default" : "ghost"} size="sm" onClick={() => setTab("all")}>All</Button>
        </div>
      </header>

      <div className="space-y-3">
        {reports.map((r) => {
          const reporter = usersApi.get(r.reportedBy);
          const target = usersApi.get(r.reportedUserId);
          const room = roomsApi.get(r.roomId);
          const message = messagesApi.get(r.messageId);
          return (
            <div key={r._id} className="rounded-2xl border border-border bg-card p-5 shadow-elegant">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <Avatar name={reporter?.username ?? "?"} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm">
                      <span className="font-semibold">{reporter?.username}</span>{" "}
                      reported <span className="font-semibold">{target?.username}</span>{" "}
                      in <Link to={`/rooms/${r.roomId}`} className="text-primary hover:underline">#{room?.roomName}</Link>
                    </p>
                    <p className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</p>
                    <p className="mt-2 text-sm"><span className="text-muted-foreground">Reason:</span> {r.reason}</p>
                    {message ? (
                      <div className="mt-3 rounded-lg border border-border bg-background p-3 text-sm">
                        {message.deleted ? <span className="italic text-muted-foreground">[message deleted]</span> : message.message}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs italic text-muted-foreground">Original message unavailable.</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    r.status === "open" ? "bg-warning/15 text-warning" :
                    r.status === "resolved" ? "bg-success/15 text-success" :
                    "bg-muted text-muted-foreground"
                  }`}>{r.status}</span>
                  {r.status === "open" && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => dismiss(r._id, r.reportedUserId, r.roomId)}>
                        <X className="h-4 w-4 mr-1" /> Dismiss
                      </Button>
                      {message && !message.deleted && (
                        <Button size="sm" onClick={() => deleteAndResolve(r._id, r.messageId, r.roomId, r.reportedUserId)} className="bg-destructive hover:bg-destructive/90">
                          <Trash2 className="h-4 w-4 mr-1" /> Delete msg
                        </Button>
                      )}
                      {(!message || message.deleted) && (
                        <Button size="sm" onClick={() => { reportsApi.resolve(r._id, user._id); modApi.log(user._id, "resolve_report", { targetUserId: r.reportedUserId, roomId: r.roomId }); refresh(); }}>
                          <Check className="h-4 w-4 mr-1" /> Mark resolved
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {reports.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border bg-card/50 py-16 text-center text-sm text-muted-foreground">
            No {tab === "open" ? "open" : ""} reports. Everything is calm.
          </p>
        )}
      </div>
    </div>
  );
}
