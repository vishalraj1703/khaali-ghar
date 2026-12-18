"""usage: ultrasonic_test.py PORT [--check]. Voice-guided test of the distance sensor on Board B.
Pass marks, set before the test: standing readings within 10 cm or 10% (the larger) of the real distance,
empty view steady within 5 cm for 90% of readings, every entry through the door seen.
The sensor looks across the doorway to the opposite wall."""
import sys,time,subprocess,winsound,os,json,serial,numpy as np
PORT=sys.argv[1]; HERE=os.path.dirname(os.path.abspath(__file__))
def say(t): return subprocess.Popen(['powershell','-NoProfile','-Command',f"Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;$s.Volume=100;$s.Rate=-1;$s.Speak('{t}');$s.Speak('{t}')"])
s=serial.Serial(); s.port=PORT; s.baudrate=921600; s.timeout=.2; s.dtr=False; s.rts=False; s.open()
def read(sec):
    s.reset_input_buffer(); s.readline(); t0=time.time(); U=[]; J=[]
    while time.time()-t0<sec:
        l=s.readline().decode('ascii','replace').strip()
        try:
            if l.startswith('U,'): U.append((round(time.time()-t0,2),int(l.split(',')[1]),int(l.split(',')[2])))
            elif l.startswith('J,'): J.append(json.loads(l[2:]))
        except ValueError: pass
    return U,J
s.write(b'u'); time.sleep(.5); U,J=read(4)
print('check: readings',len(U),'of about 40 | now',[u[2] for u in U[-8:]],'| status lines',len(J))
if len(U)<30: s.write(b'v'); say('Test not started. Problem with the board').wait(); sys.exit(1)
if '--check' in sys.argv: s.write(b'v'); sys.exit()
# name, real distance in cm, seconds to get ready, seconds recorded, message
P=[('empty',None,14,15,'Keep the front of the sensor empty. Stand behind it'),
   ('30cm',30,14,10,'Stand thirty centimetres in front of the sensor. Stand still'),
   ('70cm',70,14,10,'Stand seventy centimetres in front of the sensor. Stand still'),
   ('enter',None,20,42,'Go out and close the door. At every beep, come in, walk past the sensor, then go out again and close the door'),
   ('empty2',None,14,15,'Go behind the sensor again. Keep the front empty')]
R={}
for name,real,ready,sec,msg in P:
    t=time.time(); say(msg); time.sleep(max(0,ready-(time.time()-t)))
    winsound.Beep(2000,600)
    if name=='enter':
        U=[];J=[]
        for k in range(3):
            if k: winsound.Beep(2000,400)
            u,j=read(14); U+=[(a+14*k,b,c) for a,b,c in u]; J+=j
    else: U,J=read(sec)
    R[name]={'real':real,'U':U,'J':J}; m=np.array([u[2] for u in U]); ok=m[m>0]
    print(f'{name:9s} n={len(m)} no_echo={100*np.mean(m<0):.0f}% median={np.median(ok) if len(ok) else None} 5-95%={np.percentile(ok,[5,95]) if len(ok) else None}',flush=True)
s.write(b'v'); s.close()
out=os.path.join(HERE,'recordings','ultrasonic.json'); json.dump(R,open(out,'w'))
med=lambda n: (lambda v: float(np.median(v)) if len(v) else None)([u[2] for u in R[n]['U'] if u[2]>0])
bg=med('empty'); print('== result')
m=np.array([u[2] for u in R['empty']['U']]); steady=np.mean(np.abs(m-bg)<=5) if bg else np.mean(m<0)
print(f'empty view: {bg} cm, steady {100*steady:.0f}%', 'PASS' if steady>=.9 else 'FAIL')
for n in('30cm','70cm'):
    d=R[n]['real']; v=np.array([u[2] for u in R[n]['U']]); tol=max(10,d*.1); g=np.mean(np.abs(v-d)<=tol)
    print(f'{n}: median {med(n)} cm, within {tol:.0f} cm for {100*g:.0f}% of readings','PASS' if g>=.8 else 'FAIL')
seen=sum(any(0<u[2]<(bg or 400)-15 for u in R['enter']['U'] if 14*k<=u[0]<14*k+14) for k in range(3))
print(f'entries through the door seen: {seen} of 3','PASS' if seen==3 else 'FAIL')
print('entry path (cm):',[u[2] for u in R['enter']['U'][::5]])
say('Test finished. Thank you').wait()
