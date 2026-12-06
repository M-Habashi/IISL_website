@echo off
wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-status
pause
