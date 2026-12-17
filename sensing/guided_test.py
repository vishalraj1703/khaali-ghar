"""usage: guided_test.py PORT. Voice-guided test on a fixed clock, so a phone stopwatch also works."""
import sys,time,subprocess,winsound,os,numpy as np,ctypes
sys.path.insert(0,os.path.dirname(__file__)); from metric import score
ctypes.windll.kernel32.SetThreadExecutionState(0x80000003)  # keep laptop awake during the test
port=sys.argv[1]; PY=sys.executable
def say(t): subprocess.Popen(['powershell','-NoProfile','-Command',f"Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;$s.Volume=100;$s.Rate=-1;$s.Speak('{t}');$s.Speak('{t}')"])
def beep(n):
    for _ in range(n): winsound.Beep(2000,600); time.sleep(.15)
# name, start second, length, what to say beforehand, when to say it
HERE=os.path.dirname(os.path.abspath(__file__)); REC=os.path.join(HERE,'recordings'); os.makedirs(REC,exist_ok=True)
P=[('empty',30,60,'Leave the room now and close the door',0),('walk',110,40,'Come in now and walk between the desk and the door',91),('fan',190,60,'Stop. Turn the fan on, leave, and close the door',151)]
R={}; t0=time.time(); until=lambda s: time.sleep(max(0,t0+s-time.time()))
for name,st,ln,msg,at in P:
    until(at); say(msg); until(st-2); beep(1); until(st); out=os.path.join(REC,name+'.npz')
    r=subprocess.run([PY,os.path.join(HERE,'capture.py'),port,str(ln),out],capture_output=True,text=True); print(name,r.stdout.strip().replace('\n',' | '),r.stderr[-300:],flush=True)
    z=np.load(out); R[name]=score(z['t'],z['amp'])[1]
beep(3); say('Test finished. You can come in')
for k,v in R.items(): print(f'{k:6s} n{len(v):4d} p5 {np.percentile(v,5):.3f} median {np.median(v):.3f} p95 {np.percentile(v,95):.3f} max {v.max():.3f}')
time.sleep(8)
