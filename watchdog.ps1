$ErrorActionPreference = 'Continue'
Set-Location 'C:\Users\dell\my-project'
$env:NODE_NO_WARNINGS = '1'
while ($true) {
  node .\server.js *>> .\server.log
  Start-Sleep -Seconds 3
}
