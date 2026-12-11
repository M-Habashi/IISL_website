# Setup Procedure: Publishing the IISL Website Remotely (vpn-box)

This guide explains how to edit the IISL website and publish it to the live server (https://engineering.purdue.edu/IISL/) from any Windows PC off campus. It covers:

- how the setup works and why it was built this way,
- installing everything from scratch on a new machine, step by step,
- connecting, checking, publishing and disconnecting,
- troubleshooting every problem hit while it was built (2026-12-06) and first used (2026-12-10).

**In short**, once everything is installed, a publish is four commands:

```powershell
D:\wsl\vpn-box\vpn-up.cmd              # connect; approve the number in Microsoft Authenticator
bat\map_server_drive_via_vpn.bat       # must end with "Z: is mapped and writable"
bat\clone_to_server.bat dryrun         # lists what would be uploaded and deleted; changes nothing
bat\clone_to_server.bat                # publish
```

Part E explains each step.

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
| ECN web share login: the **lab's** web account for `\\tools.ecn.purdue.edu\web`. Your personal Career Account is not enough: it can read the share but not write to it. | Publishing. **Never commit it.** It is kept in a local `.env` file (Part E, step 6). | Ask the lab's website maintainer. |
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

To check the web share itself, map it and unmap it again (Part E, step 6 explains the login):

```powershell
bat\map_server_drive_via_vpn.bat       # must end with "Z: is mapped and writable"
bat\map_server_drive_via_vpn.bat off
```

"Z: is mapped and writable" means publishing will work. Seeing the files on `Z:` is **not** enough: every Purdue account can read the share, but only the lab's account can write to it.

---

## 7. Part E: Publish to the live site

Publishing changes the public website. Work through these steps in order. Steps 1 to 5 happen locally and need no VPN.

**1. Update the content.** Edit `data/` (publications, people, news, homepage, research pages, facilities), `site/` (layout, menus) or `assets/site/` (styles, scripts). README "Updating content" has the record formats. Never edit `index.html` or `pages/*.html` by hand: they are generated.

**2. Build and check:**
```powershell
node site/build.mjs           # regenerate the pages; stops with a clear message if the data has errors
node site/build.mjs --check   # must print "All <number> generated pages are up to date."
```

**3. Build the modern publications view** (only needed to preview it locally; the publish script builds it itself):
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

**6. Connect and map the share.** Start vpn-box (Part C), then run `bat\map_server_drive_via_vpn.bat`. It checks that vpn-box is up, maps `Z:` to `\\127.0.0.1\web` on port 4450, and then tests that the login can write to the site folder. It must end with **`Z: is mapped and writable`**.

The login is the **lab's ECN web share account**, not your personal Purdue account. Your own account also signs in and can read the share, but every write fails with "Access is denied"; the script then reports `READ-ONLY`.

So that nobody has to type the login, keep it in a file named `.env` in the repository root, with these two lines:
```
IISL_SERVER_USER=<lab account username>
IISL_SERVER_PASSWORD=<lab account password>
```
The script reads the file and asks nothing. `.env` is ignored by Git, hidden by the local preview and never copied to the server. Do not paste its contents anywhere. Without the file, the script asks for the username and password (the password is not shown or saved).

**7. Back up what you are about to replace** (recommended, takes seconds):
```powershell
$bk = "D:\IISL_live_backups\$(Get-Date -Format yyyy-MM-dd)"
robocopy Z:\entities\IISL $bk index.html
robocopy Z:\entities\IISL\pages "$bk\pages" /E
robocopy Z:\entities\IISL\publications_modern "$bk\publications_modern" /E
```

**8. Dry run** (lists changes, copies and deletes nothing):
```powershell
bat\clone_to_server.bat dryrun
```
It runs the same steps as a publish but only lists what would happen. Read the list before you publish:
- `New File` and `Newer`: files that would be uploaded.
- `*EXTRA File` and `*EXTRA Dir`: files on the server that are not in the repository. A publish **deletes** them.

You should see only the files you changed, plus about 10 files of `publications_modern`, which is rebuilt every time. If hundreds of files you did not touch are listed as `Newer`, stop and see Troubleshooting ("lists hundreds of `Newer` files").

**9. Publish:**
```powershell
bat\clone_to_server.bat
```
It rebuilds the pages from `data/` (stopping if the data has errors), builds `publications_modern`, copies what changed, deletes server files that are no longer in the repository, and prints a summary. It must end with "Clone to server completed successfully."

Repository-only files (`data/`, `site/`, `tools/`, `bat/`, the root `.md` files), secrets (`.env`, credential and key files) and operating-system leftovers (`.DS_Store`, `Thumbs.db`, macOS `._` files) are not copied. That list lives only in this script. **Do not copy the site with a `robocopy` command of your own:** one missing exclusion would put `.env` on the public server.

**10. Verify** https://engineering.purdue.edu/IISL/ in a browser. Do a hard refresh (Ctrl+F5) so the browser doesn't show cached pages, and check that your change appears.

**11. Record the publish and clean up.** Tag the published commit: `git tag live-YYYY-MM-DD` (and `git push --tags` if you push). The tags show what was live and when. Unmap with `bat\map_server_drive_via_vpn.bat off`, then disconnect (Part F).

**Rollback:** copy the files backed up in step 7 back to `Z:\entities\IISL` with `robocopy`.

---

## 8. Part F: Disconnect and day-to-day use

- Disconnect: `D:\wsl\vpn-box\vpn-down.cmd`. It logs off cleanly and stops vpn-box completely.
- Next time: `vpn-up.cmd` again. Usually you only need to approve the number.
- Run only **one** vpn-box at a time. All WSL distros share one network, so a second copy would clash over the same ports.
- Logs (inside vpn-box): `/var/log/vpn-up.log` (connection) and `/var/log/sso-relay.log` (browser hand-off). Read them with `wsl -d vpn-box -u root -- cat /var/log/vpn-up.log`.

---

## 9. Optional: letting an automation or AI agent drive it

Only the Microsoft Authenticator approval needs a person. The share login comes from `.env` (Part E, step 6), so an agent never has to ask for it or see it. `AGENTS.md` holds the same steps in short form for AI agents.

1. **Check status** (exit 0 = connected): `wsl -d vpn-box -u root --exec /usr/local/bin/vpn-status`
2. **Start detached.** A VPN started inside a shell command or an agent's background task ends when that command or agent ends, and the person has to approve a new sign-in. Start it as its own Windows process instead:
   ```powershell
   wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-down
   wsl.exe -d vpn-box -u root --exec rm -f /tmp/sso-url
   Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
     CommandLine = 'wsl.exe -d vpn-box -u root --exec env SSO_BROWSER=capture /usr/local/bin/vpn-up'
   }
   wsl.exe -d vpn-box -u root --exec cat /tmp/sso-url     # the sign-in link (appears after a few seconds)
   ```
   Open the link **once** in an agent-controlled browser, enter `<careeraccount>@purdue.edu` → **Next**, pass the two-digit Authenticator number to the person at once (they have about a minute), and click **Yes** on "Stay signed in?" if shown. The session then lasts about 7 days, so leave it running between publishes. (Add `VPN_DEBUG=1` before `/usr/local/bin/vpn-up` only when troubleshooting sign-in errors; it logs Cisco's hidden `<error>` reply with tokens removed.)
3. **Map `Z:`:** `cmd /c bat\map_server_drive_via_vpn.bat`. Exit code 0 = mapped and writable. 5 = mapped but read-only: a personal account is mapped, so run it with `off` and then again. 1 = not mapped.
4. **Dry run, then publish:** `cmd /c bat\clone_to_server.bat dryrun`, then `cmd /c bat\clone_to_server.bat`. Exit code 0 = no errors. Neither script waits for a key press when run without a console. An agent goes on without asking when the dry run lists only what its task explains, and stops to show the list when the dry run would delete or upload anything else (`AGENTS.md` has the exact rule).
5. **Stop (when desired):** `wsl -d vpn-box -u root --exec /usr/local/bin/vpn-down`.

---

## 10. Troubleshooting

Each of these happened while the setup was built and used.

| Symptom | Cause | Fix |
|---|---|---|
| Sign-in in the browser succeeds, but the vpn-box window stays at "Please complete the authentication process in the browser window" | The browser's last step goes to `http://localhost:29786`. OpenConnect listens only on IPv6 `[::1]`, but Chromium browsers (Chrome, Edge, Brave, Comet) use IPv4 `127.0.0.1`. | Already fixed: `vpn-up` starts a `socat` relay from `127.0.0.1:29786` to `[::1]:29786` (and cleans it up with `pkill -f 'socat.*29786'`). Check `/var/log/sso-relay.log`. |
| Browser reaches "You have successfully authenticated", but `/var/log/vpn-up.log` shows `XML response has no "auth" node` | Either sign-in took too long and Cisco ASA's aggregate-auth handle expired, or Cisco returned an `<error>` XML block that OpenConnect hides behind `XML response has no "auth" node`. | Run `vpn-down`, start a fresh detached `vpn-up`, and approve promptly. If it repeats, pass `VPN_DEBUG=1` to log the redacted Cisco `<error>` response. |
| VPN disconnects right after a command finishes or when an AI agent restarts | `wsl.exe ... vpn-up` was started inside a shell/job object or agent-owned daemon instead of a detached Windows process. | Start `vpn-up` with `Invoke-CimMethod -ClassName Win32_Process -MethodName Create` (Section 9) or double-click `D:\wsl\vpn-box\vpn-up.cmd`. |
| Mapping `Z:` fails with `System error 86` | Wrong password, or the username was typed as `<user>@purdue.edu`. | Type the username alone. `.env` may hold either form: the script turns it into `boilerad\<username>`. |
| `Z:\entities\IISL` is readable, but every write fails with `Access is denied` (`ERROR 5`); the map script says `READ-ONLY` | `Z:` is mapped with a personal Purdue account. Every Purdue account can sign in to the share and read it; only the lab's ECN web account can write. It is **not** a server outage or a permission that ECN has to restore, and no other spelling of the username helps. On 2026-12-09 this cost a day. | `bat\map_server_drive_via_vpn.bat off`, put the lab's login in `.env` (Part E, step 6), and map again. |
| The dry run lists hundreds of `Newer` files that you did not change (about 1 GB) | The repository folder was made with `git clone`, which gives every file today's date, and the publish script compares dates. A folder copied from another PC keeps the dates and does not have this problem. | Run the date fix below this table ("Fresh clone: take the server's file dates"), then repeat the dry run. Or simply publish: everything is uploaded once (about an hour through vpn-box) and later publishes are fast. |
| A tool or an AI agent reports that `robocopy` "failed" with exit code 1, 2 or 3 | Robocopy's exit codes below 8 mean success (1 = files copied, 2 = extra files on the server, 3 = both). | Nothing to fix. `clone_to_server.bat` itself returns 0 when there were no errors. |
| PowerShell `Remove-Item` on `Z:` fails ("not supported") | A limit of this kind of mapping. | Use `cmd /c del "<file>"` or `cmd /c rmdir /s /q "<folder>"`. |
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

### Fresh clone: take the server's file dates

Use this when the dry run lists hundreds of `Newer` files that you did not change. With `Z:` mapped, run it in PowerShell from the repository root. It changes dates on your PC only and nothing on the server. It only touches files that are unchanged since the last `live-...` tag and have the same size as the server's copy:

```powershell
$tag = git describe --tags --abbrev=0 --match "live-*"
$changed = @(git -c core.quotepath=false diff --name-only $tag HEAD)
git -c core.quotepath=false ls-files | Where-Object { $changed -notcontains $_ } | ForEach-Object {
    $mine = Get-Item -LiteralPath $_ -Force -ErrorAction SilentlyContinue
    $live = Get-Item -LiteralPath (Join-Path 'Z:\entities\IISL' $_) -Force -ErrorAction SilentlyContinue
    if ($mine -and $live -and $mine.Length -eq $live.Length) { $mine.LastWriteTimeUtc = $live.LastWriteTimeUtc }
}

# Then tell Git that the re-dated files are unchanged:
git -c filter.lfs.clean= -c filter.lfs.process= -c filter.lfs.smudge= -c filter.lfs.required=false update-index -q --refresh
git status --short      # must list only your own changes
```

The last two lines matter. Many photos and PDFs were added to the repository before Git LFS was switched on, and Git treats those as unchanged only while their date matches the one it recorded. After the dates change, `git status` lists about 300 of them as modified, although nothing in them changed, until that `update-index` command has run. It changes no file.

Afterwards `bat\clone_to_server.bat dryrun` should list only your own changes (checked on 2026-12-10: 457 files re-dated, dry run clean).

---

## 11. Security notes

- **Never commit credentials.** The ECN share login is typed at run time or kept in `.env` in the repository root. `.gitignore` blocks `.env*`, `*.env`, `credential*`, `*.pem` and `*.key`; the local preview hides files whose name starts with a dot; `clone_to_server.bat` excludes the same patterns from the upload. `AGENTS.md` repeats this rule for AI agents.
- `.env` holds the lab's share password in plain text. Keep it only on the PC that publishes, do not paste it into chats or documents, and let `map_server_drive_via_vpn.bat` read it.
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
| `bat/map_server_drive_via_vpn.bat` | Maps `Z:` through vpn-box and tests write access (`off` unmaps). Exit codes: 0 writable, 5 read-only, 1 not mapped. |
| `bat/map_server_drive_from_env.ps1` | Helper of the script above: maps `Z:` with the login from `.env` without printing it. |
| `bat/clone_to_server.bat` | Builds and mirrors the site to `Z:\entities\IISL`; `dryrun` only lists the changes. Holds the one list of what is published. |
| `.env` (not in Git) | The lab's share login: `IISL_SERVER_USER` and `IISL_SERVER_PASSWORD`. |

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

## Appendix C: What went wrong on the first real publish (2026-12-09 and 2026-12-10)

The new design went live on 2026-12-10, a day later than planned. Each cause below now has a fix in the scripts or in this guide.

1. **The VPN kept dropping.** It was started inside an AI agent's own command, so it ended whenever that command or the agent ended, and each restart needed a new Authenticator approval. Several approvals also arrived after Purdue's sign-in window had closed. *Now:* start it detached (Section 9) and leave it running for its 7 days.
2. **A stale sign-in relay blocked retries** ("Address in use"): `vpn-up` and `vpn-down` did not stop the old `socat` relay. *Now:* fixed in both scripts.
3. **The wrong account was mapped.** The maintainer's personal Purdue account signs in to the share and reads it, so everything looked fine until the first write failed with "Access is denied". Agents then tried other username formats, suspected a server outage and drafted an email to ECN. The earlier publishes had used the lab's ECN web account. *Now:* the lab login is in `.env`, the map script uses it and tests write access, and it says `READ-ONLY` when the wrong account is mapped.
4. **The documented dry-run command was out of date.** It did not have the exclusions for secret files that `clone_to_server.bat` had gained, so a copied command could have uploaded `.env`. *Now:* `bat\clone_to_server.bat dryrun` is the only dry run, and the docs no longer contain a `robocopy` command for the site.
5. **A fresh `git clone` made every file look changed** (about 1 GB to upload). *Now:* the date fix in Troubleshooting; that publish uploaded only the files that had changed.
