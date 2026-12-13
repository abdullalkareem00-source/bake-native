# parity5 `images` screen: the raster test images (PNG, JPEG, GIF) drawn with GDI+, so
# they are deterministic and tiny. photo.webp comes from generate-webp.ts (Chromium's encoder).
#   powershell -File tests/e2e/parity5/screens/images/generate.ps1
Add-Type -AssemblyName System.Drawing
$here = $PSScriptRoot
function New-Quadrants([int]$w, [int]$h) {
  $b = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = 'None'
  $colors = @('#e53935', '#43a047', '#1e88e5', '#fdd835')
  $hw = [int]($w / 2); $hh = [int]($h / 2)
  $rects = @(@(0, 0), @($hw, 0), @(0, $hh), @($hw, $hh))
  for ($i = 0; $i -lt 4; $i++) {
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($colors[$i]))
    $g.FillRectangle($brush, $rects[$i][0], $rects[$i][1], $w - $hw, $h - $hh)
  }
  # A dark frame one pixel wide: edges show where an image is clipped.
  $pen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml('#212121')), 1
  $g.DrawRectangle($pen, 0, 0, $w - 1, $h - 1)
  $g.Dispose()
  return $b
}
$photo = New-Quadrants 120 80
$photo.Save((Join-Path $here 'photo.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 95L
$photo.Save((Join-Path $here 'photo.jpg'), $jpeg, $params)
$tall = New-Quadrants 40 80
$tall.Save((Join-Path $here 'tall.gif'), [System.Drawing.Imaging.ImageFormat]::Gif)
$tile = New-Quadrants 16 16
$tile.Save((Join-Path $here 'tile.png'), [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output 'photo.png photo.jpg tall.gif tile.png'
