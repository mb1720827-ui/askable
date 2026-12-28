const WINDOW = 60_000;
const MAX = 10;
const hits = new Map<string, number[]>();

/** shortcut: counts per server instance and forgets on restart, move to a shared store if people abuse it. */
export function allowCheck(who: string, now = Date.now()): boolean {
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(who) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= MAX) return false;
  hits.set(who, [...recent, now]);
  return true;
}
