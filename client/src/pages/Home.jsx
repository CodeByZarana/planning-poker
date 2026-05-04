import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { socket } from "../socket";
import { FIB_MAX_OPTIONS } from "../lib/decks";

export default function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState(localStorage.getItem("pp:name") ?? "");
  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Deck picker state
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [deckType, setDeckType] = useState("fibonacci"); // "fibonacci" | "tshirt"
  const [fibMaxMode, setFibMaxMode] = useState("preset"); // "preset" | "custom"
  const [fibMaxPreset, setFibMaxPreset] = useState(13);
  const [fibMaxCustom, setFibMaxCustom] = useState("");

  const buildDeckConfig = () => {
    if (deckType === "tshirt") return { type: "tshirt" };
    const max =
      fibMaxMode === "preset"
        ? fibMaxPreset
        : Math.max(1, Math.min(999, Number(fibMaxCustom) || 13));
    return { type: "fibonacci", max };
  };

  const createRoom = (deckConfig) => {
    if (!name.trim()) return setError("Please enter your name");
    setError("");
    setLoading(true);
    localStorage.setItem("pp:name", name.trim());

    socket.emit(
      "room:create",
      { name: name.trim(), deckConfig },
      (response) => {
        setLoading(false);
        if (response.error) return setError(response.error);
        sessionStorage.setItem("pp:activeRoom", response.room.id); // ← add
        navigate(`/room/${response.room.id}`, {
          state: { room: response.room },
        });
      }
    );
  };

  const handleQuickCreate = () => {
    createRoom({ type: "fibonacci", max: 13 });
  };

  const handleCustomCreate = (e) => {
    e.preventDefault();
    createRoom(buildDeckConfig());
  };

  const handleJoin = (e) => {
    e.preventDefault();
    if (!name.trim()) return setError("Please enter your name");
    if (!roomId.trim()) return setError("Please enter a room code");
    setError("");
    setLoading(true);
    localStorage.setItem("pp:name", name.trim());

    const cleanedRoomId = roomId.trim().toUpperCase();
    socket.emit(
      "room:join",
      { roomId: cleanedRoomId, name: name.trim() },
      (response) => {
        setLoading(false);
        if (response.error) return setError(response.error);
        sessionStorage.setItem("pp:activeRoom", response.room.id); // ← add
        navigate(`/room/${response.room.id}`, {
          state: { room: response.room },
        });
      }
    );
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-semibold text-slate-900">
            Planning Poker
          </h1>
          <p className="text-slate-500 mt-2 text-sm">
            Lightweight estimation for your team
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Your name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
              maxLength={30}
            />
          </div>

          {/* Quick create */}
          <button
            onClick={handleQuickCreate}
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            Quick create (Fibonacci, max 13)
          </button>

          {/* Advanced toggle */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="w-full text-xs text-slate-500 hover:text-slate-700 -mt-2"
          >
            {showAdvanced ? "Hide options ▲" : "More options ▼"}
          </button>

          {showAdvanced && (
            <form onSubmit={handleCustomCreate} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Card style
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeckType("fibonacci")}
                    className={[
                      "py-2 px-3 rounded-lg text-sm font-medium border transition",
                      deckType === "fibonacci"
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-slate-300 text-slate-700 hover:bg-slate-50",
                    ].join(" ")}
                  >
                    Fibonacci
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeckType("tshirt")}
                    className={[
                      "py-2 px-3 rounded-lg text-sm font-medium border transition",
                      deckType === "tshirt"
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-slate-300 text-slate-700 hover:bg-slate-50",
                    ].join(" ")}
                  >
                    T-shirt sizes
                  </button>
                </div>
              </div>

              {deckType === "fibonacci" && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Highest card
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={fibMaxMode === "preset" ? fibMaxPreset : "custom"}
                      onChange={(e) => {
                        if (e.target.value === "custom") {
                          setFibMaxMode("custom");
                        } else {
                          setFibMaxMode("preset");
                          setFibMaxPreset(Number(e.target.value));
                        }
                      }}
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      {FIB_MAX_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          Up to {n}
                        </option>
                      ))}
                      <option value="custom">Custom…</option>
                    </select>
                    {fibMaxMode === "custom" && (
                      <input
                        type="number"
                        value={fibMaxCustom}
                        onChange={(e) => setFibMaxCustom(e.target.value)}
                        placeholder="100"
                        min="1"
                        max="999"
                        className="w-24 px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      />
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50 transition"
              >
                Create with these options
              </button>
            </form>
          )}

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-slate-400">or</span>
            </div>
          </div>

          <form onSubmit={handleJoin} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Room code
              </label>
              <input
                type="text"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                placeholder="ABC123"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none font-mono tracking-wider uppercase"
                maxLength={6}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-50 transition"
            >
              Join room
            </button>
          </form>

          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <p className="text-xs text-slate-400 text-center mt-4">
          No login. No history. Rooms vanish when everyone leaves.
        </p>
      </div>
    </div>
  );
}