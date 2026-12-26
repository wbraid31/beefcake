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
FWS='https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/FWS_National_Hunt_Units_2025-2026/FeatureServer/0'
FIELDS={'deer_archery':['Deer_Archery'],'deer_firearm':['Deer_Firearm'],'deer_muzzle':['Deer_Muzzleloader'],'deer_late':['Deer_Late_Winter_Antlerless'],'turkey_spring':['Turkey_Spring'],'turkey_fall_gun':['Turkey_Fall_Gun'],'turkey_fall_bow':['Turkey_Fall_Bow'],'duck':['Waterfowl_Walk_In','Waterfowl_Blinds'],'dove':['Dove'],'squirrel':['Squirrel'],'rabbit':['Rabbit'],'pheasant':['Pheasant','Quail'],'woodcock':['Woodcock'],'coyote':['Coyote'],'furbearer':['Raccoon_Opossum','Red_Fox'],'trapping':['Trapping']}
OPEN={'X','XL','R','MF'}; COUNTY={'C'}; PERMIT={'S','CS','E','L'}; SPECIAL={'D','DL','DS','Y','YD','YS'}
def code(p,fields):
    """One letter per hunt: o open, c county permit, p site permit, s youth or disabled only, n not allowed, ? not stated."""
    v=[p.get(f) for f in fields]
    for letter,group in (('o',OPEN),('c',COUNTY),('p',PERMIT),('s',SPECIAL)):
        if any(x in group for x in v): return letter
    return '?' if all(x in (None,'') for x in v) else 'n'
def acres(g):
    import math; return g.area*111320*math.cos(math.radians(g.centroid.y))*110950/4046.86
def feat(g,**p): return {'type':'Feature','properties':p,'geometry':mapping(g)}
def build():
    from match import assign
    sites=json.load(open('public/data/sites.json')); raw=json.load(open('data/raw/units.json')); live=[f for f in raw if f['properties']['RetiredByRecord'] is None and f['geometry']]
    who=assign(sites,[f['properties'] for f in live]); units=[]; seen={}
    for sid,rules in who.items():
        for f in live:
            p=f['properties']; z=(p['Area_Zone'] or '').strip()
            if not any(p['Name'] and p['Name'].strip()==n and (pat is None or re.search(pat,z)) for n,pat in rules): continue
            g=clean(f['geometry'],0.00001)
            if g.is_empty or acres(g)<.05: continue
            hunt='Y' if p['Hunting']=='Y' else 'N'; note=[x.strip() for x in (p['Exceptions'],p['Comments']) if x and x.strip() and not re.search(r'OMLP|legal descr|managed by IDNR|original park|^no hunting|inholding',x,re.I)]
            if p['Hunting'] not in('Y','N'): note.append('The state map does not say whether hunting is allowed here.')
            codes={a:code(p,fs) for a,fs in FIELDS.items()} if hunt=='Y' else {}
            if codes: seen.setdefault(sid,set()).add(rules[0][0])
            if p['Wildlife_Refuge']=='Y': note.append('Wildlife refuge area. Closed to entry for part of the year.')
            units.append((sid,g,dict(site=sid,unit=z if z not in('','0') else '',hunt=hunt,quality='good',water=int(p['Water_Area']=='Y'),src='Illinois DNR hunting map',**({'c':codes} if codes else {}),**({'note':note} if note else {}))))
    # federal refuges
    ALLC=['deer_archery','deer_firearm','deer_muzzle','turkey_spring','turkey_fall_gun','turkey_fall_bow','duck','dove','squirrel','rabbit','pheasant','coyote','furbearer']
    deer=['deer_archery','deer_firearm','deer_muzzle','turkey_spring']
    for f in q(FWS,where="Organization_Name IN ('Crab Orchard National Wildlife Refuge','Cypress Creek National Wildlife Refuge')",outFields='*')['features']:
        crow=0; p=f['properties']; crab='Crab' in p['Organization_Name']; n=p['Hunt_Unit_Name']; g=clean(f['geometry'],0.000005); c={}; note=[]
        if p['Huntable']!='No':
            if crab and n=='Special Permit': c={a:('p' if a in deer else 'n') for a in FIELDS}; note=['Special Hunt Area. Enter only with a Special Hunt Area permit, on its own dates.']
            elif crab and n=='West Hampton': c={a:('p' if a in deer+['duck'] else 'n') for a in FIELDS}; note=['Hampton Unit. Special hunts only. Waterfowl is Wednesday through Sunday, December 23 to January 24.']
            elif crab: c={a:('o' if a in ALLC else '?') for a in FIELDS}; crow=1
            else: c={a:'?' for a in FIELDS}; note=['Read the refuge brochure for this unit.']
            if crab and n=='Carterville': c['deer_firearm']='n'; note=['This land is north of Route 13, where firearm deer hunting is closed.']
            if crab and n=='Group Camp': c={a:'?' for a in FIELDS}; note=['Special rules apply at the Group Camp. Check the refuge brochure.']
        units.append(('crab-orchard-nwr' if crab else 'cypress-creek-nwr',g,dict(site='crab-orchard-nwr' if crab else 'cypress-creek-nwr',unit={'Open':'Open Hunt Area','Special Permit':'Special Hunt Area','West Hampton':'Hampton Unit','Closed':'Closed area'}.get(n,n),hunt='N' if p['Huntable']=='No' else 'Y',quality='good',water=0,src='US Fish and Wildlife Service hunt units, 2025-26',**({'only':1} if crab and n in('Special Permit','West Hampton') else {}),**({'also':['crow']} if crow else {}),**({'c':c} if c else {}),**({'note':note} if note else {}))))
    for f in q(FS,where="forestname LIKE '%Shawnee%'",outFields='*')['features']:
        if 'NON' in f['properties']['ownerclassification'].upper(): continue
        units.append(('shawnee-national-forest',clean(f['geometry'],0.00001),dict(site='shawnee-national-forest',unit='',hunt='Y',quality='good',water=0,src='US Forest Service ownership map')))
    hunt=[]; info={}
    for sid in dict.fromkeys(u[0] for u in units):
        mine=[u for u in units if u[0]==sid]; yes=[u[1] for u in mine if u[2]['hunt']=='Y']; no=[u[1] for u in mine if u[2]['hunt']=='N']
        if yes:
            # close hairline gaps between neighbouring units (under 2 yards), then take out every no-hunting area
            area=unary_union(yes).buffer(.00001,join_style=2).buffer(-.00001,join_style=2)
            if no: area=area.difference(unary_union(no))
            area=poly(set_precision(poly(make_valid(area)),1e-6)); hunt.append(feat(area,site=sid,quality='good'))
            info[sid]={'acres':round(acres(area)),'units':len(mine),'c':{a:''.join(sorted({u[2].get('c',{}).get(a,'?') for u in mine if u[2]['hunt']=='Y'})) for a in FIELDS},'center':[round(v,5) for v in area.representative_point().coords[0]],'box':[round(v,5) for v in area.bounds]}
        else: info[sid]={'acres':0,'units':len(mine),'c':{},'center':[round(v,5) for v in unary_union(no).representative_point().coords[0]]}
    # pack the hunt codes into one short string, in FIELDS order
    for u in units:
        if u[2].get('c'): u[2]['c']=''.join(u[2]['c'].get(a,'?') for a in FIELDS)
    json.dump(info,open('data/map_info.json','w'),indent=0)
    json.dump({'type':'FeatureCollection','codes':list(FIELDS),'features':[feat(g,**p) for _,g,p in units if p['site']!='shawnee-national-forest']},open('public/data/units.json','w'),separators=(',',':'))
    json.dump({'type':'FeatureCollection','features':hunt},open('public/data/hunt.json','w'),separators=(',',':'))
    return sites,info
if __name__=='__main__':
    sys.path.insert(0,'scripts'); sites,info=build(); print('sites with boundaries',len(info),'of',len(sites)); print('without',[s['id'] for s in sites if s['id'] not in info])
    for f in('units','hunt'): print(f,os.path.getsize(f'public/data/{f}.json')//1024,'KB')
    import math
    for s in sites:
        i=info.get(s['id'])
        if not i: continue
        if s['center']:
            b=i.get('box') or i['center']*2; dx=max(b[0]-s['center'][0],0,s['center'][0]-b[2])*54; dy=max(b[1]-s['center'][1],0,s['center'][1]-b[3])*69
            if math.hypot(dx,dy)>3: print('FAR',s['id'],round(math.hypot(dx,dy)),'miles')
        a=int((s['acres'] or '0').replace(',','') or 0)
        if a>50 and not .6<(i['acres']+1)/a<1.6: print('ACRES',s['id'],'page',a,'map',i['acres'])
