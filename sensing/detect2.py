"""Second rule: learn the empty room first, then look for slow changes. Fixed on 17 Dec 2026, BEFORE the third test."""
import numpy as np
WINDOW,SLOW_X,RATIO,HOLD,LEARN=5,2.0,1.2,6,20   # s of signal, times above empty, slow vs fast, decisions in a row (3 s), s of empty room to learn from
def bands(t_us,amp):
    """Returns rows of (seconds, slow changes 0.3-3 Hz, fast changes 8-20 Hz), twice a second, using only past data."""
    t=np.unwrap(t_us.astype(float),period=2**32)/1e6; t-=t[0]; a=amp.astype(float); m=a.mean(0); a=a[:,m>.25*np.median(m[m>0])]; a=a/a.mean(1,keepdims=True); o=[]
    for e in np.arange(WINDOW,t[-1],.5):
        k=(t>e-WINDOW)&(t<=e); w=a[k]; tt=t[k]
        if len(tt)<WINDOW*25: continue
        g=np.arange(tt[0],tt[-1],1/60); x=np.stack([np.interp(g,tt,w[:,i]) for i in range(0,w.shape[1],4)],1); x=x/x.mean(0)-1; h=np.hanning(len(x))[:,None]
        X=np.abs(np.fft.rfft(x*h,axis=0))**2/(h**2).sum()/len(x); f=np.fft.rfftfreq(len(x),1/60); q=lambda lo,hi:np.sqrt(np.median(X[(f>=lo)&(f<hi)].sum(0)))
        o.append((e,q(.3,3),q(8,20)))
    return np.array(o)
def learn(b): k=b[:,0]<=LEARN; return np.median(b[k,1]),np.median(b[k,2])
def decide(b,base):
    s=b[:,1]/base[0]; f=b[:,2]/base[1]; return s,f,(s>=SLOW_X)&(s/f>=RATIO)
def summary(name,b,base):
    s,f,c=decide(b,base); run=best=0; first=None
    for i,v in enumerate(c):
        run=run+1 if v else 0; best=max(best,run)
        if run==HOLD and first is None: first=b[i,0]
    return f'{name:8s} n{len(c):4d} | person-like {100*c.mean():3.0f}% longest {best/2:4.1f}s | ALERT {"yes at %.1fs"%first if first else "no":12s} | slow x empty med {np.median(s):5.2f} max {s.max():5.2f} | fast x empty med {np.median(f):5.2f}'
