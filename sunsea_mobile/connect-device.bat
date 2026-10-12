@echo off
REM Run this every time you plug in the phone (or after restarting the PC)
REM before launching the Flutter app over USB. It forwards the phone's
REM localhost:5000 to this PC's localhost:5000, where the backend runs.

echo Checking for connected device...
adb devices

echo.
echo Setting up port forwarding (phone:5000 -^> PC:5000)...
adb reverse tcp:5000 tcp:5000

if %ERRORLEVEL% EQU 0 (
    echo.
    echo Done. The phone can now reach the backend at 127.0.0.1:5000.
    echo You can now run the Flutter app.
) else (
    echo.
    echo Failed. Make sure the phone is connected via USB with USB debugging enabled.
)

pause
