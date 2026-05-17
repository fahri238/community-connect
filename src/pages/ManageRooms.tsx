import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { modApi, roomsApi } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pencil, Trash2, Hash } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { RoomDoc } from "@/data/mockDb";

export default function ManageRooms() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tick, setTick] = useState(0);
  const [rooms, setRooms] = useState<RoomDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const refresh = () => setTick((t) => t + 1);

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [editing, setEditing] = useState<RoomDoc | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  useEffect(() => {
    if (!user) return;
    const fetchRooms = async () => {
      try {
        const list = await roomsApi.list();
        setRooms(list);
      } catch (err) {
        console.error("Failed to load rooms:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchRooms();
  }, [tick, user]);

  if (!user) return null;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const generatedName = name.trim().toLowerCase().replace(/\s+/g, "-");
      const room = await roomsApi.create(generatedName, desc.trim(), user._id);
      await modApi.log(user._id, "create_room", { roomId: room._id, reason: `Created #${room.roomName}` });
      setName(""); setDesc("");
      toast({ title: "Room created", description: `#${room.roomName} is live.` });
      refresh();
    } catch (err: any) {
      toast({ title: "Failed to create room", description: err.message, variant: "destructive" });
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this room and all its messages from membership lists?")) return;
    try {
      await roomsApi.remove(id);
      await modApi.log(user._id, "delete_room", { roomId: id, reason: "Room deleted" });
      toast({ title: "Room deleted", description: "Successfully removed the room." });
      refresh();
    } catch (err: any) {
      toast({ title: "Failed to delete room", description: err.message, variant: "destructive" });
    }
  };

  const startEdit = (r: RoomDoc) => {
    setEditing(r);
    setEditName(r.roomName);
    setEditDesc(r.description);
  };

  const saveEdit = async () => {
    if (!editing || !editName.trim()) return;
    try {
      const newName = editName.trim().toLowerCase().replace(/\s+/g, "-");
      await roomsApi.update(editing._id, { roomName: newName, description: editDesc.trim() });
      await modApi.log(user._id, "edit_room", { roomId: editing._id, reason: `Renamed to #${newName}` });
      toast({ title: "Room updated", description: `#${newName}` });
      setEditing(null);
      refresh();
    } catch (err: any) {
      toast({ title: "Failed to update room", description: err.message, variant: "destructive" });
    }
  };

  if (loading && rooms.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center bg-gradient-surface min-h-screen">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading rooms...</p>
        </div>
      </div>
    );
  }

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
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => startEdit(r)} className="text-primary">
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => remove(r._id)} className="text-destructive hover:bg-destructive/10">
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit room</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="en">Room name</Label>
              <Input id="en" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={24} />
            </div>
            <div>
              <Label htmlFor="ed">Description</Label>
              <Input id="ed" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} maxLength={120} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={!editName.trim()} className="bg-gradient-primary">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
