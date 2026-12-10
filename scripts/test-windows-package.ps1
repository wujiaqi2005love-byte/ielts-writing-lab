param([Parameter(Mandatory = $true)][string]$PackageDir)
$ErrorActionPreference = 'Stop'
$zip = Join-Path $PackageDir 'IELTS-Writing-Lab-Windows-x64.zip'
$checks = Join-Path $PackageDir 'SHA256SUMS.txt'
$expected = (Get-Content -LiteralPath $checks -Raw).Split(' ')[0]
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) {
    throw 'ZIP checksum does not match.'
}

$extract = Join-Path $PackageDir ('smoke-' + [Guid]::NewGuid().ToString('N'))
Expand-Archive -LiteralPath $zip -DestinationPath $extract
$exe = Join-Path $extract 'IELTS-Writing-Lab/IELTS-Writing-Lab.exe'
$port = 18765
$base = "http://127.0.0.1:$port"
$env:IELTS_DB = Join-Path $extract 'test.sqlite3'
$process = Start-Process -FilePath $exe -ArgumentList '--no-browser','--port',"$port" `
    -WorkingDirectory $extract -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $extract 'stdout.txt') `
    -RedirectStandardError (Join-Path $extract 'stderr.txt')
try {
    $ready = $false
    for ($i = 0; $i -lt 40; $i++) {
        try {
            $status = Invoke-RestMethod "$base/api/health" -TimeoutSec 1
            if ($status.app -eq 'ielts-writing-lab') { $ready = $true; break }
        } catch {
            if ($process.HasExited) { break }
        }
        Start-Sleep -Milliseconds 200
    }
    if (!$ready -or $process.HasExited) {
        Get-Content (Join-Path $extract 'stderr.txt'), (Join-Path $extract 'stdout.txt')
        throw 'The extracted Windows executable did not start.'
    }
    $homepage = Invoke-WebRequest "$base/" -TimeoutSec 5
    $asset = [regex]::Match($homepage.Content, '/assets/[^"]+\.js').Value
    if (!$asset -or (Invoke-WebRequest "$base$asset" -TimeoutSec 5).StatusCode -ne 200) {
        throw 'The packaged frontend is missing.'
    }
    $sample = Invoke-RestMethod "$base/api/demo" -TimeoutSec 5
    $lesson = Invoke-RestMethod "$base/api/lesson" -Method Post -ContentType 'application/json' `
        -Body (@{ question = $sample.question; reference = $sample.reference } | ConvertTo-Json)
    if ($lesson.report.sentences.Count -ne 12 -or !(Test-Path -LiteralPath $env:IELTS_DB -PathType Leaf)) {
        throw 'The packaged demo and database did not pass verification.'
    }
    $prompt = Join-Path (Split-Path $exe -Parent) '_internal/prompts/guided_writing.txt'
    $schema = Invoke-RestMethod "$base/openapi.json" -TimeoutSec 5
    if (!$schema.paths.'/api/guided/hints'.post -or !(Test-Path -LiteralPath $prompt -PathType Leaf)) {
        throw 'The packaged guided writing feature is missing.'
    }
    if (!$schema.paths.'/api/practice/passage'.post -or !$schema.paths.'/api/vocabulary'.get) {
        throw 'The packaged study tools are missing.'
    }
    Write-Host 'Verified extracted executable, frontend, guided writing, study tools, demo lesson, SQLite and ZIP checksum.'
} finally {
    if (!$process.HasExited) { Stop-Process -Id $process.Id }
}
