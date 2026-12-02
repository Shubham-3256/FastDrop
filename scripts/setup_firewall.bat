@echo off
:: FastDrop Windows Firewall Configuration Script
:: This script configures Windows Defender Firewall to allow FastDrop local file transfers
:: across Wi-Fi and mobile hotspots (both Private and Public network profiles).

echo =======================================================
echo   FastDrop - Configuring Windows Defender Firewall
echo =======================================================
echo.

:: Check for Administrator permissions
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [!] Requesting administrative privileges...
    powershell -Command "Start-Process cmd -ArgumentList '/c \"%~f0\"' -Verb RunAs"
    exit /b
)

echo [+] Adding rule for FastDrop Web Server (Port 8080 TCP)...
netsh advfirewall firewall delete rule name="FastDrop Web Server" >nul 2>&1
netsh advfirewall firewall add rule name="FastDrop Web Server" dir=in action=allow protocol=TCP localport=8080 profile=any >nul

echo [+] Adding rule for FastDrop Native TCP Engine (Port 42426 TCP)...
netsh advfirewall firewall delete rule name="FastDrop TCP Transfer" >nul 2>&1
netsh advfirewall firewall add rule name="FastDrop TCP Transfer" dir=in action=allow protocol=TCP localport=42426 profile=any >nul

echo [+] Adding rule for FastDrop Discovery Beacon (Port 42424 UDP)...
netsh advfirewall firewall delete rule name="FastDrop UDP Discovery" >nul 2>&1
netsh advfirewall firewall add rule name="FastDrop UDP Discovery" dir=in action=allow protocol=UDP localport=42424 profile=any >nul

echo [+] Adding application rule for FastDrop.exe...
set "EXE_PATH=%~dp0..\FastDrop.exe"
if exist "%EXE_PATH%" (
    netsh advfirewall firewall delete rule name="FastDrop Application" >nul 2>&1
    netsh advfirewall firewall add rule name="FastDrop Application" dir=in action=allow program="%EXE_PATH%" profile=any enable=yes >nul
    echo [+] FastDrop.exe whitelisted.
)

echo.
echo =======================================================
echo   [SUCCESS] Firewall rules configured successfully!
echo   Phones and local devices can now connect to FastDrop
echo   over Wi-Fi and mobile hotspots.
echo =======================================================
echo.
pause
