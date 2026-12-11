@echo off
setlocal

rem Publishes the IISL website: rebuilds the pages, then mirrors this repository
rem to the server (Z:\entities\IISL). Map Z: first with map_server_drive_via_vpn.bat.
rem
rem Usage:  clone_to_server.bat          publish
rem         clone_to_server.bat dryrun   list what a publish would copy and delete;
rem                                      nothing on the server changes
rem
rem The mirror deletes server files that are not in the repository (robocopy /PURGE).
rem Run the dry run first and read its "*EXTRA" lines: those would be deleted.
rem Exit code: 0 = finished without errors.

set "DRYRUN="
if /I "%~1"=="dryrun" set "DRYRUN=/L"

set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"
for %%I in ("%SCRIPT_DIR%\..") do set "SOURCE=%%~fI"
set "DEST=Z:\entities\IISL"
for %%I in ("%DEST%") do set "DEST_FULL=%%~fI"

echo.
if defined DRYRUN (
    echo DRY RUN: listing what a publish would change. Nothing is copied or deleted.
) else (
    echo Mirroring IISL website to server...
)
echo Source: "%SOURCE%"
echo Dest:   "%DEST%"
echo.

set "LOG=%TEMP%\clone_to_server_robocopy.log"

if not exist "%DEST%\" (
    powershell -NoProfile -Command "Write-Host 'Clone to server failed: destination path is not available.' -ForegroundColor Red"
    echo Check that the Z: drive is connected and this path exists: "%DEST%"
    echo.
    call :wait_for_key
    exit /b 16
)

if /I "%SOURCE%"=="%DEST_FULL%" (
    powershell -NoProfile -Command "Write-Host 'Clone to server refused: source and destination are the same path.' -ForegroundColor Red"
    echo You are running the server copy of this script.
    echo Run the local repo copy instead:
    echo "%USERPROFILE%\OneDrive\Desktop\Folder old windows\IISL_website_working\bat\clone_to_server.bat"
    echo.
    call :wait_for_key
    exit /b 17
)

if not exist "%SOURCE%\.git\" (
    powershell -NoProfile -Command "Write-Host 'Clone to server refused: source does not look like the local Git repo.' -ForegroundColor Red"
    echo Source path: "%SOURCE%"
    echo Expected a .git folder under the source path.
    echo.
    call :wait_for_key
    exit /b 18
)

echo Building site pages from data\ ...
pushd "%SOURCE%"
call node site\build.mjs
if errorlevel 1 (
    popd
    powershell -NoProfile -Command "Write-Host 'Clone to server failed: site build failed (see the data problems above).' -ForegroundColor Red"
    echo Fix the files in data\ and run this script again.
    echo.
    call :wait_for_key
    exit /b 23
)
popd
echo.

set "PUBLICATIONS_APP=%SOURCE%\publications_modern"
set "PUBLICATIONS_DIST=%PUBLICATIONS_APP%\dist"

if exist "%PUBLICATIONS_APP%\package.json" (
    echo Building modern publications page...
    echo.
    pushd "%PUBLICATIONS_APP%"
    if not exist "node_modules\" (
        echo Installing publications dependencies with npm ci...
        call npm ci
        if errorlevel 1 (
            popd
            powershell -NoProfile -Command "Write-Host 'Clone to server failed: npm ci failed for publications_modern.' -ForegroundColor Red"
            echo.
            call :wait_for_key
            exit /b 19
        )
    )
    call npm run build
    if errorlevel 1 (
        popd
        powershell -NoProfile -Command "Write-Host 'Clone to server failed: publications_modern build failed.' -ForegroundColor Red"
        echo.
        call :wait_for_key
        exit /b 20
    )
    popd
) else (
    powershell -NoProfile -Command "Write-Host 'Clone to server failed: publications_modern package.json was not found.' -ForegroundColor Red"
    echo Expected path: "%PUBLICATIONS_APP%\package.json"
    echo.
    call :wait_for_key
    exit /b 21
)

if not exist "%PUBLICATIONS_DIST%\index.html" (
    powershell -NoProfile -Command "Write-Host 'Clone to server failed: publications_modern dist output was not found.' -ForegroundColor Red"
    echo Expected path: "%PUBLICATIONS_DIST%\index.html"
    echo.
    call :wait_for_key
    exit /b 22
)

rem Repo-only folders and files are not part of the website. They are excluded by full path,
rem because a bare name (e.g. "data") would also skip CPS_website\assets\data.
rem The /XF patterns keep secrets (.env, credential files, keys) off the public server and
rem leave operating-system leftovers (.DS_Store, Thumbs.db, macOS "._" files) alone.
rem This is the only place that lists what is published: do not copy this line into the docs.
robocopy "%SOURCE%" "%DEST%" /E /PURGE %DRYRUN% /COPY:DT /DCOPY:T /XD .git unused node_modules dist publications_modern "%SOURCE%\data" "%SOURCE%\site" "%SOURCE%\tools" "%SOURCE%\bat" /XF "%SOURCE%\README.md" "%SOURCE%\AGENTS.md" "%SOURCE%\SETUP_PROCEDURE.md" "%SOURCE%\.gitattributes" "%SOURCE%\.gitignore" ".env*" "*.env" "credential*" "*credentials*" "*.pem" "*.key" ".DS_Store" "Thumbs.db" "._*" /R:1 /W:1 /TEE /LOG:"%LOG%"
set "ROBOCOPY_EXIT=%ERRORLEVEL%"

echo.
findstr /C:"ERROR " "%LOG%" >nul
set "HAS_ROBOCOPY_ERROR=%ERRORLEVEL%"

if %ROBOCOPY_EXIT% GTR 7 goto robocopy_failed
if %HAS_ROBOCOPY_ERROR% EQU 0 goto robocopy_failed

echo.
echo Deploying built publications_modern output...
robocopy "%PUBLICATIONS_DIST%" "%DEST%\publications_modern" /E /PURGE %DRYRUN% /COPY:DT /DCOPY:T /R:1 /W:1 /TEE /LOG+:"%LOG%"
set "PUBLICATIONS_ROBOCOPY_EXIT=%ERRORLEVEL%"

if %PUBLICATIONS_ROBOCOPY_EXIT% GTR 7 goto publications_failed

set "DEPLOY_EXIT=0"
if defined DRYRUN (
    powershell -NoProfile -Command "Write-Host 'Dry run finished. Nothing was copied or deleted.' -ForegroundColor Green"
) else (
    powershell -NoProfile -Command "Write-Host 'Clone to server completed successfully.' -ForegroundColor Green"
)
goto robocopy_done

:robocopy_failed
set "DEPLOY_EXIT=%ROBOCOPY_EXIT%"
if %DEPLOY_EXIT% LSS 8 set "DEPLOY_EXIT=8"
powershell -NoProfile -Command "Write-Host 'Clone to server finished with errors. Review the robocopy output above.' -ForegroundColor Red"
goto robocopy_done

:publications_failed
set "DEPLOY_EXIT=%PUBLICATIONS_ROBOCOPY_EXIT%"
powershell -NoProfile -Command "Write-Host 'Clone to server finished with errors while deploying publications_modern. Review the robocopy output above.' -ForegroundColor Red"

:robocopy_done

rem Robocopy exit codes below 8 mean "no errors" (1 = files copied, 2 = extra files on the server, 3 = both).
echo Robocopy exit code: %ROBOCOPY_EXIT% (below 8 means no errors)
if defined PUBLICATIONS_ROBOCOPY_EXIT echo Publications robocopy exit code: %PUBLICATIONS_ROBOCOPY_EXIT%
echo Robocopy log: "%LOG%"
echo.
if not defined DRYRUN call :wait_for_key

exit /b %DEPLOY_EXIT%

rem Keeps a double-clicked window open until a key is pressed. Skipped when there is no
rem keyboard (the script was started by a program or an AI agent), so it never hangs there.
:wait_for_key
powershell -NoProfile -Command "exit [int][Console]::IsInputRedirected"
if errorlevel 1 exit /b 0
pause
exit /b 0
