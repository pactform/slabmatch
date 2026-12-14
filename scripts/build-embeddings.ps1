<#
.SYNOPSIS
  Precomputes Jina CLIP v2 visual embeddings (512-d) for all slabs in catalogue-data.js
  and writes cpanel-api/slab-embeddings.json for upload to designvault.org/slabmatch-api/.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\build-embeddings.ps1 -ApiKey "jina_xxxxxxxx"

.NOTES
  - Runs natively on Windows PowerShell (no Python or Node.js required).
  - Supports incremental updates: slabs already present in cpanel-api/slab-embeddings.json are reused
    unless -Force is specified.
#>
param(
    [string]$ApiKey = $env:JINA_API_KEY,
    [int]$Dimensions = 512,
    [int]$BatchSize = 16,
    [int]$MaxImagePx = 512,
    [int]$MaxPerAlbum = 3,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($ApiKey)) {
    Write-Host "ERROR: Jina API key is required." -ForegroundColor Red
    Write-Host "Pass -ApiKey 'jina_...' or set `$env:JINA_API_KEY first." -ForegroundColor Yellow
    Write-Host "Get a free key at: https://jina.ai/embeddings/"
    exit 1
}

Add-Type -AssemblyName System.Drawing

$rootDir = Split-Path -Parent $PSScriptRoot
$catPath = Join-Path $rootDir 'catalogue-data.js'
$outDir  = Join-Path $rootDir 'cpanel-api'
$outPath = Join-Path $outDir 'slab-embeddings.json'

if (-not (Test-Path $catPath)) {
    throw "catalogue-data.js not found at $catPath"
}
if (-not (Test-Path $outDir)) {
    New-Item -ItemType Directory -Path $outDir | Out-Null
}

# Parse window.CATALOGUE_SLABS=[...]
$catRaw = ([IO.File]::ReadAllText($catPath).Trim() -replace '^window\.CATALOGUE_SLABS=','').TrimEnd(';')
$slabs = $catRaw | ConvertFrom-Json
Write-Host "Loaded $($slabs.Count) slabs from catalogue-data.js" -ForegroundColor Cyan

# Load existing embeddings if incremental
$existingMap = @{}
if (-not $Force -and (Test-Path $outPath)) {
    try {
        $prev = [IO.File]::ReadAllText($outPath) | ConvertFrom-Json
        if ($prev.dimensions -eq $Dimensions -and $prev.slabs) {
            foreach ($item in $prev.slabs) {
                if ($item.img -and $item.v) {
                    $existingMap[$item.img] = $item
                }
            }
            Write-Host "Reusing $($existingMap.Count) existing embeddings from $outPath" -ForegroundColor DarkGray
        }
    } catch {
        Write-Warning "Could not parse existing $outPath; rebuilding from scratch."
    }
}

# Helper: resize image to max dimension and encode as base64 JPEG data URL
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 82L)

function Convert-ImageToDataUrl([string]$filePath, [int]$maxPx) {
    $img = [System.Drawing.Image]::FromFile($filePath)
    try {
        $w = $img.Width
        $h = $img.Height
        $scale = [Math]::Min(1.0, [Math]::Min($maxPx / [double]$w, $maxPx / [double]$h))
        $nw = [Math]::Max(1, [int][Math]::Round($w * $scale))
        $nh = [Math]::Max(1, [int][Math]::Round($h * $scale))

        $bmp = New-Object System.Drawing.Bitmap($nw, $nh)
        try {
            $g = [System.Drawing.Graphics]::FromImage($bmp)
            try {
                $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $g.DrawImage($img, 0, 0, $nw, $nh)
            } finally {
                $g.Dispose()
            }
            $ms = New-Object System.IO.MemoryStream
            try {
                $bmp.Save($ms, $jpegCodec, $encParams)
                $b64 = [Convert]::ToBase64String($ms.ToArray())
                return "data:image/jpeg;base64,$b64"
            } finally {
                $ms.Dispose()
            }
        } finally {
            $bmp.Dispose()
        }
    } finally {
        $img.Dispose()
    }
}

# Helper: select up to $MaxPerAlbum evenly-spaced photos from each album (first, middle, last)
function Get-AlbumPhotos($slab, [int]$maxPerAlbum) {
    $list = @()
    if ($slab.imgs -and $slab.imgs.Count -gt 0) {
        $list = @($slab.imgs | ForEach-Object { ($_ -replace '^/+','') })
    } elseif ($slab.img) {
        $list = @(($slab.img -replace '^/+',''))
    }
    if ($maxPerAlbum -le 0 -or $list.Count -le $maxPerAlbum) {
        return $list
    }
    $picked = @()
    $seen = @{}
    for ($k = 0; $k -lt $maxPerAlbum; $k++) {
        $idx = [int][Math]::Round($k * ($list.Count - 1) / [double]($maxPerAlbum - 1))
        $p = $list[$idx]
        if (-not $seen.ContainsKey($p)) {
            $seen[$p] = $true
            $picked += $p
        }
    }
    return $picked
}

# Build target list of (slab, relImg) across all albums
$allTargets = New-Object System.Collections.ArrayList
$toEmbed = New-Object System.Collections.ArrayList
foreach ($s in $slabs) {
    $photos = Get-AlbumPhotos -slab $s -maxPerAlbum $MaxPerAlbum
    foreach ($relImg in $photos) {
        [void]$allTargets.Add(@{ slab = $s; relImg = $relImg })
        if (-not $existingMap.ContainsKey($relImg)) {
            $fullImg = Join-Path $rootDir ($relImg -replace '/','\')
            if (Test-Path $fullImg) {
                [void]$toEmbed.Add(@{ slab = $s; relImg = $relImg; fullImg = $fullImg })
            } else {
                Write-Warning "Missing image for $($s.c): $fullImg"
            }
        }
    }
}

Write-Host "Target: $($allTargets.Count) photos across $($slabs.Count) albums (up to $MaxPerAlbum/album). Need to embed $($toEmbed.Count) new photo(s)..." -ForegroundColor Cyan

$headers = @{
    'Authorization' = "Bearer $ApiKey"
    'Content-Type'  = 'application/json'
}

for ($i = 0; $i -lt $toEmbed.Count; $i += $BatchSize) {
    $end = [Math]::Min($i + $BatchSize - 1, $toEmbed.Count - 1)
    $batch = $toEmbed[$i..$end]
    $inputs = @()
    foreach ($entry in $batch) {
        $dataUrl = Convert-ImageToDataUrl -filePath $entry.fullImg -maxPx $MaxImagePx
        $inputs += @{ image = $dataUrl }
    }

    $body = @{
        model          = 'jina-clip-v2'
        dimensions     = $Dimensions
        normalized     = $true
        embedding_type = 'float'
        input          = $inputs
    } | ConvertTo-Json -Depth 4 -Compress

    Write-Host ("[{0}/{1}] Embedding batch ({2} images)..." -f ($end + 1), $toEmbed.Count, $batch.Count)
    $resp = $null
    for ($attempt = 1; $attempt -le 6; $attempt++) {
        try {
            $resp = Invoke-RestMethod -Uri 'https://api.jina.ai/v1/embeddings' -Method Post -Headers $headers -Body $body -TimeoutSec 60
            break
        } catch {
            $statusCode = 0
            try { $statusCode = [int]$_.Exception.Response.StatusCode } catch {}
            if ($statusCode -eq 429 -or $statusCode -ge 500) {
                $waitSec = [Math]::Min(65, 10 * $attempt)
                Write-Host "  Rate-limited ($statusCode). Waiting ${waitSec}s before retry $attempt/6..." -ForegroundColor Yellow
                Start-Sleep -Seconds $waitSec
            } else {
                throw
            }
        }
    }
    if (-not $resp) {
        throw "Failed after retries at batch starting $i"
    }
    Start-Sleep -Milliseconds 1500

    if (-not $resp.data -or $resp.data.Count -ne $batch.Count) {
        throw "Unexpected Jina response at batch starting $i"
    }

    for ($j = 0; $j -lt $batch.Count; $j++) {
        $entry = $batch[$j]
        $vec = @()
        foreach ($num in $resp.data[$j].embedding) {
            $vec += [Math]::Round([double]$num, 5)
        }
        $existingMap[$entry.relImg] = [ordered]@{
            c   = $entry.slab.c
            n   = $entry.slab.n
            img = $entry.relImg
            v   = $vec
        }
    }

    # Save progress after each batch so partial runs are never lost
    $orderedSlabs = @()
    foreach ($t in $allTargets) {
        if ($existingMap.ContainsKey($t.relImg)) {
            $orderedSlabs += $existingMap[$t.relImg]
        }
    }
    $outObj = [ordered]@{
        model      = 'jina-clip-v2'
        dimensions = $Dimensions
        updatedAt  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        slabs      = $orderedSlabs
    }
    $jsonText = $outObj | ConvertTo-Json -Depth 5 -Compress
    [IO.File]::WriteAllText($outPath, $jsonText, [Text.UTF8Encoding]::new($false))
}

$sizeKb = [Math]::Round((Get-Item $outPath).Length / 1024, 1)
Write-Host "Done! Saved $($existingMap.Count) slab embeddings to $outPath ($sizeKb KB)" -ForegroundColor Green
Write-Host "Next: upload cpanel-api/match.php, cpanel-api/config.php, and cpanel-api/slab-embeddings.json to designvault.org/slabmatch-api/" -ForegroundColor Yellow
