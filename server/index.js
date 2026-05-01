import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import { buildDeck } from "./decks.js";

import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = process.env.NODE_ENV !== "production";

const app = express();
if (isDev) {
  app.use(cors());
}

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

// Serve the built React app in production
if (!isDev) {
  const clientDistPath = path.join(__dirname, "..", "client", "dist");
  app.use(express.static(clientDistPath));

  // Catch-all: any non-API route returns index.html so React Router works
  app.get(/^(?!\/socket\.io).*/, (req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: isDev
    ? { origin: "http://localhost:5173", methods: ["GET", "POST"] }
    : {}, // In prod, frontend is same-origin → no CORS needed
});

// ---------- Room store (in-memory) ----------
// Map<roomId, Room>
const rooms = new Map();

function generateRoomId() {
  // 6-char alphanumeric, easy to share verbally
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
  let id = "";
  for (let i = 0; i < 6; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

function createRoom(hostSocketId, hostName, deckConfig) {
  let id;
  do {
    id = generateRoomId();
  } while (rooms.has(id));

  const deck = buildDeck(deckConfig);

  const room = {
    id,
    story: "",
    revealed: false,
    hostId: hostSocketId,
    deckConfig: deckConfig ?? { type: "fibonacci", max: 13 },
    deck, // the actual array of cards, e.g. ["1","2","3","5","8","13","?"]
    players: [
      {
        id: hostSocketId,
        name: hostName,
        vote: null,
      },
    ],
  };
  rooms.set(id, room);
  return room;
}

// Strip votes from the room before sending to clients (unless revealed)
function sanitizeRoom(room) {
  return {
    ...room,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      isHost: p.id === room.hostId,
      vote: room.revealed ? p.vote : null,
      hasVoted: p.vote !== null,
    })),
  };
}

// ---------- Socket handlers ----------
io.on("connection", (socket) => {
  console.log(`✅ Connected: ${socket.id}`);

  // Create a new room
  socket.on("room:create", ({ name, deckConfig }, callback) => {
  if (!name || typeof name !== "string") {
    return callback({ error: "Name is required" });
  }
  const room = createRoom(socket.id, name.trim(), deckConfig);
  socket.join(room.id);
  console.log(`🏠 Room created: ${room.id} by ${name} (${room.deck.join(",")})`);
  callback({ room: sanitizeRoom(room) });
});

  // Join an existing room
  socket.on("room:join", ({ roomId, name }, callback) => {
    if (!name || typeof name !== "string") {
      return callback({ error: "Name is required" });
    }
    const room = rooms.get(roomId);
    if (!room) {
      return callback({ error: "Room not found" });
    }

    room.players.push({
      id: socket.id,
      name: name.trim(),
      vote: null,
    });
    socket.join(roomId);
    console.log(`👤 ${name} joined room ${roomId}`);

    // Tell everyone (including the joiner) about the updated room
    io.to(roomId).emit("room:updated", sanitizeRoom(room));
    callback({ room: sanitizeRoom(room) });
  });
  // Cast or change a vote
  socket.on("vote:cast", ({ roomId, value }, callback) => {
  const room = rooms.get(roomId);
  if (!room) return callback?.({ error: "Room not found" });

  const player = room.players.find((p) => p.id === socket.id);
  if (!player) return callback?.({ error: "You're not in this room" });

  if (value !== null && !room.deck.includes(value)) {
    return callback?.({ error: "Invalid card value" });
  }

  player.vote = value;
  io.to(roomId).emit("room:updated", sanitizeRoom(room));
  callback?.({ ok: true });
});

  // Anyone can reveal
  socket.on("votes:reveal", ({ roomId }, callback) => {
    const room = rooms.get(roomId);
    if (!room) return callback?.({ error: "Room not found" });
    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return callback?.({ error: "You're not in this room" });

    room.revealed = true;
    io.to(roomId).emit("room:updated", sanitizeRoom(room));
    callback?.({ ok: true });
  });

  // Host-only reset — clears votes, keeps story (revote on same story)
  socket.on("votes:reset", ({ roomId }, callback) => {
    const room = rooms.get(roomId);
    if (!room) return callback?.({ error: "Room not found" });
    if (room.hostId !== socket.id) {
      return callback?.({ error: "Only the host can reset" });
    }

    room.revealed = false;
    room.players.forEach((p) => (p.vote = null));
    io.to(roomId).emit("room:updated", sanitizeRoom(room));
    callback?.({ ok: true });
  });

  // Host-only — clear votes AND story, ready for the next story
  socket.on("story:next", ({ roomId }, callback) => {
    const room = rooms.get(roomId);
    if (!room) return callback?.({ error: "Room not found" });
    if (room.hostId !== socket.id) {
      return callback?.({ error: "Only the host can move on" });
    }

    room.revealed = false;
    room.story = "";
    room.players.forEach((p) => (p.vote = null));
    io.to(roomId).emit("room:updated", sanitizeRoom(room));
    callback?.({ ok: true });
  });

  // Host edits the story
  socket.on("story:set", ({ roomId, story }, callback) => {
    const room = rooms.get(roomId);
    if (!room) return callback?.({ error: "Room not found" });
    if (room.hostId !== socket.id) {
      return callback?.({ error: "Only the host can edit the story" });
    }
    room.story = String(story ?? "").slice(0, 500); // trim runaway input
    io.to(roomId).emit("room:updated", sanitizeRoom(room));
    callback?.({ ok: true });
  });

  // Rejoin after refresh — same room, same name, new socket ID
  socket.on("room:rejoin", ({ roomId, name }, callback) => {
    if (!name || typeof name !== "string") {
      return callback({ error: "Name is required" });
    }
    const room = rooms.get(roomId);
    if (!room) return callback({ error: "Room not found" });

    // Add as a new player (their old socket entry was already removed on disconnect)
    room.players.push({
      id: socket.id,
      name: name.trim(),
      vote: null,
    });
    socket.join(roomId);

    // If the room currently has no host (everyone left and came back), promote
    if (!room.players.some((p) => p.id === room.hostId)) {
      room.hostId = socket.id;
    }

    console.log(`🔄 ${name} rejoined ${roomId}`);
    io.to(roomId).emit("room:updated", sanitizeRoom(room));
    callback({ room: sanitizeRoom(room) });
  });


  // Cleanup on disconnect — remove player from any room they were in
  socket.on("disconnect", () => {
    console.log(`❌ Disconnected: ${socket.id}`);
    for (const [roomId, room] of rooms.entries()) {
      const playerIndex = room.players.findIndex((p) => p.id === socket.id);
      if (playerIndex === -1) continue;

      room.players.splice(playerIndex, 1);

      if (room.players.length === 0) {
        rooms.delete(roomId);
        console.log(`🗑️  Room ${roomId} deleted (empty)`);
      } else {
        // If the host left, promote the next player
        if (room.hostId === socket.id) {
          room.hostId = room.players[0].id;
          console.log(`👑 New host in ${roomId}: ${room.players[0].name}`);
        }
        io.to(roomId).emit("room:updated", sanitizeRoom(room));
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});