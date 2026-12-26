"""Turn saved Hunt Illinois pages into data/sites_raw.json (heading -> text), without inventing anything."""
import re,html,glob,json,os
out={}
for f in sorted(glob.glob('data/raw/sites/*.html')):
    slug=os.path.basename(f)[:-5]; s=open(f).read()
    m=re.search(r'<h1[^>]*>',s); e=s.find('Print Hunting Site Info'); b=s[m.start():e if e>0 else None]
    link=re.search(r'webmap=([0-9a-f]+)&(?:amp;)?find=([^"]+)"',b); pdf=[html.unescape(x) for x in re.findall(r'href="([^"]+\.pdf)"',b)]
    b=re.sub(r'<(script|style|svg).*?</\1>','',b,flags=re.S)
    b=re.sub(r'<h([1-6])[^>]*>(.*?)</h\1>',lambda k:'\n@@%s %s\n'%(k[1],re.sub(r'<[^>]+>|\s+',' ',k[2]).strip()),b,flags=re.S)
    b=re.sub(r'<li[^>]*>','\n- ',b); b=re.sub(r'</?(p|div|br|ul|ol|tr|td|section|button)[^>]*>','\n',b)
    t=html.unescape(re.sub(r'<[^>]+>','',b)); lines=[re.sub(r'\s+',' ',x).strip() for x in t.split('\n')]; lines=[x for x in lines if x]
    title='';secs=[];path=[]
    for x in lines:
        h=re.match(r'@@(\d) (.*)',x)
        if h:
            d=int(h[1]); 
            if d==1: title=h[2]
            path=[p for p in path if p[0]<d]+[(d,h[2])]; secs.append({'path':[p[1] for p in path if p[0]>1],'text':[]})
        elif secs: secs[-1]['text'].append(x)
    full='\n'.join(lines)
    co=re.search(r'coordinates:?\s*\n?(-?\d+\.\d+)[,\s]+(-?\d+\.\d+)',full,re.I)
    out[slug]={'title':title,'url':'https://huntillinois.org/sites/'+slug,'coord':[float(co[1]),float(co[2])] if co else None,
      'mapname':html.unescape(link[2]).replace('%20',' ') if link else None,'pdf':pdf,'sections':secs}
json.dump(out,open('data/sites_raw.json','w'),indent=1)
from collections import Counter
print(len(out),'no coord',[k for k,v in out.items() if not v['coord']])
c=Counter(' > '.join(s['path']) for v in out.values() for s in v['sections']); print(len(c)); [print(n,k) for k,n in c.most_common(75)]
print(json.dumps(out['sangchris-lake-sp']['sections'],indent=0)[:3500])
