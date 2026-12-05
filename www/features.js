/* Oberfläche für Budget, Rückblick, Einordnen (Muss / Hebel / Gewohnheit) und Aufteilen von Einnahmen.
   Nutzt Daten und Funktionen aus index.html (db, cur, view, render, eur, catOf, ymOf, save, ensure, openDlg …),
   wird vorher geladen und erst über initFeatures() verdrahtet. */
const L = BudgetLogic;
const UI = { base: 'prev', rankBy: 'payee', rankMonths: 1, rankKind: null };

/* kleine DOM-Hilfe: h('div', {class:'x', onclick: fn}, 'Text', childEl) */
const h = (tag, props, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v; else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el[k] = v; else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
};
const catIcon = (type, name) => { const c = catOf(type, name); return h('div', { class: 'ic', style: `background:${c.color}33` }, c.icon); };
const card = (title, ...kids) => h('div', { class: 'card' }, title ? h('h2', {}, title) : null, ...kids);
const stat = (label, value, cls) => h('div', { class: 'stat' }, h('small', {}, label), h('b', { class: cls || '' }, value));
const emptyCard = (icon, title, text, btn, fn) => h('div', { class: 'card empty-card' }, h('b', {}, title), h('p', { class: 'hint' }, text), btn ? h('button', { class: 'ok big', onclick: fn }, btn) : null);
const banner = (icon, title, sub, btn, fn) => h('div', { class: 'nrow banner', onclick: fn }, h('span', { class: 'ndot' }), h('div', { class: 'nt' }, title, h('small', {}, sub)), h('button', { class: 'link', type: 'button', onclick: ev => { ev.stopPropagation(); fn(); } }, btn));
function updateNotices() { const n = $('#notices'); if (!n) return; n.classList.toggle('hidden', !$('#banners').children.length && $('#backupBanner').classList.contains('hidden')); }
const chips = (opts, current, pick) => h('div', { class: 'chips' }, opts.map(([v, label]) => h('button', { type: 'button', class: 'chip' + (v === current ? ' on' : ''), onclick: () => pick(v) }, label)));
function pill(delta, tail) {
  if (Math.abs(delta) < 0.5) return h('span', { class: 'pill flat' }, '± 0 €');
  return h('span', { class: 'pill ' + (delta > 0 ? 'up' : 'down') }, (delta > 0 ? '↑ +' : '↓ −') + L.fmt(delta), tail ? h('em', {}, ' ' + tail) : null);
}
const spark = series => { const max = Math.max(1, ...series); return h('span', { class: 'spark', 'aria-hidden': 'true' }, series.map((v, i) => h('i', { class: i === series.length - 1 ? 'last' : '', style: `height:${Math.max(10, v / max * 100)}%` }))); };
const stackBar = segs => h('div', { class: 'stack' }, segs.filter(s => s.pct > 0).map(s => h('i', { style: `width:${s.pct}%;background:${s.color}`, title: s.label || '' })));
const isOver = ym => ym < ymOf(new Date());
const capKey = t => { const k = L.titleKey(t) || String(t || '').trim(); return k.replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()); };

/* ------------------------------------------------------------------ Einordnen: Muss / Hebel / Gewohnheit */
function kindChip(e) {
  const k = L.kindOf(db, e), K = k && L.KINDS[k];
  return h('button', { class: 'kchip' + (K ? '' : ' none'), type: 'button', 'aria-label': K ? K.label : 'Einordnen', title: K ? K.label : 'Noch nicht eingeordnet',
    onclick: ev => { ev.stopPropagation(); openKindSheet(e); }, style: K ? `background:${K.color}22;color:${K.color}` : '' }, K ? K.label.replace('Gewohnheit', 'Gewohn.') : 'Art');
}
let KF = null;
function showKindStep() {
  const g = KF.queue[KF.i];
  if (!g) { $('#kindDlg').close(); KF = null; render(); return; }
  $('#kindStep').textContent = KF.single ? 'Einordnen' : (KF.i + 1) + ' von ' + KF.queue.length;
  $('#kindTitle').textContent = g.title;
  $('#kindSub').textContent = g.sub;
  $('#kindRememberRow').classList.toggle('hidden', !KF.single);
  $('#kindSkip').textContent = KF.single ? 'Automatisch' : 'Überspringen';
  $('#kindProg').style.width = KF.single ? '0' : (KF.i / KF.queue.length * 100) + '%';
}
function openKindFlow() {
  const q = L.unclassified(db, ymOf(cur), 6);
  if (!q.length) { alert('Alles eingeordnet 🎉'); return; }
  KF = { queue: q.map(g => ({ key: g.key, title: L.prettyTitle(g.title), sub: L.fmt(g.total) + ' in 6 Monaten · ' + g.count + '× · ' + g.cat })), i: 0 };
  showKindStep(); $('#kindDlg').showModal();
}
function openKindSheet(e) {
  const k = L.kindOf(db, e), key = L.titleKey(e.title);
  KF = { single: e, queue: [{ key, title: L.prettyTitle(e.title), sub: eur(e.amount) + ' · ' + e.cat + (k ? ' · aktuell: ' + L.KINDS[k].label : '') }], i: 0 };
  $('#kindRemember').checked = true; $('#kindRememberLabel').textContent = 'Für alle ähnlichen „' + capKey(e.title) + '“ merken';
  showKindStep(); $('#kindDlg').showModal();
}
function pickKind(kind) {
  const g = KF.queue[KF.i];
  if (KF.single) {
    if ($('#kindRemember').checked) { L.setRule(db, g.key, kind); delete KF.single.kind; } else KF.single.kind = kind;
    save(); $('#kindDlg').close(); KF = null; render(); return;
  }
  L.setRule(db, g.key, kind); save(); KF.i++; showKindStep();
}
function skipKind() {
  if (KF.single) { delete KF.single.kind; L.setRule(db, KF.queue[0].key, null); save(); $('#kindDlg').close(); KF = null; render(); return; }
  KF.i++; showKindStep();
}

/* Art-Auswahl im Eintragsdialog */
function updateKindRow() {
  const f = $('#form'), isOut = f.type.value === 'out';
  $('#kindRow').classList.add('hidden'); /* Einordnen passiert im Monatsabschluss */
  if (!isOut) return;
  const auto = L.kindOf(db, { type: 'out', title: f.title.value, cat: f.cat.value });
  $('#kindAuto').textContent = auto ? 'Automatisch: ' + L.KINDS[auto].label : 'Automatisch: noch nicht eingeordnet';
  const picked = f.kind.value;
  $("#kindRememberRow2").classList.toggle("hidden", !picked);
  $('#kindRememberText').textContent = 'Für alle ähnlichen „' + (capKey(f.title.value) || 'Posten') + '“ merken';
}
function setKindForm(src) {
  const f = $('#form'); f.kind.value = src && src.kind ? src.kind : ''; f.kindRemember.checked = true;
  $('#splitFromDlg').classList.toggle('hidden', !(src && src.type === 'in' && src.id));
  updateKindRow();
}
function readKindForm(f, data) {
  if (data.type !== 'out') return { kind: null, remember: false };
  return { kind: f.kind.value || null, remember: !!f.kind.value && f.kindRemember.checked };
}
function applyKind(target, kf, title) {
  if (kf.kind && kf.remember) { L.setRule(db, L.titleKey(title), kf.kind); delete target.kind; }
  else if (kf.kind) target.kind = kf.kind; else delete target.kind;
}

/* ------------------------------------------------------------------ Aufteilen einer Einnahme */
let SP = null;
const spSum = () => L.round2(Object.values(SP.vals).reduce((s, v) => s + (v || 0), 0));
function openSplit(entry) {
  const rec = entry.rec ? db.rec.find(r => r.id === entry.rec) : null, vals = {};
  (entry.split || []).forEach(s => vals[s.cat] = s.amount);
  if (!Object.keys(vals).length && rec && rec.split) L.splitFromPct(rec.split, entry.amount).forEach(s => vals[s.cat] = s.amount);
  SP = { entry, total: entry.amount, vals, rec, rows: {} };
  $('#splitTitle').textContent = entry.title + ' aufteilen';
  $('#splitSub').textContent = 'Verteile ' + eur(entry.amount) + ' auf deine Töpfe. Was du in einer Kategorie ausgibst, wird von ihrem Topf abgezogen.';
  $('#splitRecRow').classList.toggle('hidden', !rec); $('#splitRec').checked = true;
  buildSplitRows(); $('#splitDlg').showModal();
}
function buildSplitRows() {
  const ym = SP.entry.date.slice(0, 7), hist = {};
  for (let k = 1; k <= 3; k++) for (const e of db.entries) if (e.type === 'out' && e.date.startsWith(L.ymAdd(ym, -k))) hist[e.cat] = (hist[e.cat] || 0) + e.amount;
  const cats = db.cats.out.map(c => c.name).sort((a, b) => ((SP.vals[b] || 0) > 0) - ((SP.vals[a] || 0) > 0) || (hist[b] || 0) - (hist[a] || 0));
  const main = $('#splitRows'), more = $('#splitMore'); main.innerHTML = ''; more.innerHTML = ''; SP.rows = {};
  const step = SP.total > 1500 ? 10 : 5; let extra = 0;
  for (const name of cats) {
    const c = catOf('out', name), input = h('input', { type: 'number', inputmode: 'decimal', step: '0.01', min: '0', 'aria-label': name + ' in Euro', value: SP.vals[name] || '' });
    const slider = h('input', { type: 'range', min: '0', max: String(Math.ceil(SP.total)), step: String(step), value: String(SP.vals[name] || 0), 'aria-label': name + ' Schieberegler' });
    const pct = h('small', { class: 'spct' });
    const row = h('div', { class: 'srow' }, h('div', { class: 'shead' }, h('span', { class: 'ic', style: `background:${c.color}33` }, c.icon), h('b', {}, name), input), h('div', { class: 'sctl' }, slider, pct));
    input.oninput = () => { SP.vals[name] = L.round2(Math.max(0, parseFloat(input.value) || 0)); slider.value = String(SP.vals[name]); updateSplit(); };
    slider.oninput = () => { SP.vals[name] = L.round2(+slider.value); input.value = SP.vals[name] || ''; updateSplit(); };
    SP.rows[name] = { input, slider, pct, color: c.color, icon: c.icon };
    if ((SP.vals[name] || 0) > 0 || (hist[name] || 0) > 0) main.append(row); else { more.append(row); extra++; }
  }
  $('#splitMoreBox').classList.toggle('hidden', !extra); $('#splitMoreSum').textContent = 'Weitere Kategorien (' + extra + ')';
  updateSplit();
}
function syncSplitRows() { for (const [n, r] of Object.entries(SP.rows)) { const v = SP.vals[n] || 0; r.input.value = v || ''; r.slider.value = String(v); } updateSplit(); }
function updateSplit() {
  const sum = spSum(), open = L.round2(SP.total - sum), over = open < -0.004;
  const sm = $('#splitSummary'); sm.className = 'ssum' + (over ? ' over' : open < 0.005 ? ' done' : '');
  sm.textContent = over ? 'Zu viel verteilt: ' + eur(-open) : open < 0.005 ? '✓ Alles verteilt (' + eur(sum) + ')' : 'Verteilt ' + eur(sum) + ' · noch offen ' + eur(open);
  const bar = $('#splitBar'); bar.innerHTML = '';
  bar.append(stackBar([...Object.entries(SP.vals).filter(([, v]) => v > 0).map(([n, v]) => ({ pct: Math.min(100, v / SP.total * 100), color: SP.rows[n] ? SP.rows[n].color : '#888', label: n }))]));
  for (const [n, r] of Object.entries(SP.rows)) r.pct.textContent = SP.vals[n] > 0 ? Math.round(SP.vals[n] / SP.total * 100) + ' %' : '';
  $('#splitSave').disabled = over;
}
function splitSuggest() {
  const s = L.suggestSplit(db, SP.entry.date.slice(0, 7), SP.total);
  if (!s.length) { alert('Dafür fehlen noch Ausgaben aus den letzten Monaten.'); return; }
  SP.vals = {}; s.forEach(x => SP.vals[x.cat] = x.amount); buildSplitRows();
}
function splitLast() {
  const l = L.lastSplitFor(db, SP.entry.title, SP.entry.date.slice(0, 7));
  if (!l) { alert('Es gibt noch keine frühere Aufteilung für „' + SP.entry.title + '“.'); return; }
  SP.vals = {}; L.scaleSplit(l.split, SP.total).forEach(x => SP.vals[x.cat] = x.amount); buildSplitRows();
}
function splitRest() {
  const rest = L.round2(SP.total - spSum()); if (rest <= 0) return;
  let w = Object.entries(SP.vals).filter(([, v]) => v > 0).map(([cat, v]) => ({ cat, weight: v }));
  if (!w.length) w = L.suggestSplit(db, SP.entry.date.slice(0, 7), SP.total).map(x => ({ cat: x.cat, weight: x.amount }));
  if (!w.length) { const sv = db.cats.out.find(c => c.kind === 'save'); w = [{ cat: (sv || db.cats.out[0]).name, weight: 1 }]; }
  L.distribute(rest, w).forEach(x => SP.vals[x.cat] = L.round2((SP.vals[x.cat] || 0) + x.amount)); buildSplitRows();
}
function splitSave() {
  const e = SP.entry, list = Object.entries(SP.vals).filter(([, v]) => v > 0).map(([cat, v]) => ({ cat, amount: L.round2(v) }));
  if (list.length) e.split = list; else delete e.split;
  if (SP.rec && $('#splitRec').checked) { if (list.length) SP.rec.split = L.pctOf(list, e.amount); else delete SP.rec.split; }
  save(); $('#splitDlg').close(); SP = null; render();
}

/* ------------------------------------------------------------------ Hinweise auf der Übersicht */
function renderBanners() {
  const box = $('#banners'); if (!box) return; box.innerHTML = '';
  const tgt = L.reviewTarget(new Date(), db.seen);
  if (tgt && L.monthStats(db, tgt).has) box.append(banner('', 'Rückblick für ' + L.monthLabel(tgt), isOver(tgt) ? 'Posten einordnen, Vergleich, Ranking' : 'Der Monat ist fast um: Zwischenstand', 'Ansehen', () => openReview(tgt)));
  updateNotices();
}
function openReview(ym) {
  cur = new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1); view = 'review';
  db.seen[isOver(ym) ? ym : ym + 'p'] = 1; save(); render(); window.scrollTo(0, 0);
}

/* ------------------------------------------------------------------ Monatsabschluss: Posten einordnen */
const KIND_SHORT = { must: 'Muss', lever: 'Hebel', habit: 'Gewohnheit' };
function closingCard(ym) {
  const list = L.monthPayees(db, ym), done = list.filter(p => p.confirmed).length;
  if (!list.length) return null;
  const set = (p, kind) => { L.setRule(db, p.key, p.confirmed && p.kind === kind ? null : kind); save(); render(); };
  const row = p => h('li', { class: 'cl' },
    h('div', { class: 'clt' }, h('div', { class: 'cln' }, p.name), h('b', {}, eur(p.total)), h('small', {}, (p.count > 1 ? p.count + '× · ' : '') + p.cat)),
    h('div', { class: 'kpick', role: 'group', 'aria-label': 'Art von ' + p.name }, ['must', 'lever', 'habit'].map(k => {
      const on = p.kind === k, K = L.KINDS[k];
      return h('button', { type: 'button', class: (on ? (p.confirmed ? 'on' : 'sug') : ''), style: on ? `--kc:${K.color}` : '', 'aria-pressed': on && p.confirmed ? 'true' : 'false', onclick: () => set(p, k) }, KIND_SHORT[k]);
    })));
  const open = list.filter(p => !p.confirmed), first = list.slice(0, UI.closingAll ? 80 : 8);
  return h('div', { class: 'card', id: 'closing' }, h('h2', {}, 'Monatsabschluss: Posten einordnen'),
    h('p', { class: 'hint', style: 'margin:0 0 10px' }, 'Geh die Posten durch und lege fest, was ein Muss, ein Hebel oder eine Gewohnheit ist. Im nächsten Monat zeige ich dir, was dadurch weniger oder mehr geworden ist.'),
    h('div', { class: 'cprog' }, h('i', { style: `width:${done / list.length * 100}%` }), h('span', {}, done + ' von ' + list.length + ' eingeordnet')),
    h('ul', { class: 'clist' }, first.map(row)),
    list.length > first.length || UI.closingAll ? h('button', { class: 'ghost', onclick: () => { UI.closingAll = !UI.closingAll; render(); } }, UI.closingAll ? 'Weniger anzeigen' : 'Alle ' + list.length + ' Posten anzeigen') : null,
    !open.length ? h('p', { class: 'tip' }, 'Alles eingeordnet. Nächsten Monat siehst du hier, was sich verändert hat.') : null);
}
function changesCard(ym, cmp) {
  const C = L.kindChanges(db, ym), pm = L.monthName(C.prevYm), meta = k => k === 'none' ? { label: 'Nicht eingeordnet', color: '#8a8f98' } : L.KINDS[k];
  const secs = C.kinds.filter(k => k.cur > 0 || k.prev > 0);
  if (!secs.length) return null;
  const item = (r, sign) => h('li', {}, h('span', {}, r.name), h('b', { class: sign > 0 ? 'out' : 'in' }, (sign > 0 ? '+' : '−') + L.fmt(Math.abs(r.delta))));
  return h('div', { class: 'card' }, h('h2', {}, 'Was ist mehr oder weniger geworden?'),
    secs.map(k => h('div', { class: 'chg' },
      h('div', { class: 'chh' }, h('span', { class: 'kdot', style: `background:${meta(k.kind).color}` }), h('b', {}, meta(k.kind).label), pill(k.delta, 'zum ' + pm)),
      k.up.length || k.down.length ? h('ul', {}, k.up.map(r => item(r, 1)), k.down.map(r => item(r, -1))) : null)));
}

/* ------------------------------------------------------------------ Monatsende-Pop-up */
let END = null;
function maybeMonthEndPopup() {
  const dlg = $('#endDlg'); if (!dlg || dlg.open || document.querySelector('dialog[open]')) return;
  const t = L.popupTarget(new Date(), db.seen); if (!t || !L.monthStats(db, t.ym).has) return;
  const cmp = L.compareMonths(db, t.ym), c = cmp.cur, mn = L.monthName(t.ym), top = Object.entries(c.byCat).sort((a, b) => b[1] - a[1])[0];
  END = t; db.seen[t.key] = 1; save();
  $('#endTitle').textContent = t.final ? 'Dein ' + mn + ' ist abgeschlossen' : 'Dein ' + mn + ' ist fast vorbei';
  $('#endText').textContent = 'Sieh dir deine Ausgaben für ' + mn + ' an und gehe die Posten durch: Was war ein Muss, was ein Hebel, was eine Gewohnheit?';
  const box = $('#endFacts'); box.innerHTML = '';
  box.append(h('div', {}, h('small', {}, 'Ausgaben'), h('b', {}, eur(c.spend))));
  if (cmp.hasPrev) box.append(h('div', {}, h('small', {}, 'zum ' + L.monthName(cmp.prevYm)), pill(c.spend - cmp.prev.spend)));
  if (top) box.append(h('div', {}, h('small', {}, 'Meiste Ausgaben'), h('b', {}, top[0] + ' · ' + eur(top[1]))));
  dlg.showModal();
}

/* ------------------------------------------------------------------ Budget */
function renderBudget() {
  const ym = ymOf(cur); ensure(ym);
  const B = L.budgetFor(db, ym), body = $('#budgetBody'); body.innerHTML = '';
  if (!B.income) { body.append(emptyCard('', 'Noch keine Einnahmen im ' + L.monthLabel(ym), 'Trage dein Gehalt ein. Danach verteilst du es hier auf Töpfe wie Miete, Lebensmittel oder Sparen und siehst jederzeit, was in jedem Topf noch übrig ist.', 'Einnahme eintragen', () => openDlg(null, null, 'in'))); return; }
  body.append(h('div', { class: 'card hero' }, h('small', { class: 'eyebrow' }, 'Verteilung'),
    h('div', { class: 'trio' }, stat('Einnahmen', eur(B.income), 'in'), stat('Verteilt', eur(B.allocated)), stat(B.open < -0.004 ? 'Zu viel' : 'Noch offen', eur(Math.abs(B.open)), B.open < -0.004 ? 'out' : B.open > 0.004 ? 'warn' : 'in')),
    stackBar(B.cats.filter(c => c.budget > 0).map(c => ({ pct: c.budget / B.income * 100, color: catOf('out', c.cat).color, label: c.cat }))),
    B.open > 0.004 ? h('p', { class: 'hint', style: 'margin:8px 0 0' }, 'Noch ' + eur(B.open) + ' sind keinem Topf zugeteilt.') : null));
  body.append(card('Einnahmen aufteilen', h('ul', {}, B.incomes.map(({ entry: e, allocated, open }) => {
    const done = allocated > 0 && open < 0.005, status = done ? '✓ verteilt' : allocated > 0 ? eur(open) + ' offen' : 'nicht aufgeteilt';
    return h('li', { class: 'inc' }, catIcon('in', e.cat), h('div', { class: 't' }, h('div', {}, e.title), h('small', {}, new Date(e.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) + ' · ' + eur(e.amount)),
      h('small', { class: 'status ' + (done ? 'done' : allocated > 0 ? 'part' : 'none') }, status)), h('button', { class: done ? 'ghost' : 'ok', onclick: () => openSplit(e) }, allocated > 0 ? 'Ändern' : 'Aufteilen'));
  }))));
  const withB = B.cats.filter(c => c.budget > 0).sort((a, b) => b.pct - a.pct), noB = B.cats.filter(c => c.budget <= 0 && c.spent > 0).sort((a, b) => b.spent - a.spent);
  if (withB.length) {
    body.append(card('Deine Töpfe', h('ul', { class: 'topfs' }, withB.map(c => {
      const state = c.pct > 1 ? 'over' : c.pct >= 0.8 ? 'warn' : 'ok';
      return h('li', { class: 'topf' }, h('div', { class: 'tl' }, catIcon('out', c.cat), h('div', { class: 't' }, h('div', {}, c.cat), h('small', {}, L.fmt(c.spent) + ' von ' + L.fmt(c.budget))),
        h('b', { class: 's-' + state }, c.remaining >= 0 ? 'noch ' + L.fmt(c.remaining) : L.fmt(-c.remaining) + ' drüber')),
        h('div', { class: 'bar s-' + state }, h('i', { style: `width:${Math.min(100, c.pct * 100)}%` })));
    }))));
  }
  if (noB.length) body.append(h('details', { class: 'card nob' }, h('summary', {}, 'Ausgaben ohne Topf (' + noB.length + ')'), h('ul', {}, noB.map(c => h('li', { class: 'nobrow' }, catIcon('out', c.cat), h('div', { class: 't' }, c.cat), h('b', { class: 'out' }, eur(c.spent)))))));
}

/* ------------------------------------------------------------------ Rückblick */
function renderReview() {
  const ym = ymOf(cur), body = $('#reviewBody'); body.innerHTML = '';
  for (let k = 6; k >= 0; k--) ensure(L.ymAdd(ym, -k));
  const cmp = L.compareMonths(db, ym), c = cmp.cur, over = isOver(ym);
  if (!c.has) { body.append(emptyCard('', 'Für ' + L.monthLabel(ym) + ' gibt es noch keine Buchungen', 'Sobald Buchungen da sind, siehst du hier den Vergleich zum Vormonat, das Ranking deiner Kosten und deine Gewohnheiten.')); return; }

  body.append(h('div', { class: 'card hero' }, h('small', {}, over ? 'Monatsrückblick' : 'Zwischenstand – der Monat läuft noch'),
    h('div', { class: 'big' }, eur(c.spend)), h('div', { class: 'sub' }, 'Ausgaben ', cmp.hasPrev ? pill(c.spend - cmp.prev.spend, 'zum ' + L.monthName(cmp.prevYm)) : h('span', { class: 'hint' }, '(kein Vormonat zum Vergleichen)')),
    h('div', { class: 'trio' }, stat('Einnahmen', eur(c.income), 'in'), stat('Gespart', eur(c.saved)), stat(c.rest >= 0 ? 'Übrig' : 'Minus', eur(Math.abs(c.rest)), c.rest >= 0 ? 'in' : 'out'))));

  const ins = L.insights(db, ym);
  body.append(card('Das fällt auf', ins.length ? h('ul', { class: 'ins' }, ins.map(i => h('li', { class: i.tone }, h('span', { class: 'idot' }), h('span', {}, i.text)))) : h('p', { class: 'hint' }, cmp.hasPrev ? 'Keine großen Veränderungen zum ' + L.monthName(cmp.prevYm) + '.' : 'Für den Vergleich fehlt der Vormonat. Ab dem nächsten Monat siehst du hier, was sich verändert hat.')));

  body.append(closingCard(ym));

  // Kategorien im Vergleich
  const rows = cmp.rows.filter(r => r.cur > 0 || r.prev > 0 || r.avg > 0), pctText = p => p == null ? '' : ' (' + (p > 0 ? '+' : '−') + Math.round(Math.abs(p) * 100) + ' %)';
  const mk = r => {
    const d = UI.base === 'prev' ? r.delta : r.deltaAvg, ok = UI.base === 'prev' ? cmp.hasPrev : cmp.avgCount > 0;
    return h('li', { class: 'cmp' }, catIcon('out', r.cat), h('div', { class: 't' }, h('div', {}, r.cat), h('small', {}, UI.base === 'prev' ? (cmp.hasPrev ? L.monthName(cmp.prevYm) + ': ' + eur(r.prev) : '') : 'Ø ' + eur(r.avg))), spark(r.series), h('div', { class: 'cr' }, h('b', {}, eur(r.cur)), ok ? pill(d) : null));
  };
  const head = rows.slice(0, 8), tail = rows.slice(8);
  body.append(card('Kategorien im Vergleich', chips([['prev', 'Zum Vormonat'], ['avg', 'Zum Ø der letzten Monate']], UI.base, v => { UI.base = v; render(); }),
    h('ul', {}, head.map(mk)), tail.length ? h('details', {}, h('summary', {}, 'Alle anzeigen (' + tail.length + ' weitere)'), h('ul', {}, tail.map(mk))) : null));

  // Ranking
  const R = L.ranking(db, ym, { by: UI.rankBy, months: UI.rankMonths, kind: UI.rankKind }), top = R.rows.length ? R.rows[0].amount : 1;
  const rk = r => h('li', { class: 'rk' }, h('span', { class: 'rn' }, r.rank),
    h('div', { class: 't' }, h('div', {}, UI.rankBy === 'cat' ? r.label : L.prettyTitle(r.label)), h('small', {}, r.kind ? h('span', { class: 'kdot', title: L.KINDS[r.kind].label, style: `background:${L.KINDS[r.kind].color};margin-right:6px` }) : null, (r.count > 1 ? r.count + '× · ' : '') + (r.cat || '') + (r.date ? ' · ' + new Date(r.date).toLocaleDateString('de-DE') : ''))),
    h('div', { class: 'rr' }, h('b', {}, eur(r.amount)), h('small', {}, Math.round(r.share * 100) + '\u00a0%')),
    h('div', { class: 'rbar' }, h('i', { style: `width:${r.amount / top * 100}%;background:${catOf('out', r.cat).color}` })));
  body.append(card('Ranking: Wofür geht das Geld drauf?',
    chips([['payee', 'Händler'], ['item', 'Einzelposten'], ['cat', 'Kategorien']], UI.rankBy, v => { UI.rankBy = v; render(); }),
    chips([[1, 'Dieser Monat'], [3, '3 Monate'], [12, '12 Monate']], UI.rankMonths, v => { UI.rankMonths = v; render(); }),
    chips([[null, 'Alle'], ['must', 'Muss'], ['lever', 'Hebel'], ['habit', 'Gewohnheit'], ['none', 'Offen']], UI.rankKind, v => { UI.rankKind = v; render(); }),
    R.rows.length ? h('ul', { class: 'rank' }, R.rows.slice(0, 10).map(rk)) : h('p', { class: 'hint' }, 'Keine Ausgaben für diese Auswahl.'),
    R.rows.length > 10 ? h('details', {}, h('summary', {}, 'Alle anzeigen (' + (R.rows.length - 10) + ' weitere)'), h('ul', { class: 'rank' }, R.rows.slice(10, 60).map(rk))) : null,
    R.rows.length ? h('p', { class: 'hint', style: 'margin:8px 0 0' }, 'Summe: ' + eur(R.total) + ' (ohne Sparen)') : null));

  // Muss / Hebel / Gewohnheit
  const K = L.kindBreakdown(db, ym), prevK = L.kindBreakdown(db, cmp.prevYm), parts = K.parts;
  if (K.total > 0) {
    const meta = k => k === 'none' ? { label: 'Nicht eingeordnet', color: '#8a8f98' } : L.KINDS[k];
    body.append(card('Muss · Hebel · Gewohnheit', stackBar(parts.map(p => ({ pct: p.share * 100, color: meta(p.kind).color, label: meta(p.kind).label }))),
      h('ul', { class: 'kl' }, parts.filter(p => p.amount > 0 || p.kind !== 'none').map(p => h('li', {}, h('span', { class: 'kdot', style: `background:${meta(p.kind).color}` }), h('span', { class: 'kn' }, meta(p.kind).label), h('b', {}, eur(p.amount)), h('small', {}, Math.round(p.share * 100) + ' %'),
        cmp.hasPrev && p.kind !== 'none' ? pill(p.amount - prevK.parts.find(x => x.kind === p.kind).amount) : null))),
      K.potential > 0 ? h('p', { class: 'tip' }, 'Hebel und Gewohnheiten zusammen: ', h('b', {}, eur(K.potential)), ' im Monat. Hier kannst du am leichtesten sparen.') : null,
      null));
    if (cmp.hasPrev) body.append(changesCard(ym, cmp));
  }

  // Gewohnheiten-Check
  const goal = db.goal && db.goal.text;
  if (!goal) {
    const inp = h('input', { placeholder: 'z. B. 3.000 € für den Urlaub im Juni', maxlength: 80, 'aria-label': 'Ziel' });
    body.append(card('Dein Ziel', h('p', { class: 'hint' }, 'Wofür sparst du? Damit kann ich dich bei Gewohnheiten fragen, ob sie noch dazu passen.'), inp, h('button', { class: 'ok', onclick: () => { if (inp.value.trim()) { db.goal.text = inp.value.trim(); save(); render(); } } }, 'Ziel speichern')));
  } else {
    const due = L.habitsDue(db, ym), groups = L.habitGroups(db, ym), decided = groups.filter(g => g.decision && g.decision.answer !== 'later' && !due.includes(g));
    const kids = [];
    if (due.length) due.forEach(g => kids.push(habitQuestion(g, goal)));
    else if (!groups.length) kids.push(h('p', { class: 'hint' }, 'Noch keine Gewohnheiten. Ordne oben im Monatsabschluss Posten wie Kaffee unterwegs oder Lieferdienst als „Gewohnheit“ ein, dann frage ich dich hier, ob sie noch zu deinem Ziel passen.'));
    else kids.push(h('p', { class: 'hint' }, 'Aktuell gibt es nichts zu prüfen. Ich frage nur nach Gewohnheiten, die du regelmäßig und mit spürbarem Betrag hast, und melde mich in 3 Monaten wieder.'));
    decided.slice(0, 4).forEach(g => kids.push(habitProgress(g)));
    const saving = L.habitSavings(db, ym);
    if (saving > 0) kids.push(h('p', { class: 'tip' }, 'Durch deine Entscheidungen sparst du rund ', h('b', {}, eur(saving)), ' im Monat.'));
    body.append(card('Gewohnheiten prüfen', h('p', { class: 'goal' }, 'Dein Ziel: ' + goal), ...kids));
  }
}
function habitQuestion(g, goal) {
  const ans = (answer, target) => () => { db.habits[g.key] = { answer, date: new Date().toISOString().slice(0, 10), base: g.avg, title: g.title, ...(target != null ? { target } : {}) }; save(); render(); };
  const reduce = () => { const v = prompt('Wie viel pro Monat wäre für „' + g.name + '“ okay? (in €)', String(Math.round(g.avg / 2))); if (v == null) return; const t = parseFloat(String(v).replace(',', '.')); if (t >= 0) ans('reduce', t)(); };
  const other = () => { const e = db.entries.filter(x => x.type === 'out' && (L.titleKey(x.title) || x.title.toLowerCase()) === g.key).sort((a, b) => b.date.localeCompare(a.date))[0]; if (e) openKindSheet(e); };
  return h('div', { class: 'hq' },
    h('div', { class: 'hqt' }, h('b', {}, g.name), h('small', {}, 'Ø ' + eur(g.avg) + ' im Monat · ' + g.count + '× in 3 Monaten')),
    h('p', {}, 'Hilft dir das bei deinem Ziel?'),
    h('div', { class: 'hbtn' }, h('button', { class: 'ghost', onclick: ans('keep') }, 'Behalten'), h('button', { class: 'ghost', onclick: reduce }, 'Reduzieren'), h('button', { class: 'ghost', onclick: ans('cut') }, 'Streichen')),
    h('div', { class: 'hlinks' }, h('button', { onclick: other }, 'Keine Gewohnheit'), h('button', { onclick: ans('later') }, 'Später fragen')));
}
function habitProgress(g) {
  if (g.decision.answer === 'later') return null;
  const d = g.decision, txt = d.answer === 'keep' ? 'bleibt' : d.answer === 'cut' ? 'gestrichen' : 'reduziert auf ' + eur(d.target != null ? d.target : d.base / 2);
  const goalAmt = d.answer === 'cut' ? 0 : d.answer === 'reduce' ? (d.target != null ? d.target : d.base / 2) : d.base;
  const thisMonth = L.ranking(db, ymOf(cur), { by: 'payee', months: 1 }).rows.find(r => L.titleKey(r.label) === g.key);
  const spent = thisMonth ? thisMonth.amount : 0, ok = d.answer === 'keep' || spent <= goalAmt + 0.5;
  return h('div', { class: 'hp' }, h('span', { class: 'kdot', style: 'background:' + (ok ? 'var(--in)' : 'var(--warn)') }), h('div', {}, h('b', {}, g.name + ' – ' + txt), h('small', {}, 'Dieser Monat: ' + eur(spent) + (d.answer === 'keep' ? '' : ' · Ziel: ' + eur(goalAmt)) + ' · vorher Ø ' + eur(d.base))));
}

/* ------------------------------------------------------------------ Mehr, Ziel */
function renderMore() {
  $('#goalSummary').textContent = db.goal && db.goal.text ? db.goal.text : 'Noch kein Ziel gesetzt';
  const nr = Object.keys(db.rules || {}).length; $('#kindSummary').textContent = nr ? nr + ' Händler gemerkt' : 'Muss, Hebel oder Gewohnheit';
}
function renderGoal() {
  $('#goalText').value = db.goal.text || ''; $('#goalSave').value = db.goal.save || '';
  const gl = $('#habitList'); gl.innerHTML = '';
  const groups = L.habitGroups(db, ymOf(cur), 6);
  if (!groups.length) gl.append(h('p', { class: 'hint' }, 'Noch keine Gewohnheiten markiert.'));
  for (const g of groups) {
    const d = g.decision, txt = !d ? 'noch offen' : d.answer === 'later' ? 'später' : d.answer === 'keep' ? 'bleibt' : d.answer === 'cut' ? 'gestrichen' : 'reduziert auf ' + eur(d.target != null ? d.target : d.base / 2);
    gl.append(h('li', {}, h('span', { class: 'kdot', style: 'background:#8e6bb5' }), h('div', { class: 't' }, h('div', {}, g.name), h('small', {}, 'Ø ' + eur(g.avg) + '/Monat · ' + txt)), d ? h('button', { onclick: () => { delete db.habits[g.key]; save(); render(); } }, '↺') : null));
  }
  const rl = $('#ruleList'); rl.innerHTML = '';
  const entries = Object.entries(db.rules || {}).sort((a, b) => a[0].localeCompare(b[0]));
  if (!entries.length) rl.append(h('p', { class: 'hint' }, 'Noch nichts gemerkt.'));
  for (const [key, kind] of entries) {
    const sel = h('select', { 'aria-label': 'Art für ' + key }, ['must', 'lever', 'habit', 'save'].map(k => h('option', { value: k, selected: k === kind }, L.KINDS[k].label)));
    sel.onchange = () => { db.rules[key] = sel.value; save(); };
    rl.append(h('li', { class: 'rule' }, h('div', { class: 't' }, key), sel, h('button', { 'aria-label': 'Vergessen', onclick: () => { delete db.rules[key]; save(); render(); } }, '×')));
  }
}

/* ------------------------------------------------------------------ Verdrahtung */
function initFeatures() {
  $$('.tabbar button').forEach(b => b.onclick = () => { view = b.dataset.v; render(); window.scrollTo(0, 0); });
  $$('[data-go]').forEach(b => b.onclick = () => { view = b.dataset.go; render(); window.scrollTo(0, 0); });
  $('#goalSaveBtn').onclick = () => { db.goal.text = $('#goalText').value.trim(); db.goal.save = parseFloat($('#goalSave').value) || 0; save(); const b = $('#goalSaveBtn'); b.textContent = 'Gespeichert ✓'; setTimeout(() => b.textContent = 'Speichern', 1400); };
  $('#quickKind').onclick = openKindFlow; $('#kindLink').onclick = openKindFlow;
  // Monatsende-Pop-up
  $('#endGo').onclick = () => { $('#endDlg').close(); const t = END; END = null; if (t) { openReview(t.ym); setTimeout(() => { const c = $('#closing'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80); } };
  $('#endLater').onclick = () => { $('#endDlg').close(); END = null; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(maybeMonthEndPopup, 300); });
  setTimeout(maybeMonthEndPopup, 600);
  // Einordnen-Fenster
  $$('#kindDlg [data-k]').forEach(b => b.onclick = () => pickKind(b.dataset.k));
  $('#kindSkip').onclick = skipKind; $('#kindClose').onclick = () => { $('#kindDlg').close(); KF = null; render(); };
  // Aufteilen-Fenster
  $('#splitSuggest').onclick = splitSuggest; $('#splitLast').onclick = splitLast; $('#splitRest').onclick = splitRest;
  $('#splitClear').onclick = () => { SP.vals = {}; buildSplitRows(); };
  $('#splitSave').onclick = splitSave; $('#splitLater').onclick = () => { $('#splitDlg').close(); SP = null; render(); };
  // Art im Eintragsdialog
  $$('#form input[name=kind]').forEach(r => r.onchange = updateKindRow);
  $('#form').addEventListener('input', updateKindRow);
  $('#splitFromDlg').onclick = () => { const e = db.entries.find(x => x.id === editId); $('#dlg').close(); if (e) openSplit(e); };
}
