import zipfile,json,collections,pickle,sys
D='/home/claude/data/'
src={'test':['tests'],'odi':['odis'],'t20i':['t20s'],'ipl':['ipl'],'lg':['bbl','psl','cpl','sat','mlc','ntb','ilt']}
P={} # id -> fmt -> dict
names={}
info=collections.Counter(); last={}
TOP={'Afghanistan','Australia','Bangladesh','England','India','Ireland','New Zealand','Pakistan','South Africa','Sri Lanka','West Indies','Zimbabwe'}
era={}
import pyreadr
_m=pyreadr.read_r(D+'meta.rda')['player_meta'].astype(object)
HAND={};TYPE={}
for q in _m.itertuples():
    HAND[q.cricsheet_id]='L' if str(q.batting_style).lower().startswith('left') else 'R'
    b=str(q.bowling_style).lower()
    if b!='nan' and b: TYPE[q.cricsheet_id]='S' if any(x in b for x in('break','orthodox','wrist','spin','slow')) else 'P'
PH={'odi':(10,40),'test':None}
z3=lambda:[[0,0,0],[0,0,0],[0,0,0]]
def rec(i,f): return P.setdefault(i,{}).setdefault(f,dict(m=0,inn=0,r=0,b=0,o=0,f4=0,f6=0,hs=0,h50=0,h100=0,bb=0,br=0,w=0,bi=(0,0),w5=0,ct=0,st=0,ppb=0,dthb=0,pos=0,td=collections.Counter(),ph=z3(),pb=z3(),vt={'P':[0,0,0],'S':[0,0,0]},vh={'L':[0,0,0],'R':[0,0,0]},dotb=0,dotw=0,md=0,dk=0))
for fmt,zs in src.items():
  for z in zs:
    Z=zipfile.ZipFile(D+z+'.zip')
    for n in Z.namelist():
      if not n.endswith('.json'): continue
      M=json.loads(Z.read(n)); I=M['info']; g=I['gender']
      F=fmt+('w' if g=='female' else '')
      if F in('iplw',): F='lgw'
      if fmt in('t20i','odi') and not all(t in TOP for t in I['teams']): continue
      reg=I['registry']['people']; yr=int(I['dates'][0][:4]); info[F]+=1; last[F]=max(last.get(F,''),I['dates'][0])
      for t,ps in I['players'].items():
        for p in ps:
          if p not in reg: continue
          r=rec(reg[p],F); names[reg[p]]=p; r['m']+=1; r['td'][(t,yr//10*10)]+=1
      for inn in M.get('innings',[]):
        if inn.get('super_over'): continue
        bat={};bowl={};order=[]
        pz=PH.get(fmt,(6,15))
        for ov in inn.get('overs',[]):
          on=ov['over'];kx=0 if pz is None or on<pz[0] else 1 if on<pz[1] else 2;ovb={}
          for d in ov['deliveries']:
            b=d['batter'];w=d['bowler'];ex=d.get('extras',{})
            for q in(b,d['non_striker']):
              if q not in bat: bat[q]=[0,0,0]; order.append(q)
            run=d['runs']['batter']
            bat[b][0]+=run
            wide='wides' in ex
            if not wide: bat[b][1]+=1
            R=rec(reg[b],F)
            if run==4 and not d['runs'].get('non_boundary'):R['f4']+=1
            if run==6:R['f6']+=1
            legal=not wide and 'noballs' not in ex;cr=run+ex.get('wides',0)+ex.get('noballs',0)
            Wr=rec(reg[w],F);tb=TYPE.get(reg[w]);hb=HAND.get(reg[b],'R')
            R['ph'][kx][0]+=run
            if not wide:
              R['ph'][kx][1]+=1
              if run==0:R['dotb']+=1
              if tb:R['vt'][tb][0]+=run;R['vt'][tb][1]+=1
            Wr['pb'][kx][0]+=cr;Wr['vh'][hb][0]+=cr
            if legal:
              Wr['pb'][kx][1]+=1;Wr['vh'][hb][1]+=1
              if cr==0:Wr['dotw']+=1
            oq=ovb.setdefault(w,[0,0]);oq[0]+=legal;oq[1]+=cr
            c=bowl.setdefault(w,[0,0,0])
            if not wide and 'noballs' not in ex:c[0]+=1
            c[1]+=run+ex.get('wides',0)+ex.get('noballs',0)
            for k in d.get('wickets',[]):
              kd=k['kind']
              if kd not in('retired hurt','retired not out') and k['player_out'] in bat: bat[k['player_out']][2]=1
              po=k['player_out']
              if kd not in('retired hurt','retired not out') and po in reg:
                Po=rec(reg[po],F);Po['ph'][kx][2]+=1
              if kd in('bowled','caught','lbw','stumped','caught and bowled','hit wicket'):
                c[2]+=1;Wr['pb'][kx][2]+=1
                if po in reg:
                  Wr['vh'][HAND.get(reg[po],'R')][2]+=1
                  if tb:rec(reg[po],F)['vt'][tb][2]+=1
              if kd=='caught and bowled': rec(reg[w],F)['ct']+=1
              for fl in k.get('fielders',[]):
                nm=fl.get('name')
                if nm in reg and not fl.get('substitute'):
                  rec(reg[nm],F)['st' if kd=='stumped' else 'ct']+= 1 if kd in('stumped','caught') else 0
          for q,oq in ovb.items():
            if oq[0]>=6 and oq[1]==0 and len(ovb)==1:rec(reg[q],F)['md']+=1
        e=era.setdefault((F,yr//10*10),[0,0,0])
        for a in bat.values(): e[0]+=a[0];e[1]+=a[1];e[2]+=a[2]
        for i,q in enumerate(order):
          r=rec(reg[q],F);a=bat[q]
          r['inn']+=1;r['r']+=a[0];r['b']+=a[1];r['o']+=a[2];r['hs']=max(r['hs'],a[0]);r['pos']+=i+1
          if a[0]==0 and a[2]:r['dk']+=1
          if a[0]>=100:r['h100']+=1
          elif a[0]>=50:r['h50']+=1
        for q,c in bowl.items():
          r=rec(reg[q],F);r['bb']+=c[0];r['br']+=c[1];r['w']+=c[2]
          if c[2]>=5:r['w5']+=1
          if (c[2],-c[1])>r['bi']:r['bi']=(c[2],-c[1])
print({k:(round(v[0]/v[1]*100,1),round(v[0]/v[2],1)) for k,v in sorted(era.items())});print(info,last,len(P))
pickle.dump((P,names,dict(info),last,era),open(D+'agg.pkl','wb'))
