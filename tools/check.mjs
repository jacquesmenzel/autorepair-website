// Checks every page before it goes live. Run from anywhere: node tools/check.mjs
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', 'tools', '.wrangler']);
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p); else files.push(relative(ROOT, p));
  }
})(ROOT);
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

const problems = [];
const bad = (file, what) => problems.push(`${file}: ${what}`);

const BANNED = [
  [/complete mobile auto repair/i, 'old heading "Complete Mobile Auto Repair"'],
  [/24\s*\/\s*7|24 hours a day|around the clock/i, '24/7 claim'],
  [/\bASE\b|\bA\.S\.E\b/, 'ASE claim'],
  [/\b(fully |we are |we're )(insured|bonded)\b|licensed (and|&amp;|&) insured/i, 'insurance claim'],
  [/\bwarranted\b|\b(our|lifetime|parts? and labor|\d+[- ](month|year|mile)s?) (warranty|guarantee)/i, 'warranty claim'],
  [/\b(for|with) (over |more than )?\d+\+? years|\d+\+? years (of|in) (experience|business|service)|decades of|since (19|20)\d\d, we/i, 'years-in-business claim'],
  [/\b(\d[\d,]*\+?|thousands of|hundreds of) (happy |satisfied )?(customers|drivers served|cars repaired|vehicles serviced|repairs completed)/i, 'customer-count claim'],
  [/\b(arrive|there|to you|respon\w+|dispatch\w*)\b[^.]{0,25}\b(in|within|under) (about )?\d+(\s*[-–]\s*\d+)? ?min/i, 'response-minutes claim'],
  [/24 horas|garant[ií]a|a[nñ]os de experiencia|asegurad[oa]s|hablamos español|se habla español/i, 'Spanish claim'],
  [/DOT (inspection|compliant|certif)|DOT-compliant|(we|can) (delete|remove) (the |your )?(DPF|EGR|DEF|emissions)/i, 'diesel claim'],
  [/27-point|scheduled time, period|credited toward|priority (response|scheduling)|free (upfront )?quote|no extra charge/i, 'unconfirmed promise'],
  [/lower overhead|shop markup|better price|lower prices|cost less overall|competitive (prices|quotes)|cheaper than (a |the )?(shop|dealer|traditional)|less than (traditional|dealer)|save(s)? thousands|pass (our|the) savings/i, 'cheaper-than-a-shop claim'],
  [/plug[- ](and|&)[- ]patch|condition ratings|written report|photo documentation/i, 'unconfirmed service'],
  [/torque specs perform|8 articles|load more articles/i, 'leftover'],
  [/we know [^.]{0,40}traffic|strategically located|expertise matters|main roads we use|local landmarks near/i, 'filler reason'],
];
const NUMBER = {
  tampa: { name: 'Tampa', re: /(?:\+?1[-. ]?)?\(?813\)?[-. ]*308[-. ]*0288/ },
  ftl: { name: 'Fort Lauderdale', re: /(?:\+?1[-. ]?)?\(?954\)?[-. ]*204[-. ]*0658/ },
};
const TAMPA_TOWNS = ['tampa', 'brandon', 'clearwater', 'dunedin', 'largo', 'pinellas-park', 'plant-city', 'riverview',
  'st-petersburg', 'temple-terrace', 'wesley-chapel'];
const metroOf = (f) => {
  if (f === 'services/car-wont-start-tampa.html') return 'tampa';
  if (f === 'services/car-wont-start-fort-lauderdale.html') return 'ftl';
  const town = f.match(/^locations\/(.+)\.html$/);
  return town ? (TAMPA_TOWNS.includes(town[1]) ? 'tampa' : 'ftl') : null;
};
const exists = (path) => {
  const p = decodeURIComponent(path.split(/[?#]/)[0]);
  if (p === '' || p === '/') return existsSync(join(ROOT, 'index.html'));
  if (/\.\w+$/.test(p)) return existsSync(join(ROOT, p));
  return existsSync(join(ROOT, p.replace(/\/$/, '') + (p.endsWith('/') ? '/index.html' : '.html')));
};

const EMOJI = /[\u{1F000}-\u{1FAFF}←-⇿⌀-⏿■-➿⬀-⯿️]/u;
const ICON_CLASS = /class="[^"]*\b(?:[\w-]*icon|badge-dot|scroll-indicator|step-connector|category-arrow|fa[srb]?|material-icons)\b[^"]*"/;

for (const f of files.filter((x) => /\.(html|css|js|svg)$/.test(x) && !x.startsWith('functions/'))) {
  const t = read(f);
  if (/gradient/i.test(t)) bad(f, 'color gradient');
  if (/\.(html|js)$/.test(f)) {
    if (/<svg\b/i.test(t)) bad(f, 'icon (inline svg)');
    if (/<i\b[^>]*class=/i.test(t) || ICON_CLASS.test(t)) bad(f, 'icon element');
    const e = t.match(EMOJI);
    if (e) bad(f, `emoji or symbol ${e[0]}`);
  }
  if (f.endsWith('.css')) for (const m of t.matchAll(/url\(['"]?(\/[^'")]+)/g)) if (!exists(m[1])) bad(f, `missing file ${m[1]}`);
}

const blogIndex = read('blog/index.html');
for (const f of files) {
  const m = f.match(/^blog\/(.+)\.html$/);
  if (m && m[1] !== 'index' && !blogIndex.includes(`href="/blog/${m[1]}"`)) bad('blog/index.html', `article not listed: ${m[1]}`);
}

const sitemap = read('sitemap.xml');
for (const f of files.filter((x) => x.endsWith('.html') && x !== '404.html')) {
  const url = 'https://autorepairmobilemechanic.com/' + f.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
  if (!sitemap.includes(`<loc>${url}</loc>`)) bad('sitemap.xml', `page not listed: ${url}`);
}
for (const m of sitemap.matchAll(/<loc>https:\/\/autorepairmobilemechanic\.com([^<]*)<\/loc>/g)) if (!exists(m[1])) bad('sitemap.xml', `no such page: ${m[1]}`);

const titles = new Map();
const pages = files.filter((f) => f.endsWith('.html'));
for (const f of pages) {
  const t = read(f);
  // Word-level checks also cover the description and the structured data. Reviews are quoted word for word, so skip them.
  const words = t.replace(/<blockquote>.*?<\/blockquote>/gs, '').replace(/<style.*?<\/style>/gs, '').replace(/<\/?(a|strong|em|b)\b[^>]*>/g, '');
  for (const [re, what] of BANNED) { const m = words.match(re); if (m) bad(f, `${what}: "${m[0]}"`); }

  for (const m of t.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
    const u = m[1].replace(/^https:\/\/autorepairmobilemechanic\.com(?=\/|$)/, '') || '/';
    if (u.startsWith('/')) { if (!exists(u)) bad(f, `broken link or image ${m[1]}`); }
    else if (u.startsWith('#')) { if (u.length > 1 && !t.includes(`id="${u.slice(1)}"`)) bad(f, `broken jump link ${u}`); }
    else if (!/^(https?:|tel:|mailto:|data:)/.test(u)) bad(f, `relative or empty link "${m[1]}"`);
  }
  for (const m of t.matchAll(/content="https:\/\/autorepairmobilemechanic\.com(\/images\/[^"]+)"/g)) if (!exists(m[1])) bad(f, `broken share image ${m[1]}`);
  for (const m of t.matchAll(/<(a|button)\b[^>]*>\s*<\/\1>/g)) bad(f, `empty ${m[1]}: ${m[0].slice(0, 80)}`);
  for (const m of t.matchAll(/href="tel:([^"]*)"/g)) if (!/^\+?1?(8133080288|9542040658)$/.test(m[1])) bad(f, `unknown number tel:${m[1]}`);

  for (const m of t.matchAll(/onclick="(\w+)/g)) if (!new RegExp(`function ${m[1]}\\b`).test(t)) bad(f, `button that does nothing: ${m[1]}`);

  const metro = metroOf(f);
  if (metro) {
    const other = metro === 'tampa' ? 'ftl' : 'tampa';
    if (NUMBER[other].re.test(t)) bad(f, `${NUMBER[metro].name} page has the ${NUMBER[other].name} number`);
    if (!NUMBER[metro].re.test(t)) bad(f, `no ${NUMBER[metro].name} number`);
    if (!t.includes(`data-metro="${metro}"`)) bad(f, 'data-metro is missing or wrong, so the message panel offers the wrong number');
  }

  if (f === 'index.html' || f.startsWith('locations/')) {
    const h1 = (t.match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1] || '').replace(/<[^>]+>/g, '');
    if (!/mobile mechanic/i.test(h1)) bad(f, `"mobile mechanic" is not in the h1: ${h1.trim()}`);
    if (!/mobile mechanic/i.test(t.match(/<title>([^<]*)/)?.[1] || '')) bad(f, '"mobile mechanic" is not in the title');
  }

  const title = t.match(/<title>([^<]*)<\/title>/)?.[1].trim();
  if (!title) bad(f, 'no title');
  else if (titles.has(title)) bad(f, `same title as ${titles.get(title)}`);
  else titles.set(title, f);
  if (!/<meta name="description" content="[^"]{20,}"/.test(t)) bad(f, 'no description');
}

if (problems.length) {
  console.log(problems.join('\n'));
  console.log(`\nFAILED: ${problems.length} problem(s) in ${pages.length} pages`);
  process.exit(1);
}
console.log(`OK: ${pages.length} pages, ${files.length} files. No gradients, icons, banned claims, broken links or images, crossed phone numbers, duplicate titles or missing descriptions.`);
