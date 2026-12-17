"""usage: second_test.py PORT. Voice-guided second test with the limits locked in detect.py."""
import sys,time,subprocess,winsound,os,numpy as np,ctypes
from detect import decide,summary
HERE=os.path.dirname(os.path.abspath(__file__)); REC=os.path.join(HERE,'recordings','test2'); os.makedirs(REC,exist_ok=True)
ctypes.windll.kernel32.SetThreadExecutionState(0x80000003)
def say(t): subprocess.Popen(['powershell','-NoProfile','-Command',f"Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;$s.Volume=100;$s.Rate=-1;$s.Speak('{t}');$s.Speak('{t}')"])
def beep(n):
    for _ in range(n): winsound.Beep(2000,600); time.sleep(.15)
P=[('empty',30,40,'Leave the room now and close the door',0),('door',90,30,'Stay outside. Keep opening and closing the door',72),('slow',140,40,'Come in, close the door, and walk slowly',122),('fanwalk',210,40,'Turn the fan on, and keep walking',182)]
t0=time.time(); until=lambda s: time.sleep(max(0,t0+s-time.time())); R=[]
for name,st,ln,msg,at in P:
    until(at); say(msg); until(st-2); beep(1); until(st); out=os.path.join(REC,name+'.npz')
    r=subprocess.run([sys.executable,os.path.join(HERE,'capture.py'),sys.argv[1],str(ln),out],capture_output=True,text=True,errors='replace'); print(name,r.stdout.split(' | other')[0].split('\nother')[0].replace('\n',' | '),r.stderr[-300:],flush=True)
    R.append(name)
beep(3); say('Test finished. Thank you')
for n in R:
    z=np.load(os.path.join(REC,n+'.npz')); print(summary(n,decide(z['t'],z['amp'])))
time.sleep(6)
