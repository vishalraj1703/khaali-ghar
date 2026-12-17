"""Turn recordings into replay data, causally (each point uses only the past 3 s), as the board will."""
import json,os
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); WEB=os.path.join(HERE,'..','web'); out=[]
for n,truth in(('empty','Empty room'),('walk','Person walking'),('fan','Fan on, room empty')):
    z=np.load(os.path.join(HERE,'recordings',n+'.npz')); t=np.unwrap(z['t'].astype(float),period=2**32)/1e6; t-=t[0]; a=z['amp'].astype(float); m=a.mean(0); ok=m>.25*np.median(m[m>0]); a=a[:,ok]; a=a/a.mean(1,keepdims=True)
    for e in np.arange(3,t[-1],.5):
        k=(t>e-3)&(t<=e); w=a[k]; tt=t[k]; k1=(tt>e-1); wob=float(np.median(w[k1].std(0)/w[k1].mean(0)))
        g=np.arange(tt[0],tt[-1],1/60); x=np.stack([np.interp(g,tt,w[:,i]) for i in range(0,w.shape[1],6)],1); x=x/x.mean(0)-1
        P=(np.abs(np.fft.rfft(x*np.hanning(len(x))[:,None],axis=0))**2).sum(1); f=np.fft.rfftfreq(len(x),1/60); slow=float(P[(f>=.3)&(f<3)].sum()/P[f>=.3].sum())
        out.append(dict(s=len(out)*.5,w=round(wob,4),l=round(slow,3),r=truth,c=0 if wob<.09 else (2 if slow>.25 else 1)))
for tr in('Empty room','Person walking','Fan on, room empty'):
    v=[o['c'] for o in out if o['r']==tr]; print(tr,'n',len(v),'still',v.count(0),'fan-like',v.count(1),'person-like',v.count(2))
data=json.dumps(out,separators=(',',':')); open(os.path.join(WEB,'replay.json'),'w').write(data)
page=open(os.path.join(WEB,'template.html'),encoding='utf-8').read(); open(os.path.join(WEB,'activity-view.html'),'w',encoding='utf-8').write(page.replace('/*DATA*/',data)); print(len(out),'points')
