@echo off
setlocal

rem Maps Z: to the ECN web share (\\tools.ecn.purdue.edu\web) through vpn-box,
rem so clone_to_server.bat works off campus without the Cisco Secure Client.
rem Then it tests that the mapped account can write to the site folder.
rem
rem Requires vpn-box to be connected first (D:\wsl\vpn-box\vpn-up.cmd). vpn-box
rem forwards 127.0.0.1:4450 -> tools.ecn.purdue.edu:445 through the Purdue VPN.
rem Needs Windows 11 24H2 or later (net use /TCPPORT).
rem
rem Usage:  map_server_drive_via_vpn.bat        map Z: and test write access
rem         map_server_drive_via_vpn.bat off    unmap Z:
rem
rem The share login is the LAB's ECN web account, not your personal Purdue
rem account. A personal account can read the share but cannot write to it.
rem
rem If the repository root has a file named .env with these two lines
rem     IISL_SERVER_USER=<username>
rem     IISL_SERVER_PASSWORD=<password>
rem the login is read from it and nothing is asked. .env is ignored by Git and
rem is never published. Without it, this script asks for the login
rem (the username can be preset with:  set IISL_SERVER_USER=<username>).
rem
rem Exit codes: 0 = Z: is mapped and writable
rem             5 = Z: is mapped but read-only (wrong account)
rem             1 = Z: is not mapped

set "PORT=4450"
set "SITE=Z:\entities\IISL"
for %%I in ("%~dp0..") do set "REPO=%%~fI"
set "ENV_FILE=%REPO%\.env"

if /I "%~1"=="off" goto unmap

if exist "%SITE%\" (
    echo Z: is already mapped.
    goto test_write
)

powershell -NoProfile -Command "if (-not (Test-NetConnection 127.0.0.1 -Port %PORT% -InformationLevel Quiet -WarningAction SilentlyContinue)) { exit 1 }"
if errorlevel 1 (
    powershell -NoProfile -Command "Write-Host 'vpn-box is not connected (nothing on 127.0.0.1:%PORT%).' -ForegroundColor Red"
    echo Run D:\wsl\vpn-box\vpn-up.cmd, sign in, then run this script again.
    echo.
    call :wait_for_key
    exit /b 1
)

if not exist "%ENV_FILE%" goto ask_login

echo Using the share login from "%ENV_FILE%".
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0map_server_drive_from_env.ps1" -EnvFile "%ENV_FILE%" -Port %PORT%
set "MAP_EXIT=%ERRORLEVEL%"
if "%MAP_EXIT%"=="0" goto mapped
if not "%MAP_EXIT%"=="64" goto map_failed
echo "%ENV_FILE%" has no IISL_SERVER_USER and IISL_SERVER_PASSWORD lines.

:ask_login
echo Enter the LAB's ECN web share login (not your personal Purdue account).
if not defined IISL_SERVER_USER set /p "IISL_SERVER_USER=ECN web share username: "
rem The trailing * makes Windows ask for the password without echoing it.
net use Z: \\127.0.0.1\web /TCPPORT:%PORT% /user:%IISL_SERVER_USER% * /persistent:no
if errorlevel 1 goto map_failed

:mapped
if not exist "%SITE%\" (
    powershell -NoProfile -Command "Write-Host 'Z: mapped, but %SITE% was not found.' -ForegroundColor Yellow"
    exit /b 1
)

:test_write
set "WRITE_TEST=%SITE%\_write_test_%RANDOM%%RANDOM%"
mkdir "%WRITE_TEST%" 2>nul
if errorlevel 1 goto read_only
rmdir "%WRITE_TEST%"
powershell -NoProfile -Command "Write-Host 'Z: is mapped and writable. You can now run clone_to_server.bat.' -ForegroundColor Green"
exit /b 0

:read_only
powershell -NoProfile -Command "Write-Host 'Z: is mapped but READ-ONLY: this account cannot publish.' -ForegroundColor Red"
echo This is what a personal Purdue account gets. Nothing is wrong with the server.
echo Run "map_server_drive_via_vpn.bat off", then map again with the LAB's ECN web
echo share login (put it in "%ENV_FILE%" or type it when asked).
exit /b 5

:map_failed
powershell -NoProfile -Command "Write-Host 'Mapping Z: failed.' -ForegroundColor Red"
echo "System error 86" or "1326" means a wrong username or password.
echo Write the username without @purdue.edu.
call :wait_for_key
exit /b 1

:unmap
net use Z: /delete /y
exit /b

rem Keeps a double-clicked window open until a key is pressed. Skipped when there is no
rem keyboard (the script was started by a program or an AI agent), so it never hangs there.
:wait_for_key
powershell -NoProfile -Command "exit [int][Console]::IsInputRedirected"
if errorlevel 1 exit /b 0
pause
exit /b 0
