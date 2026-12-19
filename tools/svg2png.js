// 구조에서의 위치: scripts/combo_diagram.py 가 부른다. node svg2png.js <폴더> [이름 ...] [--grow] → <폴더>/<이름>.svg 를 PNG 로 바꾼다(이름이 없으면 폴더의 .svg 모두).
// 글꼴: COMBO_FONT(생성기가 고른 글꼴, 기본은 이 PC 의 기본 글꼴)와 시스템 글꼴, COMBO_FONT_FILES(--font-file). 폭 1600px, --grow 면 그림 1px 을 2px 로(최대 12000px).
const path=require('path');const fs=require('fs');const {Resvg}=require(path.join(__dirname,'node_modules','@resvg','resvg-js'));
const args=process.argv.slice(2);const grow=args.includes('--grow');const rest=args.filter(a=>a!=='--grow');const dir=rest[0];
const names=rest.length>1?rest.slice(1).map(n=>n+'.svg'):fs.readdirSync(dir).filter(f=>f.endsWith('.svg'));
const files=(process.env.COMBO_FONT_FILES||'').split(path.delimiter).filter(Boolean);
const font={loadSystemFonts:true,fontFiles:files,defaultFontFamily:process.env.COMBO_FONT||'sans-serif',sansSerifFamily:process.env.COMBO_FONT||'sans-serif'};
for(const f of names){const svg=fs.readFileSync(path.join(dir,f),'utf8');
  let fit={mode:'width',value:1600};
  if(grow){const w=new Resvg(svg,{font}).width;fit={mode:'width',value:Math.min(12000,Math.max(1600,Math.round(w*2)))};}
  const png=new Resvg(svg,{font,fitTo:fit,background:'white'}).render().asPng();
  fs.writeFileSync(path.join(dir,f.replace(/\.svg$/,'.png')),png);}
