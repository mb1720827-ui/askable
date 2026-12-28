/** RFC 9309 asks crawlers to read at least the first 500 KiB. */
const MAX_CHARS = 512_000;

type Rule = { allow: boolean; path: string };

/** The rules that apply to one crawler (RFC 9309): its own groups if it has any, otherwise the * groups. */
function rulesFor(robots: string, bot: string): Rule[] {
  const own: Rule[] = [];
  const any: Rule[] = [];
  let named = false;
  let mine = false;
  let everyone = false;
  let inRules = false;
  for (const line of robots.slice(0, MAX_CHARS).split(/\r\n|\r|\n/)) {
    const [, key, value] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line) ?? [];
    if (!key) continue;
    const field = key.toLowerCase();
    if (field === "user-agent") {
      if (inRules) mine = everyone = false;
      inRules = false;
      const agent = value.trim().toLowerCase();
      if (agent === bot.toLowerCase()) mine = named = true;
      if (agent === "*") everyone = true;
    } else if (field === "allow" || field === "disallow") {
      inRules = true;
      const path = value.trim();
      if (!path) continue;
      const rule = { allow: field === "allow", path };
      if (mine) own.push(rule);
      if (everyone) any.push(rule);
    }
  }
  return named ? own : any;
}

/** Matches a robots.txt path, where * is any text and a final $ is the end. No regex, so a hostile file cannot stall it. */
function matches(pattern: string, path: string): boolean {
  const toEnd = pattern.endsWith("$");
  const parts = (toEnd ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (const part of parts.slice(1, -1)) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  if (parts.length === 1) return !toEnd || at === path.length;
  const last = parts[parts.length - 1];
  return toEnd ? path.length - last.length >= at && path.endsWith(last) : path.indexOf(last, at) >= 0;
}

/** The longest matching rule wins, and allow wins a tie. */
export function isAllowed(robots: string, bot: string, path: string): boolean {
  let best: Rule | null = null;
  for (const rule of rulesFor(robots, bot)) {
    if (!matches(rule.path, path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return best?.allow ?? true;
}
