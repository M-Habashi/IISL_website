`index.html` and `pages/*.html` are generated. Never edit them by hand. Change `data/*.json` (publications, people, news, homepage, research pages, facilities) or `site/` (layout, menus) or `assets/site/` (styles, scripts), then run `node site/build.mjs` and commit the regenerated pages together with the source change. `node site/build.mjs --check` must pass before committing or publishing. README "Updating content" documents the record formats.
Publication records: use the published version's authors, title, volume and pages, and a `https://doi.org/...` link when one exists (check it with Crossref, `https://api.crossref.org/works/<doi>`). Unpublished work gets `"status": "in review" | "in press" | "in preparation"` and no `year`. Never reuse or change an existing `id`, because topic pages reference publications by id.
Do not touch the CPS or the MECH websites unless explicitly specified.
Do not edit or regenerate `legacy/` unless explicitly specified; it is the frozen previous design, served at `/IISL/legacy/`. It loads `assets/css/`, `assets/js/`, `assets/SpryAssets/` and photos under `assets/images/`, so do not delete those.
Do not touch `unused/` unless explicitly specified; it is quarantined content and is not part of the live IISL website.
Do not move or replace `RTHS_Curriculum/`; the live MECH Learning Materials page (`https://mechs.designsafe-ci.org/resources/learning-materials/`) links its Curriculum item to the original IISL path `/RTHS_Curriculum/rthsCurriculum2.html`.

Never commit credentials. The ECN share login is entered at run time; `.gitignore` blocks `credential*` files. A leaked `credential.txt` was purged from the git history on 2026-12-06.
Publishing changes the live site. Only publish when asked, and preview `clone_to_server.bat`'s `robocopy /PURGE` with a `/L` dry run first. Off campus, publish through vpn-box (see README "Publishing to the Live Site").

### Connecting to Purdue VPN and ECN Share (Agent Procedure)
Follow this tested sequence to get ready for server work without extra back-and-forth (only the Authenticator approval and the secure share login card need the user):
1. **Check if already ready:** run `wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-status` (exit 0 with `socks5 127.0.0.1:11080: listening`) and `Test-NetConnection 127.0.0.1 -Port 4450 -InformationLevel Quiet`. If both pass, skip to step 3.
2. **Connect `vpn-box` cleanly:**
   - Stop any stale processes first: `wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-down` and `wsl.exe -d vpn-box -u root --exec rm -f /tmp/sso-url`.
   - Start `wsl.exe -d vpn-box -u root --exec env SSO_BROWSER=capture /usr/local/bin/vpn-up` in a **detached Windows process outside the agent's job object** (e.g., `Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = 'wsl.exe -d vpn-box -u root --exec env SSO_BROWSER=capture /usr/local/bin/vpn-up' }` — do not use a short-lived shell or an agent-owned daemon, because when the shell/agent restarts it kills `wsl.exe` and drops the 7-day VPN session). Add `VPN_DEBUG=1` only when diagnosing failures; it redacts tokens/cookies while showing any Cisco ASA `<error>` XML that OpenConnect otherwise hides behind `XML response has no "auth" node`.
   - Read `/tmp/sso-url` from `vpn-box` and open it **once** in an agent-controlled browser (e.g., T3 `preview_open`, not desktop SendKeys/Comet).
   - Enter `<careeraccount>@purdue.edu`, click **Next**, read the two-digit Microsoft Authenticator number, and notify the user immediately (e.g., via `send_to_user` while watching). Complete sign-in promptly so the server's SAML/aggregate-auth handle does not expire.
   - Poll both the browser tab (click **Yes** if "Stay signed in?" appears) and `vpn-status` until `socks5 127.0.0.1:11080: listening`, then close the preview tab. Verify `127.0.0.1:4450` is reachable. One sign-in lasts ~7 days.
3. **Map `Z:` to the ECN web share:**
   - If `Test-Path Z:\entities\IISL\` is already `True`, skip mapping.
   - Request the ECN share credentials **with write/publish access** to `\\tools.ecn.purdue.edu\web\entities\IISL` via `request_secret` (`delivery: "file"`, separate `user` and `password` fields; never print, log, or save either value). Note: a personal Purdue Career Account may mount `Z:\entities\IISL\` read-only and fail on publish with `ERROR 5 (Access is denied)` — use the lab/maintainer ECN web share account.
   - Map `Z:` with `net.exe use Z: \\127.0.0.1\web /TCPPORT:4450 /user:boilerad\<username> <password> /persistent:no` using `ProcessStartInfo.ArgumentList` (no shell echoing). If the user typed `<username>@purdue.edu`, strip `@...` and prefix `boilerad\` (UPN format triggers `System error 86` against `\\127.0.0.1\web`).
   - Confirm `Test-Path Z:\entities\IISL\` is `True`.
4. **Before publishing:** run `node site/build.mjs --check`, then run the read-only `robocopy /L` dry run matching `bat/clone_to_server.bat`'s exclusions and report the added/changed/`*EXTRA` summary to the user before modifying `Z:\entities\IISL`. Unmap with `bat\map_server_drive_via_vpn.bat off` and disconnect with `wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-down` when done.

Reference links:
- Live IISL website: https://engineering.purdue.edu/IISL/
- Local preview: http://localhost:8000/index.html
- GitHub repository: https://github.com/M-Habashi/IISL_website
