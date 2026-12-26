import json,subprocess,re
from collections import Counter
B="https://edits.nationalmap.gov/arcgis/rest/services/PAD-US/PAD_US_4_1/MapServer/0/query"
def q(**p):
    p.setdefault('f','json'); a=['curl','-sS','--retry','3','-m','120',B]
    for k,v in p.items(): a+=['--data-urlencode',f'{k}={v}']
    return json.loads(subprocess.check_output(a))
if __name__=='__main__':
    fields='OBJECTID,Own_Type,Own_Name,Mang_Type,Mang_Name,Loc_Mang,Des_Tp,Loc_Ds,Unit_Nm,Loc_Nm,Agg_Src,GIS_Src,Src_Date,GIS_Acres,Pub_Access'
    rows=[];last=0
    while True:
        d=q(where=f"State_Nm='IL' AND OBJECTID>{last}",outFields=fields,returnGeometry='false',orderByFields='OBJECTID',resultRecordCount=2000)
        f=[x['attributes'] for x in d['features']]; rows+=f
        if not f: break
        last=f[-1]['OBJECTID']
    json.dump(rows,open('data/raw/padus_attr.json','w')); print(len(rows))
    print(Counter((r['Mang_Type'],r['Mang_Name']) for r in rows).most_common(20))
    print(Counter((r['GIS_Src'],r['Src_Date']) for r in rows if r['Mang_Type'] in('STAT','FED')).most_common(15))
    for k in ['Panther','Sangchris','Clinton','Carlyle','Crab Or','Rend','Kinkaid','Shawnee']:
        m=[r for r in rows if k.lower() in (r['Unit_Nm'] or '').lower() or k.lower() in (r['Loc_Nm'] or '').lower()]
        print(k,len(m),Counter((r['Unit_Nm'],r['Mang_Name'],r['Pub_Access']) for r in m).most_common(6), round(sum(r['GIS_Acres'] or 0 for r in m)))
