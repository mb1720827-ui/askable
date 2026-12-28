import type { Answer } from "@/lib/analyse";

/** Customer questions, each with the words found on the site or a visible gap. */
export function Transcript({ answers, home }: { answers: Answer[]; home?: string }) {
  return (
    <ol className="space-y-9">
      {answers.map((a, i) => (
        <li key={a.id}>
          <h3 className="display text-2xl sm:text-3xl">{a.question}</h3>
          {a.found ? (
            <div className="mt-3 text-lg leading-relaxed">
              <p className="pl-[0.3em]">
                <q className="mark [quotes:none]" style={{ "--i": i } as React.CSSProperties}>
                  {a.found.text}
                </q>
              </p>
              {home && (
                <p className="mt-1.5 text-base text-soft [overflow-wrap:anywhere]">
                  Found on{" "}
                  <a className="link" href={a.found.page} target="_blank" rel="noreferrer nofollow">
                    {a.found.page === home ? "the page you entered" : decode(new URL(a.found.page).pathname)}
                  </a>
                </p>
              )}
            </div>
          ) : (
            <div className="mt-3 rounded-lg border-2 border-dashed border-alert px-4 py-3">
              <p className="text-lg font-semibold text-alert">No answer found</p>
              <p className="mt-1">{a.tip}</p>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

function decode(path: string) {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}
