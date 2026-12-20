import pdfplumber, json, sys, re
f=sys.argv[1]; out=sys.argv[2]
def is_red(c):
    col=c.get('non_stroking_color')
    if not col or len(col)!=3: return False
    r,g,b=col; return r>0.6 and g<0.35 and b<0.35
res=[]
with pdfplumber.open(f) as d:
    for pi,p in enumerate(d.pages):
        big=[(i['x0'],i['top'],i['x1'],i['bottom']) for i in p.images
             if i['width']>40 and i['height']>40 and i['width']<p.width*0.9 and i['height']<p.height*0.9]
        chars=[c for c in p.chars if c['text'].strip()!='' or True]
        # group chars into lines by top
        chars.sort(key=lambda c:(round(c['top']/3),c['x0']))
        lines=[]
        for c in sorted(p.chars,key=lambda c:(c['top'],c['x0'])):
            placed=False
            for L in lines[-6:]:
                if abs(L['top']-c['top'])<2.5:
                    L['chars'].append(c); placed=True; break
            if not placed: lines.append({'top':c['top'],'chars':[c]})
        outl=[]
        for L in lines:
            cs=sorted(L['chars'],key=lambda c:c['x0'])
            # split into segments at big gaps (>40pt) - side-by-side columns
            txt='';prev=None;red=0;tot=0
            for c in cs:
                if prev is not None:
                    gap=c['x0']-prev['x1']
                    if gap>c['size']*0.8 and not txt.endswith(' ') and c['text']!=' ':
                        txt+=('   ' if gap>12 else ' ')
                txt+=c['text']; prev=c
                if c['text'].strip():
                    tot+=1; red+=is_red(c)
            if not txt.strip(): continue
            outl.append(dict(page=pi+1,x0=cs[0]['x0'],top=min(c['top'] for c in cs),bottom=max(c['bottom'] for c in cs),
                 text=txt.rstrip(),red=red/max(tot,1),size=cs[0]['size']))
        res.append(dict(page=pi+1,w=p.width,h=p.height,big=big,lines=outl))
json.dump(res,open(out,'w'))
print(f,len(res),'pages')
