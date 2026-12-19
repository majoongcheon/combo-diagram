# 구조에서의 위치: combo-diagram Python 판의 생성기(명령줄). PlantUML(.puml) 을 읽어 combo.py 로 SVG · pptx 를, tools/svg2png.js 로 PNG 를 만들고 검사 보고를 출력한다.
# v0.2-python: main 브랜치 Node 판(src/parse.js · layout.js · index.js)을 옮겨 같은 배치 · 같은 검사 보고를 낸다. 배치는 PC 에 설치한 Graphviz dot.
# 실행: python -X utf8 combo_diagram.py <a.puml> [b.puml ...] --out <폴더> [--pptx 파일] [--header 글] [--size fit|grow] [--min-pt N] [--font 이름] [--font-file 경로] [--color rich|plain] [--splines auto|ortho|spline|polyline] [--lines connector|route] [--no-png] [--plantuml]
import sys, os, re, json, math, subprocess, argparse, shutil
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
import combo as cm
from combo import INK, MUTED, SOFT, ACC, LINK, GRID, D, site, conn_points, role_kind, is_human, color_of, tw, jround

CIRC='①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮'
def circ(t):
    m=re.match(r'^(\d+)\.\s*(.*)$',t)
    return CIRC[int(m.group(1))-1]+' '+m.group(2) if m and 0<int(m.group(1))<=15 else t
HANGUL=re.compile('['+chr(0xAC00)+'-'+chr(0xD7A3)+']')

# ---------------- PlantUML 읽기 ----------------
DECL=re.compile(r'^(actor|participant|usecase|rectangle|component|node|database|boundary|control|entity|collections|queue)\s+(?:"([^"]+)"|(\S+))(?:\s+as\s+(\w+))?\s*(#[0-9A-Fa-f]{6}|#\w+)?\s*(\{)?\s*$')
ARROW=re.compile(r'^(\w+)\s*([-.]+)(?:\[(#[0-9A-Fa-f]{6})\])?([-.]*)>\s*(\w+)\s*(?::\s*(.*))?$')
def split_name(s):
    s=s.replace('\\n','\n'); i=s.find('\n')
    return (s.strip(),'') if i<0 else (s[:i].strip(), s[i+1:].strip().replace('\n',' '))
def is_activity(src): return bool(re.search(r'^\s*(start|if\s*\(|:.*;)',src,re.M)) and 'participant' not in src
def new_p(): return {'title':'','parts':{},'order':[],'steps':[],'edges':[],'clusters':[],'lr':False,'seq':False,'unknown':[]}
def parse(src):
    P=new_p(); stack=[]
    for raw in src.splitlines():
        l=raw.strip()
        if not l or l.startswith("'") or l.startswith('skinparam') or l.startswith('@'): continue
        if l.startswith('title '): P['title']=l[6:].strip(); continue
        if l=='left to right direction': P['lr']=True; continue
        m=DECL.match(l)
        if m:
            k,q,bare,alias,col,brace=m.groups(); label=q or bare; alias=alias or bare or q
            if brace and k=='rectangle':
                c={'id':alias,'label':split_name(label)[0],'nodes':[]}; P['clusters'].append(c); stack.append(c); continue
            nm,sub=split_name(label)
            P['parts'][alias]={'kind':k,'name':nm,'sub':sub,'accent':bool(col) and k!='actor'}; P['order'].append(alias)
            if stack: stack[-1]['nodes'].append(alias)
            continue
        if l=='}' and stack: stack.pop(); continue
        m=re.match(r'^(alt|opt|loop|group|par|critical|break)\b\s*(.*)$',l)
        if m: P['steps'].append(('opt' if m.group(1)=='opt' else 'alt', m.group(2).strip() or m.group(1))); continue
        m=re.match(r'^else\b\s*(.*)$',l)
        if m: P['steps'].append(('else',m.group(1).strip())); continue
        if l=='end': P['steps'].append(('end',)); continue
        m=re.match(r'^note\s+over\s+(\w+)\s*(?:,\s*(\w+))?\s*:\s*(.*)$',l)
        if m: P['steps'].append(('note',m.group(1),m.group(2) or m.group(1),m.group(3).strip())); continue
        m=ARROW.match(l)
        if m:
            a,d1,col,d2,b,t=m.groups(); s_=d1+d2
            # 순서 그림은 -- 가 응답(점선), 유스케이스 · 구성 그림은 . 이 점선
            P['edges'].append({'a':a,'b':b,'t':(t or '').strip(),'dash_seq':('--' in s_) or ('.' in s_),'dash_graph':'.' in s_,'col':col})
            P['steps'].append(('msg',len(P['edges'])-1)); continue
        P['unknown'].append(l)
    P['seq']=any(p['kind']=='participant' for p in P['parts'].values()) or any(s[0] in ('alt','opt','else') for s in P['steps'])
    return P
def parse_activity(src,yes):
    # yes: 「else 없는 if」의 이어지는 흐름에 붙일 말(한국어 글이면 「예」, 아니면 "yes")
    P=new_p(); pend=[]; stack=[]; st={'n':0,'first':True}
    def add(kind,name,col=None):
        st['n']+=1; a='n%d'%st['n']
        P['parts'][a]={'kind':kind,'name':name,'sub':'','accent':False,'col':col}; P['order'].append(a)
        for s_,lab in pend: P['edges'].append({'a':s_,'b':a,'t':lab or '','dash_seq':False,'dash_graph':False,'col':None})
        return a
    for raw in src.splitlines():
        l=raw.strip()
        if not l or l.startswith("'") or l.startswith('@') or l.startswith('skinparam') or l=='start': continue
        if l.startswith('title '): P['title']=l[6:].strip(); continue
        if l=='left to right direction': P['lr']=True; continue
        m=re.match(r'^:(.*);\s*(?:<<(#[0-9A-Fa-f]{6})>>)?\s*$',l)
        if m: a=add('start' if st['first'] else 'action',m.group(1).strip(),m.group(2)); st['first']=False; pend=[(a,None)]; continue
        m=re.match(r'^if\s*\((.*)\)\s*then\s*(?:\((.*)\))?\s*$',l)
        if m: a=add('diamond',m.group(1).strip()); stack.append({'d':a,'ends':[],'else':False}); pend=[(a,m.group(2))]; continue
        m=re.match(r'^else\s*(?:\((.*)\))?\s*$',l)
        if m and stack: f=stack[-1]; f['ends']+=pend; f['else']=True; pend=[(f['d'],m.group(1))]; continue
        if l=='endif' and stack:
            f=stack.pop(); pend=f['ends']+pend
            if not f['else']: pend.append((f['d'],yes))
            continue
        if l in ('stop','end','kill','detach'): pend=[]; continue
        P['unknown'].append(l)
    return P

# ---------------- 순서 그림: 글자 길이로 참여자 간격을 정한다 ----------------
def seq_diagram(P,rich):
    ids=list(P['order'])
    for e in P['edges']:
        for x in (e['a'],e['b']):
            if x not in P['parts']: P['parts'][x]={'kind':'participant','name':x,'sub':'','accent':False}; ids.append(x)
    idx={a:i for i,a in enumerate(ids)}
    parts=[]
    for a in ids:
        p=P['parts'][a]
        parts.append((p['name'],p['sub'],('user' if role_kind(p,rich)=='user' else 'actor') if p['kind']=='actor' else ('accent' if p['accent'] else role_kind(p,rich))))
    steps=[]
    for s in P['steps']:
        if s[0]=='msg':
            e=P['edges'][s[1]]; a,b=idx[e['a']],idx[e['b']]
            dflt=LINK if parts[a][2] in ('actor','user') or parts[b][2] in ('actor','user') else MUTED
            c=color_of(e['col'],dflt); t=circ(e['t'])
            steps.append(('s',a,t,c) if a==b else ('m',a,b,t,c,e['dash_seq']))
        elif s[0]=='note': steps.append(('note',idx[s[1]],idx[s[2]],s[3]))
        else: steps.append(s)
    n=len(parts)
    bws=[max(120,max(tw(nm,14),tw(sub,11))+40) for nm,sub,_ in parts]
    gaps=[bws[i]/2+bws[i+1]/2+30 for i in range(n-1)]
    rmar=bws[n-1]/2+20
    for st in steps:
        if st[0]=='m':
            a,bb=sorted((st[1],st[2])); need=tw(st[3],12)+50; have=sum(gaps[a:bb])
            if have<need:
                add=(need-have)/(bb-a)
                for i in range(a,bb): gaps[i]+=add
        elif st[0]=='s':
            i=st[1]; need=54+tw(st[2],12)+30; have=sum(gaps[i:])+rmar
            if have<need:
                k=len(gaps)-i+1; add=(need-have)/k
                for j in range(i,len(gaps)): gaps[j]+=add
                rmar+=add
    px=[bws[0]/2+20]
    for g in gaps: px.append(px[-1]+g)
    W=px[-1]+rmar
    y=72; lay=[]
    for st in steps:
        k=st[0]
        if k=='m': y+=44; lay.append((st,y))
        elif k=='s': y+=36; lay.append((st,y)); y+=22
        elif k in ('alt','opt'): y+=34; lay.append((st,y))
        elif k=='else': y+=32; lay.append((st,y))
        elif k=='end': y+=20; lay.append((('end',),y))
        elif k=='note': y+=40; lay.append((st,y))
    H=y+20+60+12; want=W/2.05
    if H<want:
        f=(want-112)/(H-112); lay=[(st,72+(yy-72)*f) for st,yy in lay]; H=want
    d=D(W,H,rich); top=20; bot=H-60-8
    for i,x in enumerate(px): d.line([(x,76),(x,bot+6)],GRID,dash=True,arrow=False,width=1,conn={'a':'p%dt'%i,'b':'p%db'%i,'sa':2,'sb':0,'S':(x,76),'E':(x,bot+6),'orient':'v','type':'straight','adj':None})
    frames=[]; cur=[]
    for st,yy in lay:
        if st[0] in ('alt','opt'): cur.append({'st':st,'y':yy,'idx':set(),'els':[],'ext':0})
        elif st[0]=='else': cur[-1]['els'].append((st,yy))
        elif st[0]=='end': f=cur.pop(); f['y2']=yy; frames.append(f)
        elif cur:
            if st[0]=='s': ids_={st[1]}; ext=px[st[1]]+54+tw(st[2],12)+12
            elif st[0]=='m': ids_={st[1],st[2]}; ext=(px[st[1]]+px[st[2]])/2+tw(st[3],12)/2+12
            else: ids_={st[1],st[2]}; ext=0
            for f in cur: f['idx']|=ids_; f['ext']=max(f['ext'],ext)
    for f in frames:
        if not f['idx']: continue
        xs=[px[i] for i in f['idx']]
        lo=min(xs)-60; hi=max(max(xs)+60,f['ext'])
        guard=max([tw('['+f['st'][1]+']',11)]+[tw('['+es[1]+']',11) for es,_ in f['els']])
        hi=max(hi,lo+guard+70); lo=max(lo,8); hi=min(hi,W-8)
        d.frame(lo,f['y']-16,hi-lo,f['y2']-f['y']+10,f['st'][0])
        d.label(lo+48,f['y']-3,'['+f['st'][1]+']',INK,11,'start',False,True)
        for es,ey in f['els']:
            d.line([(lo,ey-18),(hi,ey-18)],GRID,dash=True,arrow=False,width=1)
            d.label(lo+8,ey-3,'['+es[1]+']',INK,11,'start',False,True)
    for st,yy in lay:
        if st[0]=='m':
            _,a,bb,t,c,dash=st; x1,x2=px[a],px[bb]; dd=1 if x2>x1 else -1
            d.line([(x1,yy),(x2-dd*2,yy)],c,dash=dash,width=((1.6 if c==ACC else 1.1) if dash else (2.2 if c==ACC else 1.4))); d.label((x1+x2)/2,yy-6,t,c,12)
        elif st[0]=='s':
            _,a,t,c=st; x=px[a]
            d.line([(x,yy),(x+40,yy),(x+40,yy+20),(x+3,yy+20)],c,width=1.4); d.label(x+50,yy+15,t,c,12,'start',True)
        elif st[0]=='note':
            _,a,bb,t=st; lo=min(px[a],px[bb])-60; hi=max(px[a],px[bb])+60; hi=max(hi,lo+tw(t,12)+30)
            d.bar(max(8,lo),yy-14,min(W-8,hi)-max(8,lo),24,t)
    for i,(nm,sub,kind) in enumerate(parts):
        bw=bws[i]; k='ext' if kind=='actor' else kind
        tag='ACTOR' if kind=='actor' and not rich and tw(nm,14)+2*(tw('ACTOR',9)+18)<=bw else ''
        d.node('p%dt'%i,px[i]-bw/2,top,bw,56,nm,sub,tag,k,14); d.node('p%db'%i,px[i]-bw/2,bot+6,bw,48,nm,'',tag,k,13)
    return d

# ---------------- Graphviz 배치 그림(유스케이스 · 구성 · 판정) ----------------
# 선 글 · 구역 이름은 크기를 고정한 빈 표로 Graphviz 에 넘긴다: 글꼴 측정을 Graphviz 에 맡기지 않아 어느 PC 에서나 같은 배치가 나온다
# 선은 PowerPoint 연결선(상자에 붙어 상자를 옮기면 따라옴)으로 그리고, 연결선이 다른 상자를 지나면 Graphviz 경로(붙지 않는 선)로 둔다
def dot_cmd():
    # PC 에 설치된 Graphviz 를 먼저 쓴다(빠름). 없을 때만 Docker plantuml/plantuml 안의 dot 을 쓴다 (2026-12-17 사용자 결정)
    exe=os.environ.get('GRAPHVIZ_DOT') or shutil.which('dot')
    if not exe:
        for p in (os.environ.get('ProgramFiles','C:/Program Files')+'/Graphviz/bin/dot.exe','/opt/homebrew/bin/dot','/usr/local/bin/dot'):
            if os.path.isfile(p): exe=p; break
    if exe: return [exe,'-Tjson']
    if shutil.which('docker'):
        return ['docker','run','--rm','-i','--entrypoint','dot','-v','C:/Windows/Fonts/malgun.ttf:/usr/share/fonts/truetype/malgun.ttf:ro','plantuml/plantuml','-Tjson']
    raise SystemExit('Graphviz dot 을 찾지 못함: winget install --id Graphviz.Graphviz -e --source winget (SKILL.md 준비 절)')
def plantuml_cmd(folder):
    # 설치 없이 푼 PlantUML(정식판 jar + Java 실행 환경)을 먼저 쓰고, 없을 때만 Docker 를 쓴다 (2026-12-17 사용자 결정)
    # Java 없는 native 판은 쓰지 않는다: 1.2026.10 에서 글꼴 이름을 찾다 오류가 나 첫 그림이 깨지고 늘 실패로 끝났다
    home=os.environ.get('PLANTUML_HOME') or os.path.join(os.environ.get('LOCALAPPDATA',''),'Programs','PlantUML')
    jar=os.path.join(home,'plantuml.jar'); java=os.path.join(home,'jre','bin','java.exe')
    if not os.path.isfile(java): java=shutil.which('java')
    if os.path.isfile(jar) and java:
        return [java,'-Djava.awt.headless=true','-jar',jar,'-charset','UTF-8','-tpng',folder]
    if shutil.which('docker'):
        return ['docker','run','--rm','-v',folder.replace('\\','/')+':/w','-v','C:/Windows/Fonts/malgun.ttf:/usr/share/fonts/truetype/malgun.ttf:ro','plantuml/plantuml','-tpng','/w']
    raise SystemExit('PlantUML 을 찾지 못함 (SKILL.md 준비 절)')
def run_dot(dot):
    env=dict(os.environ, MSYS_NO_PATHCONV='1')
    r=subprocess.run(dot_cmd(),input=dot.encode('utf8'),capture_output=True,env=env)
    out=r.stdout.decode('utf8'); i=out.find('{')
    if r.returncode!=0 or i<0: raise SystemExit('dot 실패: '+r.stderr.decode('utf8','replace')[-500:])
    return json.loads(out[i:])
def two_lines(t):
    if tw(t,12)<170: return [t]
    w=t.split(' '); best=None
    for i in range(1,len(w)):
        a=' '.join(w[:i]); b=' '.join(w[i:]); s=max(tw(a,12),tw(b,12))
        if best is None or s<best[0]: best=(s,[a,b])
    return best[1] if best else [t]
def node_size(p):
    if p['kind'] in ('usecase','start'): return tw(p['name'],12)+44, 40
    if p['kind']=='diamond':
        ls=two_lines(p['name']); return max(tw(x,12) for x in ls)*1.5+50, 46+18*len(ls)
    tag=2*(tw('DB',9)+18) if p['kind']=='database' else 36  # DB 꼬리표 자리를 양쪽에 둬 가운데 제목과 겹치지 않게
    return max(110,max(tw(p['name'],13)+tag,tw(p['sub'],10)+36)), (52 if p['sub'] else 44)
def bez(pts,steps=10):
    out=[pts[0]]
    for i in range(0,len(pts)-3,3):
        p0,p1,p2,p3=pts[i:i+4]
        for k in range(1,steps+1):
            t=k/steps; a=(1-t)**3; b=3*(1-t)**2*t; c=3*(1-t)*t*t; e=t**3
            out.append((a*p0[0]+b*p1[0]+c*p2[0]+e*p3[0], a*p0[1]+b*p1[1]+c*p2[1]+e*p3[1]))
    return out
def q(s): return '"'+str(s).replace('\\','\\\\').replace('"','\\"')+'"'
def box(w,h):
    # 크기만 있는 빈 표: Graphviz 가 이만큼 자리를 비워 두고, 글은 우리가 그린다
    return '<<TABLE BORDER="0" CELLBORDER="0" CELLSPACING="0" CELLPADDING="0" FIXEDSIZE="TRUE" WIDTH="%d" HEIGHT="%d"><TR><TD></TD></TR></TABLE>>'%(math.ceil(w),math.ceil(h))
def hit(p,r,m=2): return r['x']+m<p[0]<r['x']+r['w']-m and r['y']+m<p[1]<r['y']+r['h']-m
def path_mid(pts):
    # 선 길이의 가운데 점
    L=[math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]) for i in range(len(pts)-1)]; h=sum(L)/2
    for i,l in enumerate(L):
        if h<=l and l>0: t=h/l; return (pts[i][0]+(pts[i+1][0]-pts[i][0])*t, pts[i][1]+(pts[i+1][1]-pts[i][1])*t)
        h-=l
    return pts[0]
def crosses(pts,rects):
    # 선을 3px 간격으로 잘라 다른 상자 안을 지나는지 본다
    for i in range(len(pts)-1):
        a,b=pts[i],pts[i+1]; n=max(1,math.ceil(math.hypot(b[0]-a[0],b[1]-a[1])/3))
        for k in range(n+1):
            p=(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n)
            if any(hit(p,r) for r in rects): return True
    return False
def side_of(p,r):
    d=[abs(p[1]-r['y']),abs(p[0]-r['x']),abs(p[1]-r['y']-r['h']),abs(p[0]-r['x']-r['w'])]
    return d.index(min(d))
def simplify(pts):
    o=[pts[0]]
    for i in range(1,len(pts)-1):
        a=o[-1]; b=pts[i]; c=pts[i+1]
        if abs((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]))>1 and math.hypot(b[0]-a[0],b[1]-a[1])>0.5: o.append(b)
    o.append(pts[-1]); return o
def connector(A,B,route,splines,others):
    # Graphviz 경로를 따르는 붙는 연결선: ortho 는 같은 꺾임의 곧은 선 · ㄱ자 · ㄹ자, spline 은 마주 보는 연결점 사이 곧은 선
    def try_c(sa,sb,typ,adj=None):
        S=site(A,sa); E=site(B,sb); orient='v' if sa%2==0 else 'h'
        if typ!='straight' and abs(S[0]-E[0] if orient=='v' else S[1]-E[1])<1.5 and sb%2==sa%2: typ='straight'
        pts=conn_points(S,E,orient,typ,12,adj)
        return None if crosses(pts,others) else {'sa':sa,'sb':sb,'S':S,'E':E,'orient':orient,'type':typ,'adj':adj,'pts':pts}
    if splines=='ortho':
        r=simplify(route); sa=side_of(r[0],A); sb=side_of(r[-1],B); c=None
        if sa%2!=sb%2: c=try_c(sa,sb,'elbow')
        elif len(r)>=4:
            S=site(A,sa); E=site(B,sb); k=1 if sa%2==0 else 0; bend=r[1][k]
            c=try_c(sa,sb,'bent',(bend-S[k])/(E[k]-S[k]) if abs(E[k]-S[k])>1 else 0.5)
        else: c=try_c(sa,sb,'bent',0.5)
        if c: return c
        bc0=(B['x']+B['w']/2,B['y']+B['h']/2); ac0=(A['x']+A['w']/2,A['y']+A['h']/2); dn=bc0[1]>ac0[1]; rt=bc0[0]>ac0[0]
        V=(2 if dn else 0, 0 if dn else 2); Hh=(3 if rt else 1, 1 if rt else 3)
        for s1,s2,t in ((V[0],Hh[1],'elbow'),(Hh[0],V[1],'elbow'),(V[0],V[1],'bent'),(Hh[0],Hh[1],'bent')):
            if t=='bent' and (max(B['y']-(A['y']+A['h']),A['y']-(B['y']+B['h'])) if s1%2==0 else max(B['x']-(A['x']+A['w']),A['x']-(B['x']+B['w'])))<8: continue
            if t=='elbow':
                S=site(A,s1); E=site(B,s2)
                if ((E[1]<A['y']+A['h']+8 if dn else E[1]>A['y']-8) if s1%2==0 else (E[0]<A['x']+A['w']+8 if rt else E[0]>A['x']-8)): continue
                if ((S[0]>B['x']-8 if rt else S[0]<B['x']+B['w']+8) if s1%2==0 else (S[1]>B['y']-8 if dn else S[1]<B['y']+B['h']+8)): continue
            c=try_c(s1,s2,t,0.5)
            if c: return c
    ac=(A['x']+A['w']/2,A['y']+A['h']/2); bc=(B['x']+B['w']/2,B['y']+B['h']/2); dx=bc[0]-ac[0]; dy=bc[1]-ac[1]
    vgap=max(B['y']-(A['y']+A['h']),A['y']-(B['y']+B['h'])); hgap=max(B['x']-(A['x']+A['w']),A['x']-(B['x']+B['w']))
    pairs=[]
    if vgap>8: pairs.append((2,0) if dy>0 else (0,2))
    if hgap>8: pairs.append((3,1) if dx>0 else (1,3))
    if vgap/A['h']<hgap/A['w']: pairs.reverse()
    for sa,sb in pairs:
        c=try_c(sa,sb,'straight')
        if c: return c
    return None
def graph_diagram(P,splines,rich,yes='예',lines='connector'):
    for e in P['edges']:
        for x in (e['a'],e['b']):
            if x not in P['parts']: P['parts'][x]={'kind':'rectangle','name':x,'sub':'','accent':False}; P['order'].append(x)
    parts=list(P['parts'].values()); has_d=any(p['kind']=='diamond' for p in parts)
    L=['digraph G {','rankdir=%s;'%('LR' if P['lr'] else 'TB'),'splines=%s; nodesep=%s; ranksep=%s; compound=true;'%(splines,'0.9' if has_d else '0.35','1.3' if any(e['t'] for e in P['edges']) else '0.9'),
       'node [shape=box fixedsize=true label=""]; edge [arrowsize=0.6];']
    def nd(a):
        w,h=node_size(P['parts'][a]); return q(a)+' [width=%.3f height=%.3f];'%(w/72,h/72)
    inc=set()
    for ci,c in enumerate(P['clusters']):
        L.append('subgraph "cluster_%d" { margin=18; label=%s;'%(ci,box(tw(c['label'],11)+14,16) if c['label'] else '""'))
        for a in c['nodes']: L.append(nd(a)); inc.add(a)
        L.append('}')
    for a in P['order']:
        if a not in inc: L.append(nd(a))
    lab=lambda t:t.replace('<<','«').replace('>>','»')
    for i,e in enumerate(P['edges']):
        t=(' '+('xlabel' if splines=='ortho' else 'label')+'='+box(tw(lab(e['t']),10)+8,14)) if e['t'] else ''
        L.append(q(e['a'])+' -> '+q(e['b'])+' [id="e%d"%s];'%(i,t))
    if has_d:
        # 판정 그림: 「아니오」 등 갈래 상자는 판정과 같은 줄(옆)에, 나머지 흐름은 한 줄로 곧게
        side=set()
        for e in P['edges']:
            if P['parts'][e['a']]['kind']=='diamond' and e['t'] and e['t']!=yes: L.append('{rank=same; '+q(e['a'])+'; '+q(e['b'])+';}'); side.add(e['b'])
        for a in P['order']:
            if a not in side: L.append(q(a)+' [group=main];')
    L.append('}')
    g=run_dot('\n'.join(L))
    bb=[float(v) for v in g['bb'].split(',')]; M=24
    X=lambda x:x+M; Y=lambda y:bb[3]-y+M
    d=D(bb[2]+2*M,bb[3]+2*M,rich); d.dot='\n'.join(L); d.routes=0
    zlab=[]; elab=[]; rect={}
    for o in g.get('objects',[]):
        if o['name'].startswith('cluster_') and o.get('bb'):
            x0,y0,x1,y1=[float(v) for v in o['bb'].split(',')]; ci=int(o['name'][8:])
            d.zone(X(x0),Y(y1),x1-x0,y1-y0,'',len(zlab) if rich else None); zlab.append((X(x0)+(x1-x0)/2,Y(y1)+4,P['clusters'][ci]['label']))
        elif o.get('pos'):
            cx,cy=[float(v) for v in o['pos'].split(',')]; w,h=node_size(P['parts'][o['name']]); rect[o['name']]={'x':X(cx)-w/2,'y':Y(cy)-h/2,'w':w,'h':h}
    for e in g.get('edges',[]):
        i=int(e['id'][1:]); E=P['edges'][i]; endp=None; pts=[]
        for tk in e['pos'].split():
            if tk.startswith('e,'): endp=tuple(float(v) for v in tk[2:].split(','))
            elif not tk.startswith('s,'): pts.append(tuple(float(v) for v in tk.split(',')))
        poly=bez(pts)
        if endp: poly.append(endp)
        poly=[(X(x),Y(y)) for x,y in poly]
        st=E['t'].lower()
        if 'include' in st or 'extend' in st: c=ACC; dash=True
        else:
            pa=P['parts'][E['a']]; human=pa['kind']=='actor' and (is_human(pa) if rich else E['a']==P['order'][0])
            c=color_of(E['col'],LINK if human else MUTED); dash=E['dash_graph']
        width=(1.6 if c==ACC else 1.1) if dash else (2.2 if c==ACC else 1.3)
        others=[r for k,r in rect.items() if k!=E['a'] and k!=E['b']]
        cn=None if lines=='route' or E['a']==E['b'] else connector(rect[E['a']],rect[E['b']],poly,splines,others)
        if cn:
            d.line(cn['pts'],c,dash=dash,width=width,conn={k:cn[k] for k in ('sa','sb','S','E','orient','type','adj')}|{'a':E['a'],'b':E['b']}); path=cn['pts']
        else: d.line(poly,c,dash=dash,width=width); d.routes+=1; path=poly
        if E['t']: mx,my=path_mid(path); elab.append((mx,my+4,lab(E['t']),c))
    for a,r in rect.items():
        p=P['parts'][a]; x,y,w,h=r['x'],r['y'],r['w'],r['h']
        if p['kind'] in ('usecase','start'): d.oval(a,x,y,w,h,[p['name']],12,'accent' if p['accent'] else '')
        elif p['kind']=='diamond': d.diamond(a,x+w/2,y+h/2,w,h,two_lines(p['name']),12)
        else:
            cc=color_of(p.get('col'),None) if p.get('col') else None
            k=role_kind(p,rich) if p['kind']=='actor' else 'ext' if (p.get('col') and cc==MUTED) else 'accent' if (p['accent'] or cc==ACC) else (role_kind(p,rich) if p['kind']!='action' else '')
            d.node(a,x,y,w,h,p['name'],p['sub'],'DB' if p['kind']=='database' else '',k,13)
    for zx,zy,zl in zlab:
        if zl: d.label(zx,zy,zl,SOFT,11)
    for lx,ly,lt,lc in elab: d.label(lx,ly,lt,lc,10)
    return d

# ---------------- 검사 보고 ----------------
FILL_MIN=0.55; PT_MIN=7
def checks(d,scale):
    # px 그림의 기하 검사. scale = 슬라이드에서 px 하나의 pt
    out=[]; boxes=[o for o in d.ops if o['k'] in ('node','oval','diamond')]
    min_px=min([o['size']-3 if o['k']=='node' and o['sub'] else (o.get('size') or 99) for o in d.ops]+[o['size'] for o in d.ops if o['k']=='label'])
    if min_px*scale<PT_MIN: out.append('small text: smallest text is %.1f pt on the slide (< %d pt). Split the diagram, change direction, or use --size grow.'%(min_px*scale,PT_MIN))
    for b in boxes:
        lines=[(b['title'],b['size']),(b['sub'],b['size']-3)] if b['k']=='node' else [(l,b['size']) for l in b['lines']]
        room=b['w']*0.62 if b['k']=='diamond' else b['w']-8
        for t,sz in lines:
            if t and tw(t,sz)>room: out.append('text overflow: "%s" is wider than its box.'%t)
        if b.get('tag') and (b['w']-tw(b['title'],b['size']))/2<tw(b['tag'],9)+16: out.append('tag overlap: the "%s" tag touches "%s".'%(b['tag'],b['title']))
    labels=[]
    for o in d.ops:
        if o['k']!='label': continue
        w=tw(o['t'],o['size'])+4; x={'middle':o['x']-w/2,'start':o['x'],'end':o['x']-w}[o['anchor']]
        labels.append({'t':o['t'],'x':x,'y':o['y']-o['size']*0.85,'w':w,'h':o['size']*1.1})
    ov=lambda a,b:a['x']<b['x']+b['w'] and b['x']<a['x']+a['w'] and a['y']<b['y']+b['h'] and b['y']<a['y']+a['h']
    for i in range(len(labels)):
        for j in range(i+1,len(labels)):
            if ov(labels[i],labels[j]): out.append('label overlap: "%s" and "%s".'%(labels[i]['t'],labels[j]['t']))
        for b in boxes:
            if ov(labels[i],{'x':b['x']+2,'y':b['y']+2,'w':b['w']-4,'h':b['h']-4}): out.append('label on a box: "%s" covers "%s".'%(labels[i]['t'],b.get('title') or ' '.join(b['lines'])))
    if d.routes: out.append('%d line(s) kept as free paths (a glued connector would cross another box); they will not follow boxes you move in PowerPoint.'%d.routes)
    return list(dict.fromkeys(out))

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('inputs',nargs='+'); ap.add_argument('--out',required=True); ap.add_argument('--pptx')
    ap.add_argument('--header',default=''); ap.add_argument('--splines',default='auto'); ap.add_argument('--lines',default='connector',choices=['connector','route'])
    ap.add_argument('--font',default=None)  # 글꼴 이름(기본: 이 PC 의 기본 글꼴). 예: --font "Malgun Gothic"
    ap.add_argument('--font-file',default=None)  # 설치하지 않은 글꼴 파일
    ap.add_argument('--color',default='rich',choices=['plain','rich'])  # 색 판이 기본(pptx 에서 색을 바로 고칠 수 있어 구분이 쉬운 쪽이 낫다)
    # 크기: 기본 fit 은 슬라이드 그림 칸에 맞춰 줄인다. grow 는 그림 1px 이 --min-pt 보다 작아지지 않게 하고 모자라는 만큼 슬라이드를 키운다
    ap.add_argument('--size',default='fit',choices=['fit','grow']); ap.add_argument('--min-pt',type=float,default=1.0)
    ap.add_argument('--no-png',action='store_true'); ap.add_argument('--plantuml',action='store_true')  # --plantuml: PlantUML 정식판 대조 그림도 만든다
    a=ap.parse_args(); a.out=os.path.abspath(a.out); os.makedirs(a.out,exist_ok=True); rich=a.color!='plain'
    F=cm.setup_font(a.font,a.font_file)
    made=[]; report=['font: %s (%s)'%(F['name'],F['src'])]; files=[]
    for f in a.inputs:
        src=open(f,encoding='utf8').read(); name=os.path.splitext(os.path.basename(f))[0]
        yes='예' if HANGUL.search(src) else 'yes'
        P=parse_activity(src,yes) if is_activity(src) else parse(src)
        sp=a.splines if a.splines and a.splines!='auto' else ('ortho' if any(p['kind'] in ('usecase','diamond') for p in P['parts'].values()) else 'spline')
        d=seq_diagram(P,rich) if P['seq'] else graph_diagram(P,sp,rich,yes,a.lines)
        svg=d.svg(F['name']); svg_path=os.path.join(a.out,name+'.svg')
        open(svg_path,'w',encoding='utf8',newline='').write(svg); files.append(svg_path)
        # 슬라이드 그림 칸(12.3 x 6.0 in = 885 x 432 pt)을 채우는 비율
        sc=min(885/d.w,432/d.h); fill=(d.w*sc)*(d.h*sc)/(885*432)
        slide_sc=cm.grow_pt(d,a.min_pt) if a.size=='grow' else sc
        warn=checks(d,slide_sc)
        if fill<FILL_MIN and a.size!='grow': warn.insert(0,"low fill %.2f (< %s): the diagram is a wide band or tall column, so text gets small. Try 'left to right direction' (or remove it), or split the diagram."%(fill,FILL_MIN))
        if P['unknown']: warn.append('ignored lines (unsupported syntax): '+', '.join(json.dumps(s,ensure_ascii=False) for s in P['unknown'][:5])+(' ...' if len(P['unknown'])>5 else ''))
        report.append('[%s] %s %dx%dpx, fill %.2f, scale %.2f pt/px%s'%(name,'sequence' if P['seq'] else 'graph',jround(d.w),jround(d.h),fill,slide_sc,'' if warn else ' - OK'))
        report+=['  - '+w for w in warn]
        made.append({'name':name,'title':P['title'] or name,'d':d,'warn':warn})
    if F['missing']: report.append('glyphs missing in %s: %s (widths estimated; PNG uses another installed font for them). Consider --font.'%(F['name'],''.join(sorted(F['missing']))[:20]))
    if not a.no_png:
        # PNG: tools/ 의 resvg(Node) 가 있으면 만든다. 글꼴 이름 · 파일은 환경변수로 넘긴다
        tools=os.path.join(os.path.dirname(HERE),'tools')
        if shutil.which('node') and os.path.isdir(os.path.join(tools,'node_modules','@resvg')):
            env=dict(os.environ,COMBO_FONT=F['name'],COMBO_FONT_FILES=os.pathsep.join(os.path.abspath(p) for p in F['files']))
            subprocess.run(['node',os.path.join(tools,'svg2png.js'),a.out]+[m['name'] for m in made]+(['--grow'] if a.size=='grow' else []),check=False,env=env)
            files+=[os.path.join(a.out,m['name']+'.png') for m in made if os.path.isfile(os.path.join(a.out,m['name']+'.png'))]
        else: report.append('png: skipped (run npm ci in tools/ — see README)')
    if a.plantuml:
        cmp=os.path.join(os.path.abspath(a.out),'plantuml'); os.makedirs(cmp,exist_ok=True)
        for f in a.inputs: shutil.copy(f,cmp)
        env=dict(os.environ,MSYS_NO_PATHCONV='1')
        subprocess.run(plantuml_cmd(cmp),env=dict(env,GRAPHVIZ_DOT=dot_cmd()[0]) if dot_cmd()[0]!='docker' else env)
        report.append('plantuml: '+cmp)
    if a.pptx:
        data,(SW,SH)=cm.build_pptx([(m['title'],m['d']) for m in made],F['name'],a.header,a.size,a.min_pt)
        os.makedirs(os.path.dirname(os.path.abspath(a.pptx)),exist_ok=True)
        open(a.pptx,'wb').write(data); files.append(os.path.abspath(a.pptx))
        report.append('pptx: %d slide(s), %.1f x %.1f in'%(len(made),SW,SH))
    report.append('files: '+', '.join(files))
    ok=all(not m['warn'] for m in made)
    report.append('All checks passed. Look at the PNG once to confirm arrow directions match the source.' if ok else 'Fix the warnings above by editing the .puml and rendering again.')
    print('\n'.join(report))
if __name__=='__main__': main()
