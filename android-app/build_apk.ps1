$ErrorActionPreference = "Stop"

$SdkDir = "C:\Android"
$BuildTools = Join-Path $SdkDir "build-tools\35.0.0"
$AndroidJar = Join-Path $SdkDir "platforms\android-35\android.jar"

$AppRoot = $PSScriptRoot
$SrcMain = Join-Path $AppRoot "src\main"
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

Write-Host "[1/6] Compiling Android resources with aapt2..."
& (Join-Path $BuildTools "aapt2.exe") compile --dir (Join-Path $SrcMain "res") -o (Join-Path $ResFlatDir "resources.zip")

Write-Host "[2/6] Linking resources and generating R.java..."
$UnalignedApk = Join-Path $OutDir "app-unaligned.apk"
& (Join-Path $BuildTools "aapt2.exe") link `
    -I $AndroidJar `
    --manifest (Join-Path $SrcMain "AndroidManifest.xml") `
    --java $GenDir `
    -o $UnalignedApk `
    (Join-Path $ResFlatDir "resources.zip")

Write-Host "[3/6] Compiling Java sources (target Java 11 bytecode for Android D8)..."
$JavaFiles = Get-ChildItem -Path (Join-Path $SrcMain "java"), $GenDir -Filter "*.java" -Recurse | ForEach-Object { $_.FullName }
& javac --release 11 -classpath $AndroidJar -d $ObjDir @JavaFiles

Write-Host "[4/6] Converting .class bytecode to Dalvik classes.dex via d8..."
$ClassFiles = Get-ChildItem -Path $ObjDir -Filter "*.class" -Recurse | ForEach-Object { $_.FullName }
& (Join-Path $BuildTools "d8.bat") --min-api 24 --lib $AndroidJar --output $DexDir @ClassFiles

Write-Host "[5/6] Packaging classes.dex into APK and aligning..."
# Add classes.dex to the APK zip using .NET ZipFile (always available on Windows PowerShell 5.1)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($UnalignedApk, [System.IO.Compression.ZipArchiveMode]::Update)
try {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $DexDir "classes.dex"), "classes.dex", [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
} finally {
    $zip.Dispose()
}

$AlignedApk = Join-Path $OutDir "app-aligned.apk"
& (Join-Path $BuildTools "zipalign.exe") -f -p 4 $UnalignedApk $AlignedApk

Write-Host "[6/6] Signing APK with v1+v2+v3 signature..."
if (-not (Test-Path $KeystorePath)) {
    & keytool -genkeypair -v `
        -keystore $KeystorePath `
        -alias eduvault `
        -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass "EduVault2026!" -keypass "EduVault2026!" `
        -dname "CN=EduVault, OU=Education, O=EduVault, L=Amman, ST=Amman, C=JO"
}

& (Join-Path $BuildTools "apksigner.bat") sign `
    --ks $KeystorePath `
    --ks-key-alias eduvault `
    --ks-pass "pass:EduVault2026!" `
    --key-pass "pass:EduVault2026!" `
    --out $FinalApk `
    $AlignedApk

& (Join-Path $BuildTools "apksigner.bat") verify --verbose $FinalApk

$sizeKB = [Math]::Round((Get-Item $FinalApk).Length / 1024, 1)
Write-Host "SUCCESS! Signed installable APK built at: $FinalApk ($sizeKB KB)"
