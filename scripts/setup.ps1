param(
    [string]$Python = "python",
    [switch]$WithModels,
    [switch]$TrainDemoModel
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE." }
}
Invoke-Checked $Python @("-c", "import sys; assert sys.version_info >= (3, 11), 'Use Python 3.11 or newer.'")
Invoke-Checked $Python @("-m", "venv", ".venv")
$runtime = (Resolve-Path ".venv/Scripts/python.exe").Path
Invoke-Checked $runtime @("-m", "pip", "install", "-r", "backend/requirements.txt")
Push-Location frontend
try { Invoke-Checked "npm.cmd" @("ci") } finally { Pop-Location }
if ($WithModels -or $TrainDemoModel) {
    Invoke-Checked $runtime @("-m", "pip", "install", "torch", "torchvision", "--index-url", "https://download.pytorch.org/whl/cpu")
    Invoke-Checked $runtime @("-m", "pip", "install", "-r", "ml/requirements.txt")
    Invoke-Checked $runtime @("-m", "ml.download_initial_models")
}
if ($TrainDemoModel) {
    Invoke-Checked $runtime @("-m", "ml.datasets.qr4change", "--per-class", "80")
    Invoke-Checked $runtime @("-m", "ml.training.train", "ml/datasets/local/qr4change/manifest.csv", "--epochs", "8", "--threads", "2")
}
