param(
    [string]$SourceDir = "raw-photos",
    [string]$OutDir = "assets/photos",
    [string]$DaiSourceDir = "raw-dai-photos",
    [string]$DaiOutDir = "assets/dai"
)

Add-Type -AssemblyName System.Drawing

$root = (Get-Location).Path
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }

function Save-SquareJpeg {
    param(
        [System.Drawing.Image]$Img,
        [int]$Size,
        [long]$Quality,
        [string]$DestFile
    )
    $side = [Math]::Min($Img.Width, $Img.Height)
    $cropX = [int](($Img.Width - $side) / 2)
    $cropY = [int](($Img.Height - $side) / 2)

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

    $srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $side, $side)
    $dstRect = New-Object System.Drawing.Rectangle(0, 0, $Size, $Size)
    $g.DrawImage($Img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

    $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
    $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $Quality)

    $bmp.Save($DestFile, $jpegCodec, $encParams)
    $g.Dispose()
    $bmp.Dispose()
}

function Apply-ExifOrientation {
    param([System.Drawing.Image]$Img)
    $orientationId = 0x0112
    if ($Img.PropertyIdList -contains $orientationId) {
        $prop = $Img.GetPropertyItem($orientationId)
        $val = [BitConverter]::ToUInt16($prop.Value, 0)
        switch ($val) {
            2 { $Img.RotateFlip([System.Drawing.RotateFlipType]::RotateNoneFlipX) }
            3 { $Img.RotateFlip([System.Drawing.RotateFlipType]::Rotate180FlipNone) }
            4 { $Img.RotateFlip([System.Drawing.RotateFlipType]::Rotate180FlipX) }
            5 { $Img.RotateFlip([System.Drawing.RotateFlipType]::Rotate90FlipX) }
            6 { $Img.RotateFlip([System.Drawing.RotateFlipType]::Rotate90FlipNone) }
            7 { $Img.RotateFlip([System.Drawing.RotateFlipType]::Rotate270FlipX) }
            8 { $Img.RotateFlip([System.Drawing.RotateFlipType]::Rotate270FlipNone) }
        }
    }
}

function Process-Collection {
    param(
        [string]$SrcRel,
        [string]$OutRel,
        [string]$Prefix,
        [string]$OwnerName
    )
    $srcPath = Join-Path $root $SrcRel
    $thumbPath = Join-Path $root "$OutRel/thumbs"
    $medPath = Join-Path $root "$OutRel/medium"

    New-Item -ItemType Directory -Force -Path $srcPath | Out-Null
    New-Item -ItemType Directory -Force -Path $thumbPath | Out-Null
    New-Item -ItemType Directory -Force -Path $medPath | Out-Null

    Get-ChildItem -Path $thumbPath -File | Remove-Item -Force
    Get-ChildItem -Path $medPath -File | Remove-Item -Force

    $files = Get-ChildItem -Path $srcPath -File | Where-Object {
        $_.Extension -match '^\.(jpg|jpeg|png|bmp)$'
    } | Sort-Object Name

    $entries = @()
    $index = 0

    foreach ($file in $files) {
        $index++
        $id = "${Prefix}_{0:D3}" -f $index
        $thumbFile = Join-Path $thumbPath "$id.jpg"
        $medFile = Join-Path $medPath "$id.jpg"

        try {
            $img = [System.Drawing.Image]::FromFile($file.FullName)
            Apply-ExifOrientation -Img $img
            Save-SquareJpeg -Img $img -Size 160 -Quality 76 -DestFile $thumbFile
            Save-SquareJpeg -Img $img -Size 360 -Quality 80 -DestFile $medFile
            $img.Dispose()

            $entries += [PSCustomObject]@{
                id = $id
                thumb = "$OutRel/thumbs/$id.jpg"
                medium = "$OutRel/medium/$id.jpg"
            }
        } catch {
            Write-Warning "Skipped $($file.Name): $_"
        }
    }

    $manifest = [PSCustomObject]@{
        name = $OwnerName
        bunnyName = "Ngọc"
        count = $entries.Count
        updatedAt = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")
        photos = $entries
    }

    $manifestJson = $manifest | ConvertTo-Json -Depth 4
    $manifestPath = Join-Path $root "$OutRel/manifest.json"
    [System.IO.File]::WriteAllText($manifestPath, $manifestJson, [System.Text.UTF8Encoding]::new($false))

    $thumbMB = [Math]::Round(((Get-ChildItem $thumbPath -File | Measure-Object Length -Sum).Sum / 1MB), 2)
    $medMB = [Math]::Round(((Get-ChildItem $medPath -File | Measure-Object Length -Sum).Sum / 1MB), 2)
    Write-Output "Processed $($entries.Count) photos for $OwnerName! Thumbs: ${thumbMB}MB, Medium: ${medMB}MB"
}

Process-Collection -SrcRel $SourceDir -OutRel $OutDir -Prefix "ngoc" -OwnerName "Ngọc"
Process-Collection -SrcRel $DaiSourceDir -OutRel $DaiOutDir -Prefix "dai" -OwnerName "Chị Đài"

# Scan custom sprites & memes (supports .png, .webp, .jpg, .jpeg, .svg) -> assets/sprites/manifest.json
function Scan-NamedAssets {
    param([string]$RelDir)
    $full = Join-Path $root $RelDir
    New-Item -ItemType Directory -Force -Path $full | Out-Null
    $map = @{}
    $priority = @{ '.png' = 4; '.webp' = 3; '.jpg' = 2; '.jpeg' = 2; '.svg' = 1 }
    $bestRank = @{}
    Get-ChildItem -Path $full -File | Where-Object {
        $_.Extension.ToLower() -match '^\.(png|webp|jpg|jpeg|svg)$'
    } | ForEach-Object {
        $ext = $_.Extension.ToLower()
        $key = [System.IO.Path]::GetFileNameWithoutExtension($_.Name).ToLower()
        $rank = $priority[$ext]
        if (-not $bestRank.ContainsKey($key) -or $rank -gt $bestRank[$key]) {
            $bestRank[$key] = $rank
            $map[$key] = "$RelDir/$($_.Name)"
        }
    }
    return $map
}

$spriteManifest = [PSCustomObject]@{
    updatedAt = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")
    ngoc      = Scan-NamedAssets -RelDir "assets/sprites/ngoc"
    dai       = Scan-NamedAssets -RelDir "assets/sprites/dai"
    memes     = Scan-NamedAssets -RelDir "assets/memes"
}
$spriteJson = $spriteManifest | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText((Join-Path $root "assets/sprites/manifest.json"), $spriteJson, [System.Text.UTF8Encoding]::new($false))
Write-Output "Updated assets/sprites/manifest.json!"
