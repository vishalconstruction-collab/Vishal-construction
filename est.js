// एस्टिमेट आणि लोकेशनची गणिते. core.js नंतर लोड होते.
const BRASS = 2.8317, BULK = { sand: 1600, agg: 1500 };   // 1 ब्रास = 2.8317 घनमीटर, सुटे वजन किलो/घनमीटर
const GRADES = { M15: [15, .55], M20: [20, .5], M25: [25, .45], M30: [30, .42], M35: [35, .4], M40: [40, .38] };   // fck, सुरुवातीचा W/C
const EXPO = { mild: ['सौम्य', .55, 300, 20], mod: ['मध्यम', .5, 300, 25], sev: ['तीव्र', .45, 320, 30], vsev: ['अति तीव्र', .45, 340, 35], ext: ['टोकाचे', .4, 360, 40] };   // IS 456 तक्ता 5 (RCC)
const WATER = { 10: 208, 20: 186, 40: 165 }, AIR = { 10: 1.5, 20: 1, 40: .8 }, CEMADJ = { 10: 40, 20: 0, 40: -30 };
const CAV = { 10: [.48, .5, .52, .54], 20: [.6, .62, .64, .66], 40: [.69, .71, .72, .73] };   // झोन 1 ते 4
const SHAPES_AGG = { ang: ['कोनाकार खडी', 0], sub: ['कमी कोनाकार', 10], gra: ['गोटे + फोडलेली खडी', 15], rnd: ['गोल गोटे', 20] };
const MIX0 = { grade: 'M25', wc: .45, exp: 'mild', agg: 20, zone: 2, shape: 'ang', slump: 75, adm: 0, dose: 0, pump: false, gc: 3.15, gca: 2.74, gfa: 2.65, vol: 1 };
function mixDesign(x) {
  const [fck] = GRADES[x.grade], S = fck <= 15 ? 3.5 : fck <= 25 ? 4 : 5, X = fck <= 15 ? 5 : fck <= 25 ? 5.5 : 6.5, E = EXPO[x.exp], warn = [];
  const target = r2(Math.max(fck + 1.65 * S, fck + X)), wc = Math.min(x.wc, E[1]); if (x.wc > E[1]) warn.push(`या वातावरणासाठी W/C ${E[1]} पेक्षा जास्त चालत नाही, म्हणून ${E[1]} घेतले`);
  if (fck < E[3]) warn.push(`या वातावरणात RCC साठी किमान M${E[3]} हवे`);
  let w = (WATER[x.agg] - SHAPES_AGG[x.shape][1]) * (1 + .03 * (x.slump - 50) / 25) * (1 - x.adm / 100);
  const minC = E[2] + CEMADJ[x.agg]; let c = Math.ceil(r3(w / wc)); if (c < minC) c = minC; w = Math.min(w, c * wc);
  if (c > 450) warn.push('सिमेंट 450 किलोपेक्षा जास्त येते. ॲडमिक्स्चर वापरून पाणी कमी करा');
  let ca = CAV[x.agg][x.zone - 1] + (.5 - wc) / .05 * .01; if (x.pump) ca *= .9;
  const ad = c * x.dose / 100, vol = 1 - AIR[x.agg] / 100 - c / x.gc / 1000 - w / 1000 - ad / 1.145 / 1000, CA = vol * ca * x.gca * 1000, FA = vol * (1 - ca) * x.gfa * 1000;
  return { target, wc, w: r2(w), c, fa: Math.round(FA), ca: Math.round(CA), ad: r2(ad), caf: r3(ca), minC, ratio: [1, r2(FA / c), r2(CA / c)], warn };
}
// सळई: मापे मिमी मध्ये
const BARS = {
  st: ['सरळ', 'A', 'M10 30H110'], hk: ['सरळ, दोन हुक', 'A', 'M24 18H14a6 6 0 0 0 0 12h92a6 6 0 0 0 0-12H96'], l: ['L आकार', 'AB', 'M20 8v44h85'], u: ['U आकार', 'AB', 'M20 8v44h80V8'],
  sq: ['चौकोनी रिंग', 'AB', 'M42 24 30 10H92V52H30V10l14 10'], ci: ['गोल रिंग', 'A', 'M60 8a22 22 0 1 0 .1 0'], cr: ['क्रँक (दोन्ही टोके)', 'AD', 'M6 14h22l14 32h36l14-32h22']
};
function cutLen(r) {
  const { shape: s, dia: d } = r, A = +r.A || 0, B = +r.B || 0, D = +r.D || 0;
  const L = { st: A, hk: A + 18 * d, l: A + B - 2 * d, u: A + 2 * B - 4 * d, sq: 2 * (A + B) + 20 * d - 12 * d, ci: Math.PI * A + 20 * d - 6 * d, cr: A + .84 * D - 4 * d }[s];
  return Math.round(L);
}
const barNos = r => r.span && r.gap ? Math.floor(r.span / r.gap) + 1 : +r.per || 0;
function bbsRow(r) { const cut = cutLen(r), n = barNos(r) * (+r.mem || 0), len = r3(cut * n / 1000); return { cut, n, len, kg: r2(len * r.dia * r.dia / 162) } }
function bbsSum(R, waste, rate) { const G = {}; for (const r of R) { const b = bbsRow(r), g = G[r.dia] ||= { dia: r.dia, len: 0, kg: 0 }; g.len += b.len; g.kg += b.kg } return Object.values(G).sort((a, b) => a.dia - b.dia).map(g => { const kg = r2(g.kg * (1 + waste / 100)); return { ...g, len: r2(g.len), kg: r2(g.kg), order: kg, bars: Math.ceil(r3(g.len * (1 + waste / 100) / 12)), amt: r2(kg * rate) } }) }
// मटेरियल दर: सिमेंट/गोणी, वाळू व खडी/ब्रास, वीट/नग, स्टील/किलो, ॲडमिक्स्चर/किलो
const RATES0 = { cement: 380, sand: 6500, agg: 3400, brick: 9.5, steel: 62, adm: 90 }, RATEN = { cement: 'सिमेंट ₹/गोणी', sand: 'वाळू ₹/ब्रास', agg: 'खडी ₹/ब्रास', brick: 'वीट ₹/नग', steel: 'स्टील ₹/किलो', adm: 'ॲडमिक्स्चर ₹/किलो' };
const WORKS = {
  p148: { n: 'PCC 1:4:8', u: 'cum', m: [1, 4, 8], mi: .1, he: 1.6, mc: 150 }, p136: { n: 'PCC 1:3:6', u: 'cum', m: [1, 3, 6], mi: .1, he: 1.6, mc: 150 },
  r124: { n: 'RCC 1:2:4', u: 'cum', m: [1, 2, 4], mi: .4, he: 2.5, mc: 250, st: 90, sh: 1200 }, r153: { n: 'RCC 1:1.5:3', u: 'cum', m: [1, 1.5, 3], mi: .4, he: 2.5, mc: 250, st: 100, sh: 1200 },
  brk: { n: 'वीटकाम 1:6', u: 'cum', m: [1, 6, 0], mi: .9, he: 1.5, mc: 0, bk: 500 }, pl4: { n: 'प्लास्टर 12 मिमी, 1:4', u: 'sqm', m: [1, 4, 0], mi: .09, he: .12, mc: 0 }
};
// x: {mi,he,mc,st,sh,waste,ohp}, R: मटेरियल दर, wm/wh: मिस्त्री/हेल्पर रोज
function rateOf(k, x, R, wm, wh) {
  const W = WORKS[k], [a, b, c] = W.m, t = a + b + c, L = [], add = (n, q, u, r) => q && L.push({ n, q: r4(q), u, r, amt: r2(r4(q) * r) });
  // कोरडे प्रमाण: काँक्रीट 1.54; वीटकाम मसाला (1 - 500 विटा) × 1.33; प्लास्टर 12 मिमी + 20% × 1.33
  const dry = W.bk ? (1 - W.bk * .19 * .09 * .09) * 1.33 : k === 'pl4' ? .012 * 1.2 * 1.33 : 1.54, g = 1 + x.waste / 100;
  add('सिमेंट', dry * a / t * 1440 / 50 * g, 'गोणी', R.cement); add('वाळू', dry * b / t / BRASS * g, 'ब्रास', R.sand); add('खडी', dry * c / t / BRASS * g, 'ब्रास', R.agg); add('विटा', (W.bk || 0) * g, 'नग', R.brick); add('स्टील', (x.st || 0) * g, 'किलो', R.steel);
  add('मिस्त्री', x.mi, 'दिवस', wm); add('हेल्पर', x.he, 'दिवस', wh); add('मशीन व इतर', x.mc ? 1 : 0, 'ठोक', x.mc); add('शटरिंग', x.sh ? 1 : 0, 'ठोक', x.sh);
  const base = r2(sum(L, l => l.amt)), ohp = r2(base * x.ohp / 100); return { L, base, ohp, rate: r2(base + ohp) };
}
const RMC0 = { lab: 450, mach: 180, sw: 3, pump: 250, rw: 2, rows: [{ g: 'M20', q: 40, r: 5000 }, { g: 'M25', q: 120, r: 5300 }, { g: 'M30', q: 30, r: 5700 }] };
function siteMix(g, mix, R, o) { const m = mixDesign({ ...mix, grade: g, wc: GRADES[g][1] }), mat = m.c / 50 * R.cement + m.fa / BULK.sand / BRASS * R.sand + m.ca / BULK.agg / BRASS * R.agg + m.ad * R.adm; return r2(mat * (1 + o.sw / 100) + o.lab + o.mach) }
function rmcCompare(o, mix, R) { const L = o.rows.map(x => { const s = siteMix(x.g, mix, R, o), m = r2(x.r * (1 + o.rw / 100) + o.pump); return { ...x, s, m, st: r2(s * x.q), mt: r2(m * x.q) } }), s = r2(sum(L, l => l.st)), m = r2(sum(L, l => l.mt)); return { L, s, m, diff: r2(m - s) } }
function boqSum(R, p) { const base = r2(sum(R, r => r2(r.q * r.rate))), cont = r2(base * p.cont / 100), prof = r2((base + cont) * p.prof / 100), gst = r2((base + cont + prof) * p.gst / 100); return { base, cont, prof, gst, total: r0(base + cont + prof + gst) } }
const r4 = n => Math.round(n * 1e4) / 1e4;
const distM = (a, b, c, d) => { const k = Math.PI / 180, x = Math.sin((c - a) * k / 2) ** 2 + Math.cos(a * k) * Math.cos(c * k) * Math.sin((d - b) * k / 2) ** 2; return Math.round(12742000 * Math.asin(Math.sqrt(x))) };
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m };

const CFG0 = { loc: 'opt', radius: 100, start: '09:00', grace: 15, photo: 'opt', pay: true };
// जुन्या डेटात नवीन भाग जोडणे. जुने काहीही बदलत नाही.
function upgrade(S) {
  S.cfg = { ...CFG0, ...S.cfg }; S.punch ||= {}; S.mlog ||= []; S.reqs ||= []; const had = S.est; S.est = { proj: [], boq: [], bbs: [], waste: 3, mix: {}, rates: {}, rmc: null, ra: {}, ...S.est };
  S.est.mix = { ...MIX0, ...S.est.mix }; S.est.rates = { ...RATES0, ...S.est.rates }; S.est.rmc ||= JSON.parse(JSON.stringify(RMC0));
  if (!S.est.proj.length) S.est.proj.push({ id: 'e0', name: S.sample ? 'नमुना घर, 1000 चौ.फूट' : 'पहिले एस्टिमेट', cont: 3, prof: 10, gst: 0 });
  if (S.sample && !had) {
    const e = S.est, b = (i, name, unit, desc, nos, l, bb, h, rate, x = {}) => { const r = { id: 'q' + i, proj: 'e0', name, unit, desc, nos, l, b: bb, h, dia: 0, mu: UNITS[unit].b, minus: false, rate, ...x }; r.q = qtyOf(unit, r); e.boq.push(r) };
    b(1, 'पायाची खोदाई', 'cum', '9 फूटिंग', 9, 1.5, 1.5, 1.5, 210); b(2, 'PCC 1:4:8', 'cum', 'फूटिंगखाली', 9, 1.5, 1.5, .1, 4200); b(3, 'RCC M20', 'cum', 'फूटिंग', 9, 1.2, 1.2, .35, 8600); b(4, 'RCC M20', 'cum', 'कॉलम', 9, .3, .23, 3.6, 8600); b(5, 'RCC M20', 'cum', 'स्लॅब', 1, 10.5, 9, .125, 8600); b(6, 'वीटकाम 1:6', 'cum', 'बाह्य भिंती', 1, 39, .23, 3, 7100); b(7, 'वीटकाम 1:6', 'cum', 'वजा: दरवाजे, खिडक्या', 6, 1.2, .23, 1.35, 7100, { minus: true });
    e.bbs = [{ id: 'z1', proj: 'e0', name: 'फूटिंग जाळी', shape: 'st', dia: 10, A: 1100, B: 0, D: 0, mem: 9, per: 16, span: 0, gap: 0 }, { id: 'z2', proj: 'e0', name: 'कॉलम उभी सळई', shape: 'l', dia: 12, A: 4200, B: 300, D: 0, mem: 9, per: 6, span: 0, gap: 0 }, { id: 'z3', proj: 'e0', name: 'कॉलम रिंग', shape: 'sq', dia: 8, A: 220, B: 150, D: 0, mem: 9, per: 0, span: 3600, gap: 150 }, { id: 'z4', proj: 'e0', name: 'स्लॅब मुख्य सळई', shape: 'cr', dia: 10, A: 9000, B: 0, D: 85, mem: 1, per: 0, span: 10400, gap: 150 }];
    S.sites.forEach((s, i) => { if (!s.lat) { s.lat = r3(19.98 + i * .02); s.lng = r3(73.76 + i * .02) } });
    const T = today(), W = S.workers.filter(w => w.site === 's4' && S.att[T]?.[w.id]?.[0]).slice(0, 12), P = S.punch[T] = {}; W.forEach((w, i) => { const no = i === 5, d = i === 8 ? 640 : 12 + i * 7; P[w.id] = { i: '0' + (i === 3 ? '9:32' : '8:' + (41 + i)), lat: 0, lng: 0, dist: no ? null : d, st: no ? 'no' : d > 100 ? 'far' : 'in', late: i === 3, demo: 1 } });
    if (W[1]) S.reqs.push({ id: 'g1', k: 'adv', w: W[1].id, date: T, amt: 1500, note: 'घरखर्च', st: 'new' }, { id: 'g2', k: 'leave', w: W[2].id, date: T, from: addDays(T, 2), to: addDays(T, 3), note: 'गावी जाणे', st: 'new' });
  }
  const cut = addDays(today(), -7); for (const d in S.punch) if (d < cut) for (const w in S.punch[d]) delete S.punch[d][w].ph;
  return S;
}
if (typeof module !== 'undefined') module.exports = { mixDesign, cutLen, bbsRow, bbsSum, rateOf, siteMix, rmcCompare, boqSum, distM, upgrade, MIX0, RATES0, RMC0, WORKS };
