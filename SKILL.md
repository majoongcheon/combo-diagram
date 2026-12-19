---
name: combo-diagram
description: 유스케이스 · 순서 · 구성(아키텍처) · 판정(흐름) 그림을 「조합 방식」으로 그린다. PlantUML 문법으로 내용을 쓰면 배치는 자동(순서 그림은 글자 길이, 나머지는 Graphviz)으로 하고 diagram-design 색 · 상자로 SVG · PNG · 편집 가능한 pptx 도형을 만든다. 그림 · 다이어그램 · 유스케이스 · 아키텍처 · 순서도를 그려 달라고 할 때 쓴다.
---

# 조합 방식 그림 (combo-diagram)

구조에서의 위치: 사용자가 그림(유스케이스 · 순서 · 구성 · 판정)을 부탁하면 Claude 가 이 스킬을 읽는다. 설치는 `README.md`, 사람이 읽는 사용법은 `활용_가이드.md`.

- 내용: PlantUML 문법(.puml) 으로 쓴다. 좌표는 쓰지 않는다.
- 배치: 순서 그림은 메시지 글자 길이로 참여자 간격을 벌리고, 나머지는 Graphviz dot 이 위치를 정한다(PlantUML 과 같은 계산기).
- 스타일: diagram-design 색 · 상자(`scripts/combo.py`). 바꾸지 않는다.
- 이 판(Python, `python` 브랜치 v0.2)은 main 브랜치의 Node · MCP 판과 같은 SVG · pptx 를 만든다. MCP 도구 `render_diagram` 이 연결돼 있으면 그쪽을 쓴다.
- 출력: 그림마다 .svg · .png, 그리고 한 쪽에 한 그림인 .pptx(도형 · 글상자라 PowerPoint 에서 고칠 수 있다), 검사 보고(표준 출력).

## 1. 준비 (한 번)

- Graphviz: `winget install --id Graphviz.Graphviz -e --source winget`. PATH 에 없어도 `C:\Program Files\Graphviz\bin` 에서 찾는다.
- PlantUML(대조 그림과 2절 「PlantUML 로 그리는 것」에만 쓴다): `%LOCALAPPDATA%\Programs\PlantUML\` 에 정식판 `plantuml.jar`(GitHub plantuml/plantuml 릴리스)와 Java 실행 환경(Temurin 21 JRE zip 을 `jre\` 로 풂)을 둔다. 다른 곳이면 `PLANTUML_HOME`.
- Docker 는 필요 없다. 위 둘이 없을 때만 생성기가 `plantuml/plantuml` 이미지를 대신 쓴다(느리다).
- Python 3.9 이상(표준 라이브러리만 쓴다).
- PNG: `tools` 폴더에서 `npm ci` (Node.js 필요, 없으면 PNG 만 건너뛴다).
- 화면 확인: IeumOffice CLI(`ieumoffice render`).

## 2. 규칙 (시험 결과로 정한 기본값, 필요할 때 고친다)

스타일
- 그림은 이 조합 방식이 기본이다(유스케이스 · 순서 · 구성 · 판정 모두). 색 · 상자는 `combo.py` 그대로 쓰고 `skinparam` 은 읽지 않는다.
- 색 판이 기본이다(`--color rich`: pptx 에서 색을 바로 고칠 수 있으니 자동 색이 조금 틀려도 구분이 쉬운 쪽이 낫다). 단색 판은 `--color plain`.
  - 사람 액터(사람 이름 · 역할) = 파란 채움 + 굵은 파란 테두리, 사람에게서 나가는 화살표 = 파랑. 사람이 아닌 액터(API · 서비스 · 타이머 · AI · 외부 · service · server · timer 등 한국어 · 영어 낱말) = 회색.
  - 일반 시스템 = 흰색, 저장소(database 또는 DB · 버킷 · 기록 · 이력 · storage · log 낱말) = 초록, 모델 · AI(학습 · model 낱말) = 보라, 판정 마름모 = 노랑, 구역 = 구역마다 옅은 색.
- pptx: 화살표는 상자에 붙는 연결선(상자를 옮기면 따라옴). 붙이면 다른 상자를 지나는 선만 Graphviz 경로 그대로 둔다(보고에 개수가 나옴). 글은 테마 글꼴이라 PowerPoint 「디자인 › 글꼴」로 한 번에 바뀐다.
  - 강조: `.puml` 에서 상자 · 유스케이스에 붉은 색(`#FBEAE5` 등), 화살표에 `-[#C2410C]>` 를 주면 굵은 주황. 강조는 그림마다 핵심 한두 곳(핵심 유스케이스 · 핵심 서비스 · 핵심 요청과 결과)에만 주고, 무엇을 강조할지 원본에서 근거를 찾는다.
  - 색은 이름 낱말로 고르므로 틀릴 수 있다(예: 버킷 안 「모델 · 이력」이 보라). PNG 로 보고 틀리면 `.puml` 에 색을 직접 주거나 pptx 에서 고치게 사용자에게 알린다.
  - include · extend = 주황 점선, 응답 = 점선.

PlantUML 로 그리는 것
- 이 생성기가 읽지 못하는 그림(칸이 나뉜 활동 그림 · ERD · 화면 스케치 `@startsalt` · archimate)은 PlantUML 정식판으로 바로 그린다. PowerShell 에서:
  ```
  $env:GRAPHVIZ_DOT="C:\Program Files\Graphviz\bin\dot.exe"; $p="$env:LOCALAPPDATA\Programs\PlantUML"
  & "$p\jre\bin\java.exe" "-Djava.awt.headless=true" -jar "$p\plantuml.jar" -charset UTF-8 -tpng -o <출력 폴더의 절대 경로> <a.puml>
  ```
- `.puml` 에 `skinparam defaultFontName "Malgun Gothic"` 을 넣는다. 종료 코드 0 이면 정상, 문법이 틀리면 200 과 줄 번호가 나온다.
- Java 없는 판(`native-plantuml-windows`)은 쓰지 않는다. 1.2026.10 은 글꼴을 찾다 오류가 나 첫 그림이 오류 화면이 되고, 그림이 정상이어도 종료 코드가 200 이다.
- 다른 프로그램에 옮길 때는 `.puml` 과 그림 파일을 함께 준다. GitHub 는 PlantUML 을 그려 주지 않고(Mermaid 만), 직접 운영하는 GitLab 은 관리자가 서버를 연결해야 한다. 옮겨지는 것은 내용이고 배치 · 색은 프로그램마다 다르다.

배치
- 좌표는 손으로 정하지 않는다. 내용만 .puml 로 쓰고 배치는 생성기가 한다(순서 그림은 글자 길이로 간격, 나머지는 Graphviz).
- 글이 붙는 화살표는 글이 다 들어가게 간격을 벌린다(생성기가 한다). 글이 상자 · 세로선에 닿으면 글을 줄인다.
- 판정 그림은 본 흐름을 한 줄로 곧게, 갈래(탈락)는 옆으로 둔다.
- 검사 보고의 `fill`(슬라이드 그림 칸을 채우는 비율)을 본다. 0.55 미만이면 넓은 띠나 긴 기둥이라 글자가 작아지므로 방향을 바꾸거나 그림을 나눈다. 방향을 바꾸면 선 글자가 겹칠 수 있으니 PNG 로 비교한다. 기준값: 읽기 좋았던 그림 0.64 ~ 0.65, 작다고 본 가로 띠 구성 그림 0.51(1541×386, 위→아래로 바꾸니 글자 겹침) · 세로 판정 그림 0.26.
- 판정이 다섯 개쯤 한 줄로 이어지면 위→아래(채움 0.26)도 왼→오른(0.22)도 슬라이드에 맞지 않는다. 생성기는 두 줄로 접지 못하므로 판정을 묶어 줄이거나 그림을 나누고, 안 되면 손으로 배치할지 사용자에게 묻는다.
- 글꼴: 기본은 그 PC 의 기본 글꼴이다(Windows 메시지 글꼴, Linux fontconfig sans-serif, macOS Helvetica). 상자 크기는 그 글꼴 파일에서 잰 글자 폭으로 정한다. 사용자가 다른 글꼴을 원할 때만 `--font "<글꼴 이름>"`, 설치하지 않은 글꼴이면 `--font-file <파일>` 을 준다. 보고에 `glyphs missing` 이 나오면(예: Segoe UI 에 한글 없음) 그 글자가 있는 글꼴을 `--font` 로 준다. pptx 에는 글꼴 이름만 들어가므로 받는 사람 PC 에 그 글꼴이 없으면 PowerPoint 가 다른 글꼴로 보여 준다(사용자에게 알린다).
- 크기: 기본은 `--size fit` — 슬라이드 그림 칸(12.3 × 6.0 in)에 맞춰 줄인다. 사용자가 고를 때만 `--size grow` 를 쓴다. grow 는 그림 1px 을 `--min-pt`(기본 1.0, 그림의 12px 글자 = 12pt) 아래로 줄이지 않고, 모자라는 만큼 슬라이드를 키운다(최대 56 in).
  - 보고에 `small text`(7pt 미만)가 나오면 그림을 나누는 것과 grow 중 무엇을 쓸지 사용자에게 알린다.
  - 한 pptx 의 슬라이드 크기는 하나라 가장 큰 그림에 맞춰진다. 크기가 다른 그림은 pptx 를 따로 만든다.
  - 16:9 발표 자료에 붙이면 다시 줄어든다. grow 는 큰 화면에서 확대해 보거나 그림 자체를 문서 · 인쇄에 쓸 때 맞다. PNG 도 그림 크기에 비례해 크게(그림 1px = 2px 이상) 만든다.
- 한 그림의 상자는 구성 그림 12개 · 순서 그림 참여자 7개 안쪽을 기준으로 한다(상자 11개 구성 그림 · 참여자 7개 순서 그림이 읽히는 한계였다, 추정 기준).
- 선이 많아 자동 배치가 엉키면 그림을 나누거나 손으로 배치할지 사용자에게 묻는다.

내용
- 화살표 방향 · 보내는 쪽 · 받는 쪽 · 숫자는 원본(코드 · 문서 · 이전 그림)과 대조한다. 원본에 없는 것은 넣지 않는다.
- `title` 은 슬라이드 제목에만 쓰이고 PNG · SVG 에는 나오지 않는다. 슬라이드 제목이 될 짧은 이름으로 쓴다.
- `--header` 는 슬라이드 맨 위 작은 머리글이다. 「<프로젝트> — <묶음 이름>」(예: 「쇼핑몰 — 유스케이스」)으로 쓰고, title 에 같은 말을 반복하지 않는다.

확인 · 저장
- 보고의 경고(low fill · small text · text overflow · label overlap · label on a box · tag overlap · ignored lines)는 모두 .puml 을 고쳐 다시 그려 없앤다. 없앨 수 없으면 사용자에게 그대로 알린다.
- 화살표 방향은 보고로 알 수 없으니 PNG 를 Read 로 한 번 본다. pptx 는 필요할 때 `ieumoffice render` 로 본다.
- IeumOffice 렌더에서 보이는 가림 상자 테두리 · 자유형 선 화살촉 빠짐은 렌더러 차이다(PowerPoint 에서 정상). 정확한 PowerPoint 화면이 필요하면 Office COM 으로 내보내야 하고, 매번 사용자에게 묻는다.
- 결과물은 사용자가 정한 프로젝트 폴더에 둔다. 다시 만들 때 PNG · SVG 는 같은 이름으로 덮어쓰고(.puml 이 원본), pptx 는 열려 있으면 `_v2` 처럼 새 이름으로 저장한다. 이전 판을 남겨야 하면 `--out` 을 새 폴더로 준다.
- 고칠 점은 .puml 을 고쳐 다시 만든다. 생성기에서만 되는 고침(새 문법 등)은 생성기에 더하고 「날짜 · 이유」 주석을 단다.

## 3. 순서

1. 그림마다 .puml 을 쓴다. 파일 이름이 출력 이름, `title` 이 슬라이드 제목이 된다. 원본(코드 · 문서 · 이전 그림)에서 화살표 방향과 보내는 쪽 · 받는 쪽을 대조한다(UC1 E2 를 잘못 그린 일이 있었다).
2. 실행:
   ```
   python -I -X utf8 <스킬>/scripts/combo_diagram.py <a.puml> [b.puml ...] --out <폴더> --pptx <파일.pptx> --header "<머리글>" [--size fit|grow] [--min-pt 1.0] [--font "<글꼴 이름>"] [--font-file <파일>] [--color rich|plain] [--lines connector|route] [--no-png] [--plantuml]
   ```
   `--plantuml` 은 같은 .puml 을 PlantUML 로도 그려 `<폴더>/plantuml/` 에 둔다(대조용).
3. PNG 를 Read 로 열어 본다: 글자 겹침 · 잘림, 화살표 방향, 틀(alt) 안에 글이 들어가는지.
4. 검사 보고의 경고를 2절 규칙대로 고쳐 다시 그린다(마지막 줄이 `All checks passed.` 가 될 때까지).
5. pptx 는 `ieumoffice render <pptx> --out <폴더> --grid` 로 쪽 PNG 를 만들어 본다.
6. 사용자에게 경로 · PNG 를 보인다.

## 4. 쓸 수 있는 문법

| 그림 | 알아보는 조건 | 쓸 수 있는 줄 |
|---|---|---|
| 순서 | `participant` 가 있거나 `alt` · `opt` | `actor` · `participant "이름\\n부제" as X #FBEAE5`(색이 있으면 강조), `A -> B : 1. 글`(숫자는 ①), `A --> B`(응답 · 점선), `A -[#C2410C]> B`(주황) · `#2e5aa8`(파랑), `A -> A`(자기 호출), `alt / else / end`, `opt`, `note over A, B : 글` |
| 유스케이스 · 구성 | 위 둘이 아니고 `:글;` 도 없을 때 | `actor` · `usecase` · `rectangle` · `component` · `database`, `rectangle "구역" { ... }`(묶음), `A --> B`, `A ..> B : <<include>>`(주황 점선), `left to right direction` |
| 판정(흐름) | `:글;` 이나 `if (...)` | `:글;`(첫 줄은 둥근 시작), `:글; <<#EEEEEE>>`(회색 · 탈락), `<<#FFF1E6>>`(주황 · 결과), `if (질문 ?) then (아니오) ... endif`, `else`, `stop` |

- 판정 그림은 `then` 의 갈래(예: 「아니오」)를 판정 옆으로 두고, 나머지 흐름은 한 줄로 곧게 둔다. 이어지는 흐름에는 「예」를 붙인다.
- 선: 유스케이스 · 판정은 직각, 구성 그림은 곡선(PlantUML 과 같은 배치)이 기본. `--splines ortho|spline|polyline` 로 바꾼다.
- `database` 는 원통 대신 DB 꼬리표가 붙은 상자로 그린다. `skinparam` 은 무시한다.
- 위에 없는 문법(`package`, `note left of` 등)은 읽지 않고 보고의 `ignored lines` 에 나온다(`loop` · `group` 등은 alt 틀로 그린다). 쓰기 전에 PNG 로 확인하고, 필요하면 생성기에 더하되 「#이슈 · 날짜」 주석을 단다.

## 5. 알려진 한계

- 구성 그림처럼 선이 많고 구역이 여러 개면 자동 배치가 엉킬 수 있다(시험: 구역 4개 · 상자 11개 구성 그림에서 PlantUML 과 같은 배치지만 선이 많이 꺾였다). 그때는 그림을 나누거나 손으로 배치할지 사용자에게 묻는다.
- 글자 폭은 고른 글꼴 파일(굵게, 없으면 보통 × 1.07)에서 재고 3% 여유를 둔다. 글꼴 파일을 찾지 못하거나 글꼴에 없는 글자는 어림값(한글 · 한자 1.0, 그 밖 0.58 × 글자 크기)이다.
- PNG 는 resvg, pptx 화면은 IeumOffice 렌더러라 PowerPoint 와 아주 같지는 않다.

## 6. 예시

`examples/` 에서 가까운 것을 복사해 고친다.
- 유스케이스 전체: `usecase_overview.puml`(include · extend · 강조)
- 순서: `seq_order.puml`(alt · 강조 화살표), `seq_rollback.puml`(opt · note over · 자기 호출)
- 구성(구역 묶음 · DB): `arch.puml`
- 판정: `gate.puml`
- 큰 그림(`--size grow`): `big_admin.puml`(유스케이스 18개), 결과는 `examples/output/size/fit` · `grow` 에 나란히
- 위 예시를 그린 결과: `examples/output/`(svg · png · pptx)
