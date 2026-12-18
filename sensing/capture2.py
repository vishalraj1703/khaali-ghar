"""Capture both links. usage: capture2.py PORT SECONDS [out.npz]. Saves A_* (Board A) and R_* (router)."""
import serial,time,sys,base64,numpy as np
J=[]   # the board's own status lines
def parse(raw):
    S={'A':[],'R':[]}; info=[]; bad=0; J.clear()
    for l in raw.split(b'\n')[1:-1]:
        p=l.strip().split(b',')
        if p[0]==b'J': J.append(l.decode('ascii','replace').strip()[2:]); continue
        if p[0]==b'S': info.append(l.decode('ascii','replace').strip()); continue
        try:
            assert p[0]==b'C' and len(p)==6; n=int(p[4]); d=np.frombuffer(base64.b64decode(p[5],validate=True),'int8'); assert len(d)==n
            S[p[1].decode()].append((int(p[3]),int(p[2]),d))
        except Exception: bad+=1
    out={}
    for k,v in S.items():
        if not v: continue
        L=[len(x[2]) for x in v]; n=max(set(L),key=L.count); v=[x for x in v if len(x[2])==n]   # keep the most common packet type
        d=np.stack([x[2] for x in v]).astype('float32'); out[k]=dict(t=np.array([x[0] for x in v],'uint32'),rssi=np.array([x[1] for x in v],'int8'),amp=np.hypot(d[:,0::2],d[:,1::2]).astype('float16'),other=len(L)-len(v))
    return out,info,bad
if __name__=='__main__':
    port,secs=sys.argv[1],float(sys.argv[2]); s=serial.Serial(); s.port=port; s.baudrate=921600; s.timeout=.05; s.dtr=False; s.rts=False; s.open()
    try: s.set_buffer_size(rx_size=1<<20)
    except Exception: pass
    s.write(b'r'); time.sleep(.3); s.reset_input_buffer(); t0=time.time(); buf=bytearray()
    while time.time()-t0<secs: buf+=s.read(65536)
    el=time.time()-t0; s.write(b'q'); s.close(); out,info,bad=parse(bytes(buf))
    for k,v in out.items(): print(f"link {k}: {len(v['t'])/el:.0f}/s, other types {v['other']}, subcarriers {v['amp'].shape[1]}, rssi {v['rssi'].mean():.0f}",end=' | ')
    print('bad',bad,'|',info[-1] if info else 'no status')
    if len(sys.argv)>3: np.savez_compressed(sys.argv[3],J=np.array(J),**{f'{k}_{n}':v[n] for k,v in out.items() for n in('t','rssi','amp')})
