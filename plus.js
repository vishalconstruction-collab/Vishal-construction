// नवीन भागांची गणिते, डेटाचे तुकडे (बदलाची नोंद आणि सिंकसाठी). est.js नंतर लोड होते.
const COLS = ['sites', 'items', 'mb', 'bills', 'workers', 'pays', 'exps', 'recs', 'mat', 'reps', 'reqs', 'mlog', 'sup', 'spay', 'subs', 'subw', 'subp', 'mach', 'mlogs', 'rem', 'docs', 'log'], ECOLS = ['proj', 'boq', 'bbs'], DAYS = ['att', 'punch'], ONES = ['firm', 'types', 'cfg'], EMISC = ['waste', 'mix', 'rates', 'rmc', 'ra'];
const WORKERS_OUT = { outE: 5, outA: 20, tol: 7 };
function flat(S) {   // key -> JSON
  const F = new Map(); for (const c of COLS) for (const x of S[c] || []) F.set(c + '/' + x.id, JSON.stringify(x));
  for (const c of ECOLS) for (const x of S.est[c]) F.set('est.' + c + '/' + x.id, JSON.stringify(x)); for (const c of DAYS) for (const d in S[c]) F.set(c + '/' + d, JSON.stringify(S[c][d]));
  for (const c of ONES) F.set('one/' + c, JSON.stringify(S[c])); for (const c of EMISC) F.set('misc/' + c, JSON.stringify(S.est[c])); return F;
}
function flatDiff(A, B) {   // [key, जुने, नवीन]; हजेरी कामगारनिहाय
  const o = []; for (const k of new Set([...A.keys(), ...B.keys()])) { const a = A.get(k), b = B.get(k); if (a === b) continue; const [c, d] = k.split('/');
    if (DAYS.includes(c)) { const x = a ? JSON.parse(a) : {}, y = b ? JSON.parse(b) : {}; for (const w of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[w]) !== JSON.stringify(y[w])) o.push([`${k}/${w}`, x[w] ?? null, y[w] ?? null]) }
    else o.push([k, a ? JSON.parse(a) : null, b ? JSON.parse(b) : null]) } return o;
}
function getK(S, k) { const [c, i, w] = k.split('/'); if (DAYS.includes(c)) return S[c][i]?.[w] ?? null; if (c === 'one') return S[i]; if (c === 'misc') return S.est[i]; return (c.startsWith('est.') ? S.est[c.slice(4)] : S[c])?.find(x => x.id === i) ?? null }
function setK(S, k, v) {
  const [c, i, w] = k.split('/'); if (DAYS.includes(c)) { const D = S[c][i] ||= {}; if (v) D[w] = v; else delete D[w]; if (!Object.keys(D).length) delete S[c][i]; return }
  if (c === 'one') { if (ONES.includes(i)) S[i] = v; return } if (c === 'misc') { if (EMISC.includes(i)) S.est[i] = v; return }
  const e = c.startsWith('est.'), n = e ? c.slice(4) : c; if (!(e ? ECOLS : COLS).includes(n)) return; const A = e ? S.est[n] : S[n], j = A.findIndex(x => x.id === i); if (v) { if (j < 0) A.push(v); else A[j] = v } else if (j >= 0) A.splice(j, 1);
}

// मटेरियल तपासणी: मंजूर मोजमापाला किती लागायला हवे होते
const RECS = { '': 'माहिती नाही', M15: 'काँक्रीट M15', M20: 'काँक्रीट M20', M25: 'काँक्रीट M25', M30: 'काँक्रीट M30', M35: 'काँक्रीट M35', M40: 'काँक्रीट M40', p148: 'PCC 1:4:8', p136: 'PCC 1:3:6', brk: 'वीटकाम 1:6', pl4: 'प्लास्टर 12 मिमी, 1:4', steel: 'स्टील', none: 'मटेरियल लागत नाही' };
function recOf(i) {
  if (i.rec != null && i.rec !== '') return i.rec; const n = i.name; if (UNITS[i.unit].steel) return 'steel'; const g = n.match(/M\s?(15|20|25|30|35|40)\b/i); if (g && i.unit === 'cum') return 'M' + g[1];
  if (/1:4:8/.test(n)) return 'p148'; if (/1:3:6|M\s?10|PCC/i.test(n) && i.unit === 'cum') return 'p136'; if (/वीट|brick/i.test(n) && i.unit === 'cum') return 'brk'; if (/प्लास्टर|plaster/i.test(n) && i.unit === 'sqm') return 'pl4'; if (/खोद|excav|भराव/i.test(n)) return 'none'; return '';
}
const MATK = { cement: ['सिमेंट', 'गोणी', /सिमेंट|सीमेंट|cement/i], sand: ['वाळू', 'ब्रास', /वाळू|रेत|sand/i], agg: ['खडी', 'ब्रास', /खडी|गिट्टी|aggregate/i], brick: ['विटा', 'नग', /विटा|वीट|ईंट|brick/i], steel: ['स्टील', 'किलो', /स्टील|सळई|सरिया|steel/i] };
const toBase = (k, q, u) => k === 'cement' ? (/किलो|kg/i.test(u) ? q / 50 : /टन|ton|mt/i.test(u) ? q * 20 : q) : k === 'brick' ? (/हजार|1000|हज़ार/.test(u) ? q * 1000 : q) : k === 'steel' ? (/टन|ton|mt/i.test(u) ? q * 1000 : q) : /घन|cum/i.test(u) ? q / BRASS : q;
function matNeed(rec, q, mix) {
  const N = { cement: 0, sand: 0, agg: 0, brick: 0, steel: 0 }; if (GRADES[rec]) { const m = mixDesign({ ...mix, grade: rec, wc: GRADES[rec][1] }); N.cement = m.c / 50 * q; N.sand = m.fa / BULK.sand / BRASS * q; N.agg = m.ca / BULK.agg / BRASS * q }
  else if (WORKS[rec]) for (const l of rateOf(rec, { waste: 0, ohp: 0, mi: 0, he: 0, mc: 0, st: 0, sh: 0 }, RATES0, 0, 0).L) for (const k in MATK) if (MATK[k][0] === l.n) N[k] = l.q * q; return N;
}
function matCheck(S, s, tol) {
  const need = { cement: 0, sand: 0, agg: 0, brick: 0, steel: 0 }, used = { ...need }, skip = [], C = mk(S);
  for (const l of C.lines(s)) { const i = S.items.find(x => x.id === l.item), q = r3(sum(C.rowsOf(i.id).filter(m => m.ok), m => m.q)), r = recOf(i); if (!q) continue; if (!r) skip.push(i.name); else if (r === 'steel') need.steel += i.unit === 'mt' ? q * 1000 : q; else if (r !== 'none') { const n = matNeed(r, q, S.est.mix); for (const k in n) need[k] += n[k] } }
  for (const m of S.mat) if (m.site === s && m.t === 'out') for (const k in MATK) if (MATK[k][2].test(m.name)) { used[k] += toBase(k, m.q, m.unit); break }
  return { skip, rows: Object.keys(MATK).filter(k => need[k] || used[k]).map(k => { const d = used[k] - need[k], p = need[k] ? d / need[k] * 100 : null; return { k, n: MATK[k][0], u: MATK[k][1], need: r2(need[k]), used: r2(used[k]), diff: r2(d), pct: p, st: p == null ? 'na' : p > tol ? 'more' : p < -tol ? 'less' : 'ok' } }) };
}
// सप्लायर व सब-कॉन्ट्रॅक्टर बाकी
const supBal = (S, id) => { const buy = r2(sum(S.mat.filter(m => m.t === 'in' && m.sup === id), m => r2(m.q * m.rate))), paid = r2(sum(S.spay.filter(p => p.sup === id), p => p.amt)); return { buy, paid, due: r2(buy - paid) } };
const subBal = (S, id) => { const W = S.subw.filter(w => w.sub === id), work = r2(sum(W, w => w.amt)), ret = r2(sum(W, w => w.amt * (w.ret || 0) / 100)), P = S.subp.filter(p => p.sub === id), paid = r2(sum(P.filter(p => p.k !== 'ret'), p => p.amt)), retp = r2(sum(P.filter(p => p.k === 'ret'), p => p.amt)); return { work, ret: r2(ret - retp), paid, due: r2(work - ret - paid) } };
// मशीन: तास, डिझेल आणि सरासरी
function machUse(S, id) { const L = S.mlogs.filter(l => l.mach === id), h = r2(sum(L, l => l.hrs)), d = r2(sum(L, l => l.ltr)), avg = h ? r2(d / h) : 0; return { h, d, avg, odd: L.filter(l => l.hrs && L.length > 2 && avg && l.ltr / l.hrs > avg * 1.25).map(l => l.id) } }
const daysTo = d => Math.round((toD(d) - toD(today())) / 864e5);
const REMK = ['कामाची मुदत', 'बँक गॅरंटी', 'विमा', 'डिपॉझिट परत', 'परवाना', 'बिल पाठवणे', 'इतर'];
function reminders(S) { const L = S.rem.filter(r => !r.done).map(r => ({ ...r })); for (const s of S.sites) if (!s.closed && s.end && !S.rem.some(r => r.site === s.id && r.kind === REMK[0])) L.push({ id: '', site: s.id, kind: REMK[0], date: s.end, auto: 1 }); return L.sort((a, b) => a.date.localeCompare(b.date)).map(r => ({ ...r, left: daysTo(r.date) })) }

function upgrade2(S) {
  if (S.firm === 'SM Construction') S.firm = 'Vishal Construction'; for (const c of COLS) S[c] ||= []; S.users ||= []; S.cfg = { ...WORKERS_OUT, ...S.cfg };
  if (S.sample && !S.plus) {
    const T = today(), ago = k => addDays(T, -k), one = (n, u) => S.mat.filter(m => m.t === 'in' && m.name === n && (!u || m.site === u));
    S.sup.push({ id: 'v1', name: 'नमुना सिमेंट एजन्सी', mob: '' }, { id: 'v2', name: 'नमुना स्टील ट्रेडर्स', mob: '' }, { id: 'v3', name: 'नमुना वाळू-खडी सप्लायर', mob: '' }); one('सिमेंट').forEach(m => m.sup = 'v1'); one('स्टील').forEach(m => m.sup = 'v2'); [...one('वाळू'), ...one('खडी')].forEach(m => m.sup = 'v3');
    S.spay.push({ id: 'vp1', sup: 'v1', date: ago(10), amt: 3000000, mode: 'बँक', note: '' }, { id: 'vp2', sup: 'v2', date: ago(9), amt: 2000000, mode: 'बँक', note: '' }, { id: 'vp3', sup: 'v3', date: ago(8), amt: 2500000, mode: 'चेक', note: '' });
    S.subs.push({ id: 'u1', name: 'नमुना प्लंबिंग वर्क्स', work: 'प्लंबिंग', mob: '' }, { id: 'u2', name: 'नमुना सेंटरिंग टोळी', work: 'शटरिंग', mob: '' });
    S.subw.push({ id: 'uw1', sub: 'u2', site: 's1', date: ago(6), desc: 'पहिला स्लॅब शटरिंग', q: 840, unit: 'चौ.मीटर', rate: 95, amt: 79800, ret: 5 }, { id: 'uw2', sub: 'u1', site: 's5', date: ago(5), desc: 'तळमजला पाईपलाईन', q: 1, unit: 'ठोक', rate: 60000, amt: 60000, ret: 0 }); S.subp.push({ id: 'up1', sub: 'u2', site: 's1', date: ago(4), amt: 40000, k: 'pay', note: '' });
    S.mach.push({ id: 'k1', name: 'JCB', own: 'rent', rate: 1200 }, { id: 'k2', name: 'काँक्रीट मिक्सर', own: 'own', rate: 0 }); [[9, 8, 40], [8, 7, 36], [6, 8, 41], [4, 6, 45], [2, 8, 39]].forEach((x, i) => S.mlogs.push({ id: 'kl' + i, mach: 'k1', site: 's1', date: ago(x[0]), hrs: x[1], ltr: x[2], note: '' })); [[7, 6, 9], [5, 7, 10], [3, 6, 9]].forEach((x, i) => S.mlogs.push({ id: 'km' + i, mach: 'k2', site: 's2', date: ago(x[0]), hrs: x[1], ltr: x[2], note: '' }));
    S.rem.push({ id: 'n1', site: 's1', kind: 'बँक गॅरंटी', date: addDays(T, 9), note: 'नमुना', done: false }, { id: 'n2', site: 's2', kind: 'विमा', date: addDays(T, 24), note: 'नमुना', done: false }, { id: 'n3', site: 's3', kind: 'बिल पाठवणे', date: ago(2), note: 'नमुना', done: false });
    const x = { id: 'ix1', site: 's1', no: 'E1', name: 'जादा खोदाई (टेंडरबाहेर)', unit: 'cum', qty: 0, rate: 210, extra: true, exok: false, ref: '' }; S.items.push(x); const m = { id: 'mx1', item: 'ix1', date: ago(3), desc: 'उत्तर बाजू जास्त खोली', nos: 1, l: 20, b: 6, h: 1, mu: 'm', dia: 0, minus: false, ok: true, bill: null }; m.q = qtyOf('cum', m); S.mb.push(m);
    for (const s of S.sites) { const v = mk(S).siteValue(s); s.bud = { lab: Math.round(v * .3), mat: Math.round(v * .42), sub: Math.round(v * .06), exp: Math.round(v * .08) } }
  }
  S.plus = 1; return S;
}
if (typeof module !== 'undefined') module.exports = { flat, flatDiff, getK, setK };
