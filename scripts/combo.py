# 구조에서의 위치: combo_diagram.py 가 부른다. 색 · 역할 판단, 그림 요소 목록(D) → SVG, 같은 요소로 고칠 수 있는 pptx(OOXML 직접 작성)를 만든다.
# v0.2-python: main 브랜치 Node 판(src/style.js · draw.js · pptx.js)을 옮겨 같은 결과를 낸다. python-pptx 없이 표준 라이브러리만 쓴다.
# 색 · 상자 스타일은 diagram-design(MIT, Cathryn Lavery)을 참고했다.
import re, math, zipfile, io
import fontmeasure as _fm

INK='#00143A'; MUTED='#4f5d75'; SOFT='#5a6580'; ACC='#C2410C'; LINK='#2e5aa8'
ACC_T='#F9ECE7'; EXT_T='#ECEEF1'; ZONE_F='#FAFAFB'; ZONE_S='#DADDE3'; WHITE='#FFFFFF'; GRID='#9AA3B2'
NODE_COL={'accent':(ACC_T,ACC),'ext':(EXT_T,SOFT),'user':('#DCE7F8','#2E5AA8'),'svc':(WHITE,INK),'store':('#E7F4EC','#2F7D4F'),'ai':('#F0EBFA','#6B4FA8')}
ZONE_TONES=[('#F3F7FD','#C9D8F0'),('#F2F9F4','#C4E2CF'),('#F6F3FC','#D6CCEE'),('#FDF8EE','#EED9AE')]
NODE_W={'user':2.2,'accent':2.2}
DIAMOND={'plain':(WHITE,INK),'rich':('#FFF6E0','#B7791F')}
def node_col(k): return NODE_COL.get(k,(WHITE,INK))
def zone_col(t): return (ZONE_F,ZONE_S) if t is None else ZONE_TONES[t%len(ZONE_TONES)]

# 글꼴: 기본은 받은 PC 의 기본 글꼴(fontmeasure.py). 상자 크기는 그 글꼴 파일에서 읽은 글자 폭으로 정한다
FONT='sans-serif'; _F=None
def setup_font(name=None, file=None):
    global FONT,_F
    _F=_fm.resolve(name,file); FONT=_F['name']; return _F
def cw(ch): return _F['cw'](ch) if _F else _fm.est(ch)
def tw(t,size): return sum(size*cw(ch) for ch in (t or ''))

# 사람이 아닌 액터 · 저장소 · 모델을 이름 낱말로 가린다(한국어 · 영어). 낱말 경계는 Node 판과 같게 ASCII 기준
_A=re.I|re.A
NONHUMAN=re.compile(r'api|타이머|시각|서비스|정보|\bai\b|mcp|서버|시스템|bot|github|actions|cron|외부|앱|지도|service|server|system|\bapp\b|timer|clock|schedul|external|gateway|webhook|worker|\bjob\b|batch|cloud|sensor|device|platform|engine|portal|third.?party|\bmap\b|\bsdk\b|backend|frontend|browser|client|robot',_A)
STORE=re.compile(r'\bdb\b|database|버킷|bucket|저장|storage|\bstore\b|\bs3\b|mariadb|mysql|postgres|redis|sqlite|mongo|기록|이력|\blogs?\b|history|archive|cache|warehouse|jsonl|파일|\bfiles?\b|\btable\b|ledger',_A)
AI=re.compile(r'모델|model|\bai\b|onnx|llm|학습|\bml\b|training|inference|predict|neural|gpt|claude',_A)
def is_human(p): return not NONHUMAN.search((p.get('name') or '')+' '+(p.get('sub') or ''))
def role_kind(p,rich):
    # 색 보강: 사람=파랑 · 외부=회색, 강조=주황, 저장소=초록, 모델 · AI=보라, 나머지 시스템=흰색
    k=p.get('kind') or ''
    if k=='actor': return 'user' if rich and is_human(p) else 'ext'
    if p.get('accent'): return 'accent'
    if not rich: return ''
    if k in ('database','collections','queue'): return 'store'
    t=((p.get('name') or '')+' '+(p.get('sub') or '')).lower()
    if AI.search(t): return 'ai'
    if STORE.search(t): return 'store'
    return 'svc'
def color_of(h,dflt):
    # .puml 의 #RRGGBB 를 세 가지 선 색으로: 붉은 계열=강조(주황), 푸른 계열=파랑, 그 밖=회색
    if not h: return dflt
    h=h.lower().lstrip('#')
    try: r,g,b=int(h[0:2],16),int(h[2:4],16),int(h[4:6],16)
    except ValueError: return dflt
    if r>g and r>b: return ACC
    if b>r: return LINK
    return MUTED

# 숫자를 JavaScript 와 같게 적는다(Node 판과 SVG 를 글자 단위로 비교하려고)
def jround(v): return math.floor(v+0.5)
def js(v):
    v=float(v); return str(int(v)) if v.is_integer() else repr(v)
def f2(v): return js(jround(v*100)/100)
def esc(s): return str(s).replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace('"','&quot;')

# 연결점: 0 위 · 1 왼쪽 · 2 아래 · 3 오른쪽 (PowerPoint 사각형 · 마름모의 연결점 순서)
def site(b,i): return [(b['x']+b['w']/2,b['y']),(b['x'],b['y']+b['h']/2),(b['x']+b['w']/2,b['y']+b['h']),(b['x']+b['w'],b['y']+b['h']/2)][i]
def conn_points(S,E,orient,typ,n=12,adj=None):
    # 연결선 모양을 점 목록으로(겹침 검사 · 글 위치 · SVG 용). orient: 'h' 가로로 나가는 선, 'v' 세로로 나가는 선
    if typ=='straight': return [S,E]
    sw=(lambda p:(p[0],p[1])) if orient=='h' else (lambda p:(p[1],p[0]))
    (sx,sy),(ex,ey)=sw(S),sw(E); mx=(sx+ex)/2; my=(sy+ey)/2; h=ey-sy
    if typ=='bent':
        bx=sx+(ex-sx)*(0.5 if adj is None else adj); pts=[(sx,sy),(bx,sy),(bx,ey),(ex,ey)]
    elif typ=='elbow': pts=[(sx,sy),(ex,sy),(ex,ey)]
    else:
        x1=(sx+mx)/2; x3=(ex+mx)/2
        def cub(p0,p1,p2,p3):
            o=[]
            for k in range(n):
                t=(k+1)/n; a=(1-t)**3; b=3*(1-t)**2*t; c=3*(1-t)*t*t; d=t**3
                o.append((a*p0[0]+b*p1[0]+c*p2[0]+d*p3[0],a*p0[1]+b*p1[1]+c*p2[1]+d*p3[1]))
            return o
        pts=[(sx,sy)]+cub((sx,sy),(x1,sy),(mx,sy+h/4),(mx,my))+cub((mx,my),(mx,sy+3*h/4),(x3,ey),(ex,ey))
    return [sw(p) for p in pts]

class D:
    # 그림 요소 목록. 좌표는 px, SVG 와 pptx 가 같은 목록을 그린다
    def __init__(s,w,h,rich): s.w=w; s.h=h; s.rich=rich; s.ops=[]; s.routes=0; s.dot=''
    def zone(s,x,y,w,h,label,tone): s.ops.append(dict(k='zone',x=x,y=y,w=w,h=h,label=label,tone=tone))
    def node(s,id,x,y,w,h,title,sub='',tag='',kind='',size=15): s.ops.append(dict(k='node',id=id,x=x,y=y,w=w,h=h,title=title,sub=sub,tag=tag,kind=kind,size=size))
    def diamond(s,id,cx,cy,w,h,lines,size=13): s.ops.append(dict(k='diamond',id=id,x=cx-w/2,y=cy-h/2,w=w,h=h,lines=lines,size=size))
    def oval(s,id,x,y,w,h,lines,size=13,kind=''): s.ops.append(dict(k='oval',id=id,x=x,y=y,w=w,h=h,lines=lines,size=size,kind=kind))
    def line(s,pts,color=MUTED,dash=False,arrow=True,width=1.3,conn=None): s.ops.append(dict(k='line',pts=pts,color=color,dash=bool(dash),arrow=arrow,width=width or 1.3,conn=conn))
    def label(s,x,y,t,color=MUTED,size=11,anchor='middle',mask=True,bold=False): s.ops.append(dict(k='label',x=x,y=y,t=t,color=color,size=size,anchor=anchor,mask=mask,bold=bold))
    def frame(s,x,y,w,h,tab): s.ops.append(dict(k='frame',x=x,y=y,w=w,h=h,tab=tab))
    def bar(s,x,y,w,h,t): s.ops.append(dict(k='bar',x=x,y=y,w=w,h=h,t=t))
    def svg(s,font):
        F=esc(font)
        o=['<svg viewBox="0 0 '+f2(s.w)+' '+f2(s.h)+'" xmlns="http://www.w3.org/2000/svg">',
           '<defs>'+''.join('<marker id="a'+c[1:]+'" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="'+c+'"/></marker>' for c in (MUTED,ACC,LINK,INK))+'</defs>',
           '<rect width="100%" height="100%" fill="'+WHITE+'"/>']
        def T(x,y,t,fill,size,extra=''): return '<text x="'+f2(x)+'" y="'+f2(y)+'" fill="'+fill+'" font-size="'+js(size)+'" font-family="'+F+'" '+extra+'>'+esc(t)+'</text>'
        def R(x,y,w,h): return '<rect x="'+f2(x)+'" y="'+f2(y)+'" width="'+f2(w)+'" height="'+f2(h)+'"'
        dia=DIAMOND['rich' if s.rich else 'plain']
        for op in s.ops:
            k=op['k']; x,y,w,h=op.get('x'),op.get('y'),op.get('w'),op.get('h')
            if k=='zone':
                zf,zs=zone_col(op['tone']); o.append(R(x,y,w,h)+' rx="8" fill="'+zf+'" stroke="'+zs+'" stroke-width="1"/>')
            elif k=='node':
                fill,st=node_col(op['kind'])
                o.append(R(x,y,w,h)+' rx="6" fill="'+fill+'" stroke="'+st+'" stroke-width="'+js(NODE_W.get(op['kind'],1.2))+'"/>')
                if op['tag']:
                    tc=ACC if op['kind']=='accent' else SOFT; lw=tw(op['tag'],9)+10
                    o.append(R(x+6,y+6,lw,14)+' rx="2" fill="none" stroke="'+tc+'" stroke-width="0.8"/>'+T(x+6+lw/2,y+17,op['tag'],tc,9,'text-anchor="middle"'))
                cy=y+h/2+(-2 if op['sub'] else op['size']*0.35)
                o.append(T(x+w/2,cy,op['title'],INK,op['size'],'font-weight="700" text-anchor="middle"'))
                if op['sub']: o.append(T(x+w/2,y+h/2+op['size']*0.9+2,op['sub'],MUTED,op['size']-3,'text-anchor="middle"'))
            elif k in ('diamond','oval'):
                if k=='diamond': o.append('<polygon points="'+' '.join(f2(px)+','+f2(py) for px,py in ((x+w/2,y),(x+w,y+h/2),(x+w/2,y+h),(x,y+h/2)))+'" fill="'+dia[0]+'" stroke="'+dia[1]+'" stroke-width="1.2"/>')
                else:
                    of,os_=node_col('accent') if op['kind']=='accent' else (WHITE,INK)
                    o.append(R(x,y,w,h)+' rx="'+f2(h/2)+'" fill="'+of+'" stroke="'+os_+'" stroke-width="'+js(NODE_W.get(op['kind'],1.2))+'"/>')
                n=len(op['lines'])
                for i,l in enumerate(op['lines']): o.append(T(x+w/2,y+h/2+(i-(n-1)/2)*op['size']*1.25+op['size']*0.35,l,INK,op['size'],'font-weight="700" text-anchor="middle"'))
            elif k=='line':
                c=op['conn']; p=conn_points(c['S'],c['E'],c['orient'],c['type'],12,c.get('adj')) if c else op['pts']
                d='M '+' L '.join(f2(a)+','+f2(b) for a,b in p)
                o.append('<path d="'+d+'" fill="none" stroke="'+op['color']+'" stroke-width="'+js(op['width'])+'"'+(' stroke-dasharray="5,4"' if op['dash'] else '')+(' marker-end="url(#a'+op['color'][1:]+')"' if op['arrow'] else '')+'/>')
            elif k=='label':
                ww=tw(op['t'],op['size'])+8; lx={'middle':op['x']-ww/2,'start':op['x']-4,'end':op['x']-ww+4}[op['anchor']]
                if op['mask']: o.append(R(lx,op['y']-op['size'],ww,op['size']*1.35)+' fill="'+WHITE+'"/>')
                o.append(T(op['x'],op['y'],op['t'],op['color'],op['size'],('font-weight="700" ' if op['bold'] else '')+'text-anchor="'+op['anchor']+'"'))
            elif k=='frame':
                o.append(R(x,y,w,h)+' rx="4" fill="none" stroke="'+INK+'" stroke-opacity="0.45" stroke-width="1"/>')
                o.append(R(x,y,40,18)+' fill="'+INK+'" fill-opacity="0.08"/>'+T(x+20,y+13,op['tab'],INK,11,'font-weight="700" text-anchor="middle"'))
            elif k=='bar':
                o.append(R(x,y,w,h)+' rx="4" fill="'+EXT_T+'" stroke="'+SOFT+'" stroke-width="0.8"/>'+T(x+w/2,y+h/2+4,op['t'],INK,12,'text-anchor="middle"'))
        o.append('</svg>'); return '\n'.join(o)

# ---------------- pptx (OOXML 직접 작성) ----------------
# 상자에 붙는 연결선(stCxn/endCxn), 테마 글꼴(+mn-lt/+mn-ea) → PowerPoint 「디자인 › 글꼴」로 한 번에 바뀜, 상자 글은 normAutofit
HANGUL_P=re.compile('['+chr(0x3131)+'-'+chr(0xD7A3)+']')
NS='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
def E(v): return str(jround(v))
def hx(c): return c.replace('#','').upper()
class Slide:
    def __init__(s): s.id=1; s.sp=[]; s.map={}
    def nid(s): s.id+=1; return s.id
    def run(s,t,o):
        maj=o.get('major')
        return ('<a:r><a:rPr lang="'+('ko-KR' if HANGUL_P.search(t) else 'en-US')+'" sz="'+str(max(100,jround(o['pt']*100)))+'" b="'+('1' if o.get('bold') else '0')+'" dirty="0"><a:solidFill><a:srgbClr val="'+hx(o['color'])+'"/></a:solidFill>'
                '<a:latin typeface="'+('+mj-lt' if maj else '+mn-lt')+'"/><a:ea typeface="'+('+mj-ea' if maj else '+mn-ea')+'"/></a:rPr><a:t>'+esc(t)+'</a:t></a:r>')
    def body(s,paras,o):
        al={'middle':'ctr','start':'l','end':'r'}[o.get('align') or 'middle']
        return ('<p:txBody><a:bodyPr wrap="'+('none' if o.get('nowrap') else 'square')+'" lIns="0" tIns="0" rIns="0" bIns="0" anchor="'+(o.get('anchor') or 'ctr')+'" rtlCol="0">'+('<a:noAutofit/>' if o.get('fit') is False else '<a:normAutofit/>')+'</a:bodyPr><a:lstStyle/>'
                +(''.join('<a:p><a:pPr algn="'+al+'"/>'+s.run(p['t'],p)+'</a:p>' for p in paras) if paras else '<a:p/>')+'</p:txBody>')
    def shape(s,geom,x0,y0,w,h,id=None,name=None,adj=None,fill=None,line=None,lw=0,dash=False,paras=None,text=None):
        i=s.nid()
        if id is not None: s.map[id]=i
        fl='<a:solidFill><a:srgbClr val="'+hx(fill)+'"/></a:solidFill>' if fill else '<a:noFill/>'
        ln=('<a:ln w="'+E(lw)+'"><a:solidFill><a:srgbClr val="'+hx(line)+'"/></a:solidFill>'+('<a:prstDash val="dash"/>' if dash else '')+'</a:ln>') if line else '<a:ln><a:noFill/></a:ln>'
        s.sp.append('<p:sp><p:nvSpPr><p:cNvPr id="'+str(i)+'" name="'+esc(name or 'Shape %d'%i)+'"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+E(x0)+'" y="'+E(y0)+'"/><a:ext cx="'+E(max(w,1))+'" cy="'+E(max(h,1))+'"/></a:xfrm><a:prstGeom prst="'+geom+'"><a:avLst>'
                    +('<a:gd name="adj" fmla="val '+str(jround(adj*100000))+'"/>' if adj is not None else '')+'</a:avLst></a:prstGeom>'+fl+ln+'</p:spPr>'+s.body(paras or [],text or {})+'</p:sp>')
        return i
    def ln(s,line,lw,dash,arrow):
        return '<a:ln w="'+E(lw)+'"><a:solidFill><a:srgbClr val="'+hx(line)+'"/></a:solidFill>'+('<a:prstDash val="dash"/>' if dash else '')+('<a:tailEnd type="triangle" w="med" len="med"/>' if arrow else '')+'</a:ln>'
    def freeform(s,pts,line,lw,dash,arrow):
        i=s.nid(); xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; x0=min(xs); y0=min(ys); w=max(1,max(xs)-x0); h=max(1,max(ys)-y0)
        path=''.join(('<a:lnTo>' if k else '<a:moveTo>')+'<a:pt x="'+E(p[0]-x0)+'" y="'+E(p[1]-y0)+'"/>'+('</a:lnTo>' if k else '</a:moveTo>') for k,p in enumerate(pts))
        s.sp.append('<p:sp><p:nvSpPr><p:cNvPr id="'+str(i)+'" name="Line '+str(i)+'"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+E(x0)+'" y="'+E(y0)+'"/><a:ext cx="'+E(w)+'" cy="'+E(h)+'"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="'+E(w)+'" h="'+E(h)+'" fill="none">'+path+'</a:path></a:pathLst></a:custGeom><a:noFill/>'+s.ln(line,lw,dash,arrow)+'</p:spPr></p:sp>')
    def connector(s,S,E_,orient,type,line,lw,dash,arrow,a=None,b=None,sa=None,sb=None,adj=None,**_):
        # 세로로 꺾이는 연결선 = 가로 모양을 90도 돌린 것. 뒤집기는 선의 시작 · 끝이 S · E 에 오게 고른다
        i=s.nid(); dx=E_[0]-S[0]; dy=E_[1]-S[1]; cx=(S[0]+E_[0])/2; cy=(S[1]+E_[1])/2; rot=0
        if orient=='h' or type=='straight': w=abs(dx); h=abs(dy); fH=dx<0; fV=dy<0
        else: rot=5400000; w=abs(dy); h=abs(dx); fH=dy<0; fV=dx>0
        prst={'straight':'straightConnector1','elbow':'bentConnector2','bent':'bentConnector3','curved':'curvedConnector3'}[type]
        av='<a:gd name="adj1" fmla="val '+str(jround(adj*100000))+'"/>' if type=='bent' and adj is not None and abs(adj-0.5)>0.001 else ''
        st='<a:stCxn id="'+str(s.map[a])+'" idx="'+str(sa)+'"/>' if a is not None and a in s.map else ''
        en='<a:endCxn id="'+str(s.map[b])+'" idx="'+str(sb)+'"/>' if b is not None and b in s.map else ''
        s.sp.append('<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="'+str(i)+'" name="Connector '+str(i)+'"/><p:cNvCxnSpPr>'+st+en+'</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm'+(' rot="%d"'%rot if rot else '')+(' flipH="1"' if fH else '')+(' flipV="1"' if fV else '')+'><a:off x="'+E(cx-w/2)+'" y="'+E(cy-h/2)+'"/><a:ext cx="'+E(w)+'" cy="'+E(h)+'"/></a:xfrm><a:prstGeom prst="'+prst+'"><a:avLst>'+av+'</a:avLst></a:prstGeom><a:noFill/>'+s.ln(line,lw,dash,arrow)+'</p:spPr></p:cxnSp>')
    def xml(s):
        return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld '+NS+'><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'+''.join(s.sp)+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'

def draw_slide(s,d,ox,oy,sc):
    # 쌓는 순서: 구역 · 틀, 붙지 않는 선, 연결선, 상자, 글 · 꼬리표. 연결선이 상자 번호를 쓰므로 상자 번호를 먼저 정한다
    X=lambda v:ox+v*sc; Y=lambda v:oy+v*sc; L=lambda v:v*sc; PT=lambda px:px*sc/12700
    dia=DIAMOND['rich' if d.rich else 'plain']
    back=[];lines=[];conns=[];boxes=[];fronts=[]
    for op in d.ops:
        k=op['k']
        if k=='zone':
            f,st=zone_col(op['tone']); back.append(lambda op=op,f=f,st=st: s.shape('roundRect',X(op['x']),Y(op['y']),L(op['w']),L(op['h']),name='Zone',adj=0.03,fill=f,line=st,lw=L(1)))
        elif k=='frame':
            back.append(lambda op=op: s.shape('rect',X(op['x']),Y(op['y']),L(op['w']),L(op['h']),name='Frame',line='#7F899C',lw=L(1)))
            fronts.append(lambda op=op: s.shape('rect',X(op['x']),Y(op['y']),L(40),L(18),name='Frame tab',fill='#EBEDF1',paras=[dict(t=op['tab'],pt=PT(11),bold=True,color=INK)],text=dict(fit=False)))
        elif k=='node':
            f,st=node_col(op['kind'])
            paras=[dict(t=op['title'],pt=PT(op['size']),bold=True,color=INK)]+([dict(t=op['sub'],pt=PT(op['size']-3),color=MUTED)] if op['sub'] else [])
            boxes.append(lambda op=op,f=f,st=st,paras=paras: s.shape('roundRect',X(op['x']),Y(op['y']),L(op['w']),L(op['h']),id=op['id'],name=op['title'],adj=0.12,fill=f,line=st,lw=L(NODE_W.get(op['kind'],1.2)),paras=paras))
            if op['tag']:
                tc=ACC if op['kind']=='accent' else SOFT; lw=tw(op['tag'],9)+10
                fronts.append(lambda op=op,tc=tc,lw=lw: s.shape('roundRect',X(op['x']+6),Y(op['y']+6),L(lw),L(14),name='Tag',adj=0.15,line=tc,lw=L(0.8),paras=[dict(t=op['tag'],pt=PT(9),color=tc)],text=dict(fit=False,nowrap=True)))
        elif k in ('diamond','oval'):
            f,st=dia if k=='diamond' else (node_col('accent') if op['kind']=='accent' else (WHITE,INK))
            boxes.append(lambda op=op,f=f,st=st,k=k: s.shape('diamond' if k=='diamond' else 'roundRect',X(op['x']),Y(op['y']),L(op['w']),L(op['h']),id=op['id'],name=' '.join(op['lines']),adj=0.5 if k=='oval' else None,fill=f,line=st,lw=L(NODE_W.get(op.get('kind'),1.2)),paras=[dict(t=t,pt=PT(op['size']),bold=True,color=INK) for t in op['lines']]))
        elif k=='bar':
            boxes.append(lambda op=op: s.shape('roundRect',X(op['x']),Y(op['y']),L(op['w']),L(op['h']),name='Note',adj=0.2,fill=EXT_T,line=SOFT,lw=L(0.8),paras=[dict(t=op['t'],pt=PT(12),color=INK)]))
        elif k=='line':
            o=dict(line=op['color'],lw=L(op['width']),dash=op['dash'],arrow=op['arrow']); pts=[(X(p[0]),Y(p[1])) for p in op['pts']]
            c=op['conn']
            if c: conns.append(lambda c=c,o=o: s.connector(**dict(c,S=(X(c['S'][0]),Y(c['S'][1])),E_=(X(c['E'][0]),Y(c['E'][1])),**o)))
            elif len(pts)==2: lines.append(lambda pts=pts,o=o: s.connector(S=pts[0],E_=pts[1],orient='h',type='straight',**o))
            else: lines.append(lambda pts=pts,o=o: s.freeform(pts,**o))
        elif k=='label':
            ww=tw(op['t'],op['size'])+10; lx={'middle':op['x']-ww/2,'start':op['x']-4,'end':op['x']-ww+4}[op['anchor']]
            fronts.append(lambda op=op,ww=ww,lx=lx: s.shape('rect',X(lx),Y(op['y']-op['size']),L(ww),L(op['size']*1.35),name='Label',fill=WHITE if op['mask'] else None,paras=[dict(t=op['t'],pt=PT(op['size']),bold=op['bold'],color=op['color'])],text=dict(align=op['anchor'],fit=False,nowrap=True)))
    for f in back: f()
    for f in lines: f()
    at=len(s.sp)
    for f in boxes: f()
    box_xml=s.sp[at:]; del s.sp[at:]
    for f in conns: f()
    s.sp+=box_xml
    for f in fronts: f()

def theme(font):
    F=esc(font)
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="combo-diagram"><a:themeElements><a:clrScheme name="combo"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="00143A"/></a:dk2><a:lt2><a:srgbClr val="ECEEF1"/></a:lt2><a:accent1><a:srgbClr val="2E5AA8"/></a:accent1><a:accent2><a:srgbClr val="C2410C"/></a:accent2><a:accent3><a:srgbClr val="2F7D4F"/></a:accent3><a:accent4><a:srgbClr val="6B4FA8"/></a:accent4><a:accent5><a:srgbClr val="B7791F"/></a:accent5><a:accent6><a:srgbClr val="5A6580"/></a:accent6><a:hlink><a:srgbClr val="2E5AA8"/></a:hlink><a:folHlink><a:srgbClr val="6B4FA8"/></a:folHlink></a:clrScheme>' +
  '<a:fontScheme name="combo"><a:majorFont><a:latin typeface="'+F+'"/><a:ea typeface="'+F+'"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="'+F+'"/><a:ea typeface="'+F+'"/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
  '<a:fmtScheme name="combo"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>')
TREE='<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree>'
OD='officeDocument/2006/relationships/'
XH='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
def rels(lst): return XH+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+''.join('<Relationship Id="'+i+'" Type="http://schemas.openxmlformats.org/'+t+'" Target="'+g+'"/>' for i,t,g in lst)+'</Relationships>'
def grow_pt(d,min_pt):
    # grow 배율(pt/px): 슬라이드 칸에 맞춘 배율과 min_pt 중 큰 값. PowerPoint 슬라이드 최대 56 in 를 넘지 않게 자른다
    fit=min(885/d.w,432/d.h); g=max(fit,min_pt)
    return min(g,(55*72-72)/d.w,(55*72-108)/d.h)
def build_pptx(items,font,header='',size='fit',min_pt=1.0):
    # items: [(title, d)] → (pptx 바이트, (슬라이드 폭, 높이 in))
    IN=914400; PTE=12700; SW=13.333; SH=7.5
    if size=='grow':
        scales=[grow_pt(d,min_pt) for _,d in items]
        SW=max([13.333]+[d.w*g/72+1.0 for (_,d),g in zip(items,scales)]); SH=max([7.5]+[d.h*g/72+1.5 for (_,d),g in zip(items,scales)])
    else: scales=[min(885/d.w,432/d.h) for _,d in items]
    files={}
    for i,(title,d) in enumerate(items):
        s=Slide(); sc=scales[i]*PTE; aw=(SW-1.0)*IN; ah=(SH-1.5)*IN
        def tb(x0,y0,w,h,t,pt,bold,color,align,major=False): s.shape('rect',x0,y0,w,h,name='TextBox',paras=[dict(t=t,pt=pt,bold=bold,color=color,major=major)],text=dict(align=align,anchor='t',fit=False))
        if header: tb(0.5*IN,0.22*IN,(SW-1.3)*IN,0.3*IN,header,11,False,MUTED,'start')
        if title: tb(0.5*IN,0.45*IN,(SW-1.0)*IN,0.6*IN,title,24,True,INK,'start',True)
        draw_slide(s,d,0.5*IN+(aw-d.w*sc)/2,1.2*IN+(ah-d.h*sc)/2,sc)
        tb((SW-1.13)*IN,(SH-0.45)*IN,0.9*IN,0.35*IN,str(i+1),11,False,MUTED,'end')
        files['ppt/slides/slide%d.xml'%(i+1)]=s.xml()
        files['ppt/slides/_rels/slide%d.xml.rels'%(i+1)]=rels([('rId1',OD+'slideLayout','../slideLayouts/slideLayout1.xml')])
    n=len(items); ct=lambda t:'application/vnd.openxmlformats-officedocument.'+t+'+xml'
    ov=[('/ppt/presentation.xml',ct('presentationml.presentation.main')),('/ppt/slideMasters/slideMaster1.xml',ct('presentationml.slideMaster')),('/ppt/slideLayouts/slideLayout1.xml',ct('presentationml.slideLayout')),('/ppt/theme/theme1.xml',ct('theme')),('/docProps/core.xml','application/vnd.openxmlformats-package.core-properties+xml'),('/docProps/app.xml',ct('extended-properties'))]+[('/ppt/slides/slide%d.xml'%(i+1),ct('presentationml.slide')) for i in range(n)]
    out={'[Content_Types].xml':XH+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+''.join('<Override PartName="'+p+'" ContentType="'+c+'"/>' for p,c in ov)+'</Types>'}
    out['_rels/.rels']=rels([('rId1',OD+'officeDocument','ppt/presentation.xml'),('rId2','package/2006/relationships/metadata/core-properties','docProps/core.xml'),('rId3',OD+'extended-properties','docProps/app.xml')])
    out['docProps/core.xml']=XH+'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>combo-diagram</dc:title></cp:coreProperties>'
    out['docProps/app.xml']=XH+'<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>combo-diagram</Application><Slides>%d</Slides></Properties>'%n
    out['ppt/presentation.xml']=XH+'<p:presentation '+NS+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+''.join('<p:sldId id="%d" r:id="rId%d"/>'%(256+i,i+3) for i in range(n))+'</p:sldIdLst><p:sldSz cx="'+E(SW*IN)+'" cy="'+E(SH*IN)+'"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'
    out['ppt/_rels/presentation.xml.rels']=rels([('rId1',OD+'slideMaster','slideMasters/slideMaster1.xml'),('rId2',OD+'theme','theme/theme1.xml')]+[('rId%d'%(i+3),OD+'slide','slides/slide%d.xml'%(i+1)) for i in range(n)])
    out['ppt/slideMasters/slideMaster1.xml']=XH+'<p:sldMaster '+NS+'><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>'+TREE+'</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>'
    out['ppt/slideMasters/_rels/slideMaster1.xml.rels']=rels([('rId1',OD+'slideLayout','../slideLayouts/slideLayout1.xml'),('rId2',OD+'theme','../theme/theme1.xml')])
    out['ppt/slideLayouts/slideLayout1.xml']=XH+'<p:sldLayout '+NS+' type="blank" preserve="1"><p:cSld name="Blank">'+TREE+'</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'
    out['ppt/slideLayouts/_rels/slideLayout1.xml.rels']=rels([('rId1',OD+'slideMaster','../slideMasters/slideMaster1.xml')])
    out['ppt/theme/theme1.xml']=theme(font)
    out.update(files)
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
        for k,v in out.items(): z.writestr(k,v.encode('utf8'))
    return buf.getvalue(),(SW,SH)
