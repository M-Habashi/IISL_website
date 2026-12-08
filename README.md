# IISL Website

Static website repository for the Intelligent Infrastructure Systems Laboratory.

Live website: https://engineering.purdue.edu/IISL/

## Top-Level Structure

The IISL pages are **generated**. Content lives in `data/` (structured records) and `site/content/` (free-form page bodies). `node site/build.mjs` writes `index.html` and `pages/*.html`. Do not edit those generated files by hand: your changes would be overwritten.

- `data/`: website content as JSON (see "Updating content" below):
  - `data/publications/journal-articles.json`, `dissertations.json`, `masters-theses.json`, `technical-reports.json`: one record per publication, with its online link.
  - `data/publications/other.json`: papers listed only on topic pages (conference papers).
  - `data/publications/topics.json`: the topic pages (Structural Health Monitoring, MR Dampers, ...), as lists of publication ids.
  - `data/people.json`: current and former members. `data/news.json`: news items. `data/home.json`: homepage slideshow and the number of news items shown on the homepage.
- `site/`: the generator (plain Node.js, no npm packages):
  - `site/build.mjs`: builds the pages. `node site/build.mjs --check` fails if a generated page is out of date.
  - `site/config.mjs`: menus, page titles and the list of publication types.
  - `site/content/*.html`: bodies of the free-form pages (homepage text, facilities, projects).
  - `site/lib/`: shared page layout, renderers and data validation.
- `index.html`, `pages/`: **generated** IISL pages (same URLs as before). Keep `index.html` at the repository root.
- `publications_modern/`: the "modern view" of the publications (React/Vite). It reads the same `data/publications/*.json` files.
- `assets/`: shared legacy-site assets used by the root IISL pages:
  - `assets/css/style.css`
  - `assets/images/`
  - `assets/js/`
  - `assets/SpryAssets/`
  - `assets/videos/`
- `CPS_website/`: standalone CPS/MechWorks site. Keep this folder in place and avoid unrelated edits.
- `MECHS/`: MECH website files.
- `RTHS_Curriculum/`: curriculum content kept at the original IISL path because the live MECH Learning Materials page links to it directly.
- `Publications/`: publication PDFs and related documents.
- `bat/`: Windows helper scripts for server sync and GitHub pull/push workflows.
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

**Put a paper on a topic page:** add its `id` to that topic's `entries` in `data/publications/topics.json`.

**People:** `data/people.json`. `current` and `former` are lists of groups (`"title"` plus `"people"`). A person is `{"name", "photo", "details": [...]}`. `photo` is a path from the site root (e.g. `assets/images/people_current/Name.jpg`). Each `details` line is a short line of text and may contain simple HTML such as `<br />` or an email link. Former members take optional `photoWidth`/`photoHeight`.

**News:** add an item at the top of `data/news.json`: `{"date": "2026-12-06", "html": "<p><strong>...</strong></p>"}`. Image paths inside `html` are written from the site root (`assets/images/News/...`). The homepage shows the latest `latestNewsCount` items (`data/home.json`).

**Homepage slideshow:** `data/home.json` → `slideshow` (image path and alt text).

**Menus, page titles, project pages:** `site/config.mjs` and `site/content/*.html`.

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

The live site is served from the ECN web share `\\tools.ecn.purdue.edu\web\entities\IISL`. `bat/clone_to_server.bat` rebuilds the pages from `data/` (and stops if the data has errors), builds `publications_modern`, and mirrors the repository to `Z:\entities\IISL`, so `Z:` must point at that share. Repository-only files (`data/`, `site/`, `tools/`, `bat/` and the `.md` docs at the root) are not copied to the server. The share is only reachable from the Purdue network or the Purdue VPN.

### Off campus without the Cisco client (vpn-box)

Full step-by-step setup for a new machine, with troubleshooting: [`SETUP_PROCEDURE.md`](SETUP_PROCEDURE.md). Install with `powershell -ExecutionPolicy Bypass -File tools\vpn-box\install-vpn-box.ps1`.

`vpn-box` is a small WSL (Alpine Linux) environment, installed by default at `D:\wsl\vpn-box`. It runs OpenConnect, an open-source client for Cisco AnyConnect servers, against `webvpn.purdue.edu`. It exposes the VPN only as local ports, so Windows routing, DNS and Wi-Fi are never changed:

- `127.0.0.1:11080`: SOCKS5 proxy into the Purdue network.
- `127.0.0.1:4450`: forwarded to `tools.ecn.purdue.edu:445` (the web share).

Steps:

1. Run `D:\wsl\vpn-box\vpn-up.cmd`. A Purdue (Microsoft) sign-in page opens. Sign in, approve the number in Microsoft Authenticator, and keep the vpn-box window open. One sign-in lasts several days.
2. Run `bat\map_server_drive_via_vpn.bat`. It maps `Z:` to the share through port 4450 (`net use ... /TCPPORT:4450`, which needs Windows 11 24H2 or later) and asks for the ECN share login. Never commit that login to this repository.
3. Run `bat\clone_to_server.bat` as usual.
4. Run `bat\map_server_drive_via_vpn.bat off` to unmap `Z:`, then `D:\wsl\vpn-box\vpn-down.cmd` to disconnect.

`clone_to_server.bat` uses `robocopy /PURGE`, which deletes server files that are not in the local repository. Before the first publish from a new machine, preview the changes with a dry run:

```powershell
robocopy . Z:\entities\IISL /E /PURGE /L /NJH /XD .git unused node_modules dist publications_modern Z:\entities\IISL\redesign "$PWD\data" "$PWD\site" "$PWD\tools" "$PWD\bat" /XF "$PWD\README.md" "$PWD\AGENTS.md" "$PWD\SETUP_PROCEDURE.md" "$PWD\.gitattributes" "$PWD\.gitignore"
```

With the Cisco Secure Client connected (full tunnel), you can instead map `Z:` straight to `\\tools.ecn.purdue.edu\web` and skip vpn-box.

Setup details and troubleshooting are in [`SETUP_PROCEDURE.md`](SETUP_PROCEDURE.md).

The share also holds `redesign/`, the proposed new design (https://engineering.purdue.edu/IISL/redesign/), made from the `redesign` branch. It is not in this repository, so `clone_to_server.bat` and the dry run above exclude it; keep that exclusion while the preview is in use.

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
