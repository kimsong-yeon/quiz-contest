# Task 11 Step 6: 채점용 계정 비밀번호 5개가 커밋 기록(git log -p --all)에 들어 있는지 셈
# - 비밀번호는 화면에 보이지 않게 받고, 어디에도 저장하지 않음
# - 찾은 줄의 개수만 화면과 결과 파일에 적음
$result = 'C:\Users\user\AppData\Local\Temp\claude\b70910eb6cbc5154\dc46643d-a19f-464f-8cd0-4eebfd700d14\scratchpad\pw-check-result.txt'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location 'C:\Users\user\quiz-contest'
$lines = @(git --no-pager log -p --all)
$out = New-Object System.Collections.Generic.List[string]
$out.Add('검사 시각(UTC): ' + (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))
$out.Add('커밋: ' + (git --no-pager log -1 --oneline))
$out.Add('검사한 줄 수: ' + $lines.Count)
Write-Host ''
Write-Host '채점용 계정 비밀번호 5개를 하나씩 넣어 주세요.'
Write-Host '입력한 글자는 화면에 보이지 않습니다. 넣은 뒤 Enter를 누르면 됩니다.'
Write-Host ''
foreach ($n in 1..5) {
  $s = Read-Host "계정 $n 비밀번호" -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  $p = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)
  if ([string]::IsNullOrEmpty($p)) {
    $line = "계정 ${n}: 입력 없음(건너뜀)"
  } else {
    $c = @($lines | Select-String -SimpleMatch -CaseSensitive -Pattern $p).Count
    $line = "계정 ${n}: 커밋 기록에서 찾은 줄 $c 개"
  }
  Remove-Variable p, s -ErrorAction SilentlyContinue
  $out.Add($line)
  Write-Host $line
}
$out | Set-Content -Encoding UTF8 $result
Write-Host ''
Write-Host '끝났습니다. 아무 키나 눌러 이 창을 닫고, 클로드에게 「했어」라고 알려 주세요.'
