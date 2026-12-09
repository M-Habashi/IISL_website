# Setup Procedure: Publishing the IISL Website Remotely (vpn-box)

This guide explains how to edit the IISL website and publish it to the live server (https://engineering.purdue.edu/IISL/) from any Windows PC off campus. It covers:

- how the setup works and why it was built this way,
- installing everything from scratch on a new machine, step by step,
- connecting, checking, publishing and disconnecting,
- troubleshooting every problem hit while it was first built (2026-12-06).

It needs only Windows, WSL, Git and a web browser. It does **not** need the Cisco Secure Client, an AI tool, or any special editor or terminal app.

---

## 1. How it works

The live site lives on an ECN Windows file share, `\\tools.ecn.purdue.edu\web\entities\IISL`, which only accepts connections from Purdue's network or the Purdue VPN. The official Cisco Secure Client installs a network driver and reroutes the whole PC through Purdue. On the maintainer's laptop that broke the Wi-Fi.

**vpn-box** avoids that. It is a tiny Linux environment (Alpine Linux, about 200 MB) running inside WSL (Windows Subsystem for Linux). Inside it, the open-source client **OpenConnect** connects to Purdue's Cisco AnyConnect server. **ocproxy** then turns that connection into local ports instead of a network interface:

```
 Windows (unchanged networking, Wi-Fi untouched)
 ┌──────────────────────────────────────────────────────────────┐
 │  curl / browser ──► 127.0.0.1:11080 (SOCKS5 proxy) ─┐         │
 │  net use Z:     ──► 127.0.0.1:4450  (SMB forward)  ─┤         │
 │                                                     │         │
 │   WSL: vpn-box (Alpine Linux)                       ▼         │
 │   ┌──────────────────────────────────────────────────────┐    │
 │   │ ocproxy ◄── openconnect ══ TLS tunnel ══► webvpn.purdue.edu
 │   └──────────────────────────────────────────────────────┘    │
 └──────────────────────────────────────────────────────────────┘
                        4450 ─► tools.ecn.purdue.edu:445 (ECN web share)
```

- Only programs pointed at those ports use the VPN. Everything else on the PC behaves normally.
- Nothing is installed into Windows: no drivers, adapters or services. When vpn-box is stopped, nothing runs. `wsl --unregister vpn-box` removes it completely.
- Purdue's VPN is *split tunnel*: only campus addresses go through it. General internet sites do not load through the proxy, and that is expected.
- Purdue sign-in is Microsoft Entra ID in a browser, with a number to approve in Microsoft Authenticator. No password is stored anywhere. One sign-in lasts about 7 days.

---

## 2. Requirements

**Required**

| What | Why | How to get it |
|---|---|---|
| Windows 11 **24H2 or later** (build 26100+) | `net use ... /TCPPORT:4450` maps the share through vpn-box (added in 24H2). Tested on build 26300. | Windows Update. Check with `winver`. |
| WSL 2 | Runs vpn-box. Tested with WSL 2.6.1. | In an **administrator** terminal: `wsl --install --no-distribution`, then reboot. Check with `wsl --version`. |
| Git for Windows | Works with the local repository (history, commits). Includes Git LFS. | https://git-scm.com/download/win, then run `git lfs install` once. |
| Node.js LTS (npm) | Builds the pages (`site/build.mjs`), runs the local preview (`site/serve.mjs`) and builds `publications_modern`. | https://nodejs.org (LTS) |
| A web browser | For the Purdue sign-in page. Any browser works. | |
| Purdue Career Account with Microsoft Authenticator, allowed to use the VPN | VPN sign-in. | Purdue IT |
| ECN web share login (username and password for `\\tools.ecn.purdue.edu\web`) | Publishing. **Never commit it.** | Ask the lab's website maintainer. |
| About 300 MB free disk, plus about 1 GB for the repository | | |
| Internet access to `dl-cdn.alpinelinux.org` and `github.com` | The vpn-box installer downloads Alpine Linux and the ocproxy source code. | |

**Not required:** Cisco Secure Client, Docker, Python, administrator rights after WSL is installed, any AI tool.

**Optional:** `cloudflared` (Cloudflare's tunnel tool), to share a temporary public test link before publishing (Part E, step 4).

---

## 3. Part A: Get a local copy of the repository

The website is a Git repository: a folder whose hidden `.git` subfolder holds the full history. You always work in a local copy of it.

1. Copy the **whole repository folder, including the hidden `.git` folder**, from the lab's existing copy (the maintainer's PC, a lab drive or a USB drive) to the new machine, for example `C:\IISL_website`. Copying the folder also brings the images and PDFs that Git LFS manages.

   Alternatively, clone from an existing local copy and bring its LFS files across:
   ```powershell
   git clone "E:\IISL_website" C:\IISL_website
   robocopy "E:\IISL_website\.git\lfs\objects" "C:\IISL_website\.git\lfs\objects" /E
   cd C:\IISL_website
   git lfs checkout
   ```
2. Once per machine: `git lfs install`.
3. In the folder, `git status` should report "nothing to commit, working tree clean".

Notes:
- Stage only the files you changed (`git add path\to\file`), never `git add -A` or `git add .`.
- If your copy has a remote configured (`git remote -v`), `git push` after committing keeps it in sync. Keep the lab's main copy as the reference: copy your commits back to it (or push) after publishing.
- Local preview: `node site/serve.mjs`, then open `http://localhost:8000/index.html` (see README "Local Preview").

---

## 4. Part B: Install vpn-box

### B1. Automated (recommended)

From the repository root, in a normal (non-administrator) terminal:

```powershell
powershell -ExecutionPolicy Bypass -File tools\vpn-box\install-vpn-box.ps1
```

Options:
- `-InstallDir C:\wsl\vpn-box`: where the Linux disk and launchers go (default `D:\wsl\vpn-box`). Choose a drive with space.
- `-Name vpn-box`: the WSL distro name (default `vpn-box`).
- `-UpdateScriptsOnly`: re-copy the scripts from `tools\vpn-box\linux` into an existing vpn-box, keeping its settings file. Disconnect first.

The installer (about 2 minutes) does the following:
1. Downloads the latest Alpine Linux *mini root filesystem* and **verifies its SHA-256** against Alpine's release list.
2. Imports it as WSL distro `vpn-box` (`wsl --import`).
3. Installs `openconnect`, `socat` and `libevent` from Alpine.
4. Builds **ocproxy** from source at a pinned commit (`cernekee/ocproxy` `c98f06d`), because Alpine does not package it. It then removes the compilers again.
5. Copies the scripts from `tools\vpn-box\linux` into vpn-box (`/usr/local/bin`, `/etc/vpn-box.conf`) with Unix line endings.
6. Writes the Windows launchers (`vpn-up.cmd`, `vpn-down.cmd`, `vpn-status.cmd`, `vpn-settings.cmd`) and `README.txt` into the install folder.
7. Checks the result and turns on "sparse" disk mode so the disk file can shrink. This step fails harmlessly if another WSL distro is running.

### B2. Manual equivalent

Use this if the script cannot run. Commands go in PowerShell. Replace `D:\wsl\vpn-box` with your folder.

1. Find the current mini root filesystem file name and SHA-256 in https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/x86_64/latest-releases.yaml (entry `flavor: alpine-minirootfs`). Download that file, for example `alpine-minirootfs-3.25.0-x86_64.tar.gz`, and compare `Get-FileHash <file>` with the listed sha256.
2. Import it:
   ```powershell
   wsl --import vpn-box D:\wsl\vpn-box .\alpine-minirootfs-3.25.0-x86_64.tar.gz --version 2
   ```
3. Open a root shell inside it: `wsl -d vpn-box -u root`. Then run:
   ```sh
   apk update
   apk add openconnect socat libevent
   apk add --virtual .build gcc make musl-dev autoconf automake libevent-dev linux-headers git
   git clone https://github.com/cernekee/ocproxy.git /tmp/ocproxy
   cd /tmp/ocproxy && git checkout c98f06d942970cdf35dd66ab46840f7d6d567b60
   sh ./autogen.sh          # use sh: the script asks for bash, which Alpine does not include
   ./configure --prefix=/usr/local && make && make install
   cd / && rm -rf /tmp/ocproxy && apk del .build
   exit
   ```
4. Copy the scripts in with Unix line endings, from the repository root:
   ```powershell
   foreach ($s in 'vpn-up','vpn-down','vpn-status','winbrowser') {
     Get-Content -Raw tools\vpn-box\linux\$s | wsl -d vpn-box -u root --exec sh -c "tr -d '\r' > /usr/local/bin/$s && chmod 755 /usr/local/bin/$s" }
   Get-Content -Raw tools\vpn-box\linux\vpn-box.conf | wsl -d vpn-box -u root --exec sh -c "tr -d '\r' > /etc/vpn-box.conf"
   Copy-Item tools\vpn-box\windows\*.cmd, tools\vpn-box\README.txt D:\wsl\vpn-box\
   ```
   If your distro name is not `vpn-box`, edit the name inside the copied `.cmd` files.
5. `wsl --terminate vpn-box`.

### Settings

`/etc/vpn-box.conf` (open it with `vpn-settings.cmd`) contains no secrets:

```sh
VPN_SERVER="webvpn.purdue.edu"         # Purdue West Lafayette VPN (webvpn2.purdue.edu also works)
VPN_PROTOCOL="anyconnect"
SOCKS_PORT="11080"                     # SOCKS5 proxy on 127.0.0.1
FORWARDS="4450:tools.ecn.purdue.edu:445"   # extra local forwards: lport:host:rport (space separated)
```

---

## 5. Part C: Connect

1. Double-click `D:\wsl\vpn-box\vpn-up.cmd`. A console window titled **vpn-box** opens, and your default browser opens a Purdue / Microsoft sign-in page.
2. Sign in with `<careeraccount>@purdue.edu`. Microsoft shows a **two-digit number**. Type it into Microsoft Authenticator on your phone and approve.
3. If Microsoft asks **"Stay signed in?"**, choose **Yes**. Later sign-ins then only need the phone approval.
4. The page ends with **"You have successfully authenticated. You may now close this browser tab."**, and the vpn-box window shows:
   ```
   CSTP connected. DPD 30, Keepalive 20
   Configured as 172.21.x.x ..., with SSL connected and DTLS connected
   Session authentication will expire at <date about 7 days later>
   ```
5. **Leave the vpn-box window open** (minimise it). Closing it ends the VPN.

Sign in promptly, in the tab that opened. Do not reuse an old tab or open the same link in a second browser: Purdue then rejects the sign-in with "Validation failure" (see Troubleshooting).

---

## 6. Part D: Check the connection

In PowerShell or cmd (`curl.exe` ships with Windows):

```powershell
D:\wsl\vpn-box\vpn-status.cmd
#   openconnect: running
#   socks5 127.0.0.1:11080: listening

curl.exe -s -o NUL -w "%{http_code}`n" --socks5-hostname 127.0.0.1:11080 https://engineering.purdue.edu/IISL/
#   200

curl.exe -s https://api.ipify.org
#   your normal home or Wi-Fi IP: proof that normal traffic does not use the VPN
```

To check the web share itself (read-only), map it, list it, then unmap it. Windows asks for the ECN share password:

```powershell
net use \\127.0.0.1\web /TCPPORT:4450 /user:<ECN-share-username> * /persistent:no
dir \\127.0.0.1\web\entities\IISL
net use \\127.0.0.1\web /delete /y
```

Seeing `assets`, `pages`, `index.html` and so on means publishing will work.

---

## 7. Part E: Publish to the live site

Publishing changes the public website. Work through these steps in order. Steps 1 to 5 happen locally and need no VPN.

**1. Update the content.** Edit `data/` (publications, people, news, homepage) or `site/` (menus, page bodies). README "Updating content" has the record formats. Never edit `index.html` or `pages/*.html` by hand: they are generated.

**2. Build and check:**
```powershell
node site/build.mjs           # regenerate the pages; stops with a clear message if the data has errors
node site/build.mjs --check   # must print "All 22 generated pages are up to date."
```

**3. Build the modern publications view** (needed when publications changed):
```powershell
cd publications_modern
npm ci          # first time on this machine only
npm run build   # writes publications_modern\dist
cd ..
```

**4. Preview.** Run `node site/serve.mjs`, then open `http://localhost:8000/`. It serves exactly what would be published, including the modern view at `/publications_modern/`. To share a temporary public test link (for example with Prof. Dyke), run this in a second terminal:
```powershell
cloudflared tunnel --url http://127.0.0.1:8000
```
It prints an `https://....trycloudflare.com` address. The link works until you stop it with Ctrl+C or close the terminal.

**5. Commit** the source change together with the regenerated pages (`git add data pages index.html ...`, then `git commit`), and push if your copy has a remote.

**6. Connect and map the share.** Start vpn-box (Part C), then run `bat\map_server_drive_via_vpn.bat`. It checks that vpn-box is up, asks for the ECN share username and password (the password is not shown or saved), and maps `Z:` to `\\127.0.0.1\web` on port 4450. You can preset the username with `set IISL_SERVER_USER=<username>`.

**7. Back up what you are about to replace** (recommended, takes seconds):
```powershell
$bk = "D:\IISL_live_backups\$(Get-Date -Format yyyy-MM-dd)"
robocopy Z:\entities\IISL $bk index.html
robocopy Z:\entities\IISL\pages "$bk\pages" /E
robocopy Z:\entities\IISL\publications_modern "$bk\publications_modern" /E
```

**8. Dry run** (lists changes, copies and deletes nothing):
```powershell
robocopy . Z:\entities\IISL /E /PURGE /L /NJH /XD .git unused node_modules dist publications_modern "$PWD\data" "$PWD\site" "$PWD\tools" "$PWD\bat" /XF "$PWD\README.md" "$PWD\AGENTS.md" "$PWD\SETUP_PROCEDURE.md" "$PWD\.gitattributes" "$PWD\.gitignore"
```
Check the `*EXTRA` lines: those are server files that a full publish would **delete** (`/PURGE`). On 2026-12-06 there were none. A fresh copy of the repository lists every file as "Newer" because copying sets new dates, so a full publish from a new machine re-uploads everything (about 1 GB).

**9. Publish.** Choose one:
- **Changed files only** (fast; recommended for content updates). For data changes, only the generated pages and the modern view change:
  ```powershell
  robocopy . Z:\entities\IISL index.html favicon.png /COPY:DT
  robocopy pages Z:\entities\IISL\pages *.html /COPY:DT
  robocopy publications_modern\dist Z:\entities\IISL\publications_modern /E /PURGE /COPY:DT
  ```
  Also copy any new photo or PDF to the same path under `Z:\entities\IISL` (for example `assets\images\people_current\...` or `Publications\...`). To list every file changed since the last publish, run `git diff --name-only live-2026-12-06 HEAD` (use the latest `live-...` tag).
- **Full mirror:** `bat\clone_to_server.bat`. It rebuilds the pages from `data/` (stopping if the data has errors), builds `publications_modern`, mirrors the whole site and prints a summary. Repository-only files (`data/`, `site/`, `tools/`, `bat/`, the root `.md` files) are not copied.

**10. Verify** https://engineering.purdue.edu/IISL/ in a browser. Do a hard refresh (Ctrl+F5) so the browser doesn't show cached pages, and check that your change appears.

**11. Record the publish and clean up.** Tag the published commit so the next publish knows what changed: `git tag live-YYYY-MM-DD` (and `git push --tags` if you push). Unmap with `bat\map_server_drive_via_vpn.bat off`, then disconnect (Part F).

**Rollback:** copy the files backed up in step 7 back to `Z:\entities\IISL` with `robocopy`.

---

## 8. Part F: Disconnect and day-to-day use

- Disconnect: `D:\wsl\vpn-box\vpn-down.cmd`. It logs off cleanly and stops vpn-box completely.
- Next time: `vpn-up.cmd` again. Usually you only need to approve the number.
- Run only **one** vpn-box at a time. All WSL distros share one network, so a second copy would clash over the same ports.
- Logs (inside vpn-box): `/var/log/vpn-up.log` (connection) and `/var/log/sso-relay.log` (browser hand-off). Read them with `wsl -d vpn-box -u root -- cat /var/log/vpn-up.log`.

---

## 9. Optional: letting an automation or AI agent drive it

Everything can be scripted, and only the Authenticator approval needs a person.

- **Status** (exit code 0 means connected): `wsl -d vpn-box -u root --exec /usr/local/bin/vpn-status`
- **Sign-in without opening the default browser (must be a detached Windows process):** stop any stale process (`vpn-down` and `rm -f /tmp/sso-url`), then launch `vpn-up` **outside the agent's shell/job object** so command exit or agent restarts do not kill `wsl.exe` and drop the 7-day VPN session:
  ```powershell
  Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine = 'wsl.exe -d vpn-box -u root --exec env SSO_BROWSER=capture /usr/local/bin/vpn-up'
  }
  ```
  Do **not** launch `vpn-up` inside a short-lived shell command or an agent-owned background daemon: when that command exits or the agent restarts, Windows kills the child `wsl.exe` and terminates `openconnect`. Add `VPN_DEBUG=1` only when diagnosing sign-in failures; it logs redacted HTTP traffic (tokens and cookies replaced with `[REDACTED]`) so Cisco ASA `<error>` XML is visible.
  The sign-in link is written to `/tmp/sso-url` inside vpn-box instead of opening a browser. The automation opens that link once, in any browser it controls (for example T3 preview, Playwright, or a browser extension), enters `<careeraccount>@purdue.edu`, clicks **Next**, reads the two-digit number from the page and passes it to the person promptly. After approval it clicks **Yes** on "Stay signed in?". The page then reports success and the VPN connects.
- **Mapping `Z:`:** pass `boilerad\<username>` (not `<username>@purdue.edu`, which returns `System error 86` against `\\127.0.0.1\web`) using an ECN web share account with **write access** to `\\tools.ecn.purdue.edu\web\entities\IISL`.
- Stop: `wsl -d vpn-box -u root --exec /usr/local/bin/vpn-down`.

---

## 10. Troubleshooting

Each of these happened while the setup was built and used.

| Symptom | Cause | Fix |
|---|---|---|
| Sign-in in the browser succeeds, but the vpn-box window stays at "Please complete the authentication process in the browser window" | The browser's last step goes to `http://localhost:29786`. OpenConnect listens only on IPv6 `[::1]`, but Chromium browsers (Chrome, Edge, Brave, Comet) use IPv4 `127.0.0.1`. | Already fixed: `vpn-up` starts a `socat` relay from `127.0.0.1:29786` to `[::1]:29786` (and cleans it up with `pkill -f 'socat.*29786'`). Check `/var/log/sso-relay.log`. |
| Browser reaches "You have successfully authenticated", but `/var/log/vpn-up.log` shows `XML response has no "auth" node` | Either sign-in took too long and Cisco ASA's aggregate-auth handle expired, or Cisco returned an `<error>` XML block that OpenConnect hides behind `XML response has no "auth" node`. | Run `vpn-down`, start a fresh detached `vpn-up`, and approve promptly. If it repeats, pass `VPN_DEBUG=1` to log the redacted Cisco `<error>` response. |
| VPN disconnects right after a command finishes or when an AI agent restarts | `wsl.exe ... vpn-up` was started inside a shell/job object or agent-owned daemon instead of a detached Windows process. | Start `vpn-up` with `Invoke-CimMethod -ClassName Win32_Process -MethodName Create` (Section 9) or double-click `D:\wsl\vpn-box\vpn-up.cmd`. |
| `net use Z: \\127.0.0.1\web /TCPPORT:4450` fails with `System error 86` | Username was entered in UPN format (`<user>@purdue.edu`). | Use `boilerad\<username>` instead of `<user>@purdue.edu`. |
| `Z:\entities\IISL` is readable, but `robocopy` fails with `ERROR 5 (Access is denied)` | The mapped account only has read-only permission on the ECN share (common with a personal Career Account). | Unmap (`bat\map_server_drive_via_vpn.bat off`) and remap with the ECN web share account that has write/publish permission. |
| Browser shows **"Validation failure"** (`webvpn.purdue.edu/+CSCOE+/message.html?mc=5`) | The sign-in link was opened twice (two browsers or tabs), or the sign-in took several minutes. | `vpn-down.cmd`, then `vpn-up.cmd`, and complete the sign-in once, promptly, in the tab that opened. |
| Sign-in tab stays blank on "Loading…" | The browser did not follow Purdue's redirect, seen with a backgrounded Comet window. | Bring the browser to the front and reload the tab. If it stays blank, `vpn-down` and start again. |
| `vpn-status` says running but the socks5 port is closed | Still waiting for sign-in, or the sign-in failed. | Read `/var/log/vpn-up.log`. |
| `net use ... /TCPPORT` gives a syntax error | Windows is older than 24H2. | Update Windows. Alternatively connect the Cisco client and map `\\tools.ecn.purdue.edu\web` directly. |
| `map_server_drive_via_vpn.bat` says vpn-box is not connected | Nothing on 127.0.0.1:4450. | Connect with `vpn-up.cmd` first. |
| ocproxy build: `exit 127` from `autogen.sh` | The script asks for `/bin/bash`, which Alpine does not include. | Run it as `sh ./autogen.sh` (the installer does). |
| ocproxy build: `configure: error: Missing headers for vpnns` | Kernel headers missing. | `apk add linux-headers` (the installer does). |
| `wsl -d vpn-box -- sh -c "..."` behaves strangely with `$variables` or quotes | `wsl ... --` passes the command through the default shell again. | Use `wsl ... --exec <program> <args>`, or pipe a script into `--exec sh -s`. |
| Copying or cloning the repository is very slow | About 775 MB of history plus about 265 MB of LFS files. | Copy the folder from a local drive rather than over the network. When cloning from a local copy, also copy `.git\lfs\objects` across (Part A). |
| `git` refuses a repository on another drive or user folder ("dubious ownership") | Git's safe-directory check. | `git config --global --add safe.directory "<path>"` |
| `wsl --manage ... --set-sparse` says the vhdx is in use | Another WSL distro is running. | Optional step. Retry when nothing else is running (`wsl -l --running`). Never run `wsl --shutdown` without checking, because it stops all distros. |

---

## 11. Security notes

- **Never commit credentials.** The ECN share login is typed at run time. `.gitignore` blocks `credential*`, `*.env`, `*.pem` and `*.key`. `AGENTS.md` repeats this rule for AI agents.
- On 2026-12-06 a file `unused/root_misc/credential.txt` containing the share login was found in this **public** repository. It was removed from the entire history with `git filter-repo --invert-paths` (plus a text replacement as a safety net) and force-pushed. The public remote may still serve the old commit `8aaf0e2` to someone who knows its exact ID. Older local clones still contain the file in their history, so do not push from them.
- The VPN sign-in token stays in memory inside vpn-box only. Nothing about your Purdue account is written to disk except logs (no passwords).
- Follow Purdue's Acceptable Use Policy. OpenConnect is a third-party client. If Purdue IT asks you to use only the Cisco client, use the Cisco route described in Part E.

---

## 12. Uninstall

```powershell
D:\wsl\vpn-box\vpn-down.cmd
wsl --unregister vpn-box
Remove-Item -Recurse D:\wsl\vpn-box
```

Nothing else was installed in Windows.

---

## Appendix A: Files

| Path | Purpose |
|---|---|
| `tools/vpn-box/install-vpn-box.ps1` | One-command installer (Part B1). |
| `tools/vpn-box/linux/vpn-up` | Starts the socat sign-in relay, then `openconnect --script-tun --script "ocproxy -D 11080 -k 30 -L 4450:tools.ecn.purdue.edu:445"` with `--external-browser=winbrowser`. Logs to `/var/log/vpn-up.log`. |
| `tools/vpn-box/linux/vpn-down` | Logs off (SIGINT to openconnect), stops ocproxy and the relay. |
| `tools/vpn-box/linux/vpn-status` | Prints the state. Exit code 0 means connected and the proxy is listening. |
| `tools/vpn-box/linux/winbrowser` | Called by OpenConnect with the sign-in URL. Saves it to `/tmp/sso-url` and opens it in the Windows default browser (unless `SSO_BROWSER=capture`). Only accepts `https://` URLs. |
| `tools/vpn-box/linux/vpn-box.conf` | Default settings (installed as `/etc/vpn-box.conf`). |
| `tools/vpn-box/windows/*.cmd` | Double-click launchers. |
| `tools/vpn-box/README.txt` | Short reference copied next to the launchers. |
| `bat/map_server_drive_via_vpn.bat` | Maps or unmaps `Z:` through vpn-box for `clone_to_server.bat`. |
| `bat/clone_to_server.bat` | Builds and mirrors the site to `Z:\entities\IISL`. |

## Appendix B: How this setup was built (2026-12-06)

A record of what was tried, so the reasons behind each choice are not lost.

1. **Goal:** publish to the ECN share from off campus, for free, in a way an assistant could also run, without the Cisco Secure Client, which had previously broken the laptop's Wi-Fi.
2. **Options considered:** the Cisco client (works, but changes the whole PC's networking), a cloud VM with OpenConnect (MFA needs a person anyway, Purdue may block data-centre IPs, extra cost), and OpenConnect isolated locally. The local isolated option was chosen.
3. **Isolation:** a dedicated WSL distro, not the existing Ubuntu or `pit-sandbox` distros. Alpine keeps it small (about 36 MB used inside), and `--script-tun` + ocproxy avoids a network interface entirely. WSL forwards `localhost` ports to Windows, so the proxy is reachable from Windows apps.
4. **Server details** were found in the old Cisco client's `preferences.xml` (`webvpn2.purdue.edu`) and Purdue KB articles 384 and 221 (`webvpn.purdue.edu`, Entra ID browser sign-in). Probing both with `openconnect --authenticate` showed that both use SAML (`acsamlcap=v2`) and send sign-in to `webvpn.purdue.edu`.
5. **Browser sign-in:** OpenConnect 9.x supports `--external-browser`. The `winbrowser` helper opens the link in Windows from inside WSL using `rundll32 url.dll,FileProtocolHandler`.
6. **First failures:**
   - The sign-in never reached OpenConnect. Tests showed OpenConnect listening only on `[::1]:29786`, and Chromium using 127.0.0.1, so the socat relay was added.
   - The default browser (Comet) also left the sign-in tab blank, so the sign-in was moved to a separately controlled browser.
   - The first completed sign-in returned "Validation failure", because the same link had been opened in two browsers and left waiting for minutes.
   - A clean, prompt attempt connected, and the session lasted 7 days.
7. **Deploy path:** port 4450 is forwarded to `tools.ecn.purdue.edu:445`. Windows 11 24H2's `net use /TCPPORT` maps the share through it, so `Z:\entities\IISL` resolves and the existing `clone_to_server.bat` works unchanged. Read-only listings and a `robocopy /L` dry run (0 deletions) confirmed it.
8. **Repository clean-up done at the same time:** the project was re-cloned. `credential.txt` was purged from history, `.gitignore` gained secret patterns, and this documentation was added.
9. **Reproducibility:** `install-vpn-box.ps1` was tested by building throwaway distros from scratch under PowerShell 7 and Windows PowerShell 5.1, checking them, and deleting them.
