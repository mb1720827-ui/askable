import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Answer } from "@/lib/analyse";
import { CheckForm } from "./check-form";
import { ReportView } from "./report";
import { Transcript } from "./transcript";

export const maxDuration = 60;

const siteFrom = async (props: PageProps<"/">) => [(await props.searchParams).site].flat()[0]?.trim() ?? "";

export async function generateMetadata(props: PageProps<"/">): Promise<Metadata> {
  const site = await siteFrom(props);
  return site ? { title: `${site.slice(0, 80)} checked by Askable`, robots: { index: false } } : {};
}

const example: Answer[] = [
  { id: "open", question: "When are they open?", found: { text: "Tuesday to Saturday, 9:00 am to 7:00 pm", page: "" }, tip: "" },
  { id: "price", question: "How much does it cost?", found: null, tip: "Give a price, a starting price or a range for your main services." },
];

export default async function Page(props: PageProps<"/">) {
  const site = await siteFrom(props);
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:px-8">
      <header className="py-3">
        <Link href="/" className="display inline-flex min-h-11 items-center text-2xl">
          Askable
        </Link>
      </header>
      <main className="grow pt-4 pb-20 sm:pt-10">
        {site ? (
          <div className="space-y-12">
            <div className="max-w-xl">
              <CheckForm site={site} />
            </div>
            <Suspense
              key={site}
              fallback={
                <div role="status">
                  <h1 className="display text-4xl [overflow-wrap:anywhere] sm:text-6xl">Reading {site.slice(0, 80)}</h1>
                  <p className="mt-4 text-lg">This takes up to 30 seconds on slow sites.</p>
                </div>
              }
            >
              <ReportView site={site} />
            </Suspense>
          </div>
        ) : (
          <div className="grid gap-14 lg:grid-cols-[3fr_2fr] lg:gap-20">
            <div className="space-y-7">
              <h1 className="display text-5xl sm:text-7xl">Can AI answer questions about your business?</h1>
              <p className="max-w-prose text-lg sm:text-xl">
                People now ask ChatGPT, Claude and Google for a shop, a clinic or a mechanic. Askable checks whether your website gives them the answers, then
                writes the parts that are missing.
              </p>
              <CheckForm site="" />
              <p className="text-soft">Free, with no account. Askable reads public pages only and does not store them.</p>
            </div>
            <section aria-label="Example report" className="space-y-7 lg:pt-3">
              <p className="text-soft">Example: a hair salon&apos;s website</p>
              <Transcript answers={example} />
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
