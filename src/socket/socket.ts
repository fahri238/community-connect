import { io, Socket } from "socket.io-client";
import { auth } from "@/services/api";

type Handler = (...args: any[]) => void;

const SOCKET_URL = import.meta.env.VITE_WS_URL ?? "http://localhost:3001";

let clientSocket: Socket | null = null;
const handlers = new Map<string, Set<Handler>>();

export function getSocket(): Socket {
  if (clientSocket) return clientSocket;

  const token = auth.token();
  clientSocket = io(SOCKET_URL, {
    auth: { token },
    autoConnect: false,
  });

  // Re-register all existing handlers on the new clientSocket
  for (const [event, set] of handlers.entries()) {
    for (const h of set) {
      clientSocket.on(event, h);
    }
  }

  if (token) {
    clientSocket.connect();
  }

  return clientSocket;
}

// Reconnect/re-init socket when token changes (e.g. login/logout)
export function refreshSocket() {
  if (clientSocket) {
    clientSocket.disconnect();
    clientSocket = null;
  }
  getSocket();
}

// Watch for authentication events to automatically refresh socket
window.addEventListener("auth:refresh", () => {
  refreshSocket();
});

export const socket = {
  emit(event: string, ...args: any[]) {
    const s = getSocket();
    s.emit(event, ...args);
  },
  on(event: string, handler: Handler) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event)!.add(handler);

    const s = getSocket();
    s.on(event, handler);

    return () => socket.off(event, handler);
  },
  off(event: string, handler: Handler) {
    handlers.get(event)?.delete(handler);
    if (clientSocket) {
      clientSocket.off(event, handler);
    }
  },
};

// Standardized event names (matches the server and the mock)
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
