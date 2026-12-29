import sys, pandas as pd
y=sys.argv[1]
d=pd.read_csv(f'dl/{y}.csv',low_memory=False); n=len(d)
d=d[d.latitude.between(29.5,32.6)&d.longitude.between(73.8,77.0)]
d['acq_date']=pd.to_datetime(d.acq_date)
d=d[(d.acq_date>=f'{y}-09-01')&(d.acq_date<=f'{y}-12-05')]
d.to_csv(f'keep/{y}.csv',index=False)
print(y,'india rows',n,'kept',len(d),d.acq_date.min().date(),d.acq_date.max().date(),dict(d.confidence.value_counts()),dict(d['type'].value_counts()) if 'type' in d else 'no type')
