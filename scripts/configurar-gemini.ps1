$ErrorActionPreference = 'Stop'
$sonoramaRoot = Split-Path -Parent $PSScriptRoot
$sonoramaEnv = Join-Path $sonoramaRoot '.env.local'
$sonoramaSecure = Read-Host 'Clave privada de Gemini (entrada oculta)' -AsSecureString
$sonoramaPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sonoramaSecure)
try {
    $sonoramaKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($sonoramaPointer)
    if ($sonoramaKey -cnotmatch '^[A-Za-z0-9][A-Za-z0-9._-]{19,255}$') {
        throw 'La clave tiene un formato inesperado. Copia solo el valor de Google AI Studio.'
    }
    $sonoramaLines = @()
    if (Test-Path -LiteralPath $sonoramaEnv -PathType Leaf) {
        $sonoramaLines = @(Get-Content -LiteralPath $sonoramaEnv |
            Where-Object { $_ -notmatch '^\s*(?:export\s+)?SONORAMA_GEMINI_API_KEY\s*=' })
    }
    $sonoramaLines += 'SONORAMA_GEMINI_API_KEY=' + $sonoramaKey
    [IO.File]::WriteAllLines($sonoramaEnv, [string[]]$sonoramaLines, [Text.UTF8Encoding]::new($false))
    Write-Output 'La clave se guardó en .env.local. Reinicia el servidor de Sonorama para cargarla.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($sonoramaPointer)
    $sonoramaKey = $null
    $sonoramaSecure.Dispose()
}
