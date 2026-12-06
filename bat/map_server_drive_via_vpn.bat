@echo off
setlocal

rem Maps Z: to the ECN web share (\\tools.ecn.purdue.edu\web) through vpn-box,
rem so clone_to_server.bat works off campus without the Cisco Secure Client.
rem
rem Requires vpn-box to be connected first (D:\wsl\vpn-box\vpn-up.cmd). vpn-box
rem forwards 127.0.0.1:4450 -> tools.ecn.purdue.edu:445 through the Purdue VPN.
rem Needs Windows 11 24H2 or later (net use /TCPPORT).
rem
rem Usage:  map_server_drive_via_vpn.bat        map Z: (asks for the share login)
rem         map_server_drive_via_vpn.bat off    unmap Z:
rem The share username can be preset with:  set IISL_SERVER_USER=<username>

set "PORT=4450"

if /I "%~1"=="off" (
    net use Z: /delete /y
    exit /b %ERRORLEVEL%
)

if exist "Z:\entities\IISL\" (
    echo Z: is already mapped and Z:\entities\IISL is reachable.
    exit /b 0
)

powershell -NoProfile -Command "if (-not (Test-NetConnection 127.0.0.1 -Port %PORT% -InformationLevel Quiet -WarningAction SilentlyContinue)) { exit 1 }"
if errorlevel 1 (
    powershell -NoProfile -Command "Write-Host 'vpn-box is not connected (nothing on 127.0.0.1:%PORT%).' -ForegroundColor Red"
    echo Run D:\wsl\vpn-box\vpn-up.cmd, sign in, then run this script again.
    echo.
    pause
    exit /b 1
)

if not defined IISL_SERVER_USER set /p "IISL_SERVER_USER=ECN web share username: "

rem The trailing * makes Windows ask for the password without echoing it.
net use Z: \\127.0.0.1\web /TCPPORT:%PORT% /user:%IISL_SERVER_USER% * /persistent:no
if errorlevel 1 (
    powershell -NoProfile -Command "Write-Host 'Mapping Z: failed.' -ForegroundColor Red"
    pause
    exit /b 1
)

if exist "Z:\entities\IISL\" (
    powershell -NoProfile -Command "Write-Host 'Z: mapped. You can now run clone_to_server.bat.' -ForegroundColor Green"
) else (
    powershell -NoProfile -Command "Write-Host 'Z: mapped, but Z:\entities\IISL was not found.' -ForegroundColor Yellow"
)
exit /b 0
