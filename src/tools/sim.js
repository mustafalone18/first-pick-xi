require('../app/engine.js');const fs=require('fs');
const R={teams:[],decades:[],hand:'any',ceiling:0,maxNation:0,maxStars:11,overseas:11,minK:1,minB:5,minAR:0,cpu:'normal',rerolls:2,cards:4,cap:100};
for(const k of Object.keys(E.POOLS)){for(const PT of ['mixed','grounds']){
 const pool=E.loadPool(k,JSON.parse(fs.readFileSync('../app/data/'+k+'.json')));const r=E.rng(7);
 let t0=Date.now();const pf=E.perfectXI(pool.P,R,k==='ipl');console.log('\n'+k,pool.P.length,'perfect',pf.xi.toFixed(1),(Date.now()-t0)+'ms',E.autoOrder(pf.sq).map(p=>p.n).join(', '));
 let tot=[],wk=[],inn2=[],draw=0,n=0,inns=0,overs=[],sc=[],pw=0,scs=[];t0=Date.now();
 for(let s=0;s<12;s++){
  const riv=E.rivals(pool.P,R,k==='ipl',r,7,'normal');
  // a human-ish solo team: best of 4 random each slot
  const me=E.rivals(pool.P,R,k==='ipl',r,1,s<4?'easy':'normal')[0];me.name='me';
  const S=E.season([s>=8?{name:'P',sq:pf.sq,order:E.autoOrder(pf.sq)}:me,...riv],pool,r,{games:14,pitch:PT});
  const row=S.tab.find(x=>x.t===0);const xi=E.rateXI(s>=8?pf.sq:me.sq).xi;const q=E.score(xi,pf.xi,{w:row.w,d:row.d,p:row.p,champ:S.champ===0,runner:S.runner===0},'spin',R);
  scs.push(`${xi.toFixed(0)}:${row.w}-${row.l}-${row.d}=${q.total}`);
  for(const m of S.matches){n++;if(m.win<0)draw++;m.inn.forEach((x,i)=>{if(i<1)tot.push(x.runs);else inn2.push(x.runs);wk.push(x.wk);overs.push(x.balls/6)})}
 }
 const a=l=>(l.reduce((x,y)=>x+y,0)/l.length).toFixed(1);tot.sort((x,y)=>x-y);
 console.log(PT,' 1st',a(tot),'p5',tot[Math.floor(tot.length*.05)],'p95',tot[Math.floor(tot.length*.95)],'later',a(inn2),'wk',a(wk),'ov',a(overs),'draw',(draw/n).toFixed(2),'ms/season',(Date.now()-t0)/12,'\n',scs.join(' '));
}}
