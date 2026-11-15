# PC AI 작업자를 창 없이 띄워 두는 실행기 (Windows 로그인 때 예약 작업이 실행한다).
# 작업자가 꺼지면 30초 뒤 다시 켠다. 이미 떠 있으면 하나 더 띄우지 않는다.
# 처리 여부는 앱의 AI 연결(on/off)이 정한다. 꺼져 있으면 작업자는 1분마다 확인만 한다.
# 기록은 레포 루트의 auto-register.log 에 남긴다 (커밋하지 않는다).
#
# 등록: powershell -ExecutionPolicy Bypass -File scripts/auto-register/install-autostart.ps1
$ErrorActionPreference = 'Continue'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $root
$log = Join-Path $root 'auto-register.log'

$mutex = New-Object System.Threading.Mutex($false, 'Local\MaisonEunAutoRegister')
if (-not $mutex.WaitOne(0)) { exit 0 }

try {
  while ($true) {
    # 기록이 너무 커지면 하나 전 기록으로 돌린다
    if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) { Move-Item $log "$log.1" -Force }
    Add-Content -Encoding UTF8 $log "[$(Get-Date -Format s)] 작업자를 시작합니다."
    cmd /c "npm run auto-register >> `"$log`" 2>&1"
    Add-Content -Encoding UTF8 $log "[$(Get-Date -Format s)] 작업자가 종료되었습니다(코드 $LASTEXITCODE). 30초 뒤 다시 시작합니다."
    Start-Sleep -Seconds 30
  }
} finally {
  $mutex.ReleaseMutex()
}
