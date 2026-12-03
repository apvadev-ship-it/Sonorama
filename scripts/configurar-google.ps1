$ErrorActionPreference = 'Stop'
$sonoramaRoot = Split-Path -Parent $PSScriptRoot
$sonoramaEnv = Join-Path $sonoramaRoot '.env.local'
Write-Output 'Cliente OAuth de tipo Aplicación web'
Write-Output 'URI de redirección: http://127.0.0.1:4173/api/church/google/callback'
$sonoramaId = (Read-Host 'ID de cliente OAuth').Trim()
if ($sonoramaId -cnotmatch '^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$') {
    throw 'El ID debe terminar en .apps.googleusercontent.com.'
}
$sonoramaSecure = Read-Host 'Secreto del cliente OAuth (entrada oculta)' -AsSecureString
$sonoramaPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sonoramaSecure)
try {
    $sonoramaSecret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($sonoramaPointer)
    if ($sonoramaSecret -cnotmatch '^[A-Za-z0-9._-]{12,256}$') {
        throw 'El valor no tiene el formato de un secreto de cliente OAuth.'
    }
    $sonoramaLines = @()
    if (Test-Path -LiteralPath $sonoramaEnv -PathType Leaf) {
        $sonoramaLines = @(Get-Content -LiteralPath $sonoramaEnv |
            Where-Object { $_ -notmatch '^\s*(?:export\s+)?SONORAMA_GOOGLE_CLIENT_(?:ID|SECRET)\s*=' })
    }
    $sonoramaLines += 'SONORAMA_GOOGLE_CLIENT_ID=' + $sonoramaId
    $sonoramaLines += 'SONORAMA_GOOGLE_CLIENT_SECRET=' + $sonoramaSecret
    [IO.File]::WriteAllLines($sonoramaEnv, [string[]]$sonoramaLines, [Text.UTF8Encoding]::new($false))
    Write-Output 'OAuth guardado. Reinicia el servidor de Sonorama para habilitar Iniciar sesión con Google.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($sonoramaPointer)
    $sonoramaSecret = $null
    $sonoramaSecure.Dispose()
}
