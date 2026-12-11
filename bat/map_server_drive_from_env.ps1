# Maps Z: to the ECN web share through vpn-box, using the login stored in a .env file.
# Called by map_server_drive_via_vpn.bat. Works in Windows PowerShell 5.1 and PowerShell 7.
# The login is never printed.
#
# Exit codes: 0 = mapped, 64 = the .env file has no login, anything else = the error from "net use".
param(
    [Parameter(Mandatory = $true)][string]$EnvFile,
    [int]$Port = 4450
)

$login = @{}
foreach ($line in [System.IO.File]::ReadAllLines($EnvFile)) {
    if ($line -match '^\s*(IISL_SERVER_USER|IISL_SERVER_PASSWORD)\s*=(.*)$') { $login[$Matches[1]] = $Matches[2] }
}
$user = ([string]$login['IISL_SERVER_USER']).Trim()
$password = [string]$login['IISL_SERVER_PASSWORD']
if (-not $user -or -not $password) { exit 64 }

# The share expects boilerad\<username>. <username>@purdue.edu fails with "System error 86".
$user = ($user -split '@')[0]
if ($user -notmatch '\\') { $user = "boilerad\$user" }

# Quotes one argument the way Windows programs read their command line.
function ConvertTo-QuotedArgument([string]$Text) {
    '"' + (($Text -replace '(\\*)"', '$1$1\"') -replace '(\\+)$', '$1$1') + '"'
}

$start = New-Object System.Diagnostics.ProcessStartInfo
$start.FileName = Join-Path $env:SystemRoot 'System32\net.exe'
$start.Arguments = 'use Z: \\127.0.0.1\web /TCPPORT:{0} {1} {2} /persistent:no' -f $Port,
    (ConvertTo-QuotedArgument "/user:$user"), (ConvertTo-QuotedArgument $password)
$start.UseShellExecute = $false
$process = [System.Diagnostics.Process]::Start($start)
$process.WaitForExit()
exit $process.ExitCode
