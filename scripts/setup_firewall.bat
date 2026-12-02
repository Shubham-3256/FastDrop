@echo off
:: FastDrop 2.0 Windows Firewall Configuration Script
:: Configures Windows Defender Firewall to allow FastDrop HTTPS transfers,
:: UDP multicast/broadcast discovery, and optional Browser Gateway across LAN and hotspots.

echo =======================================================
echo   FastDrop 2.0 - Configuring Windows Defender Firewall
echo =======================================================
echo.

:: Check for Administrator permissions
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] Requesting administrative privileges...
    powershell -Command "Start-Process cmd -ArgumentList '/c \"%~f0\"' -Verb RunAs"
    exit /b
)

:: Remove legacy 1.x rules if present
netsh advfirewall firewall delete rule name="FastDrop Web Server" >nul 2>&1
netsh advfirewall firewall delete rule name="FastDrop TCP Transfer" >nul 2>&1
netsh advfirewall firewall delete rule name="FastDrop UDP Discovery" >nul 2>&1

echo [+] Adding rule for FastDrop 2.0 HTTPS Transfer Server (Port 53317 TCP)...
netsh advfirewall firewall delete rule name="FastDrop 2.0 HTTPS Transfer" >nul 2>&1
netsh advfirewall firewall add rule name="FastDrop 2.0 HTTPS Transfer" dir=in action=allow protocol=TCP localport=53317 profile=any >nul

echo [+] Adding rule for FastDrop 2.0 Discovery Beacon (Port 53318 UDP)...
netsh advfirewall firewall delete rule name="FastDrop 2.0 UDP Discovery" >nul 2>&1
netsh advfirewall firewall add rule name="FastDrop 2.0 UDP Discovery" dir=in action=allow protocol=UDP localport=53318 profile=any >nul

echo [+] Adding rule for FastDrop 2.0 Optional Browser Gateway (Port 53319 TCP)...
netsh advfirewall firewall delete rule name="FastDrop 2.0 Browser Gateway" >nul 2>&1
netsh advfirewall firewall add rule name="FastDrop 2.0 Browser Gateway" dir=in action=allow protocol=TCP localport=53319 profile=any >nul

echo [+] Adding application rules for FastDrop executables if present...
set "EXE_PATH=%~dp0..\FastDrop.exe"
if exist "%EXE_PATH%" (
    netsh advfirewall firewall delete rule name="FastDrop Application" >nul 2>&1
    netsh advfirewall firewall add rule name="FastDrop Application" dir=in action=allow program="%EXE_PATH%" profile=any enable=yes >nul
    echo [+] FastDrop.exe whitelisted.
)
set "DESKTOP_EXE_PATH=%~dp0..\target\release\fastdrop-desktop.exe"
if exist "%DESKTOP_EXE_PATH%" (
    netsh advfirewall firewall delete rule name="FastDrop Desktop Application" >nul 2>&1
    netsh advfirewall firewall add rule name="FastDrop Desktop Application" dir=in action=allow program="%DESKTOP_EXE_PATH%" profile=any enable=yes >nul
    echo [+] fastdrop-desktop.exe whitelisted.
)

echo.
echo =======================================================
echo   [SUCCESS] Firewall rules configured successfully!
echo   TCP 53317 (HTTPS), UDP 53318 (Discovery), TCP 53319 (Browser Gateway)
echo =======================================================
echo.
pause
