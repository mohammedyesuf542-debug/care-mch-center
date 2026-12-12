[CmdletBinding()]
param(
    [string]$PublicOrigin,
    [ValidateSet(80, 3000)][int]$Port = 80
)

$ErrorActionPreference = 'Stop'
$os = [version](Get-CimInstance Win32_OperatingSystem).Version
if ($os.Build -lt 20348 -or -not [Environment]::Is64BitOperatingSystem) {
    throw 'This app requires Node.js 24 x64. Use Windows Server 2022 or newer. Windows Server 2012 cannot run the supported stack.'
}
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Run this script from elevated Windows PowerShell.'
}
if (-not $PublicOrigin -or $PublicOrigin -notmatch '^http://(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?::3000)?$') {
    throw 'Supply -PublicOrigin http://YOUR_PUBLIC_IPV4, including :3000 if using -Port 3000.'
}
$origin = [uri]$PublicOrigin
if ($origin.HostNameType -ne [UriHostNameType]::IPv4 -or $origin.Port -ne $Port) {
    throw 'PublicOrigin must contain an IPv4 address and match the selected listening port.'
}

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE."
    }
}

$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtime = Join-Path $env:ProgramFiles 'nodejs'
$node = Join-Path $runtime 'node.exe'
if (-not (Test-Path $node) -or (& $node --version) -notmatch '^v24\.') {
    $release = Invoke-RestMethod 'https://nodejs.org/dist/index.json' |
        Where-Object { $_.version -match '^v24\.' -and $_.lts } | Select-Object -First 1
    if (-not $release) { throw 'Could not locate a Node.js 24 LTS installer.' }
    $version = $release.version
    $msi = Join-Path $env:TEMP ("node-$version-x64-" + [guid]::NewGuid() + '.msi')
    try {
        Invoke-WebRequest "https://nodejs.org/dist/$version/node-$version-x64.msi" -OutFile $msi -UseBasicParsing
        if ((Get-AuthenticodeSignature -FilePath $msi).Status -ne 'Valid') {
            throw 'The Node.js installer signature could not be verified.'
        }
        $install = Start-Process -FilePath msiexec.exe -ArgumentList "/i `"$msi`" /quiet /norestart" -Wait -PassThru -WindowStyle Hidden
        if ($install.ExitCode -ne 0) { throw "Node.js installer exited with code $($install.ExitCode)." }
    } finally {
        if (Test-Path -LiteralPath $msi) { Remove-Item -LiteralPath $msi }
    }
}
if (-not (Test-Path $node) -or (& $node --version) -notmatch '^v24\.') { throw 'Node.js 24 installation could not be verified.' }
$env:Path = "$runtime;$env:Path"
$npm = Join-Path $runtime 'npm.cmd'
$state = Join-Path $env:ProgramData 'CareMCH'
$null = New-Item -ItemType Directory -Force $state
Invoke-Checked -Program 'icacls.exe' -Arguments @($state, '/inheritance:r', '/grant:r',
    '*S-1-5-32-544:(OI)(CI)F', '*S-1-5-18:(OI)(CI)F', '*S-1-5-19:(OI)(CI)RX')
$settings = Join-Path $state 'production.env'
if (-not (Test-Path $settings)) {
    if ($env:DATABASE_URL -notmatch '^postgres(?:ql)?://[^\s"''#]+$') {
        throw 'Provide the URL-encoded Neon PostgreSQL connection string in the process DATABASE_URL environment variable.'
    }
    if ($env:DIRECT_DATABASE_URL -and $env:DIRECT_DATABASE_URL -notmatch '^postgres(?:ql)?://[^\s"''#]+$') {
        throw 'DIRECT_DATABASE_URL must be a URL-encoded PostgreSQL connection string.'
        }
    $jwt = & $node -p "require('node:crypto').randomBytes(48).toString('hex')"
    $setup = & $node -p "require('node:crypto').randomBytes(48).toString('hex')"
    @("DATABASE_URL=$env:DATABASE_URL", "JWT_SECRET=$jwt", "ADMIN_SETUP_TOKEN=$setup") |
        Set-Content -Encoding ASCII $settings
    if ($env:DIRECT_DATABASE_URL) {
        Add-Content -Encoding ASCII $settings "DIRECT_DATABASE_URL=$env:DIRECT_DATABASE_URL"
    }
}
$config = @(Get-Content -LiteralPath $settings | Where-Object { $_ -notmatch '^(PORT|HOST|APP_ORIGIN|NODE_ENV)=' })
$config + @('NODE_ENV=production', 'HOST=0.0.0.0', "PORT=$Port", "APP_ORIGIN=$PublicOrigin") |
    Set-Content -Encoding ASCII -LiteralPath $settings

foreach ($name in @('DATABASE_URL', 'DIRECT_DATABASE_URL', 'JWT_SECRET', 'ADMIN_SETUP_TOKEN', 'NODE_ENV', 'APP_ORIGIN', 'HOST', 'PORT')) {
    Remove-Item "Env:$name" -ErrorAction SilentlyContinue
}

Push-Location $root
try {
    Invoke-Checked -Program $npm -Arguments @('ci', '--include=dev')
    foreach ($command in @(
        @{ File = 'backend/scripts/render-database.js'; Args = @('check') },
        @{ File = 'backend/scripts/prisma.js'; Args = @('generate') },
        @{ File = 'backend/scripts/render-database.js'; Args = @('migrate') },
        @{ File = 'backend/prisma/seed.js'; Args = @() }
    )) {
        Invoke-Checked -Program $node -Arguments (@("--env-file=$settings", $command.File) + $command.Args)
    }
    Invoke-Checked -Program $npm -Arguments @('run', 'build')
} finally { Pop-Location }

$task = 'Care MCH Center'
$entry = Join-Path $root 'backend/src/server.js'
$action = New-ScheduledTaskAction -Execute $node -Argument "--env-file=`"$settings`" `"$entry`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtStartup
$options = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 10 -RestartInterval (New-TimeSpan -Minutes 1)
$identity = New-ScheduledTaskPrincipal -UserId 'S-1-5-19' -LogonType ServiceAccount
Invoke-Checked -Program 'icacls.exe' -Arguments @($root, '/grant:r', '*S-1-5-19:(OI)(CI)RX')
if (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $task }
Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Settings $options -Principal $identity -Force | Out-Null
Start-ScheduledTask -TaskName $task

for ($attempt = 0; $attempt -lt 30; $attempt++) {
    try { $health = Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 2 } catch { $health = $null }
    if ($health.status -eq 'ok') { break }
    Start-Sleep -Seconds 2
}
if ($health.status -ne 'ok') { throw 'The scheduled task did not pass the local health check. Check Get-ScheduledTaskInfo.' }
$rule = 'CareMCH-HTTP'
if (Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue) {
    Get-NetFirewallRule -Name $rule | Get-NetFirewallPortFilter | Set-NetFirewallPortFilter -LocalPort $Port | Out-Null
    Enable-NetFirewallRule -Name $rule | Out-Null
} else {
    New-NetFirewallRule -Name $rule -DisplayName 'Care MCH HTTP' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Program $node | Out-Null
}
Write-Host "Local health passed. Verify $PublicOrigin/api/health from another network before sharing links."
