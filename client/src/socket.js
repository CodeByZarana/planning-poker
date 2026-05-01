import { io } from "socket.io-client";

// In dev: connect to local backend on port 3001
// In prod: connect to same origin (frontend and backend served together)
const SOCKET_URL = import.meta.env.DEV ? "http://localhost:3001" : "/";

export const socket = io(SOCKET_URL, {
  autoConnect: true,
});

if (import.meta.env.DEV) {
  window.socket = socket;
}