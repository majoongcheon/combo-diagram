# combo-diagram 설치 도우미 (Windows PowerShell 5.1 / PowerShell 7)
# 하는 일: 필요한 도구가 있는지 보고, 없는 것만 설치한 뒤 예시 그림을 하나 그려 설치를 확인한다.
#   1. Python 확인 (없으면 설치 명령만 알려 주고 멈춘다 — 이미 쓰는 Python 과 겹치지 않게)
#   2. Graphviz 확인, 없으면 winget 으로 설치
#   3. python-pptx 확인, 없으면 pip 로 설치
#   4. Node.js 가 있으면 tools 폴더에서 npm ci (PNG 변환용). 없으면 PNG 만 건너뛴다고 알린다
#   4-1. 기본 글꼴 Noto Sans KR 이 없으면 내 계정 글꼴 폴더에 설치 (pptx 를 PowerPoint 에서 같은 글꼴로 보려고)
#   5. examples/gate.puml 을 그려 svg · pptx 가 생기는지 확인
# 실행: 이 파일이 있는 스킬 폴더에서
#   powershell -ExecutionPolicy Bypass -File install.ps1
# 실행 전에 이 파일 내용을 먼저 읽어 보세요. 관리자 권한은 필요 없다(winget 이 물으면 승인).
# 종료 코드: 0 = 설치 완료, 1 = 빠진 것이 있음(화면 안내를 따른다)

$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$problems = @()
function Test-Cmd($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Update-PathFromSystem {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Say($tag, $msg) { Write-Host ('[' + $tag + '] ' + $msg) }

Write-Host '== combo-diagram 설치 확인 =='

# 1. Python — Microsoft Store 의 가짜 python(실행하면 스토어가 열림)은 버전 확인이 실패하므로 걸러진다
$py = $null
foreach ($c in @('python', 'py')) {
    if (Test-Cmd $c) {
        $v = & $c -c "import sys; print(sys.version.split()[0])" 2>$null
        if ($LASTEXITCODE -eq 0 -and $v) { $py = $c; Say '있음' ('Python ' + $v + ' (' + $c + ')'); break }
    }
}
if (-not $py) {
    Say '없음' 'Python 3 이 없습니다. 아래 명령으로 설치하고, 터미널을 새로 연 뒤 이 스크립트를 다시 실행하세요.'
    Write-Host '       winget install --id Python.Python.3.12 -e --source winget'
    exit 1
}

# 2. Graphviz (dot) — PATH 에 없어도 기본 설치 위치에 있으면 생성기가 찾는다
$dotDefault = Join-Path $env:ProgramFiles 'Graphviz\bin\dot.exe'
if ((Test-Cmd 'dot') -or (Test-Path $dotDefault)) {
    Say '있음' 'Graphviz'
} elseif (Test-Cmd 'winget') {
    Say '설치' 'Graphviz (winget)'
    winget install --id Graphviz.Graphviz -e --source winget --accept-package-agreements --accept-source-agreements
    Update-PathFromSystem
    if ((Test-Cmd 'dot') -or (Test-Path $dotDefault)) { Say '완료' 'Graphviz' } else { $problems += 'Graphviz 설치를 확인하지 못함 — 터미널을 새로 연 뒤 다시 실행' }
} else {
    $problems += 'Graphviz 없음, winget 도 없음 — https://graphviz.org/download/ 에서 설치'
}

# 3. python-pptx
& $py -c "import pptx" 2>$null
if ($LASTEXITCODE -eq 0) {
    Say '있음' 'python-pptx'
} else {
    Say '설치' 'python-pptx (pip)'
    & $py -m pip install python-pptx
    if ($LASTEXITCODE -ne 0) { & $py -m pip install --user python-pptx }
    & $py -c "import pptx" 2>$null
    if ($LASTEXITCODE -eq 0) { Say '완료' 'python-pptx' } else { $problems += 'python-pptx 설치 실패 — 위 pip 오류를 확인' }
}

# 4. Node.js + resvg (PNG, 선택)
$hasPng = $false
if (Test-Cmd 'node') {
    $tools = Join-Path $here 'tools'
    if (Test-Path (Join-Path $tools 'node_modules\@resvg')) {
        Say '있음' 'PNG 변환(resvg)'; $hasPng = $true
    } else {
        Say '설치' 'PNG 변환(resvg, npm ci)'
        Push-Location $tools
        npm ci
        $ok = ($LASTEXITCODE -eq 0)
        Pop-Location
        if ($ok) { Say '완료' 'PNG 변환'; $hasPng = $true } else { $problems += 'npm ci 실패 — PNG 만 빠지고 svg · pptx 는 만들어짐' }
    }
} else {
    Say '건너뜀' 'Node.js 없음 — PNG 만 빠지고 svg · pptx 는 만들어집니다 (필요하면 winget install --id OpenJS.NodeJS.LTS -e --source winget 뒤 다시 실행)'
}

# 4-1. 기본 글꼴 Noto Sans KR — PowerPoint 에서 pptx 를 같은 글꼴로 보려고 내 계정 글꼴 폴더에 설치 (PNG 는 fonts 폴더를 바로 읽는다)
#      Windows 11 은 NotoSansKR-VF.ttf 가 시스템에 들어 있는 경우가 있어 그때는 건너뛴다
$userFonts = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Fonts'
$fontReg = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
$sysHas = Get-ChildItem (Join-Path $env:WINDIR 'Fonts') -Filter 'NotoSansKR*' -ErrorAction SilentlyContinue
$userHas = Get-ChildItem $userFonts -Filter 'NotoSansKR*' -ErrorAction SilentlyContinue
if ($sysHas -or $userHas) {
    Say '있음' '글꼴 Noto Sans KR'
} else {
    Say '설치' '글꼴 Noto Sans KR (내 계정에만)'
    New-Item -ItemType Directory -Force $userFonts | Out-Null
    if (-not (Test-Path $fontReg)) { New-Item $fontReg -Force | Out-Null }
    foreach ($f in Get-ChildItem (Join-Path $here 'fonts') -Filter '*.otf') {
        $dst = Join-Path $userFonts $f.Name
        Copy-Item $f.FullName $dst -Force
        $style = ($f.BaseName -split '-')[-1]
        New-ItemProperty -Path $fontReg -Name ('Noto Sans KR ' + $style + ' (OpenType)') -Value $dst -PropertyType String -Force | Out-Null
    }
    if (Get-ChildItem $userFonts -Filter 'NotoSansKR*' -ErrorAction SilentlyContinue) { Say '완료' '글꼴 Noto Sans KR (PowerPoint 를 열어 두었다면 다시 여세요)' }
    else { $problems += '글꼴 설치 실패 — fonts 폴더의 .otf 를 두 번 눌러 [설치]' }
}

# 5. 시험 그림
$out = Join-Path ([IO.Path]::GetTempPath()) 'combo-diagram-test'
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
Say '시험' ('examples/gate.puml → ' + $out)
& $py -X utf8 (Join-Path $here 'scripts\combo_diagram.py') (Join-Path $here 'examples\gate.puml') --out $out --pptx (Join-Path $out 'test.pptx')
$svgOk = Test-Path (Join-Path $out 'gate.svg')
$pptxOk = Test-Path (Join-Path $out 'test.pptx')
$pngOk = Test-Path (Join-Path $out 'gate.png')
if (-not ($svgOk -and $pptxOk)) { $problems += '시험 그림 실패 — 위 오류를 확인' }

Write-Host ''
if ($problems.Count -eq 0) {
    Say '설치 완료' ('svg ' + $svgOk + ' · pptx ' + $pptxOk + ' · png ' + $pngOk + '  (결과: ' + $out + ')')
    Write-Host 'Claude Code 를 다시 열면 combo-diagram 스킬을 쓸 수 있습니다.'
    exit 0
}
Say '확인 필요' '아래를 처리한 뒤 다시 실행하세요.'
$problems | ForEach-Object { Write-Host ('  - ' + $_) }
exit 1
