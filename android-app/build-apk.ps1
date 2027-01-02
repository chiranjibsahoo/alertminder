$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$AndroidDir  = $PSScriptRoot
$BuildDir    = Join-Path $AndroidDir "build"
$DownloadsDir = Join-Path $ProjectRoot "public\downloads"
$IconsDir    = Join-Path $ProjectRoot "public\icons"

$JdkBin      = "C:\Java\jdk-21.0.13+9\bin"
$SdkRoot     = "C:\Users\ADMIN\AppData\Local\Android\Sdk"
$BuildTools  = Join-Path $SdkRoot "build-tools\34.0.0"
$AndroidJar  = Join-Path $SdkRoot "platforms\android-34\android.jar"

$Javac       = Join-Path $JdkBin "javac.exe"
$Keytool     = Join-Path $JdkBin "keytool.exe"
$Aapt2       = Join-Path $BuildTools "aapt2.exe"
$D8          = Join-Path $BuildTools "d8.bat"
$Zipalign    = Join-Path $BuildTools "zipalign.exe"
$Apksigner   = Join-Path $BuildTools "apksigner.bat"

New-Item -ItemType Directory -Force -Path $BuildDir, $DownloadsDir, $IconsDir | Out-Null

# 1. Generate crisp 192x192 & 512x512 Brand PNG Icons via .NET System.Drawing
Add-Type -AssemblyName System.Drawing

function New-BrandIcon([int]$Size, [string]$OutPath) {
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

  $blueBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 37, 99, 235))
  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $amberBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 245, 158, 11))

  $g.FillRectangle($blueBrush, 0, 0, $Size, $Size)

  # Bell Dome & Base
  $bellX = [int]($Size * 0.27)
  $bellY = [int]($Size * 0.23)
  $bellW = [int]($Size * 0.46)
  $bellH = [int]($Size * 0.44)
  $g.FillEllipse($whiteBrush, $bellX, $bellY, $bellW, $bellH)
  $g.FillRectangle($whiteBrush, $bellX, [int]($Size * 0.42), $bellW, [int]($Size * 0.24))
  $g.FillRectangle($whiteBrush, [int]($Size * 0.21), [int]($Size * 0.63), [int]($Size * 0.58), [int]($Size * 0.08))
  $g.FillEllipse($whiteBrush, [int]($Size * 0.43), [int]($Size * 0.68), [int]($Size * 0.14), [int]($Size * 0.12))

  # Amber Check Badge
  $badgeR = [int]($Size * 0.26)
  $badgeX = [int]($Size * 0.58)
  $badgeY = [int]($Size * 0.16)
  $g.FillEllipse($amberBrush, $badgeX, $badgeY, $badgeR, $badgeR)

  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, [Math]::Max(3, [int]($Size * 0.045)))
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($pen, [int]($badgeX + $badgeR * 0.25), [int]($badgeY + $badgeR * 0.52), [int]($badgeX + $badgeR * 0.45), [int]($badgeY + $badgeR * 0.72))
  $g.DrawLine($pen, [int]($badgeX + $badgeR * 0.45), [int]($badgeY + $badgeR * 0.72), [int]($badgeX + $badgeR * 0.76), [int]($badgeY + $badgeR * 0.30))

  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

$Icon180 = Join-Path $IconsDir "apple-touch-icon.png"
$Icon192 = Join-Path $IconsDir "icon-192.png"
$Icon512 = Join-Path $IconsDir "icon-512.png"
New-BrandIcon -Size 180 -OutPath $Icon180
New-BrandIcon -Size 192 -OutPath $Icon192
New-BrandIcon -Size 512 -OutPath $Icon512

$MipmapDir = Join-Path $AndroidDir "res\mipmap-xhdpi"
New-Item -ItemType Directory -Force -Path $MipmapDir | Out-Null
Copy-Item $Icon192 (Join-Path $MipmapDir "ic_launcher.png") -Force

# 2. Clean & Compile Android Resources with AAPT2
if (Test-Path $BuildDir) { Remove-Item $BuildDir -Recurse -Force }
$GenDir = Join-Path $BuildDir "gen"
$ObjDir = Join-Path $BuildDir "obj"
$DexDir = Join-Path $BuildDir "dex"
New-Item -ItemType Directory -Force -Path $GenDir, $ObjDir, $DexDir | Out-Null

$CompiledResZip = Join-Path $BuildDir "resources.zip"
& $Aapt2 compile --dir (Join-Path $AndroidDir "res") -o $CompiledResZip
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

$UnsignedApk = Join-Path $BuildDir "unaligned.apk"
& $Aapt2 link -o $UnsignedApk -I $AndroidJar --manifest (Join-Path $AndroidDir "AndroidManifest.xml") --java $GenDir $CompiledResZip
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

# 3. Compile Java Sources & Convert to classes.dex via D8
$env:JAVA_HOME = "C:\Java\jdk-21.0.13+9"
$env:PATH = "$JdkBin;$env:PATH"

$RJava = Join-Path $GenDir "com\ecreation\alertminder\R.java"
$MainJava = Join-Path $AndroidDir "src\com\ecreation\alertminder\MainActivity.java"

& $Javac -source 8 -target 8 -bootclasspath $AndroidJar -classpath $AndroidJar -d $ObjDir $RJava $MainJava
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

$ClassesJar = Join-Path $BuildDir "classes.jar"
$JarExe = Join-Path $JdkBin "jar.exe"
& $JarExe cf $ClassesJar -C $ObjDir .
if ($LASTEXITCODE -ne 0) { throw "jar creation failed" }

& $D8 --lib $AndroidJar --output $DexDir $ClassesJar
if ($LASTEXITCODE -ne 0) { throw "d8 dexing failed" }

# 4. Inject classes.dex into APK archive
& $JarExe uf $UnsignedApk -C $DexDir classes.dex
if ($LASTEXITCODE -ne 0) { throw "injecting classes.dex failed" }

# 5. Zipalign & Sign APK (v1 + v2 + v3 Android signatures)
$AlignedApk = Join-Path $BuildDir "aligned.apk"
& $Zipalign -f 4 $UnsignedApk $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

$KeystorePath = Join-Path $ProjectRoot "data\alertminder-release.keystore"
New-Item -ItemType Directory -Force -Path (Split-Path $KeystorePath) | Out-Null
if (-not (Test-Path $KeystorePath)) {
  & $Keytool -genkeypair -v -keystore $KeystorePath -alias alertminder -keyalg RSA -keysize 2048 -validity 10000 -storepass AlertMinder2026 -keypass AlertMinder2026 -dname "CN=AlertMinder, OU=Mobile, O=E-Creation IT Solution, L=India, ST=IN, C=IN"
}

$FinalApk = Join-Path $DownloadsDir "AlertMinder.apk"
& $Apksigner sign --ks $KeystorePath --ks-pass pass:AlertMinder2026 --key-pass pass:AlertMinder2026 --out $FinalApk $AlignedApk
if ($LASTEXITCODE -ne 0) { throw "apksigner failed" }

# 6. Package Downloadable PWA Bundle ZIP
$PwaStage = Join-Path $BuildDir "pwa-package"
New-Item -ItemType Directory -Force -Path $PwaStage, (Join-Path $PwaStage "icons") | Out-Null
Copy-Item (Join-Path $ProjectRoot "public\manifest.webmanifest") $PwaStage -Force
Copy-Item (Join-Path $ProjectRoot "public\sw.js") $PwaStage -Force
Copy-Item (Join-Path $ProjectRoot "public\logo.svg") $PwaStage -Force
Copy-Item $Icon180 (Join-Path $PwaStage "icons\apple-touch-icon.png") -Force
Copy-Item $Icon192 (Join-Path $PwaStage "icons\icon-192.png") -Force
Copy-Item $Icon512 (Join-Path $PwaStage "icons\icon-512.png") -Force

@"
AlertMinder v2.0 — Installable iPhone (iOS) & Desktop/Android PWA Package
Developed by E-Creation IT Solution
========================================================================
Live App URL: https://alertminder.vercel.app

iPhone / iPad (iOS Safari):
1. Open https://alertminder.vercel.app in Safari.
2. Tap the Share button (square with upward arrow) at the bottom bar.
3. Tap 'Add to Home Screen' -> 'Add'.
4. Launch AlertMinder full-screen from your Home Screen with the same synced account.

Android / Desktop Chrome or Edge:
1. Open https://alertminder.vercel.app in Chrome / Edge.
2. Tap 'Install App' in the browser address bar or menu.
3. Sign in with the exact same User Email ID & Password used on Desktop or Android APK.
"@ | Set-Content -Path (Join-Path $PwaStage "README-PWA-INSTALL.txt") -Encoding UTF8

$FinalPwaZip = Join-Path $DownloadsDir "AlertMinder-PWA-Package.zip"
if (Test-Path $FinalPwaZip) { Remove-Item $FinalPwaZip -Force }
Compress-Archive -Path "$PwaStage\*" -DestinationPath $FinalPwaZip -Force

Write-Host "SUCCESS: Signed Android APK -> $FinalApk"
Write-Host "SUCCESS: PWA Bundle ZIP     -> $FinalPwaZip"
