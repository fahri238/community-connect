import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Flag, Hash, LogOut, Search, Send, Trash2, UserMinus, VolumeX, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { messagesApi, modApi, reportsApi, roomsApi, usersApi } from "@/services/api";
import { EV, socket } from "@/socket/socket";
import type { MessageDoc, UserDoc, RoomDoc } from "@/data/mockDb";
import { Avatar } from "@/components/Avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function ChatRoom() {
  const { roomId = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [members, setMembers] = useState<UserDoc[]>([]);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [typingUsers, setTypingUsers] = useState<Record<string, number>>({});
  const [isMember, setIsMember] = useState(false);
  const [reportTarget, setReportTarget] = useState<MessageDoc | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [loading, setLoading] = useState(true);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);

  const isMod = user?.role === "admin" || user?.role === "moderator";
  const muted = !!(user?.roomMutes && user.roomMutes[roomId] && user.roomMutes[roomId] > Date.now());

  const refresh = async () => {
    try {
      const roomData = await roomsApi.get(roomId);
      if (roomData) {
        setRoom(roomData);
        const [msgs, mems] = await Promise.all([
          messagesApi.byRoom(roomId),
          roomsApi.members(roomId),
        ]);
        setMessages(msgs);
        setMembers(mems);
        if (user) {
          const memberStatus = await roomsApi.isMember(roomId, user._id);
          setIsMember(memberStatus);
        }
      } else {
        setRoom(null);
      }
    } catch (err) {
      console.error("ChatRoom refresh error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    refresh();

    const offRecv = socket.on(EV.receiveMessage, (m: MessageDoc) => {
      if (m.roomId === roomId) setMessages((prev) => prev.some((x) => x._id === m._id) ? prev : [...prev, m]);
    });
    const offDel = socket.on(EV.messageDeleted, ({ messageId }: any) => {
      setMessages((prev) => prev.map((m) => m._id === messageId ? { ...m, deleted: true } : m));
    });
    const offJoined = socket.on(EV.userJoined, async (p: any) => {
      if (p.roomId === roomId) {
        const mems = await roomsApi.members(roomId);
        setMembers(mems);
      }
    });
    const offLeft = socket.on(EV.userLeft, async (p: any) => {
      if (p.roomId === roomId) {
        const mems = await roomsApi.members(roomId);
        setMembers(mems);
      }
    });
    const offTyping = socket.on(EV.typing, (p: any) => {
      if (p.roomId !== roomId || p.userId === user._id) return;
      setTypingUsers((t) => ({ ...t, [p.username]: Date.now() }));
    });
    const offStop = socket.on(EV.stopTyping, (p: any) => {
      if (p.roomId !== roomId) return;
      setTypingUsers((t) => { const c = { ...t }; delete c[p.username]; return c; });
    });
    const offKick = socket.on(EV.kickUser, async (p: any) => {
      if (p.roomId === roomId && p.userId === user._id) {
        toast({ title: "You were removed", description: "A moderator removed you from this room.", variant: "destructive" });
        navigate("/dashboard");
      } else if (p.roomId === roomId) {
        const mems = await roomsApi.members(roomId);
        setMembers(mems);
      }
    });
    const offMute = socket.on(EV.muteUser, async (p: any) => {
      if (p.roomId !== roomId) return;
      const mems = await roomsApi.members(roomId);
      setMembers(mems);
      if (p.userId === user._id) {
        toast({
          title: p.unmute ? "You were unmuted" : "You were muted",
          description: p.unmute ? "You can chat again here." : "A moderator muted you in this room.",
          variant: p.unmute ? undefined : "destructive",
        });
        await refresh();
        // trigger auth refresh so muted state propagates
        window.dispatchEvent(new Event("auth:refresh"));
      }
    });

    const interval = window.setInterval(() => {
      setTypingUsers((t) => {
        const now = Date.now();
        const next: Record<string, number> = {};
        for (const [k, v] of Object.entries(t)) if (now - v < 3000) next[k] = v;
        return next;
      });
    }, 1000);

    return () => {
      offRecv(); offDel(); offJoined(); offLeft(); offTyping(); offStop(); offKick(); offMute();
      window.clearInterval(interval);
    };
  }, [roomId, user, navigate, toast]);

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const visibleMessages = useMemo(() => {
    if (!search.trim()) return messages;
    const s = search.toLowerCase();
    return messages.filter((m) => !m.deleted && m.message.toLowerCase().includes(s));
  }, [messages, search]);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-background min-h-screen">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading room...</p>
        </div>
      </div>
    );
  }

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

  const onJoin = async () => {
    if (!user) return;
    try {
      await roomsApi.join(roomId, user._id);
      socket.emit(EV.userJoined, { roomId, userId: user._id, username: user.username });
      setIsMember(true);
      const mems = await roomsApi.members(roomId);
      setMembers(mems);
      toast({ title: "Joined", description: `Welcome to #${room.roomName}` });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const onSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !draft.trim()) return;
    if (muted) {
      toast({ title: "You are muted", description: "You can't send messages right now.", variant: "destructive" });
      return;
    }
    try {
      const msg = await messagesApi.send(roomId, user._id, draft.trim());
      socket.emit(EV.receiveMessage, msg);
      socket.emit(EV.stopTyping, { roomId, userId: user._id, username: user.username });
      setDraft("");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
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

  const onDelete = async (m: MessageDoc) => {
    if (!user || !isMod) return;
    try {
      await messagesApi.remove(m._id);
      await modApi.log(user._id, "delete_message", { targetUserId: m.senderId, roomId, reason: "Inappropriate content" });
      socket.emit(EV.messageDeleted, { messageId: m._id, roomId });
    } catch (err: any) {
      toast({ title: "Error deleting message", description: err.message, variant: "destructive" });
    }
  };

  const onMute = async (target: UserDoc) => {
    if (!user) return;
    const alreadyMuted = !!(target.roomMutes && target.roomMutes[roomId] && target.roomMutes[roomId] > Date.now());
    try {
      if (alreadyMuted) {
        await usersApi.unmute(target._id, roomId);
        await modApi.log(user._id, "unmute", { targetUserId: target._id, roomId, reason: "Unmuted in this room" });
        socket.emit(EV.muteUser, { userId: target._id, roomId, unmute: true });
        toast({ title: "User unmuted", description: `${target.username} can chat again in this room.` });
      } else {
        await usersApi.mute(target._id, roomId, 10);
        await modApi.log(user._id, "mute", { targetUserId: target._id, roomId, reason: "10 minute mute in this room" });
        socket.emit(EV.muteUser, { userId: target._id, roomId });
        toast({ title: "User muted", description: `${target.username} muted for 10 min in this room.` });
      }
      const mems = await roomsApi.members(roomId);
      setMembers(mems);
    } catch (err: any) {
      toast({ title: "Action failed", description: err.message, variant: "destructive" });
    }
  };

  const onKick = async (target: UserDoc) => {
    if (!user) return;
    try {
      await roomsApi.leave(roomId, target._id);
      await modApi.log(user._id, "kick", { targetUserId: target._id, roomId, reason: "Kicked from room" });
      socket.emit(EV.kickUser, { userId: target._id, roomId });
      const mems = await roomsApi.members(roomId);
      setMembers(mems);
    } catch (err: any) {
      toast({ title: "Kick failed", description: err.message, variant: "destructive" });
    }
  };

  const onLeave = async () => {
    if (!user) return;
    try {
      await roomsApi.leave(roomId, user._id);
      socket.emit(EV.userLeft, { roomId, userId: user._id });
      navigate("/dashboard");
    } catch (err: any) {
      toast({ title: "Failed to leave", description: err.message, variant: "destructive" });
    }
  };

  const submitReport = async () => {
    if (!user || !reportTarget || !reportReason.trim()) return;
    try {
      await reportsApi.create(reportTarget._id, roomId, user._id, reportTarget.senderId, reportReason.trim());
      socket.emit(EV.reportMessage, { messageId: reportTarget._id, roomId });
      toast({ title: "Reported", description: "Moderators will review the message." });
      setReportTarget(null);
      setReportReason("");
    } catch (err: any) {
      toast({ title: "Report failed", description: err.message, variant: "destructive" });
    }
  };

  const onlineMembers = members.filter((m) => m.isOnline);
  const offlineMembers = members.filter((m) => !m.isOnline);
  const typingNames = Object.keys(typingUsers);

  return (
    <div className="flex h-screen flex-1">
      <section className="flex flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-card/40 px-6 py-3 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <Hash className="h-5 w-5 text-muted-foreground" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold">{room.roomName}</h1>
              <p className="truncate text-xs text-muted-foreground">{room.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search in room…"
                className="h-8 w-56 bg-input pl-7 text-sm"
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {isMember && (
              <Button variant="ghost" size="sm" onClick={onLeave}>
                <LogOut className="mr-1 h-4 w-4" /> Leave
              </Button>
            )}
          </div>
        </header>

        <div ref={scrollerRef} className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {visibleMessages.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {search ? "No messages match your search." : "No messages yet — be the first to say hi 👋"}
            </p>
          )}
          {visibleMessages.map((m) => {
            const sender = members.find((u) => u._id === m.senderId);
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
                {!m.deleted && !mine && (
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity self-center flex gap-1">
                    {isMod && (
                      <button
                        onClick={() => onDelete(m)}
                        title="Delete message"
                        className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      onClick={() => setReportTarget(m)}
                      title="Report message"
                      className="rounded-md p-1 text-muted-foreground hover:bg-warning/10 hover:text-warning"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                  </div>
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

        {isMember ? (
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
        ) : (
          <div className="flex items-center justify-between gap-3 border-t border-border bg-card/40 p-4 backdrop-blur">
            <p className="text-sm text-muted-foreground">Join <span className="font-semibold text-foreground">#{room.roomName}</span> to send messages.</p>
            <Button onClick={onJoin} className="bg-gradient-primary hover:opacity-90">Join room</Button>
          </div>
        )}
      </section>

      <aside className="hidden w-64 shrink-0 flex-col border-l border-border bg-card/40 lg:flex">
        <div className="border-b border-border px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Members — {members.length}</p>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <MemberGroup label={`Online — ${onlineMembers.length}`} users={onlineMembers} isMod={isMod} currentId={user!._id} roomId={roomId} onMute={onMute} onKick={onKick} />
          <MemberGroup label={`Offline — ${offlineMembers.length}`} users={offlineMembers} isMod={isMod} currentId={user!._id} roomId={roomId} onMute={onMute} onKick={onKick} dimmed />
        </div>
      </aside>

      <Dialog open={!!reportTarget} onOpenChange={(o) => { if (!o) { setReportTarget(null); setReportReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report message</DialogTitle>
          </DialogHeader>
          {reportTarget && (
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
              <p className="text-xs text-muted-foreground">{members.find((u) => u._id === reportTarget.senderId)?.username}</p>
              <p className="mt-1">{reportTarget.message}</p>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="reason">Reason</Label>
            <Input
              id="reason"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Spam, harassment, etc."
              maxLength={140}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button onClick={submitReport} disabled={!reportReason.trim()} className="bg-gradient-primary">Submit report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MemberGroup({ label, users, isMod, currentId, roomId, onMute, onKick, dimmed }: {
  label: string; users: UserDoc[]; isMod: boolean; currentId: string; roomId: string;
  onMute: (u: UserDoc) => void; onKick: (u: UserDoc) => void; dimmed?: boolean;
}) {
  if (users.length === 0) return null;
  const now = Date.now();
  return (
    <div>
      <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="space-y-0.5">
        {users.map((u) => {
          const mutedHere = !!(u.roomMutes && u.roomMutes[roomId] && u.roomMutes[roomId] > now);
          return (
            <div key={u._id} className={cn("group flex items-center gap-2 rounded-md p-1.5 hover:bg-muted/60", dimmed && "opacity-60")}>
              <Avatar name={u.username} size="sm" online={u.isOnline} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{u.username}</p>
                <div className="flex items-center gap-1.5">
                  <RoleBadge role={u.role} />
                  {mutedHere && <span className="text-[9px] font-semibold uppercase text-warning">Muted</span>}
                </div>
              </div>
              {isMod && u._id !== currentId && u.role !== "admin" && (
                <div className="opacity-0 group-hover:opacity-100 flex gap-0.5">
                  <button
                    onClick={() => onMute(u)}
                    title={mutedHere ? "Unmute in this room" : "Mute 10 min in this room"}
                    className={cn(
                      "rounded p-1",
                      mutedHere
                        ? "bg-warning/15 text-warning hover:bg-warning/25"
                        : "hover:bg-warning/10 hover:text-warning",
                    )}
                  >
                    <VolumeX className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => onKick(u)} title="Kick" className="rounded p-1 hover:bg-destructive/10 hover:text-destructive">
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
