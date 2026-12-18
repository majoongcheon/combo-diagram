# 구조에서의 위치: combo-diagram 스킬의 생성기. Claude 가 스킬 순서대로 부른다.
# 입력: PlantUML(.puml) 의 순서 그림 · 유스케이스/구성 그림 일부 문법. 출력: <이름>.svg (+ .png) 와 슬라이드마다 한 그림인 pptx(고칠 수 있는 도형).
# 배치: 순서 그림은 글자 길이로 참여자 간격을 정하고(PlantUML 과 같은 생각), 나머지 그림은 Graphviz dot 이 위치를 계산한다(설치된 dot 먼저, 없으면 Docker plantuml/plantuml 안의 dot).
# 스타일: combo.py(색 · 상자는 diagram-design(MIT, Cathryn Lavery) 을 참고).
# 실행: python -I -X utf8 combo_diagram.py <a.puml> [b.puml ...] --out <폴더> --pptx <파일.pptx> [--header 머리글] [--plantuml]
import sys, os, re, json, math, subprocess, argparse, shutil
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
from combo import *
import combo as _cm  # 글꼴(_cm.FONT)을 --font 로 바꾸려고 모듈째로도 읽는다 (2026-12-18)
GRID='#9AA3B2'
def tw(t,size): return sum(size*(1.0 if ord(ch)>0x1100 else 0.58) for ch in t)
CIRC='①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮'
def circ(t):
    m=re.match(r'^(\d+)\.\s*(.*)$',t)
    return (CIRC[int(m.group(1))-1]+' '+m.group(2)) if m and 0<int(m.group(1))<=15 else t
def split_name(s):
    s=s.replace('\\n','\n'); p=s.split('\n',1); return p[0].strip(), (p[1].strip().replace('\n',' ') if len(p)>1 else '')
def color_of(h, default):
    if not h: return default
    h=h.lower().lstrip('#')
    try: r,g,b=int(h[0:2],16),int(h[2:4],16),int(h[4:6],16)
    except Exception: return default
    if r>g and r>b: return ACC
    if b>r: return LINK
    return MUTED

RICH=[False]
NONHUMAN=re.compile(r'api|타이머|시각|서비스|정보|\bai\b|mcp|서버|시스템|bot|github|actions|cron|외부|앱|지도',re.I)
def is_human(p): return not NONHUMAN.search(p.get('name','')+' '+p.get('sub',''))
def role_kind(p):
    # 색 보강: 사람 · 외부=회색, 강조=주황, 저장소=초록, 모델 · AI=보라, 나머지 시스템=파랑
    k=p.get('kind','')
    if k=='actor': return 'user' if (RICH[0] and is_human(p)) else 'ext'
    if p.get('accent'): return 'accent'
    if not RICH[0]: return ''
    if k in ('database','collections','queue'): return 'store'
    txt=(p.get('name','')+' '+p.get('sub','')).lower()
    if re.search(r'모델|model|\bai\b|onnx|llm|학습',txt): return 'ai'
    if any(w in txt for w in ('db','버킷','bucket','저장','s3','mariadb','postgres','redis','기록','이력','jsonl')): return 'store'
    return 'svc'

# ---------------- PlantUML 읽기 ----------------
DECL=re.compile(r'^(actor|participant|usecase|rectangle|component|node|database|boundary|control|entity|collections|queue)\s+(?:"([^"]+)"|(\S+))(?:\s+as\s+(\w+))?\s*(#[0-9A-Fa-f]{6}|#\w+)?\s*(\{)?\s*$')
ARROW=re.compile(r'^(\w+)\s*([-.]+)(?:\[(#[0-9A-Fa-f]{6})\])?([-.]*)>\s*(\w+)\s*(?::\s*(.*))?$')
def parse(path):
    src=open(path,encoding='utf8').read()
    lines=[l.strip() for l in src.splitlines()]
    title=''; parts={}; order=[]; steps=[]; edges=[]; clusters=[]; stack=[]; lr=False; kinds={}
    for l in lines:
        if not l or l.startswith("'") or l.startswith('skinparam') or l.startswith('@'): continue
        if l.startswith('title '): title=l[6:].strip(); continue
        if l=='left to right direction': lr=True; continue
        m=DECL.match(l)
        if m:
            k,q,bare,alias,col,brace=m.groups(); label=q or bare; alias=alias or bare or q
            if brace and k=='rectangle':
                c={'id':alias,'label':split_name(label)[0],'nodes':[]}; clusters.append(c); stack.append(c); continue
            nm,sub=split_name(label)
            parts[alias]={'kind':k,'name':nm,'sub':sub,'accent':bool(col) and k!='actor'}; order.append(alias)
            if stack: stack[-1]['nodes'].append(alias)
            continue
        if l=='}' and stack: stack.pop(); continue
        m=re.match(r'^(alt|opt|loop|group|par|critical|break)\b\s*(.*)$',l)
        if m: steps.append((('opt' if m.group(1)=='opt' else 'alt') if m.group(1) in ('alt','opt') else 'alt', m.group(2).strip() or m.group(1))); continue
        m=re.match(r'^else\b\s*(.*)$',l)
        if m: steps.append(('else',m.group(1).strip())); continue
        if l=='end': steps.append(('end',)); continue
        m=re.match(r'^note\s+over\s+(\w+)\s*(?:,\s*(\w+))?\s*:\s*(.*)$',l)
        if m: steps.append(('note',m.group(1),m.group(2) or m.group(1),m.group(3).strip())); continue
        m=ARROW.match(l)
        if m:
            a,d1,col,d2,b,t=m.groups(); s_=d1+d2
            # 순서 그림은 -- 가 응답(점선), 유스케이스 · 구성 그림은 . 이 점선
            edges.append({'a':a,'b':b,'t':(t or '').strip(),'dash_seq':('--' in s_) or ('.' in s_),'dash_graph':'.' in s_,'col':col})
            steps.append(('msg',len(edges)-1)); continue
    seq = any(p['kind']=='participant' for p in parts.values()) or any(s[0] in ('alt','opt','else') for s in steps)
    return {'title':title,'parts':parts,'order':order,'steps':steps,'edges':edges,'clusters':clusters,'lr':lr,'seq':seq}

# ---------------- 활동 그림(흐름 · 판정) 읽기: start / :글; / if-then-else-endif / stop ----------------
def two_lines(t):
    if tw(t,12)<170: return [t]
    words=t.split(' '); best=None
    for i in range(1,len(words)):
        a=' '.join(words[:i]); b=' '.join(words[i:]); s=max(tw(a,12),tw(b,12))
        if best is None or s<best[0]: best=(s,[a,b])
    return best[1] if best else [t]
def parse_activity(path):
    lines=[l.strip() for l in open(path,encoding='utf8').read().splitlines()]
    P={'title':'','parts':{},'order':[],'steps':[],'edges':[],'clusters':[],'lr':False,'seq':False}
    pend=[]; stack=[]; n=[0]; first=[True]
    def add(kind,name,col=None):
        n[0]+=1; a='n%d'%n[0]
        P['parts'][a]={'kind':kind,'name':name,'sub':'','accent':False,'col':col}; P['order'].append(a)
        for (src,lab) in pend: P['edges'].append({'a':src,'b':a,'t':lab or '','dash_seq':False,'dash_graph':False,'col':None})
        return a
    for l in lines:
        if l.startswith('title '): P['title']=l[6:].strip(); continue
        if l=='left to right direction': P['lr']=True; continue
        m=re.match(r'^:(.*);\s*(?:<<(#[0-9A-Fa-f]{6})>>)?\s*$',l)
        if m:
            a=add('start' if first[0] else 'action',m.group(1).strip(),m.group(2)); first[0]=False; pend=[(a,None)]; continue
        m=re.match(r'^if\s*\((.*)\)\s*then\s*(?:\((.*)\))?\s*$',l)
        if m:
            a=add('diamond',m.group(1).strip()); stack.append({'d':a,'ends':[],'else':False}); pend=[(a,m.group(2))]; continue
        m=re.match(r'^else\s*(?:\((.*)\))?\s*$',l)
        if m and stack:
            f=stack[-1]; f['ends']+=pend; f['else']=True; pend=[(f['d'],m.group(1))]; continue
        if l=='endif' and stack:
            f=stack.pop(); pend=f['ends']+pend
            if not f['else']: pend.append((f['d'],'예'))
            continue
        if l in ('stop','end','kill','detach'): pend=[]; continue
    return P

# ---------------- 순서 그림 ----------------
def seq_diagram(P):
    ids=[i for i in P['order']]
    for e in P['edges']:
        for x in (e['a'],e['b']):
            if x not in P['parts']: P['parts'][x]={'kind':'participant','name':x,'sub':'','accent':False}; ids.append(x)
    idx={a:i for i,a in enumerate(ids)}
    parts=[(P['parts'][a]['name'],P['parts'][a]['sub'],('user' if role_kind(P['parts'][a])=='user' else 'actor') if P['parts'][a]['kind']=='actor' else ('accent' if P['parts'][a]['accent'] else role_kind(P['parts'][a]))) for a in ids]
    steps=[]
    for s in P['steps']:
        if s[0]=='msg':
            e=P['edges'][s[1]]; a,b=idx[e['a']],idx[e['b']]
            dflt=LINK if ({'actor','user'} & {parts[a][2],parts[b][2]}) else MUTED
            c=color_of(e['col'],dflt); t=circ(e['t'])
            steps.append(('s',a,t,c) if a==b else ('m',a,b,t,c,e['dash_seq']))
        elif s[0]=='note': steps.append(('note',idx[s[1]],idx[s[2]],s[3]))
        else: steps.append(s)
    return seq(parts,steps)

def seq(parts, steps):
    n=len(parts)
    bws=[max(120,max(tw(nm,14),tw(sub,11))+40) for nm,sub,_ in parts]
    gaps=[bws[i]/2+bws[i+1]/2+30 for i in range(n-1)]
    rmar=bws[-1]/2+20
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
    for g_ in gaps: px.append(px[-1]+g_)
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
        f_=(want-112)/(H-112); lay=[(st,72+(yy-72)*f_) for st,yy in lay]; H=want
    d=D(W,H); top=20; bot=H-60-8
    for x in px: d.line([(x,76),(x,bot)],GRID,dash=True,arrow=False,width=1)
    frames=[]; cur=[]
    for st,yy in lay:
        if st[0] in ('alt','opt'): cur.append({'st':st,'y':yy,'idx':set(),'els':[],'ext':0})
        elif st[0]=='else': cur[-1]['els'].append((st,yy))
        elif st[0]=='end': f=cur.pop(); f['y2']=yy; frames.append(f)
        elif cur:
            if st[0]=='s': ids={st[1]}; ext=px[st[1]]+54+tw(st[2],12)+12
            else: ids={st[1],st[2]}; ext=(px[st[1]]+px[st[2]])/2+tw(st[3],12)/2+12
            for f in cur: f['idx']|=ids; f['ext']=max(f['ext'],ext)
    for f in frames:
        if not f['idx']: continue
        lo=min(px[i] for i in f['idx'])-60; hi=max(max(px[i] for i in f['idx'])+60,f['ext'])
        guard=max([tw('['+f['st'][1]+']',11)]+[tw('['+es[1]+']',11) for es,_ in f['els']])
        hi=max(hi,lo+guard+70); lo=max(lo,8); hi=min(hi,W-8)
        d.frame(lo,f['y']-16,hi-lo,f['y2']-f['y']+10,f['st'][0])
        d.label(lo+48,f['y']-3,'['+f['st'][1]+']',INK,11,'start',False,True)
        for (es,ey) in f['els']:
            d.line([(lo,ey-18),(hi,ey-18)],GRID,dash=True,arrow=False,width=1)
            d.label(lo+8,ey-3,'['+es[1]+']',INK,11,'start',False,True)
    for st,yy in lay:
        if st[0]=='m':
            _,a,bb,t,c,dash=st; x1,x2=px[a],px[bb]; dd=1 if x2>x1 else -1
            d.line([(x1,yy),(x2-dd*2,yy)],c,dash=dash,width=(2.2 if c==ACC else 1.4) if not dash else (1.6 if c==ACC else 1.1)); d.label((x1+x2)/2,yy-6,t,c,12)
        elif st[0]=='s':
            _,a,t,c=st; x=px[a]
            d.line([(x,yy),(x+40,yy),(x+40,yy+20),(x+3,yy+20)],c,width=1.4); d.label(x+50,yy+15,t,c,12,'start',True)
        elif st[0]=='note':
            _,a,bb,t=st; lo=min(px[a],px[bb])-60; hi=max(px[a],px[bb])+60; hi=max(hi,lo+tw(t,12)+30)
            d.bar(max(8,lo),yy-14,min(W-8,hi)-max(8,lo),24,t)
    for i,(nm,sub,kind) in enumerate(parts):
        bw=bws[i]; k={'actor':'ext'}.get(kind,kind); tag='ACTOR' if kind=='actor' and not RICH[0] and tw(nm,14)+2*(tw('ACTOR',9)+18)<=bw else ''
        d.node(px[i]-bw/2,top,bw,56,nm,sub,tag,k,14); d.node(px[i]-bw/2,bot+6,bw,48,nm,'',tag,k,13)
    return d

# ---------------- Graphviz 배치 그림(유스케이스 전체 · 구성 · 흐름) ----------------
def dot_cmd():
    # PC 에 설치된 Graphviz 를 먼저 쓴다(빠름). 없을 때만 Docker plantuml/plantuml 안의 dot 을 쓴다
    exe=os.environ.get('GRAPHVIZ_DOT') or shutil.which('dot')
    if not exe:
        for p in (os.environ.get('ProgramFiles','C:/Program Files')+'/Graphviz/bin/dot.exe','/opt/homebrew/bin/dot','/usr/local/bin/dot'):
            if os.path.isfile(p): exe=p; break
    if exe: return [exe,'-Tjson']
    if shutil.which('docker'):
        return ['docker','run','--rm','-i','--entrypoint','dot','-v','C:/Windows/Fonts/malgun.ttf:/usr/share/fonts/truetype/malgun.ttf:ro','plantuml/plantuml','-Tjson']
    raise SystemExit('Graphviz dot 을 찾지 못함: winget install --id Graphviz.Graphviz -e --source winget (SKILL.md 준비 절)')
def plantuml_cmd(folder):
    # 설치 없이 푼 PlantUML(정식판 jar + Java 실행 환경)을 먼저 쓰고, 없을 때만 Docker 를 쓴다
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
def node_size(p):
    if p['kind'] in ('usecase','start'): return tw(p['name'],12)+44, 40
    if p['kind']=='diamond':
        ls=two_lines(p['name']); return max(tw(x,12) for x in ls)*1.5+50, 46+18*len(ls)
    return max(110,max(tw(p['name'],13),tw(p['sub'],10))+36), (52 if p['sub'] else 44)
def bez(pts,steps=10):
    out=[pts[0]]
    for i in range(0,len(pts)-3,3):
        p0,p1,p2,p3=pts[i:i+4]
        for k in range(1,steps+1):
            t=k/steps; a=(1-t)**3; b=3*(1-t)**2*t; c=3*(1-t)*t*t; e=t**3
            out.append((a*p0[0]+b*p1[0]+c*p2[0]+e*p3[0], a*p0[1]+b*p1[1]+c*p2[1]+e*p3[1]))
    return out
def esc(s): return s.replace('\\','\\\\').replace('"','\\"')
def graph_diagram(P, splines='spline'):
    for e in P['edges']:
        for x in (e['a'],e['b']):
            if x not in P['parts']: P['parts'][x]={'kind':'rectangle','name':x,'sub':'','accent':False}; P['order'].append(x)
    L=['digraph G {', 'rankdir=%s;'%('LR' if P['lr'] else 'TB'), 'splines=%s; nodesep=%s; ranksep=%s; compound=true;'%(splines, '0.9' if any(p['kind']=='diamond' for p in P['parts'].values()) else '0.35', '1.3' if any(e['t'] for e in P['edges']) else '0.9'),
       'node [shape=box fixedsize=true label="" fontname="%s"]; edge [fontname="%s" fontsize=10 arrowsize=0.6];'%(_cm.FONT,_cm.FONT)]
    def nd(a):
        w,h=node_size(P['parts'][a]); return '"%s" [width=%.3f height=%.3f];'%(a,w/72,h/72)
    inc=set()
    for ci,c in enumerate(P['clusters']):
        L.append('subgraph "cluster_%d" { label="%s"; fontsize=11; margin=18;'%(ci,esc(c['label'])))
        for a in c['nodes']: L.append(nd(a)); inc.add(a)
        L.append('}')
    for a in P['order']:
        if a not in inc: L.append(nd(a))
    for i,e in enumerate(P['edges']):
        t=e['t']; lab=((' xlabel="%s"' if splines=='ortho' else ' label="%s"')%esc(t.replace('<<','«').replace('>>','»'))) if t else ''
        L.append('"%s" -> "%s" [id="e%d"%s];'%(e['a'],e['b'],i,lab))
    # 판정 그림: 「아니오」 등 갈래 상자는 판정과 같은 줄(옆)에, 나머지 흐름은 한 줄로 곧게 (#활동 그림)
    if any(p['kind']=='diamond' for p in P['parts'].values()):
        side=set()
        for e in P['edges']:
            if P['parts'][e['a']]['kind']=='diamond' and e['t'] and e['t']!='예':
                L.insert(-1,'{rank=same; "%s"; "%s";}'%(e['a'],e['b'])); side.add(e['b'])
        for a in P['order']:
            if a not in side: L.insert(-1,'"%s" [group=main];'%a)
    L.append('}')
    g=run_dot('\n'.join(L))
    bb=[float(v) for v in g['bb'].split(',')]; M=24
    W=bb[2]+2*M; H=bb[3]+2*M
    X=lambda x:x+M; Y=lambda y:bb[3]-y+M
    d=D(W,H)
    zlab=[]; elab=[]
    for o in g.get('objects',[]):
        if o['name'].startswith('cluster_') and 'bb' in o:
            x0,y0,x1,y1=[float(v) for v in o['bb'].split(',')]
            zl=o.get('label',''); d.zone(X(x0),Y(y1),x1-x0,y1-y0,'',len(zlab) if RICH[0] else None); zlab.append((X(x0)+(x1-x0)/2,Y(y1)+4,zl))
    for e in g.get('edges',[]):
        i=int(e['id'][1:]); E=P['edges'][i]; pos=e['pos']
        toks=pos.split(); endp=None; pts=[]
        for tk in toks:
            if tk.startswith('e,'): endp=tuple(float(v) for v in tk[2:].split(','))
            elif tk.startswith('s,'): continue
            else: pts.append(tuple(float(v) for v in tk.split(',')))
        poly=bez(pts)
        if endp: poly.append(endp)
        poly=[(X(x),Y(y)) for x,y in poly]
        st=E['t'].lower()
        if 'include' in st or 'extend' in st: c=ACC; dash=True
        else:
            pa=P['parts'][E['a']]; pb=P['parts'][E['b']]
            human=pa['kind']=='actor' and (is_human(pa) if RICH[0] else E['a']==P['order'][0])
            c=color_of(E['col'], LINK if human else MUTED); dash=E['dash_graph']
        d.line(poly,c,dash=dash,width=(1.6 if c==ACC else 1.1) if dash else (2.2 if c==ACC else 1.3))
        if E['t']:
            segs=[(math.dist(poly[i],poly[i+1]),i) for i in range(len(poly)-1)]
            _,si=max(segs); (x1,y1),(x2,y2)=poly[si],poly[si+1]
            elab.append(((x1+x2)/2,(y1+y2)/2+4,E['t'].replace('<<','«').replace('>>','»'),c))
    for o in g.get('objects',[]):
        if 'pos' not in o or o['name'].startswith('cluster_'): continue
        a=o['name']; p=P['parts'][a]; cx,cy=[float(v) for v in o['pos'].split(',')]
        w,h=node_size(p); x=X(cx)-w/2; y=Y(cy)-h/2
        if p['kind'] in ('usecase','start'): d.oval(x,y,w,h,[p['name']],12,'accent' if p['accent'] else '')
        elif p['kind']=='diamond': d.diamond(X(cx),Y(cy),w,h,two_lines(p['name']),12)
        else:
            cc=color_of(p.get('col'),None) if p.get('col') else None
            k=role_kind(p) if p['kind']=='actor' else 'ext' if (p.get('col') and cc==MUTED) else ('accent' if p['accent'] or cc==ACC else (role_kind(p) if p['kind']!='action' else ''))
            d.node(x,y,w,h,p['name'],p['sub'],'DB' if p['kind']=='database' else '',k,13)
    for (zx,zy,zl) in zlab: d.label(zx,zy,zl,SOFT,11)
    for (lx,ly,lt,lc) in elab: d.label(lx,ly,lt,lc,10)
    return d

# ---------------- 출력 ----------------
def grow_pt(d,min_pt):
    # grow 배율(pt/px): 슬라이드 칸에 맞춘 배율과 min_pt 중 큰 값. PowerPoint 슬라이드 최대 56 in 를 넘지 않게 자른다
    fit=min(885/d.w,432/d.h); g=max(fit,min_pt)
    return min(g,(55*72-72)/d.w,(55*72-108)/d.h)
def main():
    ap=argparse.ArgumentParser(); ap.add_argument('inputs',nargs='+'); ap.add_argument('--out',required=True); ap.add_argument('--pptx')
    ap.add_argument('--header',default=''); ap.add_argument('--splines',default='auto'); ap.add_argument('--plantuml',action='store_true'); ap.add_argument('--size',default='fit',choices=['fit','grow']); ap.add_argument('--min-pt',type=float,default=1.0)
    # 크기: 기본 fit 은 슬라이드 그림 칸에 맞춰 줄인다. grow 는 그림 1px 이 --min-pt(pt) 보다 작아지지 않게 하고
    # 모자라는 만큼 슬라이드를 키운다(내용이 많아 글자가 작아질 때 고른다). 한 pptx 의 슬라이드 크기는 하나라 가장 큰 그림에 맞춘다.
    ap.add_argument('--font',default=None)  # 글꼴 이름(기본 Noto Sans KR). 예: --font "Malgun Gothic" (2026-12-18)
    ap.add_argument('--font-file',action='append',default=[])  # PNG 를 그릴 때 읽을 글꼴 파일(시스템에 없는 글꼴을 쓸 때)
    ap.add_argument('--color',default='rich',choices=['plain','rich'])  # 색 판이 기본(pptx 에서 색을 바로 고칠 수 있어 구분이 쉬운 쪽이 낫다)
    a=ap.parse_args(); os.makedirs(a.out,exist_ok=True); made=[]
    if a.font: _cm.FONT=a.font
    if a.color=='rich':
        import combo as _c
        RICH[0]=True; _c.SHAPE_COL['diamond']=('#FFF6E0','#B7791F')
    for f in a.inputs:
        txt_=open(f,encoding='utf8').read()
        P=parse_activity(f) if re.search(r'^\s*(start|if\s*\(|:.*;)',txt_,re.M) and 'participant' not in txt_ else parse(f)
        stem=os.path.splitext(os.path.basename(f))[0]
        # 선 방식: 유스케이스 · 판정 그림은 직각(ortho), 구성 그림은 곡선(spline, PlantUML 과 같은 배치)
        sp=a.splines
        if sp=='auto': sp='ortho' if any(p['kind'] in ('usecase','diamond') for p in P['parts'].values()) else 'spline'
        d=seq_diagram(P) if P['seq'] else graph_diagram(P,sp)
        open(os.path.join(a.out,stem+'.svg'),'w',encoding='utf8').write(d.svg())
        made.append((stem,P['title'] or stem,d))
        # 슬라이드 그림 칸(12.3 x 6.0 in = 885 x 432 pt)을 채우는 비율. 0.55 미만이면 넓은 띠나 긴 기둥이라 글자가 작아진다.
        # 기준: 읽기 좋았던 그림 0.63 ~ 0.66, 작다고 본 가로 띠 구성 그림 0.51 · 세로 판정 그림 0.26
        sc=min(885/d.w,432/d.h); fill=(d.w*sc)*(d.h*sc)/(885*432)
        warn='<- 빈 곳 많음: 방향을 바꾸거나 그림을 나눈다' if fill<0.55 else ''
        if a.size=='grow' and sc<a.min_pt:
            g=grow_pt(d,a.min_pt); warn='-> grow: 배율 %.2f, 그림 %.1f x %.1f in (슬라이드가 커짐)'%(g,d.w*g/72,d.h*g/72)
        print('svg',stem,'seq' if P['seq'] else 'graph','%dx%d'%(d.w,d.h),'배율 %.2f 채움 %.2f'%(sc,fill),warn)
    # PNG: 스킬 폴더 tools 의 resvg 가 있으면 만든다
    tools=os.path.join(os.path.dirname(HERE),'tools')
    if shutil.which('node') and os.path.isdir(os.path.join(tools,'node_modules','@resvg')):
        # 글꼴 이름 · 추가 글꼴 파일은 환경변수로 넘긴다(svg2png.js 는 스킬 폴더 fonts/ 도 읽는다)
        env=dict(os.environ,COMBO_FONT=_cm.FONT,COMBO_FONT_FILES=os.pathsep.join(os.path.abspath(p) for p in a.font_file))
        subprocess.run(['node',os.path.join(tools,'svg2png.js'),a.out]+(['grow'] if a.size=='grow' else []),check=False,env=env)
    else: print('PNG 건너뜀: tools 에 resvg 없음 (SKILL.md 준비 절)')
    if a.plantuml:
        src=os.path.abspath(os.path.dirname(a.inputs[0])); cmp=os.path.join(os.path.abspath(a.out),'plantuml')
        os.makedirs(cmp,exist_ok=True)
        for f in a.inputs: shutil.copy(f,cmp)
        env=dict(os.environ,MSYS_NO_PATHCONV='1')
        subprocess.run(plantuml_cmd(cmp),env=dict(env,GRAPHVIZ_DOT=dot_cmd()[0]) if dot_cmd()[0]!='docker' else env)
        print('plantuml 대조 그림:',cmp)
    if a.pptx:
        from pptx import Presentation
        from pptx.util import Inches, Pt
        from pptx.dml.color import RGBColor
        from pptx.enum.text import PP_ALIGN
        prs=Presentation(); prs.slide_width=Inches(13.333); prs.slide_height=Inches(7.5)
        def tb(s,x,y,w,h,t,size,bold,color,align=None):
            b=s.shapes.add_textbox(x,y,w,h); tf=b.text_frame; tf.word_wrap=True; p=tf.paragraphs[0]
            if align: p.alignment=align
            r=p.add_run(); r.text=t; ft=r.font; ft.size=Pt(size); ft.bold=bold; ft.name=_cm.FONT; ft.color.rgb=RGBColor.from_string(color[1:])
        if a.size=='grow':
            # grow: 그림마다 배율(pt/px)을 정하고, 가장 큰 그림이 들어가게 슬라이드 크기를 정한다(최소 13.333 x 7.5 in)
            scs=[grow_pt(d,a.min_pt) for _,_,d in made]
            SW=max([13.333]+[d.w*g/72+1.0 for (_,_,d),g in zip(made,scs)]); SH=max([7.5]+[d.h*g/72+1.5 for (_,_,d),g in zip(made,scs)])
            prs.slide_width=Inches(SW); prs.slide_height=Inches(SH)
            for i,((stem,title,d),g) in enumerate(zip(made,scs)):
                s=prs.slides.add_slide(prs.slide_layouts[6])
                if a.header: tb(s,Inches(0.5),Inches(0.22),Inches(SW-1.3),Inches(0.3),a.header,11,False,'#4f5d75')
                tb(s,Inches(0.5),Inches(0.45),Inches(SW-1.0),Inches(0.6),title,24,True,'#00143A')
                W=Inches(SW-1.0); H=Inches(SH-1.5); sc=Pt(g)
                d.pptx(s,Inches(0.5)+(W-d.w*sc)/2,Inches(1.2)+(H-d.h*sc)/2,sc)
                tb(s,Inches(SW-1.13),Inches(SH-0.45),Inches(0.9),Inches(0.35),str(i+1),11,False,'#4f5d75',PP_ALIGN.RIGHT)
            prs.save(a.pptx); print('pptx',a.pptx,len(made),'grow 슬라이드 %.1f x %.1f in'%(SW,SH)); return
        for i,(stem,title,d) in enumerate(made):
            s=prs.slides.add_slide(prs.slide_layouts[6])
            if a.header: tb(s,Inches(0.5),Inches(0.22),Inches(12),Inches(0.3),a.header,11,False,'#4f5d75')
            tb(s,Inches(0.5),Inches(0.45),Inches(12.3),Inches(0.6),title,24,True,'#00143A')
            W=Inches(12.3); H=Inches(6.0); sc=min(W/d.w,H/d.h)
            d.pptx(s,Inches(0.5)+(W-d.w*sc)/2,Inches(1.2)+(H-d.h*sc)/2,sc)
            tb(s,Inches(12.2),Inches(7.05),Inches(0.9),Inches(0.35),str(i+1),11,False,'#4f5d75',PP_ALIGN.RIGHT)
        prs.save(a.pptx); print('pptx',a.pptx,len(made))
if __name__=='__main__': main()
