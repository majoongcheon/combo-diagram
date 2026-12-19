# combo-diagram 스킬 (Python 판 v0.2) — 설치 · 사용 안내

> 이 브랜치(`python`)는 Claude Code 스킬로 쓰는 **Python 판**입니다. 기본 판은 [main 브랜치](https://github.com/majoongcheon/combo-diagram)의 Node 본체 + MCP 서버이고, 이 판은 MCP 없이 Python 으로 돌리고 싶을 때 씁니다.
> This `python` branch is the Python edition used as a Claude Code skill. The default edition is the Node CLI + MCP server on `main`; v0.2 of this branch produces the same SVG and pptx as main for the same input.

PlantUML 문법(.puml)으로 그림 내용만 쓰면 배치는 자동으로 하고, SVG · PNG · **PowerPoint 에서 고칠 수 있는 도형 pptx** 를 만드는 Claude Code 스킬입니다.
유스케이스 · 순서(sequence) · 구성(architecture) · 판정(flow) 그림을 그립니다. 자세한 규칙은 `SKILL.md` 에 있습니다.

## v0.2 에서 바뀐 것 (main 의 MCP 판을 만들며 고친 것을 옮김)

- 같은 입력이면 main(Node) 판과 **같은 SVG · pptx** 를 만듭니다(예시 6개 · D_bus 그림 10개, 색 판 · 단색 판 · grow · 다른 글꼴 · `--lines route` 에서 바이트 단위로 비교).
- **글꼴:** 기본은 이 PC 의 기본 글꼴입니다(Windows 는 시스템 메시지 글꼴, 예: 맑은 고딕 · Segoe UI / Linux 는 fontconfig sans-serif / macOS 는 Helvetica). 상자 크기는 그 글꼴 파일에서 잰 글자 폭으로 정합니다.
  - 다른 글꼴: `--font "Noto Sans KR"`. 설치하지 않은 글꼴 파일: `--font-file 파일.otf`.
  - 글꼴에 없는 글자(예: Segoe UI 의 한글)가 있으면 보고에 나오고, PNG 는 그 글자만 다른 설치된 글꼴로 그립니다.
  - pptx 에는 글꼴 이름만 들어갑니다. 받는 PC 에 없으면 PowerPoint 가 다른 글꼴로 보여 주며, 「디자인 › 글꼴」에서 한 번에 바꿀 수 있습니다.
  - 한글을 담은 무료 글꼴이 필요하면 [Noto Sans KR](https://fonts.google.com/noto/specimen/Noto+Sans+KR) (SIL OFL). 설치 — Windows: 글꼴 파일 오른쪽 클릭 › 설치 · macOS: 두 번 눌러 › 서체 설치 · Linux: `~/.local/share/fonts` 에 복사 후 `fc-cache -f`.
- 예시는 가상의 온라인 쇼핑몰입니다. 그린 결과는 `examples/output/` 에 있습니다. 자기 그림은 가까운 예시를 복사해 고쳐 쓰면 됩니다.
- 외부 서비스로 자료를 보내지 않습니다(Graphviz · PlantUML 모두 내 PC 에서 실행).
- v0.2 는 Windows 11 에서 시험했습니다(Linux · macOS · PowerPoint 에서 직접 열기는 아직 시험하지 않음).

## 4. 라이선스 · 출처

- 이 저장소: MIT (`LICENSE`).
- 색 · 상자 스타일은 [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT, Cathryn Lavery) 을 참고했습니다. 코드는 가져오지 않았습니다.
- 함께 쓰는 도구(이 저장소에 들어 있지 않음, 각자 설치): Graphviz (EPL), PlantUML(선택), @resvg/resvg-js (MPL-2.0).
- 코드와 문서는 Claude Code 와 함께 작성했습니다.
