"""Which state-map units belong to which site page. (map name, unit name pattern or None). Hand-checked where names differ."""
import re
M='Mississippi River Area - '
HAND={'batchtown-sfwa':[('Mississippi River Area','^Batchtown')],'bluff-lakes-fl':[('Bluff Lakes',None)],'burning-star-sfwa':[('Burning Star No. 5',None)],'calhoun-point-fl':[(M+'Calhoun',None)],'cave-in-rock-sp-kaegi-tract':[('Cave-In-Rock',None)],
'diamond-hurricane':[(M+'Diamond Island',None),(M+'Hurricane Island',None),(M+'Mortland Island',None),(M+'Godar Rest Area',None),(M+'Crader Island',None)],'dog-island-swma':[],'city-of-carbondale-cedar-lake':[],'rip-rap-landing-swma':[(M+'Dog Island',None)],'braidwood-lake-sfwa':[('Mazonia-Braidwood','^Braidwood Lake')],'mazonia-sfwa':[('Mazonia-Braidwood','^(?!Braidwood Lake)')],'cedar-draper-bluff':[('Ferne Clyffe','Cedar|Draper')],'ferne-clyffe-sp':[('Ferne Clyffe','^(?!Cedar|Draper)')],'ilo-dillin-sha':[('Mackinaw River','^Ilo')],'larry-d-closson-sha':[('Walnut Point','^Hickory')],'walnut-point-sp':[('Walnut Point','^(?!Hickory)')],'rauchfuss-hill-sra':[('Golconda Marina',None)],'salt-creek-wma':[('Clinton Lake','^Salt Creek')],'clinton-lake-sra':[('Clinton Lake','^(?!Salt Creek)')],'siloam-springs-state-park-fall-creek-unit':[('Fall Creek Scenic Overlook',None)],'edward-r-madigan-sp':[('Edward R. Madigan',None)],'embarras-river-bottoms-sha':[('Embarras River Bottoms',None)],
'fort-de-chartres-historic-site':[('Fort de Chartes',None)],'fort-kaskaskia-historic-site':[('Fort Kaskaskia',None)],'fuller-lake-swma':[(M+'Fuller Lake',None)],'glades-swma':[(M+'Glades',None),(M+'Twelve Mile Island',None)],'henry-allen-gleason-np':[('Henry Allan Gleason',None)],
'horseshoe-lake-gabaret-mosenthein-chouteau-islands':[('Chouteau Island',None)],'horseshoe-lake-sfwa':[('Horseshoe Lake-Alexander',None)],'manito-pha':[('Manito',None)],'maxine-loy-lwr':[('Prairie Ridge-Marion','Maxine Loy')],'meeker-sha':[('Cecil E. Meeker',None)],'nauvoo-sp-max-rowe-unit':[('Max and Edward Rowe',None)],'perdueville-pha':[('Perdueville',None)],
'piasa-island-swma':[(M+'Piasa Island',None)],'reds-landing-swma':[(M+"Red's Landing",None)],'stump-lake-wma':[(M+'Stump Lake',None)],'revis-hill-prairie-np':[('Revis Hill Prairie',None)],'vesely-wilmington-shrub-prairie-sna':[('Wilmington Shrub Prairie',None)],'buffalo-rock-sp':[('Buffalo Rock',None)],'donnelley-sfwa':[('Donnelley',None)],'donnelley-sfwa-putnam-co-unit':[('Putnam County',None)],
'pyramid-sra-captain-unit':[('Pyramid','^Captain')],'pyramid-sra-denmark-unit':[('Pyramid','^Denmark')],'pyramid-sra-east-conant-unit':[('Pyramid','^East Conant')],'pyramid-sra-galum-unit':[('Pyramid','^Galum')],'pyramid-sra':[('Pyramid','^(Main Park)?$')],
'ray-norbut-sfwa-dutch-creek-unit':[('Ray Norbut','^Dutch')],'ray-norbut-sfwa-east-hannibal-unit':[('Ray Norbut','^East Hann')],'ray-norbut-sfwa':[('Ray Norbut','^(Big Blue|Blue Creek|Main|$)')],'rend-lake-fl':[],'shelbyville-fl':[],
'shelbyville-sfwa-kaskaskia-unit':[('Shelbyville','Kask|Fish|Jon|McGee|North Dunn')],'shelbyville-sfwa-okaw-unit':[('Shelbyville','Okaw|Carrs')],'siloam-springs-sp':[('Siloam Springs','^(?!Buckhorn)')],'siloam-springs-state-park-buckhorn-unit':[('Siloam Springs','^Buckhorn')],
'weinberg-king-sp-cecil-white-unit':[('Cecil White Prairie',None)],'weinberg-king-sp-scripps-unit':[('Weinberg-King','^Scripps')],'weinberg-king-sp-spunky-bottoms-unit':[('Weinberg-King','^Spunky')],'weinberg-king-sp':[('Weinberg-King','^(Little|Main|$)')],'weldon-springs-sp-piatt-county-unit':[('Piatt County Unit',None)],'cahokia-mounds-state-historic-site':[('Cahokia Mounds',None)]}
CUT=r'state (fish and wildlife area|recreation area|natural area|habitat area|historic site|park|forest)|pheasant habitat area|saint'
norm=lambda s:re.sub(r'[^a-z0-9]','',re.sub(CUT,'',s.lower().replace('%27',"'")))
def assign(sites,props):
    names={norm(p['Name']):p['Name'].strip() for p in props if (p['Name'] or '').strip()}; out={}
    for s in sites:
        if s['id'] in HAND: out[s['id']]=HAND[s['id']]; continue
        c=[x for x in (s['mapname'],s['name']) if x]; m=next((names[norm(x)] for x in c if norm(x) in names),None)
        if not m: # one clear prefix match only, e.g. "Dug Hill" or "Rip-Rap Landing"
            p={v for k,v in names.items() for x in c if len(norm(x))>=5 and (k.startswith(norm(x)) or norm(x).startswith(k) and len(k)>=6)}; m=p.pop() if len(p)==1 else None
        if m: out[s['id']]=[(m,None)]
    return out
