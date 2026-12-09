param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 8765,
    [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)

function Run-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE." }
}

$address = "http://127.0.0.1:$Port"
try { $health = Invoke-RestMethod "$address/api/health" -TimeoutSec 2 } catch { $health = $null }
if ($health.app -eq 'ielts-writing-lab') {
    Write-Host "IELTS Writing Lab is already running at $address"
    if (!$NoBrowser) { Start-Process $address }
    exit 0
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$nodeVersion = [version](& $node -p process.versions.node)
if ($nodeVersion -lt [version]"22.13") { throw "Install Node.js 22.13+ (Node 24 LTS recommended)." }
if (!(Test-Path '.venv\Scripts\python.exe')) {
    $python = (Get-Command python.exe -ErrorAction Stop).Source
    $pythonVersion = [version]((& $python --version) -replace "^Python ", "")
    if ($pythonVersion -lt [version]"3.11") { throw "Install Python 3.11 or newer." }
    Run-Checked $python @('-m','venv','.venv')
}
$venv = (Resolve-Path '.venv\Scripts\python.exe').Path
Run-Checked $venv @('-m','pip','install','--disable-pip-version-check','-r','requirements.txt')

$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if ($npm) {
    $npmProgram = $npm.Source
    $npmPrefix = @()
} else {
    $npmFolder = Join-Path (Get-Location) '.tools\npm'
    $npmCli = Join-Path $npmFolder 'package\bin\npm-cli.js'
    if (!(Test-Path -LiteralPath $npmCli)) {
        New-Item -ItemType Directory -Force -Path $npmFolder | Out-Null
        $archive = Join-Path $npmFolder 'npm.tgz'
        Invoke-WebRequest -UseBasicParsing 'https://registry.npmjs.org/npm/-/npm-11.6.4.tgz' -OutFile $archive
        Run-Checked 'tar.exe' @('-xf',$archive,'-C',$npmFolder)
    }
    $npmProgram = $node
    $npmPrefix = @($npmCli)
}
Push-Location 'frontend'
try {
    Run-Checked $npmProgram ($npmPrefix + @('ci','--no-fund','--no-audit'))
    Run-Checked $npmProgram ($npmPrefix + @('run','build'))
} finally { Pop-Location }

$logDir = Join-Path (Get-Location) 'data'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$server = Start-Process $venv -ArgumentList @('-m','uvicorn','backend.main:app','--host','127.0.0.1','--port',"$Port",'--no-access-log') -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $logDir 'startup.log')
try {
    $started = $false
    for ($i = 0; $i -lt 40; $i++) {
        if ($server.HasExited) { break }
        try {
            if ((Invoke-RestMethod "$address/api/health" -TimeoutSec 1).app -eq 'ielts-writing-lab') {
                $started = $true
                break
            }
        } catch { Start-Sleep -Milliseconds 250 }
    }
    if (!$started) { throw "Server failed to start. Check port $Port and data/startup.log." }
    Write-Host "IELTS Writing Lab: $address"
    Write-Host "Keep this window open. Press Ctrl+C to stop."
    if (!$NoBrowser) { Start-Process $address }
    while (!$server.HasExited) { Start-Sleep -Seconds 1 }
    if ($server.ExitCode -ne 0) { throw "Server exited. See data/startup.log." }
} finally {
    if (!$server.HasExited) { Stop-Process -Id $server.Id }
}
