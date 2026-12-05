/* Rechenlogik für Budget, Rückblick, Ranking und Einordnung (Muss / Hebel / Gewohnheit). Keine Oberfläche, im Browser und in Node nutzbar. */
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const round2 = n => Math.round(n * 100) / 100;
  const sum = a => a.reduce((s, x) => s + x, 0);
  const ymAdd = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const monthName = ym => new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).toLocaleDateString('de-DE', { month: 'long' });
  const monthLabel = ym => new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const fmt = n => Math.round(Math.abs(n)).toLocaleString('de-DE') + '\u00a0€';
  const fmt2 = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

  const KINDS = {
    must:  { label: 'Muss',       icon: '🔒', color: '#5b7db1', hint: 'Unvermeidbar: Miete, Strom, Versicherung' },
    lever: { label: 'Hebel',      icon: '🎚️', color: '#c9953a', hint: 'Hier hast du Spielraum: Abos, Essen gehen, Marke oder Anbieter' },
    habit: { label: 'Gewohnheit', icon: '🔁', color: '#8e6bb5', hint: 'Angewohnheit: Kaffee unterwegs, Lieferdienst, Kiosk' },
    save:  { label: 'Sparen',     icon: '🐷', color: '#4f9d7e', hint: 'Rücklagen und Sparen (zählt nicht als Konsum)' }
  };
  const DEFAULT_CAT_KIND = { Miete: 'must', Lebensmittel: 'must', Mobilität: 'must', Freizeit: 'lever', Versicherung: 'must', Abos: 'lever', Gesundheit: 'must', Sparen: 'save' };

  /* Schlüssel für „gleiche Händler“: erstes Wort (ab 4 Buchstaben, nicht allgemein wie „Deutsche“), sonst die ersten zwei Wörter */
  const GENERIC = new Set(['deutsche', 'deutscher', 'deutsches', 'stadt', 'stadtwerke', 'gasthaus', 'restaurant', 'cafe', 'café', 'apotheke', 'bäckerei', 'baeckerei', 'tankstelle', 'sparkasse', 'volksbank', 'gemeinde', 'hotel', 'pizzeria', 'kiosk', 'markt', 'metzgerei']);
  const titleKey = t => {
    const w = String(t || '').toLowerCase().replace(/[^\p{L} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    return w[0] && w[0].length >= 4 && !GENERIC.has(w[0]) ? w[0] : w.slice(0, 2).join(' ');
  };

  /* Händlernamen für die Anzeige: Bank-Rauschen (VISA, Debitkartenumsatz, Uhrzeiten, Nummern …) entfernen */
  const BANK_NOISE = /^(?:visa|mastercard|maestro|girocard|debitkartenumsatz|debitkarte|debitk\.?|kartenumsatz|kartenzahlung|kartenzahl\.?|zahlung|zahl\.?|null|vom|et|cie|sarl|s\.a\.r\.l\.?|s\.c\.a\.?|sca|ltd|inc|co|kg|nr\.?|ref\.?)$/i;
  function cleanBankTitle(t) {
    const raw = String(t || '').replace(/\s+/g, ' ').trim();
    const kept = raw.replace(/\bT?\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ').replace(/\b\d{4}-\d{2}(?:-\d{2})?\b/g, ' ').replace(/\b\d{1,2}\.\d{1,2}\.(?:\d{2,4})?/g, ' ')
      .split(/\s+/).filter(w => w && !BANK_NOISE.test(w) && !/^[\d.,/-]+[a-z]?$/i.test(w) && !/^\p{L}\.\p{L}\.[\p{L}.]*$/iu.test(w)).join(' ').replace(/[\s,;:\-/]+$/, '').trim();
    return kept || raw;
  }
  const prettyTitle = t => {
    const c = cleanBankTitle(t);
    return /\p{Ll}/u.test(c) ? c : c.toLowerCase().replace(/(^|[\s/.\-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  };

  /* Neue Felder ergänzen (ältere Daten und Backups bleiben gültig) */
  function migrate(db) {
    db.rules = db.rules || {};
    db.habits = db.habits || {};
    db.goal = db.goal || { text: '', save: 0 };
    db.seen = db.seen || {};
    for (const c of (db.cats && db.cats.out) || []) if (c.kind === undefined && DEFAULT_CAT_KIND[c.name]) c.kind = DEFAULT_CAT_KIND[c.name];
    return db;
  }
  const catKind = (db, type, name) => { const c = ((db.cats || {})[type] || []).find(x => x.name === name); return c && c.kind ? c.kind : null; };
  function kindOf(db, e) {
    if (e.type !== 'out') return null;
    return e.kind || (db.rules || {})[titleKey(e.title)] || catKind(db, 'out', e.cat) || null;
  }
  const inMonth = (db, ym) => db.entries.filter(e => e.date.startsWith(ym));
  const isSaving = (db, e) => e.type === 'out' && kindOf(db, e) === 'save';

  /* Monatszahlen: Konsum (ohne Sparen) je Kategorie und je Art */
  function monthStats(db, ym) {
    const es = inMonth(db, ym), byCat = {}, byKind = { must: 0, lever: 0, habit: 0, none: 0 };
    let income = 0, spend = 0, saved = 0;
    for (const e of es) {
      if (e.type === 'in') { income += e.amount; continue; }
      if (isSaving(db, e)) { saved += e.amount; continue; }
      spend += e.amount; byCat[e.cat] = (byCat[e.cat] || 0) + e.amount;
      byKind[kindOf(db, e) || 'none'] += e.amount;
    }
    return { ym, income: round2(income), spend: round2(spend), saved: round2(saved), rest: round2(income - spend - saved), byCat, byKind, has: es.length > 0 };
  }

  /* Vergleich eines Monats mit dem Vormonat und dem Schnitt der drei Monate davor */
  function compareMonths(db, ym) {
    const prevYm = ymAdd(ym, -1), cur = monthStats(db, ym), prev = monthStats(db, prevYm);
    const before = [1, 2, 3].map(k => monthStats(db, ymAdd(ym, -k))).filter(s => s.has);
    const avgOf = f => before.length ? sum(before.map(f)) / before.length : 0;
    const series = [5, 4, 3, 2, 1, 0].map(k => monthStats(db, ymAdd(ym, -k)));
    const names = new Set([...Object.keys(cur.byCat), ...Object.keys(prev.byCat), ...before.flatMap(s => Object.keys(s.byCat))]);
    const rows = [...names].map(cat => {
      const c = cur.byCat[cat] || 0, p = prev.byCat[cat] || 0, a = avgOf(s => s.byCat[cat] || 0);
      return { cat, cur: round2(c), prev: round2(p), delta: round2(c - p), pct: p > 0 ? (c - p) / p : null, avg: round2(a), deltaAvg: round2(c - a), pctAvg: a > 0 ? (c - a) / a : null, series: series.map(s => s.byCat[cat] || 0) };
    }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || b.cur - a.cur);
    return { ym, prevYm, cur, prev, hasPrev: prev.has, avgCount: before.length, avgSpend: round2(avgOf(s => s.spend)), rows };
  }

  /* Klartext-Hinweise: Was ist im Vergleich zum Vormonat auffällig? */
  function insights(db, ym) {
    const cmp = compareMonths(db, ym), out = [], pm = monthName(cmp.prevYm), cm = monthName(ym);
    if (!cmp.hasPrev) return out;
    const dTot = cmp.cur.spend - cmp.prev.spend;
    if (Math.abs(dTot) >= 1) out.push({ tone: dTot > 0 ? 'bad' : 'good', icon: dTot > 0 ? '📈' : '📉', text: `Ausgaben insgesamt: ${fmt(dTot)} ${dTot > 0 ? 'mehr' : 'weniger'} als im ${pm}${cmp.prev.spend > 0 ? ' (' + (dTot > 0 ? '+' : '−') + Math.round(Math.abs(dTot) / cmp.prev.spend * 100) + '\u00a0%)' : ''}.` });
    const sig = cmp.rows.filter(r => Math.abs(r.delta) >= 20 && r.prev > 0 && r.cur > 0);
    const up = sig.filter(r => r.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3);
    const down = sig.filter(r => r.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 2);
    for (const r of up) out.push({ tone: 'bad', icon: '⬆️', cat: r.cat, text: `${r.cat}: ${fmt(r.delta)} mehr als im ${pm} (+${Math.round(r.pct * 100)}\u00a0%).` });
    for (const r of down) out.push({ tone: 'good', icon: '⬇️', cat: r.cat, text: `${r.cat}: ${fmt(r.delta)} weniger als im ${pm} (−${Math.round(-r.pct * 100)}\u00a0%).` });
    for (const r of cmp.rows.filter(r => r.prev === 0 && r.cur >= 20)) out.push({ tone: 'neutral', icon: '🆕', cat: r.cat, text: `Neu im ${cm}: ${r.cat} (${fmt(r.cur)}).` });
    for (const r of cmp.rows.filter(r => r.cur === 0 && r.prev >= 20)) out.push({ tone: 'good', icon: '✅', cat: r.cat, text: `${r.cat}: im ${cm} nichts ausgegeben (${pm}: ${fmt(r.prev)}).` });
    const A = up[0], B = down[0];
    if (A && B && Math.abs(A.delta) >= 30 && Math.abs(B.delta) >= 30) { const ratio = A.delta / -B.delta; if (ratio >= 0.6 && ratio <= 1.67) out.push({ tone: 'neutral', icon: '🔀', text: `${B.cat} (−${fmt(B.delta)}) und ${A.cat} (+${fmt(A.delta)}) gleichen sich fast aus.` }); }
    for (const r of cmp.rows.filter(r => r.avg > 0 && r.deltaAvg >= 30 && r.pctAvg >= 0.3).slice(0, 2)) out.push({ tone: 'bad', icon: '⚠️', cat: r.cat, text: `${r.cat} liegt ${Math.round(r.pctAvg * 100)}\u00a0% über deinem Schnitt der letzten Monate (Ø ${fmt(r.avg)}).` });
    return out.slice(0, 8);
  }

  /* Ranking der Kosten: nach Einzelposten, Händlern oder Kategorien, für 1, 3 oder 12 Monate */
  function ranking(db, ym, o) {
    o = o || {}; const by = o.by || 'payee', months = o.months || 1, months_ = [];
    for (let k = months - 1; k >= 0; k--) months_.push(ymAdd(ym, -k));
    let es = db.entries.filter(e => e.type === 'out' && months_.includes(e.date.slice(0, 7)) && !isSaving(db, e));
    if (o.kind) es = es.filter(e => (o.kind === 'none' ? !kindOf(db, e) : kindOf(db, e) === o.kind));
    const total = sum(es.map(e => e.amount)); let rows;
    if (by === 'item') rows = es.map(e => ({ label: e.title, amount: e.amount, count: 1, cat: e.cat, kind: kindOf(db, e), date: e.date }));
    else {
      const g = new Map();
      for (const e of es) {
        const k = by === 'cat' ? e.cat : (titleKey(e.title) || e.title.toLowerCase());
        const x = g.get(k) || { label: by === 'cat' ? e.cat : e.title, amount: 0, count: 0, cats: {}, kinds: {} };
        x.amount += e.amount; x.count++; x.cats[e.cat] = (x.cats[e.cat] || 0) + 1; const kd = kindOf(db, e) || 'none'; x.kinds[kd] = (x.kinds[kd] || 0) + 1; g.set(k, x);
      }
      rows = [...g.values()].map(x => ({ label: x.label, amount: x.amount, count: x.count, cat: Object.entries(x.cats).sort((a, b) => b[1] - a[1])[0][0], kind: (Object.entries(x.kinds).sort((a, b) => b[1] - a[1])[0][0]) === 'none' ? null : Object.entries(x.kinds).sort((a, b) => b[1] - a[1])[0][0] }));
    }
    rows.sort((a, b) => b.amount - a.amount);
    rows.forEach((r, i) => { r.rank = i + 1; r.amount = round2(r.amount); r.share = total > 0 ? r.amount / total : 0; });
    return { total: round2(total), rows: o.limit ? rows.slice(0, o.limit) : rows };
  }

  /* Muss / Hebel / Gewohnheit im Monat */
  function kindBreakdown(db, ym) {
    const s = monthStats(db, ym), total = s.spend;
    const parts = ['must', 'lever', 'habit', 'none'].map(k => ({ kind: k, amount: round2(s.byKind[k]), share: total > 0 ? s.byKind[k] / total : 0 }));
    return { total, parts, potential: round2(s.byKind.lever + s.byKind.habit) };
  }

  /* Noch nicht eingeordnete Händler (letzte 6 Monate), größte zuerst */
  function unclassified(db, ym, months) {
    months = months || 6; const ms = []; for (let k = 0; k < months; k++) ms.push(ymAdd(ym, -k));
    const g = new Map();
    for (const e of db.entries) {
      if (e.type !== 'out' || !ms.includes(e.date.slice(0, 7)) || kindOf(db, e)) continue;
      const k = titleKey(e.title) || e.title.toLowerCase(); const x = g.get(k) || { key: k, title: e.title, total: 0, count: 0, cats: {} };
      x.total += e.amount; x.count++; x.cats[e.cat] = (x.cats[e.cat] || 0) + 1; g.set(k, x);
    }
    return [...g.values()].map(x => ({ ...x, total: round2(x.total), avg: round2(x.total / months), cat: Object.entries(x.cats).sort((a, b) => b[1] - a[1])[0][0] })).sort((a, b) => b.total - a.total);
  }
  function setRule(db, key, kind) { if (!key) return; if (kind) db.rules[key] = kind; else delete db.rules[key]; }

  /* Gewohnheiten: Händler mit Art „Gewohnheit“, Entscheidungen zum Ziel */
  function habitGroups(db, ym, months) {
    months = months || 3; const ms = []; for (let k = 0; k < months; k++) ms.push(ymAdd(ym, -k));
    const g = new Map();
    for (const e of db.entries) {
      if (e.type !== 'out' || !ms.includes(e.date.slice(0, 7)) || kindOf(db, e) !== 'habit') continue;
      const k = titleKey(e.title) || e.title.toLowerCase(); const x = g.get(k) || { key: k, title: e.title, total: 0, count: 0, last: '' };
      x.total += e.amount; x.count++; if (e.date > x.last) x.last = e.date; g.set(k, x);
    }
    return [...g.values()].map(x => ({ ...x, name: prettyTitle(x.title), total: round2(x.total), avg: round2(x.total / months), decision: db.habits[x.key] || null })).sort((a, b) => b.total - a.total);
  }
  const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  function habitsDue(db, ym, today) {
    today = today || new Date().toISOString().slice(0, 10);
    /* nur echte Gewohnheiten: mindestens 2 Käufe in 3 Monaten und spürbarer Betrag; „später“ wird nach 30 Tagen wieder gefragt */
    return habitGroups(db, ym).filter(h => h.count >= 2 && h.avg >= 8 && (!h.decision || daysBetween(h.decision.date, today) >= (h.decision.answer === 'later' ? 30 : 90))).slice(0, 3);
  }
  function habitSavings(db, ym) {
    return round2(sum(habitGroups(db, ym).map(h => !h.decision ? 0 : h.decision.answer === 'cut' ? h.avg : h.decision.answer === 'reduce' ? h.avg - (h.decision.target != null ? h.decision.target : h.avg / 2) : 0)));
  }

  /* Aufteilen von Einnahmen auf Kategorien */
  function distribute(total, weights) {
    const w = weights.map(x => Math.max(0, x.weight)), sw = sum(w); if (!(sw > 0)) return [];
    const out = weights.map((x, i) => ({ cat: x.cat, amount: Math.floor(total * w[i] / sw * 100) / 100 }));
    let rest = round2(total - sum(out.map(o => o.amount))); const order = out.map((o, i) => i).sort((a, b) => w[b] - w[a]);
    for (let k = 0; rest > 0.004 && k < 1000; k++) { out[order[k % order.length]].amount = round2(out[order[k % order.length]].amount + 0.01); rest = round2(rest - 0.01); }
    return out.filter(o => o.amount > 0);
  }
  const allocated = e => round2(sum((e.split || []).map(s => s.amount)));
  function scaleSplit(split, total) { const old = sum((split || []).map(s => s.amount)); return old > 0 ? distribute(total, split.map(s => ({ cat: s.cat, weight: s.amount }))) : []; }
  function splitFromPct(pcts, total) { return distribute(round2(total * Math.min(1, sum(pcts.map(p => p.pct)))), pcts.map(p => ({ cat: p.cat, weight: p.pct }))); }
  function pctOf(split, total) { return total > 0 ? split.map(s => ({ cat: s.cat, pct: s.amount / total })) : []; }
  /* Vorschlag: Durchschnitt der Ausgaben je Kategorie (letzte 3 Monate), passend auf den Betrag skaliert; Rest nach „Sparen“ */
  function suggestSplit(db, ym, total) {
    const ms = [1, 2, 3].map(k => monthStats2(db, ymAdd(ym, -k))).filter(s => s.has), by = {};
    for (const s of ms) for (const [c, v] of Object.entries(s.all)) by[c] = (by[c] || 0) + v / ms.length;
    let items = Object.entries(by).filter(([, v]) => v >= 1).map(([cat, v]) => ({ cat, weight: v }));
    const want = sum(items.map(i => i.weight)); if (!items.length) return [];
    const savingCat = (db.cats.out.find(c => c.kind === 'save') || {}).name;
    let res = want > total ? distribute(total, items) : items.map(i => ({ cat: i.cat, amount: round2(i.weight) }));
    res = res.map(r => ({ cat: r.cat, amount: Math.round(r.amount) })).filter(r => r.amount > 0);
    let rest = round2(total - sum(res.map(r => r.amount)));
    if (Math.abs(rest) > 0.004 && res.length) {
      const target = (rest > 0 && savingCat && res.find(r => r.cat === savingCat)) || (rest > 0 && savingCat ? (res.push({ cat: savingCat, amount: 0 }), res[res.length - 1]) : null) || res.slice().sort((a, b) => b.amount - a.amount)[0];
      target.amount = round2(target.amount + rest);
    }
    return res.filter(r => r.amount > 0);
  }
  function monthStats2(db, ym) { const es = inMonth(db, ym).filter(e => e.type === 'out'), all = {}; es.forEach(e => all[e.cat] = (all[e.cat] || 0) + e.amount); return { all, has: db.entries.some(e => e.date.startsWith(ym)) }; }
  function lastSplitFor(db, title, ym) {
    const k = titleKey(title); let best = null;
    for (const e of db.entries) if (e.type === 'in' && e.split && e.split.length && titleKey(e.title) === k && e.date.slice(0, 7) < ym && (!best || e.date > best.date)) best = e;
    return best;
  }

  /* Budget eines Monats: zugeteilte Beträge je Kategorie gegen Ausgaben */
  function budgetFor(db, ym) {
    const es = inMonth(db, ym), incomes = es.filter(e => e.type === 'in').sort((a, b) => a.date.localeCompare(b.date));
    const budget = {}, spent = {};
    for (const e of incomes) for (const s of e.split || []) budget[s.cat] = (budget[s.cat] || 0) + s.amount;
    for (const e of es) if (e.type === 'out') spent[e.cat] = (spent[e.cat] || 0) + e.amount;
    const names = new Set([...Object.keys(budget), ...Object.keys(spent)]);
    const cats = [...names].map(cat => { const b = round2(budget[cat] || 0), s = round2(spent[cat] || 0); return { cat, budget: b, spent: s, remaining: round2(b - s), pct: b > 0 ? s / b : (s > 0 ? Infinity : 0) }; });
    const income = round2(sum(incomes.map(e => e.amount))), alloc = round2(sum(incomes.map(allocated)));
    return { ym, income, allocated: alloc, open: round2(income - alloc), incomes: incomes.map(e => ({ entry: e, allocated: allocated(e), open: round2(e.amount - allocated(e)) })), cats };
  }

  /* Welcher Monat soll jetzt zurückgeblickt werden? Letzte 3 Tage = laufender Monat (Vorschau), erste 7 Tage = Vormonat */
  function reviewTarget(today, seen) {
    today = today || new Date(); seen = seen || {};
    const ym = today.getFullYear() + '-' + pad(today.getMonth() + 1), dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const cand = today.getDate() <= 7 ? ymAdd(ym, -1) : today.getDate() >= dim - 2 ? ym : null;
    return cand && !seen[cand === ym ? cand + 'p' : cand] ? cand : null;
  }

  /* Monatsabschluss: Händler eines Monats zum Durchgehen (ohne Sparen), größte zuerst.
     confirmed = der Nutzer hat die Art selbst festgelegt (Regel oder Einzelwert); sonst ist es nur der Vorschlag aus der Kategorie */
  function monthPayees(db, ym) {
    const g = new Map();
    for (const e of inMonth(db, ym)) {
      if (e.type !== 'out' || isSaving(db, e)) continue;
      const k = titleKey(e.title) || e.title.toLowerCase(); const x = g.get(k) || { key: k, title: e.title, total: 0, count: 0, cats: {}, kinds: {}, own: 0 };
      x.total += e.amount; x.count++; x.cats[e.cat] = (x.cats[e.cat] || 0) + 1;
      const kd = kindOf(db, e) || 'none'; x.kinds[kd] = (x.kinds[kd] || 0) + e.amount; if (e.kind) x.own++; g.set(k, x);
    }
    const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
    return [...g.values()].map(x => { const kd = top(x.kinds); return { key: x.key, title: x.title, name: prettyTitle(x.title), total: round2(x.total), count: x.count, cat: top(x.cats), kind: kd === 'none' ? null : kd, confirmed: !!(db.rules || {})[x.key] || x.own === x.count }; }).sort((a, b) => b.total - a.total);
  }

  /* Vergleich mit dem Vormonat je Art (Muss / Hebel / Gewohnheit): was ist weniger, was mehr geworden? */
  function kindChanges(db, ym) {
    const prevYm = ymAdd(ym, -1), cur = monthPayees(db, ym), prev = monthPayees(db, prevYm);
    const names = new Map(); [...prev, ...cur].forEach(p => names.set(p.key, p));
    const rows = [...names.keys()].map(key => {
      const c = cur.find(p => p.key === key), p = prev.find(x => x.key === key), ref = c || p;
      return { key, name: ref.name, kind: ref.kind || 'none', cur: c ? c.total : 0, prev: p ? p.total : 0, delta: round2((c ? c.total : 0) - (p ? p.total : 0)) };
    });
    const kinds = ['must', 'lever', 'habit', 'none'].map(kind => {
      const r = rows.filter(x => x.kind === kind), c = round2(sum(r.map(x => x.cur))), p = round2(sum(r.map(x => x.prev)));
      return { kind, cur: c, prev: p, delta: round2(c - p), up: r.filter(x => x.delta >= 2).sort((a, b) => b.delta - a.delta).slice(0, 3), down: r.filter(x => x.delta <= -2).sort((a, b) => a.delta - b.delta).slice(0, 3) };
    });
    return { ym, prevYm, hasPrev: monthStats(db, prevYm).has, kinds };
  }

  /* Pop-up zum Monatsende: letzte 3 Tage (Zwischenstand) und erste 7 Tage des Folgemonats (Abschluss), je einmal */
  function popupTarget(today, seen) {
    today = today || new Date(); seen = seen || {};
    const ym = today.getFullYear() + '-' + pad(today.getMonth() + 1), dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const final = today.getDate() <= 7, cand = final ? ymAdd(ym, -1) : today.getDate() >= dim - 2 ? ym : null;
    return cand && !seen[cand + (final ? '' : 'p') + '!'] ? { ym: cand, final, key: cand + (final ? '' : 'p') + '!' } : null;
  }

  const api = { KINDS, DEFAULT_CAT_KIND, titleKey, cleanBankTitle, prettyTitle, migrate, kindOf, catKind, monthStats, compareMonths, insights, ranking, kindBreakdown, unclassified, monthPayees, kindChanges, popupTarget, setRule, habitGroups, habitsDue, habitSavings, distribute, allocated, scaleSplit, splitFromPct, pctOf, suggestSplit, lastSplitFor, budgetFor, reviewTarget, ymAdd, monthName, monthLabel, fmt, fmt2, round2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BudgetLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
