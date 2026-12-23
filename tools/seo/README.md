# Monthly search check (first Monday, about 30 minutes)

Compares our pages with the pages that rank above us. Python 3 only, nothing to install, no keys.
`/tools` is not part of the public site.

1. **Google Search Console, Performance, Pages.** Clicks per page, last 28 days against the 28 before. This is the one number that matters.
   Then Queries: many impressions and a position of 5 to 15 is the next page to improve.
2. **Search Console, Pages.** Look for town pages marked "crawled, currently not indexed".
3. **Rivals.** `tools/seo/run_all.sh` reads 15 of our pages and the rival pages listed in it (about 6 minutes).
   Results: `tools/seo/out/*.md`. Read the "they name and we do not" lines. Some rivals refuse the script; skip them.
   Short view of a few: `cd tools/seo && python3 brief.py tampa ftl`
4. **Copies.** `python3 tools/seo/overlap.py . locations` shows how alike our town pages are. Aim for under 30%.
5. **Google listings.** New reviews, average of the last 10, calls. These decide more than page text.
6. After any edit: `node tools/check.mjs`

Only claim what a branch has confirmed. `python3 tools/seo/dump.py locations/tampa.html` prints a page as plain text for reading.

Start point, December 23, 2026 (mobile, regular results): Fort Lauderdale page 4th for "mobile mechanic fort lauderdale".
If it stays below 6th for two weeks, compare it with the old page: `git show 9e7e5b7:locations/fort-lauderdale.html`.
