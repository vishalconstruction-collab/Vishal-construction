// हिशोबाचे सर्व नियम इथे आहेत. स्क्रीनचा कोड app.js मध्ये आहे.
// अचूक राउंडिंग: अर्धा पैसा नेहमी वर, वजा रकमेतही तसेच. बायनरी अपूर्णांकाची सूक्ष्म चूक (0.5 च्या अगदी जवळ) दुरुस्त करते.
const rd = (n, k) => { const y = Math.abs(n) * k, z = Math.floor(y + .5 + 1e-6 + y * 1e-15) / k; return n < 0 && z ? -z : z };
const r2 = n => rd(n, 100), r0 = n => rd(n, 1);
const r3 = n => rd(n, 1000);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const toD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) };
const addDays = (s, n) => { const d = toD(s); d.setDate(d.getDate() + n); return iso(d) };
const today = () => iso(new Date());
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

// युनिट: किती मापे लागतात, आणि मोजण्याचे मूळ एकक
const UNITS = {
  cum: { n: 'घनमीटर', d: 3, b: 'm' }, sqm: { n: 'चौ.मीटर', d: 2, b: 'm' }, rmt: { n: 'रनिंग मीटर', d: 1, b: 'm' },
  cft: { n: 'घनफूट', d: 3, b: 'ft' }, brass: { n: 'ब्रास', d: 3, b: 'ft', div: 100 }, sqft: { n: 'चौ.फूट', d: 2, b: 'ft' },
  rft: { n: 'रनिंग फूट', d: 1, b: 'ft' }, nos: { n: 'नग', d: 0 }, kg: { n: 'किलो (स्टील)', d: 1, b: 'm', steel: 1 },
  mt: { n: 'टन (स्टील)', d: 1, b: 'm', steel: 1, div: 1000 }, ls: { n: 'ठोक', d: 0 }
};
// एका मोजमाप ओळीचे परिमाण. m: {nos,l,b,h,dia,mu:'m'|'ft',minus}
function qtyOf(unit, m) {
  const U = UNITS[unit]; let q = +m.nos || 0;
  const k = !U.b || m.mu === U.b ? 1 : m.mu === 'ft' ? .3048 : 1 / .3048;
  if (U.d > 0) q *= (+m.l || 0) * k;
  if (U.d > 1) q *= (+m.b || 0) * k;
  if (U.d > 2) q *= (+m.h || 0) * k;
  if (U.steel) q *= (+m.dia || 0) ** 2 / 162;
  if (U.div) q /= U.div;
  return r3(m.minus ? -q : q);
}
const DED = [['sd', 'सिक्युरिटी डिपॉझिट'], ['it', 'इन्कम टॅक्स TDS'], ['gt', 'GST TDS'], ['cess', 'कामगार सेस']];
// gross: दराने आलेली रक्कम, t: साईटचे टक्के, other: इतर कपात ₹
function billCalc(gross, t, other) {
  const work = r2(gross * (1 + (+t.pct || 0) / 100)), gst = r2(work * (+t.gst || 0) / 100);
  const ded = {}; let td = 0;
  for (const [k] of DED) { ded[k] = r2(work * (+t[k] || 0) / 100); td += ded[k] }
  other = r2(+other || 0); td = r2(td + other);
  return { gross: r2(gross), work, gst, ded, other, td, net: r0(work + gst - td) };
}

const mk = S => {   // S = सर्व डेटा
  const by = (a, id) => S[a].find(x => x.id === id);
  const itemsOf = s => S.items.filter(i => i.site === s);
  const bl = i => !i.extra || i.exok;   // मंजुरी नसलेले जादा काम बिलात येत नाही
  const rowsOf = i => S.mb.filter(m => m.item === i);
  const openRows = s => { const ids = new Set(itemsOf(s).filter(bl).map(i => i.id)); return S.mb.filter(m => ids.has(m.item) && m.ok && !m.bill) };
  const siteValue = s => { const it = itemsOf(s.id).filter(bl); return it.length ? r2(sum(it, i => r2(i.qty * i.rate)) * (1 + (+s.pct || 0) / 100)) : +s.value || 0 };
  const lines = s => itemsOf(s).map(i => {
    const R = rowsOf(i.id).filter(m => m.ok), prev = r3(sum(R.filter(m => m.bill), m => m.q)), all = r3(sum(R.filter(m => !m.bill), m => m.q)), cur = bl(i) ? all : 0;
    return { item: i.id, no: i.no, name: i.name, unit: i.unit, rate: i.rate, prev, cur, upto: r3(prev + all), tq: i.extra ? 0 : i.qty, amt: r2(cur * i.rate), ...(i.extra ? { extra: true, exok: !!i.exok, hold: bl(i) ? 0 : r2(all * i.rate) } : {}) };
  });
  const preview = (s, other) => { const L = lines(s.id).filter(l => openRows(s.id).some(m => m.item === l.item)); return { lines: L, ...billCalc(sum(L, l => l.amt), s, other) } };
  const makeBill = (s, date, other, id) => {
    const p = preview(s, other); if (!p.lines.length || p.net <= 0) return null;
    const no = Math.max(0, ...S.bills.filter(b => b.site === s.id).map(b => b.no)) + 1;
    const b = { id, site: s.id, no, date, t: { pct: +s.pct || 0, gst: +s.gst || 0, sd: +s.sd || 0, it: +s.it || 0, gt: +s.gt || 0, cess: +s.cess || 0 }, ...p };
    for (const m of openRows(s.id)) m.bill = id;
    S.bills.push(b); return b;
  };
  const lastBill = s => S.bills.filter(b => b.site === s).sort((a, b) => b.no - a.no)[0];
  const dropBill = id => { const b = by('bills', id); if (!b || lastBill(b.site).id !== id) return false; for (const m of S.mb) if (m.bill === id) m.bill = null; S.bills = S.bills.filter(x => x.id !== id); return true };
  const wage = a => r2(a[0] * a[3] + a[1] * a[3] / 8);   // हजेरी × दर + OT तास × दर/8, रोजची मजुरी पैशापर्यंत; म्हणून सर्व बेरजा तंतोतंत जुळतात
  // कामगाराचा पगार: मागील बाकी + या काळातील कमाई − उचल − दिलेला पगार
  const payroll = (from, to, ids) => {
    const P = {}; for (const id of ids) P[id] = { full: 0, half: 0, abs: 0, days: 0, ot: 0, earn: 0, adv: 0, paid: 0, prev: 0 };
    for (const d in S.att) { if (d > to) continue; const A = S.att[d], old = d < from;
      for (const id in A) { const p = P[id]; if (!p) continue; const a = A[id], w = wage(a);
        if (old) p.prev += w; else { p.earn += w; p.days += a[0]; p.ot += a[1]; a[0] === 1 ? p.full++ : a[0] ? p.half++ : p.abs++ } } }
    for (const x of S.pays) { const p = P[x.w]; if (!p || x.date > to) continue; if (x.date < from) p.prev -= x.amt; else p[x.k] += x.amt }
    for (const id in P) { const p = P[id]; for (const k of ['earn', 'adv', 'paid', 'prev']) p[k] = r2(p[k]); p.due = r2(p.prev + p.earn - p.adv - p.paid) }
    return P;
  };
  const labourCost = () => { const c = {}; for (const d in S.att) for (const id in S.att[d]) { const a = S.att[d][id]; c[a[2]] = (c[a[2]] || 0) + wage(a) } return c };
  const books = () => { const lab = labourCost(); return S.sites.map(s => {
    const B = S.bills.filter(b => b.site === s.id), f = (k, g) => r2(sum(S[k].filter(x => x.site === s.id), g));
    const billed = r2(sum(B, b => b.work)), un = r2(sum(lines(s.id), l => l.amt) * (1 + (+s.pct || 0) / 100));
    const net = sum(B, b => b.net), rec = f('recs', x => x.k === 'sd' ? 0 : x.amt), sdHeld = r2(sum(B, b => b.ded.sd) - f('recs', x => x.k === 'sd' ? x.amt : 0));
    const labour = r2(lab[s.id] || 0), mat = f('mat', x => x.t === 'in' ? r2(x.q * x.rate) : 0), exp = f('exps', x => x.amt), sub = f('subw', x => x.amt), hold = r2(sum(lines(s.id), l => l.hold || 0));
    const cuts = r2(sum(B, b => b.ded.cess + b.other)), cost = r2(labour + mat + sub + exp + cuts), done = r2(billed + un), value = siteValue(s);
    return { s, billed, un, done, net, rec, due: r2(net - rec), sdHeld, tax: r2(sum(B, b => b.ded.it + b.ded.gt)), labour, mat, sub, exp, cuts, cost, hold, profit: r2(done - cost), value, pc: value ? Math.min(100, done / value * 100) : 0 };
  }) };
  const stock = s => { const M = {}; for (const x of S.mat) if (x.site === s) { const m = M[x.name + '|' + x.unit] ||= { name: x.name, unit: x.unit, in: 0, out: 0, val: 0 }; if (x.t === 'in') { m.in += x.q; m.val += x.q * x.rate } else m.out += x.q }
    return Object.values(M).map(m => ({ ...m, in: r3(m.in), out: r3(m.out), bal: r3(m.in - m.out), low: m.in - m.out < m.in * .1 })) };
  return { by, itemsOf, rowsOf, openRows, siteValue, lines, preview, makeBill, lastBill, dropBill, wage, payroll, books, stock };
};

const TYPES = [['मिस्त्री', 900], ['हेल्पर', 550], ['सेंटरिंग कारागीर', 850], ['फिटर (स्टील)', 850], ['बेलदार', 600], ['प्लास्टर कारागीर', 900], ['टाइल्स कारागीर', 950], ['प्लंबर', 900], ['इलेक्ट्रिशियन', 900], ['पेंटर', 800], ['मशीन ऑपरेटर', 1000], ['ड्रायव्हर', 800], ['वॉचमन', 500], ['सुपरवायझर', 1100]];
const emptyData = () => ({ v: 1, firm: 'Vishal Construction', types: TYPES.map(([n, r]) => ({ n, r })), sites: [], items: [], mb: [], bills: [], workers: [], att: {}, pays: [], exps: [], recs: [], mat: [], reps: [], sup: [], spay: [], subs: [], subw: [], subp: [], mach: [], mlogs: [], rem: [], docs: [], log: [], users: [], sample: false });

function sampleData() {
  const S = emptyData(); S.sample = true; let n = 0, sd = 7; const id = p => p + (++n), rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, T = today(), ago = k => addDays(T, -k);
  const G = { gst: 18, sd: 2, it: 2, gt: 2, cess: 1 }, P = { gst: 0, sd: 0, it: 0, gt: 0, cess: 0 };
  S.sites = [
    { id: 's1', name: 'शाळा इमारत, नमुना गाव', kind: 'govt', client: 'सार्वजनिक बांधकाम विभाग', start: ago(75), end: addDays(T, 240), pct: -3, ...G },
    { id: 's2', name: 'काँक्रीट रस्ता 1.2 किमी', kind: 'govt', client: 'जिल्हा परिषद', start: ago(60), end: addDays(T, 150), pct: 0, ...G },
    { id: 's3', name: 'पाण्याची टाकी', kind: 'govt', client: 'ग्रामपंचायत', start: ago(45), end: addDays(T, 120), pct: -6, ...G },
    { id: 's4', name: 'बंगला, नमुना नगर', kind: 'pvt', client: 'घरमालक (नमुना)', start: ago(50), end: addDays(T, 160), pct: 0, ...P },
    { id: 's5', name: 'अपार्टमेंट, विंग A', kind: 'pvt', client: 'बिल्डर (नमुना)', start: ago(70), end: addDays(T, 300), pct: 0, ...P }];
  const it = (site, no, name, unit, qty, rate) => { const x = { id: id('i'), site, no, name, unit, qty, rate }; S.items.push(x); return x };
  const mb = (i, date, desc, nos, l, b, h, x = {}) => { const m = { id: id('m'), item: i.id, date, desc, nos, l, b, h, mu: UNITS[i.unit].b || 'm', dia: 0, minus: false, ok: true, bill: null, ...x }; m.q = qtyOf(i.unit, m); S.mb.push(m) };
  const C = mk(S), site = k => S.sites[k - 1], bill = (k, d) => C.makeBill(site(k), ago(d), 0, id('b'));
  let a = it('s1', '1', 'पायाची खोदाई', 'cum', 1800, 210), b = it('s1', '2', 'PCC M10 काँक्रीट', 'cum', 240, 5400), c = it('s1', '3', 'RCC M25 काँक्रीट', 'cum', 950, 8200), d = it('s1', '4', 'स्टील (सळई)', 'mt', 110, 78000), e = it('s1', '5', 'वीटकाम', 'cum', 620, 7100);
  mb(a, ago(30), 'पाया, पूर्व भाग', 1, 40, 20, 1.5); mb(a, ago(29), 'पाया, पश्चिम भाग', 1, 20, 20, 1.5); mb(b, ago(27), 'पायाखाली PCC', 1, 60, 12, .15); mb(c, ago(24), 'फूटिंग', 48, 2, 2, .5); mb(d, ago(24), 'फूटिंग व कॉलम सळई 16 मिमी', 900, 12, 0, 0, { dia: 16 });
  bill(1, 18);
  mb(c, ago(12), 'तळमजला कॉलम', 48, .45, .45, 3.6); mb(c, ago(6), 'पहिला स्लॅब', 1, 60, 14, .15); mb(c, ago(6), 'वजा: जिना मोकळी जागा', 1, 5, 3, .15, { minus: true }); mb(d, ago(7), 'स्लॅब सळई 12 मिमी', 1200, 12, 0, 0, { dia: 12 }); mb(e, ago(1), 'तळमजला बाह्य भिंती', 2, 60, .23, 3.3, { ok: false });
  a = it('s2', '1', 'GSB थर', 'cum', 3200, 1450); b = it('s2', '2', 'DLC काँक्रीट', 'cum', 1600, 4600); c = it('s2', '3', 'PQC M40 काँक्रीट', 'cum', 4200, 8300); d = it('s2', '4', 'बाजूची गटार', 'rmt', 2400, 3900);
  mb(a, ago(28), 'GSB, 0 ते 1200 मी', 1, 1200, 7.5, .2); mb(b, ago(20), 'DLC, 0 ते 1000 मी', 1, 1000, 7, .1); bill(2, 16);
  mb(c, ago(8), 'PQC, 0 ते 400 मी', 1, 400, 7, .2); mb(d, ago(5), 'गटार, दोन्ही बाजू', 2, 180, 0, 0); bill(2, 3);
  a = it('s3', '1', 'खोदाई', 'cum', 600, 230); b = it('s3', '2', 'RCC M30 काँक्रीट', 'cum', 380, 9800); c = it('s3', '3', 'स्टील (सळई)', 'mt', 52, 79000); d = it('s3', '4', 'वॉटरप्रूफ प्लास्टर', 'sqm', 1100, 480);
  mb(a, ago(27), 'टाकीचा पाया', 1, 16, 16, 1.8); mb(b, ago(18), 'राफ्ट', 1, 14, 14, .45); mb(c, ago(19), 'राफ्ट सळई 16 मिमी', 420, 12, 0, 0, { dia: 16 }); bill(3, 12);
  a = it('s4', '1', 'बांधकाम (मटेरियलसह)', 'sqft', 4200, 1950); b = it('s4', '2', 'कंपाउंड वॉल', 'rft', 260, 1450);
  mb(a, ago(15), 'तळमजला', 1, 45, 30, 0); bill(4, 13); mb(b, ago(4), 'कंपाउंड वॉल, पुढील बाजू', 1, 85, 0, 0);
  a = it('s5', '1', 'RCC व वीटकाम (मटेरियलसह)', 'sqft', 28000, 1650); mb(a, ago(20), 'तळमजला, 2 भाग', 2, 60, 22, 0); bill(5, 17); mb(a, ago(3), 'पहिला मजला, भाग 1', 1, 60, 26, 0);

  const FN = 'राम लक्ष्मण संतोष गणेश महेश सुनील अनिल विजय संजय राजू दत्ता बाळू किरण सचिन अमोल नितीन प्रकाश रमेश सुरेश दिनेश योगेश विलास अशोक कैलास भास्कर'.split(' '), LN = 'पवार जाधव शिंदे मोरे गायकवाड कांबळे चव्हाण साळवे वाघ सोनवणे भोसले राठोड काळे माने खरात बनसोडे निकम आहेर बोरसे ठाकरे'.split(' ');
  const W8 = [70, 190, 45, 40, 50, 25, 12, 10, 8, 10, 10, 12, 8, 10], pool = []; W8.forEach((k, i) => { for (let j = 0; j < k; j++) pool.push(i) });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[pool[i], pool[j]] = [pool[j], pool[i]] }
  const cap = [140, 130, 70, 60, 100]; let k = 0;
  cap.forEach((m, si) => { for (let j = 0; j < m; j++, k++) { const t = TYPES[pool[k]]; S.workers.push({ id: 'w' + (k + 1), no: k + 1, name: FN[k % 25] + ' ' + LN[(Math.floor(k / 25) + k % 25 * 7) % 20], type: t[0], rate: t[1], site: 's' + (si + 1), gang: 'टोळी ' + (si * 3 + j % 3 + 1), mob: '', on: true }) } });
  for (let q = 30; q >= 0; q--) { const dt = ago(q); if (toD(dt).getDay() === 0) continue; const A = S.att[dt] = {};
    for (const w of S.workers) { if (q === 0 && (w.site === 's3' || w.site === 's5')) continue; const x = rnd(), v = x < .86 ? 1 : x < .92 ? .5 : 0; A[w.id] = [v, v === 1 && rnd() < .12 ? 2 : 0, w.site, w.rate] } }
  for (const w of S.workers) if (rnd() < .3) S.pays.push({ id: id('p'), w: w.id, date: ago(3 + Math.floor(rnd() * 18)), k: 'adv', amt: 500 * (1 + Math.floor(rnd() * 4)), note: '' });
  const pr = C.payroll('2000-01-01', ago(15), S.workers.map(w => w.id)); for (const w of S.workers) { const x = Math.floor(pr[w.id].due / 100) * 100; if (x > 0) S.pays.push({ id: id('p'), w: w.id, date: ago(14), k: 'paid', amt: x, note: '' }) }
  const M = (s, q, name, unit, inn, rate, out) => { S.mat.push({ id: id('x'), site: s, date: ago(q), t: 'in', name, unit, q: inn, rate, note: '' }); S.mat.push({ id: id('x'), site: s, date: ago(Math.max(1, q - 6)), t: 'out', name, unit, q: out, rate: 0, note: '' }) };
  M('s1', 26, 'सिमेंट', 'गोणी', 3000, 330, 2860); M('s1', 25, 'स्टील', 'टन', 16, 61000, 15.2); M('s1', 24, 'वाळू', 'ब्रास', 42, 6500, 33); M('s2', 27, 'सिमेंट', 'गोणी', 5200, 372, 4880); M('s2', 26, 'खडी', 'ब्रास', 520, 3400, 470); M('s2', 20, 'वाळू', 'ब्रास', 210, 6400, 180);
  M('s3', 24, 'सिमेंट', 'गोणी', 780, 380, 700); M('s3', 23, 'स्टील', 'टन', 8, 61000, 7.8); M('s4', 22, 'सिमेंट', 'गोणी', 620, 385, 520); M('s4', 21, 'विटा', 'हजार नग', 34, 9500, 26); M('s5', 24, 'सिमेंट', 'गोणी', 2600, 378, 2310); M('s5', 23, 'स्टील', 'टन', 21, 61500, 17.5); M('s5', 18, 'वाळू', 'ब्रास', 64, 6500, 51);
  [['s1', 22, 'मशीन भाडे', 185000, 'JCB आणि मिक्सर'], ['s1', 10, 'डिझेल', 64000, ''], ['s1', 5, 'वाहतूक', 38000, ''], ['s2', 24, 'मशीन भाडे', 640000, 'पेव्हर, रोलर'], ['s2', 12, 'डिझेल', 410000, ''], ['s2', 6, 'वाहतूक', 220000, ''], ['s3', 20, 'मशीन भाडे', 96000, ''], ['s3', 9, 'इतर', 24000, 'लॅब टेस्ट'], ['s4', 15, 'वाहतूक', 28000, ''], ['s4', 8, 'सब-कॉन्ट्रॅक्टर', 85000, 'प्लंबिंग'], ['s5', 16, 'मशीन भाडे', 210000, 'लिफ्ट, मिक्सर'], ['s5', 7, 'डिझेल', 58000, '']].forEach(x => S.exps.push({ id: id('e'), site: x[0], date: ago(x[1]), cat: x[2], amt: x[3], note: x[4] }));
  const R = (s, no, q, part) => { const bl = S.bills.find(z => z.site === s && z.no === no); S.recs.push({ id: id('r'), site: s, date: ago(q), k: 'bill', amt: Math.round(bl.net * part), mode: 'बँक', note: 'बिल ' + no }) }; R('s1', 1, 6, 1); R('s2', 1, 5, 1); R('s4', 1, 10, .6); R('s5', 1, 9, .75);
  S.reps.push({ id: id('d'), site: 's1', date: ago(1), work: 'तळमजला वीटकाम सुरू, स्लॅब क्युरिंग', prob: 'विटांची गाडी 2 तास उशिरा' }, { id: id('d'), site: 's2', date: ago(1), work: 'गटार काम 40 मीटर', prob: '' });
  return S;
}
if (typeof module !== 'undefined') module.exports = { qtyOf, billCalc, mk, sampleData, emptyData, r2, iso, addDays, today, UNITS };
