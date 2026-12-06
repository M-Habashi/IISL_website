@echo off
rem Opens the VPN settings (server, username, group). No passwords are stored there.
start "" notepad.exe "\\wsl.localhost\vpn-box\etc\vpn-box.conf"
