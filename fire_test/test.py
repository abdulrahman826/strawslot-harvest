"""Can we rank ~10 km squares by fires in the NEXT 3 days? Every year is predicted using earlier years only."""
import sys, warnings; warnings.filterwarnings('ignore')
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGB
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import average_precision_score as AP
TEST=int(sys.argv[1]); H=3; S=.1; LAT,LON=29.5,73.8; NY,NX=31,32
YEARS=range(2012,TEST+1); D0,ND=(9,5),88                       # Sep 5 .. Dec 1
cube=np.zeros((len(YEARS),ND,NY,NX))
for k,y in enumerate(YEARS):
    d=pd.read_csv(f'keep/{y}.csv')
    if 'type' in d: d=d[d['type'].fillna(0)==0]                 # vegetation fires only
    t=pd.to_datetime(d.acq_date)+pd.to_timedelta(d.acq_time//100*60+d.acq_time%100,unit='m')+pd.Timedelta(minutes=330)
    day=((t-pd.Timestamp(y,*D0)).dt.total_seconds()//86400).astype(int)
    a=((d.latitude-LAT)/S).astype(int).clip(0,NY-1); b=((d.longitude-LON)/S).astype(int).clip(0,NX-1)
    ok=(day>=0)&(day<ND); np.add.at(cube,(k,day[ok],a[ok],b[ok]),1)
# squares that burn at all, chosen from years before the test year
keep=np.argwhere(cube[:-1].sum((0,1))>=3*(len(YEARS)-1)); C=cube[:,:,keep[:,0],keep[:,1]]; n=len(keep)
dist=np.abs(keep[:,None]-keep[None]).max(2); A=(dist==1).astype(float); A/=np.maximum(A.sum(1,keepdims=True),1)
def smooth(x,w):                                                # centred mean over days, used on PAST years only
    return np.stack([x[max(0,i-w):i+w+1].mean(0) for i in range(len(x))])
days=np.arange(10,ND-H); X,Y,yr,dy=[],[],[],[]; base={k:[] for k in('last3','history')}
for k,y in enumerate(YEARS):
    if k<3: continue
    past=C[:k].mean(0); recent=C[max(0,k-2):k].mean(0); cp=smooth(past,3); cr=smooth(recent,3); tot=past.sum(0)+1
    c=C[k]; L=np.log1p
    for d in days:
        own=[L(c[d-i]) for i in range(4)]+[L(c[d-2:d+1].sum(0)),L(c[d-6:d+1].sum(0)),L(c[:d+1].sum(0)),c[:d+1].sum(0)/tot,
             L(cp[d+1:d+1+H].sum(0)),L(cr[d+1:d+1+H].sum(0)),L(past[d+1:].sum(0))]
        reg=c[:d+1].sum(1); g=[L(reg[-1]),L(reg[-3:].sum()),L(reg[-7:].sum()),reg.sum()/tot.sum(),d/ND,L(cp[d+1:d+1+H].sum())]
        X.append(np.column_stack(own+[np.full(n,v) for v in g])); Y.append(c[d+1:d+1+H].sum(0)); yr.append(y); dy.append(d)
        base['last3'].append(c[d-2:d+1].sum(0)); base['history'].append(cr[d+1:d+1+H].sum(0))
X=np.stack(X); Y=np.stack(Y); yr=np.array(yr); dy=np.array(dy); P=X.shape[2]; O=11
hop1=np.einsum('ij,tjf->tif',A,X[:,:,:O]); hop2=np.einsum('ij,tjf->tif',A,hop1); G=np.concatenate([X,hop1,hop2],2)
tr,va,te=yr<TEST-1,yr==TEST-1,yr==TEST; fit=yr<TEST
f=lambda M,m:M[m].reshape(-1,M.shape[2]); pred={k:np.array(v)[te] for k,v in base.items()}
def tree(M): return HGB(loss='poisson',learning_rate=.06,max_iter=200,max_leaf_nodes=24,min_samples_leaf=80,l2_regularization=1,random_state=0).fit(f(M,fit),Y[fit].ravel()).predict(f(M,te)).reshape(-1,n)
def net(M):
    out=0
    for s in range(3):
        sc=StandardScaler().fit(f(M,fit)); m=MLPRegressor(loss='poisson',hidden_layer_sizes=(64,32),alpha=1e-3,batch_size=1024,learning_rate_init=1e-3,max_iter=10,random_state=s).fit(sc.transform(f(M,fit)),Y[fit].ravel())
        out=out+m.predict(sc.transform(f(M,te))).reshape(-1,n)
    return out/3
pred['trees']=tree(X); pred['trees+neighbours']=tree(G); pred['net']=net(X); pred['graph net']=net(G)
yt=Y[te]; busy=yt.sum(1)>=20; yt=yt[busy]; K=max(1,round(.1*n)); rng=np.random.default_rng(0); w=yt.sum(1)
def hit(p): i=np.argsort(-(p+1e-9*rng.random(p.shape)),1)[:,:K]; return np.take_along_axis(yt,i,1).sum(1)
best=np.sort(yt,1)[:,::-1][:,:K].sum(1).sum()/w.sum(); H_={k:hit(p[busy]) for k,p in pred.items()}
print(f'== {TEST}: {n} squares, visit {K}; {busy.sum()} days scored; season fires {int(C[-1].sum())}; perfect foresight {best:.1%}')
for k,h in H_.items(): print(f'  {k:18s} fires inside chosen squares {h.sum()/w.sum():6.1%}   AP(any fire) {AP((yt>0).ravel(),pred[k][busy].ravel()):.3f}')
def diff(a,b):                                                  # 7-day blocks: neighbouring days are not independent
    m=len(w); nb=int(np.ceil(m/7)); r=[]
    for _ in range(2000):
        i=np.concatenate([np.arange(s,s+7) for s in rng.integers(0,max(1,m-6),nb)])[:m]; i=i[i<m]; r.append((H_[a][i]-H_[b][i]).sum()/w[i].sum())
    return f'{(H_[a]-H_[b]).sum()/w.sum():+.1%} [{np.percentile(r,2.5):+.1%}, {np.percentile(r,97.5):+.1%}]'
sb=max(('last3','history'),key=lambda k:H_[k].sum())
print('  trees vs best simple rule (%s):'%sb,diff('trees',sb)); print('  neighbours added to trees:',diff('trees+neighbours','trees')); print('  graph net vs same net without graph:',diff('graph net','net')); print('  graph net vs trees:',diff('graph net','trees'))
