import { headers } from "next/headers";
import { checkSite } from "@/lib/check";
import { allowCheck } from "@/lib/limit";
import { Copy } from "./copy";
import { Fixes } from "./fixes";
import { Transcript } from "./transcript";

function State({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      <svg aria-hidden="true" viewBox="0 0 24 24" className={`mt-0.5 size-6 shrink-0 ${ok ? "text-good" : "text-alert"}`} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <path d={ok ? "M4.5 12.5l5 5 10-11" : "M6 6l12 12M18 6L6 18"} />
      </svg>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </li>
  );
}

export async function ReportView({ site }: { site: string }) {
  const h = await headers();
  const result = allowCheck(h.get("x-real-ip") ?? "local")
    ? await checkSite(site)
    : { error: "That is a lot of checks in a short time. Wait a minute, then try again." };

  if ("error" in result)
    return (
      <div role="alert" className="max-w-2xl rounded-lg border-2 border-alert p-5">
        <h1 className="display text-2xl">Could not check this site</h1>
        <p className="mt-2 text-lg">{result.error}</p>
      </div>
    );

  const r = result.report;
  const answered = r.answers.filter((a) => a.found).length;
  const blocked = r.bots.filter((b) => !b.allowed).map((b) => b.name);
  return (
    <div className="space-y-16">
      <div className="max-w-3xl space-y-5">
        <h1 className="display text-4xl [overflow-wrap:anywhere] sm:text-6xl">
          {r.host} answers {answered} of {r.answers.length} customer questions
        </h1>
        <p className="text-xl">
          Score: <strong className="tabular-nums">{r.score} out of 100</strong>
        </p>
        <details>
          <summary className="link w-fit cursor-pointer py-2">How the score works</summary>
          <p className="mt-2 max-w-prose">
            Six questions, 8 points each. Five AI search crawlers allowed in, 4 points each. Page allowed in search results, 10. Text readable without
            JavaScript, 10. Business details in markup, 3 points each for name, address, phone and hours. This is Askable&apos;s own score. No AI company uses
            it, and a high score does not promise that an assistant will recommend you.
          </p>
        </details>
        <Copy label="Copy link to this report" />
      </div>

      <div className="grid gap-16 lg:grid-cols-[3fr_2fr] lg:gap-14">
        <section>
          <h2 className="sr-only">Customer questions</h2>
          <Transcript answers={r.answers} home={r.url} />
          <p className="mt-9 max-w-prose text-soft">
            Askable reads your page and up to four pages it links to, and matches patterns such as prices and street names. If a highlighted match is
            wrong, treat that question as unanswered.
          </p>
        </section>

        <div className="space-y-12">
          <section>
            <h2 className="display text-2xl">Can AI search get in?</h2>
            <ul className="mt-2 divide-y divide-line">
              {r.bots.map((b) => (
                <State key={b.name} ok={b.allowed}>
                  <strong>{b.who}</strong> {b.allowed ? "is allowed in" : `is blocked by robots.txt (${b.name})`}
                </State>
              ))}
              <State ok={!r.hidden}>
                {r.hidden ? (
                  <>
                    <strong>Your page tells search engines to stay away.</strong> Remove <code>{r.hidden}</code> from its robots setting.
                  </>
                ) : (
                  "Your page may appear in search results"
                )}
              </State>
              <State ok={r.readable}>
                {r.readable ? (
                  "Your text can be read without JavaScript"
                ) : (
                  <>
                    <strong>
                      Only {r.words} {r.words === 1 ? "word" : "words"} can be read without JavaScript.
                    </strong>{" "}
                    Some crawlers will see an almost empty page.
                  </>
                )}
              </State>
            </ul>
          </section>
          <section>
            <h2 className="display text-2xl">Details in your markup</h2>
            <ul className="mt-2 divide-y divide-line">
              {r.markup.map((m) => (
                <State key={m.label} ok={m.found}>
                  {m.label}
                  {m.found ? "" : " is missing"}
                </State>
              ))}
            </ul>
            <p className="mt-3 text-soft">
              Helpful, not required. Google says its AI features need{" "}
              <a className="link" href="https://developers.google.com/search/docs/fundamentals/ai-optimization-guide" target="_blank" rel="noreferrer">
                no special markup
              </a>
              .
            </p>
          </section>
        </div>
      </div>

      <section className="space-y-6 border-t border-line pt-12">
        <h2 className="display text-4xl">Fix the gaps</h2>
        <Fixes key={r.url} facts={r.facts} url={r.url} blocked={blocked} />
      </section>
    </div>
  );
}
