`index.html` and `pages/*.html` are generated. Never edit them by hand. Change `data/*.json` (publications, people, news, homepage, research pages, facilities) or `site/` (layout, menus) or `assets/site/` (styles, scripts), then run `node site/build.mjs` and commit the regenerated pages together with the source change. `node site/build.mjs --check` must pass before committing or publishing. README "Updating content" documents the record formats.
Publication records: use the published version's authors, title, volume and pages, and a `https://doi.org/...` link when one exists (check it with Crossref, `https://api.crossref.org/works/<doi>`). Unpublished work gets `"status": "in review" | "in press" | "in preparation"` and no `year`. Never reuse or change an existing `id`, because topic pages reference publications by id.
Do not touch the CPS or the MECH websites unless explicitly specified.
Do not edit or regenerate `legacy/` unless explicitly specified; it is the frozen previous design, served at `/IISL/legacy/`. It loads `assets/css/`, `assets/js/`, `assets/SpryAssets/` and photos under `assets/images/`, so do not delete those.
Do not touch `unused/` unless explicitly specified; it is quarantined content and is not part of the live IISL website.
Do not move or replace `RTHS_Curriculum/`; the live MECH Learning Materials page (`https://mechs.designsafe-ci.org/resources/learning-materials/`) links its Curriculum item to the original IISL path `/RTHS_Curriculum/rthsCurriculum2.html`.

Never commit credentials. The lab's ECN share login lives only in `.env` in the repository root. `.gitignore` blocks `.env*` and `credential*` files, and neither `site/serve.mjs` nor `bat/clone_to_server.bat` exposes them. Never open, print or copy `.env`: `bat\map_server_drive_via_vpn.bat` reads it for you. A leaked `credential.txt` was purged from the git history on 2026-12-06.
Publishing changes the live site. Only publish when asked. Copy the site to the server only with `bat\clone_to_server.bat`; never write your own `robocopy` of the repository root, because the script's exclusion list is what keeps `.env` and repository-only files off the public server.

### Publishing (agent procedure)
Four steps, in order. Each has one command and one expected result. SETUP_PROCEDURE.md has the background and a troubleshooting table.

1. **VPN.** `wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-status` prints `listening` and exits 0 when connected: go to step 2. Otherwise connect:
   - Clean up: `wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-down`, then `wsl.exe -d vpn-box -u root --exec rm -f /tmp/sso-url`.
   - Start it **detached**, so it survives the end of your command and agent restarts (one sign-in then lasts about 7 days):
     `Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = 'wsl.exe -d vpn-box -u root --exec env SSO_BROWSER=capture /usr/local/bin/vpn-up' }`
   - Read the sign-in link with `wsl.exe -d vpn-box -u root --exec cat /tmp/sso-url` and open it **once** in the agent browser (T3 `preview_open`). Enter `<careeraccount>@purdue.edu` → **Next**, then send the 2-digit number to the user at once (T3 `send_to_user`): they have about a minute to approve it in Microsoft Authenticator. Click **Yes** on "Stay signed in?". When `vpn-status` prints `listening`, close the tab.
   - This approval is the only thing that needs the user. If sign-in fails ("Validation failure", or `XML response has no "auth" node` in `/var/log/vpn-up.log`), repeat this step from the clean-up; never reuse an old link.
2. **Map `Z:`.** `cmd /c bat\map_server_drive_via_vpn.bat`. It maps `Z:` with the lab login from `.env` and tests write access. Expected: `Z: is mapped and writable`, exit code 0.
   - Exit code 5 (`READ-ONLY`): `Z:` is mapped with a personal account. Run `cmd /c bat\map_server_drive_via_vpn.bat off`, then the command again.
   - Only if `.env` does not exist: ask the user for the **lab's** ECN web share login (T3 `request_secret`, `delivery: "file"`, fields `user` and `password`) and write it to `.env` as the lines `IISL_SERVER_USER=...` and `IISL_SERVER_PASSWORD=...`, without printing it.
3. **Dry run.** `node site/build.mjs --check`, then `cmd /c bat\clone_to_server.bat dryrun`. Nothing changes on the server. Tell the user what it lists, `New File` and `Newer` (would be uploaded) and every `*EXTRA` line (would be **deleted** from the server), and wait for their go-ahead.
   - Expect only the files you changed, plus about 10 files of `publications_modern`, which is rebuilt every time. Hundreds of `Newer` files you did not touch mean this copy has fresh file dates: fix that first (SETUP_PROCEDURE.md, Troubleshooting).
4. **Publish.** `cmd /c bat\clone_to_server.bat`. Expected: `Clone to server completed successfully`, exit code 0. Then:
   - check that `https://engineering.purdue.edu/IISL/` and one changed page answer 200 (`curl.exe -s -o NUL -w "%{http_code}" <url>`);
   - record the publish: `git tag live-YYYY-MM-DD`;
   - unmap: `cmd /c bat\map_server_drive_via_vpn.bat off`. Leave vpn-box connected unless asked to disconnect.

Do not:
- ask the user for "their" share login or for a "write-access account". Their own Purdue account can read the share but not write to it, by design, and the lab login is already in `.env`;
- try other username formats, or email ECN, when a write is denied. `Access is denied` means the wrong account is mapped (step 2), not a server problem;
- start `vpn-up` in an ordinary shell command or background task. It dies with the command, and the user must approve a new sign-in;
- read robocopy exit codes 1 to 7 as errors (they mean "files copied"). The two `.bat` scripts return 0 on success;
- delete on `Z:` with PowerShell `Remove-Item` (it fails over this mapping). Use `cmd /c del` or `cmd /c rmdir`.

Reference links:
- Live IISL website: https://engineering.purdue.edu/IISL/
- Local preview: http://localhost:8000/index.html
- GitHub repository: https://github.com/M-Habashi/IISL_website
