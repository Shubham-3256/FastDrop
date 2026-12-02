@echo off
set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
set "ANDROID_HOME=C:\Users\sankh\AppData\Local\Android\Sdk"
set "NDK_HOME=%ANDROID_HOME%\ndk\26.3.11579264"
set "ANDROID_NDK_HOME=%NDK_HOME%"
set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%PATH%"

cd /d "d:\NEW_PROJECT"
call node build-frontend.js

cd /d "d:\NEW_PROJECT\clients\desktop"
call npx @tauri-apps/cli android build --debug --apk --target aarch64 --ci

if %ERRORLEVEL% equ 0 (
    echo [+] Android build succeeded. Updating FastDrop.apk...
    if exist "src-tauri\gen\android\app\build\outputs\apk\universal\debug\app-universal-debug.apk" (
        copy /y "src-tauri\gen\android\app\build\outputs\apk\universal\debug\app-universal-debug.apk" "..\..\FastDrop.apk" >nul
        echo [OK] Copied app-universal-debug.apk to FastDrop.apk
    ) else if exist "src-tauri\gen\android\app\build\outputs\apk\arm64-v8a\debug\app-arm64-v8a-debug.apk" (
        copy /y "src-tauri\gen\android\app\build\outputs\apk\arm64-v8a\debug\app-arm64-v8a-debug.apk" "..\..\FastDrop.apk" >nul
        echo [OK] Copied app-arm64-v8a-debug.apk to FastDrop.apk
    )
) else (
    echo [-] Android build failed with error %ERRORLEVEL%
)
