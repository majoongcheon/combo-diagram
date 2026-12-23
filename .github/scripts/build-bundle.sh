#!/usr/bin/env bash
# 구조에서의 위치: .github/workflows/release.yml 의 bundle 작업이 부른다. npm ci 를 마친 저장소에서 배포 zip 과 SHA256SUMS.txt 를 만든다.
# 실행: bash .github/scripts/build-bundle.sh <태그(v0.6.1)> <링크에 쓸 태그 · 커밋> <출력 폴더>
# 저장하는 것: 출력 폴더의 두 파일. 저장소 파일은 바꾸지 않는다.
set -euo pipefail
tag=$1 ref=$2 out=$3
repo=https://github.com/majoongcheon/combo-diagram
version=$(node -p 'require("./package.json").version')
# 태그와 판 번호가 다르면 이름과 내용이 어긋난 zip 이 올라가므로 멈춘다
if [ "$tag" != "v$version" ]; then echo "tag $tag does not match package.json version $version" >&2; exit 1; fi
mkdir -p "$out"; out=$(cd "$out" && pwd)
stage=$(mktemp -d); trap 'rm -rf "$stage"' EXIT
cp -r bin src test node_modules package.json package-lock.json README.md README.ko.md SKILL.md LICENSE THIRD_PARTY_NOTICES.md "$stage/"
mkdir "$stage/examples"; cp examples/*.puml "$stage/examples/"
# docs 와 예시 그림은 zip 에 넣지 않으므로 README 의 상대 링크를 GitHub 주소로 바꾼다
sed -E -i "s#\]\(docs/#](${repo}/blob/${ref}/docs/#g; s#\]\(examples/output/#](${repo}/raw/${ref}/examples/output/#g" "$stage/README.md" "$stage/README.ko.md"
zip_name="combo-diagram-$tag.zip"
rm -f "$out/$zip_name"
(cd "$stage" && zip -q -r -X "$out/$zip_name" .)
(cd "$out" && sha256sum "$zip_name" > SHA256SUMS.txt && cat SHA256SUMS.txt && ls -l "$zip_name")
