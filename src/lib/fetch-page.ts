import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, isIPv4, type LookupFunction } from "node:net";
import zlib from "node:zlib";

/** An error whose message is written for the person using the app. */
export class CheckError extends Error {}

export const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 5;

// Every IPv4 range that is not the public internet (IANA special-purpose registry).
const reserved = new BlockList();
for (const range of [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24",
  "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4",
]) {
  const [net, bits] = range.split("/");
  reserved.addSubnet(net, Number(bits));
}

export const isPublicIp = (ip: string) => isIPv4(ip) && !reserved.check(ip);

/** Turns what someone typed into an address that is safe to request. */
export function parseSite(input: string): URL {
  const typed = input.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    throw new CheckError("That is not a website address. Try something like example.com.");
  }
  if (typed.length > 2000 || !/^https?:$/.test(url.protocol) || url.username || url.password || url.port)
    throw new CheckError("Use a normal website address, like example.com.");
  if (!url.hostname.includes(".") || isIP(url.hostname) || url.hostname.startsWith("["))
    throw new CheckError("Use the site's name, like example.com.");
  url.hash = "";
  return url;
}

// The address is checked at the moment of connecting, so a name cannot pass the check and then point somewhere private.
const publicLookup: LookupFunction = (host, options, done) => {
  dns.lookup(host, { family: 4, all: true }, (error, found) => {
    if (error) return done(error, "", 4);
    if (!found.length || found.some((a) => !isPublicIp(a.address)))
      return done(Object.assign(new Error("not public"), { code: "ENOTPUBLIC" }), "", 4);
    if (options.all) done(null, found);
    else done(null, found[0].address, 4);
  });
};

export type Page = { url: string; status: number; headers: http.IncomingHttpHeaders; body: string };

function request(url: URL, signal: AbortSignal): Promise<Page> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(
      url,
      {
        agent: false,
        lookup: publicLookup,
        signal,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; Askable/1.0)",
          accept: "text/html,text/plain;q=0.9,*/*;q=0.5",
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "en",
        },
      },
      (res) => {
        const encoding = res.headers["content-encoding"];
        const unzip =
          encoding === "gzip" ? zlib.createGunzip() : encoding === "br" ? zlib.createBrotliDecompress() : encoding === "deflate" ? zlib.createInflate() : null;
        const stream = unzip ? res.pipe(unzip) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => {
          const charset = /charset=["']?([\w-]+)/i.exec(res.headers["content-type"] ?? "")?.[1] ?? "utf-8";
          let decoder = new TextDecoder();
          try {
            decoder = new TextDecoder(charset);
          } catch {
            // Unknown charset name: UTF-8 is the best guess.
          }
          resolve({ url: url.href, status: res.statusCode ?? 0, headers: res.headers, body: decoder.decode(Buffer.concat(chunks)) });
        };
        const take = (chunk: Buffer) => {
          chunks.push(chunk.subarray(0, MAX_BYTES - size));
          size += chunk.length;
          if (size < MAX_BYTES) return;
          // Stop unpacking at once, so a small file cannot unpack into a huge one.
          stream.off("data", take);
          if (unzip) {
            res.unpipe(unzip);
            unzip.destroy();
          }
          finish();
          req.destroy();
        };
        stream.on("data", take);
        stream.on("end", finish);
        stream.on("error", reject);
        res.on("error", reject);
      },
    );
    req.on("error", reject);
  });
}

/** Gets one page, following redirects. Each redirect goes through the same safety checks. */
export async function fetchPage(start: URL, signal: AbortSignal): Promise<Page> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const page = await request(url, signal);
    const next = page.headers.location;
    if (page.status < 300 || page.status > 399 || !next) return page;
    url = parseSite(new URL(next, url).href);
  }
  throw new CheckError("This site keeps redirecting, so it could not be read.");
}
