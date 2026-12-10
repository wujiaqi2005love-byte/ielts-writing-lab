param(
    [Parameter(Mandatory = $true)][string]$OutputDir,
    [string]$Python = 'python'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Push-Location -LiteralPath $root
try {
    $output = [IO.Path]::GetFullPath($OutputDir)
    if (!(Test-Path -LiteralPath 'frontend/dist/index.html' -PathType Leaf)) {
        throw 'Run npm ci and npm run build in frontend before packaging.'
    }

    & $Python -c 'import sys; assert sys.maxsize > 2**32'
    if ($LASTEXITCODE -ne 0) { throw 'A 64-bit Windows Python is required to build the x64 release.' }

    $name = 'IELTS-Writing-Lab'
    $cache = Join-Path $output 'build'
    $stage = Join-Path $output 'stage'
    New-Item -Path $output -ItemType Directory -Force | Out-Null

    & $Python -m PyInstaller --noconfirm --onedir --hide-console hide-early --name $name --paths $root `
        --workpath (Join-Path $cache 'work') --specpath $cache --distpath $stage `
        --add-data "$(Join-Path $root 'frontend/dist'):frontend/dist" --add-data "$(Join-Path $root 'prompts'):prompts" `
        'scripts/launch_windows.py'
    if ($LASTEXITCODE -ne 0) { throw 'Windows packaging failed.' }

    $portable = Join-Path $stage $name
    Copy-Item -LiteralPath 'scripts/windows-quick-start.txt' -Destination (Join-Path $portable 'README.txt')
    Copy-Item -LiteralPath 'LICENSE' -Destination $portable
    Copy-Item -LiteralPath 'frontend/src/brands/LICENSE' -Destination (Join-Path $portable 'LICENSE-LobeHub.txt')
    $zipName = 'IELTS-Writing-Lab-Windows-x64.zip'
    $zip = Join-Path $output $zipName
    Compress-Archive -LiteralPath $portable -DestinationPath $zip -CompressionLevel Optimal -Force
    $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText(
        (Join-Path $output 'SHA256SUMS.txt'), "$hash  $zipName`n", [Text.UTF8Encoding]::new($false)
    )
    Write-Host "Windows release ready: $zip"
} finally {
    Pop-Location
}
