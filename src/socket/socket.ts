// Mock Socket.IO client backed by BroadcastChannel for cross-tab realtime.
// API mirrors a real socket.io-client: socket.emit / socket.on / socket.off.

type Handler = (...args: any[]) => void;

const channel = new BroadcastChannel("chat-app-socket");
const handlers = new Map<string, Set<Handler>>();

channel.onmessage = (e) => {
  const { event, args } = e.data || {};
  if (!event) return;
  handlers.get(event)?.forEach((h) => h(...args));
};

export const socket = {
  emit(event: string, ...args: any[]) {
    // Broadcast to other tabs AND notify local listeners (BroadcastChannel skips sender).
    channel.postMessage({ event, args });
    handlers.get(event)?.forEach((h) => h(...args));
  },
  on(event: string, handler: Handler) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event)!.add(handler);
    return () => socket.off(event, handler);
  },
  off(event: string, handler: Handler) {
    handlers.get(event)?.delete(handler);
  },
};

// Standardized event names (matches the brief).
export const EV = {
  joinRoom: "join_room",
  leaveRoom: "leave_room",
  sendMessage: "send_message",
  typing: "typing",
  stopTyping: "stop_typing",
  receiveMessage: "receive_message",
  userJoined: "user_joined",
  userLeft: "user_left",
  messageDeleted: "message_deleted",
  muteUser: "mute_user",
  kickUser: "kick_user",
  banUser: "ban_user",
  reportMessage: "report_message",
  presence: "presence",
} as const;
