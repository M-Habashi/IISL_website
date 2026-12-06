@echo off
wsl.exe -d vpn-box -u root --exec /usr/local/bin/vpn-down
rem Fully stop the vpn-box Linux environment so nothing keeps running.
wsl.exe --terminate vpn-box >nul 2>&1
echo vpn-box stopped.
timeout /t 3 >nul
