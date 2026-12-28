#requires -Version 7.3
param([string]$Sdk = $env:ANDROID_HOME, [switch]$SkipWeb, [switch]$Tests)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Push-Location $PSScriptRoot
try {
    if (!$Sdk) { $Sdk = '../.tools/android-sdk' }
    $bt = "$Sdk/build-tools/35.0.0"
    $api = "$Sdk/platforms/android-35/android.jar"
    if (!(Test-Path "$bt/aapt2.exe")) { $bt = "$Sdk/android-15"; $api = "$Sdk/android-35/android.jar" }
    if (!(Test-Path $api) -or !(Test-Path "$bt/aapt2.exe")) { throw 'Android SDK 35 and build-tools 35.0.0 required' }
    $jdk = Split-Path (Get-Command jar.exe).Source
    if (!$SkipWeb) {
        Push-Location ..
        try {
            node node_modules/typescript/bin/tsc -p player-android
            node node_modules/vite/bin/vite.js build --config player-android/vite.config.ts
            # Vite copies the entire public folder. Only the Windows wallpaper picker uses this image.
            if (Test-Path -LiteralPath 'player-android/build/assets/alps.png') {
                Remove-Item -LiteralPath 'player-android/build/assets/alps.png'
            }
        } finally { Pop-Location }
    }
    $manifest = Get-Content AndroidManifest.xml -Raw -Encoding utf8
    $version = ([xml]$manifest).manifest.versionName
    $apk = "../output/VITRA-Player-$version.apk"
    $extra = @()
    if ($Tests) {
        $extra = @('--rename-manifest-package','local.vitra.player.test')
        $manifest = $manifest.Replace('<application ','<application android:debuggable="true" ')
        $manifest = $manifest.Replace('</manifest>','<instrumentation android:name="local.vitra.player.DeviceTest" android:targetPackage="local.vitra.player.test"/></manifest>')
        $apk = 'build/test.apk'
    }
    New-Item -ItemType Directory -Force build/classes,build/java,../output | Out-Null
    Set-Content build/AndroidManifest.xml $manifest -Encoding utf8NoBOM
    Get-ChildItem -LiteralPath 'build/classes' -Filter '*.class' -File -Recurse | Remove-Item
    & "$bt/aapt2.exe" compile --dir res -o build/static.zip
    & "$bt/aapt2.exe" link -I $api --manifest build/AndroidManifest.xml @extra --java build/java -o build/base.apk build/static.zip
    $files = (Get-ChildItem src/*.java).FullName
    if ($Tests) { $files += (Get-Item tests/DeviceTest.java).FullName }
    & "$jdk/javac.exe" -encoding UTF-8 --release 11 -classpath $api -d build/classes build/java/local/vitra/player/R.java @files
    & "$jdk/jar.exe" cf build/code.jar -C build/classes .
    & "$jdk/java.exe" -cp "$bt/lib/d8.jar" com.android.tools.r8.D8 --min-api 29 --lib $api --output build build/code.jar
    & "$jdk/jar.exe" uf build/base.apk -C build classes.dex -C build assets
    & "$bt/zipalign.exe" -f 4 build/base.apk build/aligned.apk
    $dir = Join-Path $env:LOCALAPPDATA 'VitraPlayerSigning'
    New-Item -ItemType Directory -Force $dir | Out-Null
    $key = Join-Path $dir 'player.jks'
    $pass = Join-Path $dir 'player.pass'
    if (!(Test-Path $key)) {
        [IO.File]::WriteAllText($pass,[Guid]::NewGuid().ToString('N'))
        & "$jdk/keytool.exe" -genkeypair -keystore $key -storepass:file $pass -alias player -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=VITRA Player'
    }
    & "$jdk/java.exe" -jar "$bt/lib/apksigner.jar" sign --ks $key --ks-pass "file:$pass" --v4-signing-enabled false --out $apk build/aligned.apk
    & "$jdk/java.exe" -jar "$bt/lib/apksigner.jar" verify --verbose $apk
    & "$bt/zipalign.exe" -c 4 $apk
    Get-Item $apk | Select-Object Name,Length
} finally { Pop-Location }
