#!/usr/bin/env python3
"""Compare one of our pages with competitor pages, side by side. Standard library only.

  python3 page_compare.py --ours locations/tampa.html --site-dir /path/to/repo \
      --phrase "mobile mechanic" --town "Tampa" --out out/tampa  URL [URL ...]

--ours may be a file inside --site-dir or a live address. Writes <out>.md (table) and
<out>.json (everything found). robots.txt is obeyed; a site that refuses is listed as refused and
not retried another way. Numbers are clues, not targets: read the pages before copying anything.
"""
import argparse, collections, html, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request, urllib.robotparser
from html.parser import HTMLParser

UA = "Mozilla/5.0 (compatible; PageCompare/1.0)"
AGENT = "PageCompare"
MAKES = "Acura Audi BMW Buick Cadillac Chevrolet Chevy Chrysler Dodge Fiat Ford GMC Honda Hyundai Infiniti Jaguar Jeep Kia Lexus Lincoln Mazda Mercedes Mini Mitsubishi Nissan Porsche Ram Subaru Tesla Toyota Volkswagen Volvo".split()
SERVICES = {  # name: words that count as naming it
 "brakes": r"brakes?|rotors?|calipers?", "battery": r"batter(y|ies)", "alternator": r"alternators?", "starter": r"starters?",
 "AC": r"a/?c|air condition\w*", "oil change": r"oil changes?", "diagnostics": r"diagnos\w+", "pre-purchase inspection": r"pre[- ]?purchase|used car inspection|ppi",
 "tune-up": r"tune[- ]?ups?", "spark plugs": r"spark plugs?", "tires": r"tires?", "suspension": r"suspension|struts?|shocks?|control arms?", "transmission": r"transmissions?",
 "cooling": r"radiators?|coolant|water pumps?|thermostats?", "fuel pump": r"fuel pumps?", "belts": r"serpentine|timing belts?|drive belts?", "exhaust": r"exhaust|mufflers?|catalytic",
 "steering": r"power steering|tie rods?", "fleet": r"fleets?", "diesel": r"diesel", "jump start": r"jump[- ]?starts?", "lockout": r"lock ?outs?", "towing": r"tow(ing)?",
 "hybrid/EV": r"hybrids?|evs?|electric vehicles?", "key fobs": r"key fobs?|car keys?", "sensors": r"sensors?", "wheel bearings": r"(wheel )?bearings?"}
PROBLEMS = {"won't start": r"(won.?t|not|no|doesn.?t|does not|will not)[- ]start\w*", "clicking": r"click(s|ing)", "squeal": r"squeal\w*|squeak\w*", "grinding": r"grind\w*",
 "overheating": r"overheat\w*|runs? hot|running hot", "warm AC": r"(blow\w*|air) (warm|hot)|not (blowing )?cold|warm air", "engine light": r"(check|service) engine", "vibration": r"vibrat\w*|puls(e|ating|ation)",
 "soft pedal": r"(soft|spongy) (brake )?pedal", "leak": r"leak\w*", "misfire": r"misfir\w*", "stalling": r"stall\w*", "dimming lights": r"dim(ming)?\b", "smoke": r"smok(e|ing)", "flood": r"flood\w*", "rough idle": r"rough(ly)? idl\w*|running rough"}
OFFER = {"warranty": r"warrant(y|ies)", "24/7": r"24/7|24 hours|24-hour", "same day": r"same[- ]day", "text us": r"text us|call or text|call/text|text \(?\d", "book online": r"book (now|online|your|a)|schedule (online|now|service)",
 "ASE": r"\bASE\b", "insured": r"insured", "FL registration (MV no.)": r"\bMV[- #]?\d{4,6}\b", "years claim": r"\d+\+? years", "Spanish": r"espa.ol|mec.nico", "written estimate": r"written estimate"}
FRAME = {"site-header", "site-footer", "navbar", "nav-menu", "mobile-menu", "footer", "breadcrumb", "breadcrumbs", "cookie", "navigation", "contentinfo"}
SKIP = {"script", "style", "noscript", "svg", "template", "iframe"}
VOID = {"img", "br", "meta", "link", "input", "hr", "source", "area", "base", "col", "embed", "track", "wbr"}
BLOCK = {"p", "li", "div", "section", "tr", "td", "th", "h1", "h2", "h3", "h4", "h5", "br", "summary", "dt", "dd", "article", "button", "option", "label"}


class Page(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True)
        s.title = ""; s.meta = {}; s.canon = ""; s.heads = []; s.links = []; s.imgs = []; s.ld = []; s.main = []; s.all = []
        s.stack = []; s.cur = None; s.buf = None; s.first_tel = None; s.has_form = False; s.ld_on = False; s.in_title = False

    def handle_starttag(s, t, a):
        a = dict(a); cls = set(" ".join([a.get("class") or "", a.get("id") or "", a.get("role") or ""]).lower().split())
        if t == "script" and "ld+json" in (a.get("type") or ""): s.ld_on = True; s.ld.append("")
        if t == "title" and not s.title and "svg" not in [x[0] for x in s.stack]: s.in_title = True
        if t == "meta": s.meta[(a.get("name") or a.get("property") or "").lower()] = a.get("content") or ""
        if t == "link" and (a.get("rel") or "").lower() == "canonical": s.canon = a.get("href") or ""
        if t == "form": s.has_form = True
        if t == "img": s.imgs.append((a.get("src") or a.get("data-src") or "", (a.get("alt") or "").strip()))
        frame = t in ("nav", "header", "footer") or (t not in ("body", "html", "main") and bool(cls & FRAME))
        parent_frame = s.stack[-1][1] if s.stack else False
        if t == "a":
            h = a.get("href") or ""
            s.links.append((h, frame or parent_frame))
            if h.startswith("tel:") and s.first_tel is None: s.first_tel = len(" ".join(s.all).split())
        if t in BLOCK: s._brk()
        if t in ("h1", "h2", "h3"): s.cur = t; s.buf = []
        if t not in VOID: s.stack.append((t, frame or parent_frame, t in SKIP or (s.stack[-1][2] if s.stack else False)))

    def handle_startendtag(s, t, a):
        s.handle_starttag(t, a)
        if t not in VOID: s.handle_endtag(t)

    def _brk(s): s.main.append("\n")

    def handle_endtag(s, t):
        if t == "title": s.in_title = False
        if t == "script": s.ld_on = False
        if t == s.cur:
            x = re.sub(r"\s+", " ", " ".join(s.buf)).strip()
            if x: s.heads.append((t, x))
            s.cur = None
        for i in range(len(s.stack) - 1, -1, -1):
            if s.stack[i][0] == t: del s.stack[i:]; break
        if t in BLOCK: s._brk()

    def handle_data(s, d):
        if s.ld_on: s.ld[-1] += d; return
        if s.in_title: s.title += d; return
        if s.stack and s.stack[-1][2]: return
        if not d.strip(): return
        s.all.append(d)
        if s.cur: s.buf.append(d)
        if not (s.stack and s.stack[-1][1]): s.main.append(d)


def types(o, out):
    if isinstance(o, dict):
        t = o.get("@type"); out.extend(t if isinstance(t, list) else [t] if t else [])
        for v in o.values(): types(v, out)
    elif isinstance(o, list):
        for v in o: types(v, out)


def robots_ok(url, cache={}):
    p = urllib.parse.urlsplit(url); root = f"{p.scheme}://{p.netloc}"
    if root not in cache:
        rp = urllib.robotparser.RobotFileParser()
        try:
            r = urllib.request.urlopen(urllib.request.Request(root + "/robots.txt", headers={"User-Agent": UA}), timeout=15)
            rp.parse(r.read(300000).decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            if e.code in (401, 403): rp.disallow_all = True
            else: rp.allow_all = True
        except Exception: rp.allow_all = True
        cache[root] = rp
    return cache[root].can_fetch(AGENT, url)


def fetch(url):
    if not robots_ok(url): return None, url, "robots.txt refuses", ""
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html", "Accept-Language": "en-US"}), timeout=25)
        b = r.read(6_000_000).decode(r.headers.get_content_charset() or "utf-8", "replace")
        if re.search(r"sgcaptcha|cf-chl|captcha-delivery|Just a moment\.\.\.", b[:6000]): return None, r.geturl(), "bot check, skipped", ""
        return b, r.geturl(), "ok", r.headers.get("Last-Modified") or ""
    except urllib.error.HTTPError as e: return None, url, f"refused/failed HTTP {e.code}", ""
    except Exception as e: return None, url, f"failed: {str(e)[:60]}", ""


def named(d, text): return {k: n for k, r in d.items() if (n := len(re.findall(r"(?<!\w)(?:" + r + r")(?!\w)", text, re.I)))}


def analyse(src, url, phrase, town, lastmod=""):
    p = Page(); p.feed(src)
    main = re.sub(r"[ \t\r\f\v]+", " ", " ".join(p.main)); lines = [l.strip() for l in main.split("\n") if l.strip()]; main = "\n".join(lines)
    alltext = re.sub(r"\s+", " ", " ".join(p.all)); words = re.findall(r"[A-Za-z0-9$][\w'’$.,/-]*", main)
    ty = []; low = main.lower()
    for b in p.ld:
        try: types(json.loads(b), ty)
        except Exception: ty.append("(unreadable block)")
    host = re.sub(r"^www\.", "", urllib.parse.urlsplit(url).netloc)
    ins, outs = set(), set()
    for h, fr in p.links:
        u = urllib.parse.urlsplit(urllib.parse.urljoin(url, h))
        if u.scheme not in ("http", "https"): continue
        n = re.sub(r"^www\.", "", u.netloc)
        (ins if n == host else outs).add((u.path.rstrip("/") or "/") if n == host else n) if not (n == host and fr) else None
    qs = [t for _, t in p.heads if t.endswith("?")]
    dated = re.findall(r'"dateModified"\s*:\s*"([^"]+)"', src) or ([p.meta["article:modified_time"]] if p.meta.get("article:modified_time") else [])
    title = re.sub(r"\s+", " ", p.title).strip(); desc = re.sub(r"\s+", " ", p.meta.get("description", "")).strip()
    phones = re.findall(r"\(?\b\d{3}\)?[ .\-‑]?\d{3}[ .\-‑]\d{4}\b", " ".join(alltext.split()[:160]))
    rev = re.findall(r"[^.\n]{0,40}(?:\b[1-5]\.\d\b[^.\n]{0,25}(?:star|review|rating)|\b\d[\d,]*\+? ?(?:google |five[- ]star |5[- ]star )?reviews)[^.\n]{0,20}", alltext, re.I)
    cnt = collections.Counter(l for l in lines if len(l.split()) > 6)
    return {"url": url, "title": title, "title_len": len(title), "description": desc, "description_len": len(desc), "canonical": p.canon,
      "h1": [t for k, t in p.heads if k == "h1"], "h2": [t for k, t in p.heads if k == "h2"], "words": len(words), "words_repeated_lines": sum((n - 1) * len(l.split()) for l, n in cnt.items() if n > 1),
      "phrase_count": low.count(phrase.lower()), "town_count": low.count(town.lower()) if town else 0,
      "phrase_in_title": phrase.lower() in title.lower(), "phrase_in_h1": any(phrase.lower() in t.lower() for k, t in p.heads if k == "h1"),
      "services": named(SERVICES, main), "makes": [m for m in MAKES if re.search(rf"\b{m}\b", main)], "problems": named(PROBLEMS, main), "offers": named(OFFER, alltext),
      "prices": sorted(set(re.findall(r"\$ ?\d+(?:,\d{3})*(?:\.\d\d)?", main)), key=lambda x: float(re.sub(r"[^\d.]", "", x) or 0))[:25],
      "questions": list(dict.fromkeys(qs + [l for l in lines if l.endswith("?") and 3 < len(l.split()) < 25])), "schema": dict(collections.Counter(ty)),
      "links_in_body_internal": len(ins), "links_out_sites": sorted(outs), "photos": len(p.imgs), "photos_with_alt": sum(1 for _, a in p.imgs if a),
      "phone_early": phones[0] if phones else "", "tel_link_after_words": p.first_tel, "form": p.has_form, "reviews_shown": [r.strip() for r in rev[:4]],
      "last_modified": (dated[0] if dated else lastmod or "not given"), "text": main}


def inbound(site, target):
    """How many of our own files link to this page outside the menu and footer."""
    want = re.sub(r"(\.html|/index\.html)$", "", "/" + target.strip("/")); n = 0
    for d, dirs, fs in os.walk(site):
        dirs[:] = [x for x in dirs if not x.startswith(".") and x not in ("node_modules", "tools", "functions")]
        for f in fs:
            if not f.endswith(".html"): continue
            fp = os.path.join(d, f); rel = "/" + os.path.relpath(fp, site); p = Page(); p.feed(open(fp, encoding="utf-8").read())
            if re.sub(r"\.html$", "", rel) == want: continue
            n += any(not fr and re.sub(r"\.html$", "", urllib.parse.urlsplit(urllib.parse.urljoin("https://x" + rel, h)).path.rstrip("/")) == want for h, fr in p.links)
    return n


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--ours", required=True); a.add_argument("--site-dir"); a.add_argument("--phrase", required=True); a.add_argument("--town", default="")
    a.add_argument("--out", required=True); a.add_argument("--delay", type=float, default=2.0); a.add_argument("urls", nargs="*")
    o = a.parse_args(); rows = []; bad = []
    if o.ours.startswith("http"):
        s, u, st, lm = fetch(o.ours)
        if not s: sys.exit(f"our page: {st}")
        rows.append(analyse(s, u, o.phrase, o.town, lm))
    else:
        rows.append(analyse(open(os.path.join(o.site_dir or ".", o.ours), encoding="utf-8").read(), "https://ours.invalid/" + o.ours, o.phrase, o.town))
        if o.site_dir: rows[0]["linked_from_our_pages"] = inbound(o.site_dir, o.ours)
    for u in o.urls:
        s, f, st, lm = fetch(u)
        if s:
            r = analyse(s, f, o.phrase, o.town, lm)
            if r["words"] < 60: bad.append((u, f"only {r['words']} words without running scripts, not comparable"))
            else: rows.append(r)
        else: bad.append((u, st))
        time.sleep(o.delay)
    os.makedirs(os.path.dirname(os.path.abspath(o.out)), exist_ok=True)
    json.dump({"phrase": o.phrase, "town": o.town, "pages": rows, "skipped": bad}, open(o.out + ".json", "w"), indent=1, ensure_ascii=False)
    yes = lambda b: "yes" if b else "no"; j = lambda x: ", ".join(x) or "none"
    F = [("title", lambda r: f'{r["title"]} ({r["title_len"]})'), ("description", lambda r: f'{r["description"]} ({r["description_len"]})'), ("h1", lambda r: " // ".join(r["h1"])), ("h2 list", lambda r: "; ".join(r["h2"][:30])),
      ("words, main text", lambda r: f'{r["words"]} ({r["words_repeated_lines"]} repeated)'), (f'"{o.phrase}" used', lambda r: f'{r["phrase_count"]} (title {yes(r["phrase_in_title"])}, h1 {yes(r["phrase_in_h1"])})'), (f'"{o.town}" used', lambda r: r["town_count"]),
      ("services named", lambda r: j(r["services"])), ("makes named", lambda r: j(r["makes"])), ("problems named", lambda r: j(r["problems"])), ("offers and proof", lambda r: j(r["offers"])), ("prices", lambda r: j(r["prices"])),
      ("questions", lambda r: f'{len(r["questions"])}: ' + " / ".join(r["questions"][:10])), ("structured data", lambda r: j(r["schema"])), ("links to own pages in body", lambda r: r["links_in_body_internal"]), ("our pages linking here", lambda r: r.get("linked_from_our_pages", "")),
      ("sites linked out", lambda r: j(r["links_out_sites"][:8])), ("photos / with alt", lambda r: f'{r["photos"]} / {r["photos_with_alt"]}'), ("phone in first 160 words", lambda r: r["phone_early"] or "no"), ("form", lambda r: yes(r["form"])),
      ("reviews shown", lambda r: " / ".join(r["reviews_shown"]) or "none"), ("last modified", lambda r: r["last_modified"])]
    esc = lambda x: str(x).replace("|", "¦").replace("\n", " ")
    names = ["OURS"] + [urllib.parse.urlsplit(r["url"]).netloc + urllib.parse.urlsplit(r["url"]).path for r in rows[1:]]
    L = [f'# {o.ours} | phrase "{o.phrase}" | town "{o.town}" | {time.strftime("%Y-%m-%d")}', "", "| | " + " | ".join(names) + " |", "|" + "---|" * (len(names) + 1)]
    L += ["| " + n + " | " + " | ".join(esc(f(r)) for r in rows) + " |" for n, f in F]
    for key in ("services", "problems", "offers", "makes"):
        c = collections.Counter(k for r in rows[1:] for k in r[key]); miss = [f"{k} ({n} of {len(rows)-1})" for k, n in c.most_common() if k not in rows[0][key]]; only = [k for k in rows[0][key] if k not in c]
        L += ["", f"**{key}** they name and we do not: {j(miss)}. We name and none of them do: {j(only)}."]
    L += ["", "Skipped: " + (j([f"{u} ({w})" for u, w in bad]))]
    open(o.out + ".md", "w").write("\n".join(L) + "\n")
    print(f'{o.ours}: {len(rows)-1} compared, {len(bad)} skipped -> {o.out}.md')
    for r, n in zip(rows, names): print(f'  {r["words"]:>5} words  {r["title"][:80]}  [{n}]')
    for u, w in bad: print("  skipped", u, w)


if __name__ == "__main__": main()
