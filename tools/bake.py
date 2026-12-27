#!/usr/bin/env python3
"""Turns open map data into the small files in maps/ that the simulator loads.

  python3 tools/bake.py lagos

Reads Overture Maps (roads, buildings, water, land, airport layout), Copernicus GLO-30 heights and the OurAirports runway list, straight from their
public files, and keeps downloads in ./geo-cache. See MAPS.md for sources and licences. Needs: numpy scipy pillow shapely pyarrow requests tifffile imagecodecs pygeomag.
One map unit is 2 metres. x runs towards magnetic east and z towards magnetic south, so every heading in the game is the one on a chart."""
import sys,os,json,gzip,math,csv,struct,io
import numpy as np,shapely,requests
from shapely import affinity
from shapely.geometry import LineString,Polygon,box
from scipy import ndimage as nd
from PIL import Image,ImageDraw
import pyarrow.parquet as pq
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import overture as ov
CACHE=os.environ.get('GEO','geo-cache');os.makedirs(CACHE,exist_ok=True)
PL=json.load(open(os.path.join(HERE,'places.json')))
U=2.0;N=1024;RG=4096;MK=1024
def cached(name,f):
    p=f'{CACHE}/{name}.parquet'
    if not os.path.exists(p):
        q=f();pq.write_table(q,p)
    return pq.read_table(p)
def main(pid):
    P=PL[pid];lat0,lon0=P['centre'];SIZE=P.get('size',28672);HALF=SIZE/2;M=SIZE*U;CU=2 if SIZE<=32000 else 1.5 # road and house positions are kept as 16-bit steps of 1/CU
    from pygeomag import GeoMag
    var=GeoMag().calculate(glat=lat0,glon=lon0,alt=0,time=2026.9).d;V=math.radians(var);cv,sv=math.cos(V),math.sin(V)
    a=6378137.;e2=.00669437999014;s=math.sin(math.radians(lat0));w=math.sqrt(1-e2*s*s);ky=math.radians(1)*a*(1-e2)/w**3;kx=math.radians(1)*a/w*math.cos(math.radians(lat0))
    def fwd(c):
        c=np.asarray(c,float);e=(c[...,0]-lon0)*kx;n=(c[...,1]-lat0)*ky;return np.stack([(e*cv-n*sv)/U,-(e*sv+n*cv)/U],-1)
    def inv(x,z):
        X=x*U;Y=-z*U;e=X*cv+Y*sv;n=-X*sv+Y*cv;return lon0+e/kx,lat0+n/ky
    T=lambda g:shapely.transform(g,fwd)
    cs=[inv(sx*HALF*1.02,sz*HALF*1.02) for sx in(-1,1) for sz in(-1,1)];bb=(min(c[0] for c in cs),min(c[1] for c in cs),max(c[0] for c in cs),max(c[1] for c in cs));WORLD=box(-HALF,-HALF,HALF,HALF)
    print(pid,'variation',round(var,2),'box',[round(b,3) for b in bb])
    base={t:cached(f'{pid}_{t}',lambda t=t:ov.read(t,*bb)).to_pylist() for t in('water','land','land_cover','land_use','infrastructure')}
    for t in base:
        for r in base[t]:r['g']=T(shapely.from_wkb(r['geometry']))
    # ---- rasters
    def ras(gs,R,ss=1):
        im=np.zeros((R,R),bool);k=R/SIZE
        for g in gs:
            for q in([g] if g.geom_type=='Polygon' else getattr(g,'geoms',[])):
                if q.geom_type!='Polygon':continue
                q=q.intersection(WORLD.buffer(200)) if q.area>1e6 else q
                for p in([q] if q.geom_type=='Polygon' else getattr(q,'geoms',[])):
                    if p.geom_type!='Polygon' or p.is_empty:continue
                    x0,z0,x1,z1=[(b+HALF)*k for b in p.bounds];x0,z0=max(0,int(x0)-1),max(0,int(z0)-1);x1,z1=min(R,int(x1)+2),min(R,int(z1)+2)
                    if x1<=x0 or z1<=z0:continue
                    I=Image.new('1',(x1-x0,z1-z0));d=ImageDraw.Draw(I);f=lambda c:[((X+HALF)*k-x0-.5,(Z+HALF)*k-z0-.5) for X,Z in c]
                    d.polygon(f(p.exterior.coords),fill=1)
                    for h in p.interiors:d.polygon(f(h.coords),fill=0)
                    im[z0:z1,x0:x1]|=np.asarray(I)
        return im
    wat=[r['g'] for r in base['water'] if r['g'].geom_type in('Polygon','MultiPolygon') and r['class'] not in('swimming_pool','wastewater','basin','pond','fountain') and r['g'].area>1500]
    wat+=[r['g'].buffer(P.get('river',9)) for r in base['water'] if r['class']=='river' and r['g'].geom_type=='LineString']
    W=ras(wat,RG);sea=ras([r['g'] for r in base['water'] if r['subtype']=='ocean'],RG)
    W=nd.binary_opening(W,iterations=1)|sea;px=M/RG
    if P.get('inland'):sea[:]=False
    lab,n=nd.label(W);sz=np.bincount(lab.ravel());W&=~(np.isin(lab,np.nonzero(sz*px*px<P.get('minwater',30000))[0]))
    sd=nd.distance_transform_edt(~W)*px-nd.distance_transform_edt(W)*px # metres, positive on land
    LAKE=np.zeros_like(W)
    # ---- heights, from the Copernicus one-arcsecond tiles
    import tifffile
    ax=np.linspace(-HALF,HALF,N+1);X,Z=np.meshgrid(ax,ax);lo,la=inv(X,Z);D=np.zeros(X.shape)
    FN=192;fx_=np.linspace(-1.5*SIZE,1.5*SIZE,FN+1);FX,FZ=np.meshgrid(fx_,fx_);flo,fla=inv(FX,FZ);FD=np.zeros(FX.shape) # the country round the map, much coarser, so hills beyond its edge still stand on the horizon
    for ty in range(math.floor(fla.min()),math.floor(fla.max())+1):
        for tx in range(math.floor(flo.min()),math.floor(flo.max())+1):
            nm=f"Copernicus_DSM_COG_10_{'N' if ty>=0 else 'S'}{abs(ty):02d}_00_{'E' if tx>=0 else 'W'}{abs(tx):03d}_00_DEM";f=f'{CACHE}/{nm}.tif'
            if not os.path.exists(f):
                r=requests.get(f'https://copernicus-dem-30m.s3.amazonaws.com/{nm}/{nm}.tif',timeout=120)
                if r.status_code!=200:print('no tile',nm,r.status_code);continue
                open(f,'wb').write(r.content)
            t=tifffile.imread(f).astype('f4');h_,w_=t.shape;m=(np.floor(fla)==ty)&(np.floor(flo)==tx);FD[m]=nd.map_coordinates(nd.uniform_filter(t,11),[(ty+1-fla[m])*h_-.5,(flo[m]-tx)*w_-.5],order=1,mode='nearest')
            m=(np.floor(la)==ty)&(np.floor(lo)==tx)
            if not m.any():continue
            t=nd.gaussian_filter(t,P.get('smooth',1.2)) # the survey sees roofs and tree tops, so ease them out
            D[m]=nd.map_coordinates(t,[(ty+1-la[m])*h_-.5,(lo[m]-tx)*w_-.5],order=1,mode='nearest')
    # water that stands well above the sea is painted on the ground where it lies, and only water near sea level is cut out of the land
    k=RG/SIZE;lab,n=nd.label(W)
    if n:
        hi=nd.zoom(D,RG/(N+1),order=1)[:RG,:RG];md=nd.median(hi,lab,np.arange(n+1));up=np.isin(lab,np.nonzero(np.asarray(md)>P.get('lake',9))[0])&(lab>0)
        if P.get('inland'):up=lab>0
        LAKE=up;W&=~up;sd=(nd.distance_transform_edt(~W)-nd.distance_transform_edt(W))*px if W.any() else np.full(W.shape,1e5)
    S=nd.map_coordinates(nd.gaussian_filter(sd,1.5),[(Z+HALF)*k-.5,(X+HALF)*k-.5],order=1,mode='nearest')
    # ---- runways: Overture's drawing, checked against the OurAirports list
    rc=f'{CACHE}/runways.csv'
    if not os.path.exists(rc):open(rc,'wb').write(requests.get('https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/runways.csv',timeout=60).content)
    rows=list(csv.DictReader(open(rc,encoding='utf8')));RW=[]
    for ap in P['airports']:
        for name,el in ap['runways'].items():
            o=next(r for r in rows if r['airport_ident']==ap['icao'] and r['le_ident']==name.split('/')[0] and r['he_ident']==name.split('/')[1])
            A,B=[fwd([float(o[f'{q}_longitude_deg']),float(o[f'{q}_latitude_deg'])]) for q in('le','he')]
            c=[r['g'] for r in base['infrastructure'] if r['class']=='runway' and r['g'].geom_type=='LineString' and dict(r['source_tags'] or []).get('ref','').replace(' ','') in(name,'/'.join(name.split('/')[::-1])) and r['g'].distance(LineString([A,B]))<400]
            # a runway drawn in pieces is joined end to end
            if c:
                pts=np.concatenate([np.asarray(g.coords) for g in c]);d=(B-A)/np.hypot(*(B-A));t=pts@d;A2,B2=pts[t.argmin()],pts[t.argmax()]
            else:A2,B2=A,B
            el=el or (float(o['le_elevation_ft'])+float(o['he_elevation_ft']))/2*.3048;print('   level ground at',round(el,1),'m; published ends',o['le_elevation_ft'],o['he_elevation_ft'],'ft; survey says',[round(float(nd.map_coordinates(D,[[(c[1]+HALF)/SIZE*N],[(c[0]+HALF)/SIZE*N]],order=1)[0]),1) for c in(A2,B2)])
            L=float(o['length_ft'])*.3048;W_=float(o['width_ft'])*.3048;hd=lambda a,b:math.degrees(math.atan2(b[0]-a[0],-(b[1]-a[1])))%360
            print(f"  {ap['icao']} {name}: published {L:.0f} x {W_:.0f} m, drawn {np.hypot(*(B2-A2))*U:.0f} m, ends differ {np.hypot(*(A2-A))*U:.0f} and {np.hypot(*(B2-B))*U:.0f} m, magnetic heading {hd(A2,B2):.1f} against {hd(A,B):.1f}")
            u=P.get('trust',{}).get(name,'osm');A3,B3=(A2,B2) if u=='osm' else (A,B);mid=(A3+B3)/2;h=math.radians(hd(A3,B3))
            RW.append(dict(ap=ap['icao'],id=name.split('/'),x=round(mid[0],2),z=round(mid[1],2),h=round(h,5),len=round(L/U,1),wid=round(W_/U,1),elev=round(el/U,2)))
    # ---- ground: DEM, shore, then level ground along each runway
    F=P.get('floor',1.0);G=np.maximum(D/U,F);G=np.where(S>0,np.minimum(G,F*.35+S/U*P.get('shore',.028)),0);G=np.where(S<=0,np.maximum(S/U*.05,-9),G)
    for r in RW:
        fx,fz=math.sin(r['h']),-math.cos(r['h']);dx,dz=X-r['x'],Z-r['z'];al=dx*fx+dz*fz;lt=dx*-fz+dz*fx
        q=np.hypot(np.maximum(np.abs(al)-(r['len']/2+90),0),np.maximum(np.abs(lt)-70,0));t=np.clip(q/P.get('blend',330),0,1);t=t*t*(3-2*t);G=(r['elev']-.12)*(1-t)+G*t if P.get('blend')!=0 else G
    q=P.get('quant',.1);Hq=np.round(G/q).astype('<i2')
    # ---- what covers the ground: trees, houses, airfield grass, sand
    lc=base['land_cover'];cov=lambda *k:ras([r['g'] for r in lc if r['subtype'] in k and (r.get('cartography') or {}).get('min_zoom',8)>=8],RG)
    dn=lambda a:np.asarray(a,'f4').reshape(MK,RG//MK,MK,RG//MK).mean((1,3))
    bb_=cached(f'{pid}_bldbox',lambda:ov.read('building',*bb,['bbox','height','num_floors','class']));bx=bb_['bbox'].combine_chunks();f=lambda n:bx.field(n).to_numpy()
    c=fwd(np.stack([(f('xmin')+f('xmax'))/2,(f('ymin')+f('ymax'))/2],-1));wd=(f('xmax')-f('xmin'))*kx;dp=(f('ymax')-f('ymin'))*ky;ar=wd*dp*.72
    i=((c+HALF)/SIZE*MK).astype(int);ok=(i>=0).all(1)&(i<MK).all(1);den=np.zeros((MK,MK));np.add.at(den,(i[ok][:,1],i[ok][:,0]),np.minimum(ar[ok],6000));den=nd.gaussian_filter(den,.7)/((M/MK)**2)
    town=np.clip(den/.42,0,1);tree=np.clip(dn(cov('forest','mangrove'))+P.get('shrub',.45)*dn(cov('shrub'))+.35*dn(ras([r['g'] for r in base['land'] if r['subtype'] in('forest',)],RG)),0,1);wet=dn(cov('wetland','mangrove'));bare=dn(cov('barren'));crop=dn(cov('crop'))
    field=[r['g'] for r in base['infrastructure'] if r['class'] in('international_airport','airport','aerodrome','regional_airport','municipal_airport','military_airport','airfield','domestic_airport') and r['g'].geom_type in('Polygon','MultiPolygon')]
    field=[g for g in field if any(g.distance(shapely.Point(r['x'],r['z']))<200 for r in RW)];strip=[LineString([(r['x']-math.sin(r['h'])*(r['len']/2+70),r['z']+math.cos(r['h'])*(r['len']/2+70)),(r['x']+math.sin(r['h'])*(r['len']/2+70),r['z']-math.cos(r['h'])*(r['len']/2+70))]).buffer(75,cap_style='flat') for r in RW]
    ap_=dn(ras(field+strip,RG));beach=dn(ras([r['g'] for r in base['land'] if r['class'] in('beach','sand')],RG))
    sdm=nd.zoom(sd,MK/RG,order=1);seaD=nd.zoom(nd.distance_transform_edt(~sea)*px if sea.any() else np.full(sea.shape,1e6),MK/RG,order=1);sand=np.clip(np.maximum(beach,bare*(seaD<700))+np.clip(1-np.maximum(sdm,0)/70,0,1)*(seaD<160),0,1)
    q4=lambda a,n=5,s=.8:np.round(np.round(np.clip(nd.gaussian_filter(a.astype('f4'),s),0,1)*n)*(15//n)).astype('u1');mask=np.stack([q4(town)<<4|q4(np.maximum(tree,.5*wet)),q4(ap_,15,.4)<<4|q4(sand),q4(crop,3,1.5)<<4|q4(wet,3,1.5),q4(dn(LAKE),15,.4)<<4])
    # ---- roads
    seg=cached(f'{pid}_segment',lambda:ov.read('segment',*bb,['geometry','bbox','class','subtype','road_flags'])).to_pylist();KL={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'unclassified':5,'residential':5};AF=shapely.unary_union(field+strip);NEAR=AF.buffer(P.get('streets',450));MID=AF.buffer(4500);rd=[];rp=[]
    by={}
    for r in seg:
        k_=KL.get(r['class']) if r['subtype']=='road' else 6 if r['subtype']=='rail' and r['class']=='standard_gauge' else None
        if k_ is None:continue
        g=T(shapely.from_wkb(r['geometry']));br=any('is_bridge' in (f_['values'] or []) for f_ in (r['road_flags'] or []))
        if any('is_tunnel' in (f_['values'] or []) for f_ in (r['road_flags'] or [])):continue
        if k_==5 and not g.intersects(NEAR) or k_==4 and not g.intersects(MID):continue
        by.setdefault((k_,br),[]).append(g)
    for (k_,br),gs in sorted(by.items()):
        g=shapely.line_merge(shapely.unary_union(gs)).simplify(3 if k_>3 else 5).intersection(WORLD)
        for l in([g] if g.geom_type=='LineString' else getattr(g,'geoms',[])):
            if l.geom_type!='LineString' or l.length<(60 if k_<4 else 25):continue
            cc=np.round(np.asarray(l.coords)*CU).astype(int);rd.append((k_|(8 if br else 0),len(cc)));rp.append(cc)
    print('  roads',len(rd),'points',sum(n for _,n in rd))
    # ---- buildings: real footprints near the airfields, then the big and the tall ones further out
    near_=[]
    for j,ap in enumerate(P['airports']):
        rs=[r for r in RW if r['ap']==ap['icao']];xs=[inv(r['x']+sx*1.0*(r['len']/2+900),r['z']+sz*(r['len']/2+900)) for r in rs for sx in(-1,1) for sz in(-1,1)];b4=(min(q[0] for q in xs),min(q[1] for q in xs),max(q[0] for q in xs),max(q[1] for q in xs))
        near_+=cached(f'{pid}_bld{j}',lambda:ov.read('building',*b4,['geometry','bbox','height','num_floors','class','names'])).to_pylist()
    INF=base['infrastructure'];AP=[r for r in INF if r['class']=='apron' and r['g'].geom_type in('Polygon','MultiPolygon')];APU=shapely.unary_union([r['g'] for r in AP]) if AP else Polygon();FIELD=shapely.unary_union(field) if field else AF
    cells={};big=[];feat=[]
    CELL=P.get('house',22)
    from shapely.strtree import STRtree
    gg=T(np.array([shapely.from_wkb(r['geometry']) for r in near_],dtype=object)) if near_ else [];cen=shapely.centroid(gg);DA=shapely.distance(cen,AF);DF=shapely.contains(FIELD,cen);DP=shapely.distance(gg,APU) if AP else np.full(len(gg),1e9);ONA=shapely.contains(APU,cen) if AP else np.zeros(len(gg),bool);area=shapely.area(gg)
    keep=shapely.unary_union([s_.buffer(-1) for s_ in strip])
    onrw=shapely.intersects(gg,keep)
    for r,g,ce,da,inn,da2,A_,bad,ona in zip(near_,gg,cen,DA,DF,DP,area,onrw,ONA):
        if bad or ona and 'erminal' not in ((r['names'] or {}).get('primary') or '') and r['class']!='hangar' and A_<900 or da>P.get('reach',420):continue
        h=r['height'] or (r['num_floors'] or 0)*3.3 or None;nm=(r['names'] or {}).get('primary') or ''
        if g.geom_type!='Polygon':g=max(g.geoms,key=lambda q:q.area) if hasattr(g,'geoms') else g
        term='erminal' in nm and inn or (da2<14 and A_>250) or (inn and r['class']=='hangar' and A_>150)
        if term and 'Oshodi' not in nm:feat.append(dict(k=1 if r['class']=='hangar' or 'erminal' not in nm else 2,h=round((h or (15 if 'erminal' in nm else 11 if A_>400 else 7))/U,1),n=nm if 'erminal' in nm else '',p=np.round(np.asarray(g.simplify(1.2).exterior.coords)[:-1]*2).astype(int)));continue
        if A_>180:big.append((g,h,A_));continue
        i=(int(ce.x//CELL),int(ce.y//CELL));o=cells.setdefault(i,[0,None,0,0,0,h]);o[0]+=A_
        if o[1] is None or A_>o[1].area:o[1]=g
        o[2]+=ce.x*A_;o[3]+=ce.y*A_
    BL=[]
    def put(g,h,A_,cx=None,cz=None):
        r=g.minimum_rotated_rectangle
        if r.geom_type!='Polygon':return
        p=np.asarray(r.exterior.coords);e1,e2=p[1]-p[0],p[2]-p[1];a_,b_=np.hypot(*e1),np.hypot(*e2)
        if min(a_,b_)<.5:return
        f_=math.sqrt(min(3.2,max(.5,A_/max(a_*b_,.1))));an=math.atan2(e1[1],e1[0])%math.pi;c_=r.centroid
        BL.append((round((c_.x if cx is None else cx)*CU),round((c_.y if cz is None else cz)*CU),min(255,max(3,round(a_*f_*2))),min(255,max(3,round(b_*f_*2))),round(an/math.pi*255),min(255,max(3,round(h/U*2)))))
    rnd=np.random.RandomState(7)
    for (i,j),o in cells.items():put(o[1],o[5] or 3.6+rnd.rand()**1.6*8.5,o[0],o[2]/o[0],o[3]/o[0])
    for g,h,A_ in big:put(g,h or (7+rnd.rand()*6 if A_>500 else 6+rnd.rand()*9),A_)
    n1=len(BL);hh=np.nan_to_num(bb_['height'].to_numpy(zero_copy_only=False).astype(float));fl=np.nan_to_num(bb_['num_floors'].to_numpy(zero_copy_only=False).astype(float));hh=np.maximum(hh,fl*3.3);pt=shapely.points(c);dA=shapely.distance(pt,AF)
    far=ok&(dA>P.get('reach',420))&(S.shape[0]>0)
    sel=far&((hh>=16)|(ar>P.get('bigfar',2600))&(dA<7500));idx=np.nonzero(sel)[0]
    if len(idx)>P.get('maxfar',2600):idx=idx[np.argsort(-(hh[idx]*60+np.minimum(ar[idx],9000)/ (1+dA[idx]/3000)))[:P.get('maxfar',2600)]]
    for j in idx:
        h=hh[j] or 8+rnd.rand()*5;BL.append((round(c[j,0]*CU),round(c[j,1]*CU),min(255,max(3,round(wd[j]*.86))),min(255,max(3,round(dp[j]*.86))),0,min(255,max(3,round(h)))))
    print('  buildings near',n1,'far',len(BL)-n1,'airport',len(feat))
    # ---- airport paint: taxiways, aprons, stands
    tw=[]
    for r in INF:
        if r['class'] in('taxiway','taxilane') and r['g'].geom_type=='LineString' and r['g'].distance(AF)<100:
            t=dict(r['source_tags'] or []);tw.append(dict(r=t.get('ref',''),w=round(float(t.get('width') or (23 if r['class']=='taxiway' else 15))/U,1),p=np.round(np.asarray(r['g'].simplify(.6).coords)*2).astype(int)))
    # aprons, with the narrow strips between the paving and the terminal walls filled in, since planes park across them
    aps=[];gg=[g for r in AP for g in([r['g']] if r['g'].geom_type=='Polygon' else r['g'].geoms) if g.distance(AF)<200]
    if gg:
        u=shapely.unary_union(gg);hl=[Polygon(np.asarray(f['p'])/2).buffer(0) for f in feat];w=shapely.unary_union([u]+[h for h in hl if h.distance(u)<9]).buffer(9,join_style='mitre').buffer(-9,join_style='mitre')
        for g in([w] if w.geom_type=='Polygon' else w.geoms):
            if g.area>200:aps.append(dict(n='',p=np.round(np.asarray(g.simplify(.8).exterior.coords)[:-1]*2).astype(int)))
    gates=[dict(r=dict(r['source_tags'] or []).get('ref',''),p=np.round(np.asarray(r['g'].centroid.coords)*2).astype(int)) for r in INF if r['class'] in('airport_gate','parking_position') and r['g'].distance(AF)<200]
    J=lambda L:[{**o,'p':[int(v) for v in np.asarray(o['p']).ravel()]} for o in L]
    head=dict(id=pid,cu=CU,size=SIZE,n=N,q=q,mk=MK,var=round(var,2),centre=[lat0,lon0],runways=RW,taxiways=J(tw),aprons=J(aps),gates=J(gates),halls=J(feat),roads=[len(rd),int(sum(n for _,n in rd))],buildings=len(BL),near=n1,far=dict(n=FN,size=SIZE*3,q=2),release=ov.REL)
    d=np.diff(Hq,axis=1,prepend=0).astype('<i2');d0=d.view('u1').reshape(-1,2);rpts=np.concatenate(rp).astype('<i4');rdl=rpts.copy();o=0
    for _,n in rd:rdl[o+1:o+n]=np.diff(rpts[o:o+n],axis=0);o+=n
    # road steps can be long, so they are kept in full
    ba=np.array(BL,'<i4');ba=ba[np.lexsort((ba[:,0]//800,ba[:,1]//800))] if 0 else ba
    FG=np.where(FD<.6,-9,np.maximum(FD/U,1));FG=np.round(FG/2).astype('<i2');fd_=np.diff(FG,axis=1,prepend=0).astype('<i2').view('u1').reshape(-1,2)
    parts=[d0[:,0].tobytes(),d0[:,1].tobytes(),mask.tobytes(),np.array(rd,'<u2').tobytes(),rdl[:,0].astype('<i2').tobytes(),rdl[:,1].astype('<i2').tobytes(),ba[:,0].astype('<i2').tobytes(),ba[:,1].astype('<i2').tobytes(),ba[:,2:].astype('u1').T.tobytes(),fd_[:,0].tobytes(),fd_[:,1].tobytes()]
    hj=json.dumps(head,separators=(',',':')).encode();hj+=b' '*(-len(hj)%4);raw=struct.pack('<I',len(hj))+hj+b''.join(parts);out=os.path.join(HERE,'..','maps',pid+'.bin');os.makedirs(os.path.dirname(out),exist_ok=True);gz=gzip.compress(raw,9,mtime=0);open(out,'wb').write(gz)
    print('  file',len(gz)//1024,'KB from',len(raw)//1024,'KB; parts',[len(gzip.compress(p,6))//1024 for p in parts],'head',len(gzip.compress(hj))//1024)
    np.savez_compressed(f'{CACHE}/{pid}_dbg.npz',H=Hq*q,town=town,tree=tree,ap=ap_,sand=sand,W=W[::4,::4],lake=LAKE[::4,::4],far=FG*2)
if __name__=='__main__':
    for p in sys.argv[1:]:main(p)
