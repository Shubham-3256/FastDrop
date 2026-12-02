@echo off
setlocal enabledelayedexpansion
echo =========================================
echo   FastDrop 2.0 Android APK Builder
echo =========================================

:: Locate JDK 17+
if not defined JAVA_HOME (
    if exist "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot\bin\java.exe" (
        set "JAVA_HOME=C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot"
    ) else if exist "C:\Program Files\Android\Android Studio\jbr\bin\java.exe" (
        set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
    )
)
if not exist "%JAVA_HOME%\bin\java.exe" (
    for /d %%D in ("C:\Program Files\Eclipse Adoptium\jdk-17*") do set "JAVA_HOME=%%D"
)
if not exist "%JAVA_HOME%\bin\java.exe" (
    echo [ERROR] JDK 17 not found. Install Eclipse Adoptium JDK 17 or Android Studio JBR.
    exit /b 1
)

if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not defined NDK_HOME (
    for /d %%N in ("%ANDROID_HOME%\ndk\*") do set "NDK_HOME=%%N"
)

set "PATH=%USERPROFILE%\.cargo\bin;%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%PATH%"
for /d %%W in ("%LOCALAPPDATA%\Microsoft\WinGet\Packages\BrechtSanders.WinLibs*") do (
    if exist "%%W\mingw64\bin\dlltool.exe" set "PATH=%%W\mingw64\bin;%PATH%"
)

echo JAVA_HOME=%JAVA_HOME%
echo ANDROID_HOME=%ANDROID_HOME%
echo NDK_HOME=%NDK_HOME%

cd /d "%~dp0clients\desktop"

echo [1/3] Building React + TypeScript UI bundle...
call npm run build
if errorlevel 1 exit /b 1

echo [2/3] Building Android Rust + APK artifacts...
call npx tauri android build --apk --target aarch64 --debug
if errorlevel 1 (
    echo [ERROR] Android APK build failed.
    exit /b 1
)

echo [3/3] Checking generated APK...
dir /s /b "src-tauri\gen\android\app\build\outputs\apk\*.apk"
echo Done!
