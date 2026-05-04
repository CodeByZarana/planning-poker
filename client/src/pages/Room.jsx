import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate, Link } from "react-router-dom";
import { socket } from "../socket";
import { computeStats } from "../lib/stats";


export default function Room() {
  const { roomId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [room, setRoom] = useState(location.state?.room ?? null);
  const [error, setError] = useState("");
  const [storyDraft, setStoryDraft] = useState("");

  // Figure out who I am in this room (by socket ID)
  const me = room?.players.find((p) => p.id === socket.id);
  const isHost = me?.isHost ?? false;

  // ───────── Subscribe to updates + handle rejoin on refresh ─────────
  useEffect(() => {
    const handleUpdate = (updatedRoom) => setRoom(updatedRoom);
    socket.on("room:updated", handleUpdate);

    // Auto-rejoin only if this tab was actively in the room (refresh case).
    // Shared-link / fresh-visit cases fall through to the NamePrompt render below.
    if (!room) {
      const savedName = localStorage.getItem("pp:name");
      const activeRoom = sessionStorage.getItem("pp:activeRoom");
      const isRefreshOfActiveRoom = activeRoom === roomId;

      if (savedName && isRefreshOfActiveRoom) {
        const tryRejoin = () => {
          socket.emit("room:rejoin", { roomId, name: savedName }, (response) => {
            if (response.error) setError(response.error);
            else setRoom(response.room);
          });
        };
        if (socket.connected) tryRejoin();
        else socket.once("connect", tryRejoin);
      }
    }

    return () => {
      socket.off("room:updated", handleUpdate);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Keep local story draft in sync with server (when host isn't actively editing)
  useEffect(() => {
    if (room && !isHost) {
      setStoryDraft(room.story);
    }
    if (room && isHost && storyDraft === "") {
      // Only set initial value, don't overwrite while typing
      setStoryDraft(room.story);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.story, isHost]);

  // ───────── Actions ─────────
  const castVote = (value) => {
    // Toggle: clicking your current card again clears your vote
    const newValue = me?.vote === value ? null : value;
    socket.emit("vote:cast", { roomId, value: newValue });
  };

  const reveal = () => socket.emit("votes:reveal", { roomId });
  const reset = () => socket.emit("votes:reset", { roomId });
  const nextStory = () => socket.emit("story:next", { roomId });

  const saveStory = () => {
    socket.emit("story:set", { roomId, story: storyDraft });
  };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
  };

  // ───────── Render states ─────────
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <Link to="/" className="text-indigo-600 underline">
            Back home
          </Link>
        </div>
      </div>
    );
  }

  if (!room) {
    const savedName = localStorage.getItem("pp:name");
    const activeRoom = sessionStorage.getItem("pp:activeRoom");
    const isRefreshOfActiveRoom = activeRoom === roomId;

    // Refresh of a room we were just in → show loading
    if (savedName && isRefreshOfActiveRoom) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <p className="text-slate-500 text-sm">Joining room…</p>
        </div>
      );
    }
    // Shared link or fresh visit → name prompt
    return <NamePrompt roomId={roomId} onJoined={setRoom} onError={setError} />;
  }
  const stats = room.revealed ? computeStats(room.players, room.deckConfig) : null;
  const everyoneVoted = room.players.every((p) => p.hasVoted);

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <Link to="/" className="text-sm text-slate-500 hover:text-slate-900">
            ← Leave
          </Link>
          <div className="flex items-center gap-3">
            <button
              onClick={copyLink}
              className="text-xs text-slate-600 hover:text-slate-900 px-2 py-1 rounded border border-slate-200 hover:bg-white transition"
            >
              Copy link
            </button>
            <div className="text-right">
              <p className="text-xs text-slate-500">Room</p>
              <p className="font-mono text-sm font-semibold tracking-wider">
                {roomId}
              </p>
            </div>
          </div>
        </div>

        {/* Story field */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <label className="block text-xs font-medium text-slate-500 mb-2">
            Story
          </label>
          {isHost ? (
            <input
              type="text"
              value={storyDraft}
              onChange={(e) => setStoryDraft(e.target.value)}
              onBlur={saveStory}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              placeholder="What are we estimating?"
              className="w-full text-base sm:text-lg font-medium outline-none focus:ring-2 focus:ring-indigo-100 rounded px-2 py-1 -mx-2"
              maxLength={500}
            />
          ) : (
            <p className="text-base sm:text-lg font-medium text-slate-800 px-2 -mx-2">
              {room.story || (
                <span className="text-slate-400 italic font-normal">
                  Waiting for host to set a story…
                </span>
              )}
            </p>
          )}
        </div>

        {/* Players grid */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {room.players.map((p) => (
              <PlayerCard
                key={p.id}
                player={p}
                revealed={room.revealed}
                isMe={p.id === socket.id}
              />
            ))}
          </div>

          {/* Stats after reveal */}
          {room.revealed && stats && (
  <div className="mt-4 pt-4 border-t border-slate-100">
    {stats.kind === "numeric" ? (
      <div className="grid grid-cols-3 gap-3 text-center">
        <div>
          <p className="text-xs text-slate-500">Average</p>
          <p className="text-lg font-semibold mt-0.5">
            {stats.average ?? "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Range</p>
          <p className="text-lg font-semibold mt-0.5">
            {stats.min !== null ? `${stats.min} – ${stats.max}` : "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Agreement</p>
          <p className="text-lg font-semibold mt-0.5">{stats.agreement}</p>
        </div>
      </div>
    ) : (
      <div className="space-y-2">
        <p className="text-xs text-slate-500 text-center">Vote breakdown</p>
        <div className="flex flex-wrap justify-center gap-2">
          {stats.counts.map((c) => (
            <span
              key={c.value}
              className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-sm font-medium"
            >
              {c.count}× {c.value}
            </span>
          ))}
        </div>
        <p className="text-xs text-center text-slate-500 pt-1">
          Agreement: <span className="font-medium text-slate-700">{stats.agreement}</span>
        </p>
      </div>
    )}
  </div>
)}
        </div>

        {/* Card picker + actions */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 mb-3">
            {room.revealed ? "Votes are revealed" : "Pick your card"}
          </p>
          <div className="flex flex-wrap gap-2 mb-4">
            {room.deck.map((card) => {
            const selected = me?.vote === card;
            return (
                <button
                key={card}
                onClick={() => castVote(card)}
                disabled={room.revealed}
                className={[
                    "min-w-[44px] h-14 px-3 rounded-lg font-semibold transition",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    selected
                    ? "bg-indigo-600 text-white border-2 border-indigo-600"
                    : "bg-white text-slate-700 border border-slate-300 hover:border-indigo-400 hover:bg-indigo-50",
                ].join(" ")}
                >
                {card}
                </button>
            );
        })}
          </div>

          <div className="flex gap-2 flex-wrap">
            {!room.revealed ? (
              <>
                <button
                  onClick={reveal}
                  disabled={!everyoneVoted}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  title={!everyoneVoted ? "Waiting for everyone to vote" : ""}
                >
                  Reveal votes
                </button>
                {isHost && (
                  <button
                    onClick={reset}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-50 transition"
                  >
                    Reset
                  </button>
                )}
              </>
            ) : (
              isHost && (
                <>
                  <button
                    onClick={reset}
                    className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 transition"
                  >
                    Revote
                  </button>
                  <button
                    onClick={nextStory}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-50 transition"
                  >
                    Next story
                  </button>
                </>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────── Player card subcomponent ─────────
function PlayerCard({ player, revealed, isMe }) {
  return (
    <div
      className={[
        "rounded-xl p-3 text-center transition",
        isMe ? "bg-indigo-50 ring-1 ring-indigo-200" : "bg-slate-50",
      ].join(" ")}
    >
      <div className="flex justify-center mb-2">
        <Card
          state={revealed ? "revealed" : player.hasVoted ? "voted" : "empty"}
          value={player.vote}
        />
      </div>
      <p className="text-sm font-medium text-slate-800 truncate">
        {player.name}
        {player.isHost && (
          <span className="text-xs text-slate-400 ml-1">(host)</span>
        )}
      </p>
      <p
        className={[
          "text-xs mt-0.5",
          player.hasVoted ? "text-emerald-600" : "text-slate-400",
        ].join(" ")}
      >
        {revealed ? "" : player.hasVoted ? "Voted" : "Thinking…"}
      </p>
    </div>
  );
}

function Card({ state, value }) {
  if (state === "revealed") {
    return (
      <div className="w-14 h-20 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
        <span className="text-2xl font-semibold text-slate-800">
          {value ?? "—"}
        </span>
      </div>
    );
  }
  if (state === "voted") {
    return (
      <div className="w-14 h-20 rounded-lg bg-indigo-600 flex items-center justify-center">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
    );
  }
  return (
    <div className="w-14 h-20 rounded-lg border border-dashed border-slate-300 bg-slate-100 flex items-center justify-center">
      <span className="text-slate-400 text-lg">…</span>
    </div>
  );
}

function NamePrompt({ roomId, onJoined, onError }) {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    localStorage.setItem("pp:name", name.trim());
    sessionStorage.setItem("pp:activeRoom", roomId);

    const join = () => {
      socket.emit("room:rejoin", { roomId, name: name.trim() }, (response) => {
        setSubmitting(false);
        if (response.error) onError(response.error);
        else onJoined(response.room);
      });
    };
    if (socket.connected) join();
    else socket.once("connect", join);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">
            Joining a planning session
          </h1>
          <p className="text-slate-500 mt-2 text-sm">
            Room code:{" "}
            <span className="font-mono font-semibold text-slate-700">
              {roomId}
            </span>
          </p>
        </div>

        <form
          onSubmit={submit}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Your name
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
              maxLength={30}
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            {submitting ? "Joining…" : "Join room"}
          </button>
          <Link
            to="/"
            className="block text-center text-xs text-slate-500 hover:text-slate-700"
          >
            Or go to home page
          </Link>
        </form>
      </div>
    </div>
  );
}