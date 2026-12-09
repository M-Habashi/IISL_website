`index.html` and `pages/*.html` are generated. Never edit them by hand. Change `data/*.json` (publications, people, news, homepage, research pages, facilities) or `site/` (layout, menus) or `assets/site/` (styles, scripts), then run `node site/build.mjs` and commit the regenerated pages together with the source change. `node site/build.mjs --check` must pass before committing or publishing. README "Updating content" documents the record formats.
Publication records: use the published version's authors, title, volume and pages, and a `https://doi.org/...` link when one exists (check it with Crossref, `https://api.crossref.org/works/<doi>`). Unpublished work gets `"status": "in review" | "in press" | "in preparation"` and no `year`. Never reuse or change an existing `id`, because topic pages reference publications by id.
Do not touch the CPS or the MECH websites unless explicitly specified.
Do not edit or regenerate `legacy/` unless explicitly specified; it is the frozen previous design, served at `/IISL/legacy/`. It loads `assets/css/`, `assets/js/`, `assets/SpryAssets/` and photos under `assets/images/`, so do not delete those.
Do not touch `unused/` unless explicitly specified; it is quarantined content and is not part of the live IISL website.
Do not move or replace `RTHS_Curriculum/`; the live MECH Learning Materials page (`https://mechs.designsafe-ci.org/resources/learning-materials/`) links its Curriculum item to the original IISL path `/RTHS_Curriculum/rthsCurriculum2.html`.

Never commit credentials. The ECN share login is entered at run time; `.gitignore` blocks `credential*` files. A leaked `credential.txt` was purged from the git history on 2026-12-06.
Publishing changes the live site. Only publish when asked, and preview `clone_to_server.bat`'s `robocopy /PURGE` with a `/L` dry run first. Off campus, publish through vpn-box (see README "Publishing to the Live Site").

### Purdue VPN & ECN Share (Agent Procedure)
1. **Check status:** If `wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-status` exits 0 (`listening`) and `Test-NetConnection 127.0.0.1 -Port 4450 -InformationLevel Quiet` is `True`, skip to step 3.
2. **Connect VPN (detached):**
   - Clean up: `wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-down` and `wsl.exe -d vpn-box -u root --exec rm -f /tmp/sso-url`.
   - Start detached (outside the shell/agent job object so restarts don't drop the 7-day session):
     `Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = 'wsl.exe -d vpn-box -u root --exec env SSO_BROWSER=capture /usr/local/bin/vpn-up' }`
     (Add `VPN_DEBUG=1` only when troubleshooting auth errors to log redacted Cisco `<error>` XML.)
   - Open `/tmp/sso-url` once in T3 `preview_open`, enter `<careeraccount>@purdue.edu` → **Next**, send the 2-digit Authenticator code immediately via `send_to_user`, click **Yes** on "Stay signed in?" if prompted, wait until `vpn-status` reports `listening`, then close the preview tab.
3. **Map `Z:` (write access required):**
   - If `Test-Path Z:\entities\IISL\` is `True`, skip mapping.
   - Request the **write-access** ECN web share login via `request_secret` (`delivery: "file"`, separate `user` and `password` fields; never print/log/save them).
   - Map using `ProcessStartInfo.ArgumentList`: `net.exe use Z: \\127.0.0.1\web /TCPPORT:4450 /user:boilerad\<username> <password> /persistent:no` (strip `@purdue.edu` if present — UPN returns `System error 86`).
   - Verify `Test-Path Z:\entities\IISL\` **and** write access (create/delete a temp folder). A personal Career Account mounts read-only (`Access is denied`); publishing requires an ECN account with write permission on `entities\IISL`.
4. **Publish:** Run `node site/build.mjs --check`, run the read-only `robocopy /L` dry run matching `bat/clone_to_server.bat`'s exclusions, and confirm the summary with the user before writing to `Z:\entities\IISL`. Leave `vpn-box` running (~7-day session) unless asked to disconnect.

Reference links:
- Live IISL website: https://engineering.purdue.edu/IISL/
- Local preview: http://localhost:8000/index.html
- GitHub repository: https://github.com/M-Habashi/IISL_website
