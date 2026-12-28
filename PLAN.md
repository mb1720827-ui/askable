# Askable

Paste a business website. Askable looks for the answers customers ask AI assistants for, checks that AI search crawlers are allowed in, and writes the missing parts.

Goal: a working first version that opens in a browser, deployed to Vercel.

## Features

1. Check a website: the home page, `robots.txt`, and up to four useful pages it links to.
2. Show six customer questions, each with the answer found on the site, or a gap.
3. Show which AI search crawlers the site lets in, and whether the page is hidden or needs JavaScript.
4. Give a score out of 100 with the points explained.
5. Write the fixes: business markup, an FAQ section and `robots.txt` lines, filled in with what was found.
6. Share a report by link.

## Screens

- Home: the address box and an example.
- Report: questions and answers, crawler access, score, fixes.

## Tech stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4, node-html-parser, Vitest. The check runs on the server. No database, account or API key.

## Checklist

- [x] 1. Project setup, builds and runs
- [x] 2. Safe page fetching, with tests
- [x] 3. Reading robots.txt, pages and markup, and scoring, with tests
- [x] 4. Writing the fixes, with tests
- [x] 5. Home and report screens
- [x] 6. Every main feature tested in a real browser, phone size, with real sites
- [x] 7. README
- [x] 8. Deployed to Vercel and checked live: https://askable-amber.vercel.app

## Facts used, and where they come from (read 28 December 2026)

- ChatGPT search: sites that block `OAI-SearchBot` are not shown in its search answers. [OpenAI](https://developers.openai.com/api/docs/bots)
- Claude: blocking `Claude-SearchBot` may reduce visibility in search results. [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)
- Perplexity recommends allowing `PerplexityBot`. [Perplexity](https://docs.perplexity.ai/docs/resources/perplexity-crawlers)
- Google AI features need an indexed page that may show a snippet. No special file or markup is needed, and Google ignores `llms.txt`. [Google](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)
- Google stopped showing FAQ rich results on 7 May 2026, so the FAQ fix is plain page text, not FAQ markup. [Google](https://developers.google.com/search/updates)

## Decisions

- The app says whether a site answers questions and lets crawlers in. It never claims a site will be recommended, because nobody outside the AI companies can know that.
- The score is Askable's own. The report says so.
- Training crawlers such as `GPTBot` are not scored: blocking them does not remove a site from AI search.
- Answers are found with fixed rules, not an AI model, so checks are free and text shown is always from the site.
- The server only connects to public IPv4 addresses on the normal web ports, and checks this on every redirect.
- Pages are capped at 2 MB unpacked, and one visitor gets 10 checks a minute.
- Design: customer questions in large type, with the words found on the site marked like highlighter pen and a dashed box where the answer is missing.

## Needs Temi

- Decide whether the GitHub repository should be public. It is private for now.
- Try the app once on a real phone.
