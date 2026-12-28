/** Business types from schema.org that small businesses use most. */
export const TYPES: [string, string][] = [
  ["LocalBusiness", "Other business"],
  ["AutoRepair", "Car repair"],
  ["Dentist", "Dentist"],
  ["GeneralContractor", "Building or contracting"],
  ["HairSalon", "Hair salon or barber"],
  ["Hotel", "Hotel"],
  ["LegalService", "Law firm"],
  ["MedicalClinic", "Clinic"],
  ["ProfessionalService", "Professional service"],
  ["RealEstateAgent", "Estate agent"],
  ["Restaurant", "Restaurant"],
  ["Store", "Shop"],
];

export const DAYS = {
  week: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  sat: ["Saturday"],
  sun: ["Sunday"],
};
export type DayKey = keyof typeof DAYS;
export const DAY_LABELS: Record<DayKey, string> = { week: "Monday to Friday", sat: "Saturday", sun: "Sunday" };

export type Kit = {
  type: string;
  url: string;
  name: string;
  description: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  country: string;
  hours: Record<DayKey, { opens: string; closes: string }>;
  price: string;
};

const has = (o: object) => Object.values(o).some(Boolean);
const drop = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Partial<T>;

/** A script tag to paste into the page. Empty fields are left out, never guessed. */
export function businessMarkup(k: Kit): string {
  const place = { streetAddress: k.street, addressLocality: k.city, addressCountry: k.country };
  const hours = (Object.keys(DAYS) as DayKey[])
    .filter((d) => k.hours[d].opens && k.hours[d].closes)
    .map((d) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DAYS[d], ...k.hours[d] }));
  const data = drop({
    "@context": "https://schema.org",
    "@type": k.type,
    name: k.name,
    description: k.description,
    url: k.url,
    telephone: k.phone,
    email: k.email,
    address: has(place) ? { "@type": "PostalAddress", ...drop(place) } : null,
    openingHoursSpecification: hours.length ? hours : null,
  });
  // Escaping < stops text such as </script> from ending the tag early.
  return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replaceAll("<", "\\u003c")}\n</script>`;
}

const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function clock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export type Question = { question: string; answer: string };

/** Only questions the person has given facts for. */
export function questions(k: Kit): Question[] {
  const name = k.name || "we";
  const verb = k.name ? "is" : "are";
  const place = [k.street, k.city, k.country].filter(Boolean).join(", ");
  const open = (Object.keys(DAYS) as DayKey[])
    .filter((d) => k.hours[d].opens && k.hours[d].closes)
    .map((d) => `${DAY_LABELS[d]}, ${clock(k.hours[d].opens)} to ${clock(k.hours[d].closes)}`);
  const reach = [k.phone && `Call ${k.phone}`, k.email && `email ${k.email}`].filter(Boolean).join(" or ");
  return [
    { question: `What does ${k.name || "your business"} do?`, answer: k.description },
    { question: `Where ${verb} ${name}?`, answer: place && `We are at ${place}.` },
    { question: `When ${verb} ${name} open?`, answer: open.length ? `${open.join(". ")}.` : "" },
    { question: `How much does it cost?`, answer: k.price },
    { question: `How do I contact ${k.name || "you"}?`, answer: reach && `${reach[0].toUpperCase()}${reach.slice(1)}.` },
  ].filter((q) => q.answer);
}

export function faqHtml(k: Kit): string {
  const items = questions(k).map((q) => `  <h3>${escape(q.question)}</h3>\n  <p>${escape(q.answer)}</p>`);
  return items.length ? `<section>\n  <h2>Common questions</h2>\n${items.join("\n")}\n</section>` : "";
}

export const robotsLines = (bots: string[]) => (bots.length ? `${bots.map((b) => `User-agent: ${b}`).join("\n")}\nAllow: /` : "");
