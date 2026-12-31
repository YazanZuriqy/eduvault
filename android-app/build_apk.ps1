$ErrorActionPreference = "Stop"

$SdkDir = "C:\Android"
$BuildTools = Join-Path $SdkDir "build-tools\35.0.0"
$AndroidJar = Join-Path $SdkDir "platforms\android-35\android.jar"

$AppRoot = $PSScriptRoot
$SrcMain = Join-Path $AppRoot "src\main"
$ResDir = Join-Path $SrcMain "res"
$OutDir = Join-Path $AppRoot "build"
$GenDir = Join-Path $OutDir "gen"
$ObjDir = Join-Path $OutDir "obj"
$ResFlatDir = Join-Path $OutDir "res_flat"
$DexDir = Join-Path $OutDir "dex"
$KeystorePath = Join-Path $AppRoot "eduvault-release.jks"
$FinalApk = Join-Path $OutDir "EduVault-Secure.apk"

foreach ($d in @($OutDir, $GenDir, $ObjDir, $ResFlatDir, $DexDir)) {
    if (Test-Path $d) { Remove-Item -Recurse -Force $d }
    New-Item -ItemType Directory -Force -Path $d | Out-Null
}

Write-Host "[0/6] Generating standard PNG mipmap launcher icons (mdpi -> xxxhdpi)..."
Add-Type -AssemblyName System.Drawing

function New-EduVaultIconPng {
    param([string]$Path, [int]$Size)
    $dir = Split-Path -Parent $Path
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.Clear([System.Drawing.Color]::Transparent)

        $pad = [float]($Size * 0.06)
        $w = [float]($Size - 2 * $pad)
        $r = [float]($Size * 0.22)

        # Rounded rectangle path
        $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
        $gp.AddArc($pad, $pad, $r * 2, $r * 2, 180, 90)
        $gp.AddArc($pad + $w - $r * 2, $pad, $r * 2, $r * 2, 270, 90)
        $gp.AddArc($pad + $w - $r * 2, $pad + $w - $r * 2, $r * 2, $r * 2, 0, 90)
        $gp.AddArc($pad, $pad + $w - $r * 2, $r * 2, $r * 2, 90, 90)
        $gp.CloseFigure()

        $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 15, 35, 31))
        $g.FillPath($bgBrush, $gp)

        $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 31, 69, 60), [float]([Math]::Max(1.5, $Size * 0.03)))
        $g.DrawPath($borderPen, $gp)

        # Lime E mark + dot (#D4EF58)
        $limeBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 212, 239, 88))
        $s = [float]$Size
        # Vertical spine of E
        $g.FillRectangle($limeBrush, $s * 0.26, $s * 0.25, $s * 0.11, $s * 0.50)
        # Top bar
        $g.FillRectangle($limeBrush, $s * 0.26, $s * 0.25, $s * 0.34, $s * 0.10)
        # Middle bar
        $g.FillRectangle($limeBrush, $s * 0.26, $s * 0.45, $s * 0.28, $s * 0.10)
        # Bottom bar
        $g.FillRectangle($limeBrush, $s * 0.26, $s * 0.65, $s * 0.34, $s * 0.10)
        # Accent lime dot
        $g.FillEllipse($limeBrush, $s * 0.64, $s * 0.62, $s * 0.13, $s * 0.13)

        $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
        $bgBrush.Dispose()
        $borderPen.Dispose()
        $limeBrush.Dispose()
        $gp.Dispose()
    } finally {
        $g.Dispose()
        $bmp.Dispose()
    }
}

$densities = @{
    "mipmap-mdpi"    = 48
    "mipmap-hdpi"    = 72
    "mipmap-xhdpi"   = 96
    "mipmap-xxhdpi"  = 144
    "mipmap-xxxhdpi" = 192
}
foreach ($kv in $densities.GetEnumerator()) {
    New-EduVaultIconPng -Path (Join-Path $ResDir "$($kv.Key)\ic_launcher.png") -Size $kv.Value
}

# Remove legacy vector-only ic_launcher.xml if still present so Android uses standard PNG mipmaps everywhere
$oldVector = Join-Path $ResDir "drawable\ic_launcher.xml"
if (Test-Path $oldVector) { Remove-Item -Force $oldVector }

Write-Host "[1/6] Compiling Android resources with aapt2..."
& (Join-Path $BuildTools "aapt2.exe") compile --dir $ResDir -o (Join-Path $ResFlatDir "resources.zip")

Write-Host "[2/6] Linking resources and generating R.java..."
$UnalignedApk = Join-Path $OutDir "app-unaligned.apk"
& (Join-Path $BuildTools "aapt2.exe") link `
    -I $AndroidJar `
    --manifest (Join-Path $SrcMain "AndroidManifest.xml") `
    --min-sdk-version 23 `
    --target-sdk-version 34 `
    --version-code 4 `
    --version-name "1.0.4" `
    --java $GenDir `
    -o $UnalignedApk `
    (Join-Path $ResFlatDir "resources.zip")

Write-Host "[3/6] Compiling Java sources (target Java 11 bytecode for Android D8)..."
$JavaFiles = Get-ChildItem -Path (Join-Path $SrcMain "java"), $GenDir -Filter "*.java" -Recurse | ForEach-Object { $_.FullName }
& javac --release 11 -classpath $AndroidJar -d $ObjDir @JavaFiles

Write-Host "[4/6] Converting .class bytecode to Dalvik classes.dex via d8..."
$ClassFiles = Get-ChildItem -Path $ObjDir -Filter "*.class" -Recurse | ForEach-Object { $_.FullName }
& (Join-Path $BuildTools "d8.bat") --min-api 23 --lib $AndroidJar --output $DexDir @ClassFiles

Write-Host "[5/6] Packaging classes.dex (true ZIP_STORED / uncompressed) into APK and 4-byte aligning..."
Push-Location $DexDir
try {
    & jar -0uf $UnalignedApk "classes.dex"
    if ($LASTEXITCODE -ne 0) { throw "jar -0uf failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}

$AlignedApk = Join-Path $OutDir "app-aligned.apk"
& (Join-Path $BuildTools "zipalign.exe") -f -p 4 $UnalignedApk $AlignedApk

Write-Host "[6/6] Signing APK with v1+v2+v3 signature schemes..."
if (-not (Test-Path $KeystorePath)) {
    & keytool -genkeypair -v `
        -keystore $KeystorePath `
        -alias eduvault `
        -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass "EduVault2026!" -keypass "EduVault2026!" `
        -dname "CN=EduVault, OU=Education, O=EduVault, L=Amman, ST=Amman, C=JO"
}

& (Join-Path $BuildTools "apksigner.bat") sign `
    --v1-signing-enabled true `
    --v2-signing-enabled true `
    --v3-signing-enabled true `
    --min-sdk-version 23 `
    --ks $KeystorePath `
    --ks-key-alias eduvault `
    --ks-pass "pass:EduVault2026!" `
    --key-pass "pass:EduVault2026!" `
    --out $FinalApk `
    $AlignedApk

Write-Host "--- Verifying signature (v1+v2+v3) ---"
& (Join-Path $BuildTools "apksigner.bat") verify --verbose --min-sdk-version 23 $FinalApk
Write-Host "--- Verifying 4-byte alignment ---"
& (Join-Path $BuildTools "zipalign.exe") -c -v 4 $FinalApk

$sizeKB = [Math]::Round((Get-Item $FinalApk).Length / 1024, 1)
Write-Host "SUCCESS! Signed universal Android APK built at: $FinalApk ($sizeKB KB)"
