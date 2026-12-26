"""Download boundaries and write public/data/units.json. Uses the state hunting map when reachable; federal sources otherwise."""
import json,subprocess,sys,re,os
from shapely.geometry import shape,mapping
from shapely.ops import unary_union
from shapely import make_valid,set_precision
def q(url,**p):
    p={'f':'geojson','outSR':4326,'geometryPrecision':6,**p}; a=['curl','-sS','--retry','3','-m','180',url+'/query']
    for k,v in p.items(): a+=['--data-urlencode',f'{k}={v}']
    d=json.loads(subprocess.check_output(a))
    if 'error' in d: raise SystemExit((url,d['error']))
    return d
def pages(url,oid,where='1=1',n=200,**p):
    ids=q(url,where=where,returnIdsOnly='true',f='json').get('objectIds') or []; ids.sort(); out=[]
    for i in range(0,len(ids),n): out+=q(url,where=f"{oid} IN ({','.join(map(str,ids[i:i+n]))})",outFields='*',**p)['features']
    assert len(out)==len(ids),(url,len(out),len(ids)); return out
poly=lambda g:unary_union([x for x in getattr(g,'geoms',[g]) if x.geom_type in('Polygon','MultiPolygon')])
def clean(g,tol=0.000009): # about one yard
    g=poly(make_valid(shape(g) if isinstance(g,dict) else g)); s=poly(make_valid(g.simplify(tol,preserve_topology=True))); return poly(set_precision(s,1e-6))
FS='https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_BasicOwnership_02/MapServer/0'
PAD='https://edits.nationalmap.gov/arcgis/rest/services/PAD-US/PAD_US_4_1/MapServer/0'
STATE='https://gis.prairie.illinois.edu/arcgis/rest/services/OMLP/FedAid_and_LandUse/FeatureServer/19'
def feature(site,g,src,quality,**p): return {'type':'Feature','properties':{'site':site,'src':src,'quality':quality,**p},'geometry':mapping(clean(g))}
def federal():
    out=[]
    for f in q(FS,where="forestname LIKE '%Shawnee%'",outFields='*')['features']:
        if 'NON' in f['properties']['ownerclassification'].upper(): continue
        out.append(feature('shawnee-national-forest',f['geometry'],'US Forest Service ownership map','good',hunt='Y'))
    for oid,site,ql,note in [(2872,'crab-orchard-nwr','check','Refuge outline. It includes the Special Hunt Area and areas closed to hunting.'),(72918,'jim-edgar-panther-creek-sfwa','check','Older federal outline.'),(72965,'sangchris-lake-sp','check','Older federal outline.')]:
        f=q(PAD,where=f'OBJECTID={oid}',outFields='OBJECTID')['features'][0]; out.append(feature(site,f['geometry'],'USGS PAD-US 4.1',ql,hunt='U',note=note))
    return out
if __name__=='__main__':
    from shapely.geometry import shape as sh
    fs=federal(); 
    def acres(g):
        import math; c=g.centroid.y; k=111320*math.cos(math.radians(c))*110950; return g.area*k/4046.86
    for f in fs: g=sh(f['geometry']); print(f['properties']['site'],round(acres(g)),'acres',len(getattr(g,'geoms',[1])),'parts','valid' if g.is_valid else 'BAD')
    json.dump({'type':'FeatureCollection','features':fs},open('public/data/units.json','w'),separators=(',',':')); print(os.path.getsize('public/data/units.json')//1024,'KB')
