@echo off
title vpn-box  -  keep open while using the VPN (Ctrl+C or run vpn-down.cmd to disconnect)
wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-up
echo.
echo VPN session ended.
pause
