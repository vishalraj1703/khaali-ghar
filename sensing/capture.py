"""Capture CSI lines. usage: capture.py PORT SECONDS [out.npz]"""
import serial,time,sys,json,numpy as np
port,secs=sys.argv[1],float(sys.argv[2])
s=serial.Serial(); s.port=port; s.baudrate=921600; s.timeout=.05; s.dtr=False; s.rts=False; s.open()
try: s.set_buffer_size(rx_size=1<<20)
except Exception: pass
s.reset_input_buffer(); t0=time.time(); buf=bytearray(); 
while time.time()-t0<secs: buf+=s.read(65536)
s.close(); el=time.time()-t0
T,ID,R,A=[],[],[],[]; bad=0; other=[]
for l in bytes(buf).split(b'\n'):
    if not l.startswith(b'CSI_DATA'):
        if l.strip(): other.append(l[:150].decode('utf8','replace'))
        continue
    try:
        h,d=l.decode().split(',"['); f=h.split(','); v=np.array(json.loads('['+d.strip().rstrip('"')),float)
        if len(v)!=int(f[-2]): raise ValueError
        T.append(int(f[18])); ID.append(int(f[1])); R.append(int(f[3])); A.append(np.hypot(v[0::2],v[1::2]))
    except Exception: bad+=1
print(f'{len(T)} good, {bad} bad lines in {el:.1f}s = {len(T)/el:.0f}/s, {len(buf)/el/1000:.0f} kB/s')
if T:
    L=max(set(map(len,A)),key=list(map(len,A)).count); k=[i for i,a in enumerate(A) if len(a)==L]
    print('subcarriers',L,'| RSSI mean %.0f min %d max %d'%(np.mean(R),min(R),max(R)),'| sent in span',max(ID)-min(ID)+1)
    if len(sys.argv)>3: np.savez(sys.argv[3],t=np.array(T)[k],id=np.array(ID)[k],rssi=np.array(R)[k],amp=np.array([A[i] for i in k]))
print('other lines:',len(other))
