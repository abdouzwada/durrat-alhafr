@echo off
cd /d "C:\Users\dell\my-project"
:loop
echo [%DATE% %TIME%] Starting Durrat Al-Hafr server... >> "C:\Users\dell\my-project\server-error.log"
"C:\Program Files\nodejs\node.exe" "C:\Users\dell\my-project\server.js" 1>> "C:\Users\dell\my-project\server-out.log" 2>> "C:\Users\dell\my-project\server-error.log"
echo [%DATE% %TIME%] Server exited with code %ERRORLEVEL%, restarting in 5s... >> "C:\Users\dell\my-project\server-error.log"
timeout /t 5 /nobreak >nul
goto loop
