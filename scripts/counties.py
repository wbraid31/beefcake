"""County shapes for picking the right county map. Writes public/data/counties.json"""
import sys; sys.path.insert(0,'scripts')
from boundaries import *
import shapely
CO='https://data.isgs.illinois.edu/arcgis/rest/services/Reference/Illinois_State_and_County_Boundaries/MapServer/1'
C=[f for f in q(CO,where='1=1',outFields='COUNTY_NAME')['features'] if f['geometry']]; geo=[make_valid(shape(c['geometry'])) for c in C]
try: geo=list(shapely.coverage_simplify(geo,.0006))
except Exception as e: print('plain simplify',e); geo=[g.simplify(.0006) for g in geo]
r=lambda g:[[[round(x,4),round(y,4)] for x,y,*_ in ring.coords] for ring in [g.exterior]]
out=[[c['properties']['COUNTY_NAME'].title(),[r(p) for p in sorted(getattr(g,'geoms',[g]),key=lambda p:-p.area) if p.geom_type=='Polygon' and p.area>1e-5]] for c,g in zip(C,geo)]
json.dump(sorted(out),open('public/data/counties.json','w'),separators=(',',':')); print(len(out),os.path.getsize('public/data/counties.json')//1024,'KB',[n for n,_ in out][:5])
