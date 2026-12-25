import pickle,pyreadr,json,math,re,os,collections
from legends import who,test as LT,odi as LO,JUDGE
P,N,info,last,era=pickle.load(open('/home/claude/data/agg.pkl','rb'))
d=pyreadr.read_r('/home/claude/data/meta.rda')['player_meta'].astype(object)
M={r.cricsheet_id:r for r in d.itertuples()}
# ---- verified career records: complete scorecards to December 2023, plus Cricsheet for every match since ----
import csv
import gzip
HFM,HWHO,HERA=pickle.load(gzip.open('/home/claude/data/hf_matches.pkl.gz','rb'));CSALL,CSSEEN=pickle.load(open('/home/claude/data/post.pkl','rb'))
FULL={'Afghanistan','Australia','Bangladesh','England','India','Ireland','New Zealand','Pakistan','South Africa','Sri Lanka','West Indies','Zimbabwe'}
OBJ={}
for q in csv.DictReader(open('/home/claude/data/people.csv')):
  for kk in('key_cricinfo','key_cricinfo_2','key_cricinfo_3'):
    if q[kk] and q[kk].isdigit():OBJ.setdefault(q['identifier'],[]).append(int(q[kk]))
NUM=('m','inn','no','r','c1','c5','b','rb','f6','w','rc','bb','w5','ct','st','pos')
def merged(F):
  "ball-by-ball records wherever Cricsheet has the match; the scorecard of every other match"
  out={};blank=lambda:dict({k:0 for k in NUM},hs=0,bbf=(0,0),td=collections.Counter(),first='9',last='0',name='',bat='',bowl='')
  def add(h,p):
    for k in NUM:h[k]+=p[k]
    h['hs']=max(h['hs'],p['hs'])
    if p['bbf'][0]>h['bbf'][0] or(p['bbf'][0]==h['bbf'][0] and p['bbf'][0] and p['bbf'][1]<h['bbf'][1]):h['bbf']=p['bbf']
  for cs,p in CSALL[F].items():
    o=next((x for x in OBJ.get(cs,[]) if x in HWHO),None)
    if o is None:o=(OBJ.get(cs) or [('cs',cs)])[0]
    h=out.setdefault(o,blank());add(h,p);h['td'].update(p['td']);h['first']=min(h['first'],p['first']);h['last']=max(h['last'],p['last'])
  exact=set();byday=collections.defaultdict(set)
  for dates,teams in CSSEEN[F]:
    for d in dates:exact.add((d,frozenset(teams)))
    for t in teams:
      if t in FULL:byday[dates[0]].add(t)
  n=0
  for mid,M in HFM[F].items():
    d=M['date']
    if (d,frozenset(M['teams'])) in exact or any(t in byday.get(d,()) for t in M['teams']):continue
    n+=1
    for o,l in M['lines'].items():
      h=out.setdefault(o,blank());add(h,l);h['first']=min(h['first'],d);h['last']=max(h['last'],d)
      if M['side'].get(o):h['td'][(M['side'][o],int(d[:4])//10*10)]+=1
  for o,h in out.items():
    w=HWHO.get(o)
    if w:h['name'],h['bat'],h['bowl']=w
  print(' merged',F,'players',len(out),'| matches from scorecards only:',n,'of',len(HFM[F]),'| from Cricsheet:',len(CSSEEN[F]))
  return out
def tdlist(td,need=0):
  td2=collections.Counter()
  for (t,y),c in td.items():
    if t in TEN:continue
    td2[(CN.get(TN.get(t,t),TN.get(t,t)),y)]+=c
  if not td2:return [],None,td2
  tot=sum(td2.values());l=sorted(f'{t}|{y}' for (t,y),c in td2.items() if c>=max(4,min(10,tot*.15)))
  if not l:(t,y),_=td2.most_common(1)[0];l=[f'{t}|{y}']
  tm=collections.Counter()
  for (t,y),c in td2.items():tm[t]+=c
  full=collections.Counter({t:c for t,c in tm.items() if t in FULL})
  main=tm.most_common(1)[0][0]
  if main not in FULL and full and need and full.most_common(1)[0][1]>=need:   # a real career for a full member before moving on
    main=full.most_common(1)[0][0];l=[x for x in l if x.split('|')[0] in FULL] or [f'{main}|{max(y for (t,y),c in td2.items() if t==main)}']
  return l,main,td2
def career(o,h,lim):
  "overwrite the headline figures of a pool row with the verified career record"
  outs=h['inn']-h['no'];sr=h['rb']/h['b']*100 if h['b'] else 0
  o.update(m=h['m'],r=h['r'],o=outs,avg=h['r']/max(1,outs),hs=h['hs'],c1=h['c1'],c5=h['c5'],w=h['w'],bavg=h['rc']/h['w'] if h['w'] else 0,ec=h['rc']/h['bb']*6 if h['bb'] else 0,bb=h['bb'],w5=h['w5'],ct=h['ct'],st=h['st'],pos=h['pos']/h['inn'] if h['inn'] else 11)
  if lim or sr:o['sr']=sr
  o['b']=h['r']/sr*100 if sr else (o.get('b') or h['r']*2)
VAL=[]
NP='/home/claude/tools/names.json'
NAMES=json.load(open(NP)) if os.path.exists(NP) else {}
MERGED={F_:merged(F_) for F_ in('test','odi','t20i')}
KEEP={o for F_ in MERGED for o,h in MERGED[F_].items() if h['st']>=max(3,h['m']*.04)}
AKA={'KS Duleepsinhji':'Duleep'}
OV=dict(x.split('=') for x in '''SPD Smith=Steve Smith|PJ Cummins=Pat Cummins|PWA Mulder=Wiaan Mulder|JP Inglis=Josh Inglis|S Joseph=Shamar Joseph|AS Joseph=Alzarri Joseph|MT Renshaw=Matt Renshaw|JP Duminy=JP Duminy|F du Plessis=Faf du Plessis|JA Burns=Joe Burns|TWM Latham=Tom Latham|LRPL Taylor=Ross Taylor|BJ Watling=BJ Watling|TG Southee=Tim Southee|MJ Henry=Matt Henry|JDS Neesham=Jimmy Neesham|UT Yadav=Umesh Yadav|KL Rahul=KL Rahul|RA Jadeja=Ravindra Jadeja|IS Sodhi=Ish Sodhi|AG Cremer=Graeme Cremer|JE Root=Joe Root|BA Stokes=Ben Stokes|JM Bairstow=Jonny Bairstow|CR Woakes=Chris Woakes|CH Morris=Chris Morris|JC Buttler=Jos Buttler|FDM Karunaratne=Dimuth Karunaratne|JK Silva=Kaushal Silva|MDKJ Perera=Kusal Perera|BKG Mendis=Kusal Mendis|WU Tharanga=Upul Tharanga|DAS Gunaratne=Asela Gunaratne|MDK Perera=Dilruwan Perera|HMRKB Herath=Rangana Herath|RAS Lakmal=Suranga Lakmal|CBRLS Kumara=Lahiru Kumara|CB Mpofu=Chris Mpofu|TD Paine=Tim Paine|TK Curran=Tom Curran|AB de Villiers=AB de Villiers|L Ngidi=Lungi Ngidi|LD Chandimal=Dinesh Chandimal|N Dickwella=Niroshan Dickwella|PADLR Sandakan=Lakshan Sandakan|FC Wilson=Fran Wilson|BL Mooney=Beth Mooney|AJ Blackwell=Alex Blackwell|JL Jonassen=Jess Jonassen|MD Gunathilaka=Danushka Gunathilaka|N Pradeep=Nuwan Pradeep|MVT Fernando=Vishwa Fernando|MJ Leach=Jack Leach|TA Blundell=Tom Blundell|DM Bess=Dom Bess|SM Curran=Sam Curran|KD Karthik=Dinesh Karthik|OJ Pope=Ollie Pope|GH Vihari=Hanuma Vihari|HDRL Thirimanne=Lahiru Thirimanne|S Samarawickrama=Sadeera Samarawickrama|MD Shanaka=Dasun Shanaka|ARS Silva=Roshen Silva|EC Joyce=Ed Joyce|WTS Porterfield=William Porterfield|A Balbirnie=Andy Balbirnie|WB Rankin=Boyd Rankin|TJ Murtagh=Tim Murtagh|A Dananjaya=Akila Dananjaya|CAK Rajitha=Kasun Rajitha|BT Foakes=Ben Foakes|BOP Fernando=Oshada Fernando|PVD Chameera=Dushmantha Chameera|JL Denly=Joe Denly|AR McBrine=Andy McBrine|MM Lanning=Meg Lanning|A Gardner=Ash Gardner|LH Ferguson=Lockie Ferguson|HE van der Dussen=Rassie van der Dussen|DP Sibley=Dom Sibley|WA Young=Will Young|PWH de Silva=Wanindu Hasaranga|DW Lawrence=Dan Lawrence|OE Robinson=Ollie Robinson|RTM Mendis=Ramesh Mendis|KL Cross=Kate Cross|SW Billings=Sam Billings|CE Dean=Charlie Dean|KIC Asalanka=Charith Asalanka|PHKD Mendis=Kamindu Mendis|M Theekshana=Maheesh Theekshana|NGRP Jayasuriya=Prabath Jayasuriya|DAJ Bracewell=Doug Bracewell|KNM Fernando=Nishan Fernando|WG Jacks=Will Jacks|JC Tongue=Josh Tongue|KJ Garth=Kim Garth|DN Wyatt=Danni Wyatt|DN Wyatt-Hodge=Danni Wyatt-Hodge|B White=Ben White|CL Tryon=Chloe Tryon|YBK Jaiswal=Yashasvi Jaiswal|D Madushanka=Dilshan Madushanka|AAP Atkinson=Gus Atkinson|M Prasidh Krishna=Prasidh Krishna|W O'Rourke=Will O'Rourke|BV Sears=Ben Sears|B Sai Sudharsan=Sai Sudharsan|N Shree Charani=Shree Charani|K Mishara=Kamil Mishara|CH Gayle=Chris Gayle|HH Dippenaar=Boeta Dippenaar|SJ Harmison=Steve Harmison|CS Martin=Chris Martin|JL Gunn=Jenny Gunn|WPUJC Vaas=Chaminda Vaas|CRD Fernando=Dilhara Fernando|SL Malinga=Lasith Malinga|CK Coventry=Charles Coventry|AM Blignaut=Andy Blignaut|VVS Laxman=VVS Laxman|MS Panesar=Monty Panesar|MF Maharoof=Farveez Maharoof|KMDN Kulasekara=Nuwan Kulasekara|MEK Hussey=Mike Hussey|BJ Hodge=Brad Hodge|MS Dhoni=MS Dhoni|HMCM Bandara=Malinga Bandara|JA Rudolph=Jacques Rudolph|RP Singh=RP Singh|S Sreesanth=S Sreesanth|HAPW Jayawardene=Prasanna Jayawardene|LPC Silva=Chamara Silva|MS Sinclair=Mathew Sinclair|MJ Prior=Matt Prior|CT Tremlett=Chris Tremlett|RS Bopara=Ravi Bopara|UWMBCA Welegedara=Chanaka Welegedara|GB Hogg=Brad Hogg|CJL Rogers=Chris Rogers|SM Warnapura=Malinda Warnapura|DR Flynn=Daniel Flynn|T Thushara=Thilan Thushara|BJ Haddin=Brad Haddin|BAW Mendis=Ajantha Mendis|KTGD Prasad=Dhammika Prasad|PJ Hughes=Phil Hughes|BW Hilfenhaus=Ben Hilfenhaus|IJL Trott=Jonathan Trott|JA Morkel=Albie Morkel|DE Bollinger=Doug Bollinger|TG McIntosh=Tim McIntosh|TT Bresnan=Tim Bresnan|NT Paranavitana=Tharanga Paranavitana|R Rampaul=Ravi Rampaul|S Randiv=Suraj Randiv|NLTC Perera=Thisara Perera|P Kumar=Praveen Kumar|S Prasanna=Seekkuge Prasanna|RMS Eranga=Shaminda Eranga|EJM Cowan=Ed Cowan|R Vinay Kumar=Vinay Kumar|V Sibanda=Vusi Sibanda|RW Price=Ray Price|NRD Compton=Nick Compton|AJ Bichel=Andy Bichel|UDU Chandana=Upul Chandana|CL Cairns=Chris Cairns|SMSM Senanayake=Sachithra Senanayake|CJ Jordan=Chris Jordan|AD Hales=Alex Hales|TAM Siriwardana=Milinda Siriwardana|J Liyanage=Janith Liyanage|E Malinga=Eshan Malinga|FJ Klaassen=Fred Klaassen|CA Lynn=Chris Lynn|MH Cross=Matthew Cross|RD Berrington=Richie Berrington|CB Sole=Chris Sole|AC Jayangani=Chamari Athapaththu|MADD Surangika=Dilani Manodara|LE Kaushalya=Eshani Lokusuriyage|KDU Prabodhani=Udeshika Prabodhani|BMSM Kumari=Sugandika Kumari|SIP Fernando=Inoshi Priyadharshani|GWHM Perera=Hasini Perera|KADA Kanchana=Ama Kanchana|JDF Vandersay=Jeffrey Vandersay|GSNFG Jayasuriya=Shehan Jayasuriya|SMA Priyanjan=Ashan Priyanjan|MDN Hansika=Nipuni Hansika|SW Bates=Suzie Bates|AC Kerr=Amelia Kerr|LMM Tahuhu=Lea Tahuhu|MAA Sanjeewani=Anushka Sanjeewani|NND de Silva=Nilakshi de Silva|JH Davey=Josh Davey|HG Munsey=George Munsey|BTJ Wheal=Brad Wheal|HASD Siriwardene=Shashikala Siriwardene|BMAJ Mendis=Jeevan Mendis|WK Dilhari=Kavisha Dilhari|J Little=Josh Little|BYA Mendis=Avishka Mendis|BN Cooper=Ben Cooper|PD Salt=Phil Salt|SJ Myburgh=Stephan Myburgh|PBB Rajapaksa=Bhanuka Rajapaksa|K Gowtham=Krishnappa Gowtham|BR McDermott=Ben McDermott|DT Christian=Dan Christian|AT Nidamanuru=Teja Nidamanuru|FH Allen=Finn Allen|CN Greaves=Chris Greaves|RMVD Gunaratne=Vishmi Gunaratne|IC Gaze=Izzy Gaze|TH David=Tim David|CV Varun=Varun Chakravarthy|TB Robinson=Tim Robinson|DR Gibson=Dani Gibson|JWM Dalrymple=Jamie Dalrymple|DT Johnston=Trent Johnston|JR Hopes=James Hopes|RN ten Doeschate=Ryan ten Doeschate|LJ Wright=Luke Wright|BCJ Cutting=Ben Cutting|N Thushara=Nuwan Thushara|R Sai Kishore=Sai Kishore|S Aravind=Sreenath Aravind|P Simran Singh=Prabhsimran Singh|M Shahrukh Khan=Shahrukh Khan|DB Ravi Teja=Ravi Teja|S Anirudha=Anirudha Srikkanth|A Ashish Reddy=Ashish Reddy|WIA Fernando=Avishka Fernando|PJ Moor=PJ Moor|V Suryavanshi=Vaibhav Suryavanshi|DS Rathi=Digvesh Rathi|Y Venugopal Rao=Venugopal Rao|SHT Kandamby=Thilina Kandamby|DS Smith=Devon Smith|MM Ali=Moeen Ali|SN Khan=Sarfaraz Khan|M Labuschagne=Marnus Labuschagne|M Kaif=Mohammad Kaif|DB Das=Debabrata Das|PM Weerakkody=Prasadani Weerakkody|KKDK Sharma=Kuldeep Sharma|DPMD Jayawardene=Mahela Jayawardene|DM de Silva=Dhananjaya de Silva|M Muralitharan=Muttiah Muralitharan|WGAKK Kulasuriya=Achini Kulasuriya|RM Ghosh=Richa Ghosh|BFW de Leede=Bas de Leede|PJ Sangwan=Pradeep Sangwan|KH Sciver-Brunt=Katherine Sciver-Brunt|AM Fernando=Asitha Fernando'''.split('|'))
def disp(i):
  u=re.sub(r' \(\d\)$','',N[i])
  if u in OV:return OV[u]
  p=u.split()
  if len(p)<2 or not p[0].isupper():return u
  m=M.get(i)
  if m is None or str(m.full_name)=='nan':return u
  fw=[w for w in str(m.full_name).split()]
  # given name must start with the first initial and not be the surname
  if fw and fw[0][0]==p[0][0] and fw[0]!=p[-1] and not(m.country=='Sri Lanka' and len(p[0])>2):return fw[0]+' '+' '.join(p[1:])
  return u
def style(s):
  s=str(s)
  if s=='nan':return '',''
  s=s.split(',')[0].replace('Right arm ','Right-arm ').replace('Left arm ','Left-arm ').replace('Slow Left-arm Orthodox','Slow left-arm orthodox').replace('Slow Left arm Orthodox','Slow left-arm orthodox').strip()
  l=s.lower().replace('medium fast','fast-medium').replace('fast medium','fast-medium').replace('medium-fast','fast-medium')
  if 'offbreak'in l:return 'Right-arm offbreak','S'
  if 'legbreak' in l:return 'Legbreak','S'
  if 'orthodox' in l:return 'Slow left-arm orthodox','S'
  if 'wrist' in l:return 'Left-arm wrist spin','S'
  if 'left' in l and l.endswith('slow'):return 'Slow left-arm orthodox','S'
  l=l[0].upper()+l[1:]
  if l.endswith('bowler') or l.endswith('slow'):l='Right-arm medium'
  return l,'P'
TN={'Delhi Daredevils':'Delhi Capitals','Kings XI Punjab':'Punjab Kings','Royal Challengers Bangalore':'Royal Challengers Bengaluru','Rising Pune Supergiant':'Rising Pune Supergiants'}
CN={'United States of America':'USA','United Arab Emirates':'UAE'}
TEN={'World XI','ICC World XI','Africa XI','Asia XI'}
TH={'test':10,'odi':20,'t20i':17,'ipl':20,'odiw':18,'t20iw':20,'lg':30}
BM={'test':35,'odi':15,'t20i':6,'ipl':6,'odiw':15,'t20iw':6,'lg':6}  # balls a match to count as a real bowler
ERS={1970:64,1980:68,1990:73}; ERE={1970:3.75,1980:4.1,1990:4.45}
def curve(idx,ranks):
  "rank -> rating, smooth on index between rank anchors"
  s=sorted(idx,reverse=True);n=len(s);A=[(s[min(n-1,int(r))],v) for r,v in ranks]
  def f(x):
    if x>=A[0][0]:return min(99,A[0][1])
    for (a,va),(b,vb) in zip(A,A[1:]):
      if x>=b:return vb+(va-vb)*((x-b)/((a-b) or 1))
    return max(5,A[-1][1]*(x/A[-1][0])**1.4)
  return f
os.makedirs('/home/claude/app/data',exist_ok=True)
def xof(o):
  r=o.get('_r')
  if not r or not r['b']+r['bb']:return 0
  fl=lambda l:[v for t in l for v in t]
  x=[r['dotb'],r['dotw'],r['md'],r['dk'],r['f4'],r['f6'],r['bi'][0],-r['bi'][1],r['inn']-r['o']]+r['vt']['P']+r['vt']['S']+r['vh']['L']+r['vh']['R']
  if F!='test':x+=fl(r['ph'])+fl(r['pb'])
  return x
summary={}
for F in TH:
  lim=F!='test';base=[];HM=MERGED.get(F);ALIAS_USED=set()
  L={'test':LT,'odi':LO}.get(F,{}); used=set()
  uni={who[k][0]:k for k in L if who[k][0]!='-'}
  T0,T1=0,0
  eb={k[1]:v for k,v in era.items() if k[0]==F}
  ref=sum(v[0] for v in eb.values())/sum(v[1] for v in eb.values())*100
  refavg=sum(v[0] for v in eb.values())/sum(v[2] for v in eb.values())
  he=HERA.get(F,{})
  eavg=lambda y:(eb[y][0]/eb[y][2]) if y in eb and eb[y][1]>20000 and eb[y][2] else (he[y][2]/he[y][3]) if y in he and he[y][3]>300 else refavg
  def eraf(tdl):
    ys=[int(t.split('|')[1]) for t in tdl] or [2010]
    return max(.8,min(1.25,refavg/(sum(eavg(y) for y in ys)/len(ys))))
  esr=lambda y:(eb[y][0]/eb[y][1]*100) if y in eb and eb[y][1]>20000 else (he[y][0]/he[y][1]*100) if y in he and he[y][1]>20000 and lim else ERS.get(y,ref)
  rows=[]
  for i,f in P.items():
    if F not in f:continue
    r=f[F]
    lg=uni.get(N[i])
    hh=None
    if HM is not None:
      ob=next((x for x in OBJ.get(i,[]) if x in HM),None);hh=HM.get(ob)
      if hh is not None:hh['_used']=1
    if (hh['m'] if hh else r['m'])<TH[F] and not lg:continue
    m=M.get(i);td=collections.Counter()
    for (t,y),c in r['td'].items():
      if t in TEN:continue
      td[(CN.get(TN.get(t,t),TN.get(t,t)),y)]+=c
    if not td:continue
    tm=collections.Counter()
    for (t,y),c in td.items():tm[t]+=c
    main=tm.most_common(1)[0][0]
    country=main
    if F in('ipl','lg'):country=CN.get(str(m.country),str(m.country)) if m is not None else 'India'
    bs,ps=style(m.bowling_style) if m is not None else ('','')
    pr=str(m.playing_role) if m is not None else ''
    kp='Wicketkeeper' in pr or r['st']>=max(3,r['m']*.04)
    yrs=sum(y*c for (t,y),c in td.items())/sum(td.values())
    es=sum(esr(y)*c for (t,y),c in td.items())/sum(td.values())
    o=dict(n=disp(i),c=country,h='L' if m is not None and str(m.batting_style).lower().startswith('left') else 'R',bs=bs,ps=ps,pos=r['pos']/r['inn'] if r['inn'] else 11,k=kp,
      td=sorted(f'{t}|{y}' for (t,y),c in td.items() if c>=(5 if F in('ipl','lg') else max(4,min(10,sum(td.values())*.15)))),
      m=r['m'],r=r['r'],o=r['o'],b=r['b'],avg=r['r']/max(1,r['o']),sr=r['r']/max(1,r['b'])*100,hs=r['hs'],c1=r['h100'],c5=r['h50'],w=r['w'],bavg=r['br']/r['w'] if r['w'] else 0,ec=r['br']/r['bb']*6 if r['bb'] else 0,bb=r['bb'],w5=r['w5'],ct=r['ct'],st=r['st'],s6=r['f6']/max(1,r['b'])*1000,es=es,lg=0)
    o['h']='L' if m is not None and str(m.batting_style).lower().startswith('left') else 'R'
    if lg:used.add(lg);o['_l']=lg
    o['_r']=r
    if hh is not None:
      cs_m,cs_r,cs_w=o['m'],o['r'],o['w'];career(o,hh,lim)
      l2,main2,td2=tdlist(hh['td'],TH[F])
      if l2 and main2 not in FULL and F in('odi','t20i'):continue
      if l2:o['td']=l2;o['c']=main2;o['es']=sum(esr(y)*c for (t,y),c in td2.items())/sum(td2.values())
      if ob in KEEP:o['k']=True
      VAL.append((F,o['n'],'cricsheet' if not lg else 'cs-legend',cs_m,cs_r,cs_w,o['m'],o['r'],o['w']))
    if lg:o['n']=lg;ALIAS_USED.add(lg)
    o['uid']=str(ob) if (HM is not None and hh is not None) else 'cs'+str(i)
    rows.append(o)
  if HM is not None:
    # everyone else with a real career: the players Cricsheet's ball-by-ball era never saw
    lname={}
    for k,v in L.items():
      un,c,h_,bst,pos,dec,kp=who[k]
      if k in ALIAS_USED:continue
      sur=AKA.get(k,k).split()[-1].lower();hm,hr=v[0],v[1]
      cand=[(o_,h) for o_,h in HM.items() if not h.get('_used') and h.get('name') and h['name'].split()[-1].lower()==sur and abs(h['m']-hm)<=max(3,hm*.06) and abs(h['r']-hr)<=max(60,hr*.06)]
      same=[x for x in cand if x[1]['name'].lower()==k.lower()]
      if same:cand=same
      if len(cand)==1:lname[cand[0][0]]=k
      else:print('  LEGEND NOT MATCHED',F,k,[(h['name'],h['m'],h['r']) for _,h in cand][:4])
    for ob,h in HM.items():
      if h.get('_used') or (h['m']<TH[F] and ob not in lname):continue
      l2,main2,td2=tdlist(h['td'],TH[F])
      if not l2 or not h.get('name') or main2 not in FULL:continue
      k=lname.get(ob);w_=who.get(k) if k else None
      s_,p_=style(h['bowl']) if h['bowl'] and h['bowl']!='nan' else (style(w_[3]) if w_ and w_[3] else ('',''))
      o=dict(n=k or h['name'],c=main2,h='L' if h['bat'].lower().startswith('left') else 'R',bs=s_,ps=p_,k=ob in KEEP or bool(w_ and w_[6]),td=l2,s6=h['f6']/h['b']*1000 if h['b'] else 0,sr=0,lg=1,es=sum(esr(y)*c for (t,y),c in td2.items())/sum(td2.values()))
      career(o,h,lim);o['uid']=str(ob)
      if k:
        v=L[k];VAL.append((F,k,'hand',int(v[0]),int(v[1]),int(v[6 if lim else 5]),o['m'],o['r'],o['w'],round(v[2],2),round(o['avg'],2)))
      rows.append(o)
  else:
    pass
  # indices
  for o in rows:
    k=12;pa=refavg*(.75 if o['pos']<7.5 else .45)
    o['ea']=eraf(o['td'])   # runs were cheaper in some eras than others: averages are read against the era's own run-per-wicket
    av=(o['r']+pa*k)/(o['o']+k)*o['ea']
    sr=(o['sr']/o['es']*ref) if (o['sr'] and lim) else ref
    kb=150;sr=(sr*o['b']+ref*.95*kb)/(o['b']+kb)
    o['asr']=sr
    a,b=dict(test=(1,0),odi=(1,.75),odiw=(1,.75)).get(F,(.62,1.25))
    o['bi']=(av/refavg)**a*(sr/ref)**b*(1+(.035 if not lim else .025)*math.log(min(o['m'],{'test':40,'odi':90,'odiw':60}.get(F,50))))
    wpm=o['bb']/o['m'];o['isb']=o['w']>=8 and wpm>=BM[F]
    kw=30 if not lim else 24
    pba={'test':37,'odi':37,'t20i':30,'ipl':34,'odiw':33,'t20iw':27,'lg':30}[F]
    ba=(o['w']*o['bavg']+pba*kw)/(o['w']+kw)*o['ea']
    pe=ref*.06*1.02
    ec=(o['ec']/o['es']*ref) if (lim and o['ec']) else pe
    kk=500 if 'odi' in F else 260
    ec=(ec*o['bb']+pe*1.04*kk)/(o['bb']+kk) if lim else pe
    o['aec']=ec
    a,b=dict(test=(1,0),odi=(.9,1.1),odiw=(.9,1.1)).get(F,(.7,1.5))
    o['wi']=(pba/ba)**a*(pe/ec)**b*(1+.05*math.log(max(1,o['w']/max(1,o['m'])*(4 if not lim else 8)))*(1 if not lim else .6))*(1+.035*math.log(max(3,min(o['w'],{'test':120,'odi':120}.get(F,60)))))
  n=len(rows);seenj=set()
  B=curve([o['bi'] for o in rows if o['pos']<=7.5],[(1,97),(5,94),(15,90),(40,84),(90,76),(160,67),(260 if n>350 else 130,57)][:7] if n>350 else [(1,97),(4,93),(10,89),(25,82),(50,73),(80,63),(110,54)])
  W=curve([o['wi'] for o in rows if o['isb']],[(1,97),(5,94),(15,90),(40,84),(90,75),(150,65),(210,55)] if n>350 else [(1,97),(4,93),(10,89),(25,82),(45,74),(70,63),(95,54)])
  for o in rows:
    o['BT']=round(B(o['bi']));o['BW']=round(W(o['wi'])) if o['isb'] else (round(min(44,W(o['wi'])*.6)) if o['bb']>60 else 0)
    if o['isb'] and o['bb']/o['m']<BM[F]*1.7:o['BW']=round(o['BW']*.93)
    jd=JUDGE.get(F,{}).get(o['n']);o['jf']=0;o['jn']=0
    if jd:
      seenj.add(o['n'])
      if jd[0]>o['BT']:o['BT']=jd[0];o['jf']|=1
      if jd[1]>o['BW']:o['BW']=jd[1];o['jf']|=2;o['isb']=True
      if o['jf']:o['jn']=jd[2] or 1
    cpm=o['ct']/o['m'];o['FD']=round(min(96,(60 if o['k'] and o['st'] else 45)+ (min(1,(o['ct']+o['st'])/o['m']/(2.6 if not lim else 1.4 if 'odi' in F else .9))*36 if o['k'] and o['st'] else min(1,cpm/(1.1 if not lim else .52))*48)))
    bt,bw=o['BT'],o['BW'];o['role']='WK' if o['k'] and o['BW']<60 else 'AR' if bw>=48 and bt>=50 and o['pos']<=8.3 else 'BWL' if bw>bt and o['isb'] else 'BAT'
    hi,lo=max(bt,bw),min(bt,bw)
    ov=hi+(max(0,lo-45)*.16 if o['role']=='AR' else 0)+(2 if o['role']=='WK' else 0)
    o['OV']=min(99,round(ov))
    if o['n']=='Don Bradman':o['BT']=o['OV']=99
  rows.sort(key=lambda o:(-o['OV'],-max(o['BT'],o['BW']),-o['m']))
  # A display name, once given, is permanent (tools/names.json): namesakes can never swap, whatever happens to ratings or career lengths.
  path=f'/home/claude/app/data/{F}.json'
  try:prev=json.load(open(path))
  except Exception:prev=None
  taken={v for k_,v in NAMES.items() if k_.startswith(F+':')};pn=collections.defaultdict(list)
  if prev:
    for r_ in prev['rows']:pn[re.sub(r' \([A-Z]{3}\)$| II$','',r_[0])].append(r_)
  groups=collections.defaultdict(list)
  for o in rows:
    key=F+':'+o['uid']
    if key in NAMES:o['n']=NAMES[key]
    else:groups[o['n']].append(o)
  for base,os_ in groups.items():
    cands=[r_ for r_ in pn.get(base,[]) if r_[0] not in taken]
    for o in sorted(os_,key=lambda o:(-o['m'],-o['r'])):
      best=None
      if cands:
        cost=lambda r_:(0 if(('('+o['c'][:3].upper()+')') in r_[0] or r_[1]==o['c']) else 5000)+abs(r_[9]-o['m'])+abs(r_[10]-o['r'])/20
        best=min(cands,key=cost)
        if cost(best)>=5000 and len(os_)>1 and len(cands)<len(os_):best=None
      if best is not None:cands.remove(best);nm_=best[0]
      else:
        nm_=base
        if nm_ in taken:nm_=base+(f" ({o['c'][:3].upper()})" if F not in('ipl','lg') else ' II')
        q=2
        while nm_ in taken:nm_=f'{base} {q}';q+=1
      o['n']=nm_;taken.add(nm_);NAMES[F+':'+o['uid']]=nm_
  f=lambda x,p=1:round(x,p) if p else int(round(x))
  rec={}
  for o in rows:
    if o['n'] in rec:print('DUP NAME',F,o['n']);continue
    rec[o['n']]=[o['n'],o['c'],o['h'],o['bs'],o['ps'],f(o['pos']),int(bool(o['k'])),o['role'],list(o['td']),o['m'],o['r'],f(o['avg'],2),f(o['sr'],1) if o['sr'] else 0,o['hs'],o['c1'],o['c5'],o['w'],f(o['bavg'],2),f(o['ec'],2),o['w5'],o['ct'],o['st'],f(o['s6'],0),o['BT'],o['BW'],o['FD'],o['OV'],o['lg'],f(o['asr']),f(o['aec'],2),f(o['bb']/o['m'],0),xof(o),o['jf'],o['jn'],round(o['ea'],3)]
  # A player's place in the file is permanent: saved scores, share links and live rooms name players by that place.
  # So the order of the previous file is kept, and anyone new goes on the end.
  order=[];kept=0
  if prev:
    for r_ in prev['rows']:
      if r_[0] in rec:order.append(rec.pop(r_[0]))
      else:
        r2=list(r_);r2[3]=prev['styles'][r_[3]];r2[8]=[prev['teams'][t] for t in r_[8]]
        if len(r2)<35:r2.append(1)
        order.append(r2);kept+=1;print('  no longer built, kept as it was:',F,r_[0])
  added=[o['n'] for o in rows if o['n'] in rec]
  order+=[rec[n_] for n_ in added]
  tl=sorted({t for r_ in order for t in r_[8]});ti={t:i for i,t in enumerate(tl)};bl=sorted({r_[3] for r_ in order})
  out=[r_[:3]+[bl.index(r_[3])]+r_[4:8]+[[ti[t] for t in r_[8]]]+r_[9:] for r_ in order]
  print('  order kept for',len(order)-len(added),'| new on the end:',len(added),added[:12],'| kept though not rebuilt:',kept)
  J=dict(teams=tl,styles=bl,sr=round(ref,1),avg=round(refavg,1),last=last[F],rows=out)
  # an array of records so the file stays diffable, header first
  with open(f'/home/claude/app/data/{F}.json','w') as fh:
    fh.write('{"teams":%s,\n"styles":%s,"sr":%s,"avg":%s,"last":"%s","rows":[\n'%(json.dumps(tl),json.dumps(bl),J['sr'],J['avg'],last[F])+',\n'.join(json.dumps(x,separators=(',',':'),ensure_ascii=False) for x in out)+'\n]}')
  print('\n==',F,n,os.path.getsize(f'/home/claude/app/data/{F}.json')//1024,'KB',collections.Counter(o['role'] for o in rows))
  print(' TOP',[(o['n'],o['role'],o['BT'],o['BW'],o['OV']) for o in rows[:28]])
  print(' BWL',[(o['n'],o['BW']) for o in sorted(rows,key=lambda o:-o['BW'])[:14]])
  print(' BAT',[(o['n'],o['BT']) for o in sorted(rows,key=lambda o:-o['BT'])[:22]])
  print(' INIT',[o['n'] for o in rows if o['n'].split()[0].isupper()])
  print(' AR',[(o['n'],o['BT'],o['BW'],o['OV']) for o in rows if o['role']=='AR'][:30])
  print(' JUDGE missing',set(JUDGE.get(F,{}))-seenj,[(o['n'],o['BT'],o['BW'],o['jf']) for o in rows if o['n'] in JUDGE.get(F,{})])
  print(' bot',[(o['n'],o['OV']) for o in rows[-6:]])

hd=[v for v in VAL if v[2]=='hand'];bad=[v for v in hd if v[3]!=v[6] or v[4]!=v[7] or v[5]!=v[8] or abs(v[9]-v[10])>.011]
print('\nVALIDATION hand-entered legends:',len(hd),'checked,',len(bad),'had at least one wrong figure (matches, runs, wickets or average)')
print(' examples',sorted(bad,key=lambda v:-abs(v[4]-v[7])-abs(v[5]-v[8]))[:10])
for F_ in('test','odi'):
  cs=[v for v in VAL if v[2]=='cricsheet' and v[0]==F_];sh=[v for v in cs if v[6]!=v[3] or v[4]!=v[7] or v[5]!=v[8]];big=[v for v in sh if v[6]-v[3]>=5]
  print('VALIDATION',F_,'players shown with Cricsheet-only figures before:',len(cs),'| figures changed:',len(sh),'| missing 5+ matches:',len(big),sorted(big,key=lambda v:-(v[6]-v[3]))[:8])

json.dump(NAMES,open(NP,'w'),ensure_ascii=False,separators=(',',':'),sort_keys=True);print('names on file',len(NAMES))
pickle.dump({F_:{o:{k:v for k,v in h.items() if k!='_used'} for o,h in MERGED[F_].items()} for F_ in MERGED},open('/home/claude/data/merged.pkl','wb'))
