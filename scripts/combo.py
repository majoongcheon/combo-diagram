
# 한 번 정의한 그림을 SVG(미리보기)와 pptx 도형(고칠 수 있는 원본) 두 가지로 그린다
import sys, json, html
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.dml import MSO_LINE
from pptx.oxml.ns import qn
from lxml import etree
INK='#00143A'; MUTED='#4f5d75'; SOFT='#5a6580'; ACC='#C2410C'; LINK='#2e5aa8'
ACC_T='#F9ECE7'; EXT_T='#ECEEF1'; ZONE_F='#FAFAFB'; ZONE_S='#DADDE3'; WHITE='#FFFFFF'
# 글꼴: 기본은 스킬 폴더 fonts/ 에 함께 넣은 Noto Sans KR(SIL OFL) — 모든 OS 에 기본으로 깔린 한글 글꼴이 없어서다(2026-12-18).
# --font 로 바꾸면 combo_diagram.py 가 이 값을 고친다. 글자 폭 어림값(tw)은 그대로 둔다: 맑은 고딕 · Noto Sans KR 모두 실제 폭보다 넉넉하다(한글 0.99 · 0.92, 영문 0.50 ~ 0.56).
FONT='Noto Sans KR'
# 색 보강(--color rich): 역할별 옅은 채움 + 같은 계열 테두리. plain 이면 아래 값이 쓰이지 않는다.
NODE_COL={'accent':(ACC_T,ACC),'ext':(EXT_T,SOFT),'user':('#DCE7F8','#2E5AA8'),'svc':(WHITE,INK),'store':('#E7F4EC','#2F7D4F'),'ai':('#F0EBFA','#6B4FA8')}
ZONE_TONES=[('#F3F7FD','#C9D8F0'),('#F2F9F4','#C4E2CF'),('#F6F3FC','#D6CCEE'),('#FDF8EE','#EED9AE')]
SHAPE_COL={'oval':(WHITE,INK),'diamond':(WHITE,INK)}
NODE_W={'user':2.2,'accent':2.2}  # 사람 · 강조는 굵은 테두리
def node_col(kind): return NODE_COL.get(kind,(WHITE,INK))
def zone_col(op): return ZONE_TONES[op[6]%len(ZONE_TONES)] if len(op)>6 and op[6] is not None else (ZONE_F,ZONE_S)
def rgb(h): return RGBColor.from_string(h.lstrip('#').upper())
class D:
    def __init__(s,w,h): s.w,s.h,s.ops=w,h,[]
    def zone(s,x,y,w,h,label,tone=None): s.ops.append(('zone',x,y,w,h,label,tone))
    def node(s,x,y,w,h,title,sub='',tag='',kind='',size=15): s.ops.append(('node',x,y,w,h,title,sub,tag,kind,size))
    def diamond(s,cx,cy,w,h,lines,size=13): s.ops.append(('diamond',cx,cy,w,h,lines,size))
    def oval(s,x,y,w,h,lines,size=13,kind=''): s.ops.append(('oval',x,y,w,h,lines,size,kind))
    def line(s,pts,color=MUTED,dash=False,arrow=True,width=1.3): s.ops.append(('line',pts,color,dash,arrow,width))
    def label(s,x,y,t,color=MUTED,size=11,anchor='middle',mask=True,bold=False): s.ops.append(('label',x,y,t,color,size,anchor,mask,bold))
    def dot(s,x,y,r=4): s.ops.append(('dot',x,y,r))
    def frame(s,x,y,w,h,tab): s.ops.append(('frame',x,y,w,h,tab))
    def bar(s,x,y,w,h,t): s.ops.append(('bar',x,y,w,h,t))
    # ---------- SVG ----------
    def svg(s):
        o=[f'<svg viewBox="0 0 {s.w} {s.h}" xmlns="http://www.w3.org/2000/svg">',
           '<defs>'+''.join(f'<marker id="a{c[1:]}" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{c}"/></marker>' for c in (MUTED,ACC,LINK,INK))+'</defs>',
           f'<rect width="100%" height="100%" fill="{WHITE}"/>']
        e=html.escape
        def tw(t,size): return sum(size*(1.0 if ord(ch)>0x1100 else 0.58) for ch in t)
        for op in s.ops:
            k=op[0]
            if k=='zone':
                x,y,w,h,l=op[1:6]; zf,zs=zone_col(op)
                o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{zf}" stroke="{zs}" stroke-width="1"/>')
                lw=tw(l,11)+14
                if l: o.append(f'<rect x="{x+w/2-lw/2}" y="{y-8}" width="{lw}" height="16" fill="{WHITE}"/><text x="{x+w/2}" y="{y+4}" fill="{SOFT}" font-size="11" font-family="{FONT}" text-anchor="middle" letter-spacing="0.06em">{e(l)}</text>')
            elif k=='node':
                _,x,y,w,h,t,sub,tag,kind,size=op
                fill,st=node_col(kind)
                o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{st}" stroke-width="{NODE_W.get(kind,1.2)}"/>')
                if tag:
                    tc=ACC if kind=='accent' else SOFT; lw=tw(tag,9)+10
                    o.append(f'<rect x="{x+6}" y="{y+6}" width="{lw}" height="14" rx="2" fill="none" stroke="{tc}" stroke-width="0.8"/><text x="{x+6+lw/2}" y="{y+17}" fill="{tc}" font-size="9" font-family="{FONT}" text-anchor="middle">{e(tag)}</text>')
                cy=y+h/2+(size*0.35 if not sub else -2)
                o.append(f'<text x="{x+w/2}" y="{cy}" fill="{INK}" font-size="{size}" font-weight="700" font-family="{FONT}" text-anchor="middle">{e(t)}</text>')
                if sub: o.append(f'<text x="{x+w/2}" y="{y+h/2+size*0.9+2}" fill="{MUTED}" font-size="{size-3}" font-family="{FONT}" text-anchor="middle">{e(sub)}</text>')
            elif k=='diamond':
                _,cx,cy,w,h,lines,size=op
                o.append(f'<polygon points="{cx},{cy-h/2} {cx+w/2},{cy} {cx},{cy+h/2} {cx-w/2},{cy}" fill="{SHAPE_COL['diamond'][0]}" stroke="{SHAPE_COL['diamond'][1]}" stroke-width="1.2"/>')
                n=len(lines)
                for i,l in enumerate(lines): o.append(f'<text x="{cx}" y="{cy+(i-(n-1)/2)*size*1.25+size*0.35}" fill="{INK}" font-size="{size}" font-weight="700" font-family="{FONT}" text-anchor="middle">{e(l)}</text>')
            elif k=='oval':
                x,y,w,h,lines,size=op[1:7]; ok=op[7] if len(op)>7 else ''
                of,os_=NODE_COL['accent'] if ok=='accent' else SHAPE_COL['oval']
                o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h/2}" fill="{of}" stroke="{os_}" stroke-width="{NODE_W.get(ok,1.2)}"/>')
                n=len(lines)
                for i,l in enumerate(lines): o.append(f'<text x="{x+w/2}" y="{y+h/2+(i-(n-1)/2)*size*1.25+size*0.35}" fill="{INK}" font-size="{size}" font-weight="700" font-family="{FONT}" text-anchor="middle">{e(l)}</text>')
            elif k=='line':
                _,pts,c,dash,arrow,wd=op
                d='M '+' L '.join(f'{x},{y}' for x,y in pts)
                o.append(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{wd}" {"stroke-dasharray=\"5,4\"" if dash else ""} {f"marker-end=\"url(#a{c[1:]})\"" if arrow else ""}/>')
            elif k=='label':
                _,x,y,t,c,size,anchor,mask,bold=op
                w_=tw(t,size)+8; lx={'middle':x-w_/2,'start':x-4,'end':x-w_+4}[anchor]
                if mask: o.append(f'<rect x="{lx}" y="{y-size}" width="{w_}" height="{size*1.35}" fill="{WHITE}"/>')
                o.append(f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" {"font-weight=\"700\"" if bold else ""} font-family="{FONT}" text-anchor="{anchor}">{e(t)}</text>')
            elif k=='dot':
                _,x,y,r=op; o.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{INK}"/>')
            elif k=='frame':
                _,x,y,w,h,tab=op
                o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="none" stroke="{INK}" stroke-opacity="0.45" stroke-width="1"/>')
                o.append(f'<rect x="{x}" y="{y}" width="40" height="18" fill="{INK}" fill-opacity="0.08"/><text x="{x+20}" y="{y+13}" fill="{INK}" font-size="11" font-weight="700" font-family="{FONT}" text-anchor="middle">{e(tab)}</text>')
            elif k=='bar':
                _,x,y,w,h,t=op
                o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{EXT_T}" stroke="{SOFT}" stroke-width="0.8"/><text x="{x+w/2}" y="{y+h/2+4}" fill="{INK}" font-size="12" font-family="{FONT}" text-anchor="middle">{e(t)}</text>')
        o.append('</svg>'); return '\n'.join(o)
    # ---------- PPTX ----------
    def pptx(s,slide,ox,oy,scale):
        X=lambda v:Emu(int(ox+v*scale)); P=lambda u:Pt(u*scale/12700)
        sh=slide.shapes
        def txt(shape,lines,color=INK,size=13,bold=True,align=PP_ALIGN.CENTER,anchor=MSO_ANCHOR.MIDDLE,subs=None):
            tf=shape.text_frame; tf.word_wrap=True; tf.vertical_anchor=anchor
            for m in ('margin_left','margin_right','margin_top','margin_bottom'): setattr(tf,m,Emu(0))
            items=[(l,color,size,bold) for l in lines]+([(sub,MUTED,size-3,False) for sub in subs] if subs else [])
            for i,(l,c,sz,b) in enumerate(items):
                p=tf.paragraphs[0] if i==0 else tf.add_paragraph(); p.alignment=align
                r=p.add_run(); r.text=l; f=r.font; f.name=FONT; f.size=P(sz); f.bold=b; f.color.rgb=rgb(c)
                rPr=r._r.get_or_add_rPr(); ea=etree.SubElement(rPr,qn('a:ea')); ea.set('typeface',FONT)
        def box(kind,x,y,w,h,fill,stroke,sw=1.2,dash=False,adj=None):
            shp=sh.add_shape(kind,X(x),Emu(int(oy+y*scale)),Emu(int(w*scale)),Emu(int(h*scale)))
            if adj is not None: shp.adjustments[0]=adj
            if fill is None: shp.fill.background()
            else: shp.fill.solid(); shp.fill.fore_color.rgb=rgb(fill)
            if stroke is None: shp.line.fill.background()
            else:
                shp.line.color.rgb=rgb(stroke); shp.line.width=P(sw)
                if dash: shp.line.dash_style=MSO_LINE.DASH
            shp.shadow.inherit=False
            return shp
        Y=lambda v:Emu(int(oy+v*scale))
        def arrowize(ln_shape):
            ln=ln_shape.line._get_or_add_ln(); te=etree.SubElement(ln,qn('a:tailEnd')); te.set('type','triangle'); te.set('w','med'); te.set('len','med')
        def tw(t,size): return sum(size*(1.0 if ord(ch)>0x1100 else 0.58) for ch in t)
        for op in s.ops:
            k=op[0]
            if k=='zone':
                x,y,w,h,l=op[1:6]; zf,zs=zone_col(op)
                box(MSO_SHAPE.ROUNDED_RECTANGLE,x,y,w,h,zf,zs,1,adj=0.03)
                if l:
                    lw=tw(l,11)+14; t=box(MSO_SHAPE.RECTANGLE,x+w/2-lw/2,y-8,lw,16,WHITE,None); txt(t,[l],SOFT,11,False)
            elif k=='node':
                _,x,y,w,h,t,sub,tag,kind,size=op
                fill,st=node_col(kind)
                b=box(MSO_SHAPE.ROUNDED_RECTANGLE,x,y,w,h,fill,st,NODE_W.get(kind,1.2),adj=0.12); txt(b,[t],INK,size,True,subs=[sub] if sub else None)
                if tag:
                    tc=ACC if kind=='accent' else SOFT; lw=tw(tag,9)+10
                    c=box(MSO_SHAPE.ROUNDED_RECTANGLE,x+6,y+6,lw,14,None,tc,0.8,adj=0.15); txt(c,[tag],tc,9,False)
            elif k=='diamond':
                _,cx,cy,w,h,lines,size=op
                b=box(MSO_SHAPE.DIAMOND,cx-w/2,cy-h/2,w,h,*SHAPE_COL['diamond']); txt(b,lines,INK,size,True)
            elif k=='oval':
                x,y,w,h,lines,size=op[1:7]; ok=op[7] if len(op)>7 else ''
                of,os_=NODE_COL['accent'] if ok=='accent' else SHAPE_COL['oval']
                b=box(MSO_SHAPE.ROUNDED_RECTANGLE,x,y,w,h,of,os_,NODE_W.get(ok,1.2),adj=0.5); txt(b,lines,INK,size,True)
            elif k=='line':
                _,pts,c,dash,arrow,wd=op
                if len(pts)==2:
                    (x1,y1),(x2,y2)=pts; ln=sh.add_connector(MSO_CONNECTOR.STRAIGHT,X(x1),Y(y1),X(x2),Y(y2))
                else:
                    fb=sh.build_freeform(X(pts[0][0]),Y(pts[0][1]),scale=1.0)
                    fb.add_line_segments([(X(px),Y(py)) for px,py in pts[1:]],close=False); ln=fb.convert_to_shape(); ln.fill.background()
                ln.line.color.rgb=rgb(c); ln.line.width=P(wd)
                if dash: ln.line.dash_style=MSO_LINE.DASH
                if arrow: arrowize(ln)
            elif k=='label':
                _,x,y,t,c,size,anchor,mask,bold=op
                w_=tw(t,size)+10; lx={'middle':x-w_/2,'start':x-4,'end':x-w_+4}[anchor]
                b=box(MSO_SHAPE.RECTANGLE,lx,y-size,w_,size*1.35,WHITE if mask else None,None)
                txt(b,[t],c,size,bold,{'middle':PP_ALIGN.CENTER,'start':PP_ALIGN.LEFT,'end':PP_ALIGN.RIGHT}[anchor])
            elif k=='dot':
                _,x,y,r=op; box(MSO_SHAPE.OVAL,x-r,y-r,2*r,2*r,INK,None)
            elif k=='frame':
                _,x,y,w,h,tab=op
                box(MSO_SHAPE.RECTANGLE,x,y,w,h,None,'#7F899C',1)
                t=box(MSO_SHAPE.RECTANGLE,x,y,40,18,'#EBEDF1',None); txt(t,[tab],INK,11,True)
            elif k=='bar':
                _,x,y,w,h,t=op
                b=box(MSO_SHAPE.ROUNDED_RECTANGLE,x,y,w,h,EXT_T,SOFT,0.8,adj=0.2); txt(b,[t],INK,12,False)
