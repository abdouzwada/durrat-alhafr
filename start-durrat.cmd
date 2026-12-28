chcp 65001 >nul
cd /d C:\Users\dell\my-project
set NODE_NO_WARNINGS=1
set PGSSLMODE=disable
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\dell\my-project\watchdog.ps1
