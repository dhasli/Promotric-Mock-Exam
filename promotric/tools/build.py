import json,re,difflib,collections
raw=json.load(open('raw_questions.json'))
stats=collections.Counter()
IMGW=re.compile(r'\b(image|images|picture|pictures|photo|photograph|figure|diagram|illustration|x-?ray|ecg strip|shown below|pictured|see the)\b',re.I)
def norm(s): return re.sub(r'[^a-z0-9]','',s.lower())
good=[]
for q in raw:
    why=None
    if q['has_image']: why='image'
    elif IMGW.search(q['stem']+' '+' '.join(o['t'] for o in q['options'])): why='image-word'
    elif not q['answer']: why='no-answer'
    elif q['nred']>1: why='multi-red'
    elif q['suspect'] or q['arabic']: why='suspect'
    elif not (3<=len(q['options'])<=5): why='opt-count'
    elif any(len(o['t'])<2 for o in q['options']): why='empty-option'
    elif any(len(o['t'])>200 or re.search(r'[a-z]\. [A-Z].{40,}',o['t']) and len(o['t'])>110 for o in q['options']): why='long-option'
    elif len(q['stem'])<25 or len(q['stem'])>900: why='stem-length'
    elif len(set(norm(o['t']) for o in q['options']))<len(q['options']): why='dup-options'
    elif q['stem'].lstrip()[0:1].islower() and q['stem'].startswith('-'): why=None
    if why: stats[why]+=1; continue
    good.append(q)
print('usable before dedupe',len(good),dict(stats))
# dedupe
seen={};uniq=[];conf=0;dups=0
for q in good:
    key=norm(q['stem'])+'|'+'|'.join(sorted(norm(o['t']) for o in q['options']))
    q['key']=key; q['anstext']=norm(next(o['t'] for o in q['options'] if o['l']==q['answer']))
    hit=None
    if key in seen: hit=seen[key]
    else:
        # near duplicate check on stem+options
        for u in uniq:
            if abs(len(u['key'])-len(key))>0.25*len(key): continue
            if re.findall(r'\d+',u['key'])!=re.findall(r'\d+',key): continue
            if difflib.SequenceMatcher(None,u['key'],key,autojunk=False).quick_ratio()<0.95: continue
            if difflib.SequenceMatcher(None,u['key'],key,autojunk=False).ratio()>=0.95: hit=u;break
    if hit:
        dups+=1
        if hit['anstext']!=q['anstext']:
            hit['conflict']=True; hit.setdefault('other',[]).append((q['src'][:8],q['num'],q['anstext'][:40]))
        continue
    seen[key]=q; uniq.append(q)
conflicts=[u for u in uniq if u.get('conflict')]
uniq=[u for u in uniq if not u.get('conflict')]
print('duplicates removed',dups,'conflicting-answer dropped',len(conflicts),'unique usable',len(uniq))
print(collections.Counter(u['src'][:10] for u in uniq))
json.dump(uniq,open('clean_questions.json','w'),indent=1)

import random;random.seed(1)
for u in random.sample(conflicts,min(6,len(conflicts))):
    print(u['src'][:8],u['num'],repr(u['stem'][:80]),'ans',u['anstext'][:40],'vs',u['other'])
