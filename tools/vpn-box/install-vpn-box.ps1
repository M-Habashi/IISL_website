<#
.SYNOPSIS
  Builds the "vpn-box" WSL environment from scratch: a tiny Alpine Linux distro that
  connects to the Purdue Cisco AnyConnect VPN with OpenConnect and exposes it only as
  local ports (SOCKS5 127.0.0.1:11080 and SMB forward 127.0.0.1:4450). Windows
  networking, DNS and Wi-Fi are never changed.

  Full walkthrough: SETUP_PROCEDURE.md in the repository root.

.EXAMPLE
  pwsh -File tools\vpn-box\install-vpn-box.ps1
  pwsh -File tools\vpn-box\install-vpn-box.ps1 -InstallDir C:\wsl\vpn-box
  pwsh -File tools\vpn-box\install-vpn-box.ps1 -UpdateScriptsOnly   # re-copy scripts into an existing vpn-box
#>
param(
    [string]$Name = 'vpn-box',
    [string]$InstallDir = 'D:\wsl\vpn-box',
    # ocproxy has no Alpine package; it is built from this exact upstream commit.
    [string]$OcproxyCommit = 'c98f06d942970cdf35dd66ab46840f7d6d567b60',
    [switch]$UpdateScriptsOnly
)

$ErrorActionPreference = 'Stop'
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Write-Step([string]$msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

# Feeds $text to a shell command inside the distro via stdin.
# The text goes through a BOM-less, LF-only temp file and Start-Process stdin
# redirection: piping strings to native programs adds a BOM in Windows PowerShell 5.1
# and CRLF line endings. --exec avoids wsl's own shell re-parsing of the command.
function Send-ToBox([string]$text, [string]$shellCmd) {
    $tmp = [IO.Path]::GetTempFileName()
    try {
        [IO.File]::WriteAllText($tmp, ($text -replace "`r", ''), (New-Object System.Text.UTF8Encoding($false)))
        $argLine = "-d $Name -u root --exec sh -c `"$shellCmd`""
        $p = Start-Process -FilePath wsl.exe -ArgumentList $argLine -RedirectStandardInput $tmp -NoNewWindow -Wait -PassThru
        return $p.ExitCode
    } finally { Remove-Item -Force $tmp -ErrorAction SilentlyContinue }
}

# Runs a shell script inside the distro (stops at the first failing command).
function Invoke-Box([string]$script) {
    $code = Send-ToBox $script 'sh -e -s'
    if ($code -ne 0) { throw "A step inside $Name failed (exit $code)." }
}

# Copies one text file into the distro with LF endings and the given mode.
function Copy-IntoBox([string]$source, [string]$dest, [string]$mode) {
    $code = Send-ToBox ([IO.File]::ReadAllText($source)) "tr -d '\r' > $dest && chmod $mode $dest"
    if ($code -ne 0) { throw "Copying $source to $dest failed (exit $code)." }
}

function Get-DistroNames {
    ((wsl.exe -l -q) -replace "`0", '') | ForEach-Object { $_.Trim() } | Where-Object { $_ }
}

# ---------------------------------------------------------------- prerequisites
Write-Step 'Checking prerequisites'
if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) {
    throw 'WSL is not installed. Run "wsl --install --no-distribution" as administrator, reboot, then rerun this script.'
}
$build = [Environment]::OSVersion.Version.Build
if ($build -lt 26100) {
    Write-Warning "Windows build $build is older than 24H2 (26100): 'net use /TCPPORT' (used to map Z: through vpn-box) may be missing. The VPN itself still works."
}
$exists = (Get-DistroNames) -contains $Name

if ($UpdateScriptsOnly) {
    if (-not $exists) { throw "$Name does not exist yet; run without -UpdateScriptsOnly first." }
} else {
    if ($exists) { throw "A WSL distro named '$Name' already exists. Use -UpdateScriptsOnly, choose another -Name, or remove it with: wsl --unregister $Name" }

    # ------------------------------------------------------------ Alpine rootfs
    Write-Step 'Downloading the latest Alpine Linux mini root filesystem'
    $base = 'https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/x86_64'
    $yaml = (Invoke-WebRequest -UseBasicParsing "$base/latest-releases.yaml").Content
    if ($yaml -is [byte[]]) { $yaml = [Text.Encoding]::UTF8.GetString($yaml) }
    $m = [regex]::Match($yaml, '(?s)flavor: alpine-minirootfs.*?file: (\S+).*?sha256: ([0-9a-f]{64})')
    if (-not $m.Success) { throw 'Could not find alpine-minirootfs in latest-releases.yaml.' }
    $file = $m.Groups[1].Value; $sha = $m.Groups[2].Value
    $dl = Join-Path ([IO.Path]::GetTempPath()) ("vpn-box-dl-" + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $dl | Out-Null
    $tar = Join-Path $dl $file
    Invoke-WebRequest -UseBasicParsing "$base/$file" -OutFile $tar
    $got = (Get-FileHash $tar -Algorithm SHA256).Hash.ToLower()
    if ($got -ne $sha) { throw "Checksum mismatch for $file (expected $sha, got $got)." }
    Write-Host "  $file  sha256 OK"

    Write-Step "Importing $Name into $InstallDir"
    New-Item -ItemType Directory -Force $InstallDir | Out-Null
    wsl.exe --import $Name $InstallDir $tar --version 2
    if ($LASTEXITCODE -ne 0) { throw 'wsl --import failed.' }
    Remove-Item -Recurse -Force $dl

    # ------------------------------------------------------------ packages
    Write-Step 'Installing OpenConnect and socat; building ocproxy'
    Invoke-Box @"
apk update >/dev/null
apk add --no-cache openconnect socat libevent >/dev/null
apk add --no-cache --virtual .build gcc make musl-dev autoconf automake libevent-dev linux-headers git >/dev/null
rm -rf /tmp/ocproxy
git clone -q https://github.com/cernekee/ocproxy.git /tmp/ocproxy
cd /tmp/ocproxy
git checkout -q $OcproxyCommit
sh ./autogen.sh >/dev/null 2>&1
./configure --prefix=/usr/local >/dev/null
make -j4 >/dev/null 2>&1
make install >/dev/null
cd /
rm -rf /tmp/ocproxy
apk del .build >/dev/null
"@
}

# ---------------------------------------------------------------- scripts
Write-Step 'Installing the vpn-box scripts'
foreach ($s in 'vpn-up', 'vpn-down', 'vpn-status', 'winbrowser') {
    Copy-IntoBox (Join-Path $here "linux\$s") "/usr/local/bin/$s" '755'
}
$confExists = $false
if ($UpdateScriptsOnly) {
    wsl.exe -d $Name -u root --exec test -s /etc/vpn-box.conf
    $confExists = ($LASTEXITCODE -eq 0)
}
if ($confExists) {
    Write-Host '  keeping existing /etc/vpn-box.conf'
} else {
    Copy-IntoBox (Join-Path $here 'linux\vpn-box.conf') '/etc/vpn-box.conf' '644'
}

Write-Step "Writing Windows launchers to $InstallDir"
New-Item -ItemType Directory -Force $InstallDir | Out-Null
foreach ($c in Get-ChildItem (Join-Path $here 'windows') -Filter *.cmd) {
    $text = (Get-Content -Raw $c.FullName) -replace "`r", ''
    $text = $text -replace '\bvpn-box\b', $Name
    [IO.File]::WriteAllText((Join-Path $InstallDir $c.Name), ($text -replace "`n", "`r`n"), [Text.Encoding]::ASCII)
}
Copy-Item (Join-Path $here 'README.txt') (Join-Path $InstallDir 'README.txt') -Force

# ---------------------------------------------------------------- verify
Write-Step 'Verifying'
Invoke-Box @'
openconnect --version | head -1
command -v ocproxy socat winbrowser vpn-up vpn-down vpn-status
grep '^VPN_SERVER\|^FORWARDS' /etc/vpn-box.conf
'@
wsl.exe --terminate $Name | Out-Null

if (-not $UpdateScriptsOnly) {
    # Let the virtual disk give unused space back to Windows. This only works when no
    # other WSL distro holds the VM, so failure here is harmless.
    Start-Sleep 3
    $sparse = (wsl.exe --manage $Name --set-sparse true --allow-unsafe 2>&1) -replace "`0", ''
    if ($LASTEXITCODE -ne 0) { Write-Host "  (sparse disk not enabled: $(($sparse | Out-String).Trim()))" }
}

Write-Host "`nDone. Next steps:" -ForegroundColor Green
Write-Host "  1. Connect:   $InstallDir\vpn-up.cmd   (sign in in the browser, approve the number in Authenticator)"
Write-Host "  2. Check:     $InstallDir\vpn-status.cmd"
Write-Host "  3. Publish:   <repo>\bat\map_server_drive_via_vpn.bat, then <repo>\bat\clone_to_server.bat"
Write-Host "  4. Stop:      $InstallDir\vpn-down.cmd"
