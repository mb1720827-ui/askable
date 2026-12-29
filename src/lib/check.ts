import { analyse, usefulLinks, type Report, type Source } from "./analyse";
import { CheckError, fetchPage, parseSite, type Page } from "./fetch-page";

const isHtml = (p: Page) => /html/i.test(p.headers["content-type"] ?? "text/html");
const toSource = (p: Page): Source => ({ url: p.url, html: p.body, robotsHeader: [p.headers["x-robots-tag"]].flat().join(",") });

// These pages belong to the platform. They show a sign-in page to visitors, so a report would describe the platform.
const SOCIAL = ["instagram.com", "facebook.com", "fb.com", "fb.me", "tiktok.com", "x.com", "twitter.com", "threads.net", "threads.com", "linkedin.com", "youtube.com", "youtu.be", "wa.me", "whatsapp.com", "t.me", "snapchat.com"];

function refuseSocial(host: string) {
  if (SOCIAL.some((s) => host === s || host.endsWith(`.${s}`)))
    throw new CheckError("That is a social media page. Askable checks a business's own website, so enter that address instead.");
}

async function home(input: string): Promise<Page> {
  const url = parseSite(input);
  refuseSocial(url.hostname);
  const signal = AbortSignal.timeout(15_000);
  try {
    return await fetchPage(url, signal);
  } catch (error) {
    if (error instanceof CheckError || signal.aborted) throw error;
    // Some sites only exist with www, and some small ones still have no https.
    if ((error as { code?: string }).code === "ENOTFOUND" && !url.hostname.startsWith("www.")) url.hostname = `www.${url.hostname}`;
    else if (!/^https:/i.test(input.trim())) url.protocol = "http:";
    else throw error;
    return fetchPage(url, signal);
  }
}

function explain(error: unknown): string {
  if (error instanceof CheckError) return error.message;
  const { code, name } = error as { code?: string; name?: string };
  if (code === "ENOTFOUND" || code === "ENOTPUBLIC" || code === "EAI_AGAIN" || code === "ENODATA") return "No website was found at that address. Check the spelling.";
  if (name === "AbortError" || name === "TimeoutError" || code === "ABORT_ERR") return "The site took too long to answer. Try again in a minute.";
  if (/CERT|SSL|TLS|ALTNAME/.test(code ?? "")) return "The site's security certificate has a problem. Crawlers may refuse it too, so fix that first.";
  return "The site did not answer properly. Try again in a minute.";
}

export async function checkSite(input: string): Promise<{ report: Report } | { error: string }> {
  try {
    const page = await home(input);
    refuseSocial(new URL(page.url).hostname); // short links can lead to one
    if (page.status === 401 || page.status === 403 || page.status === 429)
      return { error: `The site refused to show its page to Askable (error ${page.status}). It may be refusing AI crawlers too. Ask whoever hosts it about bot protection.` };
    if (page.status >= 400) return { error: `The site answered with error ${page.status}, so there was no page to read.` };
    if (!isHtml(page)) return { error: "That address is a file, not a web page. Use the home page address." };

    const source = toSource(page);
    const signal = AbortSignal.timeout(10_000);
    const [robots, ...extra] = await Promise.all([
      fetchPage(new URL("/robots.txt", page.url), signal).catch(() => null),
      ...usefulLinks(source).map((href) => fetchPage(parseSite(href), signal).catch(() => null)),
    ]);
    const more = extra.filter((p): p is Page => p !== null && p.status < 300 && isHtml(p));
    // Many sites answer a missing robots.txt with a normal web page. That is not a rules file.
    const rules = robots && robots.status < 300 && !/^\s*</.test(robots.body) ? robots.body : "";
    return { report: analyse([source, ...more.map(toSource)], rules) };
  } catch (error) {
    return { error: explain(error) };
  }
}
