"""Roads and parking on federal hunting land. Read-only download, writes public/data/access.json. Run again once a year, when new road maps come out.
State parking and everyday public roads are not here: the app reads those live (see src/access.js)."""
import json,re,urllib.request,urllib.parse,time
FS='https://apps.fs.usda.gov/arcx/rest/services/EDW/'; FW='https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/'
BOX=dict(geometry='-91.6,36.9,-87.4,42.6',geometryType='esriGeometryEnvelope',inSR=4326,spatialRel='esriSpatialRelIntersects')
def get(u,**p):
    for i in range(4):
        try:
            d=json.load(urllib.request.urlopen(u+'/query?'+urllib.parse.urlencode({'outSR':4326,'geometryPrecision':5,'resultRecordCount':2000,'f':'geojson',**p}),timeout=90)); assert 'features' in d,d; assert not (d.get('exceededTransferLimit') or d.get('properties',{}).get('exceededTransferLimit')),'too many'; return d['features']
        except Exception as e:
            if i==3: raise
            time.sleep(4)
def nice(s):
    s=re.sub(r'\s+',' ',(s or '').replace('\xa0',' ')).strip(); return s.title().replace("'S","'s") if s.isupper() else s
def lines(g): return [g['coordinates']] if g['type']=='LineString' else g['coordinates']
roads=[]; parks=[]
# n name, w who runs it, d dates open (month/day-month/day), 'all' for all year, '' when not stated
for f in get(FS+'EDW_MVUM_02/MapServer/1',where="forestname LIKE '%Shawnee%'",outFields='name,id,seasonal,passengervehicle_datesopen,mvum_symbol_name',maxAllowableOffset=.00002):
    p=f['properties']
    if not f['geometry']: continue
    d=(p['passengervehicle_datesopen'] or '').strip(); d='all' if d=='01/01-12/31' or (not d and 'Yearlong' in p['mvum_symbol_name']) else d
    n=nice(p['name']); n='' if n.upper()==p['id'].upper() or re.fullmatch(r'[\dA-Z]+',n.upper()) and any(c.isdigit() for c in n) else n
    roads.append({'n':f"{n} (Forest Road {p['id']})" if n else f"Forest Road {p['id']}",'w':'Shawnee National Forest','d':d,'l':lines(f['geometry'])})
for f in get(FW+'FWS_HQ_Roads_Public/FeatureServer/59',where="STATE1='IL' AND USER_ACCESS='Public' AND PUBLICDISPLAY='Yes'",outFields='ROUTE_NAME,ORGNAME,ROUTE_STATUS',maxAllowableOffset=.00002,**BOX):
    p=f['properties']
    if f['geometry'] and p['ROUTE_STATUS']=='Existing': roads.append({'n':nice(p['ROUTE_NAME']),'w':nice(p['ORGNAME']),'d':'','l':lines(f['geometry'])})
def mid(g):
    r=max((p[0] for p in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates'])),key=len); return [round((min(q[i] for q in r)+max(q[i] for q in r))/2,5) for i in (0,1)]
for f in get(FW+'FWS_HQ_Parking_Public/FeatureServer/59',where="STATE1='IL' AND USER_ACCESS='Public' AND PUBLICDISPLAY='Yes'",outFields='ROUTE_NAME,ORGNAME,PKG_SPACES,ROUTE_STATUS',**BOX):
    p=f['properties']
    if not f['geometry'] or p['ROUTE_STATUS']!='Existing': continue
    n=nice(re.sub(r'\bPkg\b','Parking',nice(p['ROUTE_NAME']))); s=p['PKG_SPACES'] or 0; parks.append({'k':'park','n':n,'w':nice(p['ORGNAME']),'at':mid(f['geometry']),**({'s':s} if s>0 else {})})
for f in get(FS+'EDW_RecInfraRecreationSites_02/MapServer/0',where="managing_org LIKE '0908%' AND development_status='EXISTING' AND site_type IN ('TRAILHEAD','BOATING SITE')",outFields='site_name,public_site_name,site_type,seasonal_operational_status',**BOX):
    p=f['properties']
    if not f['geometry'] or (p['seasonal_operational_status'] or '').startswith('CLOSED'): continue
    parks.append({'k':'trail' if p['site_type']=='TRAILHEAD' else 'boat','n':nice(p['public_site_name'] or p['site_name']),'w':'Shawnee National Forest','at':[round(v,5) for v in f['geometry']['coordinates']]})
for r in roads: r['l']=[[[round(x,5),round(y,5)] for x,y,*_ in l] for l in r['l']]
json.dump({'checked':time.strftime('%Y-%m-%d'),'roads':roads,'parks':parks},open('public/data/access.json','w'),separators=(',',':'))
import collections; print(len(roads),collections.Counter((r['w'],r['d']) for r in roads),len(parks),collections.Counter((p['k'],p['w']) for p in parks)); print(roads[0]['n'],roads[-1]['n'],[p['n'] for p in parks][:6],[p['n'] for p in parks][-6:])
