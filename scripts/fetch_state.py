"""Read-only download of the state hunting map into data/raw. Never sends changes."""
import sys; sys.path.insert(0,'scripts')
from boundaries import *
G='https://gis.prairie.illinois.edu/arcgis/rest/services/OMLP/'
for name,url,oid,w in [('units',G+'FedAid_and_LandUse/FeatureServer/19','OBJECTID','1=1'),('sitebounds',G+'OMLP_Parcel_Fabric_No_LandUse/FeatureServer/57','OBJECTID','RetiredByRecord IS NULL'),('zones','https://services.arcgis.com/b9DHj1BjfdLLFv11/arcgis/rest/services/Disolve16Dec2026_shp/FeatureServer/0','FID','1=1')]:
    f=pages(url,oid,w); json.dump(f,open(f'data/raw/{name}.json','w')); print(name,len(f),os.path.getsize(f'data/raw/{name}.json')//1048576,'MB',flush=True)
