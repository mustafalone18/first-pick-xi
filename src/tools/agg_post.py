"""Career lines for every men's Test, ODI and T20 international in Cricsheet's ball-by-ball files (all nations), by Cricsheet player id,
with the list of matches seen, so the scorecard set is used only for matches Cricsheet lacks."""
import zipfile,json,collections,pickle
D='/home/claude/data/'
NOTB={'run out','retired hurt','retired out','obstructing the field','retired not out','timed out','handled the ball'}
out={};seen={}
for F,z in(('test','tests'),('odi','odis'),('t20i','t20s')):
    S=collections.defaultdict(lambda:dict(m=0,inn=0,no=0,r=0,hs=0,c1=0,c5=0,b=0,rb=0,f6=0,w=0,rc=0,bb=0,w5=0,bbf=(0,0),ct=0,st=0,pos=0,td=collections.Counter(),first='9',last='0'))
    Z=zipfile.ZipFile(D+z+'.zip');keys=[]
    for nm in Z.namelist():
        if not nm.endswith('.json'):continue
        M=json.loads(Z.read(nm));I=M['info']
        if I['gender']!='male':continue
        dt=I['dates'][0];keys.append((tuple(I['dates']),tuple(I['teams'])))
        reg=I['registry']['people'];yr=int(dt[:4])
        for t,ps in I['players'].items():
            for p in ps:
                if p in reg:
                    s=S[reg[p]];s['m']+=1;s['td'][(t,yr//10*10)]+=1;s['first']=min(s['first'],dt);s['last']=max(s['last'],dt)
        for inn in M.get('innings',[]):
            if inn.get('super_over'):continue
            bat={};order=[];bowl=collections.defaultdict(lambda:[0,0,0])
            for ov in inn.get('overs',[]):
                for d in ov['deliveries']:
                    b=d['batter'];ex=d.get('extras',{})
                    for q in(b,d['non_striker']):
                        if q not in bat:bat[q]=[0,0,0,0];order.append(q)
                    run=d['runs']['batter'];bat[b][0]+=run
                    if 'wides' not in ex:bat[b][1]+=1
                    if run==6:bat[b][3]+=1
                    bw=bowl[d['bowler']];bw[0]+=run+ex.get('wides',0)+ex.get('noballs',0)
                    if 'wides' not in ex and 'noballs' not in ex:bw[1]+=1
                    for wk in d.get('wickets',[]):
                        if wk['kind'] in('retired hurt','retired not out'):continue
                        if wk['player_out'] not in bat:bat[wk['player_out']]=[0,0,0,0];order.append(wk['player_out'])
                        bat[wk['player_out']][2]=1
                        if wk['kind'] not in NOTB:bw[2]+=1
                        if wk['kind'] in('caught','stumped'):
                            for f in wk.get('fielders',[]):
                                if f.get('name') in reg:S[reg[f['name']]]['st' if wk['kind']=='stumped' else 'ct']+=1
                        if wk['kind']=='caught and bowled' and d['bowler'] in reg:S[reg[d['bowler']]]['ct']+=1
            for k,q in enumerate(order,1):
                if q not in reg:continue
                s=S[reg[q]];r,bf,o,sx=bat[q];s['inn']+=1;s['r']+=r;s['b']+=bf;s['rb']+=r;s['f6']+=sx;s['pos']+=k
                if not o:s['no']+=1
                if r>s['hs']:s['hs']=r
                if r>=100:s['c1']+=1
                elif r>=50:s['c5']+=1
            for q,(rc,bb,wk) in bowl.items():
                if q not in reg:continue
                s=S[reg[q]];s['w']+=wk;s['rc']+=rc;s['bb']+=bb
                if wk>=5:s['w5']+=1
                if wk>s['bbf'][0] or (wk==s['bbf'][0] and wk and rc<s['bbf'][1]):s['bbf']=(wk,rc)
    out[F]=dict(S);seen[F]=keys;print(F,'Cricsheet men\'s matches',len(keys),'players',len(S))
pickle.dump((out,seen),open(D+'post.pkl','wb'))
