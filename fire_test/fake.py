import numpy as np, pandas as pd, sys
for mode in ('spread','alone'):
    rng=np.random.default_rng(1)
    for y in range(2012,2022):
        z=np.zeros((22,22)); rows=[]
        for d in range(88):
            q=np.pad(z,1); nb=(sum(np.roll(np.roll(q,i,0),j,1) for i in(-1,0,1) for j in(-1,0,1))-q)[1:-1,1:-1]/8
            src=nb if mode=='spread' else z
            lam=np.exp(-((d-55)/18)**2)*(.25+.0*z)+.85*src*np.exp(-((d-50)/30)**2)
            z=rng.poisson(np.minimum(lam,30))*1.
            for a,b in np.argwhere(z>0): rows+= [(29.55+.1*a+.0,73.85+.1*b,pd.Timestamp(y,9,5)+pd.Timedelta(days=d),800,0)]*int(z[a,b])
        pd.DataFrame(rows,columns=['latitude','longitude','acq_date','acq_time','type']).to_csv(f'ctl/{mode}/keep/{y}.csv',index=False)
