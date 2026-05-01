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

  const capped = seq.slice(0, 12);
  return [...capped.map(String), "?"];
}

export function buildDeck(config) {
  if (!config || config.type === "fibonacci") {
    return generateFibonacci(config?.max ?? 13);
  }
  if (config.type === "tshirt") {
    return TSHIRT_DECK;
  }
  return generateFibonacci(13);
}