// 구조에서의 위치: combo_diagram.py 가 부른다. 폴더 안 .svg 를 PNG 로 바꾼다(글꼴은 아래 font).
// 기본은 폭 1600px. 둘째 인자가 grow 면 그림 1px 을 2px 이상으로 그려 큰 그림도 글자가 뭉개지지 않게 한다(폭 최대 12000px).
const path=require('path');const {Resvg}=require(path.join(__dirname,'node_modules','@resvg','resvg-js'));const fs=require('fs');const dir=process.argv[2];const grow=process.argv[3]==='grow';
// 글꼴: COMBO_FONT(기본 Noto Sans KR). 스킬 폴더 fonts/ 의 파일과 COMBO_FONT_FILES(--font-file)를 먼저 읽어, 시스템에 없어도 같은 모양으로 그린다 (2026-12-18)
const fdir=path.join(__dirname,'..','fonts');
const files=(fs.existsSync(fdir)?fs.readdirSync(fdir).filter(f=>/\.(otf|ttf)$/i.test(f)).map(f=>path.join(fdir,f)):[]).concat((process.env.COMBO_FONT_FILES||'').split(path.delimiter).filter(Boolean));
const font={loadSystemFonts:true,fontFiles:files,defaultFontFamily:process.env.COMBO_FONT||'Noto Sans KR'};
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.svg'))){const svg=fs.readFileSync(path.join(dir,f),'utf8');
  let fit={mode:'width',value:1600};
  if(grow){const w=new Resvg(svg,{font}).width;fit={mode:'width',value:Math.min(12000,Math.max(1600,Math.round(w*2)))};}
  const r=new Resvg(svg,{fitTo:fit,font,background:'#ffffff'});fs.writeFileSync(path.join(dir,f.replace('.svg','.png')),r.render().asPng());console.log('png',f,fit.value)}
