$ErrorActionPreference = "Stop"

$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$runtimeRoot = Join-Path $repositoryRoot ".local-mongodb"
$mongodPath = Join-Path $runtimeRoot "server\bin\mongod.exe"
$dataPath = Join-Path $runtimeRoot "data"

if (-not (Test-Path -LiteralPath $mongodPath)) {
  throw "MongoDB Community Server is not installed in .local-mongodb. Reinstall the local server archive first."
}

New-Item -ItemType Directory -Force -Path $dataPath | Out-Null
Write-Output "Starting MongoDB on 127.0.0.1:27017. Keep this terminal open while using the app. Press Ctrl+C to stop it."
Write-Output "Database files: $dataPath"
& $mongodPath --quiet --dbpath $dataPath --bind_ip 127.0.0.1 --port 27017
