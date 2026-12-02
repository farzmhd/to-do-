# Installs the free tools needed to build the Taskly Android app (.apk).
# Java JDK 21 (Microsoft) and the Android SDK (Google), into your user folder.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$dl      = Join-Path $env:LOCALAPPDATA 'taskly-android-downloads'
$jdkRoot = Join-Path $env:LOCALAPPDATA 'Programs\Java'
$sdk     = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
New-Item -ItemType Directory -Force $dl, $jdkRoot, "$sdk\cmdline-tools" | Out-Null

Write-Host '1/4 Downloading Java JDK 21 (Microsoft, ~190 MB)...'
Invoke-WebRequest 'https://aka.ms/download-jdk/microsoft-jdk-21-windows-x64.zip' -OutFile "$dl\jdk21.zip"
Expand-Archive "$dl\jdk21.zip" -DestinationPath $jdkRoot -Force
$jdk = (Get-ChildItem $jdkRoot -Directory | Where-Object Name -like 'jdk-21*' | Sort-Object Name -Descending | Select-Object -First 1).FullName

Write-Host '2/4 Downloading Android command-line tools (Google, ~150 MB)...'
Invoke-WebRequest 'https://dl.google.com/android/repository/commandlinetools-win-16111833_latest.zip' -OutFile "$dl\cmdline-tools.zip"
$sha1 = (Get-FileHash "$dl\cmdline-tools.zip" -Algorithm SHA1).Hash.ToLower()
if ($sha1 -ne '57d04f2d75eb8e8fffc5000a987e5de4b5a63e9d') { throw "Android tools download failed its checksum check ($sha1)." }
if (Test-Path "$sdk\cmdline-tools\latest") { Remove-Item -Recurse -Force "$sdk\cmdline-tools\latest" }
Expand-Archive "$dl\cmdline-tools.zip" -DestinationPath "$sdk\cmdline-tools\_tmp" -Force
Move-Item "$sdk\cmdline-tools\_tmp\cmdline-tools" "$sdk\cmdline-tools\latest"
Remove-Item -Recurse -Force "$sdk\cmdline-tools\_tmp"

[Environment]::SetEnvironmentVariable('JAVA_HOME', $jdk, 'User')
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $sdk, 'User')
$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$sdkmanager = "$sdk\cmdline-tools\latest\bin\sdkmanager.bat"

Write-Host ''
Write-Host '3/4 Android SDK licence: read each licence and type  y  then Enter to accept.'
& $sdkmanager --sdk_root=$sdk --licenses

Write-Host '4/4 Installing Android SDK packages (~700 MB)...'
& $sdkmanager --sdk_root=$sdk 'platform-tools' 'platforms;android-36' 'build-tools;36.0.0'

Write-Host ''
Write-Host 'Done. Java and the Android SDK are installed. Tell Claude: "tools installed".'
