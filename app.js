'use strict';
/* =====================================================================
   MEU CICLO — acompanhamento do ciclo menstrual
   Seções: 1 Utilidades · 2 Dados/armazenamento (troque por API no futuro) ·
           3 Cálculos · 4 UI base · 5 Modais · 6 Telas · 7 Ações · 8 Início
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(16).slice(2));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => iso(new Date());
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(new Date(s + 'T12:00:00')) === s;
const fmtDate = s => isDate(s) ? `${s.slice(8)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—';
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5); /* a − b */
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const mean = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
const shiftMonth = (k, n) => { const [y, m] = k.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; };
const hash = s => { let h = 5381; for (const c of 'ciclo|' + s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h); };
const FLOWS = { leve: 'Leve', moderado: 'Moderado', intenso: 'Intenso' };
const SYMS = ['Cólica', 'Dor de cabeça', 'Inchaço', 'Humor alterado', 'Cansaço', 'Seios sensíveis', 'Acne', 'Náusea', 'Dor lombar', 'Desejo por doces'];

/* ---------- 2. Dados e armazenamento ---------- */
const KEYS = { v1: 'meu-ciclo-v1', prev: 'meu-ciclo-v1-anterior' };
let db, storageOk = true, bootInfo = { corrupted: false };
const emptyDB = () => ({ version: 1, meta: { createdAt: new Date().toISOString(), lastSaved: null, lastBackup: null }, settings: { cycleLen: 28, periodLen: 5, lutealLen: 14, notify: false, passHash: '', lastNotified: '' }, periods: [] });
function normalizeDB(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.periods)) throw new Error('não encontrei a lista de registros no arquivo.');
  const d = emptyDB(), s = raw.settings || {}, num = (v, lo, hi, df) => { v = +v; return v >= lo && v <= hi ? Math.round(v) : df; };
  Object.assign(d.settings, { cycleLen: num(s.cycleLen, 15, 60, 28), periodLen: num(s.periodLen, 1, 15, 5), lutealLen: num(s.lutealLen, 8, 18, 14), notify: !!s.notify, passHash: typeof s.passHash === 'string' ? s.passHash : '', lastNotified: String(s.lastNotified || '') });
  d.meta.lastBackup = raw.meta?.lastBackup || null; let warnings = 0; const ids = new Set();
  raw.periods.forEach(p => {
    if (!p || !isDate(p.start) || (p.end && (!isDate(p.end) || p.end < p.start))) { warnings++; return; }
    const id = String(p.id || uid()); if (ids.has(id)) { warnings++; return; } ids.add(id);
    d.periods.push({ id, start: p.start, end: p.end || '', flow: FLOWS[p.flow] ? p.flow : 'moderado', symptoms: (Array.isArray(p.symptoms) ? p.symptoms : []).map(String).slice(0, 20), notes: String(p.notes || '').slice(0, 500) });
  });
  return { db: d, warnings };
}
const readJSON = key => { try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; } catch { return null; } };
function loadDB() {
  let raw = null;
  try { raw = localStorage.getItem(KEYS.v1); } catch { storageOk = false; }
  if (raw) {
    try { return normalizeDB(JSON.parse(raw)).db; }
    catch { try { localStorage.setItem(KEYS.v1 + '-corrompido-' + Date.now(), raw); } catch { } bootInfo.corrupted = true; }
  }
  return emptyDB();
}
function save() {
  db.meta.lastSaved = new Date().toISOString();
  try { localStorage.setItem(KEYS.v1, JSON.stringify(db)); storageOk = true; } catch { storageOk = false; }
  paintSaveIndicator();
}
const snapshotPrev = () => { try { localStorage.setItem(KEYS.prev, JSON.stringify(db)); } catch { } };

/* ---------- 3. Cálculos ---------- */
let M = {};
function calc() {
  const rs = [...db.periods].sort((a, b) => a.start < b.start ? -1 : 1), cy = [];
  for (let i = 1; i < rs.length; i++) cy.push({ from: rs[i - 1].start, to: rs[i].start, len: diffDays(rs[i].start, rs[i - 1].start) });
  const ok = cy.filter(c => c.len >= 15 && c.len <= 60).map(c => c.len), s = db.settings;
  const du = rs.filter(r => r.end).map(r => diffDays(r.end, r.start) + 1);
  return { rs, cy, ok, cl: ok.length ? mean(ok.slice(-6)) : s.cycleLen, pl: du.length ? mean(du.slice(-6)) : s.periodLen, lut: s.lutealLen, last: rs.length ? rs[rs.length - 1].start : '' };
}
/* Em que ponto do ciclo está a data d? (usa ciclos reais e projeta os futuros pela média) */
function cycleAt(d) {
  let i = -1; M.rs.forEach((r, j) => { if (r.start <= d) i = j; }); if (i < 0) return null;
  const a = M.rs[i], n = M.rs[i + 1]; let len = M.cl, start = a.start, real = true, pl = a.end ? diffDays(a.end, a.start) + 1 : M.pl;
  if (n) len = Math.min(diffDays(n.start, a.start), 60);
  else if (diffDays(d, a.start) >= len) { const k = Math.floor(diffDays(d, a.start) / len); if (k > 24) return null; start = addDays(a.start, k * len); real = false; pl = M.pl; }
  const day = diffDays(d, start) + 1; if (day > len) return null;
  const ov = Math.max(pl + 1, len - M.lut);
  const type = day <= pl ? (real ? 'period' : 'pred') : day === ov ? 'ov' : day >= ov - 5 && day <= ov + 1 ? 'fert' : day < ov ? 'foll' : 'lut';
  return { type, day, len, ov, real, start, pl };
}
function nextInfo() {
  if (!M.last) return null; const T = todayISO(), nx = addDays(M.last, M.cl), od = Math.max(M.pl + 1, M.cl - M.lut);
  const win = base => { const ov = addDays(base, od - 1); return { ov, fs: addDays(ov, -5), fe: addDays(ov, 1) }; };
  const cur = win(M.last);
  return { next: nx, f: cur.fe >= T ? cur : win(nx) };
}
const overlaps = (s, e, except) => db.periods.some(r => r.id !== except && s <= (r.end || r.start) && (e || s) >= r.start);
const newPeriodRec = start => ({ id: uid(), start, end: '', flow: 'moderado', symptoms: [], notes: '' });

/* ---------- 4. UI base (ícones, toasts, modais — vindos do arquivo-base) ---------- */
const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  bar: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  left: '<polyline points="15 18 9 12 15 6"/>', right: '<polyline points="9 18 15 12 9 6"/>', down: '<polyline points="6 9 12 15 18 9"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
};
const icon = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
ICONS.drop = '<path d="M12 2.7s7 7.2 7 12a7 7 0 0 1-14 0c0-4.8 7-12 7-12z"/>';
function toast(msg, type = 'ok') {
  const el = document.createElement('div'); el.className = 'toast ' + type; el.textContent = msg; $('#toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, type === 'warn' || type === 'err' ? 6500 : 3200);
}
function paintSaveIndicator() {
  const el = $('#saveInd'); if (!el) return; const t = db.meta.lastSaved ? new Date(db.meta.lastSaved) : null;
  el.className = 'save-ind' + (storageOk ? '' : ' err');
  el.innerHTML = storageOk ? `<i></i><span>${t ? 'Salvo às ' + pad(t.getHours()) + ':' + pad(t.getMinutes()) : 'Salvamento automático ativo'}</span>` : '<i></i><span>Não foi possível salvar!</span>';
}
const tip = $('#tip');
document.addEventListener('mousemove', e => { const el = e.target.closest?.('[data-tip]'); if (!el) { tip.classList.remove('on'); return; } tip.textContent = el.getAttribute('data-tip'); tip.classList.add('on'); const w = tip.offsetWidth; tip.style.left = Math.min(innerWidth - w - 10, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 18) + 'px'; });
document.addEventListener('scroll', () => tip.classList.remove('on'), true);
function empty(ic, title, text, action = '') { return `<div class="empty">${icon(ic, 38)}<b>${esc(title)}</b><p>${text}</p>${action}</div>`; }
let modalN = 0;
function openModal({ title, body, wide = false, onClose }) {
  const dlg = document.createElement('dialog'), id = 'mt' + (++modalN);
  dlg.className = 'modal' + (wide ? ' wide' : ''); dlg.setAttribute('aria-labelledby', id);
  dlg.innerHTML = `<div class="modal-head"><h3 id="${id}">${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button></div><div class="modal-body">${body}</div>`;
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  dlg.addEventListener('close', () => { dlg.remove(); onClose && onClose(); });
  document.body.appendChild(dlg); dlg.showModal(); return dlg;
}
function confirmBox({ title, message, confirm = 'Confirmar', danger = false, typed = null }) {
  return new Promise(res => {
    let result = false;
    const dlg = openModal({ title, body: `<p style="margin-top:0">${message}</p>${typed ? `<div class="field"><label for="cf-typed">Digite <b>${esc(typed)}</b> para confirmar</label><input type="text" id="cf-typed" autocomplete="off"></div>` : ''}<div class="modal-foot"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn ${danger ? 'danger solid' : 'primary'}" id="cf-ok" ${typed ? 'disabled' : ''}>${esc(confirm)}</button></div>`, onClose: () => res(result) });
    const ok = $('#cf-ok', dlg); ok.addEventListener('click', () => { result = true; dlg.close(); });
    if (typed) $('#cf-typed', dlg).addEventListener('input', e => { ok.disabled = e.target.value.trim() !== typed; });
    (typed ? $('#cf-typed', dlg) : $('[data-close].btn', dlg)).focus();
  });
}
function downloadFile(name, content, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

/* ---------- 6. Telas ---------- */
const ui = { view: 'dashboard', cal: todayISO().slice(0, 7), dismissed: {} };
const NAV = [['dashboard', 'Início', 'grid', 'Visão geral do ciclo'], ['calendar', 'Calendário', 'calendar', 'Menstruação, fertilidade e previsões'], ['history', 'Histórico', 'list', 'Todos os ciclos registrados'], ['settings', 'Configurações', 'sliders', 'Ciclo, segurança e backup']];
const PH = { period: 'Fase menstrual', pred: 'Menstruação prevista', foll: 'Fase folicular', fert: 'Janela fértil', ov: 'Ovulação estimada', lut: 'Fase lútea' };
const kpi = (l, v, s = '', cls = '') => `<div class="kpi ${cls}"><div class="k-l">${l}</div><div class="k-v">${v}</div><div class="k-s">${s}</div></div>`;
const rel = (a, b) => { const d = diffDays(a, todayISO()); return d > 0 ? `em ${plural(d, 'dia', 'dias')}` : d === 0 ? 'hoje' : (b >= todayISO() ? 'em andamento' : 'já passou'); };

function calHTML() {
  const [y, m] = ui.cal.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate(), T = todayISO();
  let cells = '<i></i>'.repeat(first);
  for (let i = 1; i <= n; i++) {
    const d = `${y}-${pad(m)}-${pad(i)}`, c = cycleAt(d), t = c && ['period', 'pred', 'fert', 'ov'].includes(c.type) ? c.type : '', outside = c && !['fert', 'ov', 'period', 'pred'].includes(c.type);
    cells += `<button type="button" class="cd ${t} ${outside ? 'outside-fertility' : ''} ${d === T ? 'today' : ''}" data-act="day" data-d="${d}" aria-label="${fmtDate(d)}${t ? ', ' + PH[t] : outside ? ', fora da janela fértil estimada' : ''}">${i}</button>`;
  }
  return `<div class="cal-head"><button class="icon-btn" data-act="calPrev" aria-label="Mês anterior">${icon('left')}</button><h2>${MONTHS[m - 1]} ${y}</h2><button class="icon-btn" data-act="calNext" aria-label="Próximo mês">${icon('right')}</button></div>
  <div class="cd-grid cd-wk">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div><div class="cd-grid">${cells}</div>
  <div class="legend"><span><i class="dot period"></i>Menstruação</span><span><i class="dot pred"></i>Prevista</span><span><i class="dot fert"></i>Janela fértil estimada</span><span><i class="dot ov"></i>Ovulação estimada</span><span><i class="dot outside-fertility"></i>Fora da janela fértil estimada</span></div>
  <div class="cal-safety-note"><b>Importante sobre relações sexuais</b><p>O calendário não consegue indicar dias em que seja possível fazer sexo sem risco de gravidez. Mesmo fora da janela fértil estimada, ainda pode ocorrer gravidez. Se não desejam engravidar, usem preservativo ou outro método contraceptivo confiável em todas as relações.</p></div>
  <div class="cal-foot"><button class="btn sm ghost" data-act="calToday">Hoje</button> <span class="muted small">Toque em um dia para ver detalhes ou registrar.</span></div>`;
}
const noData = () => `<div class="card">${empty('drop', 'Nenhuma menstruação registrada', 'Registre a primeira menstruação para ver previsões, calendário e histórico.', `<button class="btn primary" data-act="newPeriod">${icon('plus', 16)} Registrar menstruação</button>`)}</div>`;
function dashboard() {
  if (!M.rs.length) return noData();
  const T = todayISO(), N = nextInfo(), c = cycleAt(T), d = diffDays(N.next, T), late = d < 0;
  const vr = M.ok.length > 1 ? `${Math.min(...M.ok)} a ${Math.max(...M.ok)} dias` : 'poucos dados ainda';
  const ev = [['Menstruação prevista', N.next, addDays(N.next, M.pl - 1), 'period'], ['Janela fértil', N.f.fs, N.f.fe, 'fert'], ['Ovulação estimada', N.f.ov, N.f.ov, 'ov']].sort((a, b) => a[1] < b[1] ? -1 : 1);
  return `<div class="view-anim"><div class="kpis">
  ${kpi('Próxima menstruação (prevista)', fmtDate(N.next), late ? `${plural(-d, 'dia', 'dias')} de atraso` : d === 0 ? 'Prevista para hoje' : `Faltam ${plural(d, 'dia', 'dias')}`, 'hero')}
  ${kpi('Fase atual', late ? 'Aguardando a menstruação' : PH[c?.type] || '—', c && !late ? `Dia ${c.day} de um ciclo de ${c.len} dias` : 'Previsão já passou')}
  ${kpi('Última menstruação', fmtDate(M.last), `Há ${plural(diffDays(T, M.last), 'dia', 'dias')}`)}
  ${kpi('Ciclo médio', plural(M.cl, 'dia', 'dias'), 'Variação: ' + vr)}
  ${kpi('Menstruação média', plural(M.pl, 'dia', 'dias'), 'Dos últimos registros')}
  ${kpi('Janela fértil estimada', `${fmtDate(N.f.fs)} a ${fmtDate(N.f.fe)}`, `Ovulação ≈ ${fmtDate(N.f.ov)}`)}</div>
  <div class="grid g21"><div class="card">${calHTML()}</div><div class="card"><h2>Próximos eventos</h2>${ev.map(([t, a, b, k]) => `<div class="li"><div class="t"><b><i class="dot ${k}"></i> ${t}</b><small>${a === b ? fmtDate(a) : fmtDate(a) + ' a ' + fmtDate(b)}</small></div><span class="badge st-info">${rel(a, b)}</span></div>`).join('')}</div></div>
  <div class="banner info">${icon('info')}<span>As previsões são <b>estimativas aproximadas</b> baseadas nos seus registros e <b>não devem ser usadas como método contraceptivo</b>.</span></div></div>`;
}
const calView = () => `<div class="view-anim"><div class="card">${calHTML()}</div></div>`;
function historyView() {
  if (!M.rs.length) return noData();
  const rows = [...M.rs].reverse().map(p => {
    const i = M.rs.indexOf(p), prev = M.rs[i - 1], cl = prev ? diffDays(p.start, prev.start) : null, du = p.end ? diffDays(p.end, p.start) + 1 : null, dv = cl != null && M.ok.length ? cl - M.cl : null;
    return `<tr><td>${fmtDate(p.start)}</td><td>${fmtDate(p.end)}</td><td class="num">${du ? du + ' d' : '—'}</td><td class="num">${cl != null ? cl + ' d' : '—'}</td><td class="num">${dv == null ? '—' : (dv > 0 ? '+' : '') + dv + ' d'}</td><td>${FLOWS[p.flow]}</td><td class="hide-sm">${p.symptoms.map(esc).join(', ') || '—'}</td><td class="acts"><button class="icon-btn" data-act="editPeriod" data-id="${p.id}" aria-label="Editar">${icon('edit', 16)}</button><button class="icon-btn del" data-act="delPeriod" data-id="${p.id}" aria-label="Excluir">${icon('trash', 16)}</button></td></tr>`;
  }).join('');
  const cs = M.cy.slice(-12), mx = Math.max(...cs.map(c => c.len), 1);
  return `<div class="view-anim"><div class="card"><h2>Duração dos ciclos <span class="sub">últimos ${cs.length}</span></h2>${cs.length ? `<div class="hb">${cs.map(c => `<div class="hb-row"><div class="nm"><span>${fmtDate(c.from).slice(0, 5)} → ${fmtDate(c.to).slice(0, 5)}</span></div><div class="tr"><i style="width:${c.len / mx * 100}%;background:var(--primary)"></i></div><div class="vl">${c.len} dias</div></div>`).join('')}</div>` : '<p class="muted">Registre ao menos 2 menstruações para comparar os ciclos.</p>'}</div>
  <div class="card"><h2>Todas as menstruações <span class="sub">“vs média” compara o ciclo com a média atual (${M.cl} d)</span></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Início</th><th>Término</th><th class="num">Duração</th><th class="num">Ciclo</th><th class="num">vs média</th><th>Fluxo</th><th class="hide-sm">Sintomas</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div></div>`;
}
function settingsView() {
  const s = db.settings, lb = db.meta.lastBackup ? fmtDate(db.meta.lastBackup.slice(0, 10)) : 'nunca';
  return `<div class="view-anim"><div class="grid g2" style="align-items:start">
  <form class="card" id="setForm" novalidate><h2>Parâmetros do ciclo</h2><p class="muted small" style="margin-top:0">Valem enquanto há poucos registros; depois, as médias dos últimos ciclos assumem.</p>
  <div class="row"><div class="field"><label for="sC">Duração do ciclo (dias)</label><input type="number" id="sC" min="15" max="60" value="${s.cycleLen}"></div><div class="field"><label for="sP">Duração da menstruação (dias)</label><input type="number" id="sP" min="1" max="15" value="${s.periodLen}"></div><div class="field"><label for="sL">Fase lútea (dias)</label><input type="number" id="sL" min="8" max="18" value="${s.lutealLen}"><small>Da ovulação à próxima menstruação (padrão 14).</small></div></div>
  <div class="field"><label for="sLast">Data da última menstruação</label><input type="date" id="sLast" max="${todayISO()}" value="${M.last}"><small>Alterar cria um novo registro nessa data.</small></div>
  <label class="opt"><input type="checkbox" id="sN" ${s.notify ? 'checked' : ''}><span><b>Lembrete de menstruação próxima</b><small>Notificação do navegador até 2 dias antes, com o site aberto.</small></span></label>
  <div class="field"><label for="sPw">Senha de acesso ${s.passHash ? '(definida — digite para trocar)' : ''}</label><input type="password" id="sPw" autocomplete="new-password" placeholder="mínimo 4 caracteres"><small>É uma trava simples de tela: não criptografa os dados guardados no navegador.</small></div>
  <div class="form-error" id="sErr" role="alert"></div><div class="modal-foot" style="justify-content:flex-start"><button class="btn primary">Salvar</button>${s.passHash ? '<button type="button" class="btn" data-act="rmPass">Remover senha</button><button type="button" class="btn" data-act="lockNow">Bloquear agora</button>' : ''}</div></form>
  <div class="card"><h2>Backup e dados</h2><p class="muted small" style="margin-top:0">Último backup exportado: <b>${lb}</b>. Os dados ficam só neste navegador.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" data-act="exportBackup">${icon('download', 16)} Exportar backup (JSON)</button><button class="btn" data-act="importBackup">${icon('upload', 16)} Importar backup</button><button class="btn" data-act="exportCsv">${icon('file', 16)} Exportar CSV</button></div>
  ${localStorage.getItem(KEYS.prev) ? `<p class="small" style="margin-bottom:6px">Há uma cópia do estado anterior à última importação/limpeza.</p><button class="btn sm" data-act="restorePrev">Restaurar estado anterior</button>` : ''}
  <hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><button class="btn danger" data-act="clearData">${icon('trash', 16)} Apagar todos os dados</button></div></div></div>`;
}
const views = { dashboard, calendar: calView, history: historyView, settings: settingsView };
function banners() {
  let h = '';
  if (!storageOk) h += `<div class="banner err">${icon('alert')}<span><b>Não foi possível salvar no navegador</b> (modo privado ou armazenamento bloqueado). Os dados existem só nesta sessão — exporte um backup.</span><button class="btn sm" data-act="exportBackup">Exportar backup</button></div>`;
  if (bootInfo.corrupted && !ui.dismissed.corrupt) h += `<div class="banner err">${icon('alert')}<span>Os dados salvos não puderam ser lidos. Uma cópia intacta foi guardada (<code>${KEYS.v1}-corrompido-…</code>). Se tiver um backup JSON, importe em Configurações.</span><button class="btn sm" data-act="dismiss" data-key="corrupt">Entendi</button></div>`;
  return h;
}
function render() {
  M = calc(); const nav = NAV.find(n => n[0] === ui.view) || NAV[0];
  $('#nav').innerHTML = NAV.map(([id, l, ic]) => `<button type="button" data-act="go" data-view="${id}" ${id === ui.view ? 'aria-current="page"' : ''}>${icon(ic)}<span>${l}</span></button>`).join('');
  $('#pageTitle').textContent = nav[1]; $('#pageSub').textContent = nav[3]; document.title = nav[1] + ' — Meu Ciclo';
  $('#banners').innerHTML = banners();
  try { $('#content').innerHTML = views[ui.view](); } catch (e) { console.error(e); $('#content').innerHTML = `<div class="card">${empty('alert', 'Não foi possível exibir esta tela', 'Seus dados estão preservados. Recarregue a página ou exporte um backup. Detalhe: ' + esc(e.message))}</div>`; }
  paintSaveIndicator();
}
function go(v) { if (!views[v]) v = 'dashboard'; ui.view = v; if (location.hash !== '#/' + v) window.history.replaceState(null, '', '#/' + v); document.body.classList.remove('nav-open'); render(); window.scrollTo({ top: 0 }); }
function commit(msg, type = 'ok') { save(); render(); if (msg) toast(msg, type); }

/* ---------- 5b. Modais do domínio ---------- */
function periodModal(id, start) {
  const p = db.periods.find(x => x.id === id), sy = new Set(p?.symptoms);
  const dlg = openModal({ title: p ? 'Editar menstruação' : 'Registrar menstruação', body: `<form novalidate>
  <div class="row"><div class="field"><label for="pS">Início *</label><input type="date" id="pS" value="${p?.start || start || todayISO()}" required></div><div class="field"><label for="pE">Término</label><input type="date" id="pE" value="${p?.end || ''}"><small>Vazio = ainda não terminou.</small></div></div>
  <div class="field"><span class="lbl">Intensidade do fluxo</span><div class="seg">${Object.entries(FLOWS).map(([k, l]) => `<label><input type="radio" name="flow" value="${k}" ${(p?.flow || 'moderado') === k ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
  <div class="field"><span class="lbl">Sintomas</span><div class="chips" id="pSy">${SYMS.map(x => `<button type="button" class="chip" aria-pressed="${sy.has(x)}" data-sym="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>
  <div class="field"><label for="pN">Observações</label><textarea id="pN" maxlength="500">${esc(p?.notes || '')}</textarea></div>
  <div class="form-error" id="pErr" role="alert"></div>
  <div class="modal-foot">${p ? '<button type="button" class="btn danger" id="pDel" style="margin-right:auto">Excluir</button>' : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Salvar</button></div></form>` });
  const q = x => $(x, dlg);
  q('#pSy').addEventListener('click', e => { const b = e.target.closest('[data-sym]'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); });
  if (p) q('#pDel').addEventListener('click', () => { dlg.close(); delPeriod(p.id); });
  q('form').addEventListener('submit', e => {
    e.preventDefault(); const s = q('#pS').value, en = q('#pE').value, err = m => { q('#pErr').textContent = m; };
    if (!isDate(s)) return err('Informe a data de início.');
    if (en && !isDate(en)) return err('Data de término inválida.');
    if (en && en < s) return err('O término não pode ser antes do início.');
    if (overlaps(s, en, p?.id)) return err('Já existe um registro que se sobrepõe a essas datas.');
    const rec = { id: p?.id || uid(), start: s, end: en, flow: q('input[name=flow]:checked').value, symptoms: $$('#pSy [aria-pressed=true]', dlg).map(b => b.dataset.sym), notes: q('#pN').value.trim() };
    if (p) Object.assign(p, rec); else db.periods.push(rec);
    ui.cal = s.slice(0, 7); dlg.close(); commit(p ? 'Registro atualizado' : 'Menstruação registrada');
  });
}
async function delPeriod(id) {
  const p = db.periods.find(x => x.id === id); if (!p) return;
  if (!await confirmBox({ title: 'Excluir registro', message: `Excluir a menstruação iniciada em <b>${fmtDate(p.start)}</b>? As previsões serão recalculadas.`, confirm: 'Excluir', danger: true })) return;
  db.periods = db.periods.filter(x => x.id !== id); commit('Registro excluído');
}
function dayModal(d) {
  const c = cycleAt(d), recs = db.periods.filter(p => d >= p.start && d <= (p.end || addDays(p.start, M.pl - 1)));
  openModal({ title: new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), body: `<p style="margin-top:0"><span class="badge st-info">${c ? PH[c.type] : 'Sem informações de ciclo'}</span> ${c ? `<span class="muted small">Dia ${c.day} de ${c.len}${c.real ? '' : ' · estimativa'}</span>` : ''}</p>
  ${c && !['fert', 'ov'].includes(c.type) ? '<p class="muted small">Este dia está fora da janela fértil estimada. Isso <b>não significa risco zero de gravidez</b> e não deve ser considerado um dia seguro para sexo sem contracepção.</p>' : ''}
  ${recs.map(p => `<div class="li"><div class="t"><b>${fmtDate(p.start)}${p.end ? ' → ' + fmtDate(p.end) : ''} · fluxo ${FLOWS[p.flow].toLowerCase()}</b><small>${p.symptoms.map(esc).join(', ') || 'Sem sintomas'}${p.notes ? ' — ' + esc(p.notes) : ''}</small></div><button class="btn sm" data-act="editPeriod" data-id="${p.id}">${icon('edit', 14)} Editar</button></div>`).join('')}
  ${d <= todayISO() ? `<div class="modal-foot"><button class="btn primary" data-act="newPeriod" data-d="${d}">${icon('plus', 16)} Menstruação começando neste dia</button></div>` : '<p class="muted small">Datas futuras mostram apenas estimativas.</p>'}` });
}

/* ---------- 7. Ações, backup e eventos ---------- */
function exportBackup() {
  db.meta.lastBackup = new Date().toISOString(); save();
  downloadFile(`meu-ciclo-backup-${todayISO()}.json`, JSON.stringify({ app: 'meu-ciclo', exportedAt: new Date().toISOString(), ...db, settings: { ...db.settings, passHash: '', lastNotified: '' } }, null, 2), 'application/json');
  render(); toast('Backup exportado. Guarde o arquivo em local seguro.');
}
function exportCsv() {
  const q = v => `"${String(v).replace(/"/g, '""')}"`;
  const rows = M.rs.map((p, i) => [p.start, p.end, p.end ? diffDays(p.end, p.start) + 1 : '', i ? diffDays(p.start, M.rs[i - 1].start) : '', p.flow, q(p.symptoms.join('; ')), q(p.notes)].join(','));
  downloadFile(`meu-ciclo-${todayISO()}.csv`, '\ufeff' + ['inicio,fim,duracao_dias,ciclo_dias,fluxo,sintomas,observacoes', ...rows].join('\n'), 'text/csv;charset=utf-8');
}
async function handleImportFile(file) {
  if (!file) return; if (file.size > 5e6) return toast('Arquivo grande demais.', 'err');
  let r; try { r = normalizeDB(JSON.parse(await file.text())); } catch (e) { return toast('Não foi possível importar: ' + (e.message || 'arquivo inválido'), 'err'); }
  const inc = r.db, ks = inc.periods.map(p => p.start).sort(), has = db.periods.length > 0;
  const dlg = openModal({ title: 'Importar backup', body: `<p style="margin-top:0"><b>${esc(file.name)}</b><br><span class="muted small">${inc.periods.length} registro(s)${ks.length ? ` · ${fmtDate(ks[0])} a ${fmtDate(ks[ks.length - 1])}` : ''}${r.warnings ? ` · ${r.warnings} item(ns) ignorado(s)` : ''}</span></p><form>
  <label class="opt"><input type="radio" name="how" value="merge" ${has ? 'checked' : ''}><span><b>Mesclar com os dados atuais</b><small>Adiciona só o que ainda não existe. Não duplica.</small></span></label>
  <label class="opt"><input type="radio" name="how" value="replace" ${has ? '' : 'checked'}><span><b>Substituir todos os dados atuais</b><small>Uma cópia do estado atual é guardada antes.</small></span></label>
  <div class="modal-foot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Importar</button></div></form>` });
  $('form', dlg).addEventListener('submit', e => {
    e.preventDefault(); snapshotPrev();
    if (new FormData(e.target).get('how') === 'replace') { inc.settings.passHash = db.settings.passHash; inc.meta.lastBackup = db.meta.lastBackup; db = inc; }
    else { const ids = new Set(db.periods.map(p => p.id)), st = new Set(db.periods.map(p => p.start)); inc.periods.forEach(p => { if (!ids.has(p.id) && !st.has(p.start)) db.periods.push(p); }); }
    dlg.close(); commit('Backup importado. Dá para desfazer em Configurações.');
  });
}
async function clearDataFlow() {
  if (!await confirmBox({ title: 'Apagar todos os dados', message: 'Isto apaga <b>todos</b> os registros deste navegador. Uma cópia do estado atual fica guardada para restauração, mas o ideal é exportar um backup antes.', confirm: 'Apagar tudo', danger: true, typed: 'APAGAR' })) return;
  snapshotPrev(); const pw = db.settings.passHash; db = emptyDB(); db.settings.passHash = pw; commit('Todos os dados foram apagados.', 'warn');
}
const A = {
  go: el => go(el.dataset.view), openNav: () => document.body.classList.add('nav-open'), closeNav: () => document.body.classList.remove('nav-open'),
  newPeriod: el => { $$('dialog.modal').forEach(x => x.close()); periodModal(null, el.dataset.d); },
  editPeriod: el => { $$('dialog.modal').forEach(x => x.close()); periodModal(el.dataset.id); },
  delPeriod: el => delPeriod(el.dataset.id), day: el => dayModal(el.dataset.d),
  calPrev: () => { ui.cal = shiftMonth(ui.cal, -1); render(); }, calNext: () => { ui.cal = shiftMonth(ui.cal, 1); render(); }, calToday: () => { ui.cal = todayISO().slice(0, 7); render(); },
  exportBackup, exportCsv, importBackup: () => $('#importFile').click(), clearData: clearDataFlow,
  restorePrev: async () => { const raw = readJSON(KEYS.prev); if (!raw) return toast('Não há cópia anterior.', 'warn'); if (!await confirmBox({ title: 'Restaurar estado anterior', message: 'Substituir os dados atuais pela cópia guardada antes da última importação/limpeza?', confirm: 'Restaurar' })) return; try { const r = normalizeDB(raw); snapshotPrev(); r.db.settings.passHash = db.settings.passHash; db = r.db; commit('Estado anterior restaurado'); } catch { toast('A cópia anterior não pôde ser lida.', 'err'); } },
  dismiss: el => { ui.dismissed[el.dataset.key] = true; render(); },
  rmPass: () => { db.settings.passHash = ''; commit('Senha removida'); },
  lockNow: () => { document.body.classList.add('locked'); $('#lock').hidden = false; $('#lockPw').focus(); }
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && A[el.dataset.act]) { e.preventDefault(); A[el.dataset.act](el, e); } });
document.addEventListener('submit', async e => {
  if (e.target.id === 'lockForm') {
    e.preventDefault();
    if (hash($('#lockPw').value) === db.settings.passHash) { $('#lock').hidden = true; document.body.classList.remove('locked'); $('#lockPw').value = ''; $('#lockErr').textContent = ''; boot(); } else $('#lockErr').textContent = 'Senha incorreta.';
  } else if (e.target.id === 'setForm') {
    e.preventDefault(); const s = db.settings, err = m => { $('#sErr').textContent = m; }, c = +$('#sC').value, p = +$('#sP').value, l = +$('#sL').value, pw = $('#sPw').value, last = $('#sLast').value;
    if (!(c >= 15 && c <= 60)) return err('O ciclo deve ter entre 15 e 60 dias.');
    if (!(p >= 1 && p <= 15)) return err('A menstruação deve durar entre 1 e 15 dias.');
    if (!(l >= 8 && l <= 18)) return err('A fase lútea deve ter entre 8 e 18 dias.');
    if (pw && pw.length < 4) return err('A senha precisa ter ao menos 4 caracteres.');
    if (last && last !== M.last) { if (!isDate(last) || last > todayISO()) return err('Data da última menstruação inválida.'); if (overlaps(last, '', null)) return err('Já existe um registro nessa data.'); db.periods.push(newPeriodRec(last)); }
    const want = $('#sN').checked; if (want && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    s.notify = want && 'Notification' in window && Notification.permission === 'granted';
    Object.assign(s, { cycleLen: c, periodLen: p, lutealLen: l }); if (pw) s.passHash = hash(pw);
    commit(want && !s.notify ? 'Salvo, mas o navegador não permitiu notificações.' : 'Configurações salvas', want && !s.notify ? 'warn' : 'ok');
  }
});
$('#importFile').addEventListener('change', e => { handleImportFile(e.target.files[0]); e.target.value = ''; });
window.addEventListener('hashchange', () => { const v = location.hash.replace('#/', ''); if (views[v] && v !== ui.view && !document.body.classList.contains('locked')) { ui.view = v; render(); } });
window.addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('nav-open'); });
function remind() {
  const s = db.settings, N = nextInfo(); if (!s.notify || !N || !('Notification' in window) || Notification.permission !== 'granted' || s.lastNotified === todayISO()) return;
  const d = diffDays(N.next, todayISO()); if (d >= 0 && d <= 2) { new Notification('Meu Ciclo', { body: d ? `Menstruação prevista em ${plural(d, 'dia', 'dias')}.` : 'Menstruação prevista para hoje.' }); s.lastNotified = todayISO(); save(); }
}
function boot() { render(); remind(); }

/* ---------- 8. Início ---------- */
(function init() {
  db = loadDB();
  $('#menuBtn').innerHTML = icon('menu', 22); $('#btnNew').innerHTML = icon('plus', 16) + ' Registrar menstruação'; $('#logoMark').innerHTML = icon('drop', 22);
  $('#sideNoteTitle').innerHTML = icon('shield', 16) + ' Seus dados';
  const v = location.hash.replace('#/', ''); if (views[v]) ui.view = v;
  if (!bootInfo.corrupted) save();
  if (db.settings.passHash) { $('#lock').hidden = false; document.body.classList.add('locked'); } else boot();
})();
