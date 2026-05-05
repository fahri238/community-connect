import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { modApi, roomsApi } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trash2, Hash } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function ManageRooms() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  if (!user) return null;
  const rooms = roomsApi.list();

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const room = roomsApi.create(name.trim().toLowerCase().replace(/\s+/g, "-"), desc.trim(), user._id);
    modApi.log(user._id, "create_room", { roomId: room._id, reason: `Created #${room.roomName}` });
    setName(""); setDesc("");
    toast({ title: "Room created", description: `#${room.roomName} is live.` });
    refresh();
  };

  const remove = (id: string) => {
    if (!confirm("Delete this room and all its messages from membership lists?")) return;
    roomsApi.remove(id);
    modApi.log(user._id, "delete_room", { roomId: id, reason: "Room deleted" });
    refresh();
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-gradient-surface">
      <h1 className="mb-6 text-3xl font-bold">Manage rooms</h1>

      <form onSubmit={create} className="mb-6 grid gap-3 rounded-2xl border border-border bg-card p-6 shadow-elegant md:grid-cols-[1fr_2fr_auto] md:items-end">
        <div>
          <Label htmlFor="n">Room name</Label>
          <Input id="n" value={name} onChange={(e) => setName(e.target.value)} placeholder="design" maxLength={24} />
        </div>
        <div>
          <Label htmlFor="d">Description</Label>
          <Input id="d" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Talk about UI/UX" maxLength={120} />
        </div>
        <Button type="submit" className="bg-gradient-primary hover:opacity-90">Create room</Button>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {rooms.map((r) => (
          <div key={r._id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 shadow-elegant">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-primary text-primary-foreground"><Hash className="h-5 w-5" /></div>
              <div className="min-w-0">
                <p className="font-semibold">#{r.roomName}</p>
                <p className="truncate text-xs text-muted-foreground">{r.description || "No description"}</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => remove(r._id)} className="text-destructive hover:bg-destructive/10">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
