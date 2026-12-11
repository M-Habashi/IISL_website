vpn-box: Purdue VPN (Cisco AnyConnect) as local ports, isolated from Windows
==========================================================================

What it is
  A tiny Alpine Linux WSL environment (Alpine 3.25, OpenConnect 9.21, ocproxy, socat).
  It installs NO drivers, adapters or services in Windows and never changes
  Windows routing, DNS or Wi-Fi. The VPN exists only as local ports:
      SOCKS5 proxy           127.0.0.1:11080   (anything inside Purdue)
      ECN web share (SMB)    127.0.0.1:4450 -> tools.ecn.purdue.edu:445
  Only programs you point at these ports use the VPN. Everything else is normal.
  Purdue routes only campus traffic through the VPN (split tunnel), so general
  internet sites do not load through the proxy. That is expected.

Server and sign-in
  Server: webvpn.purdue.edu (webvpn2.purdue.edu forwards sign-in there).
  Sign-in: Microsoft Entra ID in a browser, approved with the number shown in
  Microsoft Authenticator (no password typed into vpn-box). One sign-in lasts
  several days (the log shows "Session authentication will expire at ...").

Files here
  vpn-settings.cmd  Edit server / port forwards (no passwords stored).
  vpn-up.cmd        Connect. Opens the sign-in page in your default browser.
                    Keep the window open (minimise it) while you need the VPN.
  vpn-status.cmd    Show whether the VPN and the proxy are up.
  vpn-down.cmd      Log off cleanly and stop vpn-box completely.
  ext4.vhdx         The Linux disk (do not edit).
  The scripts inside vpn-box come from tools\vpn-box\linux in the IISL_website
  repository. Reinstall them with:
    powershell -ExecutionPolicy Bypass -File tools\vpn-box\install-vpn-box.ps1 -UpdateScriptsOnly
  Full guide: SETUP_PROCEDURE.md in the repository.

Publishing the IISL website through vpn-box
  1. vpn-up.cmd, then sign in.
  2. <repo>\bat\map_server_drive_via_vpn.bat   (maps Z: via 127.0.0.1:4450)
     It must end with "Z: is mapped and writable". It uses the LAB's ECN web
     share login from <repo>\.env. A personal Purdue account can read the
     share but cannot write to it ("Access is denied").
  3. <repo>\bat\clone_to_server.bat dryrun     (lists the changes, changes nothing)
  4. <repo>\bat\clone_to_server.bat            (publish)
  5. map_server_drive_via_vpn.bat off, then vpn-down.cmd

Using the proxy
  curl:     curl --socks5-hostname 127.0.0.1:11080 https://internal.site
  git:      git -c http.proxy=socks5h://127.0.0.1:11080 clone https://...
  browser:  start a separate Chrome profile with
            --proxy-server="socks5://127.0.0.1:11080"

For scripts and automation (optional)
  Status:   wsl -d vpn-box -u root --exec /usr/local/bin/vpn-status   (exit 0 = up)
  Log:      wsl -d vpn-box -u root -- cat /var/log/vpn-up.log
  Agent-driven sign-in: start it as its own Windows process (PowerShell), or
            it ends when the command or agent that started it ends:
              Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
                CommandLine = 'wsl.exe -d vpn-box -u root --exec env SSO_BROWSER=capture /usr/local/bin/vpn-up' }
            The sign-in link is then written to /tmp/sso-url instead of opening
            a browser. Open that link once, in one browser only, and finish it
            promptly. A link that was already opened elsewhere, or left open
            for minutes, ends in "Validation failure".
            The user only has to approve the Authenticator number (within
            about a minute). Leave it running: one sign-in lasts about 7 days.

Troubleshooting
  Sign-in page finishes but vpn-box never connects:
    The browser's last step goes to http://localhost:29786. OpenConnect listens
    on [::1] only; vpn-up starts a socat relay for 127.0.0.1 (Chromium
    browsers use IPv4). Relay log: /var/log/sso-relay.log
  Comet tab stuck on "Loading..." with a blank page:
    Reload it, or use agent-driven sign-in (above).

Remove completely (frees all its disk space)
  wsl --unregister vpn-box      then delete this folder.
