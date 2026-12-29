/* First Pick XI: screens, saved people and results, and the seven draft types. */
{
'use strict';
const $ = s => document.querySelector(s), view = $('#view'), dlg = $('#dlg');
/* our own pop-up, because <dialog> is missing on iPhones older than iOS 15.4 */
dlg.showModal = () => { dlg.hidden = false; dlg.open = true; document.body.style.overflow = 'hidden'; const p = dlg.firstElementChild; if (p) { p.tabIndex = -1; p.scrollTop = 0; try { p.focus(); } catch (e) {} } };
dlg.close = () => { if (!dlg.open) return; dlg.hidden = true; dlg.open = false; document.body.style.overflow = ''; dlg.dispatchEvent(new Event('close')); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && dlg.open) dlg.close(); });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = n => Number(n).toLocaleString('en-GB'), uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/* the daily draft turns over at midnight US Eastern time for everyone, wherever they are */
const today = () => { try { const p = {}; new Intl.DateTimeFormat('en-US', {timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date()).forEach(x => p[x.type] = x.value); if (/^\d{4}$/.test(p.year) && p.month && p.day) return `${p.year}-${p.month}-${p.day}`; } catch (e) {} const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const niceDay = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}); };
const ls = {get(k, d) { try { return JSON.parse(localStorage.getItem('fpx-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('fpx-' + k, JSON.stringify(v)); } catch (e) {} }};
let toastT; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); };

/* ================= names: no slurs or swearing =================
   The word lists are stored scrambled (ROT13) so they are not sitting in plain sight. It stops the obvious ones, including
   spaced-out letters, repeated letters and number swaps. It will not catch everything. */
const unrot = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)).split(' ');
const NAUGHTY = {any: unrot("shpx shxx cuhpx fuvgg fuvgurnq fuvgsnpr fuvgont ohyyfuvg qvcfuvg ubefrfuvg ongfuvg phag ovgpu ovngpu avttre avttn snttbg ergneq juber fyhg jnaxre nffubyr nefrubyr qvpxurnq pbpxfhpx chffl obyybpx gjng fcnfgvp genaal encvfg crqbcuvy cnrqbcuvy greebevfg uvgyre onfgneq wvmm qvyqb oybjwbo unaqwbo ohxxnxr cravf intvan cbea enturnq gbjryurnq puhgvln puhgvn puhgvl pubbgvln ourapubq orurapubq onurapubq orapubq znqnepubq znqrepubq pubqh oubfqv oubfnq tnaqh tnnaqh unenzv ounqjn ounqin enaqjn funezhg funezbbg xbfbznx xhfbznx xhggvln"), word: unrot("fuvg shx spx shd arteb pbba puvax tbbx fcvp xvxr cnxv jbt ornare qlxr snt ubzb yrfob dhrre phz pbpx qvpx obbo gvg nff nefr nany nahf frk ahqr jnax cvff cevpx anmv xxx encr crqb cnrqb fynt fxnax pubq yhaq tnaq tnnaq enaqv ynhqn yniqn ynjqn ybqh xhggn xhggv xnzvan xnzvar fhne ofqx zxp oxy gnggv wunag"), fine: unrot("fphagubecr cravfgbar")};
const stretch = w => w.split('').map(c => c + '+').join('');
NAUGHTY.anyRe = new RegExp(NAUGHTY.any.map(stretch).join('|'));
NAUGHTY.wordRe = new RegExp('^(' + NAUGHTY.word.map(stretch).join('|') + ')(s|es|ing|ed)?$');
const LEET = {0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't'};
function bad(name) {
  let s = String(name || '').toLowerCase();
  try { s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
  s = s.replace(/[0134578@$!|+]/g, c => LEET[c]);
  for (const f of NAUGHTY.fine) s = s.split(f).join(' ');
  let t = s.split(/[^a-z]+/).filter(Boolean);
  if (t.length > 1 && t.every(x => x.length <= 2)) t = [t.join('')];   /* letters spaced out to dodge the filter */
  return t.some(x => NAUGHTY.anyRe.test(x) || NAUGHTY.wordRe.test(x));
}

/* ================= saved people, runs and presets ================= */
const KINDS = ['people', 'runs', 'presets'];
const DB = {db: null, state: 'connecting', people: ls.get('people', {}), runs: ls.get('runs', {}), presets: ls.get('presets', {}), queue: ls.get('queue', {})};
let storeGo;
const store = {
  ready: new Promise(res => { storeGo = res; }), got: {},
  put(kind, id, data) { DB[kind][id] = data; DB.queue[kind + '/' + id] = 1; this.keep(kind); this.flush(); },
  del(kind, id) { delete DB[kind][id]; DB.queue[kind + '/' + id] = -1; this.keep(kind); this.flush(); },
  keep(kind) { ls.set(kind, DB[kind]); ls.set('queue', DB.queue); },
  busy: false,
  async flush() {
    if (!DB.db || this.busy) return; this.busy = true;
    for (const k of Object.keys(DB.queue)) {
      const [kind, id] = k.split('/'), v = DB.queue[k];
      try { const d = DB.db.doc(k); if (v < 0) await d.delete(); else if (DB[kind][id]) await d.set(DB[kind][id]); delete DB.queue[k]; DB.state = 'shared'; }
      catch (e) { DB.state = 'readonly'; break; }
    }
    ls.set('queue', DB.queue); this.busy = false; note();
    if (DB.state === 'shared' && Object.keys(DB.queue).length) this.flush(); /* saved while we were writing */
  },
  async start() {
    try { DB.db = window.claude?.use ? await window.claude.use('db') : null; } catch (e) { DB.db = null; }
    if (!DB.db) { DB.state = 'device'; note(); storeGo(); return; }
    setTimeout(storeGo, 6000);
    DB.state = 'shared';
    for (const kind of KINDS) DB.db.collection(kind).onSnapshot(s => {
      if (s.metadata?.fromCache && !s.docs.length) return;
      const m = {}; s.docs.forEach(d => { if (DB.queue[kind + '/' + d.id] !== -1) m[d.id] = {...d.data()}; });
      for (const id in DB[kind]) if (DB.queue[kind + '/' + id] === 1) m[id] = DB[kind][id];
      DB[kind] = m; this.keep(kind); if (!s.metadata?.fromCache) { this.got[kind] = 1; if (this.got.people && this.got.runs) storeGo(); }
      if (['tables', 'people'].includes(route()) && !view.contains(document.activeElement?.closest?.('input'))) render();
    }, () => { DB.state = 'device'; note(); storeGo(); });
    this.flush(); note();
  }
};
const saveNote = () => ({connecting: 'Connecting to saved results.', shared: 'Saved with this page, so results follow you to any device.', web: 'Scores post to the shared tables automatically, from every phone.', weboff: 'The shared tables cannot be reached right now. Your score is saved on this phone and will post by itself later.', device: 'Saved in this browser. Use Copy for group chat to send a result to friends.', readonly: 'Your results are kept in this browser. Use Copy for group chat to send one, and it joins the shared tables when the organiser opens it.'}[DB.state]);
const note = () => document.querySelectorAll('.savenote').forEach(n => n.textContent = saveNote());
const people = () => Object.entries(DB.people).map(([id, p]) => ({id, ...p})).sort((a, b) => String(a.name).localeCompare(String(b.name)));
const runs = () => Object.entries(DB.runs).map(([id, r]) => ({id, ...r})).filter(r => DB.people[r.pid] && Number.isFinite(r.score));
const COLS = ['#b3122b', '#1f6fd0', '#e08a00', '#6b3fa0', '#00857c', '#d4498f', '#5a6b1c', '#3c4a57', '#c2521a', '#0d3f8f'];
const statsOn = x => x.stats !== false, official = r => !r.again;
const didOf = r => r.did || (r.mode === 'daily' ? `d-${r.day}-on` : r.id);
/* everything needed to replay a run's draft; daily runs saved before this existed can be rebuilt from their date */
const recipe = r => r.ev === EV && r.c ? r.c : null;   /* results from before the engine changed cannot be replayed like for like */
const dailyR = (key, st) => ({...defaults('daily'), stats: st, overseas: key === 'ipl' ? 4 : 11});
const board = (mode, pool, st, day) => runs().filter(r => official(r) && r.mode === mode && statsOn(r) === st && (mode === 'daily' ? !day || r.day === day : r.pool === pool));
/* A name belongs to the phone that first used it. People who arrive from the shared tables are marked as visitors, and cannot be picked or re-added here. */
const locals0 = () => people().filter(p => !p.ext);
const locals = () => { const m = meId(); return m ? [{id: m, ...DB.people[m]}] : locals0(); };   /* once the phone knows its owner, they are the only one who plays on it */
const nameTaken = name => people().some(p => p.ext && p.name.toLowerCase() === String(name).trim().toLowerCase());
/* who this phone belongs to: asked once, then every draft starts as them */
const meId = () => { const id = ls.get('me', null); if (id && DB.people[id] && !DB.people[id].ext) return id; const l = locals0(); if (id !== '-' && l.length === 1) { ls.set('me', l[0].id); return l[0].id; } return null; };
const meFirst = l => { const m = meId(); return l.slice().sort((x, y) => (y.id === m) - (x.id === m)); };
function whoGate() {
  const l = locals0();
  view.innerHTML = `<section class="grass"><div class="wrap sec stackv"><h1>${l.length ? 'Who is playing on this phone?' : 'Welcome to First Pick XI'}</h1><p class="lead">${l.length ? 'Pick your name once and this phone will remember it.' : 'Tell us your name once. This phone will remember you, and your scores go on the tables under it.'}</p>
    ${l.length ? `<div class="row">${l.map(p => `<button class="onG" data-a="iam" data-v="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>` : ''}${l.length ? '' : '<form class="row" data-f="iamnew"><input id="iname" aria-label="Your name" placeholder="Your name" maxlength="24" autocomplete="off"><button class="onG">Start</button></form><p class="sm">One name per phone. You can change it later, and your whole history moves with it.</p>'}</div></section>`;
}
function addPerson(name) {
  name = name.trim().slice(0, 24); if (!name || nameTaken(name)) return null;
  const e = people().find(p => p.name.toLowerCase() === name.toLowerCase()); if (e) return e.id;
  ls.set('hide', ls.get('hide', []).filter(n => n !== name.toLowerCase()));
  const id = uid(); store.put('people', id, {name, col: COLS[people().length % COLS.length], at: new Date().toISOString()}); return id;
}

/* ================= draft types ================= */
const A = (d, x = '') => `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="var(--g1)"/>${d}${x}</svg>`;
const ball = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#b3122b"/><path d="M${x - r * .35} ${y - r * .92}q${r * .5} ${r * .92} 0 ${r * 1.84}" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="2 1.5"/>`;
const MODES = {
  daily: {name: 'Daily draft', solo: 1, d: 'Same eleven spins for everyone, in a new format each day.', art: `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="9" width="56" height="51" rx="7" fill="#fff"/><path d="M4 24h56" stroke="#b3122b" stroke-width="4"/><path d="M18 4v11M46 4v11" stroke="#10241a" stroke-width="5" stroke-linecap="round"/>${ball(32, 42, 11)}</svg>`},
  spin: {name: 'Spin draft', solo: 1, d: 'Spin a team and a decade, then take one player from that dressing room.', art: A(`<rect x="7" y="18" width="30" height="28" rx="4" fill="#fff"/><rect x="40" y="18" width="17" height="28" rx="4" fill="#fff"/><path d="M12 27h20M12 32h14M12 37h18M44 27h9M44 32h9M44 37h9" stroke="#10241a" stroke-width="3"/>`, `<path d="M3 32l6-4v8zM61 32l-6-4v8z" fill="#b3122b"/>`)},
  snake: {name: 'Snake draft', d: 'Take turns picking from one pool. The order reverses every round.', art: A(`<path d="M12 14h34a7 7 0 010 14H18a7 7 0 000 14h32" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`, ball(50, 46, 9))},
  auction: {name: 'Auction', d: 'Bid from a fixed purse, IPL style. Rivals bid back in real time.', art: A(`<rect x="10" y="50" width="30" height="7" rx="2" fill="#fff"/><g transform="rotate(-40 32 28)"><rect x="17" y="15" width="24" height="19" rx="3" fill="#dcc68f"/><rect x="14" y="13" width="5" height="23" rx="2" fill="#fff"/><rect x="39" y="13" width="5" height="23" rx="2" fill="#fff"/><rect x="26" y="34" width="6" height="26" rx="2" fill="#fff"/></g>`)},
  cap: {name: 'Salary cap', solo: 1, d: 'Everyone has a price. Build the best XI your budget allows.', art: A(`<rect x="12" y="38" width="10" height="16" fill="#fff"/><rect x="27" y="28" width="10" height="26" fill="#fff"/><rect x="42" y="16" width="10" height="38" fill="#fff"/><path d="M6 23h52" stroke="#b3122b" stroke-width="4" stroke-dasharray="7 4"/>`)},
  cards: {name: 'Card draft', solo: 1, d: 'Eleven hands dealt from the pool. Keep one from each.', art: A(`<g transform="rotate(-14 26 36)"><rect x="12" y="16" width="25" height="35" rx="4" fill="#dcc68f"/></g><g transform="rotate(10 40 34)"><rect x="28" y="13" width="25" height="35" rx="4" fill="#fff"/></g>`, ball(41, 31, 7))},
  blind: {name: 'Blind draft', solo: 1, d: 'Career numbers only. Names appear after you pick.', art: A(`<path d="M22 18l10 6 10-6 12 8-5 9-6-3v20H21V32l-6 3-5-9z" fill="#fff"/><path d="M28 34c0-7 9-6 8-1-1 3-4 3-4 6M32 44v1" fill="none" stroke="#b3122b" stroke-width="3.6" stroke-linecap="round"/>`)}
};
const base = {teams: [], decades: [], hand: 'any', ceiling: 0, legendsOnly: false, maxNation: 0, maxStars: 11, overseas: 11, minK: 1, minB: 5, minAR: 0, stats: true, hideRatings: false, hideNames: false, clock: 0, order: 'snake', first: 'random', cpu: 'normal', rerolls: 3, spinBy: 'both', cards: 4, cap: 100, purse: 100, bid: 8, pitch: 'grounds', games: 14, comp: 'league', maxM: 0};
const defaults = mode => ({...base, ...(mode === 'spin' ? {hideRatings: true} : mode === 'blind' ? {hideRatings: true, hideNames: true} : mode === 'daily' ? {hideRatings: true, rerolls: 2} : {})});
const INTL = ['test', 'odi', 't20i', 'odiw', 't20iw'];
const PRE = [
  ['Standard', {}], ['One per nation', {maxNation: 1}], ['Left-handers only', {hand: 'L'}], ['No superstars', {ceiling: 84}], ['Three stars, eight grafters', {maxStars: 3}],
  ['Before 1980', {decades: [1870, 1880, 1890, 1900, 1910, 1920, 1930, 1940, 1950, 1960, 1970]}, ['test']], ['The nineties', {decades: [1990]}, ['test', 'odi']], ['This decade', {decades: [2020]}], ['Four overseas', {overseas: 4}, ['ipl']], ['All-rounder heavy', {minAR: 4}], ['Turning tracks', {pitch: 'turn'}], ['Rapid fire', {clock: 15}], ['The Ashes', {teams: ['Australia', 'England']}, INTL], ['Subcontinent', {teams: ['India', 'Pakistan', 'Sri Lanka', 'Bangladesh']}, INTL], ['Cult heroes', {maxM: 30}], ['Five-match series', {comp: 'series'}]];

const FMTX = {test: ['Test', 'Five-day matches. Averages and wickets count most.'], odi: ['ODI', '50 overs a side. Averages and scoring rates both count.'], t20: ['T20', '20 overs a side. Strike rate and economy count most.']};
const EV = E.EV, LINK = window.claude || /claude/.test(location.hostname) ? 'https://claude.ai/artifact/RAKpYx9KbGgZ8j5XzWfmQr' : location.href.split('#')[0];   /* on its own website the game links to itself */
const pools = {};
async function pool(key) {
  if (!pools[key]) pools[key] = Promise.resolve().then(() => JSON.parse(document.getElementById('pool-' + key).textContent)).then(j => E.loadPool(key, j)).catch(e => { delete pools[key]; throw e; });
  return pools[key];
}
let POOL = null;           /* the pool on screen */
let cfg = null, G = ls.get('game', null), UI = {}, timers = [];
const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
const quiet = () => { timers.forEach(clearTimeout); timers = []; };
const keepGame = () => ls.set('game', G);
const perf = {};
function perfect(P, R) { const k = P.key + JSON.stringify([R.teams, R.decades, R.hand, R.ceiling, R.legendsOnly, R.maxNation, R.maxStars, R.overseas, R.minK, R.minB, R.minAR, R.maxM]); return perf[k] || (perf[k] = E.perfectXI(E.filterPool(P, R), R, P.key === 'ipl')); }

/* ================= shirts and the ground ================= */
const KIT = {India: '#2472c8', Australia: '#f0bd1c', England: '#16356e', 'West Indies': '#7d1230', Pakistan: '#0c6a3c', 'South Africa': '#0f8a57', 'New Zealand': '#1b1b1f', 'Sri Lanka': '#1b3fa0', Bangladesh: '#0a5f49', Zimbabwe: '#d3202f', Afghanistan: '#3d7fd6', Ireland: '#53b26a', 'Chennai Super Kings': '#f7cf1d', 'Mumbai Indians': '#0f4fa3', 'Royal Challengers Bengaluru': '#c8102e', 'Kolkata Knight Riders': '#42256b', 'Rajasthan Royals': '#e4408f', 'Delhi Capitals': '#1d5fc4', 'Punjab Kings': '#d81f33', 'Sunrisers Hyderabad': '#f26a1b', 'Gujarat Titans': '#1b2a44', 'Lucknow Super Giants': '#2ba7d9', 'Deccan Chargers': '#55707f', 'Pune Warriors': '#3aa6c0', 'Rising Pune Supergiants': '#6d2f8e', 'Gujarat Lions': '#ee7f22', 'Kochi Tuskers Kerala': '#ef6a2f'};
const club = () => POOL?.key === 'ipl' || POOL?.key === 'lg';
const kit = p => { const t = club() ? p.td.reduce((x, y) => y.y >= x.y ? y : x, p.td[0] || {t: p.c, y: 0}).t : p.c; return KIT[t] || (POOL?.key === 'lg' ? COLS[E.hash(t) % COLS.length] : KIT[p.c]) || '#4b5d53'; };
const dark = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) < 150; };
function shirt(col, txt) {
  const f = dark(col) ? '#fff' : '#10241a';
  return `<svg viewBox="0 0 46 42" aria-hidden="true"><path d="M15 2l8 4.5L31 2l13 8-5 10-6-3v23H13V17l-6 3-5-10z" fill="${col}" stroke="#ffffffcc" stroke-width="1.5" stroke-linejoin="round"/><path d="M33 17v23H26C32 32 32 24 31 2.200l2 1z" fill="#0002"/><path d="M15 2l8 4.500L31 2" fill="none" stroke="${f}" stroke-width="2"/><text x="23" y="29" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="800" font-size="18" fill="${f}">${txt}</text></svg>`;
}
const face = (p, hide) => shirt(kit(p), hide ? ({WK: 'WK', AR: 'AR', BWL: 'BO', BAT: 'BA'}[p.role]) : p.OV);
const SLOT = ['Opener', 'Opener', 'Top order', 'Top order', 'Middle order', 'Keeper', 'All-rounder', 'Bowler', 'Bowler', 'Bowler', 'Bowler'];
const noStats = () => route() === 'draft' && G?.R.stats === false, noRat = () => G.R.hideRatings || G.R.stats === false;
const surname = n => { const w = n.replace(/ \((\w+)\)$| II$/, '').split(' '); if (w.length < 2) return n; const i = w.findIndex((x, j) => j && /^(de|van|ul|al|der|du|la|ten)$/i.test(x)); return i > 0 ? w.slice(i).join(' ') : w[w.length - 1]; };
function slots(sq) {
  if (sq.length === 11) return E.autoOrder(sq);
  const s = Array(11).fill(null);
  const want = p => p.pos <= 2.9 ? [0, 1, 2, 3, 4, 6, 5] : p.role === 'WK' ? [5, 4, 3, 2, 6] : p.role === 'AR' ? [6, p.pos < 5.5 ? 4 : 7, 7, 3, 2, 5] : p.role === 'BWL' ? [7, 8, 9, 10, 6] : [2, 3, 4, 6, 1, 0, 5];
  for (const p of sq.slice().sort((a, b) => a.pos - b.pos)) { const w = [...want(p), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(i => !s[i]); s[w] = p; }
  return s;
}
function ground(sq, o = {}) {
  const s = slots(sq);
  const t = i => s[i] ? `<button class="tok${o.last === s[i].i ? ' new' : ''}" data-a="info" data-v="${s[i].i}">${face(s[i], o.hide)}<b>${esc(surname(s[i].n))}</b></button>` : `<div class="tok emp"><i></i><b>${SLOT[i]}</b></div>`;
  return `<div class="oval">${[[0, 1], [2, 3, 4], [5, 6], [7, 8, 9, 10]].map(l => `<div class="line">${l.map(t).join('')}</div>`).join('')}</div>`;
}
const tick = ok => `<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="${ok ? 'var(--good)' : 'none'}" stroke="${ok ? 'var(--good)' : 'var(--mute)'}" stroke-width="1.5"/>${ok ? '<path d="M5 9.500l3 3 5-6" fill="none" stroke="var(--card)" stroke-width="2"/>' : ''}</svg>`;
const checkList = sq => `<ul class="chk">${E.checks(sq).map(c => `<li>${tick(c.ok)}<span>${c.k}<span class="mute"> ${c.ok ? '' : '(missing)'}</span></span></li>`).join('')}</ul>`;
const meters = sq => { const r = E.rateXI(sq); return `<div class="mets">${[['Batting', r.bat], ['Bowling', r.bowl], ['Fielding', r.field], ['Balance', r.bal]].map(([k, v]) => `<div class="met"><span>${k}</span><div><i style="width:${Math.round(v)}%"></i></div><b>${Math.round(v)}</b></div>`).join('')}</div>`; };
const ROLE = {BAT: 'Batter', WK: 'Keeper', AR: 'All-rounder', BWL: 'Bowler'};
/* the numbers that matter lead, and they differ by format */
function lineStats(p, f = POOL.fmt) {
  if (noStats()) return '';
  const l = [], one = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (p.role !== 'BWL' || p.r > 900 && p.avg > 20) l.push(f === 't20' ? `Strike rate ${Math.round(p.sr)}, ${fmt(p.r)} runs at ${p.avg.toFixed(1)}` : f === 'odi' ? `${fmt(p.r)} runs at ${p.avg.toFixed(1)}, strike rate ${Math.round(p.sr)}` : `${fmt(p.r)} runs at ${p.avg.toFixed(1)}${p.c1 ? ', ' + one(p.c1, 'hundred') : ''}`);
  if (p.bowls) l.push(f === 't20' ? `Economy ${p.ec.toFixed(1)}, ${one(p.w, 'wicket')} at ${p.bavg.toFixed(1)}` : f === 'odi' ? `${one(p.w, 'wicket')} at ${p.bavg.toFixed(1)}, economy ${p.ec.toFixed(1)}` : `${one(p.w, 'wicket')} at ${p.bavg.toFixed(1)}${p.w5 ? ', ' + one(p.w5, 'five-for') : ''}`);
  return l.join('. ');
}
const erasOf = p => { const e = {}; p.td.forEach(x => (e[x.t] = e[x.t] || []).push(x.y + 's')); return Object.entries(e).map(([t, y]) => `${esc(t)} (${y.join(', ')})`).join('. '); };
const bio = p => `${club() ? p.c + ', ' : ''}${ROLE[p.role].toLowerCase()}, ${p.h === 'L' ? 'left' : 'right'}-hand bat${p.bowls && p.bs ? ', ' + p.bs.toLowerCase() : ''}`;
const cap1 = s => s[0].toUpperCase() + s.slice(1);

/* ================= routing ================= */
const route = () => (location.hash.slice(1).split('-')[0]) || 'play';
const VIEWS = {};
const phaseRoute = () => G.phase === 'line' ? 'lineup' : G.phase === 'wait' ? 'wait' : G.phase === 'done' ? 'result' : 'draft';
function go(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
let shown = '';
async function render() {
  const r = route(), v = VIEWS[r] ? r : 'play';
  if (v !== 'draft') quiet();
  document.querySelectorAll('.top nav a').forEach(a => a.getAttribute('href') === '#' + ({setup: 'play', draft: 'play', lineup: 'play', result: 'play', room: 'play', wait: 'play'}[v] || v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const f = document.activeElement?.id;
  if (!window.claude && !meId() && !['tables', 'people', 's'].includes(v)) { whoGate(); shown = ''; return; }
  try { await VIEWS[v](); } catch (e) { console.error(e); view.innerHTML = `<div class="wrap sec"><div class="empty"><h2>That screen did not load</h2><p>The player records may have failed to download.</p><button class="pri" data-a="retry">Try again</button></div></div>`; }
  if (shown !== location.hash) { shown = location.hash; scrollTo(0, 0); } else if (f) document.getElementById(f)?.focus({preventScroll: true});
}

/* ================= home ================= */
const bestOf = (l, by = r => r.pid) => { const m = {}; l.forEach(r => { const k = by(r); if (!m[k] || r.score > m[k].score) m[k] = r; }); return Object.values(m).sort((a, b) => b.score - a.score); };
VIEWS.play = async () => {
  const key = ls.get('pool', 'test'), all = runs().filter(official), dk = dayPool(today()), td = all.filter(r => r.mode === 'daily' && r.day === today());
  const card = m => { const M = MODES[m], b = m === 'daily' ? bestOf(td)[0] : bestOf(all.filter(r => r.mode === m))[0]; return `<button class="mode${m === 'daily' ? ' today' : ''}" data-a="mode" data-v="${m}">${M.art}<h3>${M.name}${m === 'daily' ? ': ' + E.POOLS[dk].name : ''}</h3><p>${m === 'daily' ? FMTX[E.POOLS[dk].fmt][1] + ' ' : ''}${M.d}</p><span class="best">${b ? `${m === 'daily' ? 'Today\'s best' : 'Best'}: ${esc(DB.people[b.pid].name)}, ${b.score}` : m === 'daily' ? 'Nobody has played today' : 'No scores yet'}</span></button>`; };
  view.innerHTML = `<section class="grass"><div class="wrap hero"><div class="stackv"><h1>Pick your XI. Play the season.</h1>
    <p class="lead">Seven ways to draft from real career records, on your own or with everyone round one screen. Every XI then plays a simulated season and scores out of 1,000.</p>
    <div class="row">${G && G.phase !== 'done' ? `<button class="onG" data-a="resume">Resume ${MODES[G.mode].name.toLowerCase()}</button>` : ''}<button class="${G && G.phase !== 'done' ? 'lineG' : 'onG'}" data-a="mode" data-v="daily">Play today's draft</button><button class="lineG" data-a="mode" data-v="snake">Draft with friends</button><button class="lineG" data-a="invite">Invite friends</button>${BOARD ? '<button class="lineG" data-a="askjoin">Join a room</button>' : ''}</div>${meId() ? `<p class="sm">Playing as <b>${esc(DB.people[meId()].name)}</b> on this phone. <button class="tiny lineG" data-a="edit" data-v="${esc(meId())}">Change name</button></p>` : ''}</div>
    <div class="stackv"><div id="heroG">${ground([])}</div><div class="row" style="justify-content:center"><label for="hp" class="sm">Highest-rated XI</label><select id="hp" data-c="heropool">${Object.entries(E.POOLS).map(([k, p]) => `<option value="${k}" ${k === key ? 'selected' : ''}>${p.name}</option>`).join('')}</select></div></div></div></section>
  <section class="wrap sec stackv"><h2>Choose a draft</h2><div class="modes">${Object.keys(MODES).map(card).join('')}</div></section>
  <section class="alt"><div class="wrap sec two"><div class="stackv"><h2>How scoring works</h2><p>Every draft type uses the same scale, so a 700 always means a very good XI. Each draft type, format and stats setting has its own table, and you can challenge any score on them by playing the same draft.</p>
    <div class="mets" id="how">${[['XI strength', 600], ['Results', 320], ['Trophy', 80]].map(([k, v]) => `<div class="met" style="grid-template-columns:92px minmax(0,1fr) 40px"><span>${k}</span><div><i style="width:${v / 6}%"></i></div><b>${v}</b></div>`).join('')}</div></div>
    <div class="stackv"><h3>What each part means</h3><p><b>XI strength</b> compares your team with the best XI anyone could build from the same pool under the same rules.</p><p><b>Results</b> is your win rate over the season. A draw counts half.</p><p><b>Trophy</b> is 80 for the title and 40 for losing the final.</p><p>Harder rules, such as hidden names or one player per nation, multiply the total by up to 1.4.</p></div></div></section>
  <footer class="wrap sec sm mute stackv"><p>Records come from <a href="https://cricsheet.org">Cricsheet</a> ball-by-ball data and count only matches it covers. Internationals are between Full Member nations. For careers that began before its coverage (about 2001), full career figures were entered by hand and are approximate; these players are tagged. Ratings are this game's own. They reward quality over length of career, and where the record undersells a player, a selector's call lifts the rating and says why on the player's card. Phase, pace-and-spin and left-and-right splits come from the same ball-by-ball data and drive the match-ups in the simulation.</p></footer>`;
  const P = await pool(key); POOL = P; const el = $('#heroG'); if (el) el.innerHTML = ground(perfect(P, {...base, overseas: key === 'ipl' ? 4 : 11}).sq);
};

/* ================= set up ================= */
const seg = (k, opts, val, t = 'set') => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" id="o-${k}-${String(v).replace(/\W/g, '')}" data-a="${t}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${Array.isArray(val) ? val.includes(v) : val === v}">${esc(l)}</button>`).join('')}</div>`;
const statPick = (on, act) => `<div class="pick2" role="group" aria-label="Stats">${[[true, 'Stats on', 'Career numbers shown while you draft.'], [false, 'Stats off', 'Names and roles only. Trust your memory.']].map(([v, t, d]) => `<button type="button" id="st-${v}" data-a="${act}" data-k="stats" data-v="${v}" aria-pressed="${v === on}"><b>${t}</b><span>${d}</span></button>`).join('')}</div><p class="sm mute">Each setting has its own leaderboard.</p>`;
const opt = (l, s, c) => `<div class="opt"><span>${l}${s ? `<small>${s}</small>` : ''}</span>${c}</div>`;
function newCfg(mode) {
  const last = ls.get('cfg-' + mode, null), pp = locals();
  if (last) { last.R = {...defaults(mode), ...last.R}; if (last.v !== EV) { last.R.pitch = 'grounds'; last.v = EV; } last.seats = last.seats.filter(s => s.cpu || s.pid === meId()); if (meId() && !last.seats.some(s => !s.cpu)) last.seats.unshift({pid: meId()}); return last; }
  const c = {v: EV, mode, pool: ls.get('pool', 'test'), R: {...defaults(mode), stats: mode === 'blind' || ls.get('stats', true)}, preset: 'Standard', seats: pp[0] ? [{pid: meId() || pp[0].id}] : []};
  if (c.pool === 'ipl') c.R.overseas = 4;
  if (!MODES[mode].solo) for (let i = 0; i < 3; i++) c.seats.push({cpu: true});
  return c;
}
const CPUN = ['Nightwatch', 'Long Room', 'Yorker Union', 'Silly Point', 'Cow Corner', 'Deep Third', 'Tailenders', 'Corridor', 'Slog Sweep'];
const seatName = (s, i, seats) => s.cpu ? CPUN[seats.slice(0, i).filter(x => x.cpu).length % CPUN.length] : DB.people[s.pid]?.name || 'Player';
const teamName = (s, i, seats) => (bad(s.team) ? '' : (s.team || '').trim()) || (s.cpu ? seatName(s, i, seats) : seatName(s, i, seats) + "'s XI");
function trouble(P, list, ideal) {
  const R = cfg.R, n = cfg.seats.length, hum = cfg.seats.filter(s => !s.cpu).length, multi = !MODES[cfg.mode].solo, need = multi ? n : 1;
  if (!hum) return 'Add at least one person.';
  if (multi && n < 2) return 'This draft needs two teams or more.';
  if (new Set(cfg.seats.filter(s => !s.cpu).map(s => s.pid)).size < hum) return 'The same person is in two seats.';
  if (R.comp === 'series' && (multi ? n !== 2 : hum !== 1)) return multi ? 'A series needs exactly two teams.' : 'A series is for one person at a time.';
  if (R.comp === 'cup' && multi && n < 4) return 'Semi-finals need four teams or more.';
  if (list.length < need * 13) return `Only ${list.length} players fit these filters. Widen them or remove a team.`;
  if (list.filter(p => p.k).length < need * R.minK * 1.2) return 'Not enough keepers fit these filters.';
  if (list.filter(p => p.bowls).length < need * R.minB * 1.15) return 'Not enough bowlers fit these filters.';
  if (list.filter(p => p.role === 'AR').length < need * R.minAR * 1.2) return 'Not enough all-rounders fit these filters.';
  if (R.maxNation) { const c = {}; list.forEach(p => c[p.c] = (c[p.c] || 0) + 1); if (Object.values(c).reduce((a, n) => a + Math.min(n, need * R.maxNation), 0) < need * 11) return 'Too few nations in this pool for that nation limit' + (multi ? ' with this many teams.' : '.'); }
  if (ideal.sq.length < 11) return 'No legal XI exists under these rules. Loosen one.';
  if (cfg.mode === 'cap') { const pr = list.map(E.price).sort((a, b) => a - b).slice(0, 14).reduce((a, b) => a + b, 0); if (pr > R.cap) return 'The cap is too low for this pool.'; }
  return '';
}
VIEWS.setup = async () => {
  const m = location.hash.split('-')[1] || 'spin'; if (!MODES[m]) return go('play');
  if (m === 'daily') return dailyStart();
  if (!cfg || cfg.mode !== m) cfg = newCfg(m);
  const P = POOL = await pool(cfg.pool), M = MODES[m], R = cfg.R, multi = !M.solo, ipl = P.key === 'ipl';
  const list = E.filterPool(P, R), ideal = perfect(P, R), bad = trouble(P, list, ideal), dif = E.difficulty(m, R), pp = locals();
  const yn = [[false, 'Off'], [true, 'On']], mine = Object.entries(DB.presets).filter(([, x]) => x.mode === m);
  view.innerHTML = `<div class="wrap sec"><div class="row" style="margin-bottom:20px"><span style="width:64px;height:64px">${M.art}</span><div><h1 style="font-size:40px">${M.name}</h1><p class="mute">${M.d}</p></div></div>
  <div class="setup"><div>
  ${m === 'blind' ? '' : `<section class="block"><h2>Stats on or off</h2>${statPick(R.stats, 'set')}</section>`}
  <section class="block"><h2>Who is drafting</h2><div class="stackv">${cfg.seats.map((s, i) => `<div class="seat"><span class="dot" style="background:${s.cpu ? 'var(--mute)' : esc(DB.people[s.pid]?.col || '#888')}"></span>
    ${s.cpu ? `<b>${esc(seatName(s, i, cfg.seats))} <span class="mute">(computer)</span></b>` : `<select id="sp${i}" aria-label="Person ${i + 1}" data-c="seat" data-i="${i}">${pp.map(p => `<option value="${p.id}" ${p.id === s.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`}
    <input class="tn" id="tn${i}" aria-label="Team name ${i + 1}" maxlength="26" placeholder="${esc(s.cpu ? seatName(s, i, cfg.seats) : seatName(s, i, cfg.seats) + "'s XI")}" value="${esc(s.team || '')}" data-t="team" data-i="${i}"><button class="tiny" data-a="unseat" data-v="${i}" aria-label="Remove seat ${i + 1}">Remove</button></div>`).join('') || '<p class="mute">Add your name to start a record.</p>'}</div>
    <div class="row">${pp.filter(p => !cfg.seats.some(s => s.pid === p.id)).slice(0, 6).map(p => `<button class="tiny" data-a="seatp" data-v="${p.id}">${esc(p.name)}</button>`).join('')}${multi ? '<button data-a="seatcpu">Add computer</button>' : ''}</div>
    ${multi ? opt('Computer rivals', 'How well they draft', seg('cpu', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], R.cpu)) : opt('Season rivals', 'Strength of the seven teams you face', seg('cpu', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], R.cpu))}</section>
  <section class="block"><h2>Player pool</h2>${opt('Competition', '', seg('pool', Object.entries(E.POOLS).map(([k, p]) => [k, p.name]), cfg.pool, 'setpool'))}
    ${opt('Decades', 'None selected means all', seg('decades', P.decades.map(d => [d, d + 's']), R.decades, 'multi'))}
    ${opt(ipl || P.key === 'lg' ? 'Teams' : 'Nations', 'None selected means all', seg('teams', P.teams.map(t => [t, t]), R.teams, 'multi'))}
    ${opt('Batting hand', '', seg('hand', [['any', 'Any'], ['L', 'Left only'], ['R', 'Right only']], R.hand))}
    ${opt('Rating ceiling', 'Leaves out the biggest names', seg('ceiling', [[0, 'None'], [92, '92'], [88, '88'], [84, '84'], [78, '78']], R.ceiling))}
    ${opt('Matches played', 'Short careers and cult heroes', seg('maxM', [[0, 'Any'], [60, '60 or fewer'], [30, '30 or fewer'], [15, '15 or fewer']], R.maxM))}
    ${P.P.some(p => p.lg) ? opt('Pre-2001 greats only', 'Careers entered by hand', seg('legendsOnly', yn, R.legendsOnly)) : ''}</section>
  <section class="block"><h2>Squad rules</h2>${opt('Keepers, at least', '', seg('minK', [0, 1, 2].map(x => [x, x]), R.minK))}${opt('Bowlers, at least', '', seg('minB', [3, 4, 5, 6, 7].map(x => [x, x]), R.minB))}${opt('All-rounders, at least', '', seg('minAR', [0, 1, 2, 3, 4].map(x => [x, x]), R.minAR))}
    ${opt('Most from one nation', '', seg('maxNation', [[0, 'Any'], [1, 1], [2, 2], [3, 3], [4, 4], [6, 6]], R.maxNation))}${opt('Players rated 90 or more', 'Most you can own', seg('maxStars', [[11, 'Any'], [0, 0], [1, 1], [2, 2], [3, 3], [5, 5]], R.maxStars))}
    ${ipl ? opt('Overseas players, at most', '', seg('overseas', [[4, 4], [5, 5], [6, 6], [11, 'Any']], R.overseas)) : ''}</section>
  <section class="block"><h2>Draft rules</h2>
    ${m === 'snake' ? opt('Order', 'Third-round reversal evens out the first pick', seg('order', [['snake', 'Snake'], ['third', 'Third-round reversal'], ['linear', 'Same every round']], R.order)) + opt('First pick', '', seg('first', [['random', 'Random'], ['listed', 'As listed']], R.first)) : ''}
    ${m === 'spin' ? opt('Spin for', '', seg('spinBy', [['both', 'Team and decade'], ['team', 'Team only'], ['decade', 'Decade only']], R.spinBy)) + opt('Re-spins', '', seg('rerolls', [0, 1, 2, 3, 5, 8].map(x => [x, x]), R.rerolls)) : ''}
    ${m === 'cards' || m === 'blind' ? opt('Cards in each hand', '', seg('cards', [2, 3, 4, 5, 6].map(x => [x, x]), R.cards)) : ''}
    ${m === 'cap' ? opt('Budget', 'Players cost 3 to 25', seg('cap', [70, 85, 100, 120, 150].map(x => [x, x]), R.cap)) : ''}
    ${m === 'auction' ? opt('Purse', 'Bids start at 1', seg('purse', [60, 100, 150, 200].map(x => [x, x]), R.purse)) + opt('Bid clock', 'Resets after each bid', seg('bid', [[5, '5 sec'], [8, '8 sec'], [12, '12 sec'], [20, '20 sec'], [0, 'No clock']], R.bid)) : opt('Pick clock', 'Running out picks for you', seg('clock', [[0, 'Off'], [15, '15 sec'], [30, '30 sec'], [60, '60 sec'], [90, '90 sec']], R.clock))}
    ${m !== 'blind' && R.stats ? opt('Hide ratings', 'Judge from career numbers', seg('hideRatings', yn, R.hideRatings)) : ''}${m === 'cards' && R.stats ? opt('Hide names', '', seg('hideNames', yn, R.hideNames)) : ''}</section>
  <section class="block"><h2>Competition</h2>${opt('Format', multi ? 'A series needs exactly two teams' : 'A series is you against one rival XI', seg('comp', [['league', 'League and final'], ['cup', 'League, semis, final'], ['series', 'Five-match series']], R.comp))}${opt('Pitches', 'Home and away lets you choose a home ground', seg('pitch', [['grounds', 'Home and away grounds'], ['mixed', 'Mixed'], ['balanced', 'Balanced'], ['batting', 'Flat'], ['seam', 'Green'], ['turn', 'Turning']], R.pitch))}${R.comp === 'series' ? '' : opt('League matches each', '', seg('games', [7, 10, 14, 20].map(x => [x, x]), R.games))}</section>
  </div>
  <aside class="sum"><div class="hideS stackv"><h3>Presets</h3><div class="seg">${PRE.filter(x => !x[2] || x[2].includes(cfg.pool)).map(([n]) => `<button class="tiny" data-a="preset" data-v="${esc(n)}" aria-pressed="${cfg.preset === n}">${n}</button>`).join('')}${mine.map(([id, x]) => `<button class="tiny" data-a="mypreset" data-v="${id}" aria-pressed="${cfg.preset === id}">${esc(x.name)}</button>`).join('')}</div>
    <form data-f="savepreset" class="row" style="flex-wrap:nowrap"><input id="psname" aria-label="Preset name" placeholder="Name these rules" maxlength="28"><button>Save</button></form>${DB.presets[cfg.preset] ? '<button class="tiny ghost" data-a="delpreset">Delete this preset</button>' : ''}</div>
    <p><b>${fmt(list.length)}</b> players in the pool. ${multi ? `<b>${cfg.seats.length}</b> teams.` : ''}</p>
    <p>Score multiplier <b>×${dif.x.toFixed(2)}</b><span class="sm mute hideS">${dif.list.length ? '. ' + dif.list.map(([k, v]) => `${k} ${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`).join(', ') : ''}</span></p>
    ${bad ? `<p style="color:var(--red);font-weight:600">${esc(bad)}</p>` : ''}<button class="pri" data-a="start" ${bad ? 'disabled' : ''}>Start the draft</button>${BOARD && m !== 'auction' ? `<button data-a="mkroom" ${bad && !/series|Semi|two teams|remove a team/.test(bad) ? 'disabled' : ''}>Create online room</button><p class="sm mute">An online room lets friends ${multi ? 'pick' : 'draft'} on their own phones, under every rule set on this page. ${multi ? 'Computer teams you add here stay in.' : ''}</p>` : ''}</aside></div></div>`;
};
function preset(n) { const p = PRE.find(x => x[0] === n); cfg.R = {...defaults(cfg.mode), ...(cfg.pool === 'ipl' ? {overseas: 4} : {}), cpu: cfg.R.cpu, stats: cfg.R.stats, ...p[1]}; cfg.preset = n; }

/* ================= starting a game ================= */
const DAYP = ['odi', 'test', 'ipl', 't20i', 'odiw', 'test', 'odi', 'lg', 't20iw', 't20i'];
/* From 27 December 2026 the daily draft is men's formats only and runs Test, ODI, T20, repeat. Two T20 days in three are internationals;
   the third is a league day, alternating IPL and the other leagues. Earlier days keep the format they had. */
const DAYP3 = ['test', 'odi', 't20i', 'test', 'odi', 't20i', 'test', 'odi', 'ipl', 'test', 'odi', 't20i', 'test', 'odi', 't20i', 'test', 'odi', 'lg'];
const dayNo = day => Math.floor(Date.UTC(...day.split('-').map((x, i) => i === 1 ? x - 1 : +x)) / 864e5);
const dayPool = day => day >= '2026-12-27' ? DAYP3[(dayNo(day) - dayNo('2026-12-27') + 1) % DAYP3.length] : DAYP[dayNo(day) % DAYP.length];
const tomorrow = () => { const [y, m, d] = today().split('-').map(Number), t = new Date(y, m - 1, d + 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
async function dailyStart() {
  if (!fresh()) return;
  const day = today(), key = dayPool(day), F = FMTX[E.POOLS[key].fmt], tw = twistsFor(day, await pool(key), dailyR(key, true)), pp = locals(), st = ls.get('stats', true), done = board('daily', key, st, day);
  const free = meFirst(pp.filter(p => !done.some(r => r.pid === p.id))), rank = bestOf(done);
  view.innerHTML = `<section class="grass"><div class="wrap sec stackv"><p class="sm">Daily draft, ${niceDay(day)}</p><h1>Today's format: ${E.POOLS[key].name}</h1><p class="lead">${F[1]} Players are rated on their ${E.POOLS[key].short} record alone. Everyone gets the same eleven spins, two re-spins and the same rivals.</p>${tw.map(t => `<p class="lead"><b>Today's twist:</b> ${t.head} ${t.why}</p>`).join('')}<p class="sm">Tomorrow: ${E.POOLS[dayPool(tomorrow())].name}${tw.length ? '' : ', with the first daily twist: a restriction on the XI that changes every day'}</p></div></section>
  <div class="wrap sec two"><div class="stackv"><h2>Stats on or off</h2>${statPick(st, 'dstats')}<h2>Who is playing?</h2><div class="row">${free.map(p => `<button class="pri" data-a="daily" data-v="${p.id}">${esc(p.name)}</button>`).join('') || (pp.length ? `<p>Everyone saved here has played today with stats ${st ? 'on' : 'off'}. Challenge a score to go again.</p>` : '')}</div><p class="sm mute">Your first go counts on the daily table. Later goes count on this draft's own table.</p></div>
  <div class="stackv"><h2>Today's table, stats ${st ? 'on' : 'off'}</h2>${rank.length ? `<div>${rank.map(rankRow).join('')}</div>` : '<p class="mute">Be the first to post a score today.</p>'}</div></div>`;
}
async function begin(c, extra = {}) {
  quiet(); const P = POOL = await pool(c.pool), key = extra.key ?? uid(), r = E.rng(E.hash(key)), n = c.seats.length;
  const seats = c.seats.map((s, i) => ({cpu: !!s.cpu, ...(s.remote ? {remote: true} : {}), pid: s.pid || null, name: s.remote ? s.remote.name : seatName(s, i, c.seats), team: teamName(s, i, c.seats), col: s.remote ? COLS[E.hash(s.remote.pid) % COLS.length] : s.cpu ? ['#5b6f63', '#8a6d3b', '#4f6d8f', '#87506b', '#3e7f76', '#7a7a33', '#74589a', '#9b5a3c', '#57636c'][i % 9] : DB.people[s.pid].col, sq: [], slot: MODES[c.mode].solo ? i + (extra.slot0 || 0) : i, purse: c.mode === 'cap' ? c.R.cap : c.R.purse, rr: c.R.rerolls}));
  let ord = MODES[c.mode].solo ? E.order(n, 11, 'linear') : E.order(n, 11, c.R.order);
  if (c.mode === 'snake' && c.R.first === 'random') { const m = r.shuffle(seats.map((_, i) => i)); ord = ord.map(i => m[i]); }
  G = {v: 2, id: uid(), key, mode: c.mode, pool: c.pool, stamp: P.stamp, R: {...c.R}, preset: c.preset, seats, ord, turn: 0, log: [], phase: 'draft', ...extra};
  if (c.mode === 'auction') setLots(r);
  if (c.mode === 'cap') G.ord = seats.map((_, i) => i);
  UI = {}; keepGame(); go('draft');
}
/* every random step has its own seed, so one player's choices never change what the next challenger is offered */
const roll = (f, tag = 't' + G.turn) => f(E.rng(E.hash(G.key + '/' + tag)));
const sqOf = s => s.sq.map(i => POOL.P[i]);
const taken = () => new Set(G.mode === 'snake' || G.mode === 'auction' ? G.seats.flatMap(s => s.sq) : []);
const legalList = () => { const k = G.pool + JSON.stringify([G.R.teams, G.R.decades, G.R.hand, G.R.ceiling, G.R.legendsOnly, G.R.maxM]); if (UI.lk !== k) { UI.lk = k; UI.ll = E.filterPool(POOL, G.R); } return UI.ll; };
const avail = seat => { const t = taken(); return legalList().filter(p => !t.has(p.i) && !seat.sq.includes(p.i)); };
const ipl = () => G.pool === 'ipl';
const FREE = {maxNation: 0, maxStars: 11, overseas: 11, minK: 0, minB: 0, minAR: 0};
const rules = seat => seat.relax ? {...G.R, ...FREE} : G.R;
/* if the limits leave a team with nobody to pick, lift them for that team instead of stalling */
function unstick(seat) { if (seat.relax || seat.sq.length >= 11 || avail(seat).some(p => !why(seat, p))) return; seat.relax = 1; if (!seat.cpu) toast('No legal player was left, so the squad limits are lifted for you.'); }
const why = (seat, p) => { const b = E.blocked(sqOf(seat), p, rules(seat), ipl()); if (b) return b; const tb = twBlock(seat, p); if (tb) return tb; if (G.mode === 'cap') { const c = E.price(p); if (c > seat.purse) return 'Over budget'; if (c > seat.purse - 3 * (10 - seat.sq.length)) return 'Leaves too little'; } return ''; };
const cur = () => G.seats[G.ord[Math.min(G.turn, G.ord.length - 1)]];

/* ---- the daily twist: each day brings one or two restrictions on the XI, sized from that format's own records so eleven all-time greats never fit ----
   Every twist is a number per player that is added up across the XI, with either a ceiling ('max') or a floor ('min'). Totals, averages and head counts all fit that shape. */
const TW0 = '2026-12-25', twC = {};
function twistsFor(day, P, R) {
  if (!day || day < TW0) return []; const id = day + P.key; if (twC[id]) return twC[id];
  const L = E.filterPool(P, R), top = L.slice().sort((x, y) => y.OV - x.OV).slice(0, 11), h = E.hash(day + '/twist'), lim = P.fmt !== 'test', f1 = (h >>> 8) % 16 / 100;
  const sum = (l, v) => l.reduce((s, p) => s + v(p), 0), pct = (l, v, q) => { const s = l.map(v).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; }, nice = (x, st) => Math.max(st, Math.round(x / st) * st);
  const bats = L.filter(p => p.role !== 'BWL' && p.avg > 0 && p.r >= pct(L, x => x.r, .35)), bowl = L.filter(p => p.bowls && p.w >= Math.max(10, pct(L.filter(x => x.bowls), x => x.w, .3)));
  const out = [], add = t => { if (!t) return; t.q = t.kind === 'max' ? pct(L, t.v, .15) : 0; if (t.kind === 'each') { const grp = seat => { const c = {}; sqOf(seat).forEach(p => { const k = t.key(p); if (k) c[k] = (c[k] || 0) + 1; }); return c; }; t.grp = grp; } t.fmt = t.fmt || (n => fmt(Math.round(n))); out.push(t); };
  const total = (k, name, short, st) => { const star = sum(top, p => p[k] || 0); if (star < st * 4) return null; const cap = nice(star * (.5 + f1), star * .55 < st * 6 ? Math.max(1, st / 5) : st); return {kind: 'max', v: p => p[k] || 0, cap, short, head: `Your XI's ${name} cannot add up to more than <b>${fmt(cap)}</b>.`, why: `The eleven highest-rated players have ${fmt(star)} between them.`}; };
  const mean = (k, name, short, lo, dp) => { const star = sum(top, p => p[k] || 0) / 11, m = Math.round(star * (lo + f1 / 2) * (dp ? 10 : 1)) / (dp ? 10 : 1), cap = Math.round(m * 11 * 10) / 10; return {kind: 'max', v: p => p[k] || 0, cap, short, fmt: n => n.toFixed(dp ? 1 : 0), head: `The ${name} of your eleven players cannot average more than <b>${m.toFixed(dp ? 1 : 0)}</b>, which is ${cap.toFixed(dp ? 1 : 0)} added together.`, why: `The eleven highest-rated players average ${star.toFixed(dp ? 1 : 0)}.`}; };
  const few = (test, group, label, short, th) => { const inTop = top.filter(test).length, n = Math.max(1, Math.round(inTop * (.3 + f1))); if (inTop < n + 2 || L.filter(p => !test(p)).length < 60) return null; return {kind: 'max', v: p => test(p) ? 1 : 0, cap: n, short, head: `No more than <b>${n}</b> ${group} with ${label}.`, why: `${inTop} of the eleven highest-rated players would count.`}; };
  const need = (test, n, label, short) => L.filter(test).length < 40 ? null : {kind: 'min', v: p => test(p) ? 1 : 0, cap: n, short, head: `At least <b>${n}</b> of your eleven must be ${label}.`, why: ''};
  const tAvg = Math.round(pct(bats, p => p.avg, .82)), tBav = Math.round(pct(bowl, p => p.bavg, .2)), tEc = Math.round(pct(bowl, p => p.ec, .2) * 10) / 10, tSr = Math.round(pct(bats, p => p.sr, .8)), tM = Math.max(5, Math.round(pct(L, p => p.m, .3))), tVet = nice(pct(L, p => p.m, .85), 10), tW = nice(pct(bowl, p => p.w, .85), 10);
  const menu = [
    () => total('r', 'career runs', 'runs', 1000), () => total('w', 'career wickets', 'wickets', 50), () => total('m', 'career matches', 'matches', 50), () => lim && P.fmt === 't20' ? null : total('c1', 'career hundreds', 'hundreds', 5),
    () => mean('avg', 'batting averages', 'batting average', .78, 1), () => lim ? mean('sr', 'strike rates', 'strike rate', .86, 0) : null,
    () => few(p => p.role !== 'BWL' && p.avg >= tAvg, 'players', `a batting average of ${tAvg} or more`, `${tAvg}+ averages`), () => few(p => p.bowls && p.w >= 10 && p.bavg > 0 && p.bavg < tBav, 'bowlers', `a bowling average under ${tBav}`, `sub-${tBav} bowlers`),
    () => lim ? few(p => p.bowls && p.w >= 10 && p.ec > 0 && p.ec < tEc, 'bowlers', `an economy rate under ${tEc.toFixed(1)}`, `sub-${tEc.toFixed(1)} economies`) : null, () => lim ? few(p => p.role !== 'BWL' && p.sr >= tSr, 'players', `a strike rate of ${tSr} or more`, `${tSr}+ strike rates`) : null,
    () => few(p => p.m >= tVet, 'players', `${tVet} or more matches`, `${tVet}-match veterans`), () => few(p => p.w >= tW, 'players', `${tW} or more wickets`, `${tW}-wicket bowlers`),
    () => need(p => p.m < tM, 3, `players with fewer than ${tM} matches`, 'short careers'), () => need(p => p.h === 'L', 4, 'left-handed batters', 'left-handers'), () => need(p => p.role === 'AR', 3, 'all-rounders', 'all-rounders')];
  const decOf = p => { const ys = (p.td || []).map(x => x.y).sort((x, y) => x - y); return ys.length ? ys[ys.length >> 1] + 's' : ''; };
  const each = (key, n, what, short) => { const c = {}; L.forEach(p => { const k = key(p); if (k) c[k] = (c[k] || 0) + 1; }); const tc = {}; top.forEach(p => { const k = key(p); tc[k] = (tc[k] || 0) + 1; }); if (Object.keys(c).filter(k => c[k] >= 8).length < 5) return null; return {kind: 'each', key, cap: n, short, v: () => 0, head: `No more than <b>${n}</b> players from any one ${what}. Once you have ${n}, that ${what} stops coming up on the spin.`, why: `The eleven highest-rated players include ${Math.max(...Object.values(tc))} from one ${what}.`}; };
  const club = P.key === 'ipl' || P.key === 'lg';
  menu.push(() => club ? null : each(p => p.c, 3, 'country', 'one country'), () => club ? null : each(p => p.c, 2, 'country', 'one country'), () => each(decOf, 3, 'decade', 'one decade'));
  /* walk the menu from a different starting point each day until one fits this format; one day in four gets a second, different twist */
  const want = h % 4 === 0 ? 2 : 1, st = (h >>> 3) % menu.length, step = 1 + (h >>> 14) % (menu.length - 1);
  for (let k = 0, at = st; k < menu.length * 2 && out.length < want; k++, at = (at + step) % menu.length) { const t = menu[at](); if (t && !out.some(o => o.short === t.short) && !(out[0] && out[0].kind === t.kind && t.kind !== 'max')) add(t); }
  return twC[id] = out;
}
const twists = () => G && G.mode === 'daily' ? twistsFor(G.day, POOL, G.R) : [];
const twUsed = (seat, t) => sqOf(seat).reduce((s, p) => s + t.v(p), 0);
function twBlock(seat, p) {
  if (seat.relax) return ''; const left = 10 - seat.sq.length;
  for (const t of twists()) { if (t.kind === 'each') { const k = t.key(p); if (k && (t.grp(seat)[k] || 0) >= t.cap) return `Already ${t.cap} from ${k}`; continue; } const u = twUsed(seat, t) + t.v(p);
    if (t.kind === 'max') { if (u > t.cap + 1e-9) return `Over the limit on ${t.short}`; if (u + left * t.q > t.cap + 1e-9) return `Leaves too little room on ${t.short}`; }
    else if (u + left < t.cap) return `Twist needs ${t.cap - u + t.v(p)} more ${t.short}`; }
  return '';
}
function twLine(seat) { const ts = twists(); if (!ts.length) return ''; const left = 11 - seat.sq.length; return `<div class="panel twl"><b>Today's twist${ts.length > 1 ? 's' : ''}.</b>${ts.map(t => { if (t.kind === 'each') { const g = Object.entries(t.grp(seat)).sort((x, y) => y[1] - x[1]).slice(0, 4); return `<div style="margin-top:6px">${t.head}<br><span class="sm mute">${g.length ? 'So far: ' + g.map(([k, c]) => `${esc(k)} ${c}${c >= t.cap ? ' (full)' : ''}`).join(', ') + '.' : 'Nobody picked yet.'}</span></div>`; } const u = twUsed(seat, t); return `<div style="margin-top:6px">${t.head}<div class="part" style="margin-top:6px"><span>${t.kind === 'max' ? 'Used' : 'Have'}</span><div><i style="width:${Math.min(100, u / t.cap * 100)}%"></i></div><b>${t.fmt(u)}</b></div><span class="sm mute">${t.kind === 'max' ? `${t.fmt(Math.max(0, t.cap - u))} left for ${left} more pick${left === 1 ? '' : 's'}.` : u >= t.cap ? 'Met.' : `${t.cap - u} more needed from ${left} pick${left === 1 ? '' : 's'}.`}</span></div>`; }).join('')}${seat.relax ? '<p class="sm mute">No legal player was left, so the twist is lifted.</p>' : ''}</div>`; }
function twProbe(d) { d = d || G.day; return G.pool + ': ' + twistsFor(d, POOL, G.R).map(t => `${t.head.replace(/<[^>]+>/g, '')} [${t.kind} ${t.cap}, now ${t.fmt(twUsed(G.seats[0], t))}, top XI ${t.fmt(E.filterPool(POOL, G.R).slice().sort((x, y) => y.OV - x.OV).slice(0, 11).reduce((s, p) => s + t.v(p), 0))}]`).join(' + ') + (G.seats[0].relax ? ' RELAXED' : ''); }

/* ================= draft room ================= */
VIEWS.draft = async () => {
  if (!G) return go('play'); if (G.phase !== 'draft') return go(phaseRoute());
  POOL = await pool(G.pool);
  if (POOL.stamp !== G.stamp) { G = null; keepGame(); toast('The records were updated, so that draft was closed.'); return go('play'); }
  if (!UI.q) UI = {...UI, q: '', role: 'all', sort: 'OV', n: 40, see: null};
  drawRoom(); next();
};
const seeing = () => G.seats[UI.see ?? (G.mode === 'auction' ? Math.max(0, G.seats.findIndex(s => !s.cpu)) : MODES[G.mode].solo || !cur().cpu ? G.ord[Math.min(G.turn, G.ord.length - 1)] : Math.max(0, G.seats.findIndex(s => !s.cpu)))];
function drawRoom() {
  const s = cur(), solo = MODES[G.mode].solo, tot = G.seats.length * 11, rd = G.mode === 'auction' ? '' : G.mode === 'cap' ? `${s.sq.length} of 11 signed` : `Pick ${Math.min(11, s.sq.length + 1)} of 11`;
  view.innerHTML = `<div class="bar"><div class="wrap"><span class="big" id="who">${G.online && !G.online.solo ? esc(whoText()) : G.mode === 'auction' ? 'Auction' : esc(s.cpu ? s.team + ' picking' : G.seats.length > 1 ? s.name + ' to pick' : MODES[G.mode].name)}</span><span>${G.ch ? `<b>Beat ${G.ch.score}.</b> ` : ''}${E.POOLS[G.pool].short}, stats ${G.R.stats ? 'on' : 'off'}. ${rd}${G.mode === 'cap' ? `. <b>${s.purse}</b> left to spend` : G.mode === 'spin' || G.mode === 'daily' ? `. <b>${s.rr}</b> re-spins left` : ''}${twists().filter(t => t.kind !== 'each').map(t => `. ${cap1(t.short)} <b>${t.fmt(twUsed(s, t))}</b> ${t.kind === 'max' ? 'of' : 'of the'} ${t.fmt(t.cap)}${t.kind === 'max' ? '' : ' needed'}`).join('')}</span>
    <span class="row" style="margin-left:auto">${G.online && !G.online.solo ? (!netMine() && cur().remote && G.online.host ? '<button class="tiny" data-a="netauto">Pick for them</button>' : '') : G.mode === 'snake' && G.log.some(l => !G.seats[l.s].cpu) ? '<button class="tiny" data-a="undo">Undo my pick</button>' : ''}${(G.R.clock || G.mode === 'auction') && !G.online ? `<button class="tiny" data-a="pause">${UI.paused ? 'Continue' : 'Pause'}</button>` : ''}<button class="tiny phone" data-a="toxi">See XI</button><button class="tiny" data-a="quit">Quit</button></span></div><div class="clk" id="clk" ${G.R.clock || (G.mode === 'auction' && G.R.bid) ? '' : 'hidden'}><div></div></div></div>
  <div class="wrap room"><div class="stackv" id="main"></div><aside class="side" id="side"></aside></div>`;
  drawSide(); drawMain();
}
function drawSide() {
  const el = $('#side'); if (!el) return; const v = seeing(), sq = sqOf(v), h = noRat(), need = E.tally(sq), R = G.R;
  const miss = [[R.minK - need.k, 'keeper'], [R.minB - need.b, 'bowler'], [R.minAR - need.ar, 'all-rounder']].filter(x => x[0] > 0).map(([n, k]) => `${n} ${k}${n > 1 ? 's' : ''}`);
  el.innerHTML = `${G.seats.length > 1 ? `<div class="strip" role="group" aria-label="Teams">${G.seats.map((s, i) => `<button class="tiny" data-a="see" data-v="${i}" aria-pressed="${s === v}" style="${s === v ? 'border-color:var(--ink)' : ''}"><span class="dot" style="background:${s.col};width:12px;height:12px"></span> ${esc(s.team)} ${s.sq.length}</button>`).join('')}</div>` : ''}
    <h2>${esc(v.team)}</h2><div class="onoval" style="border-radius:16px;padding:10px">${ground(sq, {hide: h, last: UI.last})}</div>
    <p class="sm">${sq.length < 11 ? (miss.length ? `Rules still need ${miss.join(' and ')}.` : 'All squad minimums met.') : 'XI complete.'}</p>${h ? '' : meters(sq)}<div>${checkList(sq)}</div>
    ${G.log.length && !MODES[G.mode].solo ? `<div><h3>Latest picks</h3>${G.log.slice(-6).reverse().map(l => `<p class="sm">${esc(POOL.P[l.i].n)} <span class="mute">to ${esc(G.seats[l.s].team)}${l.c ? ` for ${l.c}` : ''}</span></p>`).join('')}</div>` : ''}`;
}
function plRow(p, seat, btn, mine) {
  const w = why(seat, p), h = noRat(), pr = G.mode === 'cap' ? E.price(p) : 0;
  return `<li class="pl">${face(p, h)}<div><button class="nm" data-a="info" data-v="${p.i}">${esc(p.n)}</button><div class="sm mute">${esc(cap1((club() ? '' : p.c + ', ') + bio(p)))}</div><div class="st">${lineStats(p)}</div></div>
    <div class="act">${pr ? `<span class="cr">${pr}</span>` : ''}${mine ? `<button class="tiny" data-a="drop" data-v="${p.i}">Release</button>` : w ? `<span class="no">${esc(w)}</span>` : btn ? `<button class="tiny pri" data-a="pick" data-v="${p.i}">${G.mode === 'cap' ? 'Sign' : 'Pick'}</button>` : ''}</div></li>`;
}
function filtered(l) {
  const q = UI.q.toLowerCase(), k = noStats() ? 'n' : UI.sort; /* any other order would give the numbers away */
  return l.filter(p => (UI.role === 'all' || (UI.role === 'BWL' ? p.bowls : UI.role === 'WK' ? p.k : UI.role === 'SPIN' ? p.bowls && p.ps === 'S' : UI.role === 'PACE' ? p.bowls && p.ps === 'P' : UI.role === 'OPEN' ? p.pos <= 2.9 : UI.role === 'LHB' ? p.h === 'L' : UI.role === 'LAP' ? p.bowls && p.ps === 'P' && /^Left/.test(p.bs) : UI.role === 'WRIST' ? p.bowls && /Legbreak|wrist/.test(p.bs) : UI.role === 'FINGER' ? p.bowls && /offbreak|orthodox/.test(p.bs) : p.role === UI.role)) && (!q || (p.n + ' ' + p.teams.join(' ') + ' ' + p.c).toLowerCase().includes(q)))
    .sort((a, b) => k === 'n' ? a.n.localeCompare(b.n) : k === 'bavg' ? (a.w > 20 ? a.bavg : 999) - (b.w > 20 ? b.bavg : 999) : k === 'ec' ? (a.w > 20 ? a.ec : 99) - (b.w > 20 ? b.ec : 99) : b[k] - a[k]);
}
function browser(l, btn, seat) {
  const h = noRat(); if (h && ['OV', 'BT', 'BW'].includes(UI.sort)) UI.sort = 'r';
  const so = noStats(); return `<div class="stackv"><p class="sm mute">${so ? 'Stats are off. Players are listed by name.' : `${E.POOLS[POOL.key].short} records only. ${FMTX[POOL.fmt][1]}`}</p><div class="find"><input id="q" type="search" placeholder="Search name or team" aria-label="Search players" value="${esc(UI.q)}" data-t="q"><select id="qr" aria-label="Role" data-c="role">${[['all', 'All roles'], ['OPEN', 'Openers'], ['BAT', 'Batters'], ['WK', 'Keepers'], ['AR', 'All-rounders'], ['BWL', 'Anyone who bowls'], ['PACE', 'Pace'], ['LAP', 'Left-arm pace'], ['SPIN', 'Spin'], ['WRIST', 'Wrist spin'], ['FINGER', 'Finger spin'], ['LHB', 'Left-hand bats']].map(([v, t]) => `<option value="${v}" ${v === UI.role ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <select id="qs" aria-label="Sort by" data-c="sort" ${so ? 'hidden' : ''}>${[...(h ? [] : [['OV', 'Rating'], ['BT', 'Batting'], ['BW', 'Bowling']]), ['r', 'Most runs'], ['avg', 'Batting average'], ...(POOL.fmt === 'test' ? [] : [['sr', 'Strike rate']]), ['c1', 'Hundreds'], ['hs', 'Highest score'], ['w', 'Most wickets'], ['bavg', 'Bowling average'], ...(POOL.fmt === 'test' ? [] : [['ec', 'Economy']]), ['m', 'Matches'], ['n', 'Name']].map(([v, t]) => `<option value="${v}" ${v === UI.sort ? 'selected' : ''}>${t}</option>`).join('')}</select></div><ul id="plist">${listHTML(l, btn, seat)}</ul></div>`;
}
let LIST = [], LBTN = true, LSEAT = null;
function listHTML(l, btn, seat) { LIST = l; LBTN = btn; LSEAT = seat; let f = filtered(l); if (seat.sq.length > 3) { const y = [], n = []; for (const p of f) (why(seat, p) ? n : y).push(p); f = y.concat(n); } return f.slice(0, UI.n).map(p => plRow(p, seat, btn)).join('') + (f.length > UI.n ? `<li style="padding:14px 0"><button data-a="more">Show more (${f.length - UI.n} left)</button></li>` : '') || '<li class="empty">No players match. Clear the search or change the role.</li>'; }
const relist = () => { const e = $('#plist'); if (e) e.innerHTML = listHTML(LIST, LBTN, LSEAT); };
const strip = () => G.mode === 'snake' ? `<div class="strip" aria-label="Upcoming picks">${G.ord.slice(G.turn, G.turn + 14).map((s, i) => `<span class="up${i ? '' : ' now'}"><span class="dot" style="background:${G.seats[s].col};width:12px;height:12px"></span>${esc(G.seats[s].team)}</span>`).join('')}</div>` : '';

/* spins: team and decade */
function spinFor(seat) {
  const R = G.R, by = R.spinBy, m = {}, n = seat.sq.length;
  for (const p of legalList()) for (const x of p.td) { if (R.teams.length && !R.teams.includes(x.t) || R.decades.length && !R.decades.includes(x.y)) continue; const k = by === 'team' ? x.t + '|' : by === 'decade' ? '|' + x.y : x.t + '|' + x.y; (m[k] = m[k] || new Set()).add(p.i); }
  const keys = Object.keys(m).sort(), seen = seat.seen || [], free = k => [...m[k]].filter(i => !seat.sq.includes(i)), ok = k => free(k).filter(i => !why(seat, POOL.P[i])).length;
  const big = keys.filter(k => m[k].size >= 5), r = E.rng(E.hash(`${G.key}/${seat.slot ? seat.slot + ':' : ''}${n}/${n + (seat.rsp || 0) * 20}`));
  let k = null;
  for (const [set, min] of [[big, 3], [big, 1], [keys, 1]]) { k = r.shuffle(set).find(x => !seen.includes(x) && ok(x) >= min); if (k) break; }
  k = k || keys.find(x => ok(x)) || keys[0];
  seat.seen = [...seen, k]; const [t, y] = k.split('|');
  G.spin = {t, y: y ? +y : null, l: free(k)}; UI.spun = false;
}
const TLAB = t => t || 'Any team', DLAB = y => y ? y + 's' : 'Any decade';
function drawMain() {
  const el = $('#main'); if (!el) return; const s = cur();
  if (G.mode === 'auction') return drawLot(el);
  if (G.mode !== 'cap') unstick(s);
  if (G.mode === 'spin' || G.mode === 'daily') {
    if (!G.spin) { spinFor(s); keepGame(); }
    const l = G.spin.l.map(i => POOL.P[i]), go = !UI.spun;
    el.innerHTML = `<div class="reels"><div class="reel${go ? ' go' : ''}" id="r1"><span>${esc(TLAB(G.spin.t))}</span></div><div class="reel${go ? ' go' : ''}" id="r2"><span>${DLAB(G.spin.y)}</span></div></div>
      ${twLine(s)}<div class="row sp"><p>${l.length} players from this dressing room.</p><button data-a="respin" ${s.rr && !go ? '' : 'disabled'}>Spin again (${s.rr})</button></div><div id="under">${go ? '' : browser(l, true, s)}</div>`;
    if (go) {
      const names = POOL.teams, ds = POOL.decades, still = matchMedia('(prefers-reduced-motion:reduce)').matches; let k = 0;
      const step = () => { const a = $('#r1 span'), b = $('#r2 span'); if (!a) return; if (k++ < (still ? 0 : 11)) { a.textContent = names[Math.random() * names.length | 0]; b.textContent = ds[Math.random() * ds.length | 0] + 's'; later(step, 60 + k * 9); } else { UI.spun = true; UI.q = ''; UI.role = 'all'; UI.n = 40; drawMain(); startClock(); } }; step();
    }
    return;
  }
  if (G.mode === 'cards' || G.mode === 'blind') {
    if (!G.cards) { G.cards = roll(r => r.shuffle(legalList()), `hand/${s.slot}/${s.sq.length}`).filter(p => !s.sq.includes(p.i) && !why(s, p)).slice(0, G.R.cards).map(p => p.i); keepGame(); }
    const lim = POOL.fmt !== 'test', hn = G.R.hideNames, h = noRat();
    el.innerHTML = `<h2>${UI.shown ? 'You kept ' + esc(POOL.P[UI.shown].n) : 'Keep one'}</h2><div class="deal">${G.cards.map((i, j) => { const p = POOL.P[i], rev = UI.shown != null, hid = hn && !rev;
      const kv = [['Matches', p.m], ['Runs', fmt(p.r)], ['Average', p.avg.toFixed(2)], ...(lim ? [['Strike rate', p.sr ? p.sr.toFixed(0) : '0']] : [['Hundreds', p.c1]]), ['Best score', p.hs], ...(p.w > 4 ? [['Wickets', p.w], ['Bowling average', p.bavg.toFixed(2)], ...(lim ? [['Economy', p.ec.toFixed(2)]] : [['Five-fors', p.w5]])] : []), [p.k ? 'Catches, stumpings' : 'Catches', p.k ? `${p.ct}, ${p.st}` : p.ct]];
      return `<div class="cd" style="animation-delay:${j * 70}ms;${UI.shown === i ? 'border-color:var(--red);border-width:3px' : ''}">${hid ? shirt('#4b5d53', '?') : face(p, h && !rev)}<h3>${hid ? 'Player ' + 'ABCDEF'[j] : esc(p.n)}</h3><p class="sm mute">${hid ? ROLE[p.role] + (p.bowls ? (p.ps === 'S' ? ', spin' : ', pace') : '') + ', bats ' + (p.pos <= 2.9 ? 'in the top two' : 'around ' + Math.round(p.pos)) : esc(cap1((club() ? '' : p.c + ', ') + bio(p)))}</p>${noStats() && !rev ? `<p class="sm">${erasOf(p)}</p>` : `<div class="kv">${kv.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}</div>`}${rev ? '' : `<button class="pri" data-a="pick" data-v="${i}">Keep</button>`}</div>`; }).join('')}</div>${UI.shown != null ? '<button class="pri" data-a="nexthand">Next hand</button>' : ''}`;
    return;
  }
  if (G.mode === 'cap') {
    el.innerHTML = `${s.sq.length ? `<div class="panel stackv"><div class="row sp"><h3>Signed</h3><div class="row"><button class="tiny" data-a="autofill" ${s.sq.length === 11 ? 'disabled' : ''}>Fill the rest for me</button><button class="tiny pri" data-a="lock" ${s.sq.length < 11 ? 'disabled' : ''}>Lock in this XI</button></div></div><ul>${sqOf(s).map(p => `<li class="row sp" style="border-top:1px solid var(--line);padding:3px 0"><span>${esc(p.n)}</span><span class="row"><b>${E.price(p)}</b><button class="tiny" data-a="drop" data-v="${p.i}">Release</button></span></li>`).join('')}</ul></div>` : ''}${browser(avail(s), true, s)}`; return;
  }
  el.innerHTML = strip() + browser(avail(s), !s.cpu, s.cpu ? (G.seats.find(x => !x.cpu) || s) : s);
}
/* one step of the draft */
function next() {
  if (G.online && !G.online.solo) { netArm(); return netPoll(); }
  if (!(G.spin && !UI.spun)) quiet(); /* leave a spin in motion alone */
  if (route() !== 'draft') return;
  if (G.mode === 'auction') return lotNext();
  if (G.turn >= G.ord.length) return finish();
  const s = cur(); UI.dl = 0;
  if (s.cpu) { if (UI.paused) return; later(() => { const p = roll(r => E.cpuPick(sqOf(s), avail(s).slice().sort((a, b) => b.OV - a.OV), rules(s), ipl(), r, G.R.cpu)); if (!p) return finish(); take(p.i); }, G.seats.length > 5 ? 260 : 480); return; }
  if (!(G.mode === 'spin' || G.mode === 'daily') || UI.spun) startClock();
}
function startClock() {
  const c = G.R.clock; if (!c || UI.shown != null || G.mode === 'auction') return;
  UI.dl = Date.now() + c * 1000; UI.len = c * 1000; tickClock();
}
function tickClock() {
  const el = $('#clk div'); if (!el || !UI.dl || UI.paused) return; const left = UI.dl - Date.now(); el.style.width = Math.max(0, left / UI.len * 100) + '%';
  if (left > 0) return later(tickClock, 120);
  UI.dl = 0;
  if (G.mode === 'auction') return sell();
  const s = cur(); if (G.mode === 'cap') { autofill(s); return lock(); }
  const l = G.spin ? G.spin.l.map(i => POOL.P[i]) : G.cards ? G.cards.map(i => POOL.P[i]) : avail(s).slice().sort((a, b) => b.OV - a.OV);
  const lg = l.filter(x => !why(s, x)), p = roll(r => E.cpuPick(sqOf(s), lg.length ? lg : l, rules(s), ipl(), r, 'normal')); toast('Out of time. ' + (G.R.hideNames ? 'A player was' : p.n + ' was') + ' picked for you.'); take(p.i);
}
function take(i) {
  if (G.online && !G.online.solo) { const s0 = cur(), p0 = POOL.P[i]; if (!netMine() || UI.sending) return; if (!p0 || why(s0, p0)) return toast(why(s0, p0) || 'Not available'); quiet(); UI.dl = 0; return netWrite(i); }
  const s = cur(), p = POOL.P[i]; if (!p || why(s, p)) return toast(why(s, p) || 'Not available');
  s.sq.push(i); s.rsp = 0; s.seen = []; UI.last = i; UI.see = null;
  if (G.mode === 'cap') { s.purse -= E.price(p); keepGame(); const y = scrollY; drawRoom(); scrollTo(0, y); return; }
  G.log.push({s: G.seats.indexOf(s), i}); G.turn++;
  if (G.cards) { UI.shown = i; UI.dl = 0; quiet(); G.turn--; G.hold = 1; keepGame(); drawSide(); drawMain(); return; }
  G.spin = null; keepGame(); if (G.turn >= G.ord.length) return finish(); scrollTo(0, 0); drawRoom(); next();
}
function nextHand() { scrollTo(0, 0); UI.shown = null; G.hold = 0; G.cards = null; G.turn++; keepGame(); if (G.turn >= G.ord.length) return finish(); drawRoom(); next(); }
function undo() { let l; do { l = G.log.pop(); if (!l) break; G.seats[l.s].sq = G.seats[l.s].sq.filter(x => x !== l.i); G.turn--; } while (G.seats[l.s].cpu); keepGame(); drawRoom(); next(); }
function autofill(s) {
  let guard = 0; const l = legalList().slice().sort((a, b) => b.OV - a.OV);
  while (s.sq.length < 11 && guard++ < 40) {
    const sq = sqOf(s), per = s.purse / (11 - s.sq.length); let best = null, bv = -1e9;
    for (const p of l) { if (s.sq.includes(p.i) || why(s, p)) continue; const c = E.price(p), v = E.wants(sq, p) - Math.max(0, c - per * 1.25) * 6; if (v > bv) { bv = v; best = p; } }
    if (!best) { const x = sq.slice().sort((a, b) => E.price(b) - E.price(a))[0]; if (!x) break; s.sq = s.sq.filter(i => i !== x.i); s.purse += E.price(x); continue; }
    s.sq.push(best.i); s.purse -= E.price(best);
  }
}
function lock() { quiet(); if (cur().sq.length < 11) return toast('No legal way to finish that squad. Release someone.'); G.turn++; UI.see = null; keepGame(); if (G.turn >= G.ord.length) return finish(); toast(cur().name + ', your turn'); drawRoom(); next(); }

/* auction */
function setLots(r) {
  const n = G.seats.length, l = E.filterPool(POOL, G.R).sort((a, b) => b.OV - a.OV), N = Math.min(l.length, Math.ceil(n * 11 * 1.55)), s = new Set();
  const add = (f, c) => { for (const p of l) { if (c <= 0) break; if (f(p) && !s.has(p)) { s.add(p); c--; } } };
  add(p => p.k, Math.ceil(n * Math.max(1, G.R.minK) * 1.7)); add(p => p.bowls, Math.ceil(n * G.R.minB * 1.35)); add(p => p.role === 'AR', Math.ceil(n * G.R.minAR * 1.4)); add(() => true, N - s.size);
  const o = [...s].sort((a, b) => b.OV - a.OV), m = Math.min(12, n * 3); G.lots = [...r.shuffle(o.slice(0, m)), ...r.shuffle(o.slice(m))].map(p => p.i); G.un = []; G.round = 1; G.sold = 0;
}
const maxBid = s => s.sq.length >= 11 ? 0 : s.purse - (10 - s.sq.length);
const step = p => p < 10 ? p + 1 : p < 30 ? p + 2 : p + 5;
const canBid = (s, p, pr) => s.sq.length < 11 && maxBid(s) >= pr && !E.blocked(sqOf(s), p, G.R, ipl());
function lotNext() {
  quiet();
  if (G.seats.every(s => s.sq.length >= 11)) return finish();
  if (G.lot) { drawLot($('#main')); return lotRun(); }
  if (!G.lots.length) {
    if (G.round === 1 && G.un.length) { G.lots = G.un; G.un = []; G.round = 2; toast('Unsold players come back for a second round.'); }
    else { for (const s of G.seats) while (s.sq.length < 11) { const p = roll(r => E.cpuPick(sqOf(s), avail(s).sort((a, b) => b.OV - a.OV).slice(G.seats.length * 4), G.R, ipl(), r, 'easy'), `fill/${s.slot}/${s.sq.length}`) || avail(s).find(x => !E.blocked(sqOf(s), x, {...G.R, ...FREE}, ipl())); if (!p) break; s.sq.push(p.i); s.purse -= 1; G.log.push({s: G.seats.indexOf(s), i: p.i, c: 1}); } keepGame(); toast('Empty places were filled at the base price.'); return finish(); }
  }
  const i = G.lots.shift(), p = POOL.P[i];
  G.lot = {i, bid: 0, by: -1, out: [], w: roll(r => G.seats.map(s => s.cpu ? E.cpuWorth({sq: sqOf(s), purse: s.purse}, p, G.R, ipl(), r, G.R.cpu) : 0), 'lot' + G.sold)}; keepGame();
  if (!G.seats.some((s, k) => !s.cpu && canBid(s, p, 1))) return quick();
  UI.dl = 0; drawRoom(); lotRun();
}
/* settle a lot between the computers at once: the top value pays one step above the second */
function quick() {
  const L = G.lot, p = POOL.P[L.i], c = G.seats.map((s, k) => [k, s.cpu && canBid(s, p, Math.max(1, L.bid)) ? L.w[k] : 0]).filter(x => x[1] > Math.max(0, L.bid) || x[0] === L.by).sort((a, b) => b[1] - a[1]);
  if (c.length && c[0][1] > 0) { const second = Math.max(L.bid, c[1] ? c[1][1] : 0); L.by = c[0][0]; L.bid = Math.max(1, Math.min(c[0][1], second + (c.length > 1 ? 1 : 0), maxBid(G.seats[L.by]))); }
  sell(true);
}
function lotRun() {
  const L = G.lot; if (!L || UI.paused) return;
  const q = POOL.P[L.i], up = L.bid ? step(L.bid) : 1;
  /* nobody left to outbid the leader: finish quickly */
  if (L.by >= 0 && !G.seats.some((s, k) => k !== L.by && canBid(s, q, up) && (s.cpu ? L.w[k] >= up : !L.out.includes(k)))) { UI.len = 1500; UI.dl = Date.now() + 1500; return tickClock(); }
  if (G.R.bid) { if (!UI.dl) { UI.len = G.R.bid * 1000; UI.dl = Date.now() + UI.len; } tickClock(); }
  const p = POOL.P[L.i], nx = L.bid ? step(L.bid) : 1, c = G.seats.map((s, k) => k).filter(k => G.seats[k].cpu && k !== L.by && L.w[k] >= nx && canBid(G.seats[k], p, nx));
  if (c.length) later(() => { if (G.lot !== L || UI.paused) return; const k = c[Math.random() * c.length | 0]; bid(k); }, 650 + Math.random() * 900);
}
function bid(k) { const L = G.lot; if (!L) return; const p = POOL.P[L.i], nx = L.bid ? step(L.bid) : 1; if (k === L.by || !canBid(G.seats[k], p, nx)) return; quiet(); L.bid = nx; L.by = k; UI.dl = 0; keepGame(); drawLot($('#main')); lotRun(); }
function pass(k) { const L = G.lot; if (!L || L.out.includes(k)) return; L.out.push(k); const p = POOL.P[L.i], left = G.seats.some((s, j) => !s.cpu && !L.out.includes(j) && canBid(s, p, 1)); if (!left && G.seats[L.by]?.cpu !== false) { quiet(); return quick(); } drawLot($('#main')); }
function sell(silent) {
  quiet(); UI.dl = 0; const L = G.lot; if (!L) return; const p = POOL.P[L.i];
  if (L.by >= 0) { const s = G.seats[L.by]; s.sq.push(L.i); s.purse -= L.bid; G.log.push({s: L.by, i: L.i, c: L.bid}); UI.last = L.i; if (!s.cpu || !silent) toast(`${p.n} sold to ${s.team} for ${L.bid}`); } else { G.un.push(L.i); if (!silent) toast(p.n + ' unsold'); }
  G.lot = null; G.sold++; keepGame();
  const hum = G.seats.some(s => !s.cpu && s.sq.length < 11); if (!hum) return lotNext();
  drawSide(); later(lotNext, silent ? 60 : 700);
}
function drawLot(el) {
  if (!el || !G.lot) return; const L = G.lot, p = POOL.P[L.i], nx = L.bid ? step(L.bid) : 1, h = noRat(), lead = G.seats[L.by];
  el.innerHTML = `<div class="lot" style="background:${dark(kit(p)) ? kit(p) : 'var(--g1)'}">${face(p, h)}<div><h2>${esc(p.n)}</h2><p>${esc(cap1((club() ? '' : p.c + ', ') + bio(p)))}</p><p>${lineStats(p)}</p></div></div>
    <div class="row sp"><div class="row"><span class="bidn">${L.bid || 1}</span><p>${lead ? `<b>${esc(lead.team)}</b><br>leads the bidding` : 'Base price.<br>No bids yet'}</p></div><p class="mute">${G.round === 2 ? 'Second round. ' : ''}${G.lots.length} lots to come</p></div>
    <div class="stackv">${G.seats.map((s, k) => s.cpu ? '' : (() => { const b = E.blocked(sqOf(s), p, G.R, ipl()), out = L.out.includes(k); return `<div class="row"><button class="pri" data-a="bid" data-v="${k}" ${k === L.by || out || !canBid(s, p, nx) ? 'disabled' : ''}>${G.seats.filter(x => !x.cpu).length > 1 ? esc(s.name) + ' bids ' : 'Bid '}${nx}</button><button data-a="pass" data-v="${k}" ${out || k === L.by || s.sq.length >= 11 ? 'disabled' : ''}>Pass on this player</button><span class="sm mute">${b ? esc(b) : out ? 'Passed' : `Up to ${Math.max(0, maxBid(s))}`}</span></div>`; })()).join('')}${G.R.bid ? '' : '<div><button data-a="hammer">Bring down the hammer</button></div>'}</div>
    <div><h3>Purses</h3>${G.seats.map((s, k) => `<div class="tm${k === L.by ? ' on' : ''}"><span class="dot" style="background:${s.col}"></span><span>${esc(s.team)}</span><span class="mute">${s.sq.length} signed</span><b>${s.purse}</b></div>`).join('')}</div>`;
}

/* ================= line-up ================= */
function finish() {
  quiet(); G.seats.forEach(s => { s.ord = E.autoOrder(sqOf(s)).map(p => p.i); const pl = E.defaultPlan(sqOf(s), POOL.fmt); s.bo = pl.order; s.death = pl.death; s.cap = sqOf(s).slice().sort((x, y) => y.m - x.m)[0].i; s.home = E.suggestGround(sqOf(s)); }); G.phase = 'line'; G.sseed = G.day ? E.hash(G.day + 'season') : E.hash(G.key + '/season'); G.lot = null; UI = {}; keepGame(); go('lineup');
}
const mySeat = () => { const hs = G.seats.filter(s => !s.cpu); return hs[Math.min(UI.tab || 0, hs.length - 1)]; };
VIEWS.lineup = async () => {
  if (!G || G.phase === 'draft') return go(G ? 'draft' : 'play'); if (G.phase !== 'line') return go(phaseRoute());
  POOL = await pool(G.pool); const hs = G.seats.filter(s => !s.cpu), s = mySeat(), sq = s.ord.map(i => POOL.P[i]), lim = POOL.fmt !== 'test', gr = G.R.pitch === 'grounds', what = G.R.comp === 'series' ? 'series' : 'season';
  if (!s.bo) { const pl = E.defaultPlan(sq, POOL.fmt); s.bo = pl.order; s.death = pl.death; }
  const kp = sq.filter(p => p.k).sort((a, b) => b.FD - a.FD)[0], ec = (p, k) => { const t = p.sp?.pb[k]; return t && t[1] >= 48 ? (t[0] / t[1] * 6).toFixed(1) : ''; };
  const role = i => i < 2 ? 'New ball' : i < 5 ? 'In the attack' : 'Part-time';
  view.innerHTML = `<div class="wrap sec"><div class="row sp" style="margin-bottom:18px"><div><h1 style="font-size:40px">Pick your tactics</h1><p class="mute">Batting order, captain, bowling plan${gr ? ' and home ground' : ''}.</p></div><button class="pri" data-a="season">Play the ${what}</button></div>
  ${hs.length > 1 ? `<div class="seg" style="margin-bottom:14px">${hs.map((x, i) => `<button data-a="tab" data-v="${i}" aria-pressed="${x === s}">${esc(x.team)}</button>`).join('')}</div>` : ''}
  <div class="room" style="padding-top:0"><div class="stackv" style="gap:28px">
  <section><div class="row sp"><h2>Batting order</h2><button class="tiny" data-a="autoord">Usual order</button></div><p class="sm mute">Players sent in far from their usual position score fewer.</p><ul>${sq.map((p, i) => { const off = Math.abs(i + 1 - p.pos) > 2.5; return `<li class="lu"><b class="num" style="font-size:22px">${i + 1}</b>${face(p)}<div><b>${esc(p.n)}</b>${p.i === s.cap ? ' <span class="mute sm">(c)</span>' : ''}${kp === p ? ' <span class="mute sm">†</span>' : ''}<div class="sm ${off ? '' : 'mute'}" ${off ? 'style="color:var(--red)"' : ''}>${off ? 'Out of position. ' : ''}Usually bats ${p.pos <= 2.4 ? 'in the top two' : 'around ' + Math.round(p.pos)}</div></div><div class="row"><button data-a="mv" data-v="${i}" data-k="-1" aria-label="Move ${esc(p.n)} up" ${i ? '' : 'disabled'}>↑</button><button data-a="mv" data-v="${i}" data-k="1" aria-label="Move ${esc(p.n)} down" ${i < 10 ? '' : 'disabled'}>↓</button></div></li>`; }).join('')}</ul>
    <div class="row" style="margin-top:12px"><label for="capsel"><b>Captain</b></label><select id="capsel" data-c="cap">${sq.map(p => `<option value="${p.i}" ${p.i === s.cap ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select></div></section>
  <section><div class="row sp"><h2>Bowling plan</h2><button class="tiny" data-a="autoplan">Usual plan</button></div><p class="sm mute">The top two take the new ball and the top five bowl most of the overs.${lim ? ' Mark two to bowl at the death.' : ' Spin grows more dangerous as the pitch wears.'}</p><ul>${s.bo.map((id, i) => { const p = POOL.P[id], d = s.death.includes(id), e = lim ? [0, 1, 2].map(k => ec(p, k)) : []; return `<li class="lu bo"><b class="num" style="font-size:22px">${i + 1}</b><div><b>${esc(p.n)}</b> <span class="mute sm">${esc((p.bs || 'occasional').toLowerCase())}</span><div class="sm mute">${role(i)}${d ? ', death overs' : ''}${e.some(Boolean) ? `. Economy: powerplay ${e[0] || 'n/a'}, middle ${e[1] || 'n/a'}, death ${e[2] || 'n/a'}` : ''}</div></div><div class="row">${lim ? `<button class="dth" data-a="death" data-v="${id}" aria-pressed="${d}" aria-label="${esc(p.n)} bowls at the death">Death</button>` : ''}<button data-a="bmv" data-v="${i}" data-k="-1" aria-label="Move ${esc(p.n)} up the attack" ${i ? '' : 'disabled'}>↑</button><button data-a="bmv" data-v="${i}" data-k="1" aria-label="Move ${esc(p.n)} down the attack" ${i < s.bo.length - 1 ? '' : 'disabled'}>↓</button></div></li>`; }).join('')}</ul></section>
  ${gr ? `<section class="stackv"><h2>Home ground</h2><select id="homesel" aria-label="Home ground" data-c="home">${E.groundFit(sq).map(g => `<option value="${g}" ${g === s.home ? 'selected' : ''}>${esc(E.GROUNDS[g].n)}: ${esc(E.GROUNDS[g].d.toLowerCase())}</option>`).join('')}</select><p class="sm mute">Best fit for your attack is listed first. Rivals pick their own grounds${what === 'series' ? ', and the matches alternate' : ", and the final is at Lord's"}.</p></section>` : ''}
  <div><button class="pri" data-a="season">Play the ${what}</button></div></div>
  <aside class="side"><div class="onoval" style="border-radius:16px;padding:10px">${ground(sq)}</div>${meters(sq)}${checkList(sq)}</aside></div></div>`;
};

/* ================= season and result ================= */
let RES = null;
function playSeason() {
  if (RES && RES.id === G.id) return RES;
  const r = E.rng(G.sseed), R = G.R, pf = perfect(POOL, R), T = G.seats.map(s => ({name: s.team, sq: sqOf(s), order: s.ord.map(i => POOL.P[i]), seat: s, ...(s.cpu && !s.remote ? {} : {cap: s.cap, home: s.home, plan: {order: s.bo, death: s.death}})}));
  let teams = T; if (MODES[G.mode].solo) teams = [...T, ...E.rivals(legalList().length > 120 ? legalList() : POOL.P, R, ipl(), r, R.comp === 'series' ? (T.length > 1 ? 0 : 1) : Math.max(1, 8 - T.length), R.cpu)].slice(0, R.comp === 'series' ? 2 : 99);
  teams.forEach(t => { t.kpi = t.sq.filter(p => p.k).sort((a, b) => b.FD - a.FD)[0]?.i; if (t.cap == null) t.cap = t.sq.slice().sort((a, b) => b.m - a.m)[0].i; });
  const S = E.season(teams, POOL, r, {games: R.games, pitch: R.pitch, format: R.comp});
  const out = T.map((t, i) => { if (t.seat.cpu) return null; const row = S.tab.find(x => x.t === i), xi = E.rateXI(t.sq).xi, champ = S.champ === i, runner = !champ && (S.runner === i || S.shared); return {i, row, xi, champ, runner, ...E.score(xi, pf.xi, {w: row.w, d: row.d, p: row.p, champ, runner}, G.mode, R)}; });
  return RES = {id: G.id, teams, S, out, pf};
}
function saveRuns(X) {
  X.out.forEach(o => {
    if (!o) return; const s = G.seats[o.i], id = `${G.id}-${o.i}`; if (DB.runs[id] || !DB.people[s.pid]) return;
    const did = `${G.day ? 'd-' + G.day : G.key}-${G.R.stats ? 'on' : 'off'}`, again = runs().some(r => r.pid === s.pid && didOf(r) === did) || !!(G.day && G.day !== today());
    const st = X.S.stats.filter(x => x.t === o.i), bat = st.slice().sort((a, b) => b.r - a.r)[0], bow = st.slice().sort((a, b) => b.w - a.w)[0], hi = st.slice().sort((a, b) => b.hs - a.hs)[0], bb = st.filter(x => x.bb).sort((a, b) => b.bw - a.bw || a.br - b.br)[0];
    store.put('runs', id, {pid: s.pid, mode: G.mode, pool: G.pool, team: s.team, score: o.total, base: o.base, mult: o.mult, parts: [o.strength, o.res, o.title], xi: Math.round(o.xi * 10) / 10, rec: [o.row.w, o.row.l, o.row.d], champ: o.champ, runner: o.runner, comp: X.S.format, sq: s.ord.map(i => POOL.P[i].n), nat: new Set(sqOf(s).map(p => p.c)).size, topB: [POOL.P[bat.p].n, bat.r], topW: [POOL.P[bow.p].n, bow.w], hi: [POOL.P[hi.p].n, hi.hs], bbf: [POOL.P[bb.p].n, bb.bw, bb.br], preset: PRE.some(p => p[0] === G.preset) ? G.preset : 'Custom', teams: G.seats.length, at: new Date().toISOString(), day: G.day || today(), stats: G.R.stats, did, again, ev: EV, c: {key: G.key, slot: s.slot, seats: MODES[G.mode].solo ? [s.team] : G.seats.map(x => x.team), R: G.R, ...(G.day ? {day: G.day} : {})}, ...(G.ch ? {ch: G.ch} : {})});
  });
}
const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
VIEWS.result = async () => {
  if (!G || G.phase !== 'done') return go(G ? 'lineup' : 'play');
  POOL = await pool(G.pool); const X = playSeason(), hs = X.out.filter(Boolean), o = hs[Math.min(UI.tab || 0, hs.length - 1)], S = X.S, me = o.i, nm = i => esc(X.teams[i].name), F = POOL.fmt, fin = S.matches[S.matches.length - 1], ser = S.format === 'series';
  const st = S.stats.filter(x => x.t === me), P = i => POOL.P[i], rid = `${G.id}-${o.i}`;
  const mine = DB.runs[rid], did = mine && didOf(mine), same = mine ? bestOf(runs().filter(r => didOf(r) === did)) : [], mode = board(G.mode, G.pool, G.R.stats, G.day), rk = mode.filter(r => r.score > o.total).length + 1;
  const head = ser ? `Series ${o.champ ? 'won' : S.shared ? 'drawn' : 'lost'} ${o.row.w}–${o.row.l}` : o.champ ? 'Champions' : o.runner ? 'Beaten finalists' : `Finished ${NTH[S.tab.findIndex(x => x.t === me) + 1]}`;
  const all = S.stats, top = f => all.slice().sort(f)[0], who = x => `<b>${esc(P(x.p).n)}</b> <span class="mute">${nm(x.t)}</span>`;
  const mvp = top((a, b) => (b.r + 22 * b.w + 12 * b.pm) - (a.r + 22 * a.w + 12 * a.pm)), tr = top((a, b) => b.r - a.r), tw = top((a, b) => b.w - a.w), th = top((a, b) => b.hs - a.hs), tb = all.filter(x => x.bb).sort((a, b) => b.bw - a.bw || a.br - b.br)[0];
  const hon = [['Player of the ' + (ser ? 'series' : 'season'), mvp, `${mvp.r} runs, ${mvp.w} wkts`], ['Most runs', tr, tr.r], ['Most wickets', tw, tw.w], ['Highest score', th, `${th.hs} v ${nm(th.hv)}`], ['Best bowling', tb, `${tb.bw}/${tb.br} v ${nm(tb.bv)}`]];
  if (mine && recipe(mine)) prepShare(rid);
  view.innerHTML = `<section class="grass"><div class="wrap scoreb"><div class="board"><div class="big" id="cnt">${o.total}</div><b>${esc(X.teams[me].name)}</b></div><div class="stackv"><h1>${head}${ser ? '' : `. Won ${o.row.w}, lost ${o.row.l}${o.row.d ? `, drew ${o.row.d}` : ''}`}</h1>
    ${[['XI strength', o.strength, 600], ['Results', o.res, 320], ['Trophy', o.title, 80]].map(([k, v, m]) => `<div class="part"><span>${k}</span><div><i style="width:${v / m * 100}%"></i></div><b>${v} / ${m}</b></div>`).join('')}<p>${o.mult !== 1 ? `${o.base} × ${o.mult.toFixed(2)} for the rules (${o.why.map(w => w[0].toLowerCase()).join(', ')}). ` : ''}${mine?.again ? 'You have played this draft before, so this counts on its own table only.' : `Number ${rk} of ${Math.max(rk, mode.length)} on the ${MODES[G.mode].name.toLowerCase()} table for ${E.POOLS[G.pool].short}, stats ${G.R.stats ? 'on' : 'off'}${G.day ? ', ' + niceDay(G.day) : ''}.`}</p>
    ${G.ch ? `<p class="verdict">${o.total > G.ch.score ? `Challenge won: ${o.total - G.ch.score} better than` : o.total === G.ch.score ? 'Level with' : `Challenge lost: ${G.ch.score - o.total} short of`} ${esc(DB.people[G.ch.pid]?.name || 'the record')}'s ${G.ch.score}.</p>` : ''}<div class="row">${mine && recipe(mine) ? `<button class="onG" data-a="share" data-v="${esc(rid)}">Copy for group chat</button><button class="lineG" data-a="chal" data-v="${esc(rid)}">${G.ch ? 'Try again' : 'Replay this draft'}</button>` : ''}<button class="lineG" data-a="again">${G.mode === 'daily' ? 'Today\'s draft' : 'New draft'}</button><a class="btn lineG" style="text-decoration:none" href="#tables-${G.mode}" data-a="totable">See the table</a></div>${BOARD ? '<p class="savenote sm"></p>' : ''}</div></div></section>
  ${hs.length > 1 ? `<div class="wrap" style="padding-top:18px"><div class="seg">${hs.map((x, i) => `<button data-a="tab" data-v="${i}" aria-pressed="${x === o}">${esc(X.teams[x.i].name)}: ${x.total}</button>`).join('')}</div></div>` : ''}
  ${same.length > 1 || G.ch ? `<div class="wrap sec stackv" style="padding-bottom:0"><h2>Everyone who played this draft</h2><div>${same.map(rankRow).join('')}</div></div>` : ''}
  <div class="wrap sec two"><section class="stackv"><h2>${ser ? 'Series result' : 'Final table'}</h2><div class="scroll"><table><thead><tr><th>Team</th><th>P</th><th>W</th><th>L</th>${F === 'test' ? '<th>D</th>' : '<th>NRR</th>'}<th>Pts</th></tr></thead><tbody>${S.tab.map(t => `<tr class="${t.t === me ? 'me' : ''}"><td>${nm(t.t)}${S.homes[t.t] >= 0 ? ` <span class="mute sm">${esc(E.GROUNDS[S.homes[t.t]].n)}</span>` : ''}</td><td>${t.p}</td><td>${t.w}</td><td>${t.l}</td>${F === 'test' ? `<td>${t.d}</td>` : `<td>${t.nrr >= .005 ? '+' : t.nrr <= -.005 ? '−' : ''}${Math.abs(t.nrr).toFixed(2)}</td>`}<td>${t.pts}</td></tr>`).join('')}</tbody></table></div>
    <h2>${ser ? 'Series' : 'Season'} honours</h2><div>${hon.map(([k, x, v]) => `<div class="rk hon"><span><span class="sm mute">${k}</span><br>${who(x)}</span><span class="num">${v}</span></div>`).join('')}</div></section>
  <section class="stackv"><h2>${ser ? 'The last match' : 'The final'}</h2>${finalBox(fin, X)}</section></div>
  <section class="alt"><div class="wrap sec two"><div class="stackv"><h2>Your batting</h2><div class="scroll"><table><thead><tr><th>Player</th><th>Runs</th><th>Avg</th>${F === 'test' ? '' : '<th>SR</th>'}<th>100</th><th>50</th><th>HS</th></tr></thead><tbody>${st.filter(x => x.b).sort((a, b) => b.r - a.r).slice(0, 9).map(x => `<tr><td>${esc(P(x.p).n)}</td><td>${x.r}</td><td>${(x.r / Math.max(1, x.o)).toFixed(1)}</td>${F === 'test' ? '' : `<td>${Math.round(x.r / x.b * 100)}</td>`}<td>${x.c}</td><td>${x.f}</td><td>${x.hs}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="stackv"><h2>Your bowling</h2><div class="scroll"><table><thead><tr><th>Player</th><th>Wkts</th><th>Avg</th><th>Econ</th><th>5w</th><th>Best</th></tr></thead><tbody>${st.filter(x => x.bb).sort((a, b) => b.w - a.w).slice(0, 8).map(x => `<tr><td>${esc(P(x.p).n)}</td><td>${x.w}</td><td>${x.w ? (x.rc / x.w).toFixed(1) : 'n/a'}</td><td>${(x.rc / x.bb * 6).toFixed(2)}</td><td>${x.fw}</td><td>${x.bw}/${x.br}</td></tr>`).join('')}</tbody></table></div></div></div></section>
  <div class="wrap sec two"><section><h2>Your matches</h2><p class="sm mute">Open any match for the full scorecard.</p>${S.matches.map((m, i) => [m, i]).filter(([m]) => m.a === me || m.b === me).map(([m, i]) => { const w = m.win < 0 ? 'Drew with' : (m.win ? m.b : m.a) === me ? 'Beat' : 'Lost to', op = m.a === me ? m.b : m.a; return `<details data-m="${i}"><summary><b>${w} ${nm(op)}</b> <span class="mute">${m.win < 0 ? '' : esc(m.how) + ', '}${esc(m.label.toLowerCase())}${m.venue >= 0 ? ', ' + esc(E.GROUNDS[m.venue].n) : ''}</span></summary><div class="card"></div></details>`; }).join('')}</section>
  <section class="stackv"><h2>The perfect XI</h2><p>The best team this pool allowed rates ${X.pf.xi.toFixed(1)}. Yours rates ${o.xi.toFixed(1)}.</p><div class="onoval" style="border-radius:16px;padding:10px">${ground(X.pf.sq)}</div><details><summary><b>Every squad</b></summary>${X.teams.map(t => `<p style="margin-bottom:10px"><b>${esc(t.name)}</b> <span class="mute">${E.rateXI(t.sq).xi.toFixed(1)}</span><br>${t.order.map(p => esc(p.n)).join(', ')}</p>`).join('')}</details><p class="savenote sm mute">${saveNote()}</p></section></div>`;
  if (!UI.counted && !matchMedia('(prefers-reduced-motion:reduce)').matches) { UI.counted = 1; const e = $('#cnt'), t0 = performance.now(); const f = t => { const k = Math.min(1, (t - t0) / 1100); e.textContent = Math.round(o.total * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => e.textContent = o.total, 1300); }
  drawWorm();
};
const ovs = b => Math.floor(b / 6) + (b % 6 ? '.' + b % 6 : '');
const innLab = (x, X, m) => { const t = X.teams[x.t ? m.b : m.a].name; return `${esc(t)} <b>${x.runs}${x.wk < 10 ? '/' + x.wk : ''}${x.dec && POOL.fmt === 'test' ? ' dec' : ''}</b> <span class="mute">(${ovs(x.balls)} ov${x.fo ? ', following on' : ''})</span>`; };
const PIT = {balanced: 'Balanced pitch', batting: 'Flat pitch', seam: 'Green pitch', turn: 'Turning pitch'};
const where = m => m.venue >= 0 ? `${E.GROUNDS[m.venue].n}: ${E.GROUNDS[m.venue].d.toLowerCase()}` : PIT[m.pitch];
/* close of play, day by day, from the match clock */
function stumps(m, X) {
  const o = []; let end = 0; m.inn.forEach(x => { end = x.c0 + x.balls; });
  for (let d = 1; d <= 5 && d * 540 < end; d++) { const B = d * 540, i = m.inn.findIndex(x => B >= x.c0 && B < x.c0 + x.balls); if (i < 0) continue; const x = m.inn[i], w = x.worm[Math.floor((B - x.c0) / 6) - 1] || [0, 0]; o.push(`Day ${d}: ${esc(X.teams[x.t ? m.b : m.a].name)} ${w[0]}/${w[1]}${i > 1 ? ' (second innings)' : ''}`); }
  return o.length ? `<p class="sm"><b>Close of play.</b> ${o.join('. ')}.</p>` : '';
}
function stars(m, X) {
  const lim = POOL.fmt !== 'test', o = [];
  m.inn.forEach(x => { x.bat.forEach(b => { if (b.r >= (lim ? 50 : 100)) { const k = x.marks.find(q => q[1] === b.p && q[2] === (lim ? 50 : 100)); o.push([b.r * (lim ? 1 : .8), `${esc(POOL.P[b.p].n)} ${b.r}${b.out ? '' : '*'} (${b.b})${k ? `, ${lim ? 'fifty' : 'hundred'} off ${k[3]} balls` : ''}`]); } }); x.bowl.forEach(b => { if (b.w >= (lim ? 3 : 5)) o.push([b.w * 24 - b.r * .2, `${esc(POOL.P[b.p].n)} ${b.w}/${b.r}`]); }); });
  return o.length ? `<p class="sm"><b>Star turns.</b> ${o.sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1]).join('. ')}.</p>` : '';
}
function finalBox(m, X) { return `<p>${m.win < 0 ? '<b>Match drawn.</b>' : `<b>${esc(X.teams[m.win ? m.b : m.a].name)}</b> won ${esc(m.how)}.`} ${esc(where(m))}.${m.mom ? ` Player of the match: ${esc(POOL.P[m.mom.p].n)}.` : ''}</p><div class="panel"><svg id="worm" height="230" style="width:100%;display:block" role="img" aria-label="Runs by over in this match"></svg><button class="tiny" data-a="replay">Replay</button></div><div>${m.inn.map(x => `<p>${innLab(x, X, m)}</p>`).join('')}</div>${stars(m, X)}${POOL.fmt === 'test' ? stumps(m, X) : ''}`; }
let wormT = 0;
function drawWorm(anim) {
  const sv = $('#worm'); if (!sv || !RES) return; const m = RES.S.matches[RES.S.matches.length - 1], w = sv.clientWidth || 400, h = 230, C = ['var(--red)', 'var(--good)'], pad = 34;
  const mx = Math.max(...m.inn.map(x => x.runs), 50) * 1.08, mo = Math.max(...m.inn.map(x => x.worm.length)), xs = i => pad + i / mo * (w - pad - 112), ys = r => h - 24 - r / mx * (h - 42), id = ++wormT;
  const st = mx > 400 ? 200 : mx > 160 ? 100 : 50; let grid = ''; for (let g = 0; g <= mx; g += st) grid += `<path d="M${pad} ${ys(g)}H${w - 108}" stroke="var(--line)"/><text x="${pad - 6}" y="${ys(g) + 4}" text-anchor="end" font-size="13" fill="var(--mute)">${g}</text>`;
  const used = []; const lines = m.inn.map((x, k) => { const p = x.worm.map((q, i) => `${xs(i + 1).toFixed(1)} ${ys(q[0]).toFixed(1)}`), c = C[x.t], wk = x.worm.map((q, i) => { const n = q[1] - (i ? x.worm[i - 1][1] : 0); return n > 0 ? `<circle cx="${xs(i + 1).toFixed(1)}" cy="${ys(q[0]).toFixed(1)}" r="3.500" fill="${c}"/>` : ''; }).join(''); let ly = ys(x.runs) + 5; while (used.some(u => Math.abs(u - ly) < 15)) ly += 15; used.push(ly); return `<g><path d="M${pad} ${ys(0)}L${p.join('L')}" fill="none" stroke="${c}" stroke-width="2.500" stroke-linejoin="round" ${k > 1 ? 'stroke-dasharray="5 4"' : ''}/>${wk}<text x="${Math.min(w - 104, xs(x.worm.length) + 7)}" y="${Math.min(h - 6, ly)}" font-size="14" font-weight="700" fill="${c}">${esc(RES.teams[x.t ? m.b : m.a].name.split(' ')[0].slice(0, 11))} ${x.runs}</text></g>`; }).join('');
  sv.setAttribute('viewBox', `0 0 ${w} ${h}`); sv.innerHTML = `<defs><clipPath id="wc"><rect x="0" y="0" height="${h}" width="${anim ? 0 : w}"/></clipPath></defs>${grid}<text x="${pad}" y="${h - 4}" font-size="13" fill="var(--mute)">Overs, dots mark wickets</text><g clip-path="url(#wc)">${lines}</g>`;
  if (anim) { const r = sv.querySelector('rect'), t0 = performance.now(); const f = t => { if (id !== wormT) return; const k = Math.min(1, (t - t0) / 5000); r.setAttribute('width', w * k); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
}
if (window.ResizeObserver) { const wro = new ResizeObserver(() => drawWorm()); wro.observe(view); } else addEventListener('resize', () => drawWorm());
function scorecard(m) {
  const X = RES, lim = POOL.fmt !== 'test', Tm = t => X.teams[t ? m.b : m.a], nm = (t, i) => esc(POOL.P[i].n) + (Tm(t).cap === i ? ' (c)' : '') + (Tm(t).kpi === i ? ' †' : '');
  return `<div style="padding-bottom:16px"><p class="sm mute">${esc(m.label)}. ${esc(where(m))}. ${esc(Tm(m.toss[0]).name)} won the toss and chose to ${m.toss[1] ? 'bat' : 'field'}.${m.lost >= 30 ? ` ${Math.round(m.lost / 6)} overs lost to the weather.` : ''}</p>${m.inn.map(x => {
    const dnb = Tm(x.t).order.filter(p => !x.bat.some(b => b.p === p.i)), e = x.exb;
    return `<h3 style="margin:14px 0 2px">${innLab(x, X, m)}</h3><div class="scroll"><table><thead><tr><th>Batting</th><th class="l"></th><th>R</th><th>B</th><th>4s</th><th>6s</th>${lim ? '<th>SR</th>' : ''}</tr></thead><tbody>${x.bat.map(b => `<tr><td>${nm(x.t, b.p)}</td><td class="l sm mute">${esc(b.out || 'not out')}</td><td><b>${b.r}</b></td><td>${b.b}</td><td>${b.f}</td><td>${b.s}</td>${lim ? `<td>${b.b ? Math.round(b.r / b.b * 100) : 0}</td>` : ''}</tr>`).join('')}
      <tr><td>Extras</td><td class="l sm mute">b ${e[0]}, lb ${e[1]}, w ${e[2]}, nb ${e[3]}</td><td>${x.ex}</td><td colspan="${lim ? 4 : 3}"></td></tr><tr><td><b>Total</b></td><td class="l sm mute">${x.wk === 10 ? 'all out' : x.wk + ' wkt' + (x.wk === 1 ? '' : 's') + (x.dec ? ' dec' : '')}, ${ovs(x.balls)} overs, ${(x.runs / Math.max(1, x.balls) * 6).toFixed(2)} an over</td><td><b>${x.runs}</b></td><td colspan="${lim ? 4 : 3}"></td></tr></tbody></table></div>
      ${dnb.length ? `<p class="sm"><b>Did not bat.</b> ${dnb.map(p => nm(x.t, p.i)).join(', ')}</p>` : ''}${x.fall.length ? `<p class="sm"><b>Fall of wickets.</b> ${x.fall.map((f, i) => `${i + 1}-${f[0]} (${esc(surname(POOL.P[f[1]].n))}, ${ovs(f[2])})`).join(', ')}</p>` : ''}
      <div class="scroll"><table><thead><tr><th>Bowling</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead><tbody>${x.bowl.map(b => `<tr><td>${nm(1 - x.t, b.p)}</td><td>${ovs(b.b)}</td><td>${b.m}</td><td>${b.r}</td><td><b>${b.w}</b></td><td>${(b.r / b.b * 6).toFixed(2)}</td></tr>`).join('')}</tbody></table></div>`; }).join('')}
    <p class="sm" style="margin-top:10px"><b>Result.</b> ${m.win < 0 ? 'Match drawn' : `${esc(Tm(m.win).name)} won ${esc(m.how)}`}.${m.mom ? ` Player of the match: ${esc(POOL.P[m.mom.p].n)}.` : ''}</p>${lim ? '' : stumps(m, X)}</div>`;
}

/* ================= tables ================= */
function rankRow(r, i, full) {
  const p = DB.people[r.pid], n = new Set(runs().filter(x => didOf(x) === didOf(r)).map(x => x.pid)).size;
  return `<div class="rkw"><button class="rk" data-a="run" data-v="${esc(r.id)}"><span class="num">${i + 1}</span><span><b>${esc(p.name)}</b> <span class="mute">${esc(r.team)}</span><br><span class="sm mute">${full === true ? `${MODES[r.mode]?.name || ''}, stats ${statsOn(r) ? 'on' : 'off'}, ` : ''}${E.POOLS[r.pool]?.short || ''}, won ${+r.rec?.[0]} lost ${+r.rec?.[1]}${r.rec?.[2] ? ` drew ${+r.rec[2]}` : ''}${r.champ ? ', champions' : ''}${r.preset && r.preset !== 'Standard' ? `, ${esc(r.preset.toLowerCase())}` : ''}, ${niceDay(r.at)}${n > 1 ? `, ${n} people have played it` : ''}${r.ev === EV ? '' : ', earlier rules'}</span></span><span class="num">${+r.score}</span></button>${recipe(r) ? `<button class="tiny" data-a="chal" data-v="${esc(r.id)}">Challenge</button>` : ''}</div>`;
}
const TCOL = {daily: '#b3122b', spin: '#e08a00', snake: '#2f7f3c', auction: '#1f6fd0', cap: '#6b3fa0', cards: '#00857c', blind: '#7a8a80'};
VIEWS.tables = async () => {
  const t = location.hash.split('-')[1] || 'daily', st = t === 'blind' || ls.get('stats', true), all = runs().filter(official), every = UI.every, ms = Object.keys(MODES);
  const recent = all.filter(r => r.mode === t && statsOn(r) === st).sort((a, b) => a.at < b.at ? 1 : -1)[0], pf = t === 'all' ? UI.tp || 'all' : t === 'daily' ? 'all' : UI.tb?.[t] || recent?.pool || 'test';
  let body = '';
  const l0 = all.filter(r => statsOn(r) === st && (pf === 'all' || r.pool === pf));
  if (t === 'scores') {
    const l = runs().sort((x, y) => y.score - x.score), show = (UI.every ? l : bestOf(l)).slice(0, 200);
    body = `<p class="mute">Every score from every draft type, format and stats setting in one list. All of them are on the same 1,000-point scale.</p><div class="row">${seg('every', [[false, 'Best per person'], [true, 'Every score']], !!UI.every, 'tevery')}</div><div>${show.map((x, i) => rankRow(x, i, true)).join('')}</div>`;
    if (!l.length) body = '';
  } else if (t === 'career') {
    const rows = people().map(p => ({p, s: stats(p.id)})).filter(x => x.s.l.length).map(x => ({...x, rt: x.s.rt})).sort((x, y) => y.s.rated - x.s.rated || (x.s.rated ? y.rt - x.rt : y.s.l.length - x.s.l.length) || y.s.avg - x.s.avg), mx = 100, nr = rows.filter(x => x.s.rated).length;
    body = `<p class="mute">Every draft ever played counts here: every type, format and stats setting, repeats and challenges included. Each score is compared with par, the average score for that exact kind of draft: same type, format, stats setting and daily twist. The rating runs from 0 to 100, and 50 means you score exactly par, so easy and hard drafts are comparable. It is given after ${RATED} drafts.</p><div>${rows.map((x, i) => (i === nr && nr < rows.length ? `<p class="sm mute" style="margin:14px 0 4px">Not rated yet: fewer than ${RATED} drafts</p>` : '') + (`<button class="rk" data-a="person" data-v="${x.p.id}"><span class="num">${x.s.rated ? i + 1 : "–"}</span><span><b>${esc(x.p.name)}</b> <span class="mute">${x.s.l.length} draft${x.s.l.length === 1 ? '' : 's'}, average ${x.s.avg}, best ${x.s.best}, ${x.s.win}% of matches won, ${x.s.titles} title${x.s.titles === 1 ? '' : 's'}</span><span class="stackbar"><i style="width:${x.s.rated ? x.s.r100 : x.s.l.length / RATED * 100}%;background:${x.s.rated ? 'var(--redbg)' : 'var(--mute)'}"></i></span></span><span class="num">${x.s.rated ? x.s.r100 : `<span class="sm mute" style="font-weight:400">${x.s.l.length} of ${RATED}</span>`}</span></button>`)).join('')}</div>`;
    if (!rows.length) body = '';
  } else if (t === 'all') {
    const tot = people().map(p => { const b = ms.map(m => [m, Math.max(0, ...l0.filter(r => r.pid === p.id && r.mode === m).map(r => r.score))]); return {p, b, n: b.filter(x => x[1]).length, s: b.reduce((a, x) => a + x[1], 0)}; }).filter(x => x.s).sort((a, b) => b.s - a.s), mx = tot[0]?.s || 1;
    body = `<p class="mute">Your best score in each draft type, added together. Playing more types is the way up.</p>${tot.length ? `<div>${tot.map((x, i) => `<button class="rk" data-a="person" data-v="${x.p.id}"><span class="num">${i + 1}</span><span><b>${esc(x.p.name)}</b> <span class="mute">played ${x.n} of the ${st ? 7 : 6} draft types</span><span class="stackbar">${x.b.filter(y => y[1]).map(([m, v]) => `<i title="${MODES[m].name}: ${v}" style="width:${v / mx * 100}%;background:${TCOL[m]}"></i>`).join('')}</span></span><span class="num">${fmt(x.s)}</span></button>`).join('')}</div><div class="row sm">${ms.map(m => `<span class="row" style="gap:5px"><span class="dot" style="width:12px;height:12px;background:${TCOL[m]}"></span>${MODES[m].name}</span>`).join('')}</div>` : ''}`;
    if (!tot.length) body = '';
  } else {
    let l = l0.filter(r => r.mode === t); if (t === 'daily' && !UI.allDays) l = l.filter(r => r.day === today());
    const show = every || (t === 'daily' && UI.allDays) ? l.sort((a, b) => b.score - a.score).slice(0, 100) : bestOf(l);
    body = `<div class="row">${t === 'daily' ? seg('days', [[false, 'Today'], [true, 'All days']], !!UI.allDays, 'tdays') : seg('every', [[false, 'Best per person'], [true, 'Every score']], !!every, 'tevery')}</div>${show.length ? `<div>${show.map(rankRow).join('')}</div>` : ''}`;
    if (!show.length) body += `<div class="empty"><span style="width:64px">${MODES[t].art}</span><h3>No scores here yet</h3><button class="pri" data-a="mode" data-v="${t}">Play ${MODES[t].name.toLowerCase()}</button></div>`;
  }
  const dayRec = t === 'daily' && !UI.allDays, allR = t === 'daily' ? runs().filter(r => r.mode === 'daily' && (UI.allDays || r.day === today())) : runs();   /* on the daily tab the records are that day's draft only */
  const rec = [['Highest score', allR.slice().sort((a, b) => b.score - a.score)[0], r => r.score], ['Strongest XI', allR.slice().sort((a, b) => b.xi - a.xi)[0], r => r.xi], ['Most runs in a season', allR.slice().sort((a, b) => b.topB?.[1] - a.topB?.[1])[0], r => r.topB[1], r => r.topB[0] + ' for '], ['Most wickets in a season', allR.slice().sort((a, b) => b.topW?.[1] - a.topW?.[1])[0], r => r.topW[1], r => r.topW[0] + ' for '], ['Highest innings', allR.filter(r => r.hi).sort((a, b) => b.hi[1] - a.hi[1])[0], r => r.hi[1], r => r.hi[0] + ' for '], ['Best bowling', allR.filter(r => r.bbf).sort((a, b) => b.bbf[1] - a.bbf[1] || a.bbf[2] - b.bbf[2])[0], r => `${+r.bbf[1]}/${+r.bbf[2]}`, r => r.bbf[0] + ' for ']].filter(x => x[1]);
  view.innerHTML = `<section class="grass"><div class="wrap sec stackv"><h1>Score tables</h1><div class="seg"><a class="btn ${t === 'daily' ? 'onG' : 'lineG'}" style="text-decoration:none" href="#tables">Daily draft</a><a class="btn ${t === 'all' ? 'onG' : 'lineG'}" style="text-decoration:none" href="#tables-all">All-round</a><a class="btn ${t === 'scores' ? 'onG' : 'lineG'}" style="text-decoration:none" href="#tables-scores">Every score</a><a class="btn ${t === 'career' ? 'onG' : 'lineG'}" style="text-decoration:none" href="#tables-career">Career</a>${ms.filter(m => m !== 'daily').map(m => `<a class="btn ${t === m ? 'onG' : 'lineG'}" style="text-decoration:none" href="#tables-${m}">${MODES[m].name}</a>`).join('')}</div></div></section>
  <div class="wrap sec two"><section class="stackv"><div class="row sp"><h2>${t === 'all' ? 'All-round table' : t === 'career' ? 'Career table' : t === 'scores' ? 'Every score' : MODES[t]?.name || ''}</h2>${t === 'all' ? `<select id="tpool" aria-label="Player pool" data-c="tpool"><option value="all">All pools</option>${Object.entries(E.POOLS).map(([k, p]) => `<option value="${k}" ${pf === k ? 'selected' : ''}>${p.name}</option>`).join('')}</select>` : ''}</div>
  ${t === 'blind' || t === 'career' || t === 'scores' ? '' : seg('tstats', [[true, 'Stats on'], [false, 'Stats off']], st, 'tstats')}${t === 'all' || t === 'daily' || t === 'career' || t === 'scores' ? '' : seg('tb', Object.entries(E.POOLS).map(([k, p]) => [k, p.name]), pf, 'tb')}${body || `<div class="empty"><h3>The scorebook is empty</h3><p>Finish any draft and it will appear here.</p><button class="pri" data-a="mode" data-v="daily">Play today's draft</button></div>`}</section>
  <section class="stackv"><h2>${dayRec ? "Today's records" : t === 'daily' ? 'Daily draft records' : 'Records'}</h2>${allR.length ? rec.map(([k, r, f, w]) => `<button class="rk" data-a="run" data-v="${esc(r.id)}" style="grid-template-columns:minmax(0,1fr) auto"><span>${k}<br><span class="sm mute">${w ? esc(w(r)) : ''}${esc(DB.people[r.pid].name)}, ${MODES[r.mode].name.toLowerCase()}</span></span><span class="num" style="color:var(--ink)">${typeof f(r) === 'number' ? fmt(f(r)) : esc(f(r))}</span></button>`).join('') : '<p class="mute">Records appear after the first finished draft.</p>'}<h2 style="margin-top:14px">Add a friend's result</h2><p class="sm mute">Opening a result link adds it here. You can also paste the message.</p><form class="row" data-f="paste"><input id="pcode" aria-label="Result message or link" placeholder="Paste their message" autocomplete="off"><button>Add</button></form><p class="savenote sm mute">${saveNote()}</p></section></div>`;
};

/* ================= people ================= */
const BADGE = [['First cap', l => l.length >= 1], ['Champion', l => l.some(r => r.champ)], ['Unbeaten', l => l.some(r => r.rec[1] === 0)], ['700 club', l => l.some(r => r.score >= 700)], ['850 club', l => l.some(r => r.score >= 850)], ['Seven ways', l => new Set(l.map(r => r.mode)).size === 7], ['Every pool', l => new Set(l.map(r => r.pool)).size === 7], ['United nations', l => l.some(r => r.nat >= 9)], ['Three in a row', l => { const s = l.slice().sort((a, b) => a.at < b.at ? -1 : 1); return s.some((r, i) => i > 1 && r.champ && s[i - 1].champ && s[i - 2].champ); }], ['Second sight', l => l.some(r => r.mode === 'blind' && r.score >= 650)], ['Wooden spoon', l => l.some(r => r.rec[0] <= 1)], ['Regular', l => l.length >= 25], ['Giant killer', l => l.some(r => r.ch && r.ch.pid !== r.pid && r.score > r.ch.score)], ['From memory', l => l.some(r => r.stats === false && r.score >= 600)]];
/* Par: the average score for one exact kind of draft (type, format, stats setting, twist or not), pulled towards the overall average while few have played it.
   A score's worth is how far it finished above or below par, which makes every draft comparable with every other. */
let parC = null;
const kindOf = r => [r.mode, r.pool, statsOn(r) ? 1 : 0, r.mode === 'daily' && r.day >= TW0 ? 1 : 0].join('|');
function parCtx() {
  const all = runs(), sig = all.length + '/' + all.reduce((s, r) => s + r.score, 0); if (parC && parC.sig === sig) return parC;
  const g = all.length ? all.reduce((s, r) => s + r.score, 0) / all.length : 0, by = {}; all.forEach(r => { const k = kindOf(r); (by[k] = by[k] || []).push(r.score); });
  const par = {}; for (const k in by) par[k] = (by[k].reduce((s, x) => s + x, 0) + 3 * g) / (by[k].length + 3);
  /* what results an XI of a given strength usually gets: a straight line through every draft on the books */
  const pts = all.filter(r => r.parts && r.parts.length === 3).map(r => [r.parts[0], r.parts[1] + r.parts[2]]), n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / (n || 1), my = pts.reduce((s, p) => s + p[1], 0) / (n || 1), sxx = pts.reduce((s, p) => s + (p[0] - mx) * (p[0] - mx), 0), sl = n >= 8 && sxx > 0 ? Math.max(0, pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx) : 0;
  const xs = all.filter(r => r.xi), gx = xs.length ? xs.reduce((s, r) => s + r.xi, 0) / xs.length : 0;
  return parC = {sig, g, par, gx, exp: st => my + sl * (st - mx), vs: r => r.score - par[kindOf(r)]};
}
const RATED = 10;   /* drafts needed before a rating is shown: fewer than that and one good day decides it */
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n));
const stats = id => {
  const l = runs().filter(r => r.pid === id).sort((x, y) => String(x.at).localeCompare(String(y.at))), c = {}; l.forEach(r => (r.sq || []).forEach(n => c[n] = (c[n] || 0) + 1));
  const sum = f => l.reduce((a, r) => a + (f(r) || 0), 0), w = sum(r => r.rec[0]), lo = sum(r => r.rec[1]), d = sum(r => r.rec[2]), p = w + lo + d, picks = Object.entries(c).sort((a, b) => b[1] - a[1]), f = picks[0];
  const xs = l.filter(r => r.xi), hi = l.filter(r => r.hi).sort((x, y) => y.hi[1] - x.hi[1])[0], bb = l.filter(r => r.bbf).sort((x, y) => y.bbf[1] - x.bbf[1] || x.bbf[2] - y.bbf[2])[0], ch = l.filter(r => r.ch && r.ch.pid !== id);
  const modes = Object.keys(MODES).map(m => [m, l.filter(r => r.mode === m)]).filter(x => x[1].length).map(([m, q]) => [MODES[m].name, Math.max(...q.map(r => r.score)), q.length]).sort((x, y) => y[1] - x[1]);
  const pools = Object.keys(E.POOLS).map(k => [k, l.filter(r => r.pool === k)]).filter(x => x[1].length).map(([k, q]) => [E.POOLS[k].short, Math.round(q.reduce((s, r) => s + r.score, 0) / q.length), q.length]).sort((x, y) => y[1] - x[1]);
  const C = parCtx(), vs = l.map(C.vs), mean = q => q.length ? q.reduce((s, x) => s + x, 0) / q.length : 0, sc = l.map(r => r.score).sort((x, y) => x - y), tc = l.filter(r => r.parts && r.parts.length === 3);
  const rt0 = mean(vs) * l.length / (l.length + 3);
  return {rated: l.length >= RATED, rt: rt0, r100: l.length ? Math.max(0, Math.min(100, Math.round(50 + 50 * Math.tanh(rt0 / 150)))) : 0, vsPar: Math.round(mean(vs)), tact: Math.round(mean(tc.map(r => r.parts[1] + r.parts[2] - C.exp(r.parts[0])))), med: sc.length ? sc[sc.length >> 1] : 0, vsOn: l.some(statsOn) ? Math.round(mean(l.filter(statsOn).map(C.vs))) : null, vsOff: l.some(r => !statsOn(r)) ? Math.round(mean(l.filter(r => !statsOn(r)).map(C.vs))) : null, l, w, lo, d, beat: ch.filter(r => r.score > r.ch.score).length, lost: ch.filter(r => r.score < r.ch.score).length, best: Math.max(0, ...l.map(r => r.score)), avg: l.length ? Math.round(sum(r => r.score) / l.length) : 0, titles: l.filter(r => r.champ).length, finals: l.filter(r => (r.champ || r.runner) && r.comp !== 'series').length,
    win: p ? Math.round(w / p * 100) : 0, fav: f && f[1] > 1 ? f : null, picks: picks.filter(x => x[1] > 1).slice(0, 3), xi: xs.length ? (xs.reduce((s, r) => s + r.xi, 0) / xs.length).toFixed(1) : '', off: Math.max(0, ...l.filter(r => !statsOn(r)).map(r => r.score)), last: l.slice(-5).map(r => r.score).reverse(), hi, bb, modes, pools, bad: BADGE.filter(b => l.length && b[1](l)).map(b => b[0])};
};
VIEWS.people = async () => {
  const pp = people(), rank = pp.map(p => [p.id, stats(p.id)]).filter(x => x[1].rated).sort((x, y) => y[1].rt - x[1].rt || y[1].avg - x[1].avg).map(x => x[0]);
  view.innerHTML = `<section class="grass"><div class="wrap sec stackv"><h1>People</h1><p class="lead">Everyone who drafts here, with their results and badges. A name stays with the phone that first used it.</p></div></section>
  <div class="wrap sec">${pp.length ? `<div class="ppl">${pp.map(p => { const s = stats(p.id); return `<article class="panel stackv"><div class="row"><span style="width:54px">${shirt(/^#[0-9a-f]{6}$/i.test(p.col) ? p.col : '#4b5d53', esc(String(p.name)[0]?.toUpperCase() || ''))}</span><div><h2>${esc(p.name)}</h2><span class="sm mute">${p.ext ? 'Plays on another phone' : 'Plays on this phone'}</span></div></div><div class="facts">${[['Drafts', s.l.length], ['Rating', s.rated ? s.r100 : '–'], ['Best score', s.best], ['Average score', s.avg]].map(([k, v]) => `<div><b class="num">${v}</b><span>${k}</span></div>`).join('')}</div>${s.l.length ? `<dl class="pstat">${[
      ['Matches', `Won ${s.w}, lost ${s.lo}${s.d ? `, drew ${s.d}` : ''} (${s.win}% won)`],
      s.rated ? ['Rank', `${ordn(rank.indexOf(p.id) + 1)} of ${rank.length} on rating`] : ['Rating', `Shown after ${RATED} drafts. ${RATED - s.l.length} to go`],
      ['Against par', `${signed(s.vsPar)} points a draft`],
      s.finals ? ['Finals', `${s.titles} won of ${s.finals} reached`] : 0,
      s.xi ? ['Average XI rating', s.xi] : 0,
      ['Best by draft', s.modes.map(m => `${esc(m[0])} ${m[1]}`).join(', ')],
      ['Average by format', s.pools.map(m => `${esc(m[0])} ${m[1]}`).join(', ')],
      s.off ? ['Best with stats off', s.off] : 0,
      s.last.length > 1 ? ['Latest scores', s.last.join(', ')] : 0,
      s.picks.length ? ['Most picked', s.picks.map(x => `${esc(x[0])} (${x[1]})`).join(', ')] : 0,
      s.hi ? ['Biggest innings', `${esc(s.hi.hi[0])} ${s.hi.hi[1]}`] : 0,
      s.bb ? ['Best bowling', `${esc(s.bb.bbf[0])} ${s.bb.bbf[1]}/${s.bb.bbf[2]}`] : 0,
      s.beat + s.lost ? ['Challenges', `Won ${s.beat}, lost ${s.lost}`] : 0].filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}<div class="bdg">${s.bad.map(b => `<span>${b}</span>`).join('')}</div><div class="row"><button class="tiny" data-a="person" data-v="${p.id}">Full profile</button>${p.ext ? '' : `<button class="tiny ghost" data-a="edit" data-v="${p.id}">Edit</button>`}</div></article>`; }).join('')}</div>` : '<div class="empty"><h3>Nobody here yet</h3><p>Scores appear here once people have played.</p></div>'}<p class="savenote sm mute" style="margin-top:20px">${saveNote()}</p></div>`;
};

/* ================= dialogs ================= */
const open = h => { dlg.innerHTML = `<div class="dl">${h}</div>`; dlg.showModal(); };
const close = '<button data-a="close">Close</button>';
const avgOf = t => t[2] ? (t[0] / t[2]).toFixed(1) : 'n/a', srOf = t => t[1] ? Math.round(t[0] / t[1] * 100) : 'n/a', ecOf = t => t[1] ? (t[0] / t[1] * 6).toFixed(2) : 'n/a';
const ordn = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/* where a player stands among everyone in the pool */
function ranks(p) {
  const lim = POOL.fmt !== 'test', o = [], inn = x => x.avg ? x.r / x.avg : 0, rk = (f, v, hi) => { const q = POOL.P.filter(f); return [q.filter(x => hi ? v(x) > v(p) : v(x) < v(p)).length + 1, q.length]; };
  if (inn(p) >= 20) { const [x, n] = rk(q => inn(q) >= 20, q => q.avg, 1); o.push(`batting average ${ordn(x)} of ${n}`); if (lim && p.sr) o.push(`strike rate ${ordn(rk(q => inn(q) >= 20 && q.sr, q => q.sr, 1)[0])}`); }
  if (p.w >= 30) { const [x, n] = rk(q => q.w >= 30, q => q.bavg, 0); o.push(`bowling average ${ordn(x)} of ${n}`); if (lim && p.ec) o.push(`economy ${ordn(rk(q => q.w >= 30 && q.ec, q => q.ec, 0)[0])}`); }
  return o.length ? `<p class="sm"><b>In this pool.</b> ${cap1(o.join(', '))}.</p>` : '';
}
/* splits from ball-by-ball data: these are what the match simulation uses for match-ups */
function deep(p) {
  const s = p.sp; if (!s) return '';
  const lim = POOL.fmt !== 'test', o = [], row = (k, v) => `<span>${k}</span><b>${v}</b>`, PH = ['Powerplay', 'Middle overs', 'Death overs'], kv = (h, l) => { l = l.filter(Boolean); if (l.length) o.push(`<div><h3>${h}</h3><div class="kv">${l.join('')}</div></div>`); };
  kv('Batting against pace and spin', ['pace', 'spin'].map((n, k) => s.vt[k][1] >= 30 ? row(`Against ${n}`, `${avgOf(s.vt[k])} avg, SR ${srOf(s.vt[k])}`) : ''));
  if (lim) kv('Batting by phase', s.ph.map((t, k) => t[1] >= 20 ? row(PH[k], `SR ${srOf(t)}, ${avgOf(t)} avg`) : ''));
  if (lim) kv('Bowling by phase', s.pb.map((t, k) => t[1] >= 30 ? row(PH[k], `Econ ${ecOf(t)}, ${t[2]} wkt${t[2] === 1 ? '' : 's'}`) : ''));
  kv('Bowling to left and right-handers', ['left', 'right'].map((n, k) => s.vh[k][1] >= 60 ? row(`To ${n}-handers`, `${avgOf(s.vh[k])} avg, econ ${ecOf(s.vh[k])}`) : ''));
  if (!p.lg) {
    const bf = p.sr ? p.r / p.sr * 100 : 0, bb = p.ec ? p.w * p.bavg / p.ec * 6 : 0;
    kv('The detail', [bf >= 30 && row('Dot balls faced', Math.round(s.dotb / bf * 100) + '%'), bf >= 30 && row('Runs in boundaries', Math.round((4 * s.f4 + 6 * s.f6) / Math.max(1, p.r) * 100) + '%'), bf >= 30 && row('Fours, sixes', `${fmt(s.f4)}, ${fmt(s.f6)}`), bf >= 30 && row('Not outs, ducks', `${s.no}, ${s.dk}`), bb >= 60 && p.w && row('Bowling strike rate', (bb / p.w).toFixed(1)), bb >= 60 && row('Dot balls bowled', Math.round(s.dotw / bb * 100) + '%'), bb >= 60 && row('Maidens', s.md), s.best[0] > 0 && row('Best bowling', `${s.best[0]}/${s.best[1]}`)]);
  }
  return o.length ? o.join('') + (p.lg ? '<p class="sm mute">Splits cover only the matches with ball-by-ball data.</p>' : '') : '';
}
async function info(i) {
  const p = POOL.P[i], h = route() === 'draft' && G && noRat(), so = noStats(), here = POOL.key; let other = [];
  if (!so) for (const k of Object.keys(E.POOLS)) if (k !== here) { const q = (await pool(k)).P.find(x => x.n === p.n && x.c === p.c); if (q) other.push([k, q]); }
  open(`<div class="row"><span style="width:72px">${face(p, h)}</span><div><h2>${esc(p.n)}</h2><p class="mute">${esc(cap1(p.c + ', ' + bio(p).replace(p.c + ', ', '')))}</p></div></div>
  ${so ? '<p>Stats are off for this draft.</p>' : `${p.jf && !h ? `<p class="sm"><b>Selector's call.</b> ${esc(p.jn === 1 ? 'Rated above the raw record on the panel\'s judgement of how good the player was.' : p.jn)}</p>` : ''}<h3>${E.POOLS[here].name}</h3>${h ? '' : `<div class="mets">${[['Batting', p.BT], ['Bowling', p.BW], ['Fielding', p.FD]].map(([k, v]) => `<div class="met"><span>${k}</span><div><i style="width:${v}%"></i></div><b>${v}</b></div>`).join('')}</div>`}
  <div class="kv">${[['Matches', p.m], ['Runs', fmt(p.r)], ['Batting average', p.avg.toFixed(2)], ...(p.sr ? [['Strike rate', p.sr.toFixed(1)]] : []), ['Highest score', p.hs], ['Hundreds', p.c1], ...(p.c5 != null ? [['Fifties', p.c5]] : []), ['Wickets', p.w], ...(p.w ? [['Bowling average', p.bavg.toFixed(2)]] : []), ...(p.ec && p.w ? [['Economy', p.ec.toFixed(2)], ['Five-wicket hauls', p.w5]] : []), ['Catches', p.ct], ...(p.st ? [['Stumpings', p.st]] : []), ['Usual batting position', Math.round(p.pos)]].map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}</div>
  ${ranks(p)}${deep(p)}
  ${other.length ? `<div><h3>In other formats</h3>${other.map(([k, q]) => `<p class="sm"><b>${E.POOLS[k].short}${h ? '' : ', rated ' + q.OV}.</b> ${lineStats(q, E.POOLS[k].fmt)}</p>`).join('')}</div>` : ''}`}
  <p class="sm">${erasOf(p)}</p>${so ? '' : `<p class="sm mute">${p.lg ? 'Career figures entered by hand, approximate.' : `Matches covered by Cricsheet to ${niceDay(POOL.last)}.`}${POOL.fmt !== 'test' ? ' Ratings adjust scoring rates for the era.' : ''}</p>`}${close}`);
}
const SAME = {daily: 'the same eleven spins', spin: 'the same spins', cards: 'the same hands', blind: 'the same hands', cap: 'the same pool and budget', snake: 'the same pick in the same order', auction: 'the same lots in the same order'};
function chalBox(id) {
  const r = findRun(id); if (!r || !recipe(r)) return; const l = bestOf(runs().filter(x => didOf(x) === didOf(r))), who = nameOf(r);
  open(`<h2>Beat ${esc(who)}'s ${+r.score}</h2><p>${MODES[r.mode].name}, ${E.POOLS[r.pool].name}, stats ${statsOn(r) ? 'on' : 'off'}. You get ${SAME[r.mode]}, the same rules and the same rivals.${MODES[r.mode].solo ? '' : ' The computer plays every other team.'}</p>
  <h3>Who is taking it on?</h3><div class="row">${meFirst(locals()).map(p => `<button class="pri" data-a="chalgo" data-v="${esc(id)}" data-k="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>
  <div><h3>Scores on this draft</h3>${l.map((x, i) => `<p class="row sp" style="border-top:1px solid var(--line);padding:6px 0"><span>${i + 1}. ${esc(DB.people[x.pid].name)}</span><b>${+x.score}</b></p>`).join('')}</div>${G && G.phase === 'draft' ? '<p class="sm mute">Starting this closes your unfinished draft.</p>' : ''}${close}`);
}
function runBox(id) { const r = runs().find(x => x.id === id); if (!r) return; prepShare(id); open(`<div class="row sp"><div><h2>${esc(r.team)}</h2><p class="mute">${esc(DB.people[r.pid].name)}, ${MODES[r.mode].name.toLowerCase()}, ${E.POOLS[r.pool].name}, stats ${statsOn(r) ? 'on' : 'off'}, ${niceDay(r.at)}</p></div><b class="num" style="font-size:52px;font-weight:800">${r.score}</b></div><div class="kv"><span>XI strength</span><b>${r.parts[0]} / 600</b><span>Results</span><b>${r.parts[1]} / 320</b><span>Trophy</span><b>${r.parts[2]} / 80</b><span>Rules multiplier</span><b>×${r.mult.toFixed(2)}</b><span>Leading scorer</span><b>${esc(r.topB[0])}, ${r.topB[1]}</b><span>Leading wicket-taker</span><b>${esc(r.topW[0])}, ${r.topW[1]}</b></div><ol style="margin:0;padding-left:24px;columns:2">${r.sq.map(n => `<li>${esc(n)}</li>`).join('')}</ol><div class="row">${recipe(r) ? `<button class="pri" data-a="chal" data-v="${esc(id)}">Challenge this score</button><button data-a="share" data-v="${esc(id)}">Copy for group chat</button>` : ''}${close}</div>`); }
const nameMap = {};
async function lookup(pk) { if (!nameMap[pk]) { const P = await pool(pk), m = {}; P.P.forEach(p => m[p.n] = p); nameMap[pk] = m; } return nameMap[pk]; }
/* how someone drafts, read from every XI they have picked, set against everyone else's XIs */
async function styleOf(id) {
  const all = runs().filter(r => r.sq && r.sq.length === 11), maps = {}; for (const k of new Set(all.map(r => r.pool))) { try { maps[k] = await lookup(k); } catch (e) {} }
  const shape = l => { const o = {n: 0, bowl: 0, spin: 0, ar: 0, left: 0, gap: 0, dec: {}, nat: {}, pk: {}, picks: 0};
    l.forEach(r => { const m = maps[r.pool]; if (!m) return; const xi = r.sq.map(n => m[n]).filter(Boolean); if (xi.length < 9) return; o.n++;
      const bw = xi.filter(p => p.bowls); o.bowl += bw.length; o.spin += bw.filter(p => p.ps === 'S').length; o.ar += xi.filter(p => p.role === 'AR').length; o.left += xi.filter(p => p.h === 'L').length;
      const ov = xi.map(p => p.OV).sort((x, y) => y - x); o.gap += (ov[0] + ov[1] + ov[2]) / 3 - (ov[ov.length - 1] + ov[ov.length - 2] + ov[ov.length - 3]) / 3;
      xi.forEach(p => { o.picks++; o.pk[p.n] = (o.pk[p.n] || 0) + 1; if (r.pool !== 'ipl' && r.pool !== 'lg') o.nat[p.c] = (o.nat[p.c] || 0) + 1; const ys = (p.td || []).map(x => x.y).sort((x, y) => x - y); if (ys.length) { const y = ys[ys.length >> 1]; o.dec[y] = (o.dec[y] || 0) + 1; } }); });
    return o; };
  const me = shape(all.filter(r => r.pid === id)), rest = shape(all.filter(r => r.pid !== id)); if (!me.n) return null;
  const lean = k => { const tot = o => Object.values(o[k]).reduce((s, x) => s + x, 0) || 1, tm = tot(me), tr = tot(rest); return Object.entries(me[k]).map(([x, c]) => [x, c / tm, rest.n ? (rest[k][x] || 0) / tr : null]).sort((x, y) => (y[1] - (y[2] || 0)) - (x[1] - (x[2] || 0)))[0]; };
  const sig = Object.entries(me.pk).filter(x => x[1] > 1).map(([n, c]) => [n, c, c / me.n - (rest.n ? (rest.pk[n] || 0) / rest.n : 0)]).sort((x, y) => y[2] - x[2] || y[1] - x[1]).slice(0, 4);
  return {me, rest, dec: lean('dec'), nat: lean('nat'), sig};
}
function h2h(id) {
  const mine = {}, o = {}; runs().forEach(r => { if (r.pid === id) mine[didOf(r)] = Math.max(mine[didOf(r)] || 0, r.score); });
  runs().forEach(r => { if (r.pid === id || !(didOf(r) in mine)) return; const k = r.pid + '|' + didOf(r); o[k] = Math.max(o[k] || 0, r.score); });
  const t = {}; for (const k in o) { const [pid, ...d] = k.split('|'), m = mine[d.join('|')], x = t[pid] = t[pid] || [0, 0, 0]; x[m > o[k] ? 0 : m < o[k] ? 1 : 2]++; }
  return Object.entries(t).filter(([pid]) => DB.people[pid]).sort((x, y) => (y[1][0] + y[1][1]) - (x[1][0] + x[1][1]));
}
async function personBox(id) { const p = DB.people[id], s = stats(id), C = parCtx(), st = s.l.length ? await styleOf(id) : null, hh = h2h(id);
  const row = (k, v, note) => `<div><dt>${k}</dt><dd>${v}${note ? `<br><span class="sm mute" style="font-weight:400">${note}</span>` : ''}</dd></div>`, per = (x, n) => (x / n).toFixed(1), pc = x => Math.round(x * 100) + '%';
  const xs = s.l.filter(r => r.xi), cmp = (mine, grp, unit = '') => `${mine}${unit}${grp == null ? '' : ` <span class="mute" style="font-weight:400">(group ${grp}${unit})</span>`}`;
  const n = s.l.length, tile = (k, v, sub) => `<div><b class="num">${v}</b><span>${k}</span>${sub ? `<span>${sub}</span>` : ''}</div>`, li = (lead, rest) => `<li><b>${lead}:</b> ${rest}.</li>`;
  const facts = [], style = [];
  if (n) {
    if (s.pools.length > 1) facts.push(li('Best format', `${esc(s.pools[0][0])}, averaging ${s.pools[0][1]}. Weakest is ${esc(s.pools[s.pools.length - 1][0])} on ${s.pools[s.pools.length - 1][1]}`));
    if (s.modes.length > 1) facts.push(li('Best draft type', `${esc(s.modes[0][0])}, top score ${s.modes[0][1]}`));
    if (s.vsOff != null && s.vsOn != null) facts.push(li(s.vsOff >= s.vsOn ? 'Better from memory' : 'Better with the numbers', `${signed(s.vsOff)} against par with stats off, ${signed(s.vsOn)} with stats on`));
    if (n >= 3) facts.push(li(s.best - s.med <= 60 ? 'Consistent' : 'Streaky', `a typical score of ${s.med} and a best of ${s.best}`));
    if (s.finals) facts.push(li('Finals', `${s.titles} won of ${s.finals} reached`));
  }
  if (st) { const m = st.me, g = st.rest, has = g.n > 0, mb = m.bowl / m.n, gb = has ? g.bowl / g.n : mb, ms = m.bowl ? m.spin / m.bowl : 0, gs = has && g.bowl ? g.spin / g.bowl : ms, mg = m.gap / m.n, gg = has ? g.gap / g.n : mg, grp = (x, u = '') => has ? `, group ${x}${u}` : '';
    style.push(li(mb - gb >= .4 ? 'Bowling-heavy' : gb - mb >= .4 ? 'Batting-heavy' : 'Balanced sides', `${mb.toFixed(1)} bowlers an XI${grp(gb.toFixed(1))}`));
    if (Math.abs(ms - gs) >= .1 || !has) style.push(li(ms >= gs ? 'Likes spin' : 'Likes pace', `${pc(ms)} of the bowlers picked are spinners${grp(pc(gs))}`));
    if (Math.abs(mg - gg) >= 3) style.push(li(mg > gg ? 'Stars and fillers' : 'Even XIs', `the best three picks are ${mg.toFixed(0)} rating points above the worst three${grp(gg.toFixed(0))}`));
    if (st.dec && (st.dec[2] == null || st.dec[1] - st.dec[2] >= .08)) style.push(li(`Leans to the ${st.dec[0]}s`, `${pc(st.dec[1])} of picks${st.dec[2] == null ? '' : `, group ${pc(st.dec[2])}`}`));
    if (st.nat && (st.nat[2] == null || st.nat[1] - st.nat[2] >= .08)) style.push(li(`Leans to ${esc(st.nat[0])}`, `${pc(st.nat[1])} of picks${st.nat[2] == null ? '' : `, group ${pc(st.nat[2])}`}`));
    if (st.sig.length) style.push(li('Signature picks', st.sig.map(x => `${esc(x[0])} (${x[1]} times)`).join(', ')));
  }
  const prof = !n ? '' : `<p class="sm mute">From ${n} draft${n === 1 ? '' : 's'}.${n < RATED ? ` The rating appears after ${RATED} drafts; the rest is early days until then.` : ''}</p>
    <div class="facts" style="grid-template-columns:repeat(3,minmax(0,1fr))">${tile('Rating', s.rated ? s.r100 : '–', s.rated ? 'out of 100' : `after ${RATED} drafts`)}${tile('XI quality', s.xi || 'n/a', C.gx && s.xi ? `group ${C.gx.toFixed(1)}` : '')}${tile('Tactics', signed(s.tact))}</div>
    <details class="sm"><summary>What these mean</summary><p><b>Rating</b> runs from 0 to 100, and 50 is par: scoring exactly the average for the same kind of draft. It is only shown once someone has played ${RATED} drafts. They average ${signed(s.vsPar)} points against par.</p><p><b>XI quality</b> is the average rating of the teams they pick.</p><p><b>Tactics</b> is the results points won beyond what teams of that quality usually get, from batting order, bowling plan and home ground.</p></details>
    ${facts.length ? `<h3>Where they are strong</h3><ul class="plain">${facts.join('')}</ul>` : ''}${style.length ? `<h3>How they draft</h3><ul class="plain">${style.join('')}</ul>` : ''}
    ${hh.length ? `<h3>Head to head</h3><ul class="plain">${hh.slice(0, 8).map(([pid, x]) => li(esc(DB.people[pid].name), `won ${x[0]}, lost ${x[1]}${x[2] ? `, level ${x[2]}` : ''} on drafts you have both played`)).join('')}</ul>` : ''}<h3>Best by draft type</h3>`;
  open(`<h2>${esc(p.name)}</h2>${prof}${s.l.length ? `<div class="mets">${Object.keys(MODES).filter(m => s.l.some(r => r.mode === m)).map(m => { const b = Math.max(0, ...s.l.filter(r => r.mode === m).map(r => r.score)); return `<div class="met" style="grid-template-columns:104px minmax(0,1fr) 46px"><span>${MODES[m].name}</span><div><i style="width:${b / 10}%"></i></div><b>${b || 'n/a'}</b></div>`; }).join('')}</div><h3>Latest results</h3><div>${s.l.sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 12).map(r => `<button class="rk" data-a="run" data-v="${esc(r.id)}" style="grid-template-columns:minmax(0,1fr) auto"><span>${MODES[r.mode].name}, ${E.POOLS[r.pool].short}<br><span class="sm mute">${niceDay(r.at)}${r.champ ? ', champions' : ''}</span></span><span class="num" style="color:var(--ink)">${r.score}</span></button>`).join('')}</div>` : '<p class="mute">No finished drafts yet.</p>'}${close}`); }

/* ================= result links: a whole result in a link, so it can go in a group chat ================= */
const MKEYS = Object.keys(MODES), PKEYS = Object.keys(E.POOLS);
const hex = s => Array.from(new TextEncoder().encode(s), b => b.toString(16).padStart(2, '0')).join('') || 'z';
const unhex = h => h === 'z' ? '' : new TextDecoder().decode(new Uint8Array((h.match(/../g) || []).map(x => parseInt(x, 16))));
const b36 = n => Math.max(0, Math.round(n) || 0).toString(36), n36 = s => parseInt(s, 36) || 0;
const findRun = id => runs().find(x => x.id === id) || (UI.sv?.id === id ? {...UI.sv.run, id} : null);
const nameOf = r => DB.people[r.pid]?.name || (UI.sv?.run.pid === r.pid ? UI.sv.name : '') || 'A friend';
async function encodeRun(r) {
  const P = await pool(r.pool), on = (r.ev || EV) < 5 ? old4()[r.pool] || [] : null, ix = n => Math.max(0, on ? on.indexOf(n) : P.P.findIndex(p => p.n === n)), c = r.c, d0 = defaults(r.mode), diff = {};
  for (const k in c.R) if (k in d0 && JSON.stringify(c.R[k]) !== JSON.stringify(d0[k])) diff[k] = c.R[k];
  const f = [r.ev || EV, MKEYS.indexOf(r.mode), PKEYS.indexOf(r.pool), b36((statsOn(r) ? 1 : 0) | (r.champ ? 2 : 0) | (r.runner ? 4 : 0) | (r.again ? 8 : 0) | (r.comp === 'series' ? 16 : r.comp === 'cup' ? 32 : 0)),
    c.day ? 'd' + b36(+c.day.replace(/-/g, '')) : 'k' + c.key, c.slot, b36(r.score), b36(r.base), b36(r.mult * 100), ...r.parts.map(b36), ...r.rec.map(b36), b36(r.xi * 10),
    r.sq.map(n => b36(ix(n)).padStart(2, '0')).join(''), b36(ix(r.topB[0])), b36(r.topB[1]), b36(ix(r.topW[0])), b36(r.topW[1]), b36(ix(r.hi[0])), b36(r.hi[1]), b36(ix(r.bbf[0])), b36(r.bbf[1]), b36(r.bbf[2]),
    b36(Date.parse(r.at) / 60000), r.pid, hex(nameOf(r)), hex(r.team), Object.keys(diff).length ? hex(JSON.stringify(diff)) : 'z', b36(r.teams), ...r.id.split('-').slice(0, 2)];
  const body = f.join('-'); return 's-' + body + '-' + E.hash(body + '/fpx').toString(36);
}
/* Scores saved under rule set 4 name their players by position in the pools as they were then. That order is kept here so those scores still read correctly. */
let OLD4 = null;
const old4 = () => { if (!OLD4) { try { OLD4 = JSON.parse(document.getElementById('old4').textContent); } catch (e) { OLD4 = {}; } } return OLD4; };
/* 25 December's daily was wiped when the player pools were rebuilt that day: scores made on the old pools do not count */
const voided = r => r.mode === 'daily' && ((r.day === '2026-12-25' && (r.ev || 0) < 5) || (r.day >= '2026-12-27' && (r.pool === 'odiw' || r.pool === 't20iw')) || (r.day === '2026-12-27' && r.pool !== 'odi'));   /* 27 December was restarted as an ODI draft: scores from its earlier formats were wiped */   /* and any daily played on a women's pool after the switch */
async function decodeRun(code) {
  const f = code.replace(/^s-/, '').split('-'); if (f.length !== 35 || !(+f[0] >= 4 && +f[0] <= EV) || E.hash(f.slice(0, 34).join('-') + '/fpx').toString(36) !== f[34]) return null;
  const mode = MKEYS[+f[1]], pk = PKEYS[+f[2]]; if (!mode || !pk || !/^[a-z0-9]{4,24}$/.test(f[27])) return null;
  const P = await pool(pk), nm = +f[0] < 5 ? await lookup(pk) : null, on = +f[0] < 5 ? old4()[pk] || [] : null, pl = s => on ? (on[n36(s)] ? nm[on[n36(s)]] || {n: on[n36(s)], c: ''} : null) : P.P[n36(s)], fl = n36(f[3]), ids = f[16].match(/../g) || [];
  if (ids.length !== 11 || ids.some(x => !pl(x)) || [17, 19, 21, 23].some(i => !pl(f[i]))) return null;
  const day = f[4][0] === 'd' ? String(n36(f[4].slice(1))).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') : null, key = day || f[4].slice(1); if (day && !/^\d{4}-\d\d-\d\d$/.test(day)) return null;
  let diff = {}; try { if (f[30] !== 'z') diff = JSON.parse(unhex(f[30])); } catch (e) { return null; }
  for (const k of Object.keys(diff)) if (!(k in base) || typeof diff[k] !== typeof base[k] || Array.isArray(diff[k]) !== Array.isArray(base[k])) delete diff[k];
  const stats = !!(fl & 1), at = new Date(n36(f[26]) * 60000).toISOString(), teams = Math.min(13, Math.max(1, n36(f[31]))), team = (x => bad(x) ? '' : x)(unhex(f[29]).slice(0, 26)) || 'XI', slot = Math.min(9, +f[5] || 0), n = i => Math.min(9999, n36(f[i]));
  return {id: f[32] + '-' + f[33], name: (x => bad(x) ? '' : x)(unhex(f[28]).slice(0, 24)) || 'Player', run: {pid: f[27], mode, pool: pk, team, score: Math.min(1400, n(6)), base: n(7), mult: n(8) / 100, parts: [n(9), n(10), n(11)], rec: [n(12), n(13), n(14)], xi: n(15) / 10, champ: !!(fl & 2), runner: !!(fl & 4), again: !!(fl & 8), comp: fl & 16 ? 'series' : fl & 32 ? 'cup' : 'league',
    sq: ids.map(x => pl(x).n), nat: new Set(ids.map(x => pl(x).c)).size, topB: [pl(f[17]).n, n(18)], topW: [pl(f[19]).n, n(20)], hi: [pl(f[21]).n, n(22)], bbf: [pl(f[23]).n, n(24), n(25)], preset: Object.keys(diff).length ? 'Custom' : 'Standard', teams, at, day: day || at.slice(0, 10), stats, did: `${day ? 'd-' + day : key}-${stats ? 'on' : 'off'}`, ev: +f[0], via: 1,
    c: {key, slot, seats: Array.from({length: MODES[mode].solo ? 1 : teams}, (_, i) => i === slot ? team : ''), R: {...defaults(mode), ...diff, stats}, ...(day ? {day} : {})}}};
}
function importRun(d) {
  if (voided(d.run)) return;
  if (!DB.people[d.run.pid]) store.put('people', d.run.pid, {name: d.name, col: COLS[E.hash(d.run.pid) % COLS.length], at: d.run.at, ext: 1});
  if (!DB.runs[d.id]) store.put('runs', d.id, d.run);
}
const SHARE = {};
async function prepShare(id) {
  const r = findRun(id); if (!r || !recipe(r) || !r.hi) return;
  SHARE[id] = `First Pick XI: ${MODES[r.mode].name}${r.mode === 'daily' ? ', ' + niceDay(r.day) : ''} (${E.POOLS[r.pool].name}, stats ${statsOn(r) ? 'on' : 'off'})\n${nameOf(r)} scored ${r.score}. Won ${r.rec[0]}, lost ${r.rec[1]}${r.rec[2] ? ', drew ' + r.rec[2] : ''}${r.champ ? '. Champions' : ''}.\nBeat it on the same draft:\n${LINK}#${await encodeRun(r)}`;
}
function copyOut(t, done) {
  const box = () => open(`<h2>Copy this message</h2><textarea readonly rows="8" id="cpbox" aria-label="Message to copy" style="width:100%;font:15px/1.4 inherit;padding:10px;border-radius:9px;border:1.5px solid var(--line);background:var(--sink);color:var(--ink)">${esc(t)}</textarea><p class="sm mute">Press and hold the text to copy it, then paste it into WhatsApp or iMessage.</p>${close}`);
  try { navigator.clipboard.writeText(t).then(() => toast(done), box); } catch (e) { box(); }
}
VIEWS.s = async () => {
  const code = location.hash.slice(1); let d = null;
  try { if (/^s-[a-z0-9-]+$/.test(code)) d = await decodeRun(code); } catch (e) { d = null; }
  if (!d) { view.innerHTML = `<div class="wrap sec"><div class="empty"><h2>That result link did not open</h2><p>It may have been cut short, or it comes from an older version of the game.</p><a class="btn pri" href="#play" style="text-decoration:none">Go to the game</a></div></div>`; return; }
  const r = d.run; UI.sv = d; store.ready.then(() => { importRun(d); prepShare(d.id); });
  view.innerHTML = `<section class="grass"><div class="wrap scoreb"><div class="board"><div class="big">${r.score}</div><b>${esc(r.team)}</b></div><div class="stackv"><p class="sm">${MODES[r.mode].name}${r.mode === 'daily' ? ', ' + niceDay(r.day) : ''}. ${E.POOLS[r.pool].name}, stats ${r.stats ? 'on' : 'off'}.</p><h1>${esc(d.name)} scored ${r.score}. Can you beat it?</h1>
    <p class="lead">Won ${r.rec[0]}, lost ${r.rec[1]}${r.rec[2] ? `, drew ${r.rec[2]}` : ''}${r.champ ? ', and took the title' : ''}. You get the same draft, the same rules and the same rivals.</p>
    <div class="row"><button class="onG" data-a="chal" data-v="${esc(d.id)}">Take it on</button><a class="btn lineG" style="text-decoration:none" href="#tables-${r.mode}">See the tables</a><a class="btn lineG" style="text-decoration:none" href="#play">Other drafts</a></div></div></div></section>
  <div class="wrap sec two"><section class="stackv"><h2>How the score was made</h2><div class="kv"><span>XI strength</span><b>${r.parts[0]} / 600</b><span>Results</span><b>${r.parts[1]} / 320</b><span>Trophy</span><b>${r.parts[2]} / 80</b><span>Rules multiplier</span><b>×${r.mult.toFixed(2)}</b><span>Leading scorer</span><b>${esc(r.topB[0])}, ${r.topB[1]}</b><span>Leading wicket-taker</span><b>${esc(r.topW[0])}, ${r.topW[1]}</b><span>Highest innings</span><b>${esc(r.hi[0])}, ${r.hi[1]}</b><span>Best bowling</span><b>${esc(r.bbf[0])}, ${r.bbf[1]}/${r.bbf[2]}</b></div></section>
  <section class="stackv"><h2>The XI</h2><details><summary><b>Show the XI</b> <span class="mute">(a spoiler if you plan to play it)</span></summary><ol style="margin:0 0 14px;padding-left:24px">${r.sq.map(n => `<li>${esc(n)}</li>`).join('')}</ol></details><p class="savenote sm mute">${saveNote()}</p></section></div>`;
};

/* ================= the website's shared scoreboard =================
   One small database that every phone reads and adds to. Each score is stored as its result code, so nothing else is needed to rebuild it. */
const BOARD = !window.claude && window.FPX_BOARD ? String(window.FPX_BOARD).replace(/\/+$/, '') : '';
const remote = {
  busy: false, again: false, at: 0, seen: {},
  /* each phone registers a private key for its player once; only the holder of that key can change the name everyone sees */
  key() { let k = ls.get('key', ''); if (!k) { k = uid() + uid(); ls.set('key', k); } return k; },
  async claim() { const me = meId(); if (!BOARD || !me || ls.get('own', '') === me) return; try { const p = await fetch(`${BOARD}/owners/${me}.json`, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(this.key())}); if (p.ok) ls.set('own', me); } catch (e) {} },
  async rename(name) { const me = meId(); if (!BOARD || !me) return; await this.claim(); try { const p = await fetch(BOARD + '/.json', {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({['names/' + me]: name, ['auth/' + me]: this.key() + '|' + name})}); toast(p.ok ? 'Name changed everywhere. Your history moved with it.' : 'Name changed on this phone. It could not be changed on the shared tables.'); } catch (e) { toast('Name changed on this phone. The shared tables will catch up when you are online.'); ls.set('rn', name); } },
  async sync() {
    if (!BOARD) return; if (this.busy) { this.again = true; return; } this.busy = true;
    try {
      const res = await fetch(BOARD + '/runs.json', {cache: 'no-store'}); if (!res.ok) throw 0;
      const all = (await res.json()) || {}, hide = ls.get('hide', []); let got = 0, names = {};
      { const rn = ls.get('rn', ''); if (rn) { ls.set('rn', ''); this.rename(rn); } }
      this.claim(); try { const nr = await fetch(BOARD + '/names.json', {cache: 'no-store'}); if (nr.ok) names = (await nr.json()) || {}; } catch (e) {}
      const good = n => typeof n === 'string' && n.trim() && n.length <= 24 && !bad(n);
      for (const pid of Object.keys(names)) { const p = DB.people[pid]; if (p && pid !== meId() && good(names[pid]) && p.name !== names[pid]) { store.put('people', pid, {...p, name: names[pid]}); got++; } }
      for (const id of Object.keys(all).slice(0, 5000)) {
        const code = all[id]; if (this.seen[id] || DB.runs[id] || typeof code !== 'string' || !/^s-[a-z0-9-]{40,600}$/.test(code)) continue;
        this.seen[id] = 1;
        let d = null; try { d = await decodeRun(code); } catch (e) {}
        if (d && good(names[d.run.pid])) d.name = names[d.run.pid];   /* a renamed player's old scores come in under the new name */
        if (!d || d.id !== id || hide.includes(d.name.toLowerCase())) continue;
        const same = people().find(p => p.name.toLowerCase() === d.name.toLowerCase()); if (same) d.run.pid = same.id;   /* one row per name, whichever phone they played on */
        importRun(d); got++;
      }
      for (const run of runs()) {
        if (run.id in all || !(run.ev >= 4) || !run.c || !run.hi) continue;   /* scores from earlier rule sets still go on the books */
        const put = await fetch(`${BOARD}/runs/${run.id}.json`, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(await encodeRun(run))});
        if (!put.ok && put.status !== 401 && put.status !== 403) throw 0;   /* refused means it is already there */
        all[run.id] = 1;
      }
      DB.state = 'web'; this.at = Date.now();
      if (got && ['tables', 'people', 'play', 'result'].includes(route()) && !dlg.open && !view.contains(document.activeElement && document.activeElement.closest('input'))) render();
    } catch (e) { DB.state = 'weboff'; }
    this.busy = false; note();
    if (this.again) { this.again = false; this.sync(); }
  }
};

/* ================= online draft rooms (website only) =================
   A room is a few small entries in the shared database: its settings, who has joined, the picks in order and each person's tactics.
   Every phone replays the same picks and simulates the same season, so nobody's phone is in charge. */
const rapi = (path, body) => fetch(`${BOARD}/rooms/${path}.json`, body === undefined ? {cache: 'no-store'} : {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}).then(r => r.ok ? r.json() : Promise.reject(r.status));
const jp = s => { try { return typeof s === 'string' ? JSON.parse(s) : null; } catch (e) { return null; } };
const arr = o => Array.isArray(o) ? o : o && typeof o === 'object' ? Object.keys(o).reduce((a, k) => { if (/^\d+$/.test(k)) a[+k] = o[k]; return a; }, []) : [];
const BV = 4;
const LOADED = today();   /* the records are refreshed before each new day: a page left open overnight reloads before it drafts */
const fresh = () => { if (!window.claude && today() !== LOADED) { location.reload(); return false; } return true; };   /* raised whenever the season or draft logic changes, so phones on an older copy cannot join and drift apart */
const ROOM = {code: '', room: null, sig: '', err: 0, timer: 0, pt: 0, busy: false, gen: 0};
const cleanR = R => { const o = {}; for (const k of Object.keys(R || {})) if (k in base && typeof R[k] === typeof base[k] && Array.isArray(R[k]) === Array.isArray(base[k])) o[k] = R[k]; return o; };
function parseRoom(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const m = jp(raw.meta), seats = [];
  for (const s of arr(raw.seats)) { const j = jp(s); if (!j || typeof j.pid !== 'string') break; const name = String(j.name || '').slice(0, 24), team = String(j.team || '').slice(0, 26); seats.push({pid: j.pid.slice(0, 24), name: bad(name) || !name.trim() ? 'Player' : name, team: bad(team) ? '' : team}); }
  if (m && (!MODES[m.mode] || !E.POOLS[m.pool] || typeof m.key !== 'string')) return {meta: null, seats, picks: [], lines: []};
  return {meta: m, seats, picks: arr(raw.picks), lines: arr(raw.lines).map(jp)};
}
const roomLabel = m => `${MODES[m.mode].name}, ${E.POOLS[m.pool].name}, stats ${m.R && m.R.stats === false ? 'off' : 'on'}`;
const mySeatIn = (code, room) => { const s = ls.get('room', null); return s && s.code === code && room.seats[s.me] && room.seats[s.me].pid === s.pid ? s.me : -1; };
const POOLS_ST = {};
/* every rule the host chose, in plain words, so the whole room can see what they are playing */
function ruleList(mode, R0) {
  const R = {...defaults(mode), ...cleanR(R0)}, o = [], solo = MODES[mode].solo;
  o.push(R.stats === false ? 'Stats off: names and roles only' : 'Stats on');
  if (R.teams.length) o.push('Teams: ' + R.teams.map(esc).join(', '));
  if (R.decades.length) o.push('Decades: ' + R.decades.map(d => d + 's').join(', '));
  if (R.hand !== 'any') o.push(R.hand === 'L' ? 'Left-handers only' : 'Right-handers only');
  if (R.ceiling) o.push(`Nobody rated above ${R.ceiling}`);
  if (R.maxM) o.push(`Nobody with more than ${R.maxM} matches`);
  if (R.legendsOnly) o.push('Retired greats only');
  if (R.maxNation) o.push(`At most ${R.maxNation} from one country`);
  if (R.maxStars < 11) o.push(`At most ${R.maxStars} star players`);
  if (R.overseas < 11) o.push(`At most ${R.overseas} overseas players`);
  o.push(`XI needs ${R.minK} keeper${R.minK === 1 ? '' : 's'}, ${R.minB} bowlers${R.minAR ? ` and ${R.minAR} all-rounder${R.minAR === 1 ? '' : 's'}` : ''}`);
  if (R.hideRatings) o.push('Ratings hidden'); if (R.hideNames) o.push('Names hidden');
  o.push(R.clock ? `${R.clock} seconds a pick` : 'No pick clock');
  if (mode === 'snake') o.push(R.order === 'snake' ? 'Snake order, reversing each round' : 'Same order every round');
  if (mode === 'spin') o.push(`${R.rerolls} re-spins`);
  if (mode === 'cards' || mode === 'blind') o.push(`${R.cards} cards a hand`);
  if (mode === 'cap') o.push(`Salary cap of ${R.cap}`);
  if (!solo) o.push(`Computer teams pick at ${R.cpu} level`);
  o.push(R.pitch === 'grounds' ? 'Home grounds' : `Pitches: ${esc(R.pitch)}`);
  o.push(R.comp === 'series' ? 'Five-match series if two teams, otherwise a league' : R.comp === 'cup' ? 'League, then semi-finals and a final' : 'League, then a final');
  return o;
}
function drawLobby() {
  if (ROOM.room && ROOM.room.meta && !POOLS_ST[ROOM.room.meta.pool]) pool(ROOM.room.meta.pool).then(P => { POOLS_ST[P.key] = P.stamp; if (route() === 'room') drawLobby(); });
  const code = ROOM.code, room = ROOM.room, box = h => { view.innerHTML = `<div class="wrap sec"><div class="empty">${h}<a class="btn" href="#play" style="text-decoration:none">Back to the game</a></div></div>`; };
  if (!room) return box(ROOM.err ? '<h2>That room could not be reached</h2><p>Check your connection, or ask for the code again.</p>' : `<h2>Finding room ${esc(code)}</h2>`);
  if (!room.meta) return box(`<h2>No room called ${esc(code)}</h2><p>Check the code with whoever made the room.</p>`);
  const m = room.meta, me = mySeatIn(code, room), solo = MODES[m.mode].solo, host = me >= 0 && room.seats[me].pid === m.host, max = Math.max(1, 12 - (solo ? 0 : m.cpus || 0));
  if (m.v !== EV || (m.bv || 1) !== BV || (m.st && POOLS_ST[m.pool] && POOLS_ST[m.pool] !== m.st)) return box('<h2>This room is on different records</h2><p>The player records are refreshed every day. Refresh the page; if this still shows, make a new room.</p>');
  if (ls.get('roomsdone', []).includes(code)) return box('<h2>This room has finished</h2><p>The scores are on the tables. Make a new room for the next draft.</p>');
  if (m.state === 'draft') { if (me >= 0 && me < m.n) return enterRoom(code, room, me); return box('<h2>This draft has already started</h2><p>Ask the host to make a new room for the next one.</p>'); }
  const pp = meFirst(locals().filter(p => !room.seats.some(s => s.pid === p.id)));
  view.innerHTML = `<section class="grass"><div class="wrap sec stackv"><p class="sm">${roomLabel(m)}</p><h1>Room ${esc(code)}</h1><p class="lead">${solo ? 'Up to 12 people. Everyone drafts on their own phone from the same draw, then all the XIs meet in one season.' : 'Up to 12 teams. Everyone picks from one pool on their own phone, turn by turn. A player taken is gone.'}</p>
    <div class="row">${me >= 0 ? `<button class="onG" data-a="inviteroom">Copy invite</button>` : ''}${host ? `<button class="onG" data-a="startroom" ${!solo && room.seats.length + (m.cpus || 0) < 2 ? 'disabled' : ''}>Start the draft</button>` : ''}</div></div></section>
  <div class="wrap sec two"><section class="stackv"><h2>In the room</h2><div>${room.seats.map((s, i) => `<div class="tm"><span class="dot" style="background:${COLS[E.hash(s.pid) % COLS.length]}"></span><span><b>${esc(s.name)}</b>${s.pid === m.host ? ' <span class="mute">host</span>' : ''}${i === me ? ' <span class="mute">you</span>' : ''}</span><span></span><span></span></div>`).join('')}${Array.from({length: solo ? 0 : m.cpus || 0}, () => '<div class="tm"><span class="dot" style="background:var(--mute)"></span><span class="mute">Computer team</span><span></span><span></span></div>').join('')}</div>
    <p class="sm mute">${me < 0 ? '' : host ? 'Start when everyone is in. Anyone who joins later misses this draft.' : 'Waiting for the host to start.'}</p></section>
  <section class="stackv">${me >= 0 ? `<h2>Rules for this room</h2><ul class="plain">${ruleList(m.mode, m.R).map(x => `<li>${x}</li>`).join('')}</ul><p class="sm mute">${host ? 'You set these on the setup screen. To change them, go back, change the rules and create a new room.' : 'Set by the host.'}</p>` : room.seats.length >= max ? '<h2>This room is full</h2>' : `<h2>Join as</h2><div class="row">${pp.map(p => `<button class="pri" data-a="joinroom" data-v="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>`}</section></div>`;
}
async function roomPoll() {
  clearTimeout(ROOM.timer); if (route() !== 'room') return;
  const code = ROOM.code, gen = ++ROOM.gen; let raw = null, ok = true;
  try { raw = await rapi(code); } catch (e) { ok = false; }
  if (route() !== 'room' || ROOM.code !== code || gen !== ROOM.gen) return;
  if (ok) { const s = JSON.stringify(raw); if (s !== ROOM.sig) { ROOM.sig = s; ROOM.room = parseRoom(raw) || {meta: null, seats: [], picks: [], lines: []}; const f = document.activeElement, typing = f && f.id === 'rname' && f.value; if (!typing || (ROOM.room.meta && ROOM.room.meta.state === 'draft')) drawLobby(); } }
  else if (!ROOM.room) { ROOM.err = 1; drawLobby(); }
  ROOM.timer = setTimeout(roomPoll, 2500);
}
VIEWS.room = async () => {
  const code = (location.hash.split('-')[1] || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  if (!BOARD) { view.innerHTML = '<div class="wrap sec"><div class="empty"><h2>Online rooms run on the website</h2><p>Open the game at its website address to join a room.</p></div></div>'; return; }
  if (G && G.online && G.online.code === code && G.phase !== 'done') return go(G.phase === 'draft' ? 'draft' : G.phase === 'line' ? 'lineup' : 'wait');
  if (ROOM.code !== code) { ROOM.code = code; ROOM.room = null; ROOM.sig = ''; ROOM.err = 0; }
  drawLobby(); roomPoll();
};
async function joinRoom(pid) {
  const code = ROOM.code, room = ROOM.room, p = DB.people[pid]; if (!room || !room.meta || !p) return;
  const was = room.seats.findIndex(s => s.pid === pid); if (was >= 0) { ls.set('room', {code, me: was, pid}); ROOM.sig = ''; return roomPoll(); }
  for (let i = room.seats.length; i < 12; i++) { try { await rapi(`${code}/seats/${i}`, JSON.stringify({pid, name: p.name, team: ''})); ls.set('room', {code, me: i, pid}); break; } catch (e) { if (e !== 401 && e !== 403) { toast('Could not join. Check your connection.'); break; } } }
  ROOM.sig = ''; roomPoll();
}
function enterRoom(code, room, me) {
  clearTimeout(ROOM.timer); const m = room.meta, solo = !!MODES[m.mode].solo, hs = room.seats.slice(0, m.n), my = hs[me];
  if (!DB.people[my.pid]) return toast('This seat belongs to another phone.');
  const seats = solo ? [{pid: my.pid}] : [...hs.map((h, i) => i === me ? {pid: my.pid} : {cpu: true, remote: h, team: h.team || h.name + "'s XI"}), ...Array.from({length: m.cpus || 0}, () => ({cpu: true}))];
  const R = {...defaults(m.mode), ...cleanR(m.R)}; if (!solo && ((R.comp === 'series' && seats.length !== 2) || (R.comp === 'cup' && seats.length < 4))) R.comp = 'league';
  begin({mode: m.mode, pool: m.pool, preset: 'Custom', R, seats}, {key: m.key, online: {code, me: solo ? 0 : me, seat: me, solo, n: m.n, host: m.host === my.pid}});
}
/* ---- the live draft: picks are numbered, and the database accepts only the first write for each number ---- */
const netMine = () => cur() === G.seats[G.online.me];
function netAutoIdx() { const s = cur(); unstick(s); const p = roll(r => E.cpuPick(sqOf(s), avail(s).slice().sort((a, b) => b.OV - a.OV), rules(s), ipl(), r, s.cpu && !s.remote ? G.R.cpu : 'normal')); return p ? p.i : -1; }
function netWrite(i) { const n = G.turn; UI.sending = 1; rapi(`${G.online.code}/picks/${n}`, i).catch(() => {}).then(() => { UI.sending = 0; netPoll(); }); }
function netArm() {
  quiet(); if (route() !== 'draft' || !G || G.phase !== 'draft') return;
  const s = cur(); UI.dl = 0;
  if (netMine()) { unstick(s); startClock(); }
  else if (!s.remote) later(() => { const i = netAutoIdx(); if (i >= 0) netWrite(i); }, (G.online.host ? 700 : 4500) + Math.random() * 1500);
  else if (G.R.clock) later(() => { const i = netAutoIdx(); if (i >= 0) netWrite(i); }, (G.R.clock + 6) * 1000 + Math.random() * 2000);
}
async function netPoll() {
  clearTimeout(ROOM.pt); if (ROOM.busy || !G || !G.online || G.online.solo || G.phase !== 'draft') return; ROOM.busy = true;
  let p = null; try { p = arr(await rapi(G.online.code + '/picks')); } catch (e) {}
  ROOM.busy = false; if (!G || !G.online || G.phase !== 'draft') return;
  let k = 0;
  while (p && G.turn < G.ord.length && p[G.turn] != null) {
    const s = cur(); let i = p[G.turn]; unstick(s);
    if (!Number.isInteger(i) || !POOL.P[i] || taken().has(i) || why(s, POOL.P[i])) i = netAutoIdx();   /* a pick that breaks the rules is replaced the same way on every phone */
    if (i < 0) { G.turn = G.ord.length; break; }
    s.sq.push(i); G.log.push({s: G.seats.indexOf(s), i}); UI.last = i; G.turn++; k++;
  }
  if (k) {
    keepGame(); UI.see = null;
    if (G.turn >= G.ord.length) return finish();
    if (route() === 'draft') { const f = document.activeElement; if (f && f.id === 'q') { const me = G.seats[G.online.me]; LIST = avail(me); LBTN = netMine(); LSEAT = me; relist(); drawSide(); const w = $('#who'); if (w) w.textContent = whoText(); } else { const y = scrollY; drawRoom(); scrollTo(0, y); } netArm(); }
  }
  if (route() === 'draft') ROOM.pt = setTimeout(netPoll, 1500);
}
const whoText = () => { const s = cur(); return G.online && !G.online.solo ? (netMine() ? 'Your pick' : (s.remote ? s.name : s.team) + ' picking') : ''; };
/* ---- after the draft: send tactics, wait for the others, then everyone plays the same season ---- */
function netSubmit() {
  const s = mySeat(), o = G.online; G.phase = 'wait'; keepGame();
  rapi(`${o.code}/lines/${o.seat}`, JSON.stringify({o: s.ord, b: s.bo, d: s.death, c: s.cap, h: s.home})).catch(() => {}).then(() => go('wait'));
}
VIEWS.wait = async () => {
  if (!G || !G.online || G.phase !== 'wait') return go(G ? (G.phase === 'done' ? 'result' : G.phase === 'line' ? 'lineup' : 'draft') : 'play');
  POOL = await pool(G.pool);
  view.innerHTML = `<section class="grass"><div class="wrap sec stackv"><p class="sm">Room ${esc(G.online.code)}</p><h1>Tactics sent</h1><p class="lead">The season starts on every phone as soon as everyone has sent theirs.</p><div class="stackv" id="waitlist"><p>Checking who is ready.</p></div></div></section>`;
  waitPoll();
};
async function waitPoll() {
  clearTimeout(ROOM.timer); if (route() !== 'wait' || !G || G.phase !== 'wait') return;
  const o = G.online; let room = null; try { room = parseRoom(await rapi(o.code)); } catch (e) {}
  if (route() !== 'wait' || !G || G.phase !== 'wait') return;
  if (room && room.meta) {
    const s = mySeat(), L = room.lines; if (L[o.seat] == null) rapi(`${o.code}/lines/${o.seat}`, JSON.stringify({o: s.ord, b: s.bo, d: s.death, c: s.cap, h: s.home})).catch(() => {});
    const need = Array.from({length: o.n}, (_, i) => i).filter(i => L[i] == null);
    if (!need.length) return netSeason(room);
    UI.need = need; const el = $('#waitlist'); if (el) el.innerHTML = `<p>Waiting for ${need.map(i => esc(room.seats[i] ? room.seats[i].name : 'a player')).join(', ')}.</p>${o.host && !need.includes(o.seat) ? '<div><button class="lineG" data-a="skipwait">Start without them</button></div>' : ''}`;
  }
  ROOM.timer = setTimeout(waitPoll, 2500);
}
function netSeason(room) {
  const o = G.online, hs = room.seats.slice(0, o.n), ok = l => l && Array.isArray(l.o) && l.o.length === 11 && new Set(l.o).size === 11 && l.o.every(i => Number.isInteger(i) && POOL.P[i]);
  const tac = (s, l) => {
    if (!ok(l) || (!o.solo && !l.o.every(i => s.sq.includes(i)))) return;
    s.ord = l.o.slice(); if (o.solo) s.sq = l.o.slice();
    const pl = E.defaultPlan(sqOf(s), POOL.fmt), all = pl.order.slice().sort((a, b) => a - b).join();
    if (Array.isArray(l.b) && l.b.slice().sort((a, b) => a - b).join() === all) { s.bo = l.b.slice(); s.death = (Array.isArray(l.d) ? l.d : []).filter(i => s.bo.includes(i)).slice(0, 2); } else { s.bo = pl.order; s.death = pl.death; }
    s.cap = s.sq.includes(l.c) ? l.c : sqOf(s).slice().sort((x, y) => y.m - x.m)[0].i;
    s.home = Number.isInteger(l.h) && l.h >= 0 && l.h < E.GROUNDS.length ? l.h : E.suggestGround(sqOf(s));
  };
  const dflt = s => { s.ord = E.autoOrder(sqOf(s)).map(p => p.i); const pl = E.defaultPlan(sqOf(s), POOL.fmt); s.bo = pl.order; s.death = pl.death; s.cap = sqOf(s).slice().sort((x, y) => y.m - x.m)[0].i; s.home = E.suggestGround(sqOf(s)); };
  if (o.solo) {
    const mine = G.seats.find(s => !s.cpu), seats = [];
    mine.sq = mine.ord.slice();   /* every phone lists each XI in batting order, so the season is the same everywhere */
    hs.forEach((h, i) => { if (i === o.seat) return seats.push(mine); const l = room.lines[i]; if (!ok(l)) return; const s = {cpu: true, remote: true, pid: null, name: h.name, team: h.team || h.name + "'s XI", col: COLS[E.hash(h.pid) % COLS.length], sq: [], slot: 0, purse: 0, rr: 0}; s.sq = l.o.slice(); tac(s, l); seats.push(s); });
    G.seats = seats; if (G.R.comp === 'series' && seats.length > 2) G.R.comp = 'league';
  } else hs.forEach((h, i) => { const s = G.seats[i]; if (i === o.me && !ok(room.lines[i])) { dflt(s); toast('The room started without your tactics, so the usual ones were used.'); } else if (i !== o.me) tac(s, room.lines[i]); });
  ls.set('roomsdone', [...ls.get('roomsdone', []).slice(-20), o.code]);
  G.phase = 'done'; UI = {}; RES = null; saveRuns(playSeason()); keepGame(); remote.sync(); go('result');
}

/* ================= events ================= */
const ACT = {
  mode: v => { cfg = null; go(v === 'daily' ? 'setup-daily' : 'setup-' + v); }, resume: () => go(phaseRoute()), retry: () => render(),
  set: (v, b) => { const k = b.dataset.k, o = cfg.R[k]; cfg.R[k] = typeof o === 'number' ? +v : typeof o === 'boolean' ? v === 'true' : v; if (k === 'stats') { ls.set('stats', cfg.R.stats); if (!cfg.R.stats) cfg.R.hideNames = false; } else if (k !== 'cpu') cfg.preset = ''; render(); },
  multi: (v, b) => { const k = b.dataset.k, l = cfg.R[k], x = k === 'decades' ? +v : v; cfg.R[k] = l.includes(x) ? l.filter(y => y !== x) : [...l, x]; cfg.preset = ''; render(); },
  setpool: v => { cfg.pool = v; ls.set('pool', v); cfg.R.teams = []; cfg.R.decades = []; cfg.R.legendsOnly = false; cfg.R.overseas = v === 'ipl' ? 4 : 11; render(); },
  preset: v => { preset(v); render(); }, mypreset: v => { const p = DB.presets[v]; cfg.R = {...defaults(cfg.mode), ...p.R}; cfg.pool = p.pool; cfg.preset = v; render(); },
  delpreset: () => { store.del('presets', cfg.preset); cfg.preset = ''; render(); },
  seatp: v => { cfg.seats.unshift({pid: v}); capSeats(); render(); }, seatcpu: () => { cfg.seats.push({cpu: true}); capSeats(); render(); }, unseat: v => { cfg.seats.splice(+v, 1); render(); },
  start: () => { if (!fresh()) return; ls.set('cfg-' + cfg.mode, cfg); begin(cfg); }, daily: v => { if (fresh()) startDaily(v); },
  pick: v => take(+v), info: v => info(+v), close: () => dlg.close(), more: () => { UI.n += 60; relist(); },
  see: v => { UI.see = +v; drawSide(); }, respin: () => { const s = cur(); if (!s.rr) return; s.rr--; s.rsp = (s.rsp || 0) + 1; spinFor(s); keepGame(); quiet(); UI.dl = 0; drawRoom(); }, nexthand: nextHand, undo,
  drop: v => { const s = cur(); s.sq = s.sq.filter(i => i !== +v); s.purse += E.price(POOL.P[+v]); keepGame(); const y = scrollY; drawRoom(); scrollTo(0, y); }, autofill: () => { autofill(cur()); keepGame(); drawRoom(); }, lock,
  bid: v => bid(+v), pass: v => pass(+v), hammer: () => sell(),
  pause: () => { UI.paused = !UI.paused; if (UI.paused) { UI.hold = UI.dl ? UI.dl - Date.now() : 0; quiet(); } else if (UI.hold) UI.dl = Date.now() + UI.hold; drawRoom(); if (!UI.paused) { if (G.mode === 'auction') G.lot ? lotRun() : lotNext(); else if (cur().cpu) next(); else if (UI.dl) tickClock(); } },
  quit: () => { quiet(); open(`<h2>Leave this draft?</h2><p>You can come back to it from the Play screen, or throw it away.</p><div class="row"><button class="pri" data-a="leave">Save and leave</button><button data-a="bin">Throw it away</button><button data-a="stay">Keep drafting</button></div>`); },
  toxi: () => $('#side').scrollIntoView({behavior: 'smooth'}),
  leave: () => { dlg.close(); go('play'); }, bin: () => { G = null; keepGame(); dlg.close(); go('play'); }, stay: () => dlg.close(),
  tab: v => { UI.tab = +v; render(); }, autoord: () => { const s = G.seats.filter(x => !x.cpu)[UI.tab || 0]; s.ord = E.autoOrder(sqOf(s)).map(p => p.i); keepGame(); render(); },
  mv: (v, b) => { const s = G.seats.filter(x => !x.cpu)[UI.tab || 0], i = +v, j = i + +b.dataset.k;[s.ord[i], s.ord[j]] = [s.ord[j], s.ord[i]]; keepGame(); render(); },
  season: () => { if (G.online) return netSubmit(); G.phase = 'done'; UI = {}; RES = null; saveRuns(playSeason()); keepGame(); remote.sync(); go('result'); },
  again: () => { if (G.mode === 'daily') return go('setup-daily'); cfg = null; go('setup-' + G.mode); }, replay: () => drawWorm(true),
  copy: async () => { const o = RES.out.filter(Boolean)[UI.tab || 0], s = G.seats[o.i], t = `First Pick XI, ${MODES[G.mode].name}${G.day ? ' ' + niceDay(G.day) : ''} (${E.POOLS[G.pool].name}, stats ${G.R.stats ? 'on' : 'off'})\n${s.team}: ${o.total}\nWon ${o.row.w}, lost ${o.row.l}${o.row.d ? ', drew ' + o.row.d : ''}${RES.S.champ === o.i ? '. Champions' : ''}\n${s.ord.map(i => POOL.P[i].n).join(', ')}`; try { await navigator.clipboard.writeText(t); toast('Result copied'); } catch (e) { open(`<h2>Copy your result</h2><pre style="white-space:pre-wrap;margin:0">${esc(t)}</pre>${close}`); } },
  chal: chalBox, chalgo: (v, b) => startChal(v, b.dataset.k), dstats: v => { ls.set('stats', v === 'true'); render(); }, tstats: v => { ls.set('stats', v === 'true'); render(); }, tb: v => { const m = location.hash.split('-')[1]; UI.tb = {...UI.tb, [m]: v}; render(); }, totable: () => { ls.set('stats', G.R.stats); UI = {tb: {[G.mode]: G.pool}, allDays: G.day !== today()}; },
  death: v => { const s = mySeat(), id = +v; s.death = s.death.includes(id) ? s.death.filter(x => x !== id) : [...s.death, id].slice(-2); keepGame(); render(); },
  bmv: (v, b) => { const s = mySeat(), i = +v, j = i + +b.dataset.k; [s.bo[i], s.bo[j]] = [s.bo[j], s.bo[i]]; keepGame(); render(); },
  autoplan: () => { const s = mySeat(), pl = E.defaultPlan(sqOf(s), POOL.fmt); s.bo = pl.order; s.death = pl.death; keepGame(); render(); },
  share: v => { const ok = 'Copied. Paste it into your group chat.'; if (SHARE[v]) copyOut(SHARE[v], ok); else prepShare(v).then(() => SHARE[v] ? copyOut(SHARE[v], ok) : toast('This result cannot be shared.')); },
  invite: () => copyOut(`First Pick XI: today's draft is ${E.POOLS[dayPool(today())].name}. Same spins for everyone, so let's see who picks the best XI.\n${LINK}#setup-daily`, 'Invite copied. Paste it into your group chat.'),
  mkroom: async () => {
    if (!fresh()) return;
    const h = cfg.seats.find(s => !s.cpu); if (!h || !DB.people[h.pid]) return toast('Add yourself first.');
    ls.set('cfg-' + cfg.mode, cfg); const L = 'BCDFGHJKLMNPQRSTVWXZ', code = Array.from({length: 4}, () => L[Math.random() * L.length | 0]).join('');
    try {
      if (await rapi(code + '/meta')) return ACT.mkroom();
      await rapi(code + '/meta', JSON.stringify({v: EV, bv: BV, st: (await pool(cfg.pool)).stamp, mode: cfg.mode, pool: cfg.pool, R: cfg.R, key: uid(), host: h.pid, state: 'lobby', cpus: MODES[cfg.mode].solo ? 0 : cfg.seats.filter(s => s.cpu).length}));
      await rapi(code + '/seats/0', JSON.stringify({pid: h.pid, name: DB.people[h.pid].name, team: ''}));
      ls.set('room', {code, me: 0, pid: h.pid}); go('room-' + code);
    } catch (e) { toast('Online rooms are not switched on yet.'); }
  },
  joinroom: v => joinRoom(v),
  startroom: async () => { const room = ROOM.room, m = room && room.meta; if (!m) return; const solo = MODES[m.mode].solo, R0 = {...defaults(m.mode), ...cleanR(m.R)}, P0 = await pool(m.pool), tn = solo ? 1 : room.seats.length + (m.cpus || 0), fl = E.filterPool(P0, R0); if (fl.length < tn * 13 || fl.filter(p => p.k).length < tn * R0.minK * 1.2 || fl.filter(p => p.bowls).length < tn * R0.minB * 1.15) return toast('Too few players fit these filters for this many teams. Make a room with wider filters.'); rapi(ROOM.code + '/meta', JSON.stringify({...m, state: 'draft', n: room.seats.length})).then(() => { ROOM.sig = ''; roomPoll(); }, () => toast('Could not start. Check your connection.')); },
  inviteroom: () => copyOut(`Join my First Pick XI draft (${roomLabel(ROOM.room.meta)}). Room code ${ROOM.code}:\n${LINK}#room-${ROOM.code}`, 'Invite copied. Paste it into your group chat.'),
  askjoin: () => open(`<h2>Join a room</h2><p>Type the four-letter code from the host, or open the invite link they sent.</p><form class="row" data-f="joincode"><input id="rcode" aria-label="Room code" placeholder="Code" maxlength="4" autocapitalize="characters" autocomplete="off" style="width:120px;text-transform:uppercase"><button class="pri">Find room</button></form>${close}`),
  netauto: () => { if (G.online && !netMine()) { const i = netAutoIdx(); if (i >= 0) netWrite(i); } },
  skipwait: () => { const o = G.online; Promise.all((UI.need || []).filter(i => i !== o.seat).map(i => rapi(`${o.code}/lines/${i}`, '{"x":1}').catch(() => {}))).then(waitPoll); },
  iam: v => { if (DB.people[v] && !DB.people[v].ext) { ls.set('me', v); for (const p of locals0()) if (p.id !== v) store.put('people', p.id, {...DB.people[p.id], ext: 1}); } render(); remote.sync(); },
  run: runBox, person: personBox, tdays: v => { UI.allDays = v === 'true'; render(); }, tevery: v => { UI.every = v === 'true'; render(); },
  edit: v => { const p = DB.people[v]; open(`<h2>Edit ${esc(p.name)}</h2><form data-f="rename" data-v="${v}" class="row"><input id="rn" aria-label="Name" value="${esc(p.name)}" maxlength="24"><button class="pri">Save name</button></form><div class="row">${COLS.map(c => `<button data-a="recol" data-v="${v}" data-k="${c}" aria-label="Shirt colour ${c}" style="background:${c};width:44px;${c === p.col ? 'outline:3px solid var(--ink);outline-offset:2px' : ''}"></button>`).join('')}</div><div class="row"><button data-a="askdel" data-v="${v}">Delete person</button>${close}</div>`); },
  recol: (v, b) => { store.put('people', v, {...DB.people[v], col: b.dataset.k}); ACT.edit(v); render(); },
  askdel: v => open(`<h2>Delete ${esc(DB.people[v].name)}?</h2><p>${BOARD ? `This hides the person and their ${stats(v).l.length} results on this phone. Their scores stay on the shared tables for everyone else.` : `This removes the person and all ${stats(v).l.length} of their results from every table. It cannot be undone.`}</p><div class="row"><button class="pri" data-a="dodel" data-v="${v}">Delete</button>${close}</div>`),
  dodel: v => { runs().filter(r => r.pid === v).forEach(r => store.del('runs', r.id)); if (BOARD) ls.set('hide', [...ls.get('hide', []), String(DB.people[v].name).toLowerCase()]); store.del('people', v); dlg.close(); render(); }
};
const capSeats = () => { const mx = MODES[cfg.mode].solo ? 6 : cfg.mode === 'auction' ? 8 : 10; if (cfg.seats.length > mx) { const i = cfg.seats.map(s => !!s.cpu).lastIndexOf(true); cfg.seats.splice(i >= 0 ? i : mx, 1); toast(`Up to ${mx} teams`); } };
function startDaily(pid) { const day = today(), key = dayPool(day); begin({mode: 'daily', pool: key, preset: 'Standard', R: dailyR(key, ls.get('stats', true)), seats: [{pid}]}, {key: day, day}); }
/* the same draft again: same key, so the same spins, hands, lots, order and rivals. Other seats are played by the computer. */
function startChal(id, pid) {
  const r = findRun(id), c = r && recipe(r); if (!c) return; dlg.close();
  const solo = MODES[r.mode].solo, seats = solo ? [{pid}] : c.seats.map((t, i) => i === c.slot ? {pid} : {cpu: true, team: t});
  begin({mode: r.mode, pool: r.pool, preset: r.preset, R: {...defaults(r.mode), ...c.R}, seats}, {key: c.key, ...(c.day ? {day: c.day} : {}), slot0: c.slot, ch: {id, pid: r.pid, score: r.score}});
}
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { ACT[b.dataset.a]?.(b.dataset.v, b); } else if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => { if (route() === 'draft' && G?.phase === 'draft' && !UI.paused && !timers.length) { if (G.mode === 'auction') { G.lot ? lotRun() : lotNext(); } else if (UI.dl) tickClock(); else if (cur().cpu) next(); } });
document.addEventListener('input', e => { const t = e.target, k = t.dataset.t; if (k === 'q') { UI.q = t.value; UI.n = 40; relist(); } if (k === 'team') cfg.seats[+t.dataset.i].team = t.value; });
document.addEventListener('change', e => { const t = e.target, k = t.dataset.c; if (t.dataset.t === 'team' && bad(t.value)) { t.value = ''; cfg.seats[+t.dataset.i].team = ''; toast('That team name is not allowed.'); } if (!k) return; if (k === 'role') { UI.role = t.value; UI.n = 40; relist(); } if (k === 'sort') { UI.sort = t.value; relist(); } if (k === 'seat') { cfg.seats[+t.dataset.i].pid = t.value; render(); } if (k === 'heropool') { ls.set('pool', t.value); render(); } if (k === 'tpool') { UI.tp = t.value; render(); } if (k === 'cap') { mySeat().cap = +t.value; keepGame(); render(); } if (k === 'home') { mySeat().home = +t.value; keepGame(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, i = f.querySelector('input'), v = i.value;
  if (!v.trim()) return i.focus();
  if (!['paste', 'joincode', 'savepreset'].includes(f.dataset.f) && nameTaken(v)) { toast('That name belongs to someone on another phone. Pick a different one.'); return i.focus(); }
  if (f.dataset.f !== 'paste' && f.dataset.f !== 'joincode' && bad(v)) { i.value = ''; toast('That name is not allowed. Pick another.'); return i.focus(); }
  ({addseat: () => { const id = addPerson(v); if (!cfg.seats.some(s => s.pid === id)) { const c = cfg.seats.findIndex(s => s.cpu); cfg.seats.splice(c < 0 ? cfg.seats.length : c, 0, {pid: id}); } capSeats(); i.value = ''; render(); }, savepreset: () => { const id = uid(); store.put('presets', id, {name: v.trim(), mode: cfg.mode, pool: cfg.pool, R: cfg.R}); cfg.preset = id; toast('Preset saved'); render(); }, dailynew: () => { const id = addPerson(v); if (board('daily', '', ls.get('stats', true), today()).some(r => r.pid === id)) return toast('They have already played today with this setting.'); startDaily(id); }, iamnew: () => { if (meId() || locals0().length) return render(); const id = addPerson(v); if (id) ls.set('me', id); render(); remote.sync(); }, chalnew: () => startChal(f.dataset.v, addPerson(v)), joinnew: () => joinRoom(addPerson(v)), joincode: () => { const c = v.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return toast('Codes are four letters.'); dlg.close(); go('room-' + c); }, paste: () => { const m = v.match(/s-[a-z0-9]+(-[a-z0-9]+){30,}/); if (m) { i.value = ''; go(m[0]); } else toast('No result link found in that text.'); }, addperson: () => { addPerson(v); render(); }, rename: () => { const nm = v.trim().slice(0, 24); if (!nm) return; store.put('people', f.dataset.v, {...DB.people[f.dataset.v], name: nm}); dlg.close(); render(); if (f.dataset.v === meId()) remote.rename(nm); }})[f.dataset.f]?.();
});
document.addEventListener('toggle', e => { const d = e.target; if (d.open && d.dataset?.m) { const c = d.querySelector('.card'); if (!c.innerHTML) c.innerHTML = scorecard(RES.S.matches[+d.dataset.m]); } }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - remote.at > 20000) remote.sync(); if (document.hidden && route() === 'draft' && (UI.dl || G?.mode === 'auction') && !UI.paused && G?.phase === 'draft' && !G.online) ACT.pause(); });
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); render(); if (Date.now() - remote.at > 20000) remote.sync(); });
addEventListener('claude:export', e => { if (route() === 'draft' && $('#plist')) e.detail.setRows('#plist', LIST.map(p => ({Player: p.n, Country: p.c, Role: ROLE[p.role], Record: lineStats(p)}))); });

/* a hand that was kept but not advanced when the page closed */
let booted = false;
function boot(d) { if (booted) return; booted = true; if (d?.G) G = d.G; if (d?.cfg) cfg = d.cfg; if (G && !String(G.stamp || '').endsWith('/' + EV)) { G = null; keepGame(); } if (G && !G.key) { G.key = G.day || G.id; G.legacy = !G.day; G.R.stats = true; G.seats.forEach((s, i) => { s.slot = i; }); G.sold = G.sold || 0; } if (G?.hold) { G.hold = 0; G.cards = null; G.turn++; if (G.turn >= G.ord.length) G.turn = G.ord.length; } for (const id of Object.keys(DB.people)) if (bad(DB.people[id].name)) store.put('people', id, {...DB.people[id], name: 'Player'});   /* names saved before the filter existed */
  for (const id of Object.keys(DB.runs)) if (voided(DB.runs[id])) store.del('runs', id);
  for (const id of Object.keys(DB.people)) { const p = DB.people[id]; if (!p.ext && /:00\.000Z$/.test(p.at || '') && p.col === COLS[E.hash(id) % COLS.length]) store.put('people', id, {...p, ext: 1}); }   /* people who came from the shared tables before names were tied to phones */
  for (const id of Object.keys(DB.runs)) if (bad(DB.runs[id].team)) store.put('runs', id, {...DB.runs[id], team: 'XI'});
  render(); store.start(); remote.sync(); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({G, cfg}));
if (hot?.ready) { try { hot.ready(boot); } catch (e) { boot(); } setTimeout(boot, 1500); /* never wait on the viewer for longer than this */ } else boot(hot?.data);
}
