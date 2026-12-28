"use client";

import { useState } from "react";
import type { Facts } from "@/lib/analyse";
import { DAY_LABELS, TYPES, businessMarkup, faqHtml, robotsLines, type DayKey, type Kit } from "@/lib/kit";
import { Copy } from "./copy";

const NO_HOURS = { opens: "", closes: "" };

function Block({ title, note, code }: { title: string; note: string; code: string }) {
  return (
    <section className="space-y-3">
      <h3 className="display text-2xl">{title}</h3>
      <p>{note}</p>
      <pre tabIndex={0} aria-label={title} className="max-h-96 overflow-auto rounded-lg border border-line bg-sheet p-4 text-sm leading-relaxed">
        <code>{code}</code>
      </pre>
      <Copy label="Copy" text={code} main />
    </section>
  );
}

export function Fixes({ facts, url, blocked }: { facts: Facts; url: string; blocked: string[] }) {
  const [kit, setKit] = useState<Kit>({ ...facts, url, type: "LocalBusiness", price: "", hours: { week: NO_HOURS, sat: NO_HOURS, sun: NO_HOURS } });
  const set = (key: keyof Kit, value: string) => setKit({ ...kit, [key]: value });
  const setHour = (day: DayKey, key: "opens" | "closes", value: string) =>
    setKit({ ...kit, hours: { ...kit.hours, [day]: { ...kit.hours[day], [key]: value } } });
  const half = (day: DayKey) => Boolean(kit.hours[day].opens) !== Boolean(kit.hours[day].closes);

  const text = (key: Exclude<keyof Kit, "hours">, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`fix-${key}`} className="font-semibold">
        {label}
      </label>
      <input id={`fix-${key}`} className="field" value={kit[key]} maxLength={300} onChange={(e) => set(key, e.target.value)} {...more} />
    </div>
  );
  const faq = faqHtml(kit);

  return (
    <div className="grid gap-12 lg:grid-cols-2 lg:gap-14">
      <div className="space-y-5">
        <p>Askable filled in what it could find. Correct it and add the rest. Nothing you type here leaves your browser.</p>
        <div>
          <label htmlFor="fix-type" className="font-semibold">
            Type of business
          </label>
          <select id="fix-type" className="field" value={kit.type} onChange={(e) => set("type", e.target.value)}>
            {TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {text("name", "Business name")}
        {text("description", "What you do, in one sentence")}
        {text("street", "Street address")}
        <div className="grid grid-cols-2 gap-3">
          {text("city", "City")}
          {text("country", "Country")}
        </div>
        {text("phone", "Phone number", { type: "tel" })}
        {text("email", "Email", { type: "email" })}
        {text("price", "What you charge", { placeholder: "Haircuts start from ₦5,000." })}
        <fieldset className="space-y-4">
          <legend className="font-semibold">Opening hours</legend>
          {(Object.keys(DAY_LABELS) as DayKey[]).map((day) => (
            <div key={day}>
              <p id={`day-${day}`}>{DAY_LABELS[day]}</p>
              <div className="flex items-center gap-3">
                <input type="time" className="field" aria-label={`${DAY_LABELS[day]} opens`} value={kit.hours[day].opens} onChange={(e) => setHour(day, "opens", e.target.value)} />
                <span className="mt-1.5">to</span>
                <input type="time" className="field" aria-label={`${DAY_LABELS[day]} closes`} value={kit.hours[day].closes} onChange={(e) => setHour(day, "closes", e.target.value)} />
              </div>
              {half(day) && <p className="mt-1.5 text-alert">Add both times, or this day is left out.</p>}
            </div>
          ))}
          <p className="text-soft">Leave a day empty if you are closed.</p>
        </fieldset>
      </div>

      <div className="min-w-0 space-y-12">
        {blocked.length > 0 && (
          <Block
            title="Let AI search in"
            note="Add these lines to robots.txt. If your file already names one of these crawlers, change that part instead. Crawlers named here stop following your general rules, so repeat any private folders you want to keep blocked."
            code={robotsLines(blocked)}
          />
        )}
        {faq && (
          <Block
            title="Common questions section"
            note="Paste this where visitors can see it, such as the bottom of your home page. This matters most, because it puts the answers in plain text."
            code={faq}
          />
        )}
        <Block
          title="Business markup"
          note="Paste this into your home page's code. It states your details in a form search engines read without guessing. Only include details that visitors can also see on the page."
          code={businessMarkup(kit)}
        />
      </div>
    </div>
  );
}
