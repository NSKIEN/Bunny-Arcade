param(
    [string]$SourceDir = "raw-videos",
    [string]$OutDir = "assets/videos",
    [int]$MaxSide = 640,
    [int]$Crf = 28,
    [string]$MaxRate = "450k",
    [string]$AudioBitrate = "64k",
    [switch]$Force
)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path

function Find-Tool {
    param([string]$Name)
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\$Name.exe")
    )
    $wingetPkgs = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages"
    if (Test-Path $wingetPkgs) {
        $found = Get-ChildItem -Path $wingetPkgs -Filter "$Name.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found) { $candidates += $found.FullName }
    }
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $null
}

$ffmpeg = Find-Tool "ffmpeg"
$ffprobe = Find-Tool "ffprobe"
if (-not $ffmpeg -or -not $ffprobe) {
    Write-Error "Khong tim thay ffmpeg/ffprobe! Hay cai dat bang lenh: winget install Gyan.FFmpeg.Essentials"
    exit 1
}

Write-Output "Using ffmpeg: $ffmpeg"

$srcPath = Join-Path $root $SourceDir
$clipsPath = Join-Path $root "$OutDir/clips"
$postersPath = Join-Path $root "$OutDir/posters"
$manifestPath = Join-Path $root "$OutDir/manifest.json"

New-Item -ItemType Directory -Force -Path $srcPath | Out-Null
New-Item -ItemType Directory -Force -Path $clipsPath | Out-Null
New-Item -ItemType Directory -Force -Path $postersPath | Out-Null

# Load existing manifest for incremental skip when source hash matches
$existingByHash = @{}
if (-not $Force -and (Test-Path $manifestPath)) {
    try {
        $prev = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($v in $prev.videos) {
            if ($v.hash) { $existingByHash[$v.hash] = $v }
        }
    } catch {}
}

$files = Get-ChildItem -Path $srcPath -File | Where-Object {
    $_.Extension.ToLower() -match '^\.(mp4|mov|webm|m4v)$'
} | Sort-Object Name

$seenHashes = @{}
$uniqueFiles = @()
$dupCount = 0

foreach ($file in $files) {
    $hash = (Get-FileHash -Path $file.FullName -Algorithm SHA256).Hash.Substring(0, 12).ToLower()
    if ($seenHashes.ContainsKey($hash)) {
        $dupCount++
        continue
    }
    $seenHashes[$hash] = $true
    $uniqueFiles += [PSCustomObject]@{ File = $file; Hash = $hash }
}

Write-Output "Found $($uniqueFiles.Count) unique videos (skipped $dupCount duplicates)."

$keepClipFiles = @{}
$keepPosterFiles = @{}
$entries = @()
$index = 0

foreach ($item in $uniqueFiles) {
    $index++
    $id = "ngoc_v{0:D3}" -f $index
    $clipFileName = "$id.mp4"
    $posterFileName = "$id.jpg"
    $clipDest = Join-Path $clipsPath $clipFileName
    $posterDest = Join-Path $postersPath $posterFileName

    $keepClipFiles[$clipFileName] = $true
    $keepPosterFiles[$posterFileName] = $true

    $reused = $false
    if (-not $Force -and $existingByHash.ContainsKey($item.Hash)) {
        $old = $existingByHash[$item.Hash]
        $oldClipFull = Join-Path $root $old.src
        $oldPosterFull = Join-Path $root $old.poster
        if ((Test-Path $oldClipFull) -and (Test-Path $oldPosterFull) -and ($old.id -eq $id)) {
            $entries += $old
            $reused = $true
        }
    }

    if (-not $reused) {
        Write-Output "[$index/$($uniqueFiles.Count)] Encoding $($item.File.Name) -> $clipFileName ..."
        $vf = "scale='if(gt(iw,ih),min($MaxSide,iw),-2)':'if(gt(iw,ih),-2,min($MaxSide,ih))',fps=fps=30:round=near"
        $ffArgs = @(
            "-y", "-v", "error",
            "-i", $item.File.FullName,
            "-vf", $vf,
            "-c:v", "libx264",
            "-preset", "medium",
            "-crf", "$Crf",
            "-maxrate", $MaxRate,
            "-bufsize", "900k",
            "-pix_fmt", "yuv420p",
            "-profile:v", "main",
            "-level", "3.1",
            "-c:a", "aac",
            "-b:a", $AudioBitrate,
            "-ac", "2",
            "-movflags", "+faststart",
            $clipDest
        )
        & $ffmpeg @ffArgs
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Failed to encode $($item.File.Name), skipping."
            continue
        }

        # Extract poster frame at 0.5s (fallback to 0s if very short)
        & $ffmpeg -y -v error -ss 0.5 -i $clipDest -vframes 1 -q:v 5 $posterDest
        if (-not (Test-Path $posterDest) -or ((Get-Item $posterDest).Length -eq 0)) {
            & $ffmpeg -y -v error -ss 0 -i $clipDest -vframes 1 -q:v 5 $posterDest
        }

        # Probe output metadata
        $probeJson = & $ffprobe -v quiet -print_format json -show_format -show_streams $clipDest | Out-String
        $probe = $probeJson | ConvertFrom-Json
        $vStream = $probe.streams | Where-Object { $_.codec_type -eq "video" } | Select-Object -First 1
        $aStream = $probe.streams | Where-Object { $_.codec_type -eq "audio" } | Select-Object -First 1

        $dur = [Math]::Round([double]($probe.format.duration), 1)
        $w = [int]($vStream.width)
        $h = [int]($vStream.height)
        $sizeKB = [Math]::Round(((Get-Item $clipDest).Length / 1KB), 1)

        $entries += [PSCustomObject]@{
            id = $id
            src = "$OutDir/clips/$clipFileName"
            poster = "$OutDir/posters/$posterFileName"
            duration = $dur
            width = $w
            height = $h
            hasAudio = [bool]($null -ne $aStream)
            sizeKB = $sizeKB
            hash = $item.Hash
        }
    }
}

# Remove stale files if video count shrunk
Get-ChildItem -Path $clipsPath -File | Where-Object { -not $keepClipFiles.ContainsKey($_.Name) } | Remove-Item -Force
Get-ChildItem -Path $postersPath -File | Where-Object { -not $keepPosterFiles.ContainsKey($_.Name) } | Remove-Item -Force

$manifest = [PSCustomObject]@{
    name = "Ngọc"
    bunnyName = "Ngọc"
    count = $entries.Count
    updatedAt = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")
    videos = $entries
}

$manifestJson = $manifest | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($manifestPath, $manifestJson, [System.Text.UTF8Encoding]::new($false))

$clipsMB = [Math]::Round(((Get-ChildItem $clipsPath -File | Measure-Object Length -Sum).Sum / 1MB), 2)
$postersMB = [Math]::Round(((Get-ChildItem $postersPath -File | Measure-Object Length -Sum).Sum / 1MB), 2)
Write-Output "Done! Processed $($entries.Count) videos. Clips: ${clipsMB}MB, Posters: ${postersMB}MB"
