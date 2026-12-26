// Runs before every page (not images, css or js: see _routes.json).
//   1. One address for the site: www and the pages.dev copy go to autorepairmobilemechanic.com.
//   2. Old WordPress addresses go to the page that replaced them.
// Redirects live here, not in a _redirects file: Cloudflare does not apply _redirects to requests a
// Function handles (developers.cloudflare.com/pages/configuration/redirects).

const HOST = "autorepairmobilemechanic.com";
const DUPLICATE_HOSTS = new Set([`www.${HOST}`, "autorepairmobilemechanic.pages.dev"]);

const TAMPA = "/locations/tampa";
const FTL = "/locations/fort-lauderdale";

// Town pages that exist today, by the name the old site used.
const TOWNS = {
  tampa: TAMPA, brandon: "/locations/brandon", clearwater: "/locations/clearwater", dunedin: "/locations/dunedin",
  largo: "/locations/largo", "pinellas-park": "/locations/pinellas-park", "plant-city": "/locations/plant-city",
  riverview: "/locations/riverview", "st-petersburg": "/locations/st-petersburg", "saint-petersburg": "/locations/st-petersburg",
  "temple-terrace": "/locations/temple-terrace", "wesley-chapel": "/locations/wesley-chapel",
  "fort-lauderdale": FTL, "coconut-creek": "/locations/coconut-creek", "coral-springs": "/locations/coral-springs",
  davie: "/locations/davie", "deerfield-beach": "/locations/deerfield-beach", hollywood: "/locations/hollywood-fl",
  lauderhill: "/locations/lauderhill", margate: "/locations/margate", miramar: "/locations/miramar",
  "oakland-park": "/locations/oakland-park", "pembroke-pines": "/locations/pembroke-pines", plantation: "/locations/plantation",
  "pompano-beach": "/locations/pompano-beach", pompano: "/locations/pompano-beach", sunrise: "/locations/sunrise",
  tamarac: "/locations/tamarac", weston: "/locations/weston",
  // Old South Florida towns with no page of their own: the nearest city page.
  doral: FTL, "coral-gables": FTL, hallandale: FTL, "hallandale-beach": FTL, "miami-lakes": FTL, miami: FTL,
  "miami-beach": FTL, hialeah: FTL, aventura: FTL, "boca-raton": FTL, "wilton-manors": FTL, "dania-beach": FTL,
  "miami-gardens": FTL, "north-lauderdale": FTL, "lauderdale-lakes": "/locations/lauderhill", "lighthouse-point": FTL, parkland: FTL,
};

const PAGES = {
  "/city": "/", "/city/index": "/", "/index": "/", "/home": "/",
  "/about-3": "/about", "/about-us": "/about", "/contact-us": "/contact",
  "/sitemap_index.xml": "/sitemap.xml", "/wp-sitemap.xml": "/sitemap.xml",
};

export function newPath(pathname) {
  let p = pathname.toLowerCase().replace(/\/{2,}/g, "/").replace(/\.html$/, "");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  if (PAGES[p]) return PAGES[p];
  const town = p.match(/^\/(?:city|locations-\d+|locations|)\/?([a-z-]+?)-fl(?:-\d+)?$/);
  if (town && TOWNS[town[1]] && p !== TOWNS[town[1]]) return TOWNS[town[1]];
  // An old broken link ran several folders together: /services/x/blog/locations/services/y is /services/y.
  const tangled = p.match(/^\/services\/[a-z0-9-]+\/(?:blog|locations|services)\/.*?services\/([a-z0-9-]+)$/);
  if (tangled) return "/services/" + tangled[1];
  // The old site also served every page again under /city/.
  const copy = p.match(/^\/city\/((?:blog|locations|services)(?:\/[a-z0-9-]+)?|about|contact|reviews)$/);
  if (copy) return "/" + (copy[1] === "locations" ? "" : copy[1]);
  return null;
}

// Our own check scripts live in /tools. They are not part of the site.
export function isPrivate(pathname) {
  let p = pathname;
  try { p = decodeURIComponent(p); } catch { /* keep it as it came */ }
  return /^\/+tools(\/|$)/i.test(p);
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (isPrivate(url.pathname)) return new Response("Not found", { status: 404 });
  const target = newPath(url.pathname);
  if (DUPLICATE_HOSTS.has(url.hostname)) {
    // One hop: the old address and the old host are fixed together.
    const path = target || url.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
    return Response.redirect(`https://${HOST}${path}${url.search}`, 301);
  }
  if (target && target !== url.pathname) {
    return Response.redirect(`${url.origin}${target}${url.search}`, 301);
  }
  return context.next();
}
