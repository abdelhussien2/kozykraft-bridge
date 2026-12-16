#!/usr/bin/env node
// Assembles the bridge-test pages from shared partials.
//
//   node build/assemble.mjs           write v1/ … v5/, google/ and c1/ … c3/ index.html (c4 forwards to c1), plus index.html (= v1), publish
//                                     src/images/* to images/ (src/ itself is not deployed), and write
//                                     api/_site.json (pixel id + Graph version for /api/capi)
//   node build/assemble.mjs --check   exit 1 if any committed page is out of date with src/
//
// Template syntax (src/layout.html, src/partials/*, src/pages/*):
//   {{> name.html}}                 include src/partials/name.html (or src/pages/name.html)
//   {{> name.html KEY=val K2=val}}  include with extra variables for that include
//   {{KEY}}                         variable; HTML-escaped unless the name ends in _HTML
// Any variable left unresolved is an error, so a typo never ships as literal braces.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const pages = JSON.parse(readFileSync(join(SRC, 'pages.json'), 'utf8'));
const site = JSON.parse(readFileSync(join(SRC, 'site.config.json'), 'utf8'));
// Starter Club pages (pages.json "layout": "layout-club.html") send traffic to the website offer, not Amazon.
// Their own settings live in src/club.config.json, so the Amazon pages' inline config never changes.
const CLUB_FILE = join(SRC, 'club.config.json');
const club = existsSync(CLUB_FILE) ? JSON.parse(readFileSync(CLUB_FILE, 'utf8')) : null;

// Generated images live in src/images/; an `X-800.webp` beside `X.webp` is its phone-size version.
const SRC_IMAGES = join(SRC, 'images');
const srcImages = existsSync(SRC_IMAGES) ? readdirSync(SRC_IMAGES).filter((f) => !f.startsWith('.') && statSync(join(SRC_IMAGES, f)).isFile()) : [];
const smallVersion = (file) => {
  const small = file.replace(/\.webp$/, '-800.webp');
  return small !== file && srcImages.includes(small) ? small : null;
};

const escapeHtml = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function readPartial(name) {
  for (const dir of ['partials', 'pages']) {
    const file = join(SRC, dir, name);
    if (existsSync(file)) return readFileSync(file, 'utf8');
  }
  throw new Error(`Missing partial: ${name}`);
}

function parseArgs(argString) {
  const args = {};
  for (const m of argString.matchAll(/(\w+)=(.*?)(?=\s+\w+=|$)/g)) args[m[1]] = m[2].trim();
  return args;
}

function render(template, vars, stack = []) {
  const withIncludes = template.replace(/\{\{>\s*([\w.-]+)([^}]*)\}\}/g, (_, name, argString) => {
    if (stack.includes(name)) throw new Error(`Include loop: ${[...stack, name].join(' → ')}`);
    return render(readPartial(name), { ...vars, ...parseArgs(argString) }, [...stack, name]);
  });
  return withIncludes.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in vars)) throw new Error(`Unresolved {{${key}}} in ${stack.at(-1) || 'layout.html'}`);
    return key.endsWith('_HTML') ? vars[key] : escapeHtml(vars[key]);
  });
}

// Inline JSON for <script>: "<" escaped so a value can never close the script tag.
const SITE_CONFIG_JSON_HTML = JSON.stringify(site, null, 2).replace(/</g, '\\u003c').replace(/\n/g, '\n  ');

// Visible price on the product page: one number in site.config.json, shown as "$9.99", with the day it was
// last checked against the Amazon listing. Google Ads requires the landing-page price to be accurate, so
// change PRICE + PRICE_CHECKED together the same day the Amazon price moves, rebuild, and push.
const PRICE_DISPLAY = (site.CURRENCY === 'USD' ? '$' : site.CURRENCY + ' ') + Number(site.PRICE).toFixed(2);
const PRICE_CHECKED_DISPLAY = (() => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(site.PRICE_CHECKED || '');
  if (!m) throw new Error('site.config.json PRICE_CHECKED must be YYYY-MM-DD (the day PRICE was last checked on Amazon)');
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
})();
const productJsonLd = (page) => JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: page.productName,
  image: [`https://www.theloafreport.com/images/${page.hero.file}`],
  description: page.subhead,
  brand: { '@type': 'Brand', name: 'KozyKraft' },
  sku: site.ASIN,
  offers: {
    '@type': 'Offer',
    url: site.FALLBACK_URL,
    priceCurrency: site.CURRENCY,
    price: Number(site.PRICE).toFixed(2),
    availability: 'https://schema.org/InStock',
    itemCondition: 'https://schema.org/NewCondition',
    seller: { '@type': 'Organization', name: 'Kozy Kraft LLC' }
  }
}, null, 2).replace(/</g, '\\u003c');

// Best-seller badge: BADGE_LIVE in site.config.json turns it on everywhere; a page can opt out with
// "badge": false in pages.json (the Google Ads product page does, to keep that page claim-free).
const badgeOn = (page) => Boolean(site.BADGE_LIVE) && page.badge !== false;
const badge = (page, cls) => badgeOn(page)
  ? `  <div class="bestseller-badge ${cls}">${escapeHtml(site.BADGE_TEXT)}</div>\n`
  : '';
const REVIEWS_INTRO_PLAIN = 'Recent verified-purchase reviews of the dehydrated starter on Amazon.';
const REVIEWS_INTRO_BADGE = 'Recent verified-purchase reviews of the dehydrated starter on Amazon, where it\u2019s currently the #1 Best Seller in Bread Mixes.';

// Give every /images/X.webp that has an 800px version a srcset, so phones download the small file.
function addSrcsets(html) {
  return html.replace(/<img ([^>]*?)src="\/images\/([^"]+\.webp)"([^>]*)>/g, (tag, before, file, after) => {
    const small = smallVersion(file);
    if (!small || /srcset=/.test(tag)) return tag;
    const sizes = file.startsWith('bake-') ? '(max-width: 760px) 50vw, 160px'
      : file.startsWith('strip-') ? '(max-width: 760px) 600px, 636px'
      : '(max-width: 760px) 100vw, 636px';
    const tiny = file.replace(/\.webp$/, '-400.webp');
    const full = /width="(\d+)"/.exec(tag);
    const set = [srcImages.includes(tiny) ? `/images/${tiny} 400w` : null, `/images/${small} 800w`, `/images/${file} ${full ? full[1] : 1600}w`].filter(Boolean).join(', ');
    return `<img ${before}src="/images/${file}" srcset="${set}" sizes="${sizes}"${after}>`;
  });
}

// Holiday deadline: every configured message is rendered, hidden; a script in <head> sets
// <html data-deadline="N"> for the one active in DEADLINE_TZ, so the right one shows with no layout shift.
const deadlineSpans = (site.DEADLINES || []).map((d, i) => `<span class="dl dl-${i}">${escapeHtml(d.text)}</span>`).join('');
const DEADLINE_BAR_HTML = deadlineSpans ? `<div class="deadline-bar" role="note">${deadlineSpans}</div>\n` : '';
const DEADLINE_LINE_HTML = deadlineSpans ? `    <div class="deadline-line">${deadlineSpans}</div>\n` : '';

// Variables for the Starter Club layout. PAGE_CLUB_URL is each button's plain-HTML href (works with JS off);
// the page script then adds the ad's own utm_* and fbclid.
function clubVars(variant, page) {
  if (!club) return {};
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(club.PRICE_CHECKED || '');
  if (!m) throw new Error('club.config.json PRICE_CHECKED must be YYYY-MM-DD (the day the prices were last checked on the website)');
  const sep = club.URL.includes('?') ? '&' : '?';
  return {
    CLUB_JSON_HTML: JSON.stringify({ URL: club.URL, PIXEL_ID: club.PIXEL_ID }).replace(/</g, '\\u003c'),
    CLUB_IMG: club.IMG_BASE,
    PAGE_CLUB_URL: `${club.URL}${sep}utm_source=loafreport&utm_medium=bridge&utm_campaign=${variant}&lr=${variant}`,
    CLUB_FIRST: club.FIRST_BOX,
    // The running deal, in the ad's own words. Change DEAL / DEAL_NAME in club.config.json the day the website's offer changes.
    CLUB_DEAL: club.DEAL,
    CLUB_DEAL_CAP: club.DEAL.charAt(0).toUpperCase() + club.DEAL.slice(1),
    CLUB_DEAL_NAME: club.DEAL_NAME,
    CLUB_BAG: club.BAG_VALUE,
    H1_CLASS: page.h1Class || '',
    // Unit prices worked out from the config, so they can never drift from the offer: price of one jar in the
    // first box, and the first box's listed value (four jars + bread bag).
    CLUB_PER_JAR: (Number(club.FIRST_BOX) / 4).toFixed(2),
    CLUB_STACK: (Number(club.WAS) + Number(club.BAG_VALUE)).toFixed(2),
    // Small line under every button. A page can set its own with "ctaNote" in pages.json ({PER_JAR} is filled in).
    CTA_NOTE: (page.ctaNote || `${club.DEAL.charAt(0).toUpperCase() + club.DEAL.slice(1)}: four jars for $${club.FIRST_BOX}. Ships free.`).replace('{PER_JAR}', (Number(club.FIRST_BOX) / 4).toFixed(2)),
    // "kicker" in pages.json: one short line above the headline.
    KICKER_HTML: page.kicker ? `  <p class="kicker-top">${escapeHtml(page.kicker)}</p>\n` : '',
    // "offerNum" in pages.json makes the offer card the last numbered reason on the page (c1: 07, c3: 06).
    OFFER_NUM_HTML: page.offerNum ? `    <span class="num" aria-hidden="true">${escapeHtml(page.offerNum)}</span>\n` : '',
    CLUB_WAS: club.WAS,
    CLUB_RENEW: club.RENEWAL,
    CLUB_RATING: club.RATING,
    CLUB_REVIEWS: club.REVIEWS,
    CLUB_CHECKED: new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    H1_HTML: page.h1Html || escapeHtml(page.title),
  };
}

function buildPage(variant, page) {
  // Club pages have no /images/ hero; give the shared hero variables something harmless.
  page = { hero: { file: '', alt: '', caption: '' }, ...page };
  // Each page's own Attribution key: meta_vN on the Meta pages, "google" on the product page (pages.json "key").
  const pageKey = page.key || 'meta_' + variant;
  const vars = {
    SITE_CONFIG_JSON_HTML,
    PAGE_KEY: pageKey,
    // Default href on every buy link: this page's own maas URL, so links work with JS off.
    PAGE_AMAZON_URL: site.AMAZON_URLS[pageKey] || site.AMAZON_URLS.default || site.FALLBACK_URL,
    OG_TYPE: page.ogType || 'article',
    PRICE_DISPLAY,
    PRICE_CHECKED_DISPLAY,
    PRODUCT_JSONLD_HTML: page.productName ? `<script type="application/ld+json">\n${productJsonLd(page)}\n</script>` : '',
    AMAZON_THUMB: site.AMAZON_THUMB,
    AMAZON_THUMB_SRCSET: site.AMAZON_THUMB_SRCSET,
    AMAZON_TITLE: site.AMAZON_TITLE,
    DEADLINE_BAR_HTML,
    DEADLINE_LINE_HTML,
    BADGE_TOP_HTML: badge(page, 'top'),
    BADGE_BTN_HTML: badge(page, 'btn'),
    // Product page highlight pill (layout-pdp.html); empty unless the badge is on for that page.
    BADGE_PILL_HTML: badgeOn(page) ? `        <li>${escapeHtml(site.BADGE_TEXT)}</li>\n` : '',
    REVIEWS_INTRO: badgeOn(page) ? REVIEWS_INTRO_BADGE : REVIEWS_INTRO_PLAIN,
    // Badge-dependent copy: a compare-table row, a sentence in v1 reason 06, the end-card trust line.
    COMPARE_BADGE_ROW_HTML: badgeOn(page)
      ? '        <tr>\n          <td class="row-label">#1 Best Seller badge (Amazon Bread Mixes)</td>\n          <td class="kk-col"><span class="yes">✓ Yes</span></td>\n          <td>—</td>\n          <td>—</td>\n        </tr>\n'
      : '',
    BADGE_SENTENCE: badgeOn(page) ? " It\u2019s now the #1 Best Seller in Bread Mixes on Amazon." : '',
    END_TRUST_LINE: badgeOn(page)
      ? '#1 Best Seller in Bread Mixes on Amazon · Made in Ohio · Day-7 bubble guarantee'
      : 'Made in Ohio · Fast Shipping · Day-7 bubble guarantee',
    ...clubVars(variant, page),
    VARIANT: variant,
    SHOW_PROMO: page.showPromo ? 'true' : 'false',
    TITLE: page.title,
    DESCRIPTION: page.subhead,
    H1: page.title,
    SUBHEAD: page.subhead,
    HERO_FILE: page.hero.file,
    HERO_FILE_800: smallVersion(page.hero.file) || page.hero.file,
    HERO_ALT: page.hero.alt,
    // Guarantee box: full policy by default; "short" where the page body already carries it (v4 section 4).
    GUARANTEE_HTML: page.guaranteeBox === 'short'
      ? "    <p>If it isn't bubbling by day 7, we send a fresh packet, free.</p>\n    <p>How it works is in section 4 above.</p>"
      : "    <p>Not bubbling by day 7? Send us a photo and we'll ship a fresh packet, free. Ordered on Amazon? Message us from Your Orders.</p>",
    GUARANTEE_POINTER: page.guaranteeBox === 'short' ? 'Details in section 4.' : 'Details below.',
    HERO_CAPTION_HTML: page.hero.caption ? `    <figcaption>${escapeHtml(page.hero.caption)}</figcaption>\n` : '',
  };
  vars.BYLINE_HTML = page.byline ? render(readPartial('byline.html'), vars) : '';
  vars.BODY_HTML = render(readPartial(page.body), vars, [page.body]);
  vars.REVIEWS_HTML = page.reviewsInBody ? '' : render(readPartial('reviews.html'), vars, ['reviews.html']);
  // pages.json "layout" picks the page shell: layout.html (advertorial) or layout-pdp.html (product page).
  return addSrcsets(render(readFileSync(join(SRC, page.layout || 'layout.html'), 'utf8'), vars));
}

const outputs = {};
// A page with "redirectTo" in pages.json is a retired address: it forwards to another page and keeps the ad's
// query string, so an ad still pointed at the old link lands on a live page (c4 → c1).
const redirectPage = (to) => `<!DOCTYPE html>
<!-- GENERATED by build/assemble.mjs — do not edit this file. Edit src/pages.json and run: node build/assemble.mjs -->
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="robots" content="noindex">
<title>KozyKraft</title>
<script>location.replace('/${to}' + location.search);</script>
<meta http-equiv="refresh" content="0; url=/${to}">
</head>
<body><p><a href="/${to}">Continue to KozyKraft</a></p></body>
</html>
`;
for (const [variant, page] of Object.entries(pages)) outputs[`${variant}/index.html`] = page.redirectTo ? redirectPage(page.redirectTo) : buildPage(variant, page);
outputs['index.html'] = outputs['v1/index.html']; // "/" serves v1 for now

for (const f of srcImages) outputs[`images/${f}`] = readFileSync(join(SRC_IMAGES, f));

// Every /images/… a page points at must exist once published.
const missing = new Set();
for (const [rel, html] of Object.entries(outputs)) {
  if (!rel.endsWith('.html')) continue;
  for (const m of html.matchAll(/(?:src|poster|href)="\/images\/([^"]+)"|\/images\/([^\s",]+\.webp) \d+w/g)) {
    m[1] = m[1] || m[2];
    if (!srcImages.includes(m[1]) && !existsSync(join(ROOT, 'images', m[1]))) missing.add(m[1]);
  }
}

// Favicons and touch icon live in src/icons/ and are published to the site root.
const SRC_ICONS = join(SRC, 'icons');
if (existsSync(SRC_ICONS)) for (const f of readdirSync(SRC_ICONS).filter((f) => !f.startsWith('.'))) outputs[f] = readFileSync(join(SRC_ICONS, f));

// /api/capi reads the pixel id and Graph API version from here (files starting with _ are not routes).
outputs['api/_site.json'] = JSON.stringify({ pixelId: site.PIXEL_ID, graphVersion: site.META_GRAPH_VERSION }, null, 2) + '\n';

const check = process.argv.includes('--check');
let stale = 0;
for (const [rel, html] of Object.entries(outputs)) {
  const file = join(ROOT, rel);
  if (check) {
    if (!existsSync(file) || !readFileSync(file).equals(Buffer.from(html))) { console.error(`out of date: ${rel}`); stale++; }
    continue;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  console.log(`wrote ${rel} (${Math.round(html.length / 1024)} KB)`);
}
if (missing.size) console.warn(`\nimages referenced but not generated yet (${missing.size}):\n  ${[...missing].sort().join('\n  ')}`);
if (check) {
  if (stale) { console.error(`${stale} page(s) out of date — run: node build/assemble.mjs`); process.exit(1); }
  console.log('all pages up to date');
}
