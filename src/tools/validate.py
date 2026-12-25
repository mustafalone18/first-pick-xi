"""Independent checks on the career records. 1) Every Test batting career against Rob Hyndman's published table of Statsguru career figures
(R package 'weird', to October 2025). 2) Official figures for a list of well-known careers. 3) Arithmetic checks on every row of every pool."""
import pickle,pyreadr,json,collections,re,sys
MG=pickle.load(open('/home/claude/data/merged.pkl','rb'))
cb=pyreadr.read_r('/home/claude/data/cb.rda')['cricket_batting'];cb=cb[cb.Gender=='Men']
ref=collections.defaultdict(list)
for r in cb.itertuples():
    ref[(r.Player.split()[-1].lower(),int(r.Start))].append(r)
ok=bad=nomatch=skipped=0;diffs=[]
for o,h in MG['test'].items():
    if not h['name'] or h['m']==0:continue
    if h['last']>='2025-09-01':skipped+=1;continue          # still playing after the table was made
    c=[r for r in ref.get((h['name'].split()[-1].lower(),int(h['first'][:4])),[]) if int(r.End)==int(h['last'][:4])]
    if len(c)!=1:
        c=[r for r in c if int(r.Matches)==h['m']]
    if len(c)!=1:nomatch+=1;continue
    r=c[0];mine=(h['m'],h['inn'],h['no'],h['r'],h['hs'],h['c1'],h['c5']);theirs=tuple(int(x) if x==x else 0 for x in(r.Matches,r.Innings,r.NotOuts,r.Runs,r.HighScore,r.Hundreds,r.Fifties))
    if mine==theirs:ok+=1
    else:bad+=1;diffs.append((h['name'],mine,theirs))
print(f'TEST BATTING v independent table: {ok} careers identical on matches, innings, not outs, runs, highest score, hundreds and fifties; {bad} differ; {nomatch} could not be paired by name; {skipped} still active')
for d in sorted(diffs,key=lambda d:-abs(d[1][3]-d[2][3]))[:15]:print('   differs:',d)
OFF={'test':{'Don Bradman':(52,6996,2),'Sachin Tendulkar':(200,15921,46),'Muttiah Muralitharan':(133,1261,800),'Shane Warne':(145,3154,708),'Jacques Kallis':(166,13289,292),'Kapil Dev':(131,5248,434),'Imran Khan':(88,3807,362),'Garry Sobers':(93,8032,235),'Richard Hadlee':(86,3124,431),'Brian Lara':(131,11953,0),'Glenn McGrath':(124,641,563),'Anil Kumble':(132,2506,619),'Wasim Akram':(104,2898,414),'Ricky Ponting':(168,13378,5),'Rahul Dravid':(164,13288,1),'Courtney Walsh':(132,936,519),'Ian Botham':(102,5200,383),'Allan Border':(156,11174,39),'Sunil Gavaskar':(125,10122,1),'Viv Richards':(121,8540,32),'Malcolm Marshall':(81,1810,376),'Dennis Lillee':(70,905,355),'Kumar Sangakkara':(134,12400,0),'Alastair Cook':(161,12472,1),'Dale Steyn':(93,1251,439),'Adam Gilchrist':(96,5570,0),'Steve Waugh':(168,10927,92),'Curtly Ambrose':(98,1439,405),'Javed Miandad':(124,8832,17),'Waqar Younis':(87,1010,373)},
 'odi':{'Sachin Tendulkar':(463,18426,154),'Wasim Akram':(356,3717,502),'Muttiah Muralitharan':(350,674,534),'Ricky Ponting':(375,13704,3),'Kumar Sangakkara':(404,14234,0),'Sanath Jayasuriya':(445,13430,323),'Jacques Kallis':(328,11579,273),'Viv Richards':(187,6721,118),'Waqar Younis':(262,969,416),'Glenn McGrath':(250,115,381),'Shane Warne':(194,1018,293),'Brian Lara':(299,10405,4),'MS Dhoni':(350,10773,1),'AB de Villiers':(228,9577,7),'Kapil Dev':(225,3783,253),'Imran Khan':(175,3709,182),'Shahid Afridi':(398,8064,395),'Chaminda Vaas':(322,2025,400),'Inzamam-ul-Haq':(378,11739,3),'Sourav Ganguly':(311,11363,100),'Rahul Dravid':(344,10889,4),'Adam Gilchrist':(287,9619,0),'Shaun Pollock':(303,3519,393),'Anil Kumble':(271,938,337),'Brett Lee':(221,1176,380)},
 't20i':{'Lasith Malinga':(84,136,107),'Martin Guptill':(122,3531,0),'Shahid Afridi':(99,1416,98),'Eoin Morgan':(115,2458,0),'Tillakaratne Dilshan':(80,1889,9),'Brendon McCullum':(71,2140,0),'Umar Gul':(60,165,85),'Saeed Ajmal':(64,91,85)}}
for F,t in OFF.items():
    P=json.load(open(f'/home/claude/app/data/{F}.json'));rows={r[0]:r for r in P['rows']};good=0;wrong=[]
    for n,(m,r_,w) in t.items():
        x=rows.get(n)
        if x is None:wrong.append((n,'not in pool'));continue
        if (x[9],x[10],x[16])==(m,r_,w):good+=1
        else:wrong.append((n,'official',(m,r_,w),'ours',(x[9],x[10],x[16])))
    print(f'OFFICIAL FIGURES {F}: {good} of {len(t)} exact (matches, runs, wickets)',wrong)
    if wrong:FAIL.append((F,wrong))
FAIL=[]
tot=0;odd=[]
for F in('test','odi','t20i','ipl','odiw','t20iw','lg'):
    P=json.load(open(f'/home/claude/app/data/{F}.json'));names=collections.Counter(r[0] for r in P['rows'])
    for r in P['rows']:
        tot+=1;n,m,runs,avg,sr,hs,c1,c5,w,bavg,ec=r[0],r[9],r[10],r[11],r[12],r[13],r[14],r[15],r[16],r[17],r[18]
        p=[]
        if names[n]>1:p.append('name used twice')
        if m<=0 or runs<0 or w<0:p.append('negative or zero')
        if hs>runs:p.append('high score above runs')
        if c1*100+(c5 or 0)*50>runs:p.append('hundreds and fifties exceed runs')
        if avg>110 or (avg>0 and runs/avg>m*2.05+2):p.append('average out of range')
        if w and not(4<bavg<400):p.append('bowling average out of range')
        if w>m*(12 if F=='test' else 6):p.append('too many wickets for matches')
        if F!='test' and sr and not(25<sr<260):p.append('strike rate out of range')
        if F!='test' and ec and not(2<ec<14):p.append('economy out of range')
        if not r[8]:p.append('no team')
        if p:odd.append((F,n,p))
print(f'ARITHMETIC: {tot} pool rows checked, {len(odd)} flagged',odd[:12])
dup=[x for x in odd if 'name used twice' in x[2]]
if FAIL or dup or ok<2800:
    print('STOP: the records failed their checks, so nothing is published',FAIL,dup[:5],ok);sys.exit(1)
print('all checks passed')
