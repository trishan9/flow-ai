# Starts the local self-hosted LiveKit server for FlowAI video meetings.
# Downloads the official Windows binary to ~\.livekit on first run.
# Backend .env pairs with this via:
#   LIVEKIT_URL=ws://localhost:7880  LIVEKIT_API_KEY=devkey  LIVEKIT_API_SECRET=secret

$dir = Join-Path $env:USERPROFILE ".livekit"
$exe = Join-Path $dir "livekit-server.exe"

if (-not (Test-Path $exe)) {
    Write-Host "Downloading LiveKit server..."
    New-Item -ItemType Directory -Force $dir | Out-Null
    $zip = Join-Path $dir "livekit_windows_amd64.zip"
    Invoke-WebRequest -Uri "https://github.com/livekit/livekit/releases/download/v1.13.3/livekit_1.13.3_windows_amd64.zip" -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath $dir -Force
}

Write-Host "Starting LiveKit server on ws://localhost:7880 (dev mode, keys devkey/secret)..."
& $exe --dev --bind 127.0.0.1
