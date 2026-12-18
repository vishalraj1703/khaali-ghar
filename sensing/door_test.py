"""usage: door_test.py PORT. Voice-guided test of the doorway sensor and the WiFi sensing together on Board B.
The board decides; the laptop only records. Pass marks, set before the test: every entry seen by the doorway
sensor, and none reported while the room is empty. WiFi results are listed separately."""
import sys,time,subprocess,winsound,os,json,serial
PORT=sys.argv[1]; HERE=os.path.dirname(os.path.abspath(__file__)); ENTRIES=4
def say(t,n=2): return subprocess.Popen(['powershell','-NoProfile','-Command',"Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;$s.Volume=100;$s.Rate=-1;"+f"$s.Speak('{t}');"*n])
s=serial.Serial(); s.port=PORT; s.baudrate=921600; s.timeout=.2; s.dtr=False; s.rts=False; s.open()
def read(sec):
    s.reset_input_buffer(); s.readline(); t0=time.time(); U=[]; J=[]
    while time.time()-t0<sec:
        l=s.readline().decode('ascii','replace').strip(); t=round(time.time()-t0,2)
        try:
            if l.startswith('U,'): U.append([t]+[int(x) for x in l.split(',')[1:]])
            elif l.startswith('J,'): J.append([t,json.loads(l[2:])])
        except ValueError: pass
    return {'U':U,'J':J}
def show(n,r):
    d=[u[0] for u in r['U'] if u[3]==1]; w=[t for t,j in r['J'] if j['state']=='movement']
    print(f"{n:8s} doorway {'CROSSED at %.1fs'%d[0] if d else 'clear':16s} | wifi {'MOVEMENT at %.1fs'%w[0] if w else 'no movement':17s} | max level {max([j['level'] for _,j in r['J']] or [0]):.1f}",flush=True); return bool(d),bool(w)
s.write(b'u'); time.sleep(.5)
if len(read(3)['U'])<22: say('Test not started. Problem with the board',1).wait(); sys.exit('board not answering')
R={}; say('Go out of the room now, and close the door. Wait outside'); time.sleep(32)
s.write(b'l'); print('learning the empty room'); R['learn']=read(24)
R['empty']=read(30); e1=show('empty',R['empty']); hits=[]
for k in range(1,ENTRIES+1):
    say(f'Number {k}. Come in now, walk around, then go out and close the door'); winsound.Beep(2000,1000)
    R[f'entry{k}']=read(28); hits.append(show(f'entry {k}',R[f'entry{k}']))
say('Stay outside. Do not open the door'); time.sleep(12); R['empty2']=read(30); e2=show('empty2',R['empty2'])
s.write(b'v'); s.close(); json.dump(R,open(os.path.join(HERE,'recordings','door_test.json'),'w'))
print(f"== doorway: {sum(h[0] for h in hits)} of {ENTRIES} entries, false while empty: {e1[0]+e2[0]} | wifi: {sum(h[1] for h in hits)} of {ENTRIES} entries, false while empty: {e1[1]+e2[1]}")
say('Test finished. Thank you',1).wait()
