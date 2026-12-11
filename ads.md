# Meta ads for the 5-page bridge test

One ad (or ad set) per page. Copy comes word for word from `playbook.md`. Each destination carries its
own `?t=meta_vN` key, so the click lands on the matching page **and** the buy buttons use that page's
Amazon Attribution tag (`KK.AMAZON_URLS.meta_vN` in `src/partials/config.html`).

| Page | Primary text, first line | Headline | Destination URL |
| --- | --- | --- | --- |
| v1 · Control: 7-reason listicle | 7 reasons home bakers are done with store-bought bread 🍞 | Bake-Ready in 5–7 Days | https://www.theloafreport.com/v1?t=meta_v1 |
| v2 · Newsletter diary | We make KozyKraft. Here's what the first 7 days with a starter look like, day by day. | Day by Day: Does It Actually Work? | https://www.theloafreport.com/v2?t=meta_v2 |
| v3 · Money | One packet of starter replaced $800 a year in bread. Here's the math. | One Packet vs. a Year of Bread | https://www.theloafreport.com/v3?t=meta_v3 |
| v4 · Your starter failed | If your sourdough starter died, it wasn't you. Here's what actually went wrong. | Why Starters Die (and the Fix) | https://www.theloafreport.com/v4?t=meta_v4 |
| v5 · Offer (v1 + reader code) | 7 reasons home bakers are done with store-bought bread 🍞 Reader code inside. | Bake-Ready in 5–7 Days · Reader Code Inside | https://www.theloafreport.com/v5?t=meta_v5 |

Before launch:
- Paste each page's Amazon Attribution tag into `meta_v1` … `meta_v5`, then run `node build/assemble.mjs` and commit.
- v5 only works as an offer test once `KK.PROMO` has a code, percent and end date (and the code exists in Seller Central).
- v2's photo slots are placeholders until the day-1 to day-7 photos are in.

# Starter Club pages: Meta ads to the website (added Dec 11, 2026)

Four more pages on this site, for the website's Starter Club offer. They do not go to Amazon.
Every button goes to `bakekozykraft.com/b2g2`, and the ad's own `utm_*` and `fbclid` ride along.

| Page | Angle | Pair it with | Destination URL |
| --- | --- | --- | --- |
| c1 · 7 reasons | Why beginners start with a live starter. The monthly box is reason 3. | "Stop babysitting" video | https://www.theloafreport.com/c1 |
| c2 · The quitter | Tried sourdough once and quit. It was the starter, not you. | "The quitter" video | https://www.theloafreport.com/c2 |
| c3 · What's in your bread | Read the back of your bread bag: a long ingredient list vs flour, water and salt. Facts only, no health claims. | Any Buy 2 Get 2 or holiday ad | https://www.theloafreport.com/c3 |
| c4 · Sourdough myths | 5 things people get wrong about sourdough (takes weeks, needs gear, daily feeding, always sour, easy to kill). | Any Buy 2 Get 2 or holiday ad | https://www.theloafreport.com/c4 |

Test setup:
- Control is the same ad sent straight to `https://www.bakekozykraft.com/b2g2`. Same ad, same audience, same budget. Only the link changes.
- Cold audiences only. Retargeting keeps going straight to /b2g2.
- Optimize for Purchase on the website pixel (1910109106215479). These pages fire that same pixel: PageView, ViewContent at 50% scroll, and a custom `BridgeClubClick` on every button.
- Judge on cost per first box against the $43 break-even, at about 30 purchases a page. Early read at 1,000 visitors a page: how many reach /b2g2 and add to cart.
- Keep your usual `utm_*` on the ad URL. Each page also adds `lr=c1` (or c2, c3, c4) to the website link, so the site's analytics can split them.

Before launch:
- Confirm the website pixel is allowed to fire on theloafreport.com (Events Manager, traffic permissions).
- Click a button on each page from a phone and check it lands on /b2g2 with the `utm_*`, `fbclid` and `lr` still in the address.
- Prices and the review count live in `src/club.config.json`. Change them the same day the website changes, then run `node build/assemble.mjs` and push.
- Page photos are Higgsfield renders made Dec 11, 2026. `bash build/club-images.sh` downloads them and writes the web-size JPEGs into `src/images/` and `images/` (full-size PNGs go to `higgsfield-batch/outputs/kk-club-bridge-2026-12-11/`).
- The logo, the four flavor tiles and the box photo on the offer card still load from bakekozykraft.com (`/v3/assets/logo/...`, `/club/...`). If those files are renamed on the website, they go blank here.
- The pages do not state the renewal price. It is shown on /b2g2 before checkout. They do say a fresh box comes every month and that you can skip, change flavors or cancel anytime.
