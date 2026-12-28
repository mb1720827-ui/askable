import { parse, type HTMLElement } from "node-html-parser";
import { isAllowed } from "./robots";

export const BOTS = [
  { name: "OAI-SearchBot", who: "ChatGPT search" },
  { name: "Claude-SearchBot", who: "Claude" },
  { name: "PerplexityBot", who: "Perplexity" },
  { name: "Googlebot", who: "Google, including its AI answers" },
  { name: "Bingbot", who: "Bing and Copilot" },
];

/** Fewer words than this on a home page usually means the text only appears after JavaScript runs. */
const MIN_WORDS = 50;

export type AnswerId = "what" | "where" | "open" | "contact" | "price" | "faq";
export type Found = { text: string; page: string };
export type Answer = { id: AnswerId; question: string; found: Found | null; tip: string };
export type Facts = { name: string; description: string; phone: string; email: string; street: string; city: string; country: string };
export type Report = {
  url: string;
  host: string;
  answers: Answer[];
  bots: { name: string; who: string; allowed: boolean }[];
  /** Why search engines may not show the page, in the site's own words, for example "noindex". */
  hidden: string | null;
  words: number;
  readable: boolean;
  markup: { label: string; found: boolean }[];
  facts: Facts;
  score: number;
};
export type Source = { url: string; html: string; robotsHeader?: string };

type Json = Record<string, unknown>;

/** Longest piece of text a pattern may search, so a hostile page cannot stall the server. */
const MAX_TEXT = 3000;
/** Most text read from one page. */
const MAX_PAGE_TEXT = 200_000;

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const clip = (s: string, max = 200) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const str = (v: unknown): string =>
  typeof v === "string" || typeof v === "number" ? tidy(String(v)) : Array.isArray(v) ? str(v[0]) : v && typeof v === "object" ? str((v as Json).name) : "";
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

/** Every object inside the page's JSON-LD blocks. Broken blocks are skipped, as search engines do. */
function jsonLd(root: HTMLElement): Json[] {
  const out: Json[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 12 || !v || typeof v !== "object") return;
    if (!Array.isArray(v)) out.push(v as Json);
    for (const child of Object.values(v)) walk(child, depth + 1);
  };
  for (const script of root.querySelectorAll("script"))
    if (script.getAttribute("type")?.toLowerCase().trim() === "application/ld+json")
      try {
        walk(JSON.parse(script.rawText), 0);
      } catch {}
  return out;
}

const isBusiness = (o: Json) => Boolean(o["@type"]) && ["address", "telephone", "openingHours", "openingHoursSpecification"].some((k) => o[k]);

function hoursText(o: Json): string {
  const plain = list(o.openingHours).map(str).filter(Boolean).join(", ");
  if (plain) return plain;
  return list(o.openingHoursSpecification)
    .map((s) => {
      const spec = (s ?? {}) as Json;
      const days = list(spec.dayOfWeek).map((d) => str(d).replace(/^https?:\/\/schema\.org\//, "")).filter(Boolean).join(", ");
      return spec.opens && spec.closes ? tidy(`${days} ${str(spec.opens)} to ${str(spec.closes)}`) : "";
    })
    .filter(Boolean)
    .join("; ");
}

function addressParts(o: Json) {
  const a = o.address;
  if (!a || typeof a !== "object" || Array.isArray(a)) return { street: str(a), city: "", country: "" };
  const at = a as Json;
  return { street: str(at.streetAddress), city: str(at.addressLocality) || str(at.addressRegion), country: str(at.addressCountry) };
}

const DAY = String.raw`(?:mon|tues?|wed|thur?s?|fri|sat|sun|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)|weekdays?|weekends?|daily|every ?day`;
const TIME = String.raw`\d{1,2}(?:[:.]\d{2})? ?(?:am|pm|a\.m|p\.m|noon)|\d{1,2}:\d{2}`;
const HOURS = [new RegExp(String.raw`\b(?:${DAY})\b.{0,60}?(?:${TIME})`, "i"), /\bopen(?:ed)? (?:for )?24\b|\b24 ?\/ ?7\b|\b24 hours (?:a|every|per) day\b/i];
const STREET =
  // Street names start with a capital, which keeps out text such as "36 Hours on St. Kitts".
  /\b\d+[A-Za-z]?,? (?:[A-Z][\w'.-]*,? ){1,5}(?:Street|STREET|St|Road|ROAD|Rd|Avenue|AVENUE|Ave|Close|CLOSE|Crescent|CRESCENT|Cres|Way|WAY|Lane|LANE|Drive|DRIVE|Boulevard|Blvd|Expressway|Highway|Plaza|Estate|Square|Court)\b(?!\. [A-Z])/;
const PHONE = /(?:\+|\b0)\d(?:[ ().-]{0,2}\d){8,13}\b/;
const PRICE = /(?:₦|\bNGN ?|\$|£|€|\bGH₵ ?|\bKES ?|\bUSD ?)\d[\d,]{0,14}(?:\.\d{1,4})?(?![\d.,]{0,20}\d)(?! ?(?:[bt]r?n|[bmt]r?illion|[MmBb]|million)\b)|\b(?:N|₦)\d{1,3}(?:,\d{3})+\b/;

type Read = { url: string; root: HTMLElement; lines: string[]; data: Json[] };

function read(source: Source): Read {
  const root = parse(source.html);
  const data = jsonLd(root);
  for (const el of root.querySelectorAll("script,style,noscript,template,svg,iframe")) el.remove();
  const body = root.querySelector("body") ?? root;
  return { url: source.url, root, data, lines: body.structuredText.slice(0, MAX_PAGE_TEXT).split("\n").map((l) => tidy(l).slice(0, MAX_TEXT)).filter(Boolean) };
}

const attr = (root: HTMLElement, selector: string, name: string) => tidy(root.querySelector(selector)?.getAttribute(name) ?? "");

function metaContent(root: HTMLElement, name: string): string {
  const el = root.querySelectorAll("meta").find((m) => (m.getAttribute("name") ?? m.getAttribute("property") ?? "").toLowerCase() === name);
  return tidy(el?.getAttribute("content") ?? "");
}

/** The first non-empty result, home page first, with the page it came from. */
function first(pages: Read[], get: (p: Read) => string): Found | null {
  for (const p of pages) {
    const text = get(p);
    if (text) return { text: clip(text), page: p.url };
  }
  return null;
}

/** The matching line, cut around the match when the line is a long paragraph. */
function line(p: Read, patterns: RegExp[]): string {
  for (const text of p.lines)
    for (const re of patterns) {
      const m = re.exec(text);
      if (m) return text.length <= 200 ? text : tidy(text.slice(Math.max(0, m.index - 20), m.index + 170));
    }
  return "";
}

const questionsOn = (p: Read) => [
  ...new Set(p.root.querySelectorAll("h1,h2,h3,h4,h5,h6,summary,dt,button").map((el) => tidy(el.text)).filter((t) => t.length > 5 && t.length < 200 && t.endsWith("?"))),
];

export function hiddenReason(root: HTMLElement, header = ""): string | null {
  const rules = [metaContent(root, "robots"), metaContent(root, "googlebot"), header].join(",").toLowerCase();
  return /\b(noindex|nosnippet|none)\b/.exec(rules)?.[1] ?? /max-snippet: ?0(?!\d)/.exec(rules)?.[0] ?? null;
}

export function analyse(sources: Source[], robots: string): Report {
  const pages = sources.map(read);
  const home = pages[0];
  const url = new URL(home.url);
  const businesses = pages.flatMap((p) => p.data.filter(isBusiness).map((o) => ({ o, page: p.url })));
  const fromMarkup = (get: (o: Json) => string): Found | null => {
    for (const { o, page } of businesses) if (get(o)) return { text: clip(get(o)), page };
    return null;
  };
  const place = businesses.map(({ o }) => addressParts(o)).find((a) => a.street || a.city) ?? { street: "", city: "", country: "" };

  const address = fromMarkup((o) => Object.values(addressParts(o)).filter(Boolean).join(", "));
  const hours = fromMarkup(hoursText);
  const phoneMarkup = fromMarkup((o) => str(o.telephone));
  const phone =
    phoneMarkup ??
    first(pages, (p) => {
      const tel = decode(attr(p.root, 'a[href^="tel:"]', "href").slice(4, 100));
      return tel.replace(/\D/g, "").length >= 7 ? tel : "";
    }) ??
    first(pages, (p) => p.lines.map((l) => PHONE.exec(l)?.[0]).find(Boolean) ?? "");
  const email = first(pages, (p) => decode(attr(p.root, 'a[href^="mailto:"]', "href").slice(7).split("?")[0]));
  const whatsapp = first(pages, (p) => (p.root.querySelector('a[href*="wa.me/"],a[href*="api.whatsapp.com/"]') ? "WhatsApp link" : ""));
  const about =
    metaContent(home.root, "description") || metaContent(home.root, "og:description") || (home.lines.find((l) => l.split(" ").length >= 8) ?? "");

  const faqPage = pages.find((p) => questionsOn(p).length >= 2);
  const markedUp = pages.flatMap((p) => p.data.filter((o) => str(o["@type"]) === "Question" && str(o.name)).map((o) => ({ text: str(o.name), page: p.url })));
  const faq: Found | null = faqPage
    ? { text: clip(questionsOn(faqPage).slice(0, 3).join(" ")), page: faqPage.url }
    : markedUp.length >= 2
      ? { text: clip(markedUp.slice(0, 3).map((q) => q.text).join(" ")), page: markedUp[0].page }
      : null;

  const answers: Answer[] = [
    { id: "what", question: "What do they do?", found: about ? { text: clip(about), page: home.url } : null, tip: "Say what you do and who it is for in one plain sentence near the top of your home page." },
    {
      id: "where",
      question: "Where are they?",
      found: address ?? first(pages, (p) => {
          const text = tidy(p.root.querySelector("address")?.text ?? "");
          return /\d/.test(text) ? text : "";
        }) ?? first(pages, (p) => line(p, [STREET])),
      tip: "Write your full street address and city as text, not only on a map or in a picture.",
    },
    { id: "open", question: "When are they open?", found: hours ?? first(pages, (p) => line(p, HOURS)), tip: "List your opening days and times as text, for example Monday to Friday, 9:00 am to 6:00 pm." },
    {
      id: "contact",
      question: "How do I reach them?",
      found: phone ?? email ?? whatsapp,
      tip: "Put a phone number or email on the page as text people can copy.",
    },
    {
      id: "price",
      question: "How much does it cost?",
      found: first(pages, (p) => line(p, [PRICE])) ?? fromMarkup((o) => str(o.priceRange)),
      tip: "Give a price, a starting price or a range for your main services.",
    },
    { id: "faq", question: "Do they answer common questions?", found: faq, tip: "Add a section with real customer questions as headings and short answers under them." },
  ];

  const bots = BOTS.map((b) => ({ ...b, allowed: isAllowed(robots, b.name, url.pathname + url.search) }));
  const hidden = hiddenReason(home.root, sources[0].robotsHeader);
  const words = home.lines.join(" ").split(" ").filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const readable = words >= MIN_WORDS;
  const markup = [
    { label: "Business name", found: businesses.some(({ o }) => str(o.name)) },
    { label: "Address", found: Boolean(address) },
    { label: "Phone number", found: Boolean(phoneMarkup) },
    { label: "Opening hours", found: Boolean(hours) },
  ];
  const score =
    bots.filter((b) => b.allowed).length * 4 +
    (hidden ? 0 : 10) +
    (readable ? 10 : 0) +
    answers.filter((a) => a.found).length * 8 +
    markup.filter((m) => m.found).length * 3;

  const title = tidy(home.root.querySelector("title")?.text ?? "");
  const facts: Facts = {
    name: fromMarkup((o) => str(o.name))?.text || metaContent(home.root, "og:site_name") || title.split(/ [|–—-] |: /)[0],
    description: about,
    phone: phone?.text ?? "",
    email: email?.text ?? "",
    street: place.street,
    city: place.city,
    country: place.country,
  };
  return { url: home.url, host: url.hostname.replace(/^www\./, ""), answers, bots, hidden, words, readable, markup, facts, score };
}

function decode(s: string): string {
  try {
    return tidy(decodeURIComponent(s));
  } catch {
    return tidy(s);
  }
}

/** Pages on the same site that are likely to hold the answers. */
export function usefulLinks(source: Source, max = 4): string[] {
  const base = new URL(source.url);
  const found = new Map<string, number>();
  const wanted = [/contact|find-us|location|visit/i, /faq|question|help/i, /pric|menu|rates|packages|fees/i, /about|hours|service/i];
  for (const a of parse(source.html).querySelectorAll("a[href]")) {
    let url: URL;
    try {
      url = new URL(a.getAttribute("href") ?? "", base);
    } catch {
      continue;
    }
    url.hash = "";
    if (url.host !== base.host || !/^https?:$/.test(url.protocol) || url.pathname === base.pathname || /\.(pdf|jpe?g|png|zip|docx?)$/i.test(url.pathname)) continue;
    const rank = wanted.findIndex((re) => re.test(url.pathname) || re.test(a.text));
    if (rank >= 0 && !found.has(url.href)) found.set(url.href, rank);
  }
  // One page of each kind first, so four contact pages cannot crowd out the price list.
  const seen = new Set<number>();
  const links = [...found].sort((a, b) => a[1] - b[1]);
  const best = links.filter(([, rank]) => !seen.has(rank) && seen.add(rank));
  return [...new Set([...best, ...links].map(([href]) => href))].slice(0, max);
}
