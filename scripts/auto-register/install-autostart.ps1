# Windows 로그인 때 PC AI 작업자(start-hidden.ps1)를 창 없이 켜는 예약 작업을 등록한다.
# 실행한 레포 폴더를 기준으로 등록하므로, 작업자를 돌릴 폴더(main을 받아 두는 곳)에서 실행한다.
#   등록:  powershell -ExecutionPolicy Bypass -File scripts/auto-register/install-autostart.ps1
#   해제:  powershell -ExecutionPolicy Bypass -File scripts/auto-register/install-autostart.ps1 -Remove
param([switch]$Remove)
$name = 'MaisonEun AI Worker'
if ($Remove) {
  Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
  Write-Output "예약 작업 '$name'을 해제했습니다. 이미 떠 있는 작업자는 작업 관리자에서 node 프로세스를 끝내 주세요."
  exit 0
}
$script = Join-Path $PSScriptRoot 'start-hidden.ps1'
# conhost --headless: 화면에 창이 없는 콘솔에서 실행한다. powershell -WindowStyle Hidden은 창을 만든 뒤 숨기므로,
# 기본 터미널이 Windows Terminal인 Windows 11에서는 로그인·다시 켜기 때마다 터미널 창이 뜬다 (2026-11-20 확인).
# 아래의 cmd·npm·node도 이 보이지 않는 콘솔을 물려받는다
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$script`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
# 배터리에서도 돌고, 실행 시간 제한을 두지 않는다
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Maison Eun 컨시어지 요청과 상품컷 대기열을 처리하는 PC 작업자. 앱의 AI 연결이 꺼져 있으면 쉰다.' -Force | Out-Null
Write-Output "예약 작업 '$name'을 등록했습니다. 다음 로그인부터 자동으로 켜집니다. 지금 바로 켜려면: Start-ScheduledTask -TaskName '$name'"
