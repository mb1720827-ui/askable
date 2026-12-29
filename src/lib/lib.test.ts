import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { analyse, usefulLinks } from "./analyse";
import { checkSite } from "./check";
import { MAX_BYTES, fetchPage, isPublicIp, parseSite } from "./fetch-page";
import { businessMarkup, faqHtml, questions, robotsLines, type Kit } from "./kit";
import { allowCheck } from "./limit";
import { isAllowed } from "./robots";

describe("addresses", () => {
  it("accepts what people type", () => {
    expect(parseSite(" Example.com ").href).toBe("https://example.com/");
    expect(parseSite("http://shop.example.ng/about#team").href).toBe("http://shop.example.ng/about");
  });
  it.each([
    "", "not a site", "localhost", "http://127.0.0.1", "http://2130706433", "http://0x7f.1", "http://[::1]/", "ftp://example.com", "file:///etc/passwd",
    "https://user:pass@example.com", "https://example.com:8080", "javascript:alert(1)",
  ])("refuses %s", (input) => expect(() => parseSite(input)).toThrow());
  it("knows private addresses", () => {
    for (const ip of ["10.1.2.3", "127.0.0.1", "169.254.169.254", "172.31.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "::ffff:10.0.0.1"])
      expect(isPublicIp(ip)).toBe(false);
    expect(isPublicIp("93.184.215.14")).toBe(true);
  });
  it.each(["instagram.com/mamasade", "https://m.facebook.com/shop", "wa.me/2348000000000", "X.com/shop"])("asks for a real website instead of %s", async (input) =>
    expect(await checkSite(input)).toEqual({ error: expect.stringContaining("social media") }),
  );
  it("refuses a public name that points at this computer", async () => {
    // localtest.me resolves to 127.0.0.1. Offline, the lookup fails, which gives the same answer.
    expect(await checkSite("http://localtest.me")).toEqual({ error: expect.stringContaining("No website was found") });
  });
});

describe("robots.txt", () => {
  it("allows everything when empty", () => expect(isAllowed("", "Googlebot", "/")).toBe(true));
  it("uses a crawler's own group over *", () => {
    const txt = "User-agent: *\nDisallow: /\n\nUser-agent: oai-searchbot\nDisallow: /private # note";
    expect(isAllowed(txt, "OAI-SearchBot", "/")).toBe(true);
    expect(isAllowed(txt, "OAI-SearchBot", "/private/x")).toBe(false);
    expect(isAllowed(txt, "PerplexityBot", "/")).toBe(false);
  });
  it("shares rules between stacked names, and treats an empty Disallow as open", () => {
    const txt = "User-agent: Googlebot\nUser-agent: Bingbot\nDisallow: /\nUser-agent: PerplexityBot\nDisallow:\nUser-agent: *\nDisallow: /";
    expect(isAllowed(txt, "Googlebot", "/")).toBe(false);
    expect(isAllowed(txt, "Bingbot", "/")).toBe(false);
    expect(isAllowed(txt, "PerplexityBot", "/")).toBe(true);
  });
  it("prefers the longest rule, and allow on a tie", () => {
    expect(isAllowed("User-agent: *\nDisallow: /\nAllow: /shop", "Bingbot", "/shop/1")).toBe(true);
    expect(isAllowed("User-agent: *\nDisallow: /a\nAllow: /a", "Bingbot", "/a")).toBe(true);
  });
  it("handles * and $", () => {
    const txt = "User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?s=\nDisallow: /$";
    expect(isAllowed(txt, "Bingbot", "/a/b.pdf")).toBe(false);
    expect(isAllowed(txt, "Bingbot", "/a/b.pdf?x")).toBe(true);
    expect(isAllowed(txt, "Bingbot", "/?s=hi")).toBe(false);
    expect(isAllowed(txt, "Bingbot", "/")).toBe(false);
    expect(isAllowed(txt, "Bingbot", "/about")).toBe(true);
  });
  it("does not stall on a hostile pattern", () => {
    const start = performance.now();
    isAllowed(`User-agent: *\nDisallow: /${"*a".repeat(5000)}$`, "Bingbot", `/${"a".repeat(4000)}b`);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

const filler = "We repair and service cars of every make for drivers across the city. ".repeat(6);
const page = (body: string, head = "") => ({ url: "https://www.shop.ng/", html: `<html><head>${head}</head><body>${body}</body></html>` });
const answer = (html: ReturnType<typeof page>, id: string) => analyse([html], "").answers.find((a) => a.id === id)?.found?.text ?? null;

describe("reading a site", () => {
  it("scores a complete site 100", () => {
    const ld = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "AutoRepair", name: "Ade Motors", telephone: "+234 801 234 5678",
          address: { "@type": "PostalAddress", streetAddress: "12 Allen Avenue", addressLocality: "Ikeja", addressCountry: "NG" },
          openingHoursSpecification: [{ dayOfWeek: ["Monday", "https://schema.org/Tuesday"], opens: "09:00", closes: "18:00" }],
        },
      ],
    };
    const r = analyse(
      [page(`<p>${filler}</p><p>Oil change from ₦25,000</p><h3>Do you fix brakes?</h3><h3>Do you tow?</h3>`, `<meta name="Description" content="Car repair in Ikeja"><script type="application/ld+json">${JSON.stringify(ld)}</script>`)],
      "",
    );
    expect(r.score).toBe(100);
    expect(r.host).toBe("shop.ng");
    expect(r.answers.map((a) => a.found?.text)).toEqual([
      "Car repair in Ikeja", "12 Allen Avenue, Ikeja, NG", "Monday, Tuesday 09:00 to 18:00", "+234 801 234 5678", "Oil change from ₦25,000", "Do you fix brakes? Do you tow?",
    ]);
    expect(r.facts).toMatchObject({ name: "Ade Motors", street: "12 Allen Avenue", city: "Ikeja" });
  });
  it("finds answers in plain text", () => {
    expect(answer(page("<footer>Visit us at 5B Adeola Odeku Street, Victoria Island</footer>"), "where")).toContain("5B Adeola Odeku Street");
    expect(answer(page("<p>Mon - Fri: 8am to 5pm</p>"), "open")).toBe("Mon - Fri: 8am to 5pm");
    expect(answer(page("<p>Open 24 hours</p>"), "open")).toBe("Open 24 hours");
    expect(answer(page("<p>Call 0801 234 5678 now</p>"), "contact")).toBe("0801 234 5678");
    expect(answer(page('<a href="mailto:hi%40shop.ng?subject=x">Write</a>'), "contact")).toBe("hi@shop.ng");
    expect(answer(page("<p>From N15,000</p>"), "price")).toBe("From N15,000");
  });
  it("does not invent answers", () => {
    const r = analyse([page("<h1>Welcome</h1><p>Since 1999 we have served 2,000 clients.</p><h2>Ready to start?</h2>")], "");
    expect(r.answers.filter((a) => a.found && a.id !== "what")).toEqual([]);
    expect(answer(page("<p>On Monday we launch. Article 12:30 of the sunny plan</p>"), "price")).toBeNull();
  });
  it("is not fooled by near misses found on real sites", () => {
    expect(answer(page("<p>Lagos and Abuja: delivery within 24 hours</p>"), "open")).toBeNull();
    expect(answer(page("<p>Money sent on Sunbury Road by 12:30</p>"), "open")).toBeNull();
    expect(answer(page("<p>36 Hours on St. Kitts</p>"), "where")).toBeNull();
    expect(answer(page('<a href="tel:+">Call</a>'), "contact")).toBeNull();
    expect(answer(page("<p>Advised on a US$2bn deal and $1.5 million loan, $18M series B, ₦3 billion</p>"), "price")).toBeNull();
    expect(answer(page("<p>27, Isaac John Street, GRA, Ikeja</p>"), "where")).toBe("27, Isaac John Street, GRA, Ikeja");
    expect(answer(page("<p>Lunch $12.50</p>"), "price")).toBe("Lunch $12.50");
    expect(answer(page("<p>Saturdays 10:00 - 14:00</p>"), "open")).toBe("Saturdays 10:00 - 14:00");
  });
  it("ignores text inside scripts and broken markup", () => {
    const r = analyse([page('<script>var p="₦5,000"</script><script type="application/ld+json">{broken</script><div id="root"></div>')], "");
    expect(r.answers.every((a) => a.found === null)).toBe(true);
    expect(r.readable).toBe(false);
  });
  it("shortens long text on screen but not in the fixes", () => {
    const long = "We fix cars. ".repeat(30).trim();
    const report = analyse([page("", `<meta name="description" content="${long}">`)], "");
    expect(report.answers[0].found?.text).toMatch(/…$/);
    expect(report.facts.description).toBe(long);
  });
  it("sees pages that are hidden from search", () => {
    expect(analyse([page("", '<meta name="robots" content="NOINDEX, follow">')], "").hidden).toBe("noindex");
    expect(analyse([{ ...page(""), robotsHeader: "nosnippet" }], "").hidden).toBe("nosnippet");
    expect(analyse([page("", '<meta name="robots" content="max-snippet:-1, index">')], "").hidden).toBeNull();
  });
  it("picks one useful page of each kind, on the same site", () => {
    const html = '<a href="/contact">C</a><a href="/contact-2">C</a><a href="/faq#x">F</a><a href="/pricing">P</a><a href="/about">A</a><a href="https://other.com/faq">O</a><a href="/menu.pdf">M</a><a href="mailto:a@b.c">contact</a>';
    expect(usefulLinks({ url: "https://shop.ng/", html })).toEqual(["https://shop.ng/contact", "https://shop.ng/faq", "https://shop.ng/pricing", "https://shop.ng/about"]);
  });
});

describe("limit", () => {
  it("stops a burst from one visitor, not from others, and resets", () => {
    for (let i = 0; i < 10; i++) expect(allowCheck("a", 1000)).toBe(true);
    expect(allowCheck("a", 1000)).toBe(false);
    expect(allowCheck("b", 1000)).toBe(true);
    expect(allowCheck("a", 62_000)).toBe(true);
  });
});

describe("hostile sites", () => {
  const big = 1_900_000;
  it.each([
    ["digits", `<p>${"1".repeat(big)}</p>`],
    ["words", `<p>${"12 Aa ".repeat(big / 6)}</p>`],
    ["price lines", `<p>$${"1".repeat(2900)}bn</p>`.repeat(big / 2910)],
    ["street lines", `<p>${"1 A ".repeat(700)}</p>`.repeat(big / 2810)],
    ["days",`<p>${"mon ".repeat(big / 4)}</p>`],
    ["phone link", `<a href="tel:${"1a".repeat(big / 2)}">x</a>`],
    ["address", `<address>${"a ".repeat(big / 2)}</address>`],
    ["question", `<h2>${"a".repeat(big)}</h2>`],
    ["open tags", "<div>".repeat(big / 5)],
    ["many links", '<a href="/contact">c</a>'.repeat(big / 24)],
    ["broken tags", "<".repeat(big)],
    ["open comments", "<!--".repeat(big / 4)],
    ["deep JSON", `<script type="application/ld+json">${"[".repeat(big / 2)}${"]".repeat(big / 2)}</script>`],
  ])("handles %s without stalling or crashing", (_, html) => {
    const start = performance.now();
    analyse([page(html)], "");
    usefulLinks(page(html));
    expect(performance.now() - start).toBeLessThan(3000);
  });
  it("reads a robots.txt with endless crawler names quickly", () => {
    const start = performance.now();
    isAllowed("User-agent: a\n".repeat(60_000) + "Disallow: /x\n".repeat(60_000), "Bingbot", "/");
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("unpacking", () => {
  it("stops a small file that unpacks into a huge one", async () => {
    const bomb = gzipSync(Buffer.alloc(200_000_000, "a"));
    const server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }).end(bomb));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as AddressInfo;
    // An IP address skips the name lookup, so this reaches the test server. parseSite refuses IP addresses for real input.
    const got = await fetchPage(new URL(`http://127.0.0.1:${port}/`), AbortSignal.timeout(10_000));
    server.close();
    expect(got.body).toHaveLength(MAX_BYTES);
  });
});

describe("fixes", () => {
  const none = { opens: "", closes: "" };
  const kit: Kit = {
    type: "HairSalon", url: "https://shop.ng/", name: "Bola & Co </script>", description: "Braids", phone: "0801", email: "", street: "1 A St", city: "Lagos", country: "",
    hours: { week: { opens: "09:00", closes: "18:30" }, sat: { opens: "12:00", closes: "" }, sun: none }, price: "",
  };
  it("writes markup the checker can read back, and cannot break out of the tag", () => {
    const tag = businessMarkup(kit);
    expect(tag.match(/<\/script>/g)).toHaveLength(1);
    const r = analyse([page("", tag)], "");
    expect(r.markup.every((m) => m.found)).toBe(true);
    expect(r.facts.name).toBe("Bola & Co </script>");
    expect(tag).not.toContain("email");
    expect(tag).not.toContain("Saturday");
  });
  it("writes an FAQ the checker can read back, with HTML escaped", () => {
    const html = faqHtml(kit);
    expect(html).toContain("Bola &amp; Co &lt;/script&gt;");
    expect(html).toContain("Monday to Friday, 9:00 am to 6:30 pm.");
    expect(answer(page(html), "faq")).not.toBeNull();
    expect(questions(kit).some((q) => q.question.includes("cost"))).toBe(false);
  });
  it("writes nothing when there is nothing to say", () => {
    expect(robotsLines([])).toBe("");
    expect(isAllowed(`User-agent: *\nDisallow: /\n\n${robotsLines(["PerplexityBot", "Bingbot"])}`, "Bingbot", "/")).toBe(true);
  });
});
