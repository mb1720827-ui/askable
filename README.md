# Askable

Live: https://askable-amber.vercel.app

Can AI answer questions about your business? Paste a website address. Askable looks for the answers customers ask ChatGPT, Claude and Google for, shows the gaps, and writes the missing parts.

- Six customer questions, each with the words found on your site or a gap to fill.
- Which AI search crawlers your `robots.txt` lets in, and whether the page needs JavaScript.
- A score out of 100, with the points explained.
- Ready-to-paste fixes: an FAQ section, business markup and `robots.txt` lines.
- Reports you can share by link.

Askable does not promise that an assistant will recommend a site. The score is its own. It needs no account, database or API key, and it does not store the pages it reads.

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Check it

```bash
npx vitest run
npx tsc --noEmit
npx eslint
npx next build
```

The facts it relies on, with links, are in [PLAN.md](PLAN.md).
