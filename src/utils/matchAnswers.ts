// The answer key of a "match the following" question, read the way the server
// does (helpers/testScoringLogic): stored as an object, JSON text or doubly
// encoded JSON text, with matches keyed by position or by item text.
const parseMatchData = (value: unknown) => {
  let parsed: any = value;
  for (let depth = 0; depth < 2 && typeof parsed === "string"; depth++) {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed?.leftItems) || !Array.isArray(parsed?.rightItems)) {
    return null;
  }
  return {
    left: parsed.leftItems.map((item: unknown) => String(item ?? "")) as string[],
    right: parsed.rightItems.map((item: unknown) => String(item ?? "")) as string[],
    matches: Object.entries(parsed.correctMatches ?? {}) as [string, unknown][],
  };
};

const normalize = (value: string) => value.replace(/\s+/g, " ").trim();

const indexOfItem = (items: string[], raw: unknown) => {
  const text = normalize(String(raw ?? ""));
  if (/^\d+$/.test(text) && Number(text) < items.length) return Number(text);
  return text ? items.findIndex((item) => normalize(item) === text) : -1;
};

export const getMatchItems = (matchData: unknown) => {
  const data = parseMatchData(matchData);
  return data ? { left: data.left, right: data.right } : null;
};

export const getMatchPairs = (matchData: unknown) => {
  const data = parseMatchData(matchData);
  if (!data) return [];
  return data.matches
    .map(([key, value]) => ({
      left: indexOfItem(data.left, key),
      right: indexOfItem(data.right, value),
    }))
    .filter((pair) => pair.left >= 0 && pair.right >= 0)
    .sort((a, b) => a.left - b.left)
    .map((pair) => ({ left: data.left[pair.left], right: data.right[pair.right] }));
};
