import json,re,sys
ARABIC=re.compile(r'[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]')
QS=re.compile(r'^\s*(\d{1,4})\s*[\.\)]\s*(\S.*)$')
OP=re.compile(r'^\s*\(?([A-Ea-e])\s*[\.\)]\s*(\S.*)?$')
ANS=re.compile(r'^\s*(?:correct\s+)?answers?\s*[:：\-]\s*\(?([A-Ea-e])\b',re.I)
STOP=re.compile(r'^\s*(rationale|note|answer\s*:|ans\s*:)',re.I)
EMO=re.compile('[\u2705\u2714\u2611\U0001F44D\U0001F449\U0001F447\u2705\ufe0f]')
def clean_opt(t):
    t=EMO.sub('',t); return re.sub(r'\s+',' ',t).strip()
def join_stem(lines):
    out=[];buf=[]
    for t in lines:
        if '   ' in t:      # table-like row: keep on its own line
            if buf: out.append(' '.join(buf));buf=[]
            out.append(re.sub(r' {3,}','    ',t.strip()))
        else: buf.append(re.sub(r'\s+',' ',t.strip()))
    if buf: out.append(' '.join(buf))
    return '\n'.join(out)
def load(fn):
    pages=json.load(open(fn)); flat=[]
    for pg in pages:
        for L in pg['lines']:
            tx=L['text']; L['arabic_mixed']=False
            if ARABIC.search(tx):
                rest=ARABIC.sub('',tx)
                if re.search(r'[A-Za-z]{3,}',rest): L['arabic_mixed']=True
                else: continue
            core=re.sub(r'[\s\{\}\(\)\[\]\-–—|]','',tx)
            if re.fullmatch(r'\d{1,4}',core): continue      # page numbers
            if L['top']<40 or L['top']>pg['h']-45:
                if len(tx.strip())<50 and not QS.match(tx.strip()) and not OP.match(tx.strip()): continue
            L['big']=pg['big']; flat.append(L)
    return flat,{p['page']:p for p in pages}
def parse(fn,src):
    flat,pages=load(fn); qs=[];cur=None
    def close():
        nonlocal cur
        if cur: qs.append(cur); cur=None
    for L in flat:
        t=L['text'].strip()
        m=ANS.match(t)
        if m and cur and cur['opts']:
            cur['ans_text']=m.group(1).upper(); cur['closed']=True; cur['lines'].append(L); continue
        if STOP.match(t) and cur:
            if cur['opts']: cur['closed']=True
            continue
        mq=QS.match(t); mo=OP.match(t)
        # question start: number then text; must not be option line
        if mq and not mo:
            close(); cur=dict(src=src,num=int(mq.group(1)),stem=[mq.group(2)],opts=[],lines=[L],ans_text=None,closed=False,suspect=False,stem_x=L['x0'],red_stem=L['red']); continue
        if cur is None: continue
        if mo and not cur['closed']:
            letter=mo.group(1).upper()
            exp=chr(ord('A')+len(cur['opts']))
            if letter==exp:
                cur['opts'].append(dict(size=L['size'],isred=L['red']>0.5,l=letter,t=(mo.group(2) or '').strip(),red=L['red'],x0=L['x0'],last_top=L['top'],last_bottom=L['bottom'],redn=1 if L['red']>0.5 else 0,n=1))
                cur['lines'].append(L); continue
        if cur['opts']:
            o=cur['opts'][-1]
            if not cur['closed'] and L['x0']>=o['x0']-2 and L['top']-o['last_bottom']<14 and not QS.match(t):
                same_size=abs(L['size']-o['size'])<0.8
                same_col=(L['red']>0.5)==o['isred']
                if same_size and same_col:
                    o['t']+=' '+t; o['last_bottom']=L['bottom']; o['n']+=1; o['redn']+= 1 if L['red']>0.5 else 0
                    if L['red']>0.5: o['red']=max(o['red'],L['red'])
                    cur['lines'].append(L); continue
                if same_size and not same_col: cur['suspect']=True
            cur['closed']=True
        else:
            if L['top']-cur['lines'][-1]['bottom']<30 or L['page']!=cur['lines'][-1]['page']:
                cur['stem'].append(t if '   ' not in L['text'] else L['text'].strip()); cur['lines'].append(L)
            else: pass
    close()
    out=[]
    for q in qs:
        if len(q['opts'])<3: continue    # require 3+ lettered options (clean MCQ)
        # answer
        red=[o['l'] for o in q['opts'] if o['redn']>=1 and o['red']>0.5]
        ans=None; how=None
        if q['ans_text'] and q['ans_text'] in [o['l'] for o in q['opts']]: ans=q['ans_text'];how='answer-line'
        elif len(red)==1: ans=red[0];how='red'
        else:
            em=[o['l'] for o in q['opts'] if EMO.search(o['t'])]
            if len(em)==1: ans=em[0];how='emoji'
        # image check
        img=False
        for L in q['lines']:
            pass
        bypage={}
        for L in q['lines']: bypage.setdefault(L['page'],[]).append(L)
        for pgno,ls in bypage.items():
            t0=min(l['top'] for l in ls)-12; t1=max(l['bottom'] for l in ls)+4
            for (x0,tp,x1,bt) in ls[0]['big']:
                if bt>t0 and tp<t1: img=True
        stem=join_stem(q['stem'])
        out.append(dict(src=src,num=q['num'],page=q['lines'][0]['page'],stem=stem,options=[dict(l=o['l'],t=clean_opt(o['t'])) for o in q['opts']],answer=ans,how=how,has_image=img,nred=len(red),suspect=q['suspect'],arabic=any(l.get('arabic_mixed') for l in q['lines']),emoji=[o['l'] for o in q['opts'] if EMO.search(o['t'])]))
    return out
if __name__=='__main__':
    allq=[]
    for fn,src in [('p1.json','4_5825433103283259333_054604.pdf'),('p2.json','null_054817.pdf'),('p3.json','New_Final_Revision_DEC_12019_-_054718.pdf'),('p4.json','EMS_Final_Exam_July_054525.pdf')]:
        r=parse(fn,src); allq+=r
        print(src,'MCQ blocks',len(r),'with answer',sum(1 for x in r if x['answer']),'image',sum(1 for x in r if x['has_image']),'no-answer',sum(1 for x in r if not x['answer']))
    json.dump(allq,open('raw_questions.json','w'),indent=1)
