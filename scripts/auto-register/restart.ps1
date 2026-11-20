# PC AI 작업자를 다시 켠다: 최신 코드를 받은 뒤 이 스크립트를 실행한다.
# Stop-ScheduledTask는 실행기(start-hidden.ps1)만 끄고 그 아래 cmd·npm·node 작업자를 남긴다.
# 남은 작업자가 기록 파일을 붙잡으면 새 실행기가 작업자를 띄우지 못하므로, 이 폴더의 작업자 프로세스를 트리째 끈다.
#   다시 켜기:  powershell -ExecutionPolicy Bypass -File scripts/auto-register/restart.ps1
#   처리 중이어도 다시 켜기:  ... restart.ps1 -Force   (처리 중이던 작업은 컨시어지에서 다시 맡긴다)
param([switch]$Force)
$ErrorActionPreference = 'Stop'
$name = 'MaisonEun AI Worker'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$log = Join-Path $root 'auto-register.log'

# 기록에서 마지막으로 시작한 작업이 아직 끝나지 않았으면 멈춘다
if ((Test-Path $log) -and -not $Force) {
  $lines = Get-Content $log -Tail 200 -Encoding UTF8
  $start = -1; $end = -1
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '작업 #\d+ .*시작$') { $start = $i }
    if ($lines[$i] -match '작업 #\d+ (완료|실패)|작업자를 시작합니다|AI 연결 꺼짐') { $end = $i }
  }
  if ($start -gt $end) {
    Write-Output "작업자가 처리 중입니다: $($lines[$start].Trim())"
    Write-Output '끝난 뒤 다시 실행하거나, 그래도 다시 켜려면 -Force를 붙입니다.'
    exit 1
  }
}

Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue

# 이 폴더의 실행기와 작업자 프로세스 (다른 작업 폴더의 node는 건드리지 않는다)
$escaped = [regex]::Escape($root)
$targets = Get-CimInstance Win32_Process | Where-Object {
  $_.CommandLine -and $_.ProcessId -ne $PID -and (
    ($_.Name -eq 'powershell.exe' -and $_.CommandLine -match 'start-hidden\.ps1' -and $_.CommandLine -match $escaped) -or
    ($_.Name -eq 'cmd.exe' -and $_.CommandLine -match 'npm run auto-register' -and $_.CommandLine -match $escaped)
  )
}
foreach ($p in $targets) {
  # 앞의 실행기를 끌 때 함께 꺼졌으면 건너뛴다
  if (-not (Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue)) { continue }
  # /T: 자식(npm·tsx·node)까지 함께 끈다
  & taskkill.exe /PID $p.ProcessId /T /F | Out-Null
  Write-Output "껐습니다: $($p.Name) $($p.ProcessId)"
}
# 실행기 없이 남은 tsx 작업자 (경로로 이 폴더 것만)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'scripts[\/]auto-register[\/]index\.ts' -and $_.CommandLine -match $escaped } | ForEach-Object {
  & taskkill.exe /PID $_.ProcessId /T /F | Out-Null
  Write-Output "껐습니다: node $($_.ProcessId)"
}

$before = if (Test-Path $log) { (Get-Item $log).Length } else { 0 }
Start-ScheduledTask -TaskName $name
# 새 작업자가 시작을 기록할 때까지 기다린다 (최대 90초)
for ($t = 0; $t -lt 45; $t++) {
  Start-Sleep -Seconds 2
  if (-not (Test-Path $log) -or (Get-Item $log).Length -le $before) { continue }
  $fs = [System.IO.File]::Open($log, 'Open', 'Read', 'ReadWrite')
  try { $fs.Seek($before, 'Begin') | Out-Null; $new = (New-Object System.IO.StreamReader($fs, [System.Text.Encoding]::UTF8)).ReadToEnd() } finally { $fs.Close() }
  $started = ($new -split "`n") | Where-Object { $_ -match 'AI 작업자 시작' } | Select-Object -Last 1
  if ($started) { Write-Output "다시 켰습니다: $($started.Trim())"; exit 0 }
}
Write-Output "90초 안에 시작 기록이 없습니다. $log 를 확인해 주세요."
exit 1
