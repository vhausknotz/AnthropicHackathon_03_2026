$ErrorActionPreference = "Stop"

$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendEnv = Join-Path $ROOT "backend\.env"
$backendEnvExample = Join-Path $ROOT "backend\.env.example"
$venvDir = Join-Path $ROOT "backend\.venv"

if (-not (Test-Path $backendEnv)) {
    Copy-Item $backendEnvExample $backendEnv
    Write-Host "Created backend/.env from .env.example - add your ANTHROPIC_API_KEY."
    exit 1
}

$envContent = Get-Content $backendEnv -Raw
if ($envContent -notmatch 'ANTHROPIC_API_KEY=sk-') {
    Write-Host "ERROR: Set your ANTHROPIC_API_KEY in backend/.env before starting."
    Write-Host "It should look like: ANTHROPIC_API_KEY=sk-ant-..."
    exit 1
}

if (Get-Command py -ErrorAction SilentlyContinue) {
    $pythonCmd = "py"
} else {
    $pythonCmd = "python"
}

if (-not (Test-Path $venvDir)) {
    Write-Host "Creating Python venv..."
    & $pythonCmd -m venv $venvDir
}

$pipExe = Join-Path $venvDir "Scripts\pip.exe"
$pythonExe = Join-Path $venvDir "Scripts\python.exe"

Write-Host "Installing backend dependencies..."
& $pipExe install -q -r (Join-Path $ROOT "backend\requirements.txt")

$nodeModules = Join-Path $ROOT "frontend\node_modules"
if (-not (Test-Path $nodeModules)) {
    Write-Host "Installing frontend dependencies..."
    Push-Location (Join-Path $ROOT "frontend")
    npm install
    Pop-Location
}

Write-Host ""
Write-Host "Starting backend  -> http://localhost:8000"
Write-Host "Starting frontend -> http://localhost:5173"
Write-Host ""

$backendProc = Start-Process `
    -FilePath $pythonExe `
    -ArgumentList "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--reload" `
    -WorkingDirectory (Join-Path $ROOT "backend") `
    -PassThru

$frontendProc = Start-Process `
    -FilePath "npm.cmd" `
    -ArgumentList "run", "dev" `
    -WorkingDirectory (Join-Path $ROOT "frontend") `
    -PassThru

try {
    Wait-Process -Id $backendProc.Id, $frontendProc.Id
}
finally {
    Write-Host ""
    Write-Host "Shutting down..."
    foreach ($proc in @($backendProc, $frontendProc)) {
        if ($proc -and -not $proc.HasExited) {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        }
    }
}