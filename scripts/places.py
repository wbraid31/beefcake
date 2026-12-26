"""County lines, towns, lakes and rivers for map labels and search. Writes public/data/places.json"""
import sys; sys.path.insert(0,'scripts')
from boundaries import *
from shapely.geometry import LineString,MultiLineString
from shapely.ops import linemerge
D='https://maps.dnr.illinois.gov/geoservices/rest/services/BaseLayers/MapServer/'
def attrs(url,w,f): # small helper: polygons with chosen fields, paged by object id
    ids=sorted(q(url,where=w,returnIdsOnly='true',f='json')['objectIds']); out=[]
    for i in range(0,len(ids),150): out+=q(url,where=f"OBJECTID IN ({','.join(map(str,ids[i:i+150]))})",outFields=f,maxAllowableOffset=0.0001)['features']
    return out
r5=lambda v:round(v,5)
CO='https://data.isgs.illinois.edu/arcgis/rest/services/Reference/Illinois_State_and_County_Boundaries/MapServer/1'
C=[f for f in q(CO,where='1=1',outFields='*')['features'] if f['geometry']]; key='COUNTY_NAME'; print('counties',len(C))
polys=[(c['properties'][key].title(),make_valid(shape(c['geometry']))) for c in C]
lines=unary_union([g.boundary.simplify(.0002) for _,g in polys]); lines=linemerge(lines) if lines.geom_type!='LineString' else lines
county=[[n,*map(r5,g.representative_point().coords[0])] for n,g in polys]
W=attrs(D+'33',"gnis_name IS NOT NULL",'gnis_name,areasqkm,ftype'); from collections import defaultdict
lake=defaultdict(list)
for f in W:
    n=f['properties']['gnis_name'].strip()
    if n: g=make_valid(shape(f['geometry'])); lake[n].append((f['properties']['areasqkm'] or 0,g))
water=[]
for n,l in lake.items():
    used=[]
    for a,g in sorted(l,key=lambda x:-x[0]): # one label per lake, not per arm
        c=g.representative_point()
        if any(c.distance(u)<.12 for u in used): continue
        used.append(c); water.append([n,r5(c.x),r5(c.y),round(a,2)])
R=pages('https://data.isgs.illinois.edu/arcgis/rest/services/Hydrology/Major_Rivers/MapServer/0','OBJECTID'); rv=defaultdict(list)
for f in R:
    n=(f['properties']['PNAME'] or f['properties']['StreamName'] or '').strip().title()
    if n and f['geometry']: g=shape(f['geometry']); rv[n]+=list(getattr(g,'geoms',[g]))
rivers=[]
for n,l in rv.items():
    m=linemerge(MultiLineString(l)) if len(l)>1 else l[0]; m=m.simplify(.0012)
    parts=[p for p in getattr(m,'geoms',[m]) if p.length>.02]
    if parts: rivers.append({'type':'Feature','properties':{'n':n},'geometry':{'type':'MultiLineString','coordinates':[[[round(x,4),round(y,4)] for x,y,*_ in p.coords] for p in parts]}})
towns=[t[:5] for t in json.load(open('/tmp/towns.json' if os.path.exists('/tmp/towns.json') else 'data/towns.json'))]; json.dump(towns,open('data/towns.json','w'))
def full(n):
    n=n.replace('Middle Fork, ','Middle Fork ')
    n=re.sub(r', (N|S|M|E|W|Middle|Skillet) ?Fk$',lambda m:' '+{'N':'North','S':'South','M':'Middle','E':'East','W':'West'}.get(m[1],m[1])+' Fork',n); m=re.match(r'(.*) (North|South|Middle|East|West|Skillet) Fork$',n); n=f'{m[2]} Fork {m[1]}' if m else n
    for a,b in ((r'\bR\b','River'),(r'\bCr\b','Creek'),(r'\bS Br\b','South Branch'),(r'\bN Br\b','North Branch'),(r'\bS Fk\b','South Fork'),(r'\bCa\b','Canal'),(r'\bSan\b','Sanitary')): n=re.sub(a,b,n)
    return n
for x in rivers: x['properties']['n']=full(x['properties']['n'])
water=[['Rend Lake',*w[1:]] if w[0]=='Mine Number 21 Reservoir' and w[3]>20 else w for w in water] # the state layer has the wrong name on Rend Lake
out={'countyLines':{'type':'Feature','properties':{},'geometry':{'type':'MultiLineString','coordinates':[[[round(x,4),round(y,4)] for x,y,*_ in p.coords] for p in getattr(lines,'geoms',[lines])]}},'county':county,'towns':towns,'water':water,'rivers':rivers}
json.dump(out,open('public/data/places.json','w'),separators=(',',':'),ensure_ascii=False); print({k:len(v) for k,v in out.items() if k!='countyLines'},os.path.getsize('public/data/places.json')//1024,'KB')
print([w[0] for w in sorted(water,key=lambda w:-w[3])][:25]); print(sorted(x['properties']['n'] for x in rivers)[:70])
