# ov.py name w s e n type...   reads the part of Overture Maps inside a box, straight from its public files
import sys,io,re,json,requests,threading,pickle,os
import pyarrow.parquet as pq,pyarrow as pa,pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor
REL='2026-12-16.0';B='https://overturemaps-us-west-2.s3.amazonaws.com/'
TH=dict(infrastructure='base',land='base',land_use='base',land_cover='base',water='base',building='buildings',segment='transportation',place='places')
loc=threading.local()
def S():
    if not hasattr(loc,'s'):loc.s=requests.Session()
    return loc.s
def get(u,a,b):
    for i in range(4):
        try:
            r=S().get(u,headers={'Range':f'bytes={a}-{b-1}'},timeout=60);r.raise_for_status();return r.content
        except Exception as e:
            if i==3:raise
class F(io.RawIOBase):
    def __init__(s,u,n,tail=None):s.u,s.n,s.p,s.t=u,n,0,tail
    def readable(s):return True
    def seekable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0):s.p=o if w==0 else s.p+o if w==1 else s.n+o;return s.p
    def read(s,k=-1):
        if k is None or k<0:k=s.n-s.p
        a,b=s.p,min(s.n,s.p+k);s.p=b
        if a>=b:return b''
        if s.t is not None and a>=s.n-len(s.t):o=a-(s.n-len(s.t));return s.t[o:o+b-a]
        return get(s.u,a,b)
def keys(t):
    out=[];tok=None
    while 1:
        q=f"{B}?list-type=2&prefix=release/{REL}/theme={TH[t]}/type={t}/"+(f"&continuation-token={requests.utils.quote(tok,safe='')}" if tok else '')
        x=S().get(q,timeout=60).text;out+=[(k,int(n)) for k,n in re.findall(r'<Key>([^<]+\.parquet)</Key>.*?<Size>(\d+)</Size>',x)]
        m=re.search(r'<NextContinuationToken>([^<]+)',x)
        if not m:return out
        tok=m.group(1)
def index(t):
    p=f'idx_{t}.pkl'
    if os.path.exists(p):return pickle.load(open(p,'rb'))
    def one(kn):
        k,n=kn;u=B+k;tl=get(u,max(0,n-65536),n);m=int.from_bytes(tl[-8:-4],'little')+8
        if m>len(tl):tl=get(u,n-m,n)
        md=pq.ParquetFile(F(u,n,tl)).metadata;g=[];names={md.schema.column(i).path:i for i in range(md.num_columns)}
        c=[names['bbox.'+a] for a in('xmin','ymin','xmax','ymax')]
        for i in range(md.num_row_groups):
            r=md.row_group(i);s=[r.column(j).statistics for j in c];g.append((s[0].min,s[1].min,s[2].max,s[3].max))
        return k,n,tl,g
    with ThreadPoolExecutor(16) as ex:r=list(ex.map(one,keys(t)))
    pickle.dump(r,open(p,'wb'));return r
def read(t,w,s,e,n,cols=None):
    jobs=[(k,z,tl,i) for k,z,tl,g in index(t) for i,b in enumerate(g) if b[0]<=e and b[2]>=w and b[1]<=n and b[3]>=s]
    def one(j):
        k,z,tl,i=j;f=pq.ParquetFile(pa.PythonFile(io.BufferedReader(F(B+k,z,tl),1<<20) if 0 else F(B+k,z,tl)),pre_buffer=False);b=f.read_row_group(i,columns=cols)
        x=b['bbox'].combine_chunks();g=lambda a:pc.struct_field(x,a);m=pc.and_(pc.and_(pc.less_equal(g('xmin'),e),pc.greater_equal(g('xmax'),w)),pc.and_(pc.less_equal(g('ymin'),n),pc.greater_equal(g('ymax'),s)));return b.filter(m)
    with ThreadPoolExecutor(8) as ex:r=list(ex.map(one,jobs))
    print(t,'groups',len(jobs),'rows',sum(len(q) for q in r),flush=True);return pa.concat_tables(r,promote_options='default') if r else None
if __name__=='__main__':
    nm=sys.argv[1];box=list(map(float,sys.argv[2:6]))
    for t in sys.argv[6:]:
        q=read(t,*box)
        if q is not None:pq.write_table(q,f'{nm}_{t}.parquet')
