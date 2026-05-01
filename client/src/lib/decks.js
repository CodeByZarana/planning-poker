// Shared deck definitions for client and server.
// If you change rules here, mirror them in server/decks.js.

export const TSHIRT_DECK = ["XS", "S", "M", "L", "XL", "?"];

export function generateFibonacci(max) {
  const m = Number(max);
  if (!Number.isFinite(m) || m < 1) return ["1", "?"];

  const seq = [1, 2];
  while (true) {
    const next = seq[seq.length - 1] + seq[seq.length - 2];
    if (next > m) break;
    seq.push(next);
  }

  // Cap the deck size so someone typing 999999 doesn't blow up the UI
  const capped = seq.slice(0, 12);
  return [...capped.map(String), "?"];
}

// Build the actual card list from a deck config
export function buildDeck(config) {
  if (!config || config.type === "fibonacci") {
    return generateFibonacci(config?.max ?? 13);
  }
  if (config.type === "tshirt") {
    return TSHIRT_DECK;
  }
  return generateFibonacci(13); // safe fallback
}

export const FIB_MAX_OPTIONS = [8, 13, 21, 34, 55];