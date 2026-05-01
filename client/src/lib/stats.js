// Stats for a numeric deck (Fibonacci): average, range, agreement
export function computeNumericStats(players) {
  const numericVotes = players
    .map((p) => p.vote)
    .filter((v) => v !== null && v !== "?" && !isNaN(Number(v)))
    .map(Number);

  if (numericVotes.length === 0) {
    return { kind: "numeric", average: null, min: null, max: null, agreement: "No votes" };
  }

  const sum = numericVotes.reduce((a, b) => a + b, 0);
  const average = sum / numericVotes.length;
  const min = Math.min(...numericVotes);
  const max = Math.max(...numericVotes);

  let agreement;
  if (min === max) agreement = "Unanimous";
  else if (max - min <= 2) agreement = "Close";
  else agreement = "Mixed";

  return {
    kind: "numeric",
    average: Math.round(average * 10) / 10,
    min,
    max,
    agreement,
  };
}

// Stats for a categorical deck (T-shirt): count by value, agreement
export function computeCategoricalStats(players) {
  const votes = players.map((p) => p.vote).filter((v) => v !== null);
  if (votes.length === 0) {
    return { kind: "categorical", counts: [], agreement: "No votes" };
  }

  // Count occurrences
  const countMap = new Map();
  for (const v of votes) {
    countMap.set(v, (countMap.get(v) ?? 0) + 1);
  }

  // Sort by count desc, then by deck order is hard without the deck — so just by count
  const counts = Array.from(countMap.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);

  let agreement;
  if (counts.length === 1) agreement = "Unanimous";
  else if (counts[0].count >= votes.length * 0.7) agreement = "Mostly aligned";
  else agreement = "Mixed";

  return { kind: "categorical", counts, agreement };
}

// Pick the right one based on deck type
export function computeStats(players, deckConfig) {
  if (deckConfig?.type === "tshirt") {
    return computeCategoricalStats(players);
  }
  return computeNumericStats(players);
}