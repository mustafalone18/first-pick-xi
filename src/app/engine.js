/* First Pick XI: draft rules, ratings, CPU drafters and the match simulator. No DOM in this file. */
(function (root) {
'use strict';
/* Powers and exponentials built from plain arithmetic, so every phone simulates the same match ball for ball.
   The built-in versions can differ in the last digit between browsers, which is enough to change a result. */
const LN2 = 0.6931471805599453;
function dlog(x) { if (!(x > 0)) return -745; let e = 0; while (x >= 1.4142135623730951) { x *= .5; e++; } while (x < .7071067811865476) { x *= 2; e--; } const s = (x - 1) / (x + 1), s2 = s * s; let t = s, sum = s; for (let n = 3; n <= 25; n += 2) { t *= s2; sum += t / n; } return e * LN2 + 2 * sum; }
function dexp(x) { if (x > 700) x = 700; if (x < -700) return 0; let k = Math.round(x / LN2); const r = x - k * LN2; let t = 1, sum = 1; for (let n = 1; n <= 18; n++) { t *= r / n; sum += t; } while (k > 0) { sum *= 2; k--; } while (k < 0) { sum *= .5; k++; } return sum; }
const dpow = (x, y) => x <= 0 ? 0 : dexp(y * dlog(x));
const COLS = ['n','c','h','bs','ps','pos','k','role','td','m','r','avg','sr','hs','c1','c5','w','bavg','ec','w5','ct','st','s6','BT','BW','FD','OV','lg','asr','aec','bpm','x','jf','jn','ea'];
const POOLS = {
  test:  {name:'Test, all time', short:'Test', fmt:'test'},
  odi:   {name:'ODI, all time', short:'ODI', fmt:'odi'},
  t20i:  {name:'T20 internationals', short:'T20I', fmt:'t20'},
  ipl:   {name:'IPL', short:'IPL', fmt:'t20'},
  odiw:  {name:"Women's ODI", short:'W ODI', fmt:'odi'},
  t20iw: {name:"Women's T20I", short:'W T20I', fmt:'t20'},
  lg:    {name:'T20 leagues', short:'Leagues', fmt:'t20'}
};
const EV = 6;   /* bump when ratings or the simulation change: older results then stop being replayable */
const ONE = {phR: [1, 1, 1], phO: [1, 1, 1], tR: [1, 1], tO: [1, 1], bR: [1, 1, 1], bW: [1, 1, 1], hR: [1, 1], hW: [1, 1]};

/* ---------- random numbers: seeded, so a daily draft is the same for everyone ---------- */
function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.state = () => a;
  f.int = n => Math.floor(f() * n);
  f.pick = l => l[Math.floor(f() * l.length)];
  f.norm = () => (f() + f() + f() + f() - 2) * 1.73;
  f.shuffle = l => { const o = l.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return f;
}
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ---------- pools ---------- */
function loadPool(key, json) {
  const P = json.rows.map((row, i) => {
    const p = {i};
    COLS.forEach((k, j) => p[k] = row[j]);
    p.bs = json.styles[p.bs];
    p.td = p.td.map(t => { const [team, y] = json.teams[t].split('|'); return {t: team, y: +y}; });
    p.dec = [...new Set(p.td.map(x => x.y))].sort();
    p.teams = [...new Set(p.td.map(x => x.t))];
    p.bowls = p.BW >= 45 || p.role === 'BWL';
    return p;
  });
  splits(P); judged(P, json.avg);
  return {key, fmt: POOLS[key].fmt, P, stamp: json.last + '/' + EV, sr: json.sr, avg: json.avg, last: json.last,
    teams: [...new Set(P.flatMap(p => p.teams))].sort(), countries: [...new Set(P.map(p => p.c))].sort(),
    decades: [...new Set(P.flatMap(p => p.dec))].sort()};
}
/* unpack the ball-by-ball splits and turn them into match-up multipliers, each relative to the pool's norm and shrunk towards 1 on small samples */
function splits(P) {
  const z = () => [0, 0, 0], add = (a, b) => { a[0] += b[0]; a[1] += b[1]; a[2] += b[2]; };
  const N = {ph: [z(), z(), z()], pb: [z(), z(), z()], vt: [z(), z()], vh: [z(), z()], bt: z(), bw: z(), tt: z(), hh: z()};
  for (const p of P) {
    const x = p.x; p.M = ONE; p.sp = null; delete p.x;
    if (!x) continue;
    const g = i => [x[i] || 0, x[i + 1] || 0, x[i + 2] || 0];
    const s = p.sp = {dotb: x[0], dotw: x[1], md: x[2], dk: x[3], f4: x[4], f6: x[5], best: [x[6], x[7]], no: x[8], vt: [g(9), g(12)], vh: [g(15), g(18)], ph: [g(21), g(24), g(27)], pb: [g(30), g(33), g(36)], bt: z(), bw: z(), tt: z(), hh: z()};
    s.ph.forEach((t, k) => { add(s.bt, t); add(N.ph[k], t); add(N.bt, t); }); s.pb.forEach((t, k) => { add(s.bw, t); add(N.pb[k], t); add(N.bw, t); });
    s.vt.forEach((t, k) => { add(s.tt, t); add(N.vt[k], t); add(N.tt, t); }); s.vh.forEach((t, k) => { add(s.hh, t); add(N.vh[k], t); add(N.hh, t); });
  }
  const rel = (a, A, b, B, ni, k) => {
    if (!a[1] || !A[1] || !b[1] || !B[1] || !b[ni] || !A[ni] || !B[ni]) return 1;
    const m = (a[ni] / a[1]) / (b[ni] / b[1]) / ((A[ni] / A[1]) / (B[ni] / B[1]));
    return Math.max(.7, Math.min(1.4, 1 + (m - 1) * a[1] / (a[1] + k)));
  };
  for (const p of P) {
    const s = p.sp; if (!s) continue;
    p.M = {phR: s.ph.map((t, k) => rel(t, N.ph[k], s.bt, N.bt, 0, 150)), phO: s.ph.map((t, k) => rel(t, N.ph[k], s.bt, N.bt, 2, 300)),
      tR: s.vt.map((t, k) => rel(t, N.vt[k], s.tt, N.tt, 0, 300)), tO: s.vt.map((t, k) => rel(t, N.vt[k], s.tt, N.tt, 2, 450)),
      bR: s.pb.map((t, k) => rel(t, N.pb[k], s.bw, N.bw, 0, 240)), bW: s.pb.map((t, k) => rel(t, N.pb[k], s.bw, N.bw, 2, 420)),
      hR: s.vh.map((t, k) => rel(t, N.vh[k], s.hh, N.hh, 0, 500)), hW: s.vh.map((t, k) => rel(t, N.vh[k], s.hh, N.hh, 2, 700))};
  }
}
/* what the simulation takes a player's batting and bowling to be worth */
/* averages are read against the scoring of the player's own era: ea is above 1 for low-scoring eras and below 1 for high-scoring ones */
const simAv = (p, avg) => (p.r + avg * (p.pos < 7.5 ? .75 : .45) * 14) / ((p.avg ? p.r / p.avg : 1) + 14) * (p.ea || 1);
const simBa = (p, avg) => (p.w * p.bavg + avg * 1.22 * 28) / (p.w + 28) * (p.ea || 1);
/* a player rated on judgement plays like others of that rating, so a short career is no handicap on the field */
function judged(P, avg) {
  const med = l => { l.sort((a, b) => a - b); return l[l.length >> 1]; };
  for (const p of P) {
    if (p.jf & 1) for (const d of [2, 4, 8]) { const l = P.filter(q => !(q.jf & 1) && q.pos <= 7.5 && Math.abs(q.BT - p.BT) <= d); if (l.length >= 3) { p.jav = Math.max(simAv(p, avg), med(l.map(q => simAv(q, avg)))); break; } }
    if (p.jf & 2) for (const d of [2, 4, 8]) { const l = P.filter(q => !(q.jf & 2) && q.BW >= 45 && Math.abs(q.BW - p.BW) <= d); if (l.length >= 3) { p.jba = Math.min(simBa(p, avg), med(l.map(q => simBa(q, avg)))); p.jec = Math.min(p.aec, med(l.map(q => q.aec))); break; } }
  }
}
function filterPool(pool, R) {
  return pool.P.filter(p =>
    (!R.teams.length || p.teams.some(t => R.teams.includes(t))) &&
    (!R.decades.length || p.td.some(x => R.decades.includes(x.y) && (!R.teams.length || R.teams.includes(x.t)))) &&
    (R.hand === 'any' || p.h === R.hand) &&
    (!R.ceiling || p.OV <= R.ceiling) &&
    (!R.maxM || p.m <= R.maxM) &&
    (!R.legendsOnly || p.lg));
}
const price = p => Math.max(3, Math.round(3 + 22 * dpow(Math.max(0, p.OV - 48) / 51, 2.1)));

/* ---------- squad rules ---------- */
function tally(sq) {
  const t = {n: sq.length, k: 0, b: 0, ar: 0, star: 0, os: 0, c: {}};
  for (const p of sq) { if (p.k) t.k++; if (p.bowls) t.b++; if (p.role === 'AR') t.ar++; if (p.OV >= 90) t.star++; if (p.c !== 'India') t.os++; t.c[p.c] = (t.c[p.c] || 0) + 1; }
  return t;
}
/* why a player cannot be picked, or '' if he or she can */
function blocked(sq, p, R, isIPL) {
  if (sq.length >= 11) return 'XI is full';
  const t = tally(sq.concat(p)), left = 11 - t.n;
  if (R.maxNation && t.c[p.c] > R.maxNation) return `Already ${R.maxNation} from ${p.c}`;
  if (R.maxStars < 11 && t.star > R.maxStars) return `Limit of ${R.maxStars} rated 90+`;
  if (isIPL && R.overseas < 11 && t.os > R.overseas) return `Limit of ${R.overseas} overseas`;
  const kM = Math.max(0, R.minK - t.k), bM = Math.max(0, R.minB - t.b), aM = Math.max(0, R.minAR - t.ar);
  if (kM + Math.max(bM, aM) > left) return kM ? 'You need a keeper' : bM > left ? 'You need bowlers' : 'You need all-rounders';
  return '';
}

/* ---------- rating an XI ---------- */
function autoOrder(sq) { return sq.slice().sort((a, b) => (a.pos + (70 - a.BT) / 22) - (b.pos + (70 - b.BT) / 22)); }
const BW8 = [1.1, 1.1, 1.15, 1.1, 1, .85, .7];
function checks(sq) {
  const top = autoOrder(sq).slice(0, 7);
  return [
    {k: 'Wicketkeeper', w: 30, ok: sq.some(p => p.k)},
    {k: 'Five bowling options', w: 25, ok: sq.filter(p => p.bowls).length >= 5},
    {k: 'Pace and spin', w: 20, ok: sq.filter(p => p.bowls && p.ps === 'P').length >= 2 && sq.some(p => p.bowls && p.ps === 'S')},
    {k: 'Two openers', w: 15, ok: sq.filter(p => p.pos <= 2.9).length >= 2},
    {k: 'Left and right in the top seven', w: 10, ok: top.filter(p => p.h === 'L').length >= 2 && top.filter(p => p.h === 'R').length >= 2}];
}
function rateXI(sq) {
  const o = autoOrder(sq); let s = 0, w = 0;
  for (let i = 0; i < 7; i++) { s += (o[i] ? o[i].BT : 0) * BW8[i]; w += BW8[i]; }
  const tail = o.slice(7), bat = .92 * s / w + .08 * (tail.reduce((a, p) => a + p.BT, 0) / 4);
  const b = sq.map(p => p.BW).sort((x, y) => y - x), W = [1.15, 1.1, 1, .95, .8]; let bs = 0;
  for (let i = 0; i < 5; i++) bs += (b[i] || 0) * W[i];
  const bowl = bs / 5, field = sq.reduce((a, p) => a + p.FD, 0) / 11;
  const bal = checks(sq).reduce((a, c) => a + (c.ok ? c.w : 0), 0);
  return {bat, bowl, field, bal, xi: .4 * bat + .4 * bowl + .06 * field + .14 * bal};
}
/* the strongest XI the pool allows: a good start, then swaps until nothing helps */
function perfectXI(list, R, isIPL) {
  const by = k => list.slice().sort((a, b) => b[k] - a[k]);
  const cand = [...new Set([...by('BT').slice(0, 34), ...by('BW').slice(0, 26), ...by('OV').slice(0, 26), ...by('OV').filter(p => p.k).slice(0, 8), ...by('BW').filter(p => p.ps === 'S').slice(0, 6), ...by('BT').filter(p => p.pos <= 2.9).slice(0, 8), ...by('BT').filter(p => p.h === 'L').slice(0, 6)])];
  let sq = [];
  const all = [...cand, ...by('OV')];
  while (sq.length < 11) {
    let best = null, bv = -1;
    for (const p of cand) { if (sq.includes(p) || blocked(sq, p, R, isIPL)) continue; const v = rateXI(sq.concat(p)).xi; if (v > bv) { bv = v; best = p; } }
    if (!best) best = all.find(p => !sq.includes(p) && !blocked(sq, p, R, isIPL));
    if (!best) break;
    sq.push(best);
  }
  let v = rateXI(sq).xi;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < sq.length; i++) for (const p of cand) {
      if (sq.includes(p)) continue;
      const rest = sq.filter((_, j) => j !== i);
      if (blocked(rest, p, R, isIPL)) continue;
      const nv = rateXI(rest.concat(p)).xi;
      if (nv > v + 1e-6) { sq = rest.concat(p); v = nv; moved = true; }
    }
    if (!moved) break;
  }
  return {sq, xi: v};
}

/* ---------- CPU drafters ---------- */
const NOISE = {easy: 15, normal: 7, hard: 2};
function wants(sq, p) {
  const bats = sq.filter(x => !x.bowls || x.BT >= 62).length, bow = sq.filter(x => x.bowls).length, hasK = sq.some(x => x.k);
  const b = p.BT * (bats < 6 ? 1 : .6), w = p.bowls ? p.BW * (bow < 5 ? 1 : .55) : 0;
  let v = Math.max(b, w) + .14 * Math.min(b, w || 0);
  if (p.k) v += hasK ? -12 : 4 + sq.length * 1.6;
  if (p.bowls && p.ps === 'S' && !sq.some(x => x.bowls && x.ps === 'S')) v += 3;
  if (p.pos <= 2.9 && sq.filter(x => x.pos <= 2.9).length < 2) v += 2;
  return v;
}
function cpuPick(sq, avail, R, isIPL, r, skill) {
  let best = null, bv = -1e9, seen = 0;
  for (const p of avail) {
    if (blocked(sq, p, R, isIPL)) continue;
    if (++seen > 140 && best) break;
    const v = wants(sq, p) + r.norm() * NOISE[skill];
    if (v > bv) { bv = v; best = p; }
  }
  return best;
}
/* what a CPU will pay at auction */
function cpuWorth(T, p, R, isIPL, r, skill) {
  if (blocked(T.sq, p, R, isIPL)) return 0;
  const left = 11 - T.sq.length, cap = T.purse - (left - 1), share = T.purse / left;
  const v = share * dexp((wants(T.sq, p) - 71) / 11) * (1 + r.norm() * (skill === 'easy' ? .35 : skill === 'hard' ? .1 : .2));
  const floor = left <= 5 && p.OV >= 68 ? share * .75 : 0; /* money left at the end is wasted */
  return Math.max(0, Math.min(cap, Math.round(Math.max(Math.min(v, share * 3.6), floor))));
}

/* ---------- draft order ---------- */
function order(n, rounds, kind) {
  const o = [];
  for (let r = 0; r < rounds; r++) {
    let fwd = true;
    if (kind === 'snake') fwd = r % 2 === 0;
    if (kind === 'third') fwd = r === 0 || (r > 1 && r % 2 === 1);
    for (let i = 0; i < n; i++) o.push(fwd ? i : n - 1 - i);
  }
  return o;
}

/* ---------- grounds: [pace wickets, pace runs, spin wickets, spin runs] ---------- */
const GROUNDS = [
  {n: "Lord's", d: 'Slope and seam', p: [1.1, .98, .92, 1]},
  {n: 'Headingley', d: 'Swing under cloud', p: [1.16, 1, .86, 1.02]},
  {n: 'The Oval', d: 'True, turns late', p: [.97, 1.03, 1.05, .99]},
  {n: 'MCG', d: 'Big and true', p: [1.02, 1, .97, 1]},
  {n: 'WACA, Perth', d: 'Pace and bounce', p: [1.2, 1.04, .8, 1.04]},
  {n: 'The Gabba', d: 'Bounce and carry', p: [1.14, 1.02, .88, 1.02]},
  {n: 'SCG', d: 'Takes spin', p: [.94, 1, 1.12, .97]},
  {n: 'Eden Gardens', d: 'Flat, then turn', p: [.92, 1.05, 1.08, .98]},
  {n: 'Chepauk', d: 'Slow turner', p: [.85, 1, 1.22, .94]},
  {n: 'Wankhede', d: 'Red soil, quick scoring', p: [1, 1.08, 1.02, 1.04]},
  {n: 'Galle', d: 'Raging turner', p: [.82, .98, 1.26, .93]},
  {n: 'Gaddafi, Lahore', d: 'Featherbed', p: [.86, 1.07, .9, 1.06]},
  {n: 'Newlands', d: 'Seam and swing', p: [1.14, .98, .9, 1]},
  {n: 'The Wanderers', d: 'Fast, high scoring', p: [1.16, 1.06, .82, 1.06]},
  {n: 'Kensington Oval', d: 'Quick and lively', p: [1.1, 1.02, .94, 1]},
  {n: 'Basin Reserve', d: 'Green and windy', p: [1.18, .96, .84, 1]},
  {n: 'Sharjah', d: 'Low and slow', p: [.9, .96, 1.12, .94]},
  {n: 'Mirpur', d: 'Low, sharp turn', p: [.84, .94, 1.24, .9]}
];
/* how well each ground suits an attack, best first */
function groundFit(sq) {
  const b = sq.filter(p => p.BW > 0).sort((x, y) => y.BW - x.BW).slice(0, 5);
  const sp = b.filter(p => p.ps === 'S').reduce((a, p) => a + p.BW, 0), pc = b.reduce((a, p) => a + p.BW, 0) - sp;
  return GROUNDS.map((g, i) => [pc * g.p[0] + sp * g.p[2], i]).sort((x, y) => y[0] - x[0]).map(x => x[1]);
}
const suggestGround = sq => groundFit(sq)[0];

/* ---------- bowling plan: who takes the new ball, who closes ---------- */
function defaultPlan(sq, fmt) {
  const bw = sq.filter(p => p.BW > 0).sort((a, b) => b.BW - a.BW), five = bw.slice(0, 5);
  const suit = (p, k) => p.BW * dpow(p.M.bW[k] / p.M.bR[k], 1.2) * (k === 0 && p.ps === 'S' ? .9 : 1);
  let open, death = [];
  if (fmt === 'test') { open = five.filter(p => p.ps !== 'S').slice(0, 2); if (open.length < 2) open = five.slice(0, 2); }
  else { open = five.slice().sort((a, b) => suit(b, 0) - suit(a, 0)).slice(0, 2); death = five.slice().sort((a, b) => suit(b, 2) - suit(a, 2)).slice(0, 2); }
  return {order: [...open, ...bw.filter(p => !open.includes(p))].map(p => p.i), death: death.map(p => p.i)};
}

/* ---------- match simulator ---------- */
const FM = {
  t20:  {balls: 120, max: 24, k4: .089, d6: 45},
  odi:  {balls: 300, max: 60, k4: .102, d6: 8},
  test: {balls: 0, max: 1e9, k4: .125, d6: 3}
};
const PITCH = {balanced: [1, 1, 1, 1], batting: [.86, 1.05, .86, 1.05], seam: [1.18, .97, .88, 1.01], turn: [.88, 1.01, 1.22, .95]};
const WEAR = [.9, .98, 1.08, 1.18];   /* spin grows through a Test as the pitch wears */
function prep(orderList, pool, plan) {
  const sr = pool.sr, avg = pool.avg;
  const fd = orderList.reduce((a, p) => a + p.FD, 0) / 11, ks = orderList.filter(p => p.k).sort((a, b) => b.FD - a.FD), keeper = ks.length > 0;
  const pl = plan && plan.order ? plan : defaultPlan(orderList, pool.fmt), at = i => orderList.findIndex(p => p.i === i);
  const unit = pl.order.map(at).filter(i => i >= 0);
  orderList.map((_, i) => i).sort((a, b) => orderList[b].BW - orderList[a].BW).forEach(i => { if (!unit.includes(i)) unit.push(i); });
  return {
    fw: (1 + (fd - 62) / 260) * (keeper ? 1 : .9), fr: 1 - (fd - 62) / 420 + (keeper ? 0 : .05),
    kp: keeper ? ks[0] : null, unit, open: unit.slice(0, 2), death: (pl.death || []).map(at).filter(i => i >= 0),
    b: orderList.map((p, i) => {
      let av = p.jav || simAv(p, avg);
      const off = Math.max(0, Math.abs(i + 1 - p.pos) - 2.5);
      av *= 1 - Math.min(.3, off * .03);
      const rb = p.asr / sr;
      return {p, rb, wb: rb * avg / av, s6: p.s6 || FM[pool.fmt].d6 * (p.lg ? 1 : .4), M: p.M, hi: p.h === 'L' ? 0 : 1};
    }),
    l: orderList.map(p => {
      const ti = p.ps === 'S' ? 1 : p.ps === 'P' ? 0 : -1;
      if (!p.BW) return {p, BW: 0, rr: 1.24, ww: .5, spin: false, M: ONE, ti: -1};
      const ba = p.jba || simBa(p, avg), rr = (p.jec || p.aec) / 6 / (sr / 100);
      return {p, BW: p.BW, rr, ww: rr * avg / ba * 1.03, spin: p.ps === 'S', M: p.M, ti};
    })
  };
}
function innings(B, L, F, pool, r, pit, opt) {
  const R = pool.sr / 100, W = R / pool.avg, cfg = FM[F], lim = opt.balls, n = Math.min(3, opt.n || 0);
  const bat = B.b.map(x => ({p: x.p.i, r: 0, b: 0, f: 0, s: 0, out: ''})), bowl = L.l.map(x => ({p: x.p.i, b: 0, r: 0, w: 0, m: 0}));
  const unit = L.unit, keep = F === 't20' ? 12 : 24, names = L.l.map(x => x.p.n), kp = L.kp;
  let st = 0, ns = 1, next = 2, runs = 0, wk = 0, ball = 0, prev = -1, cur = -1, ovr = 0, fresh = true;
  const exb = [0, 0, 0, 0], worm = [], fall = [], marks = [];
  const phase = over => F === 't20' ? (over < 6 ? 0 : over < 15 ? 1 : 2) : F === 'odi' ? (over < 10 ? 0 : over < 40 ? 1 : 2) : -1;
  const pickB = over => {
    const k = phase(over); let best = -1, bv = -1;
    for (let q = 0; q < unit.length; q++) {
      const i = unit[q], x = L.l[i];
      if (i === prev || bowl[i].b >= cfg.max) continue;
      let v;
      if (F === 'test') { const nb = over % 80 < 12; v = q < 7 ? Math.max(.02, (x.BW - 38) / 60) * (nb && !x.spin ? 1.5 : nb ? .5 : 1) * (over < 10 && L.open.includes(i) ? 2 : 1) / (1 + bowl[i].b / 6 / (over + 8) * 4) * (.55 + r()) : .001 * r(); }
      else {
        const left = (cfg.max - bowl[i].b) / 6, d = L.death.includes(i);
        v = (q < 5 ? 1 : q < 7 && x.BW >= 45 ? .5 : .02 + x.BW / 4000) * (.5 + x.BW / 100) * (.6 + left / (cfg.max / 6)) * (.7 + .6 * r()) * dpow(x.M.bW[k] / x.M.bR[k], 1.5);
        if (k === 0 && L.open.includes(i)) v *= 2.5;
        if (k === 2 && d) v *= 4;
        if (k < 2 && d && cfg.max - bowl[i].b <= keep) v *= .03;
      }
      if (v > bv) { bv = v; best = i; }
    }
    return best;
  };
  while (wk < 10 && ball < lim && !(opt.target && runs >= opt.target)) {
    const over = Math.floor(ball / 6), k = phase(over);
    if (fresh) { cur = pickB(over); if (ball) [st, ns] = [ns, st]; fresh = false; ovr = 0; }
    const b = B.b[st], l = L.l[cur], sb = bat[st], sl = bowl[cur], sp = l.spin;
    let a = 1;
    if (F === 't20') a = over < 6 ? 1.02 : over < 15 ? .95 : 1.22;
    else if (F === 'odi') a = over < 10 ? .96 : over < 40 ? .94 : 1.36;
    if (F !== 'test') {
      const par = ball / lim * 6.5;
      a *= 1 - Math.min(.3, Math.max(0, wk - par) * .055);
      if (opt.target) {
        const need = (opt.target - runs) / (lim - ball), base = R * (F === 't20' ? 1.04 : 1);
        a = a * .35 + .65 * Math.min(1.65, Math.max(.72, need / base));
      }
    } else if (opt.push) a = 1.35;
    const set = F === 'test' ? (sb.b < 20 ? 1.35 : .93) : (sb.b < 8 ? 1.15 : .97);
    /* match-ups: phase of the innings, pace or spin, left or right hand, new ball and wear */
    let mw = l.M.hW[b.hi], mr = l.M.hR[b.hi];
    if (k >= 0) { mw *= b.M.phO[k] * l.M.bW[k]; mr *= b.M.phR[k] * l.M.bR[k]; }
    if (l.ti >= 0) { mw *= b.M.tO[l.ti]; mr *= b.M.tR[l.ti]; }
    if (F === 'test') mw *= sp ? WEAR[n] : over % 80 < 18 ? 1.12 : .95;
    const pW = Math.min(.45, W * dpow(b.wb, .95) * dpow(l.ww, .95) * dpow(a, 1.65) * set * (sp ? pit[2] : pit[0]) * L.fw * mw);
    let e = R * dpow(b.rb, .9) * dpow(l.rr, .9) * dpow(a, .85) * (sp ? pit[3] : pit[1]) * L.fr * mr;
    if (r() < (F === 'test' ? .008 : .032)) {
      runs++;
      if (F !== 'test') { exb[r() < .72 ? 2 : 3]++; sl.r++; ovr++; continue; }
      const u = r(); if (u < .3) { exb[3]++; sl.r++; ovr++; } else exb[u < .55 ? 0 : 1]++;
    }
    ball++; sb.b++; sl.b++;
    if (r() < pW) {
      const u = r(), f = names[r.int(11)]; let how;
      if (u < .055 && F !== 'test' || u < .025) how = `run out (${f})`;
      else {
        sl.w++;
        how = u < .3 ? `b ${l.p.n}` : u < .44 ? `lbw b ${l.p.n}` : u < .6 && kp ? (sp && u < .5 ? `st †${kp.n} b ${l.p.n}` : `c †${kp.n} b ${l.p.n}`) : f === l.p.n ? `c & b ${l.p.n}` : `c ${kp && f === kp.n ? '†' : ''}${f} b ${l.p.n}`;
      }
      sb.out = how; wk++; fall.push([runs, sb.p, ball]);
      if (wk < 10) st = next++;
    } else {
      e = e / (1 - pW);
      let p6 = b.s6 / 1000 * dpow(a, 1.3) * dpow(l.rr, .6), p4 = cfg.k4 * e, x = e - 4 * p4 - 6 * p6;
      if (x < .25 * e) { p6 = Math.max(0, (.75 * e - 4 * p4) / 6); x = .25 * e; }
      const u = r(); let sc = 0, c = p6;
      if (u < c) sc = 6; else if (u < (c += p4)) sc = 4; else if (u < (c += .01 * x)) sc = 3; else if (u < (c += .11 * x)) sc = 2; else if (u < (c += .75 * x)) sc = 1;
      const was = sb.r;
      runs += sc; sb.r += sc; sl.r += sc; ovr += sc; if (sc === 4) sb.f++; if (sc === 6) sb.s++;
      if (Math.floor(sb.r / 50) > Math.floor(was / 50)) marks.push([ball, sb.p, Math.floor(sb.r / 50) * 50, sb.b, runs, wk]);
      if (sc & 1) [st, ns] = [ns, st];
    }
    if (ball % 6 === 0) { if (!ovr) sl.m++; prev = cur; fresh = true; worm.push([runs, wk]); if (opt.declare && opt.declare(runs, wk, ball)) break; }
  }
  if (ball % 6) worm.push([runs, wk]);
  return {runs, wk, balls: ball, ex: exb[0] + exb[1] + exb[2] + exb[3], exb, bat: bat.slice(0, Math.min(11, next)), bowl: bowl.filter(x => x.b), worm, fall, marks, dec: F === 'test' && wk < 10 && !(opt.target && runs >= opt.target) && ball < lim};
}
function simMatch(A, B, pool, r, pitch, ground) {
  const F = pool.fmt; let key = 'g', venue = -1, pit;
  if (pitch === 'grounds') { venue = ground >= 0 ? ground : r.int(GROUNDS.length); const g = GROUNDS[venue].p; pit = [g[0] * .9, g[1] * 1.015, g[2] * .9, g[3] * 1.015]; /* teams pick grounds that suit their bowlers, so centre the effect */ }
  else { key = pitch === 'mixed' ? r.pick(['balanced', 'batting', 'seam', 'turn']) : pitch; pit = PITCH[key]; }
  const T = [A, B], tw = r() < .5 ? 0 : 1, field = F === 'test' ? pit[0] > 1.12 && r() < .6 : r() < .55, first = field ? 1 - tw : tw, inn = [];
  const go = (t, opt) => { opt.n = inn.length; const x = innings(T[t].pre, T[1 - t].pre, F, pool, r, pit, opt); x.t = t; x.c0 = F === 'test' ? 2700 - opt.balls : 0; inn.push(x); return x; };
  let win = -1, how = '', lost = 0;
  const s = n => n === 1 ? '' : 's';
  if (F !== 'test') {
    const N = FM[F].balls, a = go(first, {balls: N}), b = go(1 - first, {balls: N, target: a.runs + 1});
    if (b.runs > a.runs) { win = 1 - first; how = `by ${10 - b.wk} wicket${s(10 - b.wk)}`; }
    else if (b.runs < a.runs) { win = first; how = `by ${a.runs - b.runs} run${s(a.runs - b.runs)}`; }
    else { win = r() < .5 ? 0 : 1; how = 'in a super over'; }
  } else {
    lost = r() < .2 ? 420 + r.int(1000) : Math.floor(r() * r() * 420);   /* weather */
    let left = 2700 - lost;
    const a = go(first, {balls: left, declare: (x, w) => x > 560 + w * 8}); left -= a.balls + 12;
    if (left > 0) {
      const b = go(1 - first, {balls: left, declare: x => x > a.runs + 260 && x > 480}); left -= b.balls + 12;
      if (left > 0) {
        const lead = a.runs - b.runs;
        if (lead >= 200 && left < 1700 && r() < .75) {
          const c = go(1 - first, {balls: left}); c.fo = 1; left -= c.balls + 12;
          if (c.wk === 10 && b.runs + c.runs < a.runs) { win = first; const m = a.runs - b.runs - c.runs; how = `by an innings and ${m} run${s(m)}`; }
          else if (left > 0) { const tg = b.runs + c.runs - a.runs + 1, d = go(first, {balls: left, target: tg}); if (d.runs >= tg) { win = first; how = `by ${10 - d.wk} wicket${s(10 - d.wk)}`; } else if (d.wk === 10) { win = 1 - first; how = `by ${tg - 1 - d.runs} run${s(tg - 1 - d.runs)}`; } }
        } else {
          const L0 = left, c = go(first, {balls: left, push: false, declare: (x, w, bl) => { const ld = lead + x, rem = L0 - bl; return ld > 300 && ld > rem * .62 - 40 || ld > 480; }}); left -= c.balls + 12;
          if (c.wk === 10 && lead + c.runs < 0) { win = 1 - first; const m = -(lead + c.runs); how = `by an innings and ${m} run${s(m)}`; }
          else if (left > 0) { const tg = Math.max(1, lead + c.runs + 1), d = go(1 - first, {balls: left, target: tg}); if (d.runs >= tg) { win = 1 - first; how = `by ${10 - d.wk} wicket${s(10 - d.wk)}`; } else if (d.wk === 10) { win = first; how = d.runs === tg - 1 ? 'by the narrowest margin' : `by ${tg - 1 - d.runs} run${s(tg - 1 - d.runs)}`; } }
        }
      }
    }
    if (win < 0) how = 'Match drawn';
  }
  const pts = {}, wv = F === 'test' ? 24 : F === 'odi' ? 25 : 22;
  inn.forEach(x => { x.bat.forEach(q => pts[x.t + '_' + q.p] = (pts[x.t + '_' + q.p] || 0) + q.r * (F === 'test' ? .8 : 1)); x.bowl.forEach(q => { const k = (1 - x.t) + '_' + q.p; pts[k] = (pts[k] || 0) + q.w * wv - (F === 't20' ? q.r * .3 - q.b * .35 : 0); }); });
  let mom = null, mv = -1;
  for (const k in pts) { const v = pts[k] * (+k[0] === win ? 1.15 : 1); if (v > mv) { mv = v; mom = k; } }
  return {inn, win, how, pitch: key, venue, toss: [tw, field ? 0 : 1], lost, mom: mom ? {t: +mom[0], p: +mom.slice(2)} : null};
}

/* ---------- a season: league and final, league with semi-finals, or a five-match series ---------- */
function season(teams, pool, r, opt) {
  const n = teams.length, G = opt.pitch === 'grounds', fmt = opt.format === 'series' && n === 2 ? 'series' : opt.format === 'cup' && n >= 4 ? 'cup' : 'league';
  teams.forEach(t => { t.pre = prep(t.order, pool, t.plan); if (G && !(t.home >= 0)) t.home = groundFit(t.sq)[r.int(4)]; });
  const tab = teams.map((t, i) => ({t: i, p: 0, w: 0, l: 0, d: 0, pts: 0, rf: 0, bf: 0, ra: 0, ba: 0})), row = i => tab.find(x => x.t === i), matches = [], st = {};
  const stat = (t, p) => st[t + '_' + p] || (st[t + '_' + p] = {t, p, r: 0, b: 0, o: 0, hs: 0, hv: -1, c: 0, f: 0, w: 0, rc: 0, bb: 0, bw: 0, br: 999, bv: -1, fw: 0, pm: 0});
  const full = FM[pool.fmt].balls;
  const play = (a, b, label, neutral) => {
    const m = simMatch(teams[a], teams[b], pool, r, opt.pitch, G ? (neutral >= 0 ? neutral : teams[a].home) : -1); m.a = a; m.b = b; m.label = label;
    m.inn.forEach(x => {
      const bt = x.t ? b : a, bl = x.t ? a : b;
      x.bat.forEach(q => { const s = stat(bt, q.p); s.r += q.r; s.b += q.b; if (q.out) s.o++; if (q.r >= 100) s.c++; else if (q.r >= 50) s.f++; if (q.r > s.hs) { s.hs = q.r; s.hv = bl; } });
      x.bowl.forEach(q => { const s = stat(bl, q.p); s.w += q.w; s.rc += q.r; s.bb += q.b; if (q.w >= 5) s.fw++; if (q.w > s.bw || q.w === s.bw && q.r < s.br) { s.bw = q.w; s.br = q.r; s.bv = bt; } });
    });
    if (m.mom) stat(m.mom.t ? b : a, m.mom.p).pm++;
    matches.push(m); return m;
  };
  const count = M => {
    const A = row(M.a), B = row(M.b); A.p++; B.p++;
    if (M.win < 0) { A.d++; B.d++; A.pts++; B.pts++; } else { const w = M.win ? B : A, o = M.win ? A : B; w.w++; w.pts += 2; o.l++; }
    M.inn.forEach(q => { const bt = q.t ? B : A, bl = q.t ? A : B, bb = q.wk === 10 && full ? full : q.balls; bt.rf += q.runs; bt.bf += bb; bl.ra += q.runs; bl.ba += bb; });
  };
  const rank = () => { tab.forEach(t => t.nrr = t.bf && t.ba ? (t.rf / t.bf - t.ra / t.ba) * 6 : 0); tab.sort((x, y) => y.pts / y.p - x.pts / x.p || y.nrr - x.nrr); };
  const through = M => M.win === 1 ? [M.b, M.a] : [M.a, M.b];   /* a drawn knockout goes to the higher seed, listed first */
  let champ = -1, runner = -1, shared = false;
  if (fmt === 'series') {
    const word = pool.fmt === 'test' ? 'Test' : pool.fmt === 'odi' ? 'ODI' : 'T20';
    ['First', 'Second', 'Third', 'Fourth', 'Fifth'].forEach((nm, i) => count(play(i % 2, 1 - i % 2, `${nm} ${word}`)));
    rank();
    if (tab[0].w > tab[1].w) { champ = tab[0].t; runner = tab[1].t; } else shared = true;
  } else {
    let round = [], idx = teams.map((_, i) => i); if (n % 2) idx.push(-1);
    const m = idx.length;
    for (let k = 0; k < m - 1; k++) { const l = []; for (let i = 0; i < m / 2; i++) { const a = idx[i], b = idx[m - 1 - i]; if (a >= 0 && b >= 0) l.push([a, b]); } round.push(l); idx = [idx[0], idx[m - 1], ...idx.slice(1, m - 1)]; }
    let day = 0;
    const days = Math.max(1, Math.round(opt.games / Math.max(1, n - 1))) * round.length;   /* whole rounds only, so every team meets every other the same number of times */
    while (day < days) {
      const l = round[day % round.length], flip = Math.floor(day / round.length) % 2; day++;
      for (const [x, y] of l) {
        const a = flip ? y : x, b = flip ? x : y;
        count(play(a, b, 'Round ' + day));
      }
    }
    rank();
    let f1 = tab[0].t, f2 = tab[1].t;
    if (fmt === 'cup') { f1 = through(play(tab[0].t, tab[3].t, 'Semi-final'))[0]; f2 = through(play(tab[1].t, tab[2].t, 'Semi-final'))[0]; }
    [champ, runner] = through(play(f1, f2, 'Final', 0));
  }
  const homes = teams.map(t => t.home);
  teams.forEach(t => { delete t.pre; });
  return {tab, matches, champ, runner, shared, format: fmt, homes, stats: Object.values(st)};
}
/* rivals for score-attack modes: best of a handful at each slot */
function rivals(list, R, isIPL, r, count, skill, taken) {
  const NAMES = ['Nightwatchmen', 'Long Room CC', 'Yorker Union', 'Silly Point', 'Cow Corner', 'Deep Third', 'Reverse Sweepers', 'The Tailenders', 'Corridor XI'], nm = r.shuffle(NAMES), out = [];
  const k0 = {easy: 2, normal: 4, hard: 8}[skill], free = {...R, maxNation: 0, maxStars: 11, minAR: 0, minK: 1, minB: 5, overseas: 11};
  const used = new Set(taken || []);
  for (let c = 0; c < count; c++) {
    const sq = [], k = k0 + (c % 4) * 2 - 2;
    for (let q = 0; q < 11; q++) {
      let best = null, bv = -1;
      for (let z = 0, tr = 0; z < Math.max(2, k) && tr < 300; tr++) {
        const p = r.pick(list);
        if (sq.includes(p) || (used.has(p.i) && tr < 150) || blocked(sq, p, free, isIPL)) continue;
        z++; const v = wants(sq, p); if (v > bv) { bv = v; best = p; }
      }
      if (!best) best = list.find(p => !sq.includes(p) && !blocked(sq, p, free, isIPL)) || list.find(p => !sq.includes(p));
      sq.push(best); used.add(best.i);
    }
    out.push({name: nm[c], cpu: true, sq, order: autoOrder(sq)});
  }
  return out;
}

/* ---------- the score: one system for every draft type ---------- */
function difficulty(mode, R) {
  const l = [];
  const add = (k, v) => l.push([k, v]);
  if (R.hideNames) add('Names hidden', .1);
  if (R.hideRatings && R.stats !== false) add('Ratings hidden', .05);
  if (R.clock && R.clock <= 20 && mode !== 'auction') add('Fast clock', .04);
  if (R.maxNation === 1) add('One per nation', .08); else if (R.maxNation === 2) add('Two per nation', .04);
  if (R.maxStars <= 2) add('Few stars', .05);
  if (mode !== 'cap' && R.cpu === 'hard') add('Hard rivals', .08);
  if (R.cpu === 'easy') add('Easy rivals', -.1);
  if (mode === 'spin' && R.rerolls === 0) add('No re-spins', .06);
  if (mode === 'spin' && R.rerolls > 3) add('Extra re-spins', -.03 * (R.rerolls - 3));
  if ((mode === 'cards' || mode === 'blind') && R.cards !== 4) add(R.cards < 4 ? 'Fewer cards' : 'More cards', (4 - R.cards) * .04);
  if (mode === 'cap' && R.cap !== 100) add(R.cap < 100 ? 'Tight cap' : 'Loose cap', Math.max(-.3, Math.min(.2, (100 - R.cap) * .006)));
  return {list: l, x: Math.max(.6, Math.min(1.4, 1 + l.reduce((a, b) => a + b[1], 0)))};
}
function score(xi, perf, rec, mode, R) {
  const q = Math.max(0, Math.min(1, (xi - 40) / Math.max(1, perf - 40)));
  const strength = Math.round(600 * dpow(q, 1.15));
  const res = Math.round(320 * (rec.w + rec.d / 2) / Math.max(1, rec.p));
  const title = rec.champ ? 80 : rec.runner ? 40 : 0, d = difficulty(mode, R);
  const base = strength + res + title;
  return {strength, res, title, base, mult: d.x, why: d.list, total: Math.round(base * d.x), q};
}

root.E = {POOLS, rng, hash, loadPool, filterPool, price, tally, blocked, autoOrder, checks, rateXI, perfectXI, wants, cpuPick, cpuWorth, order, simMatch, season, rivals, difficulty, score, prep, GROUNDS, groundFit, suggestGround, defaultPlan, EV};
})(typeof window === 'undefined' ? globalThis : window);
