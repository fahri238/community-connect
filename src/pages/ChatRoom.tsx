import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Hash, LogOut, Send, Trash2, UserMinus, VolumeX } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { messagesApi, modApi, roomsApi, usersApi } from "@/services/api";
import { EV, socket } from "@/socket/socket";
import type { MessageDoc, UserDoc } from "@/data/mockDb";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function ChatRoom() {
  const { roomId = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const room = roomsApi.get(roomId);

  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [members, setMembers] = useState<UserDoc[]>([]);
  const [draft, setDraft] = useState("");
  const [typingUsers, setTypingUsers] = useState<Record<string, number>>({});
  const scrollerRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);

  const isMod = user?.role === "admin" || user?.role === "moderator";
  const muted = user?.mutedUntil && user.mutedUntil > Date.now();

  const refresh = () => {
    setMessages(messagesApi.byRoom(roomId));
    setMembers(roomsApi.members(roomId));
  };

  useEffect(() => {
    if (!room || !user) return;
    roomsApi.join(roomId, user._id);
    socket.emit(EV.joinRoom, { roomId, userId: user._id, username: user.username });
    refresh();

    const offRecv = socket.on(EV.receiveMessage, (m: MessageDoc) => {
      if (m.roomId === roomId) setMessages((prev) => prev.some((x) => x._id === m._id) ? prev : [...prev, m]);
    });
    const offDel = socket.on(EV.messageDeleted, ({ messageId }: any) => {
      setMessages((prev) => prev.map((m) => m._id === messageId ? { ...m, deleted: true } : m));
    });
    const offJoined = socket.on(EV.userJoined, (p: any) => {
      if (p.roomId === roomId) setMembers(roomsApi.members(roomId));
    });
    const offLeft = socket.on(EV.userLeft, (p: any) => {
      if (p.roomId === roomId) setMembers(roomsApi.members(roomId));
    });
    const offTyping = socket.on(EV.typing, (p: any) => {
      if (p.roomId !== roomId || p.userId === user._id) return;
      setTypingUsers((t) => ({ ...t, [p.username]: Date.now() }));
    });
    const offStop = socket.on(EV.stopTyping, (p: any) => {
      if (p.roomId !== roomId) return;
      setTypingUsers((t) => { const c = { ...t }; delete c[p.username]; return c; });
    });
    const offKick = socket.on(EV.kickUser, (p: any) => {
      if (p.roomId === roomId && p.userId === user._id) {
        toast({ title: "You were removed", description: "A moderator removed you from this room.", variant: "destructive" });
        navigate("/dashboard");
      } else if (p.roomId === roomId) {
        setMembers(roomsApi.members(roomId));
      }
    });

    // Clear stale typing indicators every 2s.
    const interval = window.setInterval(() => {
      setTypingUsers((t) => {
        const now = Date.now();
        const next: Record<string, number> = {};
        for (const [k, v] of Object.entries(t)) if (now - v < 3000) next[k] = v;
        return next;
      });
    }, 1000);

    return () => {
      offRecv(); offDel(); offJoined(); offLeft(); offTyping(); offStop(); offKick();
      window.clearInterval(interval);
    };
  }, [roomId, user, room, navigate, toast]);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  if (!room) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="text-center">
          <p className="text-lg font-semibold">Room not found</p>
          <Button className="mt-3" onClick={() => navigate("/dashboard")}>Go back</Button>
        </div>
      </div>
    );
  }

  const onSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !draft.trim()) return;
    if (muted) {
      toast({ title: "You are muted", description: "You can't send messages right now.", variant: "destructive" });
      return;
    }
    const msg = messagesApi.send(roomId, user._id, draft.trim());
    socket.emit(EV.receiveMessage, msg);
    socket.emit(EV.stopTyping, { roomId, userId: user._id, username: user.username });
    setDraft("");
  };

  const onTyping = (v: string) => {
    setDraft(v);
    if (!user) return;
    socket.emit(EV.typing, { roomId, userId: user._id, username: user.username });
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => {
      socket.emit(EV.stopTyping, { roomId, userId: user._id, username: user.username });
    }, 1500);
  };

  const onDelete = (m: MessageDoc) => {
    if (!user || !isMod) return;
    messagesApi.remove(m._id);
    modApi.log(user._id, "delete_message", { targetUserId: m.senderId, roomId, reason: "Inappropriate content" });
    socket.emit(EV.messageDeleted, { messageId: m._id, roomId });
  };

  const onMute = (target: UserDoc) => {
    if (!user) return;
    usersApi.mute(target._id, 10);
    modApi.log(user._id, "mute", { targetUserId: target._id, roomId, reason: "10 minute mute" });
    socket.emit(EV.muteUser, { userId: target._id, roomId });
    toast({ title: "User muted", description: `${target.username} muted for 10 minutes.` });
  };

  const onKick = (target: UserDoc) => {
    if (!user) return;
    roomsApi.leave(roomId, target._id);
    modApi.log(user._id, "kick", { targetUserId: target._id, roomId, reason: "Kicked from room" });
    socket.emit(EV.kickUser, { userId: target._id, roomId });
    setMembers(roomsApi.members(roomId));
  };

  const onLeave = () => {
    if (!user) return;
    roomsApi.leave(roomId, user._id);
    socket.emit(EV.userLeft, { roomId, userId: user._id });
    navigate("/dashboard");
  };

  const onlineMembers = members.filter((m) => m.isOnline);
  const offlineMembers = members.filter((m) => !m.isOnline);
  const typingNames = Object.keys(typingUsers);

  return (
    <div className="flex h-screen flex-1">
      <section className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border bg-card/40 px-6 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <Hash className="h-5 w-5 text-muted-foreground" />
            <div>
              <h1 className="text-base font-semibold">{room.roomName}</h1>
              <p className="text-xs text-muted-foreground">{room.description}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onLeave}>
            <LogOut className="mr-1 h-4 w-4" /> Leave
          </Button>
        </header>

        <div ref={scrollerRef} className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {messages.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">No messages yet — be the first to say hi 👋</p>
          )}
          {messages.map((m) => {
            const sender = usersApi.get(m.senderId);
            const mine = m.senderId === user?._id;
            return (
              <div key={m._id} className={cn("group flex animate-fade-in items-start gap-3", mine && "flex-row-reverse")}>
                <Avatar name={sender?.username ?? "?"} size="sm" online={sender?.isOnline} />
                <div className={cn("max-w-[75%]", mine && "items-end text-right")}>
                  <div className={cn("flex items-center gap-2 text-xs", mine && "justify-end")}>
                    <span className="font-semibold">{sender?.username ?? "Unknown"}</span>
                    {sender && <RoleBadge role={sender.role} />}
                    <span className="text-muted-foreground">{formatTime(m.createdAt)}</span>
                  </div>
                  <div className={cn(
                    "mt-1 inline-block rounded-2xl px-4 py-2 text-sm shadow-sm",
                    m.deleted
                      ? "bg-muted italic text-muted-foreground"
                      : mine
                        ? "bg-gradient-primary text-primary-foreground rounded-tr-sm"
                        : "bg-card text-card-foreground rounded-tl-sm border border-border",
                  )}>
                    {m.deleted ? "[message deleted by moderator]" : m.message}
                  </div>
                </div>
                {isMod && !m.deleted && !mine && (
                  <button
                    onClick={() => onDelete(m)}
                    title="Delete message"
                    className="opacity-0 group-hover:opacity-100 transition-opacity self-center rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
          {typingNames.length > 0 && (
            <div className="flex items-center gap-2 px-2 text-xs text-muted-foreground">
              <span>{typingNames.join(", ")} typing</span>
              <span className="flex gap-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-pulse-dot" />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-pulse-dot" style={{ animationDelay: "0.2s" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-pulse-dot" style={{ animationDelay: "0.4s" }} />
              </span>
            </div>
          )}
        </div>

        <form onSubmit={onSend} className="flex items-center gap-2 border-t border-border bg-card/40 p-4 backdrop-blur">
          <Input
            value={draft}
            onChange={(e) => onTyping(e.target.value)}
            placeholder={muted ? "You are muted" : `Message #${room.roomName}`}
            disabled={!!muted}
            maxLength={500}
            className="flex-1 bg-input"
          />
          <Button type="submit" disabled={!draft.trim() || !!muted} className="bg-gradient-primary hover:opacity-90">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </section>

      <aside className="hidden w-64 shrink-0 flex-col border-l border-border bg-card/40 lg:flex">
        <div className="border-b border-border px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Members — {members.length}</p>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <MemberGroup label={`Online — ${onlineMembers.length}`} users={onlineMembers} isMod={isMod} currentId={user!._id} onMute={onMute} onKick={onKick} />
          <MemberGroup label={`Offline — ${offlineMembers.length}`} users={offlineMembers} isMod={isMod} currentId={user!._id} onMute={onMute} onKick={onKick} dimmed />
        </div>
      </aside>
    </div>
  );
}

function MemberGroup({ label, users, isMod, currentId, onMute, onKick, dimmed }: {
  label: string; users: UserDoc[]; isMod: boolean; currentId: string;
  onMute: (u: UserDoc) => void; onKick: (u: UserDoc) => void; dimmed?: boolean;
}) {
  if (users.length === 0) return null;
  return (
    <div>
      <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="space-y-0.5">
        {users.map((u) => (
          <div key={u._id} className={cn("group flex items-center gap-2 rounded-md p-1.5 hover:bg-muted/60", dimmed && "opacity-60")}>
            <Avatar name={u.username} size="sm" online={u.isOnline} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">{u.username}</p>
              <RoleBadge role={u.role} />
            </div>
            {isMod && u._id !== currentId && u.role !== "admin" && (
              <div className="opacity-0 group-hover:opacity-100 flex gap-0.5">
                <button onClick={() => onMute(u)} title="Mute 10 min" className="rounded p-1 hover:bg-warning/10 hover:text-warning">
                  <VolumeX className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => onKick(u)} title="Kick" className="rounded p-1 hover:bg-destructive/10 hover:text-destructive">
                  <UserMinus className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
