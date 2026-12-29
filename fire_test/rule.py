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
days=np.arange(10,ND-H); X,Y,yr,dy=[],[],[],[]; base={k:[] for k in('last3','last7','history','nb7')}
for k,y in enumerate(YEARS):
    if k<3: continue
    past=C[:k].mean(0); recent=C[max(0,k-2):k].mean(0); cp=smooth(past,3); cr=smooth(recent,3); tot=past.sum(0)+1
    c=C[k]; L=np.log1p
    for d in days:
        own=[L(c[d-i]) for i in range(4)]+[L(c[d-2:d+1].sum(0)),L(c[d-6:d+1].sum(0)),L(c[:d+1].sum(0)),c[:d+1].sum(0)/tot,
             L(cp[d+1:d+1+H].sum(0)),L(cr[d+1:d+1+H].sum(0)),L(past[d+1:].sum(0))]
        reg=c[:d+1].sum(1); g=[L(reg[-1]),L(reg[-3:].sum()),L(reg[-7:].sum()),reg.sum()/tot.sum(),d/ND,L(cp[d+1:d+1+H].sum())]
        X.append(np.column_stack(own+[np.full(n,v) for v in g])); Y.append(c[d+1:d+1+H].sum(0)); yr.append(y); dy.append(d)
        base['last7'].append(c[d-6:d+1].sum(0)); base['nb7'].append(A@c[d-6:d+1].sum(0)); base['last3'].append(c[d-2:d+1].sum(0)); base['history'].append(cr[d+1:d+1+H].sum(0))

Y=np.stack(Y); yr=np.array(yr); B={k:np.array(v,float) for k,v in base.items()}; K=max(1,round(.1*n))
def score(p,y):
    m=(yr==y)&(Y.sum(1)>=20); q=p[m]+1e-9*np.random.default_rng(0).random(p[m].shape); t=Y[m]; i=np.argsort(-q,1)[:,:K]
    return np.take_along_axis(t,i,1).sum()/t.sum()
R={}
for a in (.25,.5,.75,1,1.5):
    for h in (.25,.5,.75,1,1.5):
        R[(a,h,0)]=(B['last7']+1)**a*(B['history']+1)**h
        R[(a,h,1)]=(B['last7']+B['nb7']+1)**a*(B['history']+1)**h
for nbr in (0,1):
    best=max((k for k in R if k[2]==nbr),key=lambda k:score(R[k],TEST-1))    # setting chosen on the year BEFORE the test year
    print(TEST,'combined rule','+ neighbours' if nbr else '            ',best,f'{score(R[best],TEST):.1%}')
print(TEST,'random squares',f'{score(np.random.default_rng(5).random(Y.shape),TEST):.1%}')
