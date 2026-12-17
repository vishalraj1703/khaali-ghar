import numpy as np
def score(t_us,amp,win=1.0,hop=.25):
    """Movement score: how much the normalised shape of the signal wobbles in each window.
    Normalising each packet removes automatic gain jumps. Returns window end times (s) and scores."""
    t=np.unwrap(t_us.astype(float),period=2**32)/1e6; t-=t[0]
    ok=amp.mean(0)>.25*np.median(amp.mean(0)[amp.mean(0)>0]); a=amp[:,ok]
    a=a/a.mean(1,keepdims=True); T,S=[],[]; e=win
    while e<=t[-1]:
        w=a[(t>e-win)&(t<=e)]
        if len(w)>=20: T.append(e); S.append(np.median(w.std(0)/w.mean(0)))
        e+=hop
    return np.array(T),np.array(S)
