const assert = require('assert');
const L = require('../www/logic.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

const cats = { out: ['Miete', 'Lebensmittel', 'Freizeit', 'Abos', 'Sparen', 'Sonstiges'].map(name => ({ name, icon: '•', color: '#999' })), in: [{ name: 'Gehalt' }] };
let id = 0;
const e = (type, title, amount, cat, date, extra) => ({ id: 'e' + ++id, type, title, amount, cat, date, ...extra });
const db = L.migrate({ cats, rec: [], entries: [
  // Oktober
  e('in', 'Gehalt Firma', 2500, 'Gehalt', '2026-10-01'), e('out', 'Miete', 800, 'Miete', '2026-10-01'),
  e('out', 'Aldi', 150, 'Lebensmittel', '2026-10-05'), e('out', 'Rewe', 150, 'Lebensmittel', '2026-10-20'),
  e('out', 'Kino', 60, 'Freizeit', '2026-10-12'), e('out', 'Netflix', 13, 'Abos', '2026-10-15'), e('out', 'Sparplan', 200, 'Sparen', '2026-10-02'),
  e('out', 'Coffee Fellows', 24, 'Sonstiges', '2026-10-09'),
  // November: Lebensmittel +200, Freizeit -60
  e('in', 'Gehalt Firma', 2500, 'Gehalt', '2026-11-01'), e('out', 'Miete', 800, 'Miete', '2026-11-01'),
  e('out', 'Aldi', 350, 'Lebensmittel', '2026-11-05'), e('out', 'Rewe', 150, 'Lebensmittel', '2026-11-20'),
  e('out', 'Netflix', 13, 'Abos', '2026-11-15'), e('out', 'Sparplan', 200, 'Sparen', '2026-11-02'),
  e('out', 'Coffee Fellows', 38, 'Sonstiges', '2026-11-08'), e('out', 'Coffee Fellows Berlin', 9, 'Sonstiges', '2026-11-18'),
] });

t('Migration setzt Standard-Arten', () => { assert.equal(L.catKind(db, 'out', 'Miete'), 'must'); assert.equal(L.catKind(db, 'out', 'Freizeit'), 'lever'); assert.equal(L.catKind(db, 'out', 'Sparen'), 'save'); assert.equal(L.catKind(db, 'out', 'Sonstiges'), null); });
t('Händler-Schlüssel', () => { assert.equal(L.titleKey('ALDI SAGT DANKE 1234'), 'aldi'); assert.equal(L.titleKey('Aldi Süd'), 'aldi'); assert.equal(L.titleKey('Starbucks Berlin'), L.titleKey('Starbucks Hamburg')); assert.equal(L.titleKey('dm-drogerie'), 'dm drogerie'); assert.notEqual(L.titleKey('Deutsche Bahn AG'), L.titleKey('Deutsche Post')); });
t('Monatszahlen: Sparen zählt nicht als Konsum', () => { const s = L.monthStats(db, '2026-11'); assert.equal(s.income, 2500); assert.equal(s.saved, 200); assert.equal(s.spend, 800 + 350 + 150 + 13 + 38 + 9); assert.equal(s.rest, 2500 - s.spend - 200); });
t('Vergleich: Lebensmittel 200 € mehr als im Oktober', () => {
  const c = L.compareMonths(db, '2026-11'), r = c.rows.find(x => x.cat === 'Lebensmittel');
  assert.equal(r.delta, 200); assert.equal(r.cur, 500); assert.equal(r.prev, 300); assert.ok(Math.abs(r.pct - 2 / 3) < 1e-9);
  assert.equal(c.rows[0].cat, 'Lebensmittel'); assert.equal(c.hasPrev, true);
});
t('Hinweise in Klartext', () => {
  const txt = L.insights(db, '2026-11').map(x => x.text.replace(/\u00a0/g, ' '));
  assert.ok(txt.some(x => /^Lebensmittel: 200 € mehr als im Oktober \(\+67 %\)\.$/.test(x)), txt.join(' | '));
  assert.ok(txt.some(x => /^Freizeit: im November nichts ausgegeben \(Oktober: 60 €\)\.$/.test(x)), txt.join(' | '));
  assert.ok(txt.some(x => /^Ausgaben insgesamt: .* mehr als im Oktober/.test(x)));
});
t('Kein Vormonat → keine Hinweise', () => { assert.deepStrictEqual(L.insights(db, '2026-10'), []); });
t('Ranking nach Händlern fasst Namensvarianten zusammen', () => {
  const r = L.ranking(db, '2026-11', { by: 'payee', months: 1 }); const cf = r.rows.find(x => /coffee/i.test(x.label));
  assert.equal(cf.count, 2); assert.equal(cf.amount, 47); assert.equal(r.rows[0].label, 'Miete'); assert.equal(r.rows[0].rank, 1); assert.equal(r.rows[1].label, 'Aldi');
  assert.ok(!r.rows.some(x => x.label === 'Sparplan'), 'Sparen gehört nicht ins Kostenranking');
});
t('Ranking Kategorien und 3 Monate', () => { const r = L.ranking(db, '2026-11', { by: 'cat', months: 3 }); assert.equal(r.rows[0].label, 'Miete'); assert.equal(r.rows[0].amount, 1600); assert.ok(Math.abs(r.rows.reduce((s, x) => s + x.share, 0) - 1) < 1e-9); });
t('Ranking Einzelposten mit Filter', () => { const r = L.ranking(db, '2026-11', { by: 'item', months: 1, kind: 'must' }); assert.equal(r.rows[0].label, 'Miete'); assert.ok(r.rows.every(x => x.kind === 'must')); });
t('Einordnen: Regel gilt für alle gleichnamigen Posten', () => {
  let u = L.unclassified(db, '2026-11'); assert.ok(u.some(x => x.key === 'coffee'));
  L.setRule(db, 'coffee', 'habit');
  assert.equal(L.kindOf(db, db.entries.find(x => x.title === 'Coffee Fellows Berlin')), 'habit');
  u = L.unclassified(db, '2026-11'); assert.ok(!u.some(x => x.key === 'coffee'));
});
t('Eintrag überschreibt Regel', () => { const x = e('out', 'Coffee Fellows', 5, 'Sonstiges', '2026-11-25', { kind: 'lever' }); assert.equal(L.kindOf(db, x), 'lever'); });
t('Muss/Hebel/Gewohnheit-Aufteilung', () => { const k = L.kindBreakdown(db, '2026-11'); const get = n => k.parts.find(p => p.kind === n).amount; assert.equal(get('must'), 800 + 500); assert.equal(get('lever'), 13); assert.equal(get('habit'), 47); assert.equal(k.potential, 60); assert.ok(Math.abs(k.parts.reduce((s, p) => s + p.share, 0) - 1) < 1e-9); });
t('Gewohnheiten-Frage', () => {
  const due = L.habitsDue(db, '2026-11', '2026-11-30'); assert.equal(due.length, 1); assert.equal(due[0].key, 'coffee'); assert.equal(due[0].avg, 23.67);
  db.habits['coffee'] = { answer: 'cut', date: '2026-11-30', base: 23.67 };
  assert.equal(L.habitsDue(db, '2026-11', '2026-12-15').length, 0, 'entschieden → erst nach 90 Tagen wieder fragen');
  assert.equal(L.habitsDue(db, '2026-11', '2027-03-15').length, 1);
  assert.equal(L.habitSavings(db, '2026-11'), 23.67);
  db.habits['coffee'] = { answer: 'later', date: '2026-11-30', base: 23.67 };
  assert.equal(L.habitsDue(db, '2026-11', '2026-12-15').length, 0, '„später“ → 30 Tage Ruhe');
  assert.equal(L.habitsDue(db, '2026-11', '2026-12-31').length, 1, 'nach 30 Tagen wieder fragen');
  assert.equal(L.habitSavings(db, '2026-11'), 0, '„später“ spart nichts');
  delete db.habits['coffee'];
});
t('Gewohnheiten-Frage: Einzelkäufe und Kleckerbeträge werden nicht gefragt', () => {
  const d2 = L.migrate({ entries: [{ id: 'a', type: 'out', title: 'Best.Maza/Leipzig VISA Debitkartenumsatz', amount: 5.73, cat: 'Freizeit', date: '2026-11-03' }, { id: 'b', type: 'out', title: 'Kiosk Hbf', amount: 2, cat: 'Freizeit', date: '2026-11-04' }, { id: 'c', type: 'out', title: 'Kiosk Hbf', amount: 2, cat: 'Freizeit', date: '2026-10-04' }], cats: { out: [{ name: 'Freizeit', kind: 'habit' }] } });
  assert.equal(L.habitsDue(d2, '2026-11', '2026-11-30').length, 0);
});
t('Händlernamen bereinigen', () => {
  assert.equal(L.prettyTitle('Best.Maza/Leipzig VISA Debitkartenumsatz'), 'Best.Maza/Leipzig');
  assert.equal(L.prettyTitle('PayPal Europe S.a.r.l. et Cie S.C.A 200E'), 'PayPal Europe');
  assert.equal(L.prettyTitle('REWE SAGT DANKE 2099-12 T00:09'), 'Rewe Sagt Danke');
  assert.equal(L.prettyTitle('Coffee Fellows Berlin'), 'Coffee Fellows Berlin');
  assert.equal(L.prettyTitle('VISA'), 'Visa', 'nie leer');
});
t('Monatsabschluss: Händler durchgehen, Art bestätigen', () => {
  const d = L.migrate({ cats: { out: [{ name: 'Lebensmittel', kind: 'must' }, { name: 'Freizeit', kind: 'lever' }] }, entries: [
    { id: '1', type: 'out', title: 'REWE Markt', amount: 60, cat: 'Lebensmittel', date: '2026-11-03' }, { id: '2', type: 'out', title: 'REWE Markt', amount: 40, cat: 'Lebensmittel', date: '2026-11-10' },
    { id: '3', type: 'out', title: 'Kino', amount: 20, cat: 'Freizeit', date: '2026-11-05' }, { id: '4', type: 'out', title: 'Sparplan', amount: 50, cat: 'Sparen', date: '2026-11-05', kind: 'save' }] });
  const m = L.monthPayees(d, '2026-11'); assert.equal(m.length, 2, 'Sparen zählt nicht'); assert.equal(m[0].name, 'Rewe Markt'.replace('Rewe', 'REWE')); assert.equal(m[0].total, 100); assert.equal(m[0].kind, 'must'); assert.equal(m[0].confirmed, false);
  L.setRule(d, 'rewe', 'must'); assert.equal(L.monthPayees(d, '2026-11')[0].confirmed, true);
  L.setRule(d, 'kino', 'habit'); assert.equal(L.monthPayees(d, '2026-11').find(p => p.key === 'kino').kind, 'habit');
});
t('Vergleich nach Art: weniger / mehr im Folgemonat', () => {
  const d = L.migrate({ cats: { out: [{ name: 'Freizeit', kind: 'lever' }] }, rules: { lieferando: 'habit', netflix: 'lever' }, entries: [
    { id: '1', type: 'out', title: 'Lieferando', amount: 60, cat: 'Freizeit', date: '2026-11-03' }, { id: '2', type: 'out', title: 'Lieferando', amount: 30, cat: 'Freizeit', date: '2026-12-03' },
    { id: '3', type: 'out', title: 'Netflix', amount: 10, cat: 'Freizeit', date: '2026-11-05' }, { id: '4', type: 'out', title: 'Netflix', amount: 14, cat: 'Freizeit', date: '2026-12-05' }] });
  const C = L.kindChanges(d, '2026-12'); assert.equal(C.hasPrev, true);
  const habit = C.kinds.find(k => k.kind === 'habit'), lever = C.kinds.find(k => k.kind === 'lever');
  assert.equal(habit.delta, -30); assert.equal(habit.down[0].name, 'Lieferando'); assert.equal(habit.down[0].delta, -30);
  assert.equal(lever.delta, 4); assert.equal(lever.up[0].name, 'Netflix');
});
t('Monatsende-Pop-up: je einmal pro Phase', () => {
  const seen = {};
  assert.equal(L.popupTarget(new Date(2026, 11, 15), seen), null, 'Monatsmitte: nichts');
  const a = L.popupTarget(new Date(2026, 11, 30), seen); assert.equal(a.ym, '2026-12'); assert.equal(a.final, false);
  seen[a.key] = 1; assert.equal(L.popupTarget(new Date(2026, 11, 31), seen), null, 'schon gezeigt');
  const b = L.popupTarget(new Date(2027, 0, 2), seen); assert.equal(b.ym, '2026-12'); assert.equal(b.final, true, 'Abschluss im neuen Monat');
  seen[b.key] = 1; assert.equal(L.popupTarget(new Date(2027, 0, 5), seen), null);
  assert.equal(L.popupTarget(new Date(2027, 0, 9), {}), null, 'nach 7 Tagen nicht mehr');
});
t('Aufteilen: Cent-genau', () => {
  const d = L.distribute(2500, [{ cat: 'a', weight: 1 }, { cat: 'b', weight: 1 }, { cat: 'c', weight: 1 }]); assert.equal(d.reduce((s, x) => Math.round((s + x.amount) * 100) / 100, 0), 2500);
  const d2 = L.distribute(100, [{ cat: 'a', weight: 33.3 }, { cat: 'b', weight: 33.3 }, { cat: 'c', weight: 33.4 }]); assert.equal(Math.round(d2.reduce((s, x) => s + x.amount, 0) * 100), 10000);
});
t('Vorschlag aus Durchschnittsausgaben, Rest nach Sparen', () => {
  const s = L.suggestSplit(db, '2026-12', 2600), sum = s.reduce((a, x) => a + x.amount, 0);
  assert.ok(Math.abs(sum - 2600) < 0.02, 'Summe ' + sum); assert.ok(s.find(x => x.cat === 'Miete').amount >= 800); assert.ok(s.find(x => x.cat === 'Sparen').amount >= 200);
  const small = L.suggestSplit(db, '2026-12', 1000); assert.ok(Math.abs(small.reduce((a, x) => a + x.amount, 0) - 1000) < 0.02, 'wird auf den Betrag skaliert');
});
t('Budget: Zuteilung minus Ausgaben', () => {
  const g = db.entries.find(x => x.type === 'in' && x.date.startsWith('2026-11'));
  g.split = [{ cat: 'Miete', amount: 800 }, { cat: 'Lebensmittel', amount: 400 }, { cat: 'Sparen', amount: 300 }];
  const b = L.budgetFor(db, '2026-11'); assert.equal(b.income, 2500); assert.equal(b.allocated, 1500); assert.equal(b.open, 1000);
  const lm = b.cats.find(c => c.cat === 'Lebensmittel'); assert.equal(lm.budget, 400); assert.equal(lm.spent, 500); assert.equal(lm.remaining, -100);
  assert.equal(b.cats.find(c => c.cat === 'Miete').remaining, 0); assert.equal(b.cats.find(c => c.cat === 'Sparen').remaining, 100);
  assert.equal(b.cats.find(c => c.cat === 'Abos').budget, 0, 'ohne Zuteilung = ohne Budget');
});
t('Aufteilung mit Prozenten für wiederkehrendes Gehalt', () => {
  const pcts = L.pctOf([{ cat: 'Miete', amount: 800 }, { cat: 'Sparen', amount: 500 }], 2500); const s = L.splitFromPct(pcts, 2750);
  assert.equal(s.find(x => x.cat === 'Miete').amount, 880); assert.equal(s.find(x => x.cat === 'Sparen').amount, 550);
});
t('Skalieren bei geändertem Betrag', () => { const s = L.scaleSplit([{ cat: 'a', amount: 100 }, { cat: 'b', amount: 300 }], 800); assert.equal(s.find(x => x.cat === 'a').amount, 200); assert.equal(s.find(x => x.cat === 'b').amount, 600); });
t('Wie letztes Mal', () => { const l = L.lastSplitFor(db, 'Gehalt Firma', '2026-12'); assert.ok(l && l.date === '2026-11-01'); assert.equal(L.lastSplitFor(db, 'Gehalt Firma', '2026-11'), null); });
t('Rückblick-Zeitpunkt', () => {
  assert.equal(L.reviewTarget(new Date(2026, 10, 29), {}), '2026-11'); assert.equal(L.reviewTarget(new Date(2026, 11, 3), {}), '2026-11');
  assert.equal(L.reviewTarget(new Date(2026, 10, 15), {}), null); assert.equal(L.reviewTarget(new Date(2026, 11, 3), { '2026-11': 1 }), null);
  assert.equal(L.reviewTarget(new Date(2026, 10, 29), { '2026-11p': 1 }), null, 'Vorschau gesehen');
  assert.equal(L.reviewTarget(new Date(2026, 11, 3), { '2026-11p': 1 }), '2026-11', 'endgültigen Rückblick trotzdem anbieten');
  assert.equal(L.reviewTarget(new Date(2027, 0, 2), {}), '2026-12');
});
console.log('\n' + n + ' Tests bestanden');
