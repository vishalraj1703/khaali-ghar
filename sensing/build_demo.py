"""Builds app/src/data/recording.json, the signals the app's demo plays. Nothing is changed or made up here:
empty, fan  test 3 (17 Dec), how much each WiFi link changes compared with the empty room, one value a second
entries     the door test (18 Dec), one person, exactly as Board B reported it: [state, level, Board A, router, doorway].
            null = that link was not heard in that second. The board's limit was 2x that day; it is 3x now."""
import json,os,numpy as np
from detect2 import bands,learn
HERE=os.path.dirname(os.path.abspath(__file__)); rec=lambda n: os.path.join(HERE,'recordings',n); out={}
for link in 'AR':
    for name in ('empty','fan'):
        z=np.load(rec(f'test3/{name}.npz')); b=bands(z[link+'_t'],z[link+'_amp'])
        if name=='empty': base=learn(b)
        out.setdefault(name,{})[link]=[round(float(x),2) for x in (b[:,1]/base[0])[::2]]
door=json.load(open(rec('door_test.json')))
def row(j):
    l=lambda k: round(j['links'][k]['level'],2) if j['links'].get(k,{}).get('ok') else None
    return [j['state'],round(j['level'],2),l('A'),l('R'),int(j['doorway']=='crossed')]
out['entries']=[[row(j) for _,j in door[f'entry{i}']['J']] for i in (1,2,3,4)]
out['before']=[row(j) for _,j in door['empty']['J']]
with open(os.path.join(HERE,'..','app','src','data','recording.json'),'w',newline='\n') as f: json.dump(out,f,separators=(',',':')); f.write('\n')
print({k:len(v) for k,v in out.items()})
