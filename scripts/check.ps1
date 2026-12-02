$ErrorActionPreference = "Stop"

$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if ((Test-Path $cargoBin) -and ($env:Path -notlike "*$cargoBin*")) {
    $env:Path = "$cargoBin;$env:Path"
}

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Error "cargo is not installed or not available on PATH. Install Rust before running project checks."
}

# Fallback cleanly to WinLibs MinGW-w64 GNU toolchain if MSVC link.exe is unavailable
if (-not (Get-Command link.exe -ErrorAction SilentlyContinue)) {
    $winLibsPkg = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Directory -Filter "BrechtSanders.WinLibs*" -ErrorAction SilentlyContinue |
        Get-ChildItem -Directory -Filter "mingw64" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
    if ($winLibsPkg) {
        $mingwBin = Join-Path $winLibsPkg "bin"
        if ($env:Path -notlike "*$mingwBin*") {
            $env:Path = "$mingwBin;$env:Path"
        }
        $env:RUSTUP_TOOLCHAIN = "stable-x86_64-pc-windows-gnu"
    }
}

cargo fmt --all -- --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

cargo clippy --workspace --all-targets -- -D warnings
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

cargo test --workspace
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }


