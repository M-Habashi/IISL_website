# IISL Website

Static website repository for the Intelligent Infrastructure Systems Laboratory.

Live website: https://engineering.purdue.edu/IISL/

## Top-Level Structure

The IISL pages are **generated**. All content lives in `data/` (structured records). `node site/build.mjs` writes `index.html` and `pages/*.html`. Do not edit those generated files by hand: your changes would be overwritten.

- `data/`: website content as JSON (see "Updating content" below):
  - `data/publications/journal-articles.json`, `dissertations.json`, `masters-theses.json`, `technical-reports.json`: one record per publication, with its online link.
  - `data/publications/other.json`: papers listed only on topic pages (conference papers).
  - `data/publications/topics.json`: the topic pages (Structural Health Monitoring, MR Dampers, ...), as lists of publication ids.
  - `data/people.json`: current and former members. `data/news.json`: news items.
  - `data/home.json`: homepage text, hero photos, "Join the lab" text and the lab address.
  - `data/projects.json`: the five research pages. `data/research-art.json`: the line drawings of the research areas on the homepage. `data/facilities.json`: the facilities page.
  - `data/image-manifest.json`: **generated** list of the resized photos (see "Photos" below). Do not edit it by hand.
- `site/`: the generator (plain Node.js, no npm packages):
  - `site/build.mjs`: builds the pages. `node site/build.mjs --check` fails if a generated page is out of date.
  - `site/config.mjs`: menus and the list of publication types.
  - `site/lib/`: shared page layout, renderers and data validation.
- `index.html`, `pages/`: **generated** IISL pages (same URLs as before). Keep `index.html` at the repository root.
- `publications_modern/`: the "modern view" of the publications (React/Vite). It reads the same `data/publications/*.json` files.
- `assets/`: files used by the IISL pages:
  - `assets/site/`: `site.css` (the look of every page) and `site.js` (menu, slideshow, fade-ins, publication filter, photo viewer).
  - `assets/vendor/tsparticles-3.9.1/`: the particle library (tsParticles, MIT licence) behind the hero and the page titles. `site.js` loads it after the page has loaded.
  - `assets/fonts/`: the font (Reddit Sans), hosted here so that pages do not call other servers.
  - `assets/images/`: the original photos. `assets/opt/`: **generated** resized WebP copies that the pages actually load.
  - `assets/videos/`
  - `assets/css/`, `assets/js/`, `assets/SpryAssets/`: files of the previous design, used only by `legacy/`. Keep them, and keep the photos under `assets/images/`, which `legacy/` also loads.
- `legacy/`: frozen copy of the previous design, served at https://engineering.purdue.edu/IISL/legacy/ (see "Legacy site" below). Not generated; do not edit.
- `CPS_website/`: standalone CPS/MechWorks site. Keep this folder in place and avoid unrelated edits.
- `MECHS/`: MECH website files.
- `RTHS_Curriculum/`: curriculum content kept at the original IISL path because the live MECH Learning Materials page links to it directly.
- `Publications/`: publication PDFs and related documents.
- `bat/`: Windows helper scripts for server sync and GitHub pull/push workflows.
- `tools/optimize-images/`: makes the resized photo copies in `assets/opt/` (see "Photos" below).
- `tools/vpn-box/`: installer and scripts for vpn-box, the isolated Purdue VPN used to publish from off campus (see `SETUP_PROCEDURE.md`).
- `unused/`: quarantined files that are not part of the live website.

## Updating content

Edit the JSON file, rebuild, check, commit.

```powershell
node site/build.mjs           # regenerate index.html and pages/*.html
node site/build.mjs --check   # confirm everything is up to date (also run by agents and before publishing)
```

The build checks the data and stops with a clear message if something is wrong (a missing title, a duplicate id, a topic pointing to an unknown paper, and so on). Fix the reported line and run it again.

**Add a journal article:** add a record to `data/publications/journal-articles.json`. Order within the file does not matter, because pages sort newest first.

```json
{
  "id": "2026-smith-short-title-words",
  "authors": "Smith, J. A., Dyke, S. J., & Lee, K.",
  "year": 2026,
  "title": "Title of the Paper",
  "url": "https://doi.org/10.xxxx/xxxxx",
  "venue": "Journal Name",
  "details": "12(3), 45-67. DOI: 10.xxxx/xxxxx."
}
```

- `id`: any unique lowercase name (letters, digits, dashes). Keep it once published, because topic pages refer to papers by id.
- `url`: the online link, preferably `https://doi.org/...`. Leave it `""` if there is none.
- Work that is not yet published: leave out `year` and add `"status": "in review"` (or `"in press"`, `"in preparation"`). The page shows e.g. `Smith, J. A., ... (in review). Title. Journal.` When the paper comes out, replace `status` with `year` and add the volume, pages and DOI.

**Add a thesis:** `data/publications/dissertations.json` or `masters-theses.json`:

```json
{ "id": "2026-smith-thesis-title-words", "author": "Smith, J.", "year": 2026,
  "title": "Thesis Title", "url": "https://doi.org/10.25394/PGS.xxxxxxx.v1",
  "institution": "Purdue University, West Lafayette, IN" }
```

Optional `"linkNote": "full text available from May 2027"` prints a short note after the title, for example for an embargoed thesis.

**Add a technical report:** `data/publications/technical-reports.json`, with `"number"` (e.g. `"FHWA/IN/JTRP-2026/14"` or `"IISL_Report_012"`), `"authors"`, `"year"`, `"title"`, `"url"` and optional `"details"`. Reports are shown in file order, so add new ones at the top.

**Put a paper on a topic page:** add its `id` to that topic's `entries` in `data/publications/topics.json`. Each topic also has a short `tag`, the label of its filter button on the publications page. Every publications page holds every publication and only opens with a different filter (`publicationjo.html` journal papers, `publicationdoc.html` dissertations, a topic page that topic); visitors filter by kind, by several topics at once and by text without reloading.

**People:** `data/people.json`. `current` and `former` are lists of groups (`"title"` plus `"people"`). A person is `{"name", "photo", "details": [...]}`. `photo` is a path from the site root (e.g. `assets/images/people_current/Name.jpg`). Each `details` line is a short line of text and may contain simple HTML such as an email link. A person without a photo file is shown with their initials.

**News:** add an item at the top of `data/news.json`:

```json
{ "date": "2026-12-06",
  "title": "Jane Doe presents hybrid simulation work at EMI 2026",
  "category": "Conferences",
  "text": ["First paragraph.", "Second paragraph, may contain <a href=\"https://...\">a link</a>."],
  "images": [{ "src": "assets/images/News/2026/photo.jpg", "caption": "Optional caption", "alt": "Optional description for screen readers" }] }
```

`title` is the headline: say what happened and who it was about, in sentence case, at most about 70 characters. `category` is one of `Awards`, `Conferences`, `Milestones`, `Lab life`, `Other` (the list is `NEWS_CATEGORIES` in `site/config.mjs`; the news page filters by it). `images` is optional; an item without a photo gets a placeholder on the homepage. The homepage shows the latest `latestNewsCount` items (`data/home.json`), one per date, so that several items about the same event do not fill it. They sit in one row that drifts slowly to the left; it stops under the pointer or the keyboard and while touched or swiped, then carries on. With reduced motion it stays still as a row to swipe.

**Homepage:** `data/home.json`. `lead` is the line under the lab name, `about` the text below it (a list of paragraphs), `photos` the hero photos (`src`, `alt`, a short `caption` shown under the photo, and an optional `trimBottom`, the fraction of the height to cut off the bottom, for photos that have a caption printed on them; run the photo tool after changing it), `involved` the "Join the lab" blocks and `visit` the address lines.

**Research pages:** `data/projects.json`. Each page has `title` and `sections`; a section is `{"heading", "text": [paragraphs], "video"?, "poster"?}` (`poster`: the still image shown before the video plays).

**Research area drawings (homepage):** `data/research-art.json`, one entry per area `id` of `data/projects.json`. Each area has up to three drawing `options` (`A`, `B`, `C`) and the one shown is `pick`. A drawing is a set of `nodes` `[x, y, colour]` on a grid 16 wide and 10 high (y runs down) and `members` `[node, node, colour, dashed]` joining them (node numbers count from 0; `dashed` is 1 or 0). Colour `"w"` (white) is the structure or the numerical part, `"g"` (gold) the physical or active part. `name` and `source` say what the drawing shows and which paper it follows (not shown on the site). On the page the background particles gather into these drawings as each row of cards scrolls into view; without the script or with reduced motion the same drawing shows as a still image. To compare options in the browser, add `?art=` with one letter per area in page order, for example `index.html?art=ABBAC`. Keep drawings to about 40 nodes.

**Facilities page:** `data/facilities.json`: groups (`title`) of items `{"name", "image", "text": [paragraphs]}`. Optional: `"poster"` (an image opened from a "Facility overview poster" link) `"ignoreOrientation": true` for a photo that the camera's orientation tag turns sideways, and `"trimSides"` (a fraction of the width) to cut lines off a photo's left and right edges (run the photo tool after changing either). The homepage shows the first photo of each group.

**Photos:** pages do not load the original photos. They load resized WebP copies from `assets/opt/`. After adding or replacing a photo under `assets/images/`, run:

```powershell
cd tools/optimize-images
npm install          # first time only
node optimize.mjs    # makes the missing copies and updates data/image-manifest.json
cd ../..
node site/build.mjs
```

Commit the new files in `assets/opt/` and `data/image-manifest.json` together with the photo. A photo that has no copies yet still works: the page then loads the original file. The tool also keeps, in the manifest, a 20-pixel preview and the average colour of each photo: the page shows them in the photo's place until the photo has loaded, then fades the photo in.

**Menus:** `site/config.mjs`.

**How pages behave:** `assets/site/site.js` moves between the site's own pages without reloading them (it fetches the next page, often already while the pointer rests on its link, and swaps the header, main part and footer in place; Back and Forward keep the reader's place). Filters keep their state in the address (`publications.html?type=dissertations&topics=shm`, `news.html?cat=awards&q=housner`), so a filtered view can be shared or bookmarked. `pages/publications.html` lists everything; the older publication addresses still work and open with their own filter. Without JavaScript every page still works as a plain page.

**Look:** colours, type sizes and corner radii are the variables at the top of `assets/site/site.css` (`:root`). The site uses flat colours only (no gradients). Cards and buttons are "gold glass": see-through, with the particles behind them blurred (the `--glass` variables and the list under "gold glass" in `site.css`); where the browser cannot blur, or the reader asks their system for less transparency, they are solid. The particle network is drawn where the markup has a `data-particles` element: the homepage hero and the top of inner pages; visitors who ask their system for reduced motion or to save data get no particles and no animation.

## Local Preview

From the repository root:

```powershell
node site/build.mjs     # make sure the pages match data/
node site/serve.mjs     # preview server (Node only), http://localhost:8000/
```

Then open `http://localhost:8000/index.html`. The preview server serves exactly what `clone_to_server.bat` publishes: repo-only folders such as `data/` and `site/` are hidden, and `/publications_modern/` serves the built modern view (build it with `npm ci && npm run build` in `publications_modern/`).

For the CPS site, use `http://localhost:8000/CPS_website/index.html`.

To share a temporary public test link (for example with Prof. Dyke), run `cloudflared tunnel --url http://127.0.0.1:8000` in a second terminal. It prints an `https://....trycloudflare.com` address that works until you stop it.

## Publishing to the Live Site

The live site is served from the ECN web share `\\tools.ecn.purdue.edu\web\entities\IISL`. `bat/clone_to_server.bat` rebuilds the pages from `data/` (and stops if the data has errors), builds `publications_modern`, and mirrors the repository to `Z:\entities\IISL`, so `Z:` must point at that share. Repository-only files (`data/`, `site/`, `tools/`, `bat/` and the `.md` docs at the root) and secret files (`.env`, credential and key files) are not copied to the server. The share is only reachable from the Purdue network or the Purdue VPN.

Writing to the share needs the **lab's ECN web account**. A personal Purdue account can sign in and read the share, but cannot write to it. Keep the lab login in a file named `.env` in the repository root (two lines: `IISL_SERVER_USER=...` and `IISL_SERVER_PASSWORD=...`). Git ignores that file, the local preview hides it, and it is never published.

### Off campus without the Cisco client (vpn-box)

Full step-by-step setup for a new machine, with troubleshooting: [`SETUP_PROCEDURE.md`](SETUP_PROCEDURE.md). Install with `powershell -ExecutionPolicy Bypass -File tools\vpn-box\install-vpn-box.ps1`.

`vpn-box` is a small WSL (Alpine Linux) environment, installed by default at `D:\wsl\vpn-box`. It runs OpenConnect, an open-source client for Cisco AnyConnect servers, against `webvpn.purdue.edu`. It exposes the VPN only as local ports, so Windows routing, DNS and Wi-Fi are never changed:

- `127.0.0.1:11080`: SOCKS5 proxy into the Purdue network.
- `127.0.0.1:4450`: forwarded to `tools.ecn.purdue.edu:445` (the web share).

Steps:

1. Run `D:\wsl\vpn-box\vpn-up.cmd`. A Purdue (Microsoft) sign-in page opens. Sign in, approve the number in Microsoft Authenticator, and keep the vpn-box window open. One sign-in lasts several days.
2. Run `bat\map_server_drive_via_vpn.bat`. It maps `Z:` to the share through port 4450 (`net use ... /TCPPORT:4450`, which needs Windows 11 24H2 or later) with the login from `.env` (it asks for the login if there is no `.env`), then tests write access. It must end with "Z: is mapped and writable".
3. Run `bat\clone_to_server.bat dryrun`. It lists what a publish would upload (`New File`, `Newer`) and what it would delete from the server (`*EXTRA`), and changes nothing. You should see only the files you changed, plus about 10 files of `publications_modern`.
4. Run `bat\clone_to_server.bat` to publish, then check the live site.
5. Run `bat\map_server_drive_via_vpn.bat off` to unmap `Z:`. `D:\wsl\vpn-box\vpn-down.cmd` disconnects the VPN.

`clone_to_server.bat` uses `robocopy /PURGE`, which deletes server files that are not in the local repository, so always read the dry run first. Do not copy the site with a `robocopy` command of your own: the script's exclusion list is what keeps `.env` and the repository-only files off the public server.

With the Cisco Secure Client connected (full tunnel), you can instead map `Z:` straight to `\\tools.ecn.purdue.edu\web` and skip vpn-box.

Setup details and troubleshooting are in [`SETUP_PROCEDURE.md`](SETUP_PROCEDURE.md).

## Legacy site (https://engineering.purdue.edu/IISL/legacy/)

The new design went live in December 2026. The previous design is kept at `/IISL/legacy/`: `legacy/index.html` and `legacy/pages/*.html` are the old pages as generated at commit `0791024` (the last commit of `main` with the old design). They differ from those pages only in that:

- links to shared files (photos, styles, scripts, publication PDFs, `favicon.png`, `publications_modern/`) point one folder up, to the live site's own folders, so nothing is stored twice;
- each page carries `noindex`, so search engines list only the current site, and a bar at the top that links to the current site.

The build does not touch `legacy/`, and `clone_to_server.bat` publishes it like any other folder. It does not get new content. Two links in it were already broken on the old site: a former member's photo and `IISL_Report_007.pdf`, neither of which is in the repository.

The temporary preview of the new design at `/IISL/redesign/` was removed from the server when the new design went live on 2026-12-10.

## Prof Dyke Manuscript Link Request Instructions

Use the redirect page when a manuscript needs one stable IISL link that can first point to a local PDF and later point to the published location.

Public redirect URL after deployment. This is the stable link to share and reuse later for the published page:

```text
https://engineering.purdue.edu/IISL/redirect/AIAA-LSED-TF-Opion-Paper/
```

Do not share the direct PDF URL. Share only the stable redirect URL above so the same link can later point to the publication page.

Redirect file:

```text
redirect/AIAA-LSED-TF-Opion-Paper/index.html
```

To update the destination, change only the `TARGET_URL` line. The current temporary PDF target is:

```js
const TARGET_URL = "../AIAA%20LSED%20TF%20Opion%20Paper.pdf";
```

The PDF is hosted next to the redirect page:

```text
redirect/AIAA LSED TF Opion Paper.pdf
```

After the manuscript is published, replace that same line with the final public link, for example:

```js
const TARGET_URL = "https://doi.org/10.xxxx/xxxxx";
```
