"""The detection rule. Limits were fixed on 17 Dec 2026 from the first test and must not be tuned on later tests."""
import numpy as np
WOBBLE,SLOW,HOLD=.09,.25,4   # movement limit, person-like limit, decisions in a row before an alert (2 s)
def decide(t_us,amp):
    """Returns list of (seconds, wobble, slow share, 0 still / 1 fan-like / 2 person-like), twice a second, using only past data."""
    t=np.unwrap(t_us.astype(float),period=2**32)/1e6; t-=t[0]; a=amp.astype(float); m=a.mean(0); a=a[:,m>.25*np.median(m[m>0])]; a=a/a.mean(1,keepdims=True); out=[]
    for e in np.arange(3,t[-1],.5):
        k=(t>e-3)&(t<=e); w=a[k]; tt=t[k]; k1=tt>e-1
        if k1.sum()<20 or len(tt)<100: continue
        wob=float(np.median(w[k1].std(0)/w[k1].mean(0))); g=np.arange(tt[0],tt[-1],1/60)
        x=np.stack([np.interp(g,tt,w[:,i]) for i in range(0,w.shape[1],6)],1); x=x/x.mean(0)-1
        P=(np.abs(np.fft.rfft(x*np.hanning(len(x))[:,None],axis=0))**2).sum(1); f=np.fft.rfftfreq(len(x),1/60); s=float(P[(f>=.3)&(f<3)].sum()/P[f>=.3].sum())
        out.append((float(e),wob,s,0 if wob<WOBBLE else 2 if s>SLOW else 1))
    return out
def summary(name,d):
    c=[x[3] for x in d]; run=best=al=0
    for v in c:
        run=run+1 if v==2 else 0; best=max(best,run); al+=run==HOLD
    first=next((d[i][0] for i in range(HOLD-1,len(c)) if all(v==2 for v in c[i-HOLD+1:i+1])),None)
    w=[x[1] for x in d]; s=[x[2] for x in d]
    return f'{name:9s} n{len(c):4d} | still {c.count(0):3d} fan-like {c.count(1):3d} person-like {c.count(2):3d} | alerts {al} first at {first}s longest {best/2:.1f}s | wobble med {np.median(w):.3f} max {max(w):.3f} | slow share p5 {np.percentile(s,5):.2f} med {np.median(s):.2f} p95 {np.percentile(s,95):.2f}'
