"""usage: third_test.py PORT [--rehearse]. Voice-guided third test. Scores Board A and the router separately, rule locked in detect2.py."""
import sys,time,subprocess,winsound,os,numpy as np,ctypes
from detect2 import bands,learn,summary
HERE=os.path.dirname(os.path.abspath(__file__)); FAST='--rehearse' in sys.argv; PORT=sys.argv[1]
REC=os.path.join(os.environ.get('TEMP','.'),'kg_rehearsal') if FAST else os.path.join(HERE,'recordings','test3'); os.makedirs(REC,exist_ok=True)
ctypes.windll.kernel32.SetThreadExecutionState(0x80000003)   # keep the laptop awake
def say(t): subprocess.Popen(['powershell','-NoProfile','-Command',f"Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;$s.Volume=100;$s.Rate=-1;$s.Speak('{t}');$s.Speak('{t}')"])
def beep(n):
    for _ in range(n): winsound.Beep(2000,600); time.sleep(.15)
def capture(sec,out):
    r=subprocess.run([sys.executable,os.path.join(HERE,'capture2.py'),PORT,str(sec),out],capture_output=True,text=True,errors='replace'); return r.stdout.strip()+r.stderr[-300:]
def healthy(f,sec):
    try: z=np.load(f); return all(len(z[k+'_t'])>=n*sec*.85 for k,n in(('A',100),('R',50)))
    except Exception: return False
# name, voice at, recording starts, seconds, message
P=[('empty',0,30,60,'Leave the room now and close the door'),('door',92,110,30,'Stay outside. Keep opening and closing the door'),('slow',142,165,40,'Come in, close the door, and walk slowly'),
   ('still',207,222,30,'Stop walking. Stand still and do not move'),('fanwalk',254,282,40,'Turn the fan on, and keep walking'),('fan',324,350,40,'Leave the fan on. Go out and close the door'),
   ('empty2',392,450,40,'Come in, turn the fan off, go out and close the door')]
if FAST: P=[(p[0],i*13,i*13+2,10,'Rehearsal') for i,p in enumerate(P)]
pre=os.path.join(REC,'preflight.npz'); print('preflight',capture(5,pre))
if not healthy(pre,5): say('Test not started. Problem with the boards'); print('PREFLIGHT FAILED'); sys.exit(1)
os.remove(pre); t0=time.time(); until=lambda s: time.sleep(max(0,t0+s-time.time())); weak=[]
for name,at,st,ln,msg in P:
    until(at)
    if not FAST or at==0: say(msg)
    until(st-1.2); beep(1); until(st); out=os.path.join(REC,name+'.npz'); info=capture(ln,out); ok=healthy(out,ln); weak+=[] if ok else [name]
    print(f'{name:8s} started {time.time()-t0-ln:.0f}s ok={ok}',info,flush=True)
beep(3)
if not FAST: say('Test finished. Thank you')
print('WEAK RECORDINGS:',weak or 'none')
for link,label in(('A','Board A to Board B'),('R','Router to Board B')):
    print('==',label); base=None
    for p in P:
        try:
            z=np.load(os.path.join(REC,p[0]+'.npz')); b=bands(z[link+'_t'],z[link+'_amp'])
            if p[0]=='empty': base=learn(b)
            print(summary(p[0],b,base))
        except Exception as e: print(p[0],'could not be scored:',repr(e))
time.sleep(8)
