"""Build public/data from the official pages. Doubtful wording is flagged, never guessed. Re-run any time: npm run data"""
import json,re,math,os
from datetime import date
raw=json.load(open('data/sites_raw.json')); S=json.load(open('data/seasons.json')); ov=json.load(open('data/overrides.json')) if os.path.exists('data/overrides.json') else {}
MAP={'deer_archery':('Deer',r'^archery'),'deer_firearm':('Deer',r'^firearm'),'deer_muzzle':('Deer',r'^muzzle'),'deer_youth':('Deer',r'^youth'),'deer_late':('Deer',r'^late winter'),
'turkey_spring':('Turkey',r'^spring( turkey)?$'),'turkey_youth':('Turkey',r'youth'),'turkey_fall_gun':('Turkey',r'^fall (shotgun|firearm)'),'turkey_fall_bow':('Turkey',r'^fall archery'),
'duck':('Waterfowl',r'^ducks'),'goose':('Waterfowl',r'^goose'),'waterfowl_youth':('Waterfowl',r'^youth'),'snipe':('Waterfowl',r'^snipe'),
'dove':('Upland|Waterfowl',r'^dove'),'squirrel':('Upland|Waterfowl',r'^squirrel'),'rabbit':('Upland|Waterfowl',r'^rabbit'),'pheasant':('Upland|Waterfowl',r'^upland birds|^pheasant'),'woodcock':('Upland|Waterfowl',r'^woodcock'),'crow':('Upland',r'^crow'),
'coyote':('Furbearer',r'hunting$'),'furbearer':('Furbearer',r'hunting$'),'trapping':('Furbearer',r'trapping$')}
FOLLOW=[(r'as ducks','duck'),(r'as rabbit','rabbit'),(r'as firearm','deer_firearm'),(r'as spring','turkey_spring'),(r'as upland','pheasant'),(r'as archery','deer_archery'),(r'as goose','goose'),(r'as squirrel','squirrel')]
PERMIT=re.compile(r'site[- ]specific[^.]{0,40}permit|permit[^.]{0,60}(lottery|drawing)|(lottery|drawing)[^.]{0,60}permit|daily draw|by drawing|allocated by|blind.{0,30}(drawing|allocat)|special hunt area permit|free upland game permit|requires a (free )?(site )?permit|permit (is )?required from|site permit',re.I)
NEG=re.compile(r'permit not required|no permit|no daily drawing',re.I)
LIMIT=re.compile(r'\bclos(e|ed|es|ing|ure)\b|prohibited|not (allowed|permitted|open)|\bonly\b|except|through|until|opens?\b|begin|hours|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? ?\d',re.I)
HARM=re.compile(r'windshield|harvest|sign[- ]?(in|out)|check[- ]?(in|out)|blaze|tree stand|stands? |stands/|blinds? (must|may)|name, address|non-?toxic|shot (is|size|only)|steel|decoy|park(ing)? |nails|screw|vegetation|\.22|rimfire|slugs|atv|alcohol|litter|statewide permit|county permit|county-specific|youth (deer|turkey) hunting permit|hunters must (wear|report|obtain)|for more information|contact|traps? (may|with|must)|jaw|land sets|one tree stand|shotshells|yards',re.I)
def zoneline(pts):
    def side(lat,lon):
        # positive = north of the line; distance in miles from it
        best=1e9
        for (a,b),(c,d) in zip(pts,pts[1:]):
            k=math.cos(math.radians(lat)); ax,ay,bx,by=(b-lon)*k,a-lat,(d-lon)*k,c-lat; dx,dy=bx-ax,by-ay; L=dx*dx+dy*dy; t=max(0,min(1,-(ax*dx+ay*dy)/L)) if L else 0
            best=min(best,math.hypot(ax+t*dx,ay+t*dy)*69)
        ys=[a+(c-a)*(lon-b)/(d-b) for (a,b),(c,d) in zip(pts,pts[1:]) if b!=d and min(b,d)<=lon<=max(b,d)]
        return ((lat>max(ys)) if ys else None),(lat<min(ys) if ys else None),best
    return side
# Zone lines follow the highways named by the state. Sites within 4 miles of a line are left unconfirmed.
UP=zoneline([(39.80,-87.4),(39.79,-88.28),(39.84,-88.95),(39.80,-89.64),(40.20,-89.68),(40.57,-89.64),(40.56,-90.03),(40.55,-90.50),(40.58,-90.97),(40.63,-91.17),(40.63,-91.6)])
SO=zoneline([(39.46,-87.4),(39.38,-87.75),(39.12,-88.55),(38.97,-89.10),(38.89,-89.40),(38.80,-89.80),(38.53,-89.82),(38.50,-89.95),(38.21,-90.0),(38.05,-90.07),(37.95,-90.2)])
TS={'alexander','bond','clark','clay','clinton','crawford','edwards','effingham','fayette','franklin','gallatin','hamilton','hardin','jackson','jasper','jefferson','johnson','lawrence','madison','marion','massac','monroe','perry','pope','pulaski','randolph','richland','st. clair','saint clair','saline','union','wabash','washington','wayne','white','williamson'}-{'clark'}
INFO=json.load(open('data/map_info.json')) if os.path.exists('data/map_info.json') else {}
def turkey(county):
    # South zone: Crawford, Jasper, Effingham, Fayette, Bond and Madison counties, and everything south of them (state digest)
    c=[x.strip().lower() for x in re.split(r',|&| and ',re.sub(r' count(y|ies)','',county or '',flags=re.I)) if x.strip()]
    if not c: return None
    k={x in TS for x in c}; return None if len(k)>1 else 'South' if k.pop() else 'North'
def zones(c):
    z={}
    if not c: return z
    la,lo=c; n,s,d=UP(la,lo)
    if d>4 and (n or s): z['upland']='North' if n else 'South'
    n,s,d=SO(la,lo)
    if d>4 and s: z['duck']='South'
    elif d>4 and n and la<41.0: z['duck']='Central'
    return z
gun=[dict(zip(('from','to'),r)) for r in S['deerGun']]; muz=[dict(zip(('from','to'),r)) for r in S['muzzle']]
ABOVE='See the matching section on the official page.'
def rule(texts,depth=0):
    t=[re.sub(r'^- ','',x) for x in texts if x.strip()]
    if not t: return None
    head=t[0]
    if re.match(r'not available',head,re.I): return {'available':False,'text':t}
    if not re.match(r'(this )?.{0,25}available',head,re.I) and not re.search(r'\bavailable\b',head,re.I): return {'available':None,'text':t}
    r={'available':True,'text':t}; rest=re.sub(r'^available (at|on) (this|the) site\.? ?(statewide regulations?( apply)?)?,?\.? ?(except:?)?( that)?','',head,flags=re.I).strip(' .:')
    ex=([rest] if rest else [])+t[1:]; notes=[];check=[];closed=[]
    for x in ex:
        low=x.lower(); done=False
        if re.search(r'see (the )?section above|for more information\.?$',low) and len(x)<110: continue
        m=re.search(r'clos\w*[^.]{0,40}(first|second|1st|2nd)? ?(and second )?firearm deer|clos\w*[^.]{0,30}(second|first)? ?firearm (deer )?season',low)
        if m and 'during' in low and not re.search(r'unfilled|youth|unit|area|refuge|portion|closed to firearm',low):
            pick=gun if not re.search(r'second|first|2nd|1st',low) or 'first and second' in low else ([gun[1]] if re.search(r'second|2nd',low) else [gun[0]])
            closed+= [{**g,'why':'Closed here during firearm deer season.'} for g in pick]; done=True
        if re.search(r'clos\w*[^.]{0,30}muzzleloader',low): closed+=[{**g,'why':'Closed here during muzzleloader deer season.'} for g in muz]; done=True
        m=re.search(r'(clos\w*|end\w*|until|to)[^.]{0,25}\b(1|4|11|12)(:00)? ?(p\.?m|a\.?m|noon)',low)
        if m and not re.search(r'sept|early|dove field|unit|except|register|enter',low) and re.search(r'hour|clos|end',low): r['closeAt']=f"{m[2]}:00 {'AM' if m[4].startswith('a') else 'PM'}"; done=True
        if PERMIT.search(x) and not NEG.search(x):
            if re.search(r'sept|unit|area|field',low) and not re.search(r'site-specific',low): check.append(x)
            else: r['permit']=True
            done=True
        if not done and (re.search(r'\bclos(ed|es|ures?|ings?)\b|not allowed|off[- ]limits|designated a',low) and 'unfilled' not in low or (LIMIT.search(x) and not HARM.search(x))): check.append(x)
        notes.append(x)
    if notes: r['notes']=notes
    if closed: r['closed']=closed
    if check: r['check']='This site has its own dates, areas or limits for this hunt. Read them below or call before you go.'
    return r
# Who owns the land, from the state's parcel records where they exist
BOUNDS=json.load(open('data/raw/sitebounds.json')) if os.path.exists('data/raw/sitebounds.json') else []
if BOUNDS: json.dump([[b['properties'][k] for k in ('Name','CURRENT_OWNER','MANAGING_AGENCY')] for b in BOUNDS],open('data/owners.json','w'),indent=0)
OWN=json.load(open('data/owners.json'))
def owner(slug,name):
    from match import assign
    rules=WHO.get(slug,[]); names={n for n,_ in rules}; got={o for n,o,_ in OWN if (n or '').strip() in names and o}
    if slug=='shawnee-national-forest' or slug in ('oakwood-bottoms-fl','larue-swamp-fl','bluff-lakes-fl','midewin-national-tallgrass-prairie'): return ['Federal','US Forest Service']
    if slug=='city-of-carbondale-cedar-lake': return ['City','City of Carbondale']
    if slug.endswith('-nwr'): return ['Federal','US Fish and Wildlife Service']
    if slug.endswith('-fl') or slug.startswith('mississippi-river-pool'): return ['Federal','Army Corps of Engineers']
    army=any('Army' in o or 'USACOE' in o for o in got); state=any('Illinois Department of Natural' in o or 'Historic Pres' in o for o in got)
    if army and state: return ['State and federal','Illinois DNR and Army Corps of Engineers']
    if army: return ['Federal','Army Corps of Engineers, run by Illinois DNR']
    if state or not got: return ['State' if state or re.search('State|Pheasant Habitat',name) else 'Public','Illinois DNR' if state else 'managed by Illinois DNR']
    return ['Leased or shared',sorted(got)[0]+', run by Illinois DNR']
import sys; sys.path.insert(0,'scripts'); from match import assign
WHO=assign([{'id':k,'mapname':v['mapname'],'name':v['title']} for k,v in raw.items()],[{'Name':n} for n in json.load(open('data/mapnames.json'))])
sites=[]
for slug,v in raw.items():
    if not v['title'] or v['title']=='undefined': continue # the state renamed or removed this page
    secs=v['sections']; rules={}; info={}
    for a,(g,h) in MAP.items():
        for s in secs:
            if len(s['path'])==2 and re.match(g,s['path'][0],re.I) and re.search(h,s['path'][1],re.I) and s['text']:
                if a=='turkey_spring' and 'youth' in s['path'][1].lower(): continue
                r=rule(s['text'])
                if r: rules[a]=r; break
    for a,(g,h) in MAP.items():
        for q in secs:
            if len(q['path'])==1 and q['text'] and re.match(g,q['path'][0],re.I):
                if a not in rules and re.match(r'not available|no waterfowl hunting',q['text'][0],re.I) and (a!='crow'): rules[a]={'available':False,'text':q['text'][:1]}
                elif a in rules and rules[a]['available'] and not re.match(r'(not )?available',q['text'][0],re.I):
                    r=rules[a]; r['notes']=r.get('notes',[])+q['text']
                    if any(LIMIT.search(x) and not HARM.search(x) for x in q['text']): r['check']='This site has its own dates, areas or limits for this hunt. Read them below or call before you go.'
    for a,r in list(rules.items()):
        first=' '.join(r['text'][:3]).lower()
        if 'same regulations' in first:
            for pat,src in FOLLOW:
                if re.search(pat,first) and src in rules and src!=a: rules[a]={**rules[src],'text':r['text']+rules[src]['text']} if rules[src]['available'] else r; break
            else: r['check']='This page points to another section. Read it before you go.'
    alltext=[x for s in secs for x in s['text']]
    find=lambda p:next((m[1].strip() for x in alltext for m in [re.search(p,x,re.I)] if m),None)
    gen=[x for s in secs if s['path'][:1]==['Site Specific Regulations'] for x in s['text'] if not re.match(r'statewide and associated',x,re.I)]
    c=v['coord']
    if c and not(36.9<c[0]<42.6 and -91.6<c[1]<-87.4): c=None
    site={'id':slug,'name':v['title'],'url':v['url'],'mapname':v['mapname'],'center':[c[1],c[0]] if c else None,'phone':find(r'phone:?\s*(\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4})'),'address':find(r'address:\s*(.+)'),'county':find(r'^count(?:y|ies):\s*(.+)'),'acres':find(r'huntable acres:\s*([\d,]+)'),'habitat':find(r'^habitat:\s*(.+)'),'pdf':v['pdf'][:4],'general':gen,'rules':rules,'zones':zones(c),'checked':S['checked']}
    o=ov.get(slug,{}); 
    for k,val in o.items():
        if k=='rules': site['rules'].update(val)
        elif k=='patch':
            for a,ch in val.items():
                r=site['rules'][a]
                for kk,vv in ch.items():
                    if vv is None: r.pop(kk,None)
                    elif kk=='lead': r['notes']=[vv]+r.get('notes',[])
                    else: r[kk]=vv
                r['reviewed']=True
        else: site[k]=val
    if site['center'] and not site['zones']: site['zones']=zones(site['center'][::-1])
    site['owner']=owner(slug,site['name'])
    i=INFO.get(slug)
    if i:
        site['center']=i['center']; site['mapped']=i['acres']; site['zones']={**zones(i['center'][::-1]),**{k:v for k,v in o.get('zones',{}).items()}}
        # Second opinion: the state's hunting map. If it disagrees with the page, the app must not say Open.
        for a,codes in i['c'].items():
            r=site['rules'].get(a)
            if not r or not r['available'] or '?' in codes: continue
            if not set(codes)-{'n','s'}: r['check']='The state hunting map and the site page disagree about this hunt. Call before you go.'; r['disagree']=True
            if 'n' in codes and set(codes)-{'n','s'}: r.setdefault('notes',[]).append('Not allowed in every part of this site. Tap your spot on the map to check.')
            if set(codes)-{'n','s'} and set(codes)<={'p','n','s'} and not r.get('permit') and a!='trapping': r['permit']=True; r.setdefault('notes',[]).insert(0,'The state hunting map says a site permit is required.')
    t='South' if slug=='shawnee-national-forest' else turkey(site['county'])
    if t: site['zones']['turkey']=t
    sites.append(site)
# Coverage: Interstate 80 and south. I-80 is traced loosely; sites on the line are kept.
I80=[(41.47,-91.1),(41.45,-90.4),(41.37,-89.5),(41.33,-89.0),(41.36,-88.5),(41.50,-88.1),(41.58,-87.5)]
def south(c):
    lo,la=c
    for (a,b),(d,e) in zip(I80,I80[1:]):
        if b<=lo<=e: return la<=a+(d-a)*(lo-b)/(e-b)+.03
    return la<=41.5
NORTH={'james-pate-philip-sp-heron-woods-sha','fox-river-kendall-county','lost-mound-unit-fl'} # pages list no location, but these are north of I-80
keep=[s for s in sites if s['id'] not in NORTH and (s['center'] is None or south(s['center']))]
if __name__=='__main__':
    os.makedirs('public/data',exist_ok=True)
    json.dump(S,open('public/data/seasons.json','w'),separators=(',',':')); json.dump(keep,open('public/data/sites.json','w'),separators=(',',':'),ensure_ascii=False)
    from collections import Counter
    print('all',len(sites),'south of I-80',len(keep),'no location',[s['id'] for s in keep if not s['center']])
    print('zones',Counter(str(s['zones']) for s in keep))
    for a in S['activities']: print(a,Counter('none' if a not in s['rules'] else 'closed' if s['rules'][a]['available'] is False else 'unclear' if s['rules'][a]['available'] is None else 'check' if 'check' in s['rules'][a] else 'permit' if 'permit' in s['rules'][a] else 'open' for s in keep))
    print('page and map disagree',[(s['id'],a) for s in keep for a,r in s['rules'].items() if r.get('disagree')])
    print('no turkey zone',[(s['id'],s['county']) for s in keep if 'turkey' not in s['zones']])
    print(os.path.getsize('public/data/sites.json')//1024,'KB')
