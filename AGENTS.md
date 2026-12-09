`index.html` and `pages/*.html` are generated. Never edit them by hand. Change `data/*.json` (publications, people, news, homepage, research pages, facilities) or `site/` (layout, menus) or `assets/site/` (styles, scripts), then run `node site/build.mjs` and commit the regenerated pages together with the source change. `node site/build.mjs --check` must pass before committing or publishing. README "Updating content" documents the record formats.
Publication records: use the published version's authors, title, volume and pages, and a `https://doi.org/...` link when one exists (check it with Crossref, `https://api.crossref.org/works/<doi>`). Unpublished work gets `"status": "in review" | "in press" | "in preparation"` and no `year`. Never reuse or change an existing `id`, because topic pages reference publications by id.
Do not touch the CPS or the MECH websites unless explicitly specified.
Do not edit or regenerate `legacy/` unless explicitly specified; it is the frozen previous design, served at `/IISL/legacy/`. It loads `assets/css/`, `assets/js/`, `assets/SpryAssets/` and photos under `assets/images/`, so do not delete those.
Do not touch `unused/` unless explicitly specified; it is quarantined content and is not part of the live IISL website.
Do not move or replace `RTHS_Curriculum/`; the live MECH Learning Materials page (`https://mechs.designsafe-ci.org/resources/learning-materials/`) links its Curriculum item to the original IISL path `/RTHS_Curriculum/rthsCurriculum2.html`.

Never commit credentials. The ECN share login is entered at run time; `.gitignore` blocks `credential*` files. A leaked `credential.txt` was purged from the git history on 2026-12-06.
Publishing changes the live site. Only publish when asked, and preview `clone_to_server.bat`'s `robocopy /PURGE` with a `/L` dry run first. Off campus, publish through vpn-box (see README "Publishing to the Live Site"). An agent can check the VPN with `wsl -d vpn-box -u root --exec /usr/local/bin/vpn-status`. The user approves the Microsoft Authenticator number for each new VPN sign-in.

Reference links:
- Live IISL website: https://engineering.purdue.edu/IISL/
- Local preview: http://localhost:8000/index.html
- GitHub repository: https://github.com/M-Habashi/IISL_website
