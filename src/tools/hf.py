"""Scorecards of every men's Test (from 1877), ODI (from 1971) and T20 international (from 2006) up to December 2023, reduced to one line per player per match.
Run once: the result, data/hf_matches.pkl.gz, never changes. The daily build uses these only for matches Cricsheet's ball-by-ball files do not have."""
import pandas as pd,collections,pickle,ast,gzip,warnings;warnings.filterwarnings('ignore')
D='/home/claude/data/hf/'
TEAM={'U.A.E.':'United Arab Emirates','U.S.A.':'United States of America','P.N.G.':'Papua New Guinea'}
tn=lambda t:TEAM.get(t,t)
def lst(s):
    try:return [int(float(x)) for x in ast.literal_eval(s)] if isinstance(s,str) else []
    except Exception:return []
new=lambda:dict(m=1,inn=0,no=0,r=0,hs=0,c1=0,c5=0,b=0,rb=0,f6=0,w=0,rc=0,bb=0,w5=0,bbf=(0,0),ct=0,st=0,pos=0)
OUT={};WHO={};ERA={}
for F in('test','odi','t20i'):
    m=pd.read_csv(f'{D}{F}__{F}_Matches_Data.csv',low_memory=False).drop_duplicates('Match ID');b=pd.read_csv(f'{D}{F}__{F}_Batting_Card.csv',low_memory=False);w=pd.read_csv(f'{D}{F}__{F}_Bowling_Card.csv',low_memory=False);p=pd.read_csv(f'{D}{F}__players_info.csv',low_memory=False)
    dc='Match Start Date' if F=='test' else 'Match Date'
    obj=dict(zip(p.player_id,p.player_object_id))
    for r in p.itertuples():WHO[r.player_object_id]=(str(r.player_name),str(r.batting_style),str(r.bowling_style))
    MT={};er=collections.defaultdict(lambda:[0,0,0,0])
    for _,r in m.iterrows():
        dt=str(r[dc])
        if not dt[:4].isdigit():continue
        M=MT[r['Match ID']]=dict(date=dt,teams=(tn(r['Team1 Name']),tn(r['Team2 Name'])),lines={},side={})
        for side in('Team1','Team2'):
            for pid in lst(r[side+' Playing 11']):
                o=obj.get(pid)
                if o is not None:M['lines'][o]=new();M['side'][o]=tn(r[side+' Name'])
    def line(mid,o,team=None):
        M=MT.get(mid)
        if M is None or o is None:return None
        if o not in M['lines']:M['lines'][o]=new();M['side'][o]=team      # a twelfth man under the 2005-06 substitute rule, or missing from the listed eleven
        return M['lines'][o]
    b['pid']=pd.to_numeric(b.batsman,errors='coerce')
    for (mid,inn),g in b.groupby(['Match ID','innings'],sort=False):
        k=0;dec=int(MT[mid]['date'][:4])//10*10 if mid in MT else 0
        for r in g.itertuples(index=False):
            k+=1
            if pd.isna(r.pid):continue
            s=line(mid,obj.get(int(r.pid)),tn(r.team))
            if s is None or r.wicketType=='DNB' or pd.isna(r.runs):continue
            run=int(r.runs);s['inn']+=1;s['r']+=run;s['pos']+=k
            if not r.isOut:s['no']+=1
            if run>s['hs']:s['hs']=run
            if run>=100:s['c1']+=1
            elif run>=50:s['c5']+=1
            if not pd.isna(r.balls):s['b']+=int(r.balls);s['rb']+=run;er[dec][0]+=run;er[dec][1]+=int(r.balls)
            er[dec][2]+=run;er[dec][3]+=1 if r.isOut else 0
            if not pd.isna(r.sixes):s['f6']+=int(r.sixes)
            if r.isOut and r.wicketType in('caught','stumping'):
                opp=[t for t in MT[mid]['teams'] if t!=tn(r.team)]
                for f in lst(r.fielders):
                    fs=MT[mid]['lines'].get(obj.get(f))   # a substitute fielder's catch is not part of anyone's career record
                    if fs is not None:fs['st' if r.wicketType=='stumping' else 'ct']+=1
    w['pid']=pd.to_numeric(w['bowler id'],errors='coerce')
    for r in w.itertuples(index=False):
        if pd.isna(r.pid):continue
        s=line(r._0 if hasattr(r,'_0') else getattr(r,'Match_ID',None),obj.get(int(r.pid)),tn(r.team)) if False else line(r[0],obj.get(int(r.pid)),tn(r.team))
        if s is None:continue
        wk=int(r.wickets) if not pd.isna(r.wickets) else 0;rc=int(r.conceded) if not pd.isna(r.conceded) else 0
        s['w']+=wk;s['rc']+=rc;s['bb']+=int(r.balls) if not pd.isna(r.balls) else 0
        if wk>=5:s['w5']+=1
        if wk>s['bbf'][0] or (wk==s['bbf'][0] and wk and rc<s['bbf'][1]):s['bbf']=(wk,rc)
    OUT[F]=MT;ERA[F]=dict(er);print(F,'matches',len(MT),'player lines',sum(len(M['lines']) for M in MT.values()))
with gzip.open('/home/claude/data/hf_matches.pkl.gz','wb') as fh:pickle.dump((OUT,WHO,ERA),fh)
