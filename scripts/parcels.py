"""The list of free county property maps. Writes public/data/parcels.json. To add a county, add a line: name | map address | id field | owner fields.
Owner fields joined with + make one name (first, middle, last). With , they are separate owners. Leave blank if the county only shares lines.
The fifth part is the month the county last updated that map, from the map's own record (checked December 27, 2026).
Only given when it is a year or so old, so the app can warn about it."""
import json
S='https://services%s.arcgis.com/%s/arcgis/rest/services/%s'
s=lambda n,org,rest:S%(n,org,rest)
ROWS=[l.split('|') for l in f"""
Adams|{s(3,'BXTAaNPMn1VANOeH','Adams_County_Base_Data/FeatureServer/4')}|OBJECTID|OwnerName
Bond|{s('','VbP0KHITyLTMBTy3','Parcels/FeatureServer/0')}|OBJECTID_1|owner1_name,owner2_name
Boone|https://maps.boonecountyil.org/arcgis/rest/services/Boone_Sales_Locator/Devnet_Parcels/MapServer/0|OBJECTID|owner1_name,owner2_name
Brown|{s(1,'aHxsJXn8GAlRIIIg','Parcels/FeatureServer/2')}|OBJECTID|owner1_name,owner2_name
Bureau|{s(7,'LiP3SciiR8VBXvcO','Parcel_Owners/FeatureServer/0')}|OBJECTID|PrimaryName
Champaign|{s('','tpnvcOxxttZuMwYB','bike_share_public_WFL1/FeatureServer/41')}|OBJECTID||January 2025
Christian|{s('','Xn3XOQd1zDlYr9z7','Parcels/FeatureServer/0')}|OBJECTID|PrimaryName
Clark|{s(5,'9Z9r3rLUCq0SjsRb','Clark_County_Parcels/FeatureServer/0')}|FID|owner1_nam,owner2_nam|April 2024
Clay|{s('','4YineAQdtmx0tv46','Parcels_Clay/FeatureServer/0')}|OBJECTID|TSC_Owner1|February 2024
Clinton|{s(3,'gnvxvf9aoRBjW15Q','Parcel_Poly_ClintonIL/FeatureServer/0')}|OBJECTID|TSC_Owner1
Coles|{s(2,'MgTN1xrZnaahv1AF','ColesParcels121726/FeatureServer/2')}|FID|owner1_nam
Cook|https://gis.cookcountyil.gov/traditional/rest/services/cookVwrDynmc/MapServer/71|OBJECTID|
Cumberland|{s(3,'wLNQBWR5Fy6KPoGg','Parcel_CumberlandIL/FeatureServer/0')}|OBJECTID|owner1_name,owner2_name
Dekalb|{s(7,'hEXJrPwm89CLXBYe','DeKalbIL_Parcels/FeatureServer/0')}|OBJECTID|Owner
Dewitt|{s('','4YineAQdtmx0tv46','Parcel_DeWittIL/FeatureServer/0')}|ObjectId|PrimaryName
Douglas|{s(3,'HXjsHxkFFcZquC8P','Parcels/FeatureServer/0')}|FID|owner1_nam
Edgar|{s(5,'6VdFeKk2GI4rFk2D','Reach_Parcels/FeatureServer/0')}|OBJECTID|Name1,Name2
Edwards|{s(5,'anr3PwUmzQdlCbyr','REACHParcels/FeatureServer/0')}|OBJECTID|OwnerName,SecondOwnerName
Fayette|{s(6,'Z4Q9ZsVmYEJy5ct5','Parcels_Fayette2/FeatureServer/0')}|OBJECTID|Name1,Name2
Ford|{s(6,'rdrF6CgpwvNG5KF2','Parcels/FeatureServer/2')}|OBJECTID|Taxpayer
Franklin|{s(7,'gb3yKpyyBmugDAn1','Parcel_Franklin/FeatureServer/0')}|OBJECTID|owner1_nam,owner2_nam
Fulton|{s(7,'O9Z7JkIFFJ6nOIIq','Parcels/FeatureServer/0')}|OBJECTID_12|owner1_nam,owner2_nam|May 2024
Greene|{s(1,'ivsyBnYvCqD5QZwO','REACH_Parcels_Greene/FeatureServer/2')}|OBJECTID|OwnerName|November 2024
Grundy|https://maps.grundyco.org/arcgis/rest/services/CountyWebsiteMaps/CountyParcelsBaseLayer_SPIE/MapServer/0|Grundy_Master.SDEDATA.Parcel_Poly.OID|GrundyParcels.dbo.GISParcelsLegalDescriptionIncluded.taxname
Hamilton|{s(3,'49YxBsMNEjT1wN6z','Parcels_Hamilton2/FeatureServer/0')}|OBJECTID|Name1,Name2
Hancock|{s(6,'BN5dINZZvv0oeIev','Hancock_Parcel/FeatureServer/54')}|OBJECTID|owner1_name,owner2_name
Henry|{s('','4YineAQdtmx0tv46','Parcel_Henry/FeatureServer/0')}|OBJECTID|owner_name
Iroquois|{s(6,'6FZQl5a5SiSFMv8P','Parcels/FeatureServer/0')}|OBJECTID|Owner
Jackson|{s(1,'23PZWuLADSqYBEO7','Reach_Parcels/FeatureServer/2')}|OBJECTID|Owner
Jasper|{s(3,'11E0zsJ2JyIebDzH','REACH_Parcels/FeatureServer/0')}|OBJECTID|owner1_name
Jefferson|{s('','4YineAQdtmx0tv46','Parcel_JeffersonIL2/FeatureServer/0')}|OBJECTID|owner1_name
Jersey|{s(5,'4E4kKjeF2wUJQ8Fi','Parcel_JerseyIL/FeatureServer/0')}|OBJECTID|owner1_name,owner2_name
Johnson|{s(2,'kVhBUtzgRFJZxuuX','JohnsonIL_Parcels_(1)/FeatureServer/0')}|FID|owner1_nam,owner2_nam
Kane|{s(1,'oRKmdBXD6EbdmVgJ','KaneCo_IL_Parcels/FeatureServer/0')}|OBJECTID|TaxName
Kankakee|{s(3,'VYrEjSsDHxMxl6fT','Kankakee_Parcels/FeatureServer/2')}|FID|owner1_nam,owner2_nam
Kendall|https://maps.co.kendall.il.us/server/rest/services/Hosted/Current_Cadastral_Features/FeatureServer/1|objectid|owner_name
Lake|{s(3,'HESxeTbDliKKvec2','OpenData_ParcelPolygons/FeatureServer/0')}|OBJECTID|taxpayer_name
Lasalle|{s('','sLe4VrKqV1JxToKz','Tax_Parcel_Buildings_La_Salle/FeatureServer/24')}|FID|TAXNAME|December 2024
Lawrence|{s(2,'AtoBX9sHdZu4i3gx','Parcels/FeatureServer/0')}|OBJECTID|Owner
Lee|{s(5,'JWj1A2PtNVQG9vfS','Parcel_Polygons_122326/FeatureServer/0')}|OBJECTID|dbo_gis_data_owner1_name,dbo_gis_data_owner2_name
Logan|{s('','pPTAs43AFhhk0pXQ','Logan_County_Parcels/FeatureServer/11')}|OBJECTID|owner1_name,owner2_name
Macon|{s(1,'a3k0qIja5SolIRYR','Parcels2021/FeatureServer/1')}|FID|
Macoupin|{s('','LYDdxoqTV7fw9teL','County_Parcels_Selectable_InHouse_Test/FeatureServer/1')}|OBJECTID|owner1_name,owner2_name
Madison|{s('','Z0kKj2K728ngqqrp','County_Parcels/FeatureServer/12')}|OBJECTID|OWN_FULL
Marion|{s(8,'bcQYzj0jmLWRU0zq','REACH_Parcels/FeatureServer/0')}|OBJECTID|owner1_name,owner2_name
Marshall|{s('','4YineAQdtmx0tv46','Parcel_MarshallIL/FeatureServer/0')}|OBJECTID|PrimaryName
Massac|{s(7,'BDZP61z0a0OeR13M','ReachParcels/FeatureServer/0')}|OBJECTID|Owner
Mcdonough|{s(1,'Ggva1SWphWGX4bb8','ParcelsRoads/FeatureServer/1')}|OBJECTID|owner1_name|December 2023
Mchenry|{s(1,'6iYC5AXXYapRVNzl','McHenry_County_TaxParcels/FeatureServer/0')}|OBJECTID|Owner
Mclean|{s(3,'ZntpsilxOye7y1YF','Parcels_12092026/FeatureServer/0')}|OBJECTID|first_name+last_name
Mercer|{s(1,'p5CKEkDVdYePfy0g','Parcel/FeatureServer/39')}|OBJECTID|owner1_name,owner2_name|September 2023
Monroe|{s('','AZVIEb4WFZST2UYx','Parcels2019/FeatureServer/0')}|OBJECTID|Owner
Morgan|{s(3,'95PFahBF8eyGEfuc','TaxParcels/FeatureServer/0')}|OBJECTID_1|owner1_nam
Peoria|{s('','iPiPjILCMYxPZWTc','Tax_Parcels/FeatureServer/5')}|OBJECTID|owner_name
Perry|{s(2,'kVhBUtzgRFJZxuuX','Pinckneyville_Enterprise_Boundary/FeatureServer/3')}|OBJECTID_1|owner1_nam|April 2022
Piatt|{s(9,'OjHfU34Et3kVRT5y','IL_Piatt_County_Parcels_gdb/FeatureServer/0')}|OBJECTID|OWNER|February 2025
Putnam|{s(6,'Z2F3lckKXNBvWQZU','Parcel/FeatureServer/1')}|OBJECTID|OwnerName
Randolph|{s(5,'pweYHqdOby1TE9DD','PublishedFabric/FeatureServer/0')}|FID|owner1_nam,owner2_nam
Rock Island|{s(9,'6FnscPPlUa9DXXOk','Parcels/FeatureServer/0')}|OBJECTID|owner1_name
Sangamon|https://sangis.co.sangamon.il.us/server/rest/services/SangamonCountyEPL/MapServer/1|OID|Owner1,Owner2
Schuyler|{s(9,'6WBCrIMyoycGocqb','Parcel_Schuyler3/FeatureServer/0')}|OBJECTID|owner1_name,owner2_name
Shelby|{s(6,'nVxsrc8f8eCUeWXM','REACH_Parcels/FeatureServer/0')}|OBJECTID|PrimaryName
St. Clair|https://arcgispublicmap.co.st-clair.il.us/server/rest/services/SCC_parcel_map_data/MapServer/29|objectid|owner
Stark|{s(6,'IMZwRRU1qL5MDxBH','LandParcels_Public_View/FeatureServer/1')}|OBJECTID|PrimaryName
Tazewell|{s('','LIEind9C2d6XYeOY','SchoolDistrictsOct2015/FeatureServer/3')}|OBJECTID||October 2015
Union|{s(5,'72ZZon8FQb6nYtKt','UnionIL_Parcels/FeatureServer/0')}|FID|owner1_nam|May 2021
Vermilion|{s(6,'am689ZyfXfdo9vCK','ReachParcels/FeatureServer/0')}|OBJECTID|Owner
Wabash|{s(7,'d0oAi0xAdGJbaKk8','WabashCountyIL_BeaconUpdated/FeatureServer/3')}|OBJECTID|
Warren|{s(9,'RIfeUk3WiZQO2Wv1','parcels/FeatureServer/0')}|OBJECTID_1|Name1,Name2|March 2023
Washington|{s('','4YineAQdtmx0tv46','Parcel_WashingtonIL/FeatureServer/0')}|OBJECTID|Owner_Name_1,Owner_Name_2
Wayne|{s(3,'uPUVi2srVxNIkSU7','Parcel_WayneIL/FeatureServer/0')}|OBJECTID|Name1,Name2
White|{s('','4YineAQdtmx0tv46','Parcel1_WhiteIL/FeatureServer/0')}|OBJECTID|Primary_Owner,Secondary_Owner|November 2024
Whiteside|{s('','l0M0OC6J9QAHCiGx','Tax_Parcels_Ver_2_Parcels_Only/FeatureServer/0')}|OBJECTID|OWNERNME1,OWNERNME2
Williamson|{s('','1c5zzRZ19j1iEhtx','Ownership_Parcels_view/FeatureServer/0')}|FID||September 2025
Winnebago|{s(9,'s8vOzt2hgxqrWawQ','Parcels_and_Addresses/FeatureServer/1')}|OBJECTID|OwnerFirstName+OwnerMiddleInit+OwnerLastName+OwnerSuffix
Woodford|{s(1,'iOG1OLysrxLAswZi','Parcels_with_Devnet_Public_View/FeatureServer/36')}|OBJECTID|Owner_Name_1,Owner_Name_2
""".strip().split('\n')]
# Found, but their terms say no outside use without written permission. Do not add these without it.
# Terms are unclear, so squares from these are never kept on the phone.
NOSTORE=['Peoria']
PERMISSION=['Effingham','Will','Dupage']
out={}
for r in ROWS:
    own=[x for x in r[3].replace('+',',').split(',') if x]; out[r[0]]={'url':r[1],'id':r[2],'own':own,**({'join':1} if '+' in r[3] else {}),**({'old':r[4]} if len(r)>4 else {}),**({'nostore':1} if r[0] in NOSTORE else {})}
have={n for n,_ in json.load(open('public/data/counties.json'))}; assert not set(out)-have,set(out)-have
json.dump({'counties':out,'permission':PERMISSION},open('public/data/parcels.json','w'),separators=(',',':'))
print(len(out),'counties,',sum(1 for v in out.values() if v['own']),'with owners. None yet:',sorted(have-set(out)))
