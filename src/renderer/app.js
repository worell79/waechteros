/* ============================================================
   WächterOS v0.1.0 – Oberfläche und alle Module (Teil C)
   Lokale Windows-App, kein Server. Daten über window.waechter
   (preload); ohne Bridge (Browser-Test) Fallback auf
   localStorage + Downloads, damit nichts abstürzt.
   Rechenlogik kommt aus logic.js (global WLogic).
   ============================================================ */
'use strict';

/* ---------- WLogic: nutzen, aber defensiv absichern ---------- */
(function ensureLogic() {
  if (window.WLogic) return;
  // Minimaler Ersatz nur, falls logic.js fehlt (sollte nicht passieren).
  const pad = n => String(n).padStart(2, '0');
  window.WLogic = {
    uid: () => 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9),
    fmtEUR: v => (Number(v) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }),
    fmtDate: iso => { if (!iso) return '–'; const p = String(iso).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : String(iso); },
    parseISODate: iso => new Date(String(iso).slice(0, 10) + 'T12:00:00'),
    toISODate: d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
    addDays: (iso, n) => { const d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + n); return window.WLogic.toISODate(d); },
    daysBetween: (a, b) => Math.round((new Date(String(b).slice(0, 10) + 'T12:00:00') - new Date(String(a).slice(0, 10) + 'T12:00:00')) / 86400000),
    nextBirthday: () => null,
    nextFileNumber: (prefix, year, n) => prefix + '-' + year + '-' + String(n).padStart(4, '0'),
    monthlyAmount: item => Number(item && item.amount) || 0,
    fuelStats: () => ({}),
    savingsProgress: () => 0,
    financeSummary: () => null,
    documentDueInfo: () => null,
    csvParse: text => String(text || '').split(/\r?\n/).filter(Boolean).map(l => l.split(/[;,]/)),
    emptyState: () => null,
    ensureState: s => s
  };
})();
const L = window.WLogic;

/* ---------- Kleine Helfer ---------- */
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function uid() { try { return L.uid(); } catch (e) { return 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8); } }
function fmtEUR(v) {
  try { const r = L.fmtEUR(Number(v) || 0); if (typeof r === 'string' && r) return r; } catch (e) { /* weiter unten */ }
  return (Number(v) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}
function fmtDate(iso) {
  if (!iso) return '–';
  try { const r = L.fmtDate(iso); if (typeof r === 'string' && r) return r; } catch (e) { /* weiter unten */ }
  const p = String(iso).slice(0, 10).split('-');
  return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : String(iso);
}
function todayISO() {
  const d = new Date();
  try { const r = L.toISODate(d); if (typeof r === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r)) return r.slice(0, 10); } catch (e) { /* Fallback */ }
  const pad = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function addDaysISO(iso, n) {
  try {
    const r = L.addDays(iso, n);
    if (typeof r === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r)) return r.slice(0, 10);
    if (r instanceof Date) return r.toISOString().slice(0, 10);
  } catch (e) { /* Fallback */ }
  const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetweenISO(a, b) {
  try { const r = L.daysBetween(a, b); if (typeof r === 'number' && isFinite(r)) return Math.round(r); } catch (e) { /* Fallback */ }
  return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
}
function parseNum(v) {
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'));
  return isFinite(n) ? n : 0;
}
function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
function on(parent, selector, event, handler) {
  parent.querySelectorAll(selector).forEach(node => node.addEventListener(event, handler));
}

/* ---------- Bridge (Electron) oder Browser-Fallback ---------- */
const LS_KEY = 'waechteros-state-v1';
const bridge = window.waechter || {
  loadState: async () => {
    try { const raw = localStorage.getItem(LS_KEY); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  },
  saveState: async state => { localStorage.setItem(LS_KEY, JSON.stringify(state)); return true; },
  exportState: async state => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'waechteros-export.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return true;
  },
  importState: async () => new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/json,.json';
    input.onchange = () => {
      const f = input.files && input.files[0];
      if (!f) return resolve(null);
      f.text().then(t => { try { resolve(JSON.parse(t)); } catch (e) { resolve(null); } });
    };
    input.click();
  }),
  pickAttachment: async () => null,
  openAttachment: async () => false,
  print: async () => { window.print(); return true; },
  toggleFullscreen: async () => {
    if (document.fullscreenElement) { await document.exitFullscreen(); return false; }
    await document.documentElement.requestFullscreen(); return true;
  },
  setFullscreen: async onOff => {
    if (onOff && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    if (!onOff && document.fullscreenElement) await document.exitFullscreen();
    return !!document.fullscreenElement;
  },
  getVersion: async () => '0.1.0 (Browser-Test)',
  getDataPath: async () => 'Browser-Test: localStorage dieses Browsers',
  checkUpdate: async () => ({ ok: false, latestVersion: null, url: null, message: 'Update-Prüfung nur in der Windows-App möglich.', updateAvailable: false }),
  openExternal: async url => { window.open(url, '_blank', 'noopener'); return true; }
};

/* ---------- State ---------- */
let S = null;
function defaultState() {
  try { const s = L.emptyState(); if (s && typeof s === 'object') return s; } catch (e) { /* Fallback unten */ }
  return {
    version: 1,
    settings: { userName: 'Sebastian Kurwächter', theme: 'classic', fullscreenStart: false, sheetsUrl: '', updateToken: '' },
    counters: { doc: 0, case: 0 },
    finance: { payouts: [], expenses: [], budgets: [], incomes: [], closings: [] },
    collections: {
      fixedCosts: [], savingsGoals: [], savingsContributions: [], vehicles: [], fuelLogs: [],
      documents: [], documentCases: [], customTemplates: [], workLeave: [],
      thwQualifications: [], thwEquipment: [], thwLogbook: [], thwChecklists: [], thwCosts: [],
      youthPlans: [], youthIdeas: [], youthEvents: [], youthTasks: [], youthInbox: [],
      inventory: [], wishlist: [], birthdays: [], giftIdeas: [], notes: [], tasks: [], fluffyRequests: []
    }
  };
}
function normalizeState(raw) {
  let s = raw && typeof raw === 'object' ? raw : defaultState();
  try { const r = L.ensureState(s); if (r && typeof r === 'object') s = r; } catch (e) { /* eigenes Netz unten */ }
  const d = defaultState();
  s.settings = Object.assign({}, d.settings, s.settings || {});
  s.counters = Object.assign({}, d.counters, s.counters || {});
  s.finance = s.finance || {};
  Object.keys(d.finance).forEach(k => { if (!Array.isArray(s.finance[k])) s.finance[k] = []; });
  s.collections = s.collections || {};
  Object.keys(d.collections).forEach(k => { if (!Array.isArray(s.collections[k])) s.collections[k] = []; });
  if (!s.version) s.version = 1;
  return s;
}
let saveTimer = null;
function save(statusEl) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await bridge.saveState(S);
      if (statusEl) statusEl.textContent = 'Gespeichert.';
      renderHints();
    } catch (e) {
      if (statusEl) statusEl.textContent = 'Speichern fehlgeschlagen: ' + (e && e.message ? e.message : e);
    }
  }, 250);
}
function statusOf(node) {
  const win = node && node.closest ? node.closest('.window') : null;
  return win ? win.querySelector('.window-status') : null;
}
function setStatus(node, text) { const st = statusOf(node); if (st) st.textContent = text; }

/* ---------- Drucken & Kopieren ---------- */
async function printHtml(html) {
  const area = document.getElementById('print-area');
  area.innerHTML = html;
  try { await bridge.print(); } catch (e) { window.print(); }
}
function printText(title, text) {
  printHtml((title ? '<h1>' + esc(title) + '</h1>' : '') + esc(text));
}
async function copyText(text, node) {
  try {
    await navigator.clipboard.writeText(text);
    setStatus(node, 'In die Zwischenablage kopiert.');
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    setStatus(node, ok ? 'In die Zwischenablage kopiert.' : 'Kopieren nicht möglich – bitte Text markieren und Strg+C drücken.');
    return ok;
  }
}

/* ---------- Fensterverwaltung ---------- */
const openWindows = new Map(); // code -> {el, taskBtn, module}
let zTop = 100;
let cascade = 0;

function focusWindow(code) {
  openWindows.forEach((w, c) => {
    w.el.classList.toggle('focused', c === code);
    w.taskBtn.classList.toggle('active', c === code);
  });
  const w = openWindows.get(code);
  if (w) w.el.style.zIndex = ++zTop;
}
function closeWindow(code) {
  const w = openWindows.get(code);
  if (!w) return;
  w.el.remove(); w.taskBtn.remove(); openWindows.delete(code);
}
function openModule(code) {
  const mod = MODULES.find(m => m.code === code);
  if (!mod) return;
  const existing = openWindows.get(code);
  if (existing) {
    existing.el.classList.remove('minimized');
    focusWindow(code);
    return;
  }
  const desktop = document.getElementById('desktop');
  const dw = desktop.clientWidth, dh = desktop.clientHeight;
  const width = Math.min(mod.width || 880, Math.max(460, dw - 40));
  const height = Math.min(mod.height || 620, Math.max(360, dh - 40));
  cascade = (cascade + 1) % 6;
  const win = el(
    '<section class="window" role="dialog" aria-label="' + esc(mod.name) + '">' +
      '<div class="window-titlebar"><span class="window-title">' + esc(mod.code + ' – ' + mod.name) + '</span>' +
      '<span class="window-controls">' +
        '<button type="button" data-act="min" title="Minimieren" aria-label="Minimieren">_</button>' +
        '<button type="button" data-act="max" title="Maximieren / Wiederherstellen" aria-label="Maximieren">▢</button>' +
        '<button type="button" data-act="close" title="Schließen" aria-label="Schließen">×</button>' +
      '</span></div>' +
      '<div class="window-body"></div>' +
      '<div class="window-status">Bereit.</div>' +
    '</section>');
  win.style.width = width + 'px';
  win.style.height = height + 'px';
  win.style.left = Math.max(8, Math.min(60 + cascade * 28, dw - width - 8)) + 'px';
  win.style.top = Math.max(8, Math.min(36 + cascade * 24, dh - height - 8)) + 'px';
  document.getElementById('windows').appendChild(win);

  const taskBtn = el('<button type="button" class="task-btn">' + esc(mod.code + ' ' + mod.name) + '</button>');
  taskBtn.addEventListener('click', () => {
    if (win.classList.contains('minimized')) { win.classList.remove('minimized'); focusWindow(code); }
    else if (win.classList.contains('focused')) { win.classList.add('minimized'); taskBtn.classList.remove('active'); }
    else focusWindow(code);
  });
  document.getElementById('taskbar-windows').appendChild(taskBtn);
  openWindows.set(code, { el: win, taskBtn, module: mod });

  win.addEventListener('mousedown', () => focusWindow(code));
  on(win, '[data-act]', 'click', ev => {
    const act = ev.currentTarget.getAttribute('data-act');
    if (act === 'close') closeWindow(code);
    if (act === 'min') { win.classList.add('minimized'); taskBtn.classList.remove('active'); }
    if (act === 'max') { win.classList.toggle('maximized'); focusWindow(code); }
  });
  win.querySelector('.window-titlebar').addEventListener('dblclick', ev => {
    if (!ev.target.closest('.window-controls')) win.classList.toggle('maximized');
  });
  // Verschieben über die Titelleiste
  win.querySelector('.window-titlebar').addEventListener('mousedown', ev => {
    if (ev.target.closest('.window-controls') || win.classList.contains('maximized')) return;
    const startX = ev.clientX - win.offsetLeft, startY = ev.clientY - win.offsetTop;
    function move(e) {
      win.style.left = Math.max(0, Math.min(e.clientX - startX, desktop.clientWidth - 120)) + 'px';
      win.style.top = Math.max(0, Math.min(e.clientY - startY, desktop.clientHeight - 40)) + 'px';
    }
    function up() { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); }
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  });

  try { mod.render(win.querySelector('.window-body')); }
  catch (e) {
    win.querySelector('.window-body').innerHTML =
      '<p class="error-text">Dieses Modul konnte nicht geladen werden: ' + esc(e && e.message ? e.message : e) + '</p>';
  }
  focusWindow(code);
  const first = win.querySelector('.window-body input, .window-body button, .window-body select, .window-body textarea');
  if (first) first.focus({ preventScroll: true });
}

/* ---------- Reiter (Tabs) ---------- */
function renderTabs(container, tabs, activeId) {
  container.innerHTML = '';
  const bar = el('<div class="tabs" role="tablist"></div>');
  const body = el('<div class="tab-body"></div>');
  container.appendChild(bar); container.appendChild(body);
  let current = activeId || tabs[0].id;
  function show(id) {
    current = id;
    bar.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    body.innerHTML = '';
    const tab = tabs.find(t => t.id === id);
    try { tab.render(body); }
    catch (e) { body.innerHTML = '<p class="error-text">Fehler: ' + esc(e && e.message ? e.message : e) + '</p>'; }
  }
  tabs.forEach(t => {
    const b = el('<button type="button" role="tab" data-tab="' + esc(t.id) + '">' + esc(t.label) + '</button>');
    b.addEventListener('click', () => show(t.id));
    bar.appendChild(b);
  });
  show(current);
  return { show, get current() { return current; } };
}

/* ============================================================
   Generische CRUD-Engine
   opts: {
     getItems: () => Array (live aus dem State),
     fields: [{key,label,type,options,required,step,placeholder,hint}],
     columns: [fieldKeys] (Standard: erste 5 Felder),
     searchKeys, sortFn, headerHtml: () => string,
     newLabel, emptyText, defaultValues: () => obj,
     beforeSave(item, isNew), afterSave(item, isNew),
     formatCell(item, field) -> html|string|null,
     rowActions: [{label, title, onClick(item, rerender, btn)}],
     formExtra(item, container, rerenderForm) – nur beim Bearbeiten sinnvoll,
     extraFilter(item) -> bool, toolbarExtra(container, rerender),
     onFieldChange(key, formEl)
   }
   ============================================================ */
function fieldOptions(field) {
  const opts = typeof field.options === 'function' ? field.options() : (field.options || []);
  return opts.map(o => (o && typeof o === 'object') ? o : { value: o, label: o });
}
function displayValue(item, field) {
  const v = item[field.key];
  if (field.type === 'checkbox') return v ? 'Ja' : 'Nein';
  if (field.type === 'date') return fmtDate(v);
  if (field.type === 'select') {
    const found = fieldOptions(field).find(o => String(o.value) === String(v));
    return found ? found.label : (v == null ? '' : String(v));
  }
  if (field.money) return fmtEUR(v);
  if (v == null || v === '') return '–';
  return String(v);
}
function renderCrud(container, opts) {
  container.innerHTML = '';
  const root = el('<div class="crud"></div>');
  container.appendChild(root);
  let mode = 'list';       // 'list' | 'form'
  let editingId = null;    // null = neu
  let search = '';

  function items() { return opts.getItems(); }
  function rerender() { mode === 'list' ? renderList() : renderForm(); }

  function renderList() {
    mode = 'list'; editingId = null;
    let list = items().slice();
    if (opts.extraFilter) list = list.filter(opts.extraFilter);
    if (search) {
      const q = search.toLowerCase();
      const keys = opts.searchKeys || opts.fields.map(f => f.key);
      list = list.filter(it => keys.some(k => String(it[k] == null ? '' : it[k]).toLowerCase().includes(q)));
    }
    if (opts.sortFn) list.sort(opts.sortFn);
    const cols = (opts.columns || opts.fields.slice(0, 5).map(f => f.key))
      .map(k => opts.fields.find(f => f.key === k)).filter(Boolean);

    root.innerHTML =
      (opts.headerHtml ? opts.headerHtml() : '') +
      '<div class="toolbar">' +
        '<input type="search" class="crud-search" placeholder="Suchen …" value="' + esc(search) + '" aria-label="Suchen">' +
        '<span class="toolbar-extra"></span><span class="spacer"></span>' +
        '<button type="button" class="btn primary crud-new">' + esc(opts.newLabel || 'Neu') + '</button>' +
      '</div>' +
      '<div class="crud-list"></div>';
    if (opts.toolbarExtra) opts.toolbarExtra(root.querySelector('.toolbar-extra'), rerender);
    const searchInput = root.querySelector('.crud-search');
    searchInput.addEventListener('input', () => {
      search = searchInput.value;
      const pos = searchInput.selectionStart;
      renderList();
      const again = root.querySelector('.crud-search');
      again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) { /* egal */ }
    });
    root.querySelector('.crud-new').addEventListener('click', () => { editingId = null; renderForm(); });

    const listBox = root.querySelector('.crud-list');
    if (!list.length) {
      listBox.innerHTML = '<div class="empty-note">' + esc(opts.emptyText || 'Noch keine Einträge. Mit „Neu“ den ersten anlegen.') + '</div>';
      return;
    }
    const table = el('<table class="list"><thead><tr>' +
      cols.map(f => '<th' + (f.money || f.type === 'number' ? ' class="num"' : '') + '>' + esc(f.label) + '</th>').join('') +
      '<th>Aktionen</th></tr></thead><tbody></tbody></table>');
    const tbody = table.querySelector('tbody');
    list.forEach(item => {
      const tr = el('<tr></tr>');
      cols.forEach(f => {
        const td = el('<td' + (f.money || f.type === 'number' ? ' class="num"' : '') + '></td>');
        const custom = opts.formatCell ? opts.formatCell(item, f) : null;
        if (custom != null) td.innerHTML = custom; else td.textContent = displayValue(item, f);
        tr.appendChild(td);
      });
      const actions = el('<td class="row-actions"></td>');
      (opts.rowActions || []).forEach(ra => {
        const b = el('<button type="button" class="btn small" title="' + esc(ra.title || ra.label) + '">' + esc(ra.label) + '</button>');
        b.addEventListener('click', () => ra.onClick(item, rerender, b));
        actions.appendChild(b);
      });
      const editBtn = el('<button type="button" class="btn small">Bearbeiten</button>');
      editBtn.addEventListener('click', () => { editingId = item.id; renderForm(); });
      const delBtn = el('<button type="button" class="btn small danger">Löschen</button>');
      delBtn.addEventListener('click', () => {
        const label = item.title || item.name || item.label || 'Eintrag';
        if (!confirm('„' + label + '“ wirklich löschen?')) return;
        const arr = items();
        const idx = arr.findIndex(x => x.id === item.id);
        if (idx >= 0) arr.splice(idx, 1);
        save(statusOf(root)); setStatus(root, 'Gelöscht.');
        if (opts.afterDelete) opts.afterDelete(item);
        renderList();
      });
      actions.appendChild(editBtn); actions.appendChild(delBtn);
      tr.appendChild(actions);
      tbody.appendChild(tr);
    });
    listBox.appendChild(table);
  }

  function renderForm() {
    mode = 'form';
    const isNew = editingId == null;
    const existing = isNew ? null : items().find(x => x.id === editingId);
    const item = existing || Object.assign({ id: uid() }, opts.defaultValues ? opts.defaultValues() : {});
    root.innerHTML = '<h3>' + (isNew ? esc(opts.newLabel || 'Neu') : 'Bearbeiten') + '</h3>' +
      '<form class="crud-form" novalidate><div class="form-grid"></div>' +
      '<div class="form-extra"></div>' +
      '<p class="error-text form-error" hidden></p>' +
      '<div class="form-actions">' +
        '<button type="submit" class="btn primary">Speichern</button>' +
        '<button type="button" class="btn crud-cancel">Abbrechen</button>' +
      '</div></form>';
    const grid = root.querySelector('.form-grid');
    opts.fields.forEach(field => {
      const wrap = el('<div class="field' + (field.type === 'checkbox' ? ' checkbox' : '') + '"></div>');
      const inputId = 'f-' + field.key + '-' + Math.random().toString(36).slice(2, 7);
      const req = field.required ? ' <span class="req">*</span>' : '';
      const val = item[field.key];
      if (field.type === 'checkbox') {
        wrap.innerHTML = '<label for="' + inputId + '"><input type="checkbox" id="' + inputId + '" name="' + esc(field.key) + '"' + (val ? ' checked' : '') + '> ' + esc(field.label) + req + '</label>';
      } else if (field.type === 'textarea') {
        wrap.innerHTML = '<label for="' + inputId + '">' + esc(field.label) + req + '</label>' +
          '<textarea id="' + inputId + '" name="' + esc(field.key) + '" placeholder="' + esc(field.placeholder || '') + '">' + esc(val == null ? '' : val) + '</textarea>';
        wrap.style.gridColumn = '1 / -1';
      } else if (field.type === 'select') {
        const options = fieldOptions(field);
        wrap.innerHTML = '<label for="' + inputId + '">' + esc(field.label) + req + '</label>' +
          '<select id="' + inputId + '" name="' + esc(field.key) + '">' +
          (field.required ? '' : '<option value="">– bitte wählen –</option>') +
          options.map(o => '<option value="' + esc(o.value) + '"' + (String(o.value) === String(val == null ? '' : val) ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('') +
          '</select>';
      } else {
        const type = field.type === 'number' ? 'number' : (field.type === 'date' ? 'date' : 'text');
        wrap.innerHTML = '<label for="' + inputId + '">' + esc(field.label) + req + '</label>' +
          '<input type="' + type + '" id="' + inputId + '" name="' + esc(field.key) + '"' +
          (field.step ? ' step="' + esc(field.step) + '"' : '') +
          ' placeholder="' + esc(field.placeholder || '') + '" value="' + esc(val == null ? '' : val) + '">';
      }
      if (field.hint) wrap.appendChild(el('<p class="hint-text">' + esc(field.hint) + '</p>'));
      grid.appendChild(wrap);
    });
    const form = root.querySelector('.crud-form');
    if (opts.onFieldChange) {
      form.addEventListener('change', ev => { if (ev.target.name) opts.onFieldChange(ev.target.name, form); });
    }
    if (opts.formExtra) opts.formExtra(item, root.querySelector('.form-extra'), rerender, isNew);
    root.querySelector('.crud-cancel').addEventListener('click', renderList);
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      const errorBox = root.querySelector('.form-error');
      const data = Object.assign({}, item);
      let missing = null;
      opts.fields.forEach(field => {
        const input = form.elements[field.key];
        if (!input) return;
        if (field.type === 'checkbox') data[field.key] = input.checked;
        else if (field.type === 'number') data[field.key] = input.value === '' ? '' : parseNum(input.value);
        else data[field.key] = input.value.trim ? input.value.trim() : input.value;
        if (field.required && (data[field.key] === '' || data[field.key] == null) && !missing) missing = field.label;
      });
      if (missing) {
        errorBox.hidden = false;
        errorBox.textContent = 'Bitte ausfüllen: ' + missing + ' (Pflichtfeld).';
        return;
      }
      if (opts.beforeSave) {
        const problem = opts.beforeSave(data, isNew);
        if (problem) { errorBox.hidden = false; errorBox.textContent = problem; return; }
      }
      if (isNew) items().push(data);
      else {
        const idx = items().findIndex(x => x.id === data.id);
        if (idx >= 0) items()[idx] = data; else items().push(data);
      }
      if (opts.afterSave) opts.afterSave(data, isNew);
      save(statusOf(root)); setStatus(root, 'Gespeichert.');
      renderList();
    });
    const firstInput = form.querySelector('input, select, textarea');
    if (firstInput) firstInput.focus({ preventScroll: true });
  }

  renderList();
  return { rerender, openNew: () => { editingId = null; renderForm(); } };
}

/* ---------- Desktop, Hinweise, Uhr, Startmenü ---------- */
function applyTheme() {
  document.body.classList.toggle('theme-modern', S.settings.theme === 'modern');
}
function renderDesktopIcons() {
  const box = document.getElementById('desktop-icons');
  box.innerHTML = '';
  MODULES.forEach(mod => {
    const btn = el('<button type="button" class="desktop-icon" aria-label="' + esc(mod.name) + ' öffnen">' +
      '<span class="icon-tile">' + esc(mod.code) + '</span>' +
      '<span class="icon-name">' + esc(mod.name) + '</span></button>');
    btn.addEventListener('click', () => {
      box.querySelectorAll('.desktop-icon').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
    btn.addEventListener('dblclick', () => openModule(mod.code));
    btn.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); openModule(mod.code); }
    });
    box.appendChild(btn);
  });
}
function nextBirthdayInfo(birthDate, today) {
  if (!birthDate) return null;
  try {
    const r = L.nextBirthday(birthDate, today);
    if (r && r.date && typeof r.daysUntil === 'number') {
      return { date: String(r.date).slice(0, 10), days: r.daysUntil, age: r.age };
    }
  } catch (e) { /* Fallback unten */ }
  const b = String(birthDate).slice(0, 10).split('-').map(Number);
  if (b.length !== 3 || !b[0]) return null;
  const year = Number(today.slice(0, 4));
  let next = year + '-' + String(b[1]).padStart(2, '0') + '-' + String(b[2]).padStart(2, '0');
  if (next < today) next = (year + 1) + '-' + String(b[1]).padStart(2, '0') + '-' + String(b[2]).padStart(2, '0');
  return { date: next, days: daysBetweenISO(today, next), age: Number(next.slice(0, 4)) - b[0] };
}
function collectHints() {
  const today = todayISO();
  const hints = [];
  (S.collections.documents || []).forEach(doc => {
    if (doc.status === 'erledigt' || doc.status === 'archiviert') return;
    [doc.reminderDate, doc.payDue, doc.validUntil].filter(Boolean).forEach(d => {
      const days = daysBetweenISO(today, String(d).slice(0, 10));
      if (days <= 30) hints.push({ days, code: 'DOK', text: 'Dokument „' + (doc.title || doc.fileNumber || '') + '“ – Frist ' + fmtDate(d) + (days < 0 ? ' (überfällig)' : days === 0 ? ' (heute)' : ' (in ' + days + ' Tagen)') });
    });
  });
  (S.collections.birthdays || []).forEach(p => {
    const info = nextBirthdayInfo(p.birthDate, today);
    if (info && info.days <= 30) hints.push({ days: info.days, code: 'GEB', text: 'Geburtstag ' + (p.name || '') + ' am ' + fmtDate(info.date) + ' (wird ' + info.age + ')' });
  });
  (S.collections.tasks || []).forEach(t => {
    if (t.done || !t.dueDate) return;
    const days = daysBetweenISO(today, String(t.dueDate).slice(0, 10));
    if (days <= 7) hints.push({ days, code: 'AUF', text: 'Aufgabe „' + (t.title || '') + '“ fällig ' + fmtDate(t.dueDate) + (days < 0 ? ' (überfällig)' : '') });
  });
  (S.collections.fixedCosts || []).forEach(fc => {
    const day = Math.min(28, Math.max(1, parseNum(fc.day) || 1));
    let next = today.slice(0, 8) + String(day).padStart(2, '0');
    if (next < today) {
      const d = new Date(today + 'T12:00:00'); d.setMonth(d.getMonth() + 1);
      next = d.toISOString().slice(0, 8) + String(day).padStart(2, '0');
    }
    const days = daysBetweenISO(today, next);
    if (days <= 14) hints.push({ days, code: 'FIX', text: 'Fixkosten „' + (fc.name || '') + '“ ' + fmtEUR(fc.amount) + ' am ' + fmtDate(next) });
  });
  (S.collections.youthTasks || []).forEach(t => {
    if (t.done || !t.dueDate) return;
    const days = daysBetweenISO(today, String(t.dueDate).slice(0, 10));
    if (days <= 7) hints.push({ days, code: 'THWJ', text: 'THW-Jugend-Aufgabe „' + (t.title || '') + '“ fällig ' + fmtDate(t.dueDate) });
  });
  hints.sort((a, b) => a.days - b.days);
  return hints.slice(0, 12);
}
function renderHints() {
  const box = document.getElementById('hints-list');
  if (!box || !S) return;
  const hints = collectHints();
  if (!hints.length) { box.textContent = 'Keine Hinweise'; return; }
  box.innerHTML = '<ul>' + hints.map((h, i) =>
    '<li><button type="button" data-hint="' + i + '">' + esc(h.text) + '</button></li>').join('') + '</ul>';
  on(box, '[data-hint]', 'click', ev => openModule(hints[Number(ev.currentTarget.dataset.hint)].code));
}
function updateClock() {
  const now = new Date();
  const time = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const date = now.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  document.getElementById('clock-time').textContent = time;
  document.getElementById('clock-date').textContent = date;
  document.getElementById('taskbar-clock').textContent = time + '  ' + now.toLocaleDateString('de-DE');
  if (S) document.getElementById('clock-user').textContent = (S.settings.userName || 'WächterOS') + ' · WächterOS';
}

/* Suche im Startmenü: Module + Einträge (Titel) */
const SEARCH_SOURCES = [
  ['documents', 'DOK', 'Dokument'], ['notes', 'NOT', 'Notiz'], ['tasks', 'AUF', 'Aufgabe'],
  ['inventory', 'INV', 'Inventar'], ['wishlist', 'WUN', 'Wunsch'], ['birthdays', 'GEB', 'Geburtstag'],
  ['fixedCosts', 'FIX', 'Fixkosten'], ['savingsGoals', 'SPA', 'Sparziel'], ['vehicles', 'AUTO', 'Fahrzeug'],
  ['youthPlans', 'THWJ', 'THW-Jugend-Dienst'], ['youthIdeas', 'THWJ', 'THW-Jugend-Idee'],
  ['thwLogbook', 'THWH', 'THW-Logbuch'], ['fluffyRequests', 'FLU', 'Fluffy-Anfrage'],
  ['customTemplates', 'WERK', 'Eigene Vorlage']
];
function renderStartList(query) {
  const list = document.getElementById('start-menu-list');
  const q = (query || '').trim().toLowerCase();
  list.innerHTML = '';
  MODULES.filter(m => !q || (m.code + ' ' + m.name).toLowerCase().includes(q)).forEach(mod => {
    const b = el('<button type="button" class="start-item"><span class="start-code">' + esc(mod.code) + '</span>' +
      '<span>' + esc(mod.name) + '</span></button>');
    b.addEventListener('click', () => { toggleStartMenu(false); openModule(mod.code); });
    list.appendChild(b);
  });
  if (q) {
    let found = 0;
    SEARCH_SOURCES.forEach(([key, code, label]) => {
      (S.collections[key] || []).forEach(item => {
        const title = item.title || item.name || item.label || item.activity || '';
        if (title && title.toLowerCase().includes(q) && found < 25) {
          found++;
          const b = el('<button type="button" class="start-item"><span class="start-code">' + esc(code) + '</span>' +
            '<span>' + esc(title) + '<span class="start-sub">' + esc(label) + ' – öffnen</span></span></button>');
          b.addEventListener('click', () => { toggleStartMenu(false); openModule(code); });
          list.appendChild(b);
        }
      });
    });
    if (!list.children.length) list.innerHTML = '<div class="empty-note">Nichts gefunden.</div>';
  }
}
function toggleStartMenu(force) {
  const menu = document.getElementById('start-menu');
  const show = typeof force === 'boolean' ? force : menu.hidden;
  menu.hidden = !show;
  document.getElementById('start-button').setAttribute('aria-expanded', String(show));
  if (show) {
    renderStartList(document.getElementById('start-search').value);
    document.getElementById('start-search').focus();
  }
}

/* ============================================================
   Brief-Generator (Dokumenten-Werkstatt + Arbeit)
   Vorlagen: {area, title, body} mit Platzhaltern
   {empfaenger} {betreff} {datum} {name} {zusatz}
   Ton verändert Einleitungs- und Schlusssatz.
   ============================================================ */
const TONES = {
  sachlich: { label: 'Sachlich', intro: 'Sehr geehrte Damen und Herren,', closing: 'Mit freundlichen Grüßen' },
  freundlich: { label: 'Freundlich', intro: 'Guten Tag,', closing: 'Viele Grüße und vielen Dank für Ihre Unterstützung' },
  bestimmt: { label: 'Bestimmt', intro: 'Sehr geehrte Damen und Herren,', closing: 'Ich erwarte Ihre Rückmeldung innerhalb von 14 Tagen. Mit freundlichen Grüßen' }
};
function buildLetter(template, values) {
  const tone = TONES[values.tone] || TONES.sachlich;
  let body = template.body || '';
  const fill = {
    empfaenger: values.recipient || '{empfaenger}',
    betreff: values.subject || template.title,
    datum: fmtDate(todayISO()),
    name: (S.settings.userName || 'Sebastian Kurwächter'),
    zusatz: values.extra || ''
  };
  Object.keys(fill).forEach(k => { body = body.split('{' + k + '}').join(fill[k]); });
  const lines = [];
  if (values.recipient) lines.push(values.recipient, '');
  lines.push(fill.name, fmtDate(todayISO()), '', 'Betreff: ' + fill.betreff, '', tone.intro, '', body.trim());
  if (values.extra && !template.body.includes('{zusatz}')) lines.push('', values.extra);
  lines.push('', tone.closing, '', fill.name);
  return lines.join('\n');
}
function fileLetterAsDocument(title, text, node) {
  const year = Number(todayISO().slice(0, 4));
  S.counters.doc = (S.counters.doc || 0) + 1;
  let fileNumber;
  try { fileNumber = L.nextFileNumber('DOK', year, S.counters.doc); } catch (e) { fileNumber = null; }
  if (typeof fileNumber !== 'string' || !fileNumber) fileNumber = 'DOK-' + year + '-' + String(S.counters.doc).padStart(4, '0');
  S.collections.documents.push({
    id: uid(), fileNumber, title, type: 'Sonstiges', status: 'offen', issuer: '',
    reference: '', issueDate: todayISO(), receivedDate: todayISO(), validUntil: '',
    reminderDate: '', caseId: '', tags: 'Schreiben', notes: text.slice(0, 500),
    amount: '', payRecipient: '', payAmount: '', payDue: '', payReference: '',
    attachments: [], history: [{ date: todayISO(), text: 'Aus Vorlage erstellt und in Dokumente abgelegt.' }],
    createdAt: todayISO()
  });
  save(statusOf(node));
  setStatus(node, 'In Dokumente abgelegt (' + fileNumber + ').');
}
function renderLetterGenerator(container, getTemplates, opts) {
  opts = opts || {};
  container.innerHTML =
    '<div class="form-grid">' +
      '<div class="field"><label>Bereich</label><select class="lg-area"></select></div>' +
      '<div class="field"><label>Vorlage</label><select class="lg-template"></select></div>' +
      '<div class="field"><label>Empfänger</label><input type="text" class="lg-recipient" placeholder="Name / Firma, Anschrift"></div>' +
      '<div class="field"><label>Betreff</label><input type="text" class="lg-subject"></div>' +
      '<div class="field"><label>Ton</label><select class="lg-tone">' +
        Object.keys(TONES).map(k => '<option value="' + k + '">' + TONES[k].label + '</option>').join('') +
      '</select></div>' +
      '<div class="field"><label>Zusatztext (optional)</label><input type="text" class="lg-extra" placeholder="Eigene Ergänzung"></div>' +
    '</div>' +
    '<label>Brieftext (bearbeitbar)</label>' +
    '<textarea class="lg-text letter-text"></textarea>' +
    '<div class="form-actions">' +
      '<button type="button" class="btn lg-regen">Text aus Vorlage erzeugen</button>' +
      '<button type="button" class="btn primary lg-print">Drucken / PDF</button>' +
      '<button type="button" class="btn lg-copy">E-Mail-Text kopieren</button>' +
      '<button type="button" class="btn lg-file">In Dokumente ablegen</button>' +
    '</div>' +
    '<p class="hint-text">Vorlagen sind Muster und ersetzen keine Rechtsberatung. Bitte vor dem Versenden prüfen und Platzhalter ausfüllen.</p>';
  const areaSel = container.querySelector('.lg-area');
  const tplSel = container.querySelector('.lg-template');
  const textArea = container.querySelector('.lg-text');
  function templates() { return getTemplates(); }
  function fillAreas() {
    const areas = [...new Set(templates().map(t => t.area))];
    areaSel.innerHTML = areas.map(a => '<option>' + esc(a) + '</option>').join('');
    fillTemplates();
  }
  function fillTemplates() {
    const list = templates().filter(t => t.area === areaSel.value);
    tplSel.innerHTML = list.map((t, i) => '<option value="' + i + '">' + esc(t.title) + '</option>').join('');
    regenerate();
  }
  function currentTemplate() {
    return templates().filter(t => t.area === areaSel.value)[Number(tplSel.value)] || { title: '', body: '' };
  }
  function regenerate() {
    const tpl = currentTemplate();
    const subjectInput = container.querySelector('.lg-subject');
    if (!subjectInput.value) subjectInput.value = tpl.title || '';
    textArea.value = buildLetter(tpl, {
      recipient: container.querySelector('.lg-recipient').value.trim(),
      subject: subjectInput.value.trim(),
      tone: container.querySelector('.lg-tone').value,
      extra: container.querySelector('.lg-extra').value.trim()
    });
  }
  areaSel.addEventListener('change', () => { container.querySelector('.lg-subject').value = ''; fillTemplates(); });
  tplSel.addEventListener('change', () => { container.querySelector('.lg-subject').value = ''; regenerate(); });
  container.querySelector('.lg-regen').addEventListener('click', regenerate);
  container.querySelector('.lg-print').addEventListener('click', () => printText('', textArea.value));
  container.querySelector('.lg-copy').addEventListener('click', ev => copyText(textArea.value, ev.currentTarget));
  container.querySelector('.lg-file').addEventListener('click', ev => {
    const title = container.querySelector('.lg-subject').value.trim() || currentTemplate().title || 'Schreiben';
    fileLetterAsDocument(title, textArea.value, ev.currentTarget);
  });
  fillAreas();
  return { refresh: fillAreas };
}

/* ---------- Vorlagen-Katalog Dokumenten-Werkstatt (10 Bereiche) ---------- */
const LETTER_TEMPLATES = [
  // Verträge & Abos
  { area: 'Verträge & Abos', title: 'Vertrag / Abo kündigen', body: 'hiermit kündige ich meinen Vertrag bei {empfaenger} zum nächstmöglichen Zeitpunkt, hilfsweise zum Vertragsende.\n\nVertrags-/Kundennummer: ____________\n\nBitte bestätigen Sie mir die Kündigung schriftlich und teilen Sie mir das Vertragsende mit. Eine Einzugsermächtigung widerrufe ich zum Vertragsende.\n\n{zusatz}' },
  { area: 'Verträge & Abos', title: 'Widerruf eines Vertrags', body: 'hiermit widerrufe ich den am ____________ mit {empfaenger} geschlossenen Vertrag über ____________ fristgerecht.\n\nBitte bestätigen Sie den Widerruf und erstatten Sie bereits gezahlte Beträge auf mein Ihnen bekanntes Konto.\n\n{zusatz}' },
  { area: 'Verträge & Abos', title: 'Preiserhöhung widersprechen', body: 'Ihre angekündigte Preiserhöhung zum ____________ widerspreche ich. Ich bitte um Fortführung zu den bisherigen Konditionen oder um Mitteilung, zu welchem Zeitpunkt ich den Vertrag stattdessen beenden kann.\n\nVertrags-/Kundennummer: ____________\n\n{zusatz}' },
  // Reklamation & Geld
  { area: 'Reklamation & Geld', title: 'Ware reklamieren (Mangel)', body: 'am ____________ habe ich bei Ihnen ____________ gekauft (Rechnungsnummer ____________). Die Ware weist folgenden Mangel auf: ____________.\n\nIch bitte um Nachbesserung oder Ersatzlieferung innerhalb von 14 Tagen und um Mitteilung, wie die Rücksendung erfolgen soll.\n\n{zusatz}' },
  { area: 'Reklamation & Geld', title: 'Rückerstattung anfordern', body: 'für ____________ (Rechnungs-/Buchungsnummer ____________) bitte ich um Rückerstattung von ____________ Euro, weil ____________.\n\nBankdaten teile ich Ihnen auf Anfrage gesondert mit; sie werden hier bewusst nicht angegeben.\n\nIBAN: ________________________\nKontoinhaber: {name}\n\n{zusatz}' },
  { area: 'Reklamation & Geld', title: 'Falsche Abbuchung beanstanden', body: 'am ____________ wurde von meinem Konto ein Betrag von ____________ Euro unter dem Verwendungszweck ____________ abgebucht. Diese Abbuchung ist mir nicht bekannt / nicht berechtigt.\n\nIch bitte um Prüfung, schriftliche Erläuterung und gegebenenfalls Rückbuchung.\n\n{zusatz}' },
  // Wohnen
  { area: 'Wohnen', title: 'Mangel in der Wohnung melden', body: 'in meiner Wohnung ____________ besteht seit ____________ folgender Mangel: ____________.\n\nIch bitte um Beseitigung innerhalb einer angemessenen Frist und um einen Terminvorschlag. Fotos kann ich auf Wunsch nachreichen.\n\n{zusatz}' },
  { area: 'Wohnen', title: 'Mietvertrag kündigen', body: 'hiermit kündige ich den Mietvertrag für die Wohnung ____________ ordentlich zum ____________ unter Einhaltung der Kündigungsfrist.\n\nBitte bestätigen Sie die Kündigung und schlagen Sie einen Termin für die Wohnungsübergabe vor.\n\n{zusatz}' },
  { area: 'Wohnen', title: 'Nebenkostenabrechnung – Belegeinsicht', body: 'zur Nebenkostenabrechnung vom ____________ für den Zeitraum ____________ bitte ich um Einsicht in die zugrunde liegenden Belege bzw. um Übersendung von Kopien.\n\nBis zur Prüfung behalte ich mir Einwendungen ausdrücklich vor.\n\n{zusatz}' },
  // Behörden
  { area: 'Behörden', title: 'Fristverlängerung beantragen', body: 'in der Angelegenheit ____________ (Aktenzeichen ____________) bitte ich um Verlängerung der Frist bis zum ____________, weil ____________.\n\nFür Rückfragen stehe ich gern zur Verfügung.\n\n{zusatz}' },
  { area: 'Behörden', title: 'Widerspruch einlegen', body: 'gegen Ihren Bescheid vom ____________ (Aktenzeichen ____________), mir zugegangen am ____________, lege ich fristgerecht Widerspruch ein.\n\nBegründung: ____________\n\nIch bitte um erneute Prüfung und schriftliche Entscheidung.\n\n{zusatz}' },
  { area: 'Behörden', title: 'Akteneinsicht / Auskunft beantragen', body: 'in der Angelegenheit ____________ (Aktenzeichen ____________) beantrage ich Akteneinsicht bzw. Auskunft über die zu meiner Person gespeicherten Daten.\n\nBitte teilen Sie mir mit, wie und wann die Einsicht möglich ist.\n\n{zusatz}' },
  // Versicherung & Gesundheit
  { area: 'Versicherung & Gesundheit', title: 'Schaden melden', body: 'hiermit melde ich einen Schaden zu meiner Versicherung ____________ (Versicherungsnummer ____________).\n\nSchadentag: ____________\nSchadenhergang: ____________\n\nBitte teilen Sie mir die Schadennummer und die nächsten Schritte mit.\n\n{zusatz}' },
  { area: 'Versicherung & Gesundheit', title: 'Versicherung kündigen', body: 'hiermit kündige ich meine Versicherung ____________ (Versicherungsnummer ____________) zum nächstmöglichen Zeitpunkt.\n\nBitte bestätigen Sie die Kündigung und das Vertragsende schriftlich.\n\n{zusatz}' },
  { area: 'Versicherung & Gesundheit', title: 'Kostenerstattung beantragen', body: 'für die Behandlung / Leistung ____________ am ____________ beantrage ich Kostenerstattung in Höhe von ____________ Euro. Rechnung und Belege liegen bei.\n\nVersichertennummer: ____________\n\n{zusatz}' },
  // Auto & Verkehr
  { area: 'Auto & Verkehr', title: 'Bußgeldbescheid – Anhörung beantworten', body: 'zum Vorgang ____________ (Aktenzeichen ____________) nehme ich wie folgt Stellung: ____________.\n\nIch bitte um Berücksichtigung dieser Angaben bei Ihrer Entscheidung.\n\n{zusatz}' },
  { area: 'Auto & Verkehr', title: 'Fahrzeugverkauf – Mitteilung an Zulassungsstelle', body: 'hiermit teile ich mit, dass ich das Fahrzeug mit dem Kennzeichen ____________ am ____________ an ____________ verkauft und übergeben habe.\n\nKaufvertrag und Übergabeprotokoll liegen in Kopie bei.\n\n{zusatz}' },
  { area: 'Auto & Verkehr', title: 'Werkstatt-Reklamation', body: 'am ____________ wurde mein Fahrzeug (Kennzeichen ____________) bei Ihnen repariert (Rechnung ____________). Folgender Mangel besteht weiterhin / ist neu aufgetreten: ____________.\n\nIch bitte um kostenlose Nachbesserung und einen Terminvorschlag.\n\n{zusatz}' },
  // Private Vereinbarungen
  { area: 'Private Vereinbarungen', title: 'Privates Darlehen – Vereinbarung', body: 'zwischen {name} (Darlehensgeber) und ____________ (Darlehensnehmer) wird vereinbart:\n\nBetrag: ____________ Euro\nAuszahlung am: ____________\nRückzahlung: ____________ (Rate / Termin)\nZinsen: ____________\n\nBeide Seiten bestätigen die Vereinbarung mit ihrer Unterschrift.\n\n{zusatz}' },
  { area: 'Private Vereinbarungen', title: 'Leihe – Rückgabe erbitten', body: 'am ____________ habe ich dir ____________ geliehen. Ich benötige den Gegenstand nun selbst und bitte um Rückgabe bis zum ____________.\n\nMelde dich bitte kurz, wann die Übergabe passt.\n\n{zusatz}' },
  { area: 'Private Vereinbarungen', title: 'Zahlungserinnerung privat', body: 'für ____________ ist noch ein Betrag von ____________ Euro offen (fällig seit ____________).\n\nIch bitte dich, den Betrag bis zum ____________ zu überweisen oder dich zu melden, falls etwas unklar ist.\n\n{zusatz}' },
  // Arbeit & Bewerbung
  { area: 'Arbeit & Bewerbung', title: 'Bewerbung – Anschreiben', body: 'mit großem Interesse bewerbe ich mich um die Stelle als ____________ bei {empfaenger}.\n\nMeine Stärken: ____________\nMeine Erfahrung: ____________\n\nÜber eine Einladung zum persönlichen Gespräch freue ich mich.\n\n{zusatz}' },
  { area: 'Arbeit & Bewerbung', title: 'Praktikumsanfrage', body: 'ich interessiere mich für ein Praktikum bei {empfaenger} im Zeitraum ____________ und würde gern den Bereich ____________ kennenlernen.\n\nKurz zu mir: ____________\n\nÜber eine Rückmeldung freue ich mich.\n\n{zusatz}' },
  { area: 'Arbeit & Bewerbung', title: 'Arbeitszeugnis anfordern', body: 'für meine Tätigkeit als ____________ vom ____________ bis ____________ bitte ich um Ausstellung eines qualifizierten Arbeitszeugnisses.\n\nBitte senden Sie es mir an meine Ihnen bekannte Anschrift.\n\n{zusatz}' },
  // Verein / Schule / Alltag
  { area: 'Verein, Schule & Alltag', title: 'Mitgliedschaft kündigen (Verein)', body: 'hiermit kündige ich meine Mitgliedschaft bei {empfaenger} zum nächstmöglichen Zeitpunkt.\n\nMitgliedsnummer: ____________\n\nBitte bestätigen Sie die Kündigung schriftlich.\n\n{zusatz}' },
  { area: 'Verein, Schule & Alltag', title: 'Entschuldigung / Abmeldung', body: 'hiermit melde ich ____________ für den ____________ ab / entschuldige das Fehlen am ____________.\n\nGrund: ____________\n\nBei Fragen melden Sie sich gern bei mir.\n\n{zusatz}' },
  { area: 'Verein, Schule & Alltag', title: 'Einladung / Mitteilung an Gruppe', body: 'liebe alle,\n\nam ____________ findet ____________ statt. Treffpunkt: ____________. Bitte mitbringen: ____________.\n\nRückmeldung bitte bis ____________.\n\n{zusatz}' },
  // Eigene Vorlagen (Platzhalter-Eintrag, echte eigene kommen aus customTemplates)
  { area: 'Eigene Vorlagen', title: 'Leere Vorlage (frei schreiben)', body: '____________\n\n{zusatz}' },
  { area: 'Eigene Vorlagen', title: 'Kurze Mitteilung', body: 'ich möchte Ihnen kurz mitteilen: ____________\n\nFür Rückfragen stehe ich gern zur Verfügung.\n\n{zusatz}' },
  { area: 'Eigene Vorlagen', title: 'Bankdaten mitteilen (Leerzeilen)', body: 'für die Überweisung hier meine Bankdaten (bitte von Hand / gesondert ausfüllen – sie werden in WächterOS nicht gespeichert):\n\nKontoinhaber: {name}\nIBAN: ________________________\nBIC: ________________________\nBank: ________________________\nVerwendungszweck: ____________\n\n{zusatz}' }
];
const WORK_TEMPLATES = [
  { area: 'Arbeit & Arbeitgeber', title: 'Urlaubsantrag', body: 'hiermit beantrage ich Urlaub vom ____________ bis ____________ (insgesamt ____________ Arbeitstage).\n\nDie Vertretung ist mit ____________ abgestimmt. Ich bitte um schriftliche Genehmigung.\n\n{zusatz}' },
  { area: 'Arbeit & Arbeitgeber', title: 'Krankmeldung – Information', body: 'ich bin ab heute, ____________, arbeitsunfähig erkrankt. Die Arbeitsunfähigkeitsbescheinigung wird Ihnen übermittelt / liegt vor bis voraussichtlich ____________.\n\nDringende Aufgaben: ____________\n\n{zusatz}' },
  { area: 'Arbeit & Arbeitgeber', title: 'Arbeitszeit-Anfrage', body: 'ich bitte um ein Gespräch über meine Arbeitszeit. Konkret geht es um: ____________\n\nMein Vorschlag: ____________\n\nÜber einen Terminvorschlag freue ich mich.\n\n{zusatz}' },
  { area: 'Arbeit & Arbeitgeber', title: 'Gehaltsnachweis-Anfrage', body: 'für ____________ benötige ich einen Gehaltsnachweis / eine Verdienstbescheinigung für den Zeitraum ____________.\n\nBitte stellen Sie mir die Bescheinigung aus. Vielen Dank.\n\n{zusatz}' },
  { area: 'Arbeit & Arbeitgeber', title: 'Zwischenzeugnis beantragen', body: 'ich bitte um Ausstellung eines qualifizierten Zwischenzeugnisses für meine Tätigkeit als ____________ seit ____________.\n\nGrund: ____________\n\n{zusatz}' },
  { area: 'Arbeit & Arbeitgeber', title: 'Kündigung des Arbeitsverhältnisses', body: 'hiermit kündige ich mein Arbeitsverhältnis als ____________ ordentlich und fristgerecht zum ____________.\n\nIch bitte um schriftliche Bestätigung, ein qualifiziertes Arbeitszeugnis sowie Mitteilung zur Abwicklung (Resturlaub, Übergabe).\n\n{zusatz}' },
  { area: 'Arbeit & Arbeitgeber', title: 'Widerspruch / Erklärung', body: 'zu ____________ vom ____________ möchte ich Folgendes erklären / dem widerspreche ich:\n\n____________\n\nIch bitte um Prüfung und schriftliche Rückmeldung.\n\n{zusatz}' },
  { area: 'Arbeit & Arbeitgeber', title: 'Sonstiges Anliegen', body: 'ich wende mich mit folgendem Anliegen an Sie: ____________\n\nIch bitte um Rückmeldung, wie wir weiter verfahren.\n\n{zusatz}' }
];

/* ============================================================
   FIN – Finanzplaner
   Phasen von Auszahlung zu Auszahlung (Abschlag / Restlohn),
   Tagesdurchschnitt ohne Tankbudget. Keine Bankverbindung,
   kein Kontostand – nur Planungszahlen aus eigenen Eingaben.
   ============================================================ */
const EXPENSE_CATEGORIES = ['Lebensmittel', 'Tankkosten', 'Wohnen', 'Freizeit', 'Gesundheit', 'Sonstiges'];
function financeSummarySafe(month) {
  try {
    const r = L.financeSummary(S.finance, month, todayISO());
    if (r && r.phase1 && r.phase2) return r;
  } catch (e) { /* Hinweis unten */ }
  return null;
}
function kpi(label, value, sub) {
  return '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div>' +
    '<div class="kpi-value">' + esc(value) + '</div>' +
    (sub ? '<div class="kpi-sub">' + esc(sub) + '</div>' : '') + '</div>';
}
function renderFinance(container) {
  let month = todayISO().slice(0, 7);
  container.innerHTML =
    '<div class="toolbar"><label style="margin:0" for="fin-month">Monat</label>' +
    '<input type="month" id="fin-month" value="' + month + '">' +
    '<span class="hint-text">Phasen zählen von Auszahlung zu Auszahlung (Abschlag → Restlohn → nächster Abschlag).</span></div>' +
    '<div class="fin-tabs"></div>';
  const tabsBox = container.querySelector('.fin-tabs');
  container.querySelector('#fin-month').addEventListener('change', ev => {
    if (ev.target.value) { month = ev.target.value; build(); }
  });

  function summaryOrNote() {
    const s = financeSummarySafe(month);
    if (!s) return '<p class="error-text">Die Finanzberechnung (logic.js) ist nicht verfügbar.</p>';
    return s;
  }
  function build() {
    renderTabs(tabsBox, [
      { id: 'uebersicht', label: 'Übersicht', render: box => {
        const s = summaryOrNote();
        if (typeof s === 'string') { box.innerHTML = s; return; }
        box.innerHTML =
          '<div class="kpi-grid">' +
            kpi('Phasenrest gesamt', fmtEUR(s.phaseRestTotal), 'Planungszahl, kein Kontostand') +
            kpi('Tagesdurchschnitt Phase 1', fmtEUR(s.phase1.dailyAverage), 'ohne Tankbudget · ' + fmtDate(s.phase1.start) + ' bis ' + fmtDate(s.phase1.end)) +
            kpi('Tagesdurchschnitt Phase 2', fmtEUR(s.phase2.dailyAverage), 'ohne Tankbudget · ' + fmtDate(s.phase2.start) + ' bis ' + fmtDate(s.phase2.end)) +
            kpi('Budget ohne Tank', fmtEUR(s.totalBudgetNoFuel), '') +
            kpi('Tankbudget / Tankausgaben', fmtEUR(s.fuelBudget) + ' / ' + fmtEUR(s.fuelSpent), 'Tankbudget ist fest geplant') +
            kpi('Notwendige Ausgaben', fmtEUR(s.necessarySpent), 'Lebensmittel und Tankkosten zählen immer als notwendig') +
            kpi('Ausgaben gesamt', fmtEUR(s.spentTotal), '') +
            kpi('Auszahlungen (Abschlag + Restlohn)', fmtEUR(s.payoutTotal), '') +
            kpi('Einmal-Einnahmen', fmtEUR(s.incomeTotal), 'ändern Abschlag/Restlohn nicht') +
          '</div>' +
          (s.estimated ? '<p class="notice">Hinweis: Mindestens eine Auszahlung ist noch nicht eingetragen – die Phasengrenzen sind geschätzt (1. und 15.).</p>' : '') +
          '<p class="hint-text">Es gibt keine Bankverbindung und keinen Kontostand. Alle Zahlen entstehen nur aus deinen Einträgen (Budget, Ausgaben, Auszahlungen).</p>';
      } },
      { id: 'ausgaben', label: 'Ausgaben', render: box => {
        renderCrud(box, {
          getItems: () => S.finance.expenses,
          newLabel: 'Ausgabe neu', emptyText: 'Noch keine Ausgaben eingetragen.',
          fields: [
            { key: 'date', label: 'Datum', type: 'date', required: true },
            { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', required: true, money: true },
            { key: 'category', label: 'Kategorie', type: 'select', options: EXPENSE_CATEGORIES, required: true },
            { key: 'necessary', label: 'Notwendig', type: 'checkbox' },
            { key: 'note', label: 'Notiz', type: 'text' }
          ],
          columns: ['date', 'category', 'amount', 'necessary', 'note'],
          defaultValues: () => ({ date: todayISO(), category: 'Lebensmittel', necessary: true }),
          sortFn: (a, b) => String(b.date).localeCompare(String(a.date)),
          onFieldChange: (key, form) => {
            if (key === 'category') {
              const cat = form.elements.category.value;
              if (cat === 'Lebensmittel' || cat === 'Tankkosten') form.elements.necessary.checked = true;
            }
          },
          beforeSave: data => {
            if (data.category === 'Lebensmittel' || data.category === 'Tankkosten') data.necessary = true;
            return null;
          }
        });
      } },
      { id: 'budget', label: 'Budget', render: box => {
        box.innerHTML = '<h3>Budgets</h3><div class="fin-budgets"></div>' +
          '<h3>Auszahlungen (Abschlag / Restlohn)</h3><div class="fin-payouts"></div>' +
          '<h3>Einmal-Einnahmen</h3><p class="hint-text">Einmal-Einnahmen (z. B. Lohn-Sonderzahlung) ändern Abschlag und Restlohn nicht. Verwendung: frei, Sparziel, Budget oder Rücklage.</p><div class="fin-incomes"></div>';
        renderCrud(box.querySelector('.fin-budgets'), {
          getItems: () => S.finance.budgets, newLabel: 'Budget neu',
          fields: [
            { key: 'name', label: 'Name', type: 'text', required: true },
            { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', required: true, money: true },
            { key: 'category', label: 'Kategorie', type: 'select', options: EXPENSE_CATEGORIES },
            { key: 'isFuel', label: 'Tankbudget (fest geplant)', type: 'checkbox' }
          ],
          columns: ['name', 'amount', 'category', 'isFuel']
        });
        renderCrud(box.querySelector('.fin-payouts'), {
          getItems: () => S.finance.payouts, newLabel: 'Auszahlung neu',
          emptyText: 'Noch keine Auszahlung eingetragen. Ohne Eintrag werden der 1. (Abschlag) und der 15. (Restlohn) geschätzt.',
          fields: [
            { key: 'kind', label: 'Art', type: 'select', required: true, options: [
              { value: 'abschlag', label: 'Abschlag' }, { value: 'restlohn', label: 'Restlohn' }] },
            { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', required: true, money: true },
            { key: 'date', label: 'Datum (tatsächlicher Eingang)', type: 'date', required: true }
          ],
          columns: ['kind', 'amount', 'date'],
          defaultValues: () => ({ date: todayISO(), kind: 'abschlag' }),
          sortFn: (a, b) => String(b.date).localeCompare(String(a.date))
        });
        renderCrud(box.querySelector('.fin-incomes'), {
          getItems: () => S.finance.incomes, newLabel: 'Einmal-Einnahme neu',
          fields: [
            { key: 'label', label: 'Bezeichnung', type: 'text', required: true },
            { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', required: true, money: true },
            { key: 'date', label: 'Datum', type: 'date', required: true },
            { key: 'use', label: 'Verwendung', type: 'select', required: true, options: [
              { value: 'frei', label: 'Frei' }, { value: 'sparziel', label: 'Sparziel' },
              { value: 'budget', label: 'Budget' }, { value: 'ruecklage', label: 'Rücklage' }] }
          ],
          columns: ['label', 'amount', 'date', 'use'],
          defaultValues: () => ({ date: todayISO(), use: 'frei' }),
          sortFn: (a, b) => String(b.date).localeCompare(String(a.date))
        });
      } },
      { id: 'phasen', label: 'Phasen', render: box => {
        const s = summaryOrNote();
        if (typeof s === 'string') { box.innerHTML = s; return; }
        const row = (name, p) =>
          '<tr><td><strong>' + name + '</strong><br>' + fmtDate(p.start) + ' bis ' + fmtDate(p.end) + '</td>' +
          '<td class="num">' + esc(p.days) + '</td><td class="num">' + fmtEUR(p.budget) + '</td>' +
          '<td class="num">' + fmtEUR(p.spent) + '</td><td class="num">' + fmtEUR(p.carryIn) + '</td>' +
          '<td class="num">' + fmtEUR(p.remaining) + '</td><td class="num">' + fmtEUR(p.dailyAverage) + '</td>' +
          '<td class="num">' + esc(p.remainingDays) + '</td></tr>';
        box.innerHTML =
          '<table class="list"><thead><tr><th>Phase</th><th class="num">Tage</th><th class="num">Budget (ohne Tank)</th>' +
          '<th class="num">Ausgaben</th><th class="num">Übertrag</th><th class="num">Rest</th>' +
          '<th class="num">Tagesdurchschnitt</th><th class="num">Resttage</th></tr></thead><tbody>' +
          row('Phase 1 (Abschlag → Restlohn)', s.phase1) +
          row('Phase 2 (Restlohn → nächster Abschlag)', s.phase2) +
          '</tbody></table>' +
          '<p class="hint-text">Der Tagesdurchschnitt schließt das fest geplante Tankbudget aus. Überschuss oder Mehrausgaben aus Phase 1 werden in Phase 2 übertragen. Das Enddatum ist zugleich der erste Tag der nächsten Phase.</p>' +
          (s.estimated ? '<p class="notice">Geschätzt: Eine Auszahlung fehlt noch, daher gelten vorläufig der 1. und der 15. als Phasengrenzen.</p>' : '');
      } },
      { id: 'sprit', label: 'Sprit', render: box => {
        box.innerHTML =
          '<h3>Spritkosten-Rechner</h3><div class="form-grid">' +
          '<div class="field"><label>Strecke (km)</label><input type="number" step="0.1" class="sp-km" value="100"></div>' +
          '<div class="field"><label>Verbrauch (l/100 km)</label><input type="number" step="0.1" class="sp-cons" value="7"></div>' +
          '<div class="field"><label>Preis (€/l)</label><input type="number" step="0.001" class="sp-price" value="1.75"></div>' +
          '</div><div class="kpi-grid sp-result"></div>' +
          '<div class="form-actions"><button type="button" class="btn primary sp-book">Als Ausgabe übernehmen (Tankkosten)</button></div>';
        const result = box.querySelector('.sp-result');
        function calc() {
          const km = parseNum(box.querySelector('.sp-km').value);
          const cons = parseNum(box.querySelector('.sp-cons').value);
          const price = parseNum(box.querySelector('.sp-price').value);
          const liters = km * cons / 100;
          const cost = liters * price;
          result.innerHTML = kpi('Benötigte Liter', liters.toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' l', '') +
            kpi('Kosten', fmtEUR(cost), km.toLocaleString('de-DE') + ' km');
          return { km, liters, cost };
        }
        box.querySelectorAll('input').forEach(i => i.addEventListener('input', calc));
        calc();
        box.querySelector('.sp-book').addEventListener('click', ev => {
          const r = calc();
          if (r.cost <= 0) { setStatus(ev.currentTarget, 'Bitte Strecke, Verbrauch und Preis eintragen.'); return; }
          S.finance.expenses.push({
            id: uid(), date: todayISO(), amount: Math.round(r.cost * 100) / 100,
            category: 'Tankkosten', necessary: true,
            note: 'Sprit-Rechner: ' + r.km + ' km, ' + r.liters.toFixed(2).replace('.', ',') + ' l'
          });
          save(statusOf(ev.currentTarget));
          setStatus(ev.currentTarget, 'Als Tankkosten-Ausgabe übernommen: ' + fmtEUR(r.cost));
        });
      } },
      { id: 'abschluss', label: 'Abschluss', render: box => {
        const s = summaryOrNote();
        box.innerHTML = '<h3>Monatsabschluss ' + esc(month) + '</h3><div class="fin-close-summary"></div><div class="fin-closings"></div>';
        if (typeof s !== 'string') {
          box.querySelector('.fin-close-summary').innerHTML =
            '<div class="kpi-grid">' +
            kpi('Budget ohne Tank', fmtEUR(s.totalBudgetNoFuel), '') +
            kpi('Ausgaben gesamt', fmtEUR(s.spentTotal), 'davon notwendig: ' + fmtEUR(s.necessarySpent)) +
            kpi('Tankbudget / Tankausgaben', fmtEUR(s.fuelBudget) + ' / ' + fmtEUR(s.fuelSpent), '') +
            kpi('Phasenrest gesamt', fmtEUR(s.phaseRestTotal), 'Planungszahl, kein Kontostand') +
            '</div>';
        }
        renderCrud(box.querySelector('.fin-closings'), {
          getItems: () => S.finance.closings, newLabel: 'Abschluss-Eintrag neu',
          fields: [
            { key: 'month', label: 'Monat (JJJJ-MM)', type: 'text', required: true, placeholder: month },
            { key: 'note', label: 'Notiz zum Abschluss', type: 'textarea' }
          ],
          columns: ['month', 'note'],
          defaultValues: () => ({ month }),
          sortFn: (a, b) => String(b.month).localeCompare(String(a.month))
        });
      } }
    ]);
  }
  build();
}

/* ============================================================
   DOK – Dokumente mit Aktenzeichen, Vorgängen, Zahlungsdaten-Box,
   Anhängen und Verlauf. IBAN/BIC werden nicht gespeichert.
   ============================================================ */
const DOC_TYPES = ['Rechnung', 'Vertrag', 'Garantie', 'Bescheid', 'Versicherung', 'Fahrzeug', 'Sonstiges'];
const DOC_STATUS = ['offen', 'in Bearbeitung', 'erledigt', 'archiviert'];
function nextNumber(prefix, counterKey) {
  S.counters[counterKey] = (S.counters[counterKey] || 0) + 1;
  const year = Number(todayISO().slice(0, 4));
  let value = null;
  try { value = L.nextFileNumber(prefix, year, S.counters[counterKey]); } catch (e) { value = null; }
  if (typeof value !== 'string' || !value) value = prefix + '-' + year + '-' + String(S.counters[counterKey]).padStart(4, '0');
  return value;
}
function renderDocuments(container) {
  let statusFilter = '';
  let typeFilter = '';
  renderTabs(container, [
    { id: 'liste', label: 'Dokumente', render: box => {
      renderCrud(box, {
        getItems: () => S.collections.documents,
        newLabel: 'Dokument neu',
        emptyText: 'Noch keine Dokumente. Mit „Dokument neu“ das erste anlegen – das Aktenzeichen wird automatisch vergeben.',
        fields: [
          { key: 'fileNumber', label: 'Aktenzeichen', type: 'text' },
          { key: 'title', label: 'Titel', type: 'text', required: true },
          { key: 'type', label: 'Typ', type: 'select', options: DOC_TYPES, required: true },
          { key: 'status', label: 'Status', type: 'select', options: DOC_STATUS, required: true },
          { key: 'issuer', label: 'Aussteller', type: 'text' },
          { key: 'reference', label: 'Referenz / Kundennummer', type: 'text' },
          { key: 'issueDate', label: 'Ausstellungsdatum', type: 'date' },
          { key: 'receivedDate', label: 'Eingangsdatum', type: 'date' },
          { key: 'validUntil', label: 'Gültig bis', type: 'date' },
          { key: 'reminderDate', label: 'Erinnerung / Frist', type: 'date' },
          { key: 'caseId', label: 'Vorgang', type: 'select', options: () =>
            S.collections.documentCases.map(c => ({ value: c.id, label: (c.caseNumber || '') + ' ' + (c.title || '') })) },
          { key: 'tags', label: 'Schlagwörter', type: 'text' },
          { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', money: true },
          { key: 'payRecipient', label: 'Zahlung: Empfänger', type: 'text' },
          { key: 'payAmount', label: 'Zahlung: Betrag (€)', type: 'number', step: '0.01', money: true },
          { key: 'payDue', label: 'Zahlung: Fällig am', type: 'date' },
          { key: 'payReference', label: 'Zahlung: Verwendungszweck', type: 'text' },
          { key: 'notes', label: 'Notizen / Worum geht es?', type: 'textarea' }
        ],
        columns: ['fileNumber', 'title', 'type', 'status', 'issuer', 'reminderDate'],
        searchKeys: ['fileNumber', 'title', 'issuer', 'reference', 'tags', 'notes'],
        defaultValues: () => ({
          fileNumber: nextNumber('DOK', 'doc'), type: 'Sonstiges', status: 'offen',
          receivedDate: todayISO(), attachments: [], history: [], createdAt: todayISO()
        }),
        extraFilter: item =>
          (!statusFilter || item.status === statusFilter) &&
          (!typeFilter || item.type === typeFilter),
        toolbarExtra: (slot, rerender) => {
          slot.innerHTML =
            '<select class="dok-status" aria-label="Status filtern"><option value="">Alle Status</option>' +
            DOC_STATUS.map(s => '<option' + (s === statusFilter ? ' selected' : '') + '>' + s + '</option>').join('') + '</select> ' +
            '<select class="dok-type" aria-label="Typ filtern"><option value="">Alle Typen</option>' +
            DOC_TYPES.map(t => '<option' + (t === typeFilter ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>';
          slot.querySelector('.dok-status').addEventListener('change', ev => { statusFilter = ev.target.value; rerender(); });
          slot.querySelector('.dok-type').addEventListener('change', ev => { typeFilter = ev.target.value; rerender(); });
        },
        formatCell: (item, field) => {
          if (field.key === 'reminderDate') {
            const due = item.reminderDate || item.payDue || item.validUntil;
            if (!due) return '–';
            const days = daysBetweenISO(todayISO(), String(due).slice(0, 10));
            const badge = item.status !== 'erledigt' && item.status !== 'archiviert' && days < 0
              ? ' <span class="badge warn">überfällig</span>'
              : (item.status !== 'erledigt' && item.status !== 'archiviert' && days <= 14 ? ' <span class="badge info">bald fällig</span>' : '');
            return esc(fmtDate(due)) + badge;
          }
          return null;
        },
        beforeSave: (data, isNew) => {
          if (!Array.isArray(data.attachments)) data.attachments = [];
          if (!Array.isArray(data.history)) data.history = [];
          if (isNew) data.history.push({ date: todayISO(), text: 'Dokument angelegt.' });
          else {
            const old = S.collections.documents.find(d => d.id === data.id);
            if (old && old.status !== data.status) {
              data.history.push({ date: todayISO(), text: 'Status geändert: ' + old.status + ' → ' + data.status });
            }
          }
          return null;
        },
        formExtra: (item, slot, rerender, isNew) => {
          // Zahlungsdaten-Box, Anhänge und Verlauf – im Detail-Formular
          const payRows = [
            ['Empfänger', item.payRecipient], ['Betrag', item.payAmount !== '' && item.payAmount != null ? fmtEUR(item.payAmount) : ''],
            ['Fällig', item.payDue ? fmtDate(item.payDue) : ''], ['Verwendungszweck', item.payReference]
          ].filter(r => r[1]);
          slot.innerHTML =
            '<div class="panel"><h4>Zahlungsdaten</h4>' +
            (payRows.length
              ? payRows.map(r => '<div class="copy-row"><span style="min-width:150px"><strong>' + esc(r[0]) + ':</strong></span>' +
                  '<span class="copy-value">' + esc(r[1]) + '</span>' +
                  '<button type="button" class="btn small" data-copy="' + esc(r[1]) + '">Kopieren</button></div>').join('')
              : '<p class="hint-text">Keine Zahlungsdaten eingetragen (Felder oben ausfüllen, speichern, dann hier kopierbar).</p>') +
            '<p class="hint-text">IBAN/BIC werden nicht gespeichert – sie stehen nur im Original (Anhang).</p></div>' +
            '<div class="panel"><h4>Anhänge (Originale)</h4><div class="dok-attachments"></div>' +
            '<div class="form-actions"><button type="button" class="btn dok-attach">Datei anhängen …</button></div>' +
            '<p class="hint-text">Die Datei wird in den Datenordner kopiert (in der Windows-App). Im Browser-Test ist Anhängen nicht möglich.</p></div>' +
            '<div class="panel"><h4>Verlauf</h4>' +
            ((item.history && item.history.length)
              ? '<ul>' + item.history.map(h => '<li>' + esc(fmtDate(h.date)) + ' – ' + esc(h.text) + '</li>').join('') + '</ul>'
              : '<p class="hint-text">Noch kein Verlauf (wird beim Anlegen und bei Statuswechsel geschrieben).</p>') +
            '</div>';
          on(slot, '[data-copy]', 'click', ev => copyText(ev.currentTarget.dataset.copy, ev.currentTarget));
          const attBox = slot.querySelector('.dok-attachments');
          function renderAttachments() {
            const list = item.attachments || [];
            attBox.innerHTML = list.length
              ? '<table class="list"><thead><tr><th>Datei</th><th class="num">Größe</th><th>Aktion</th></tr></thead><tbody>' +
                list.map((a, i) => '<tr><td>' + esc(a.name) + '</td><td class="num">' +
                  (a.size ? Math.max(1, Math.round(a.size / 1024)) + ' KB' : '–') + '</td>' +
                  '<td class="row-actions"><button type="button" class="btn small" data-open="' + i + '">Öffnen</button>' +
                  '<button type="button" class="btn small danger" data-remove="' + i + '">Entfernen</button></td></tr>').join('') +
                '</tbody></table>'
              : '<p class="hint-text">Keine Anhänge.</p>';
            on(attBox, '[data-open]', 'click', async ev => {
              const att = (item.attachments || [])[Number(ev.currentTarget.dataset.open)];
              if (!att) return;
              try {
                const ok = await bridge.openAttachment(att.path);
                if (!ok) setStatus(ev.currentTarget, 'Anhang konnte nicht geöffnet werden (nur in der Windows-App möglich).');
              } catch (e) { setStatus(ev.currentTarget, 'Anhang konnte nicht geöffnet werden.'); }
            });
            on(attBox, '[data-remove]', 'click', ev => {
              if (!confirm('Anhang aus der Liste entfernen? Die Datei im Datenordner bleibt bestehen.')) return;
              item.attachments.splice(Number(ev.currentTarget.dataset.remove), 1);
              const stored = S.collections.documents.find(d => d.id === item.id);
              if (stored) { stored.attachments = item.attachments; save(statusOf(slot)); }
              renderAttachments();
            });
          }
          renderAttachments();
          slot.querySelector('.dok-attach').addEventListener('click', async ev => {
            if (isNew) { setStatus(ev.currentTarget, 'Bitte das Dokument erst speichern, dann Anhänge hinzufügen.'); return; }
            try {
              const picked = await bridge.pickAttachment(item.id);
              if (!picked) { setStatus(ev.currentTarget, 'Kein Anhang ausgewählt (im Browser-Test nicht möglich).'); return; }
              if (!Array.isArray(item.attachments)) item.attachments = [];
              item.attachments.push({ name: picked.name, path: picked.path, size: picked.size });
              const stored = S.collections.documents.find(d => d.id === item.id);
              if (stored) { stored.attachments = item.attachments; }
              save(statusOf(slot)); setStatus(slot, 'Anhang hinzugefügt: ' + picked.name);
              renderAttachments();
            } catch (e) { setStatus(ev.currentTarget, 'Anhängen fehlgeschlagen.'); }
          });
        }
      });
    } },
    { id: 'vorgaenge', label: 'Vorgänge', render: box => {
      box.innerHTML = '<p class="hint-text">Vorgänge bündeln zusammengehörige Dokumente. Die Vorgangsnummer (VG-JJJJ-0001) wird automatisch vergeben.</p><div class="dok-cases"></div>';
      renderCrud(box.querySelector('.dok-cases'), {
        getItems: () => S.collections.documentCases,
        newLabel: 'Vorgang neu',
        fields: [
          { key: 'caseNumber', label: 'Vorgangsnummer', type: 'text' },
          { key: 'title', label: 'Titel', type: 'text', required: true },
          { key: 'status', label: 'Status', type: 'select', options: DOC_STATUS, required: true },
          { key: 'reminderDate', label: 'Erinnerung / Frist', type: 'date' },
          { key: 'notes', label: 'Notizen', type: 'textarea' }
        ],
        columns: ['caseNumber', 'title', 'status', 'reminderDate'],
        defaultValues: () => ({ caseNumber: nextNumber('VG', 'case'), status: 'offen' }),
        formatCell: (item, field) => {
          if (field.key === 'title') {
            const count = S.collections.documents.filter(d => d.caseId === item.id).length;
            return esc(item.title || '') + ' <span class="hint-text">(' + count + ' Dokument' + (count === 1 ? '' : 'e') + ')</span>';
          }
          return null;
        }
      });
    } },
    { id: 'archiv', label: 'Archiv', render: box => {
      const archived = S.collections.documents.filter(d => d.status === 'archiviert');
      box.innerHTML = '<p class="hint-text">Archiv = Dokumente mit Status „archiviert“. Zum Zurückholen im Reiter „Dokumente“ den Status ändern.</p>' +
        (archived.length
          ? '<table class="list"><thead><tr><th>Aktenzeichen</th><th>Titel</th><th>Typ</th><th>Aussteller</th></tr></thead><tbody>' +
            archived.map(d => '<tr><td>' + esc(d.fileNumber) + '</td><td>' + esc(d.title) + '</td><td>' + esc(d.type) + '</td><td>' + esc(d.issuer) + '</td></tr>').join('') +
            '</tbody></table>'
          : '<div class="empty-note">Keine archivierten Dokumente.</div>');
    } }
  ]);
}

/* ============================================================
   Einfachere Module auf Basis der CRUD-Engine
   ============================================================ */
function monthlyAmountSafe(item) {
  try { const r = L.monthlyAmount(item.amount, item.interval); if (typeof r === 'number' && isFinite(r)) return r; } catch (e) { /* Fallback */ }
  const amount = parseNum(item.amount);
  if (item.interval === 'vierteljaehrlich') return amount / 3;
  if (item.interval === 'jaehrlich') return amount / 12;
  return amount;
}
function renderFixedCosts(container) {
  renderCrud(container, {
    getItems: () => S.collections.fixedCosts,
    newLabel: 'Fixkosten neu',
    headerHtml: () => {
      const all = S.collections.fixedCosts;
      const total = all.reduce((sum, i) => sum + monthlyAmountSafe(i), 0);
      const byPhase = phase => all.filter(i => i.phase === phase).reduce((sum, i) => sum + monthlyAmountSafe(i), 0);
      return '<div class="kpi-grid">' +
        kpi('Monatssumme (umgerechnet)', fmtEUR(total), 'vierteljährlich ÷ 3, jährlich ÷ 12') +
        kpi('Davon Phase Abschlag', fmtEUR(byPhase('Abschlag')), '') +
        kpi('Davon Phase Restlohn', fmtEUR(byPhase('Restlohn')), '') + '</div>';
    },
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', required: true, money: true },
      { key: 'day', label: 'Abbuchungstag (1–31)', type: 'number', step: '1', required: true },
      { key: 'phase', label: 'Phase', type: 'select', options: ['Abschlag', 'Restlohn'], required: true },
      { key: 'interval', label: 'Intervall', type: 'select', required: true, options: [
        { value: 'monatlich', label: 'Monatlich' }, { value: 'vierteljaehrlich', label: 'Vierteljährlich' },
        { value: 'jaehrlich', label: 'Jährlich' }] },
      { key: 'category', label: 'Kategorie', type: 'text' },
      { key: 'notes', label: 'Notizen', type: 'textarea' }
    ],
    columns: ['name', 'amount', 'day', 'phase', 'interval', 'category'],
    defaultValues: () => ({ phase: 'Abschlag', interval: 'monatlich', day: 1 }),
    sortFn: (a, b) => (parseNum(a.day) - parseNum(b.day)) || String(a.name).localeCompare(String(b.name))
  });
}
function renderSavings(container) {
  container.innerHTML = '<div class="spa-head"></div><h3>Sparziele</h3><div class="spa-goals"></div>' +
    '<h3>Beiträge</h3><div class="spa-contrib"></div>';
  function renderHead() {
    const head = container.querySelector('.spa-head');
    const goals = S.collections.savingsGoals;
    if (!goals.length) { head.innerHTML = ''; return; }
    head.innerHTML = goals.map(goal => {
      const saved = S.collections.savingsContributions
        .filter(c => c.goalId === goal.id).reduce((sum, c) => sum + parseNum(c.amount), 0);
      const target = parseNum(goal.targetAmount);
      let pct = target > 0 ? Math.min(100, Math.round(saved / target * 100)) : 0;
      try {
        const r = L.savingsProgress(goal, S.collections.savingsContributions);
        if (r && typeof r.percent === 'number') pct = Math.round(r.percent);
        else if (typeof r === 'number' && isFinite(r)) pct = Math.min(100, Math.round(r <= 1 ? r * 100 : r));
      } catch (e) { /* eigene Rechnung bleibt */ }
      return '<div class="panel white"><strong>' + esc(goal.name) + '</strong> – ' + fmtEUR(saved) + ' von ' + fmtEUR(target) +
        ' (' + pct + ' %)' + (goal.targetDate ? ' · Zieltermin ' + fmtDate(goal.targetDate) : '') +
        '<div class="progress"><div style="width:' + pct + '%"></div></div></div>';
    }).join('');
  }
  renderHead();
  renderCrud(container.querySelector('.spa-goals'), {
    getItems: () => S.collections.savingsGoals, newLabel: 'Sparziel neu',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'targetAmount', label: 'Zielbetrag (€)', type: 'number', step: '0.01', required: true, money: true },
      { key: 'targetDate', label: 'Zieltermin', type: 'date' },
      { key: 'notes', label: 'Notizen', type: 'textarea' }
    ],
    columns: ['name', 'targetAmount', 'targetDate'],
    afterSave: renderHead, afterDelete: renderHead
  });
  renderCrud(container.querySelector('.spa-contrib'), {
    getItems: () => S.collections.savingsContributions, newLabel: 'Beitrag neu',
    emptyText: 'Noch keine Beiträge. Erst ein Sparziel anlegen, dann Beiträge eintragen.',
    fields: [
      { key: 'goalId', label: 'Sparziel', type: 'select', required: true,
        options: () => S.collections.savingsGoals.map(g => ({ value: g.id, label: g.name })) },
      { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', required: true, money: true },
      { key: 'date', label: 'Datum', type: 'date', required: true },
      { key: 'note', label: 'Notiz', type: 'text' }
    ],
    columns: ['goalId', 'amount', 'date', 'note'],
    defaultValues: () => ({ date: todayISO() }),
    sortFn: (a, b) => String(b.date).localeCompare(String(a.date)),
    afterSave: renderHead, afterDelete: renderHead
  });
}
function renderAuto(container) {
  container.innerHTML = '<div class="auto-head"></div><h3>Fahrzeuge</h3><div class="auto-vehicles"></div>' +
    '<h3>Tankbuch</h3><div class="auto-fuel"></div>';
  function renderHead() {
    const logs = S.collections.fuelLogs.slice().sort((a, b) => parseNum(a.odometer) - parseNum(b.odometer));
    let liters = 0, cost = 0, distance = 0;
    logs.forEach(l => { liters += parseNum(l.liters); cost += parseNum(l.totalCost); });
    if (logs.length >= 2) distance = parseNum(logs[logs.length - 1].odometer) - parseNum(logs[0].odometer);
    // Verbrauch aus den Tankungen nach der ersten (voll-zu-voll Näherung)
    const litersAfterFirst = logs.slice(1).reduce((s, l) => s + parseNum(l.liters), 0);
    let consumption = distance > 0 && litersAfterFirst > 0 ? litersAfterFirst / distance * 100 : 0;
    try {
      const stats = L.fuelStats(S.collections.fuelLogs);
      if (stats && typeof stats === 'object') {
        if (typeof stats.avgConsumption === 'number') consumption = stats.avgConsumption;
        if (typeof stats.totalCost === 'number') cost = stats.totalCost;
        if (typeof stats.totalLiters === 'number') liters = stats.totalLiters;
        if (typeof stats.totalDistance === 'number' && stats.totalDistance > 0) distance = stats.totalDistance;
      }
    } catch (e) { /* Anzeige bleibt eigene Rechnung */ }
    container.querySelector('.auto-head').innerHTML = '<div class="kpi-grid">' +
      kpi('Verbrauch (Ø)', consumption ? consumption.toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' l/100 km' : '–', 'ab der zweiten Tankung gerechnet') +
      kpi('Tankkosten gesamt', fmtEUR(cost), logs.length + ' Tankungen') +
      kpi('Getankt gesamt', liters.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' l', '') +
      kpi('Strecke im Tankbuch', distance ? distance.toLocaleString('de-DE') + ' km' : '–', '') + '</div>';
  }
  renderHead();
  renderCrud(container.querySelector('.auto-vehicles'), {
    getItems: () => S.collections.vehicles, newLabel: 'Fahrzeug neu',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'plate', label: 'Kennzeichen', type: 'text' },
      { key: 'notes', label: 'Notizen', type: 'textarea' }
    ],
    columns: ['name', 'plate', 'notes']
  });
  renderCrud(container.querySelector('.auto-fuel'), {
    getItems: () => S.collections.fuelLogs, newLabel: 'Tankung neu',
    fields: [
      { key: 'vehicleId', label: 'Fahrzeug', type: 'select',
        options: () => S.collections.vehicles.map(v => ({ value: v.id, label: v.name + (v.plate ? ' (' + v.plate + ')' : '') })) },
      { key: 'date', label: 'Datum', type: 'date', required: true },
      { key: 'odometer', label: 'Kilometerstand', type: 'number', step: '1', required: true },
      { key: 'liters', label: 'Liter', type: 'number', step: '0.01', required: true },
      { key: 'pricePerLiter', label: 'Preis (€/l)', type: 'number', step: '0.001', money: true },
      { key: 'totalCost', label: 'Gesamt (€)', type: 'number', step: '0.01', money: true },
      { key: 'note', label: 'Notiz', type: 'text' }
    ],
    columns: ['date', 'odometer', 'liters', 'pricePerLiter', 'totalCost'],
    defaultValues: () => ({ date: todayISO() }),
    sortFn: (a, b) => String(b.date).localeCompare(String(a.date)),
    beforeSave: data => {
      if ((data.totalCost === '' || data.totalCost == null) && parseNum(data.liters) && parseNum(data.pricePerLiter)) {
        data.totalCost = Math.round(parseNum(data.liters) * parseNum(data.pricePerLiter) * 100) / 100;
      }
      return null;
    },
    afterSave: renderHead, afterDelete: renderHead
  });
}
function renderInventory(container) {
  renderCrud(container, {
    getItems: () => S.collections.inventory, newLabel: 'Gegenstand neu',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'location', label: 'Ort / Lagerplatz', type: 'text' },
      { key: 'condition', label: 'Zustand', type: 'text' },
      { key: 'quantity', label: 'Anzahl', type: 'number', step: '1' },
      { key: 'lentTo', label: 'Verliehen an', type: 'text' },
      { key: 'lentUntil', label: 'Verliehen bis', type: 'date' },
      { key: 'notes', label: 'Notizen', type: 'textarea' }
    ],
    columns: ['name', 'location', 'condition', 'quantity', 'lentTo', 'lentUntil'],
    defaultValues: () => ({ quantity: 1 }),
    rowActions: [{
      label: 'Leihvertrag', title: 'Leihvertrag erzeugen und drucken',
      onClick: item => {
        const lender = S.settings.userName || 'Sebastian Kurwächter';
        const borrower = item.lentTo || '________________________';
        const until = item.lentUntil ? fmtDate(item.lentUntil) : '________________________';
        printHtml(
          '<h1>Leihvertrag (unentgeltliche Leihe)</h1>' +
          '<p>Verleiher: ' + esc(lender) + '</p>' +
          '<p>Entleiher: ' + esc(borrower) + '</p>' +
          '<p>Gegenstand: ' + esc(item.name) + (item.quantity && parseNum(item.quantity) !== 1 ? ' (Anzahl: ' + esc(item.quantity) + ')' : '') + '</p>' +
          '<p>Zustand bei Übergabe: ' + esc(item.condition || '________________________') + '</p>' +
          '<p>Leihzeitraum: ab ' + fmtDate(todayISO()) + ' bis ' + esc(until) + '</p>' +
          '<p>Die Leihe erfolgt unentgeltlich. Der Entleiher verpflichtet sich, den Gegenstand pfleglich zu behandeln und zum vereinbarten Termin im gleichen Zustand zurückzugeben. Schäden sind dem Verleiher unverzüglich zu melden.</p>' +
          (item.notes ? '<p>Anmerkungen: ' + esc(item.notes) + '</p>' : '') +
          '<p class="sig">Ort, Datum: ________________________</p>' +
          '<p class="sig">Unterschrift Verleiher (' + esc(lender) + '): ________________________</p>' +
          '<p class="sig">Unterschrift Entleiher (' + esc(borrower) + '): ________________________</p>' +
          '<p>Hinweis: Muster ohne Gewähr für Rechtswirksamkeit.</p>');
      }
    }]
  });
}
function renderWishlist(container) {
  renderCrud(container, {
    getItems: () => S.collections.wishlist, newLabel: 'Wunsch neu',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'price', label: 'Aktueller Preis (€)', type: 'number', step: '0.01', money: true },
      { key: 'wishPrice', label: 'Wunschpreis (€)', type: 'number', step: '0.01', money: true },
      { key: 'url', label: 'Link (nur Text)', type: 'text' },
      { key: 'priority', label: 'Priorität', type: 'select', options: ['normal', 'hoch', 'niedrig'] },
      { key: 'notes', label: 'Notizen', type: 'textarea' }
    ],
    columns: ['name', 'price', 'wishPrice', 'priority'],
    defaultValues: () => ({ priority: 'normal' }),
    formatCell: (item, field) => {
      if (field.key === 'name') {
        const reached = parseNum(item.price) > 0 && parseNum(item.wishPrice) > 0 && parseNum(item.price) <= parseNum(item.wishPrice);
        return esc(item.name || '') + (reached ? ' <span class="badge">Wunschpreis erreicht</span>' : '');
      }
      return null;
    }
  });
}
function renderBirthdays(container) {
  container.innerHTML = '<div class="geb-head"></div><h3>Geburtstage</h3><div class="geb-list"></div>' +
    '<h3>Geschenkideen</h3><div class="geb-ideas"></div>';
  function renderHead() {
    const today = todayISO();
    const upcoming = S.collections.birthdays
      .map(p => ({ p, info: nextBirthdayInfo(p.birthDate, today) }))
      .filter(x => x.info).sort((a, b) => a.info.days - b.info.days).slice(0, 5);
    container.querySelector('.geb-head').innerHTML = upcoming.length
      ? '<div class="panel white"><strong>Nächste Geburtstage:</strong><ul>' +
        upcoming.map(x => '<li>' + esc(x.p.name) + ' – ' + fmtDate(x.info.date) + ' (wird ' + x.info.age + ', in ' + x.info.days + ' Tagen)</li>').join('') +
        '</ul></div>'
      : '';
  }
  renderHead();
  renderCrud(container.querySelector('.geb-list'), {
    getItems: () => S.collections.birthdays, newLabel: 'Geburtstag neu',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'birthDate', label: 'Geburtsdatum', type: 'date', required: true },
      { key: 'notes', label: 'Notizen (Vorlieben usw.)', type: 'textarea' }
    ],
    columns: ['name', 'birthDate', 'notes'],
    sortFn: (a, b) => {
      const ia = nextBirthdayInfo(a.birthDate, todayISO()), ib = nextBirthdayInfo(b.birthDate, todayISO());
      return (ia ? ia.days : 9999) - (ib ? ib.days : 9999);
    },
    afterSave: renderHead, afterDelete: renderHead
  });
  renderCrud(container.querySelector('.geb-ideas'), {
    getItems: () => S.collections.giftIdeas, newLabel: 'Geschenkidee neu',
    fields: [
      { key: 'personName', label: 'Für wen?', type: 'text', required: true },
      { key: 'idea', label: 'Idee', type: 'text', required: true },
      { key: 'price', label: 'Preis (€)', type: 'number', step: '0.01', money: true },
      { key: 'status', label: 'Status', type: 'select', options: ['Idee', 'gekauft', 'verschenkt'] }
    ],
    columns: ['personName', 'idea', 'price', 'status'],
    defaultValues: () => ({ status: 'Idee' })
  });
}
function renderNotes(container) {
  renderCrud(container, {
    getItems: () => S.collections.notes, newLabel: 'Notiz neu',
    fields: [
      { key: 'title', label: 'Titel', type: 'text', required: true },
      { key: 'text', label: 'Text', type: 'textarea' },
      { key: 'tags', label: 'Schlagwörter', type: 'text' }
    ],
    columns: ['title', 'tags']
  });
}
function renderTasks(container) {
  renderCrud(container, {
    getItems: () => S.collections.tasks, newLabel: 'Aufgabe neu',
    fields: [
      { key: 'title', label: 'Titel', type: 'text', required: true },
      { key: 'dueDate', label: 'Fällig am', type: 'date' },
      { key: 'priority', label: 'Priorität', type: 'select', options: ['normal', 'hoch', 'niedrig'] },
      { key: 'done', label: 'Erledigt', type: 'checkbox' },
      { key: 'notes', label: 'Notizen', type: 'textarea' }
    ],
    columns: ['title', 'dueDate', 'priority', 'done'],
    defaultValues: () => ({ priority: 'normal', done: false }),
    sortFn: (a, b) => (a.done === b.done
      ? String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'))
      : (a.done ? 1 : -1)),
    formatCell: (item, field) => {
      if (field.key === 'title') {
        const overdue = !item.done && item.dueDate && item.dueDate < todayISO();
        return esc(item.title || '') + (overdue ? ' <span class="badge warn">überfällig</span>' : '') +
          (item.done ? ' <span class="badge info">erledigt</span>' : '');
      }
      return null;
    },
    rowActions: [{
      label: 'Abhaken', title: 'Als erledigt / offen markieren',
      onClick: (item, rerender, btn) => { item.done = !item.done; save(statusOf(btn)); rerender(); }
    }]
  });
}
function renderFluffy(container) {
  container.innerHTML =
    '<p class="notice"><strong>Wichtig:</strong> Fluffy liest diese lokale Liste nicht automatisch mit. ' +
    'Hier sammelst du Anfragen und Ideen – sprich Fluffy dazu einfach in Muse an (dort kann die Liste dann gemeinsam durchgegangen werden).</p>' +
    '<div class="flu-list"></div>';
  renderCrud(container.querySelector('.flu-list'), {
    getItems: () => S.collections.fluffyRequests, newLabel: 'Anfrage neu',
    fields: [
      { key: 'title', label: 'Titel', type: 'text', required: true },
      { key: 'text', label: 'Text / Wunsch', type: 'textarea' },
      { key: 'status', label: 'Status', type: 'select', options: ['offen', 'erledigt'] },
      { key: 'createdAt', label: 'Erstellt am', type: 'date' }
    ],
    columns: ['title', 'status', 'createdAt'],
    defaultValues: () => ({ status: 'offen', createdAt: todayISO() }),
    sortFn: (a, b) => (a.status === b.status
      ? String(b.createdAt).localeCompare(String(a.createdAt))
      : (a.status === 'offen' ? -1 : 1))
  });
}
function renderWorkshop(container) {
  renderTabs(container, [
    { id: 'generator', label: 'Brief erstellen', render: box => {
      const holder = el('<div></div>');
      box.appendChild(holder);
      renderLetterGenerator(holder, () => LETTER_TEMPLATES.concat(
        S.collections.customTemplates.map(t => ({ area: t.area || 'Eigene Vorlagen', title: t.title, body: t.body || '' }))));
    } },
    { id: 'eigene', label: 'Eigene Vorlagen', render: box => {
      box.innerHTML = '<p class="hint-text">Eigene Vorlagen erscheinen im Reiter „Brief erstellen“ in ihrem Bereich. Platzhalter: {empfaenger}, {betreff}, {datum}, {name}, {zusatz}.</p><div class="werk-custom"></div>';
      renderCrud(box.querySelector('.werk-custom'), {
        getItems: () => S.collections.customTemplates, newLabel: 'Eigene Vorlage neu',
        fields: [
          { key: 'title', label: 'Titel', type: 'text', required: true },
          { key: 'area', label: 'Bereich', type: 'text', placeholder: 'Eigene Vorlagen' },
          { key: 'body', label: 'Textbaustein', type: 'textarea' }
        ],
        columns: ['title', 'area'],
        defaultValues: () => ({ area: 'Eigene Vorlagen' })
      });
    } }
  ]);
}
function renderWork(container) {
  renderTabs(container, [
    { id: 'schreiben', label: 'Schreiben an Arbeitgeber', render: box => {
      const holder = el('<div></div>');
      box.appendChild(holder);
      renderLetterGenerator(holder, () => WORK_TEMPLATES);
    } },
    { id: 'urlaub', label: 'Urlaubskonto', render: box => {
      box.innerHTML = '<div class="arb-head"></div><div class="arb-leave"></div>';
      function renderHead() {
        const year = todayISO().slice(0, 4);
        const entry = S.collections.workLeave.find(w => String(w.year) === year);
        box.querySelector('.arb-head').innerHTML = entry
          ? '<div class="kpi-grid">' + kpi('Resturlaub ' + year,
              (parseNum(entry.daysTotal) - parseNum(entry.daysTaken)).toLocaleString('de-DE') + ' Tage',
              parseNum(entry.daysTaken) + ' von ' + parseNum(entry.daysTotal) + ' Tagen genommen') + '</div>'
          : '<p class="hint-text">Für ' + year + ' ist noch kein Urlaubskonto eingetragen.</p>';
      }
      renderHead();
      renderCrud(box.querySelector('.arb-leave'), {
        getItems: () => S.collections.workLeave, newLabel: 'Urlaubsjahr neu',
        fields: [
          { key: 'year', label: 'Jahr', type: 'number', step: '1', required: true },
          { key: 'daysTotal', label: 'Urlaubstage gesamt', type: 'number', step: '0.5', required: true },
          { key: 'daysTaken', label: 'Davon genommen', type: 'number', step: '0.5' },
          { key: 'note', label: 'Notiz', type: 'textarea' }
        ],
        columns: ['year', 'daysTotal', 'daysTaken'],
        defaultValues: () => ({ year: Number(todayISO().slice(0, 4)), daysTaken: 0 }),
        sortFn: (a, b) => parseNum(b.year) - parseNum(a.year),
        afterSave: renderHead, afterDelete: renderHead
      });
    } }
  ]);
}

/* ============================================================
   THWH – THW Helfer (persönliche Hilfe, kein offizielles System)
   ============================================================ */
const PREDEFINED_CHECKLISTS = [
  { title: 'Packliste Einsatz / Dienst', items: ['Einsatzkleidung komplett', 'Helm und Handschuhe', 'Sicherheitsschuhe', 'Taschenlampe + Ersatzbatterien', 'Wasserflasche', 'Verpflegung / Snack', 'Handy + Powerbank', 'Ausweis / THW-Ausweis', 'Wetterfeste Jacke', 'Wechselkleidung'] },
  { title: 'Alarm-Checkliste', items: ['Alarmierung gelesen und verstanden', 'Rückmeldung gegeben', 'Einsatzkleidung angezogen', 'Ausrüstung gegriffen (Packliste)', 'Schlüssel / Zugang geklärt', 'Anfahrt zum Ortsverband', 'Beim Gruppenführer gemeldet'] },
  { title: 'Nachbereitung nach Dienst/Einsatz', items: ['Ausrüstung gereinigt und geprüft', 'Defekte gemeldet / notiert', 'Kleidung gewaschen / getrocknet', 'Logbuch-Eintrag geschrieben', 'Stunden eingetragen', 'Verbrauchsmaterial aufgefüllt', 'Wichtiges fürs nächste Mal notiert'] }
];
const LEARNING_CARDS = [
  { q: 'Was bedeutet „OV“ beim THW?', a: 'Ortsverband – die örtliche Einheit des THW.' },
  { q: 'Was ist ein „Zugtrupp“?', a: 'Der Zugtrupp führt den Technischen Zug und hält Verbindung zur Einsatzleitung.' },
  { q: 'Wofür steht „GA“?', a: 'Grundausbildung – die Basisausbildung für alle Helferinnen und Helfer.' },
  { q: 'Was ist die „Bergungsgruppe“?', a: 'Die Bergungsgruppe rettet Menschen und Tiere und sichert Sachwerte; Kern des Technischen Zugs.' },
  { q: 'Was bedeutet „EAL“?', a: 'Einsatzabschnittsleitung – führt einen Einsatzabschnitt vor Ort.' },
  { q: 'Was ist ein „Bereitstellungsraum“?', a: 'Ein festgelegter Platz, an dem Kräfte und Fahrzeuge gesammelt bereitstehen.' },
  { q: 'Wofür steht „FüKom“?', a: 'Führung und Kommunikation – Fachgruppe für Führungsunterstützung und Fernmeldewesen.' },
  { q: 'Was ist die „THW-Jugend“?', a: 'Die Jugendorganisation des THW für Kinder und Jugendliche, mit Diensten, Ausbildung und Freizeit.' }
];
function renderThwHelper(container) {
  container.innerHTML = '<p class="notice">Persönliche Hilfe für deinen THW-Alltag – <strong>kein offizielles THW-System</strong>. Verbindlich sind immer die Angaben deines Ortsverbands.</p><div class="thwh-tabs"></div>';
  renderTabs(container.querySelector('.thwh-tabs'), [
    { id: 'qual', label: 'Qualifikationen', render: box => {
      renderCrud(box, {
        getItems: () => S.collections.thwQualifications, newLabel: 'Qualifikation neu',
        fields: [
          { key: 'name', label: 'Name', type: 'text', required: true },
          { key: 'issuedDate', label: 'Ausgestellt am', type: 'date' },
          { key: 'validUntil', label: 'Gültig bis', type: 'date' },
          { key: 'issuer', label: 'Aussteller', type: 'text' }
        ],
        columns: ['name', 'issuedDate', 'validUntil', 'issuer'],
        formatCell: (item, field) => {
          if (field.key === 'validUntil' && item.validUntil) {
            const days = daysBetweenISO(todayISO(), String(item.validUntil).slice(0, 10));
            return esc(fmtDate(item.validUntil)) + (days < 0 ? ' <span class="badge warn">abgelaufen</span>' : days <= 60 ? ' <span class="badge info">läuft bald ab</span>' : '');
          }
          return null;
        }
      });
    } },
    { id: 'ausr', label: 'Ausrüstung', render: box => {
      renderCrud(box, {
        getItems: () => S.collections.thwEquipment, newLabel: 'Ausrüstung neu',
        fields: [
          { key: 'name', label: 'Name', type: 'text', required: true },
          { key: 'location', label: 'Ort', type: 'text' },
          { key: 'condition', label: 'Zustand', type: 'text' },
          { key: 'checkedDate', label: 'Zuletzt geprüft', type: 'date' }
        ],
        columns: ['name', 'location', 'condition', 'checkedDate']
      });
    } },
    { id: 'log', label: 'Logbuch', render: box => {
      renderCrud(box, {
        getItems: () => S.collections.thwLogbook, newLabel: 'Logbuch-Eintrag neu',
        headerHtml: () => {
          const hours = S.collections.thwLogbook.reduce((s, i) => s + parseNum(i.hours), 0);
          const yearHours = S.collections.thwLogbook
            .filter(i => String(i.date || '').slice(0, 4) === todayISO().slice(0, 4))
            .reduce((s, i) => s + parseNum(i.hours), 0);
          return '<div class="kpi-grid">' + kpi('Stunden gesamt', hours.toLocaleString('de-DE') + ' Std.', '') +
            kpi('Stunden ' + todayISO().slice(0, 4), yearHours.toLocaleString('de-DE') + ' Std.', '') + '</div>';
        },
        fields: [
          { key: 'date', label: 'Datum', type: 'date', required: true },
          { key: 'activity', label: 'Tätigkeit / Dienst', type: 'text', required: true },
          { key: 'hours', label: 'Stunden', type: 'number', step: '0.25' },
          { key: 'note', label: 'Notiz', type: 'textarea' }
        ],
        columns: ['date', 'activity', 'hours'],
        defaultValues: () => ({ date: todayISO() }),
        sortFn: (a, b) => String(b.date).localeCompare(String(a.date))
      });
    } },
    { id: 'check', label: 'Checklisten', render: box => renderChecklists(box) },
    { id: 'kosten', label: 'Kosten / Freistellung', render: box => {
      renderCrud(box, {
        getItems: () => S.collections.thwCosts, newLabel: 'Eintrag neu',
        fields: [
          { key: 'date', label: 'Datum', type: 'date', required: true },
          { key: 'label', label: 'Bezeichnung', type: 'text', required: true },
          { key: 'amount', label: 'Betrag (€)', type: 'number', step: '0.01', money: true },
          { key: 'status', label: 'Status', type: 'select', options: ['offen', 'eingereicht', 'erstattet', 'Freistellung beantragt', 'Freistellung genehmigt'] }
        ],
        columns: ['date', 'label', 'amount', 'status'],
        defaultValues: () => ({ date: todayISO(), status: 'offen' }),
        sortFn: (a, b) => String(b.date).localeCompare(String(a.date))
      });
    } },
    { id: 'notfall', label: 'Notfallkarte', render: box => {
      if (!S.settings.emergency) S.settings.emergency = { name: S.settings.userName || '', contact: '', phone: '', notes: '' };
      const em = S.settings.emergency;
      box.innerHTML =
        '<div class="form-grid">' +
        '<div class="field"><label>Name</label><input type="text" class="em-name" value="' + esc(em.name) + '"></div>' +
        '<div class="field"><label>Notfallkontakt (Name)</label><input type="text" class="em-contact" value="' + esc(em.contact) + '"></div>' +
        '<div class="field"><label>Notfallkontakt (Telefon)</label><input type="text" class="em-phone" value="' + esc(em.phone) + '"></div>' +
        '</div><label>Wichtige Hinweise (z. B. Allergien, Medikamente)</label>' +
        '<textarea class="em-notes">' + esc(em.notes) + '</textarea>' +
        '<div class="form-actions"><button type="button" class="btn primary em-save">Speichern</button>' +
        '<button type="button" class="btn em-print">Notfallkarte drucken</button></div>' +
        '<p class="hint-text">Die Angaben bleiben lokal auf diesem Rechner.</p>';
      function read() {
        em.name = box.querySelector('.em-name').value.trim();
        em.contact = box.querySelector('.em-contact').value.trim();
        em.phone = box.querySelector('.em-phone').value.trim();
        em.notes = box.querySelector('.em-notes').value.trim();
      }
      box.querySelector('.em-save').addEventListener('click', ev => { read(); save(statusOf(ev.currentTarget)); setStatus(ev.currentTarget, 'Notfallkarte gespeichert.'); });
      box.querySelector('.em-print').addEventListener('click', () => {
        read(); save(statusOf(box));
        printHtml('<h1>Notfallkarte</h1><p>Name: ' + esc(em.name) + '</p>' +
          '<p>Notfallkontakt: ' + esc(em.contact) + (em.phone ? ' · ' + esc(em.phone) : '') + '</p>' +
          '<p>Hinweise: ' + esc(em.notes || '–') + '</p>');
      });
    } },
    { id: 'lernen', label: 'Lernkarten / Glossar', render: box => {
      let idx = 0, showAnswer = false;
      box.innerHTML = '<div class="panel white learn-card"></div>' +
        '<div class="form-actions"><button type="button" class="btn learn-prev">Zurück</button>' +
        '<button type="button" class="btn primary learn-flip">Antwort zeigen</button>' +
        '<button type="button" class="btn learn-next">Weiter</button>' +
        '<span class="hint-text learn-pos"></span></div>';
      function draw() {
        const card = LEARNING_CARDS[idx];
        box.querySelector('.learn-card').innerHTML = '<h3>' + esc(card.q) + '</h3>' +
          (showAnswer ? '<p>' + esc(card.a) + '</p>' : '<p class="hint-text">Erst selbst überlegen, dann Antwort zeigen.</p>');
        box.querySelector('.learn-pos').textContent = 'Karte ' + (idx + 1) + ' von ' + LEARNING_CARDS.length;
        box.querySelector('.learn-flip').textContent = showAnswer ? 'Antwort verbergen' : 'Antwort zeigen';
      }
      box.querySelector('.learn-prev').addEventListener('click', () => { idx = (idx - 1 + LEARNING_CARDS.length) % LEARNING_CARDS.length; showAnswer = false; draw(); });
      box.querySelector('.learn-next').addEventListener('click', () => { idx = (idx + 1) % LEARNING_CARDS.length; showAnswer = false; draw(); });
      box.querySelector('.learn-flip').addEventListener('click', () => { showAnswer = !showAnswer; draw(); });
      draw();
    } }
  ]);
}
function renderChecklists(box) {
  box.innerHTML =
    '<div class="toolbar"><span>Vordefinierte Checklisten anlegen:</span>' +
    PREDEFINED_CHECKLISTS.map((c, i) => '<button type="button" class="btn small" data-pre="' + i + '">' + esc(c.title) + '</button>').join('') +
    '</div><div class="check-list"></div><div class="check-detail"></div>';
  let selectedId = null;
  function drawList() {
    const listBox = box.querySelector('.check-list');
    const lists = S.collections.thwChecklists;
    listBox.innerHTML = lists.length
      ? '<table class="list"><thead><tr><th>Checkliste</th><th>Fortschritt</th><th>Aktionen</th></tr></thead><tbody>' +
        lists.map(c => {
          const items = Array.isArray(c.items) ? c.items : [];
          const done = items.filter(i => i.checked).length;
          return '<tr><td>' + esc(c.title) + '</td><td>' + done + ' / ' + items.length + ' erledigt</td>' +
            '<td class="row-actions"><button type="button" class="btn small" data-open-check="' + esc(c.id) + '">Öffnen / Abhaken</button>' +
            '<button type="button" class="btn small danger" data-del-check="' + esc(c.id) + '">Löschen</button></td></tr>';
        }).join('') + '</tbody></table>'
      : '<div class="empty-note">Noch keine Checklisten. Oben eine vordefinierte anlegen oder unten eine eigene.</div>';
    on(listBox, '[data-open-check]', 'click', ev => { selectedId = ev.currentTarget.dataset.openCheck; drawDetail(); });
    on(listBox, '[data-del-check]', 'click', ev => {
      if (!confirm('Checkliste wirklich löschen?')) return;
      const arr = S.collections.thwChecklists;
      const i = arr.findIndex(c => c.id === ev.currentTarget.dataset.delCheck);
      if (i >= 0) arr.splice(i, 1);
      if (selectedId === ev.currentTarget.dataset.delCheck) selectedId = null;
      save(statusOf(box)); drawList(); drawDetail();
    });
  }
  function drawDetail() {
    const detail = box.querySelector('.check-detail');
    const list = S.collections.thwChecklists.find(c => c.id === selectedId);
    if (!list) {
      detail.innerHTML = '<h4>Eigene Checkliste</h4><div class="form-grid">' +
        '<div class="field"><label>Titel</label><input type="text" class="check-new-title"></div></div>' +
        '<label>Punkte (ein Punkt pro Zeile)</label><textarea class="check-new-items"></textarea>' +
        '<div class="form-actions"><button type="button" class="btn primary check-create">Checkliste anlegen</button></div>';
      detail.querySelector('.check-create').addEventListener('click', ev => {
        const title = detail.querySelector('.check-new-title').value.trim();
        const items = detail.querySelector('.check-new-items').value.split('\n').map(s => s.trim()).filter(Boolean)
          .map(text => ({ text, checked: false }));
        if (!title || !items.length) { setStatus(ev.currentTarget, 'Bitte Titel und mindestens einen Punkt eintragen.'); return; }
        const created = { id: uid(), title, items };
        S.collections.thwChecklists.push(created);
        selectedId = created.id;
        save(statusOf(box)); drawList(); drawDetail();
      });
      return;
    }
    if (!Array.isArray(list.items)) list.items = [];
    detail.innerHTML = '<h4>' + esc(list.title) + '</h4>' +
      list.items.map((item, i) =>
        '<div class="check-item"><input type="checkbox" data-check-item="' + i + '"' + (item.checked ? ' checked' : '') + ' id="ci-' + i + '">' +
        '<label for="ci-' + i + '" style="margin:0;font-weight:normal" class="' + (item.checked ? 'done-text' : '') + '">' + esc(item.text) + '</label></div>').join('') +
      '<div class="toolbar"><input type="text" class="check-add-text" placeholder="Neuer Punkt">' +
      '<button type="button" class="btn small check-add">Punkt hinzufügen</button>' +
      '<button type="button" class="btn small check-reset">Alle Haken zurücksetzen</button>' +
      '<button type="button" class="btn small check-close">Schließen</button></div>';
    on(detail, '[data-check-item]', 'change', ev => {
      list.items[Number(ev.currentTarget.dataset.checkItem)].checked = ev.currentTarget.checked;
      save(statusOf(box)); drawList(); drawDetail();
    });
    detail.querySelector('.check-add').addEventListener('click', () => {
      const text = detail.querySelector('.check-add-text').value.trim();
      if (!text) return;
      list.items.push({ text, checked: false });
      save(statusOf(box)); drawList(); drawDetail();
    });
    detail.querySelector('.check-reset').addEventListener('click', () => {
      list.items.forEach(i => { i.checked = false; });
      save(statusOf(box)); drawList(); drawDetail();
    });
    detail.querySelector('.check-close').addEventListener('click', () => { selectedId = null; drawDetail(); });
  }
  on(box, '[data-pre]', 'click', ev => {
    const tpl = PREDEFINED_CHECKLISTS[Number(ev.currentTarget.dataset.pre)];
    const created = { id: uid(), title: tpl.title, items: tpl.items.map(text => ({ text, checked: false })) };
    S.collections.thwChecklists.push(created);
    selectedId = created.id;
    save(statusOf(box)); setStatus(box, 'Checkliste angelegt: ' + tpl.title);
    drawList(); drawDetail();
  });
  drawList(); drawDetail();
}

/* ============================================================
   THWJ – THW Jugend (keine Personendaten Minderjähriger)
   ============================================================ */
function renderThwYouth(container) {
  container.innerHTML = '<p class="notice">Bitte hier <strong>keine Personendaten Minderjähriger</strong> speichern – nur Dienstplanung, Ideen und Team-Aufgaben.</p><div class="thwj-tabs"></div>';
  renderTabs(container.querySelector('.thwj-tabs'), [
    { id: 'dienste', label: 'Dienste / Jahresplan', render: box => {
      box.innerHTML = '<div class="toolbar"><button type="button" class="btn thwj-exercise">Einsatzübung als Dienst anlegen (Vorlage)</button></div><div class="thwj-plans"></div>';
      const crud = renderCrud(box.querySelector('.thwj-plans'), {
        getItems: () => S.collections.youthPlans, newLabel: 'Dienst neu',
        fields: [
          { key: 'date', label: 'Datum', type: 'date', required: true },
          { key: 'title', label: 'Titel', type: 'text', required: true },
          { key: 'topic', label: 'Thema / Ablauf', type: 'textarea' },
          { key: 'material', label: 'Material', type: 'textarea' },
          { key: 'safety', label: 'Sicherheit', type: 'textarea' },
          { key: 'planB', label: 'Plan B (Wetter usw.)', type: 'textarea' },
          { key: 'status', label: 'Status', type: 'select', options: ['geplant', 'vorbereitet', 'durchgeführt', 'abgesagt'] }
        ],
        columns: ['date', 'title', 'status'],
        defaultValues: () => ({ date: todayISO(), status: 'geplant' }),
        sortFn: (a, b) => String(a.date).localeCompare(String(b.date))
      });
      box.querySelector('.thwj-exercise').addEventListener('click', ev => {
        S.collections.youthPlans.push({
          id: uid(), date: todayISO(), title: 'Einsatzübung (Vorlage)', status: 'geplant',
          topic: 'Szenario: ____________\nAblauf: Alarmierung → Anfahrt → Lageerkundung → Aufgaben verteilen → Übung → Nachbesprechung',
          material: 'Funkgeräte, Erste-Hilfe-Material, Markierungsmaterial, Verpflegung, Wasser',
          safety: 'Sicherheitsbelehrung vorher, Aufsichtspersonen festlegen, Abbruchkriterium benennen, Wetter prüfen',
          planB: 'Bei schlechtem Wetter: Theorie-Einheit im OV / verkürzte Übung unter Dach'
        });
        save(statusOf(ev.currentTarget));
        setStatus(ev.currentTarget, 'Einsatzübung-Vorlage angelegt – bitte Datum und Szenario anpassen.');
        crud.rerender();
      });
    } },
    { id: 'ideen', label: 'Ideenbank', render: box => {
      let categoryFilter = '';
      renderCrud(box, {
        getItems: () => S.collections.youthIdeas, newLabel: 'Idee neu',
        fields: [
          { key: 'title', label: 'Titel', type: 'text', required: true },
          { key: 'category', label: 'Kategorie', type: 'select', options: ['Ausbildung', 'Spiel & Spaß', 'Ausflug', 'Projekt', 'Sonstiges'] },
          { key: 'ageGroup', label: 'Altersgruppe', type: 'text', placeholder: 'z. B. 10–12 oder 13–16' },
          { key: 'description', label: 'Beschreibung', type: 'textarea' },
          { key: 'status', label: 'Status', type: 'select', options: ['Idee', 'geplant', 'umgesetzt', 'verworfen'] }
        ],
        columns: ['title', 'category', 'ageGroup', 'status'],
        defaultValues: () => ({ category: 'Ausbildung', status: 'Idee' }),
        extraFilter: item => !categoryFilter || item.category === categoryFilter,
        toolbarExtra: (slot, rerender) => {
          slot.innerHTML = '<select class="thwj-cat" aria-label="Kategorie filtern"><option value="">Alle Kategorien</option>' +
            ['Ausbildung', 'Spiel & Spaß', 'Ausflug', 'Projekt', 'Sonstiges']
              .map(c => '<option' + (c === categoryFilter ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>';
          slot.querySelector('.thwj-cat').addEventListener('change', ev => { categoryFilter = ev.target.value; rerender(); });
        }
      });
    } },
    { id: 'events', label: 'Veranstaltungen', render: box => {
      renderCrud(box, {
        getItems: () => S.collections.youthEvents, newLabel: 'Veranstaltung neu',
        fields: [
          { key: 'date', label: 'Datum', type: 'date', required: true },
          { key: 'title', label: 'Titel', type: 'text', required: true },
          { key: 'location', label: 'Ort / Treffpunkt', type: 'text' },
          { key: 'notes', label: 'Notizen', type: 'textarea' }
        ],
        columns: ['date', 'title', 'location'],
        defaultValues: () => ({ date: todayISO() }),
        sortFn: (a, b) => String(a.date).localeCompare(String(b.date)),
        rowActions: [
          { label: 'Elterninfo drucken', onClick: item => printText('Elterninfo: ' + item.title, parentInfoText(item)) },
          { label: 'Elterninfo kopieren', onClick: (item, rerender, btn) => copyText(parentInfoText(item), btn) }
        ]
      });
      function parentInfoText(item) {
        return 'Liebe Eltern,\n\nam ' + fmtDate(item.date) + ' findet unsere Veranstaltung „' + (item.title || '') + '“ statt.' +
          (item.location ? '\nTreffpunkt / Ort: ' + item.location : '') +
          (item.notes ? '\n\n' + item.notes : '') +
          '\n\nBitte geben Sie Ihrem Kind wetterfeste Kleidung und etwas zu trinken mit. Bei Fragen melden Sie sich gern bei uns.\n\nViele Grüße\nTHW-Jugend-Team';
      }
    } },
    { id: 'team', label: 'Team-Aufgaben', render: box => {
      renderCrud(box, {
        getItems: () => S.collections.youthTasks, newLabel: 'Team-Aufgabe neu',
        fields: [
          { key: 'title', label: 'Titel', type: 'text', required: true },
          { key: 'assignee', label: 'Zuständig (Betreuer-Team)', type: 'text' },
          { key: 'dueDate', label: 'Fällig am', type: 'date' },
          { key: 'done', label: 'Erledigt', type: 'checkbox' }
        ],
        columns: ['title', 'assignee', 'dueDate', 'done'],
        defaultValues: () => ({ done: false }),
        sortFn: (a, b) => (a.done === b.done
          ? String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) : (a.done ? 1 : -1)),
        rowActions: [{ label: 'Abhaken', onClick: (item, rerender, btn) => { item.done = !item.done; save(statusOf(btn)); rerender(); } }]
      });
    } },
    { id: 'import', label: 'Google-Tabelle & CSV-Import', render: box => {
      const sheetsUrl = (S.settings.sheetsUrl || '').trim();
      box.innerHTML =
        '<h3>Google-Tabelle (THW Jugend)</h3>' +
        (sheetsUrl
          ? '<div class="copy-row"><span class="copy-value">' + esc(sheetsUrl) + '</span>' +
            '<button type="button" class="btn small thwj-copy-sheets">Link kopieren</button></div>' +
            '<p class="hint-text">Ehrlich gesagt: Aus der App heraus darf nur die Update-Seite (GitHub) direkt geöffnet werden. Den Tabellen-Link bitte kopieren und im Browser einfügen.</p>'
          : '<p class="hint-text">Noch kein Link hinterlegt. In den Einstellungen (EIN) unter „Google-Sheets-Link“ eintragen.</p>') +
        '<h3>CSV-Import (Eingang)</h3>' +
        '<p class="hint-text">CSV-Datei aus der Tabelle exportieren und hier einlesen. Die Zeilen landen im Eingang und können einzeln als Dienst oder Idee übernommen werden. Bitte keine Personendaten Minderjähriger importieren.</p>' +
        '<div class="toolbar"><input type="file" class="thwj-csv" accept=".csv,text/csv,text/plain"></div>' +
        '<div class="thwj-inbox"></div>';
      const copyBtn = box.querySelector('.thwj-copy-sheets');
      if (copyBtn) copyBtn.addEventListener('click', ev => copyText(sheetsUrl, ev.currentTarget));
      function drawInbox() {
        const inbox = box.querySelector('.thwj-inbox');
        const rows = S.collections.youthInbox;
        inbox.innerHTML = rows.length
          ? '<table class="list"><thead><tr><th>Zeile</th><th>Aktionen</th></tr></thead><tbody>' +
            rows.map((row, i) => '<tr><td>' + esc(row.text || (row.cells || []).join(' | ')) + '</td>' +
              '<td class="row-actions"><button type="button" class="btn small" data-as-plan="' + i + '">Als Dienst</button>' +
              '<button type="button" class="btn small" data-as-idea="' + i + '">Als Idee</button>' +
              '<button type="button" class="btn small danger" data-del-row="' + i + '">Löschen</button></td></tr>').join('') +
            '</tbody></table>'
          : '<div class="empty-note">Eingang leer.</div>';
        function take(i, kind) {
          const row = rows[i];
          if (!row) return;
          const cells = row.cells || [row.text || ''];
          const title = cells.find(c => /\d{4}-\d{2}-\d{2}/.test(c)) ? (cells[1] || cells[0]) : cells[0];
          const dateCell = cells.find(c => /^\d{4}-\d{2}-\d{2}$/.test(String(c).trim()));
          if (kind === 'plan') {
            S.collections.youthPlans.push({ id: uid(), date: dateCell || todayISO(), title: title || 'Dienst aus CSV', topic: cells.join(' | '), material: '', safety: '', planB: '', status: 'geplant' });
          } else {
            S.collections.youthIdeas.push({ id: uid(), title: title || 'Idee aus CSV', category: 'Sonstiges', ageGroup: '', description: cells.join(' | '), status: 'Idee' });
          }
          rows.splice(i, 1);
          save(statusOf(box));
          setStatus(box, kind === 'plan' ? 'Als Dienst übernommen.' : 'Als Idee übernommen.');
          drawInbox();
        }
        on(inbox, '[data-as-plan]', 'click', ev => take(Number(ev.currentTarget.dataset.asPlan), 'plan'));
        on(inbox, '[data-as-idea]', 'click', ev => take(Number(ev.currentTarget.dataset.asIdea), 'idea'));
        on(inbox, '[data-del-row]', 'click', ev => {
          rows.splice(Number(ev.currentTarget.dataset.delRow), 1);
          save(statusOf(box)); drawInbox();
        });
      }
      drawInbox();
      box.querySelector('.thwj-csv').addEventListener('change', async ev => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          let rows = null;
          try { rows = L.csvParse(text); } catch (e) { rows = null; }
          if (!Array.isArray(rows)) rows = text.split(/\r?\n/).filter(Boolean).map(l => l.split(/[;,]/));
          // Kopfzeile überspringen, wenn sie wie eine Überschrift aussieht
          const normalized = rows.map(r => {
            const cells = Array.isArray(r) ? r.map(c => String(c == null ? '' : c).trim())
              : Object.values(r || {}).map(c => String(c == null ? '' : c).trim());
            return { id: uid(), cells, text: cells.join(' | ') };
          }).filter(r => r.text.replace(/[|\s]/g, ''));
          // WLogic.csvParse liefert Objekte und hat die Kopfzeile bereits
          // verbraucht; nur beim Array-Fallback eine Kopfzeile überspringen.
          const fromObjects = rows.length && rows[0] && !Array.isArray(rows[0]) && typeof rows[0] === 'object';
          if (!fromObjects && normalized.length && /datum|titel|thema|name/i.test(normalized[0].text) && !/\d{4}-\d{2}-\d{2}/.test(normalized[0].text)) {
            normalized.shift();
          }
          S.collections.youthInbox.push(...normalized);
          save(statusOf(box));
          setStatus(box, normalized.length + ' Zeile(n) in den Eingang übernommen.');
          drawInbox();
        } catch (e) { setStatus(box, 'CSV konnte nicht gelesen werden.'); }
        ev.target.value = '';
      });
    } }
  ]);
}

/* ============================================================
   EIN – Einstellungen
   ============================================================ */
let lastUpdateUrl = 'https://github.com/worell79/waechteros';
function renderSettings(container) {
  const st = S.settings;
  container.innerHTML =
    '<h3>Allgemein</h3><div class="form-grid">' +
      '<div class="field"><label>Name</label><input type="text" class="ein-name" value="' + esc(st.userName || '') + '"></div>' +
      '<div class="field"><label>Ansicht</label><select class="ein-theme">' +
        '<option value="classic"' + (st.theme !== 'modern' ? ' selected' : '') + '>Klassisch (Windows 98/2000)</option>' +
        '<option value="modern"' + (st.theme === 'modern' ? ' selected' : '') + '>Modern (hell, abgerundet)</option>' +
      '</select></div>' +
      '<div class="field checkbox"><label><input type="checkbox" class="ein-fs-start"' + (st.fullscreenStart ? ' checked' : '') + '> Vollbild beim Start</label></div>' +
    '</div>' +
    '<div class="form-actions"><button type="button" class="btn primary ein-save">Einstellungen speichern</button>' +
    '<button type="button" class="btn ein-fs-now">Vollbild jetzt umschalten</button></div>' +

    '<h3>Daten &amp; Sicherung</h3>' +
    '<p>Datenordner: <strong class="ein-datapath">wird geladen …</strong></p>' +
    '<p class="hint-text">Backup-Hinweis: Regelmäßig exportieren und die JSON-Datei an einem sicheren Ort aufbewahren (z. B. USB-Stick). Beim Import wird der aktuelle Stand ersetzt – vorher am besten exportieren.</p>' +
    '<div class="form-actions"><button type="button" class="btn ein-export">Export (JSON)</button>' +
    '<button type="button" class="btn ein-import">Import (JSON)</button></div>' +

    '<h3>THW Jugend – Google-Tabelle</h3>' +
    '<div class="field"><label>Google-Sheets-Link</label><input type="text" class="ein-sheets" value="' + esc(st.sheetsUrl || '') + '" placeholder="https://docs.google.com/spreadsheets/…"></div>' +
    '<p class="hint-text">Der Link wird nur lokal gespeichert und im Modul THW Jugend zum Kopieren angezeigt.</p>' +

    '<h3>Updates</h3>' +
    '<p>Installierte Version: <strong class="ein-version">wird geladen …</strong></p>' +
    '<div class="field"><label>GitHub-Token (optional, nur lesend, nur lokal gespeichert)</label>' +
    '<input type="password" class="ein-token" value="' + esc(st.updateToken || '') + '" autocomplete="off" placeholder="Nur nötig, solange das Repo privat ist"></div>' +
    '<p class="hint-text">Das Token bleibt auf diesem Rechner und wird nur für die Update-Prüfung verwendet. Niemals weitergeben.</p>' +
    '<div class="form-actions"><button type="button" class="btn ein-update">Nach Updates suchen</button>' +
    '<button type="button" class="btn ein-repo">Link zum Repo / Update öffnen</button></div>' +
    '<p class="ein-update-result" role="status"></p>';

  bridge.getVersion().then(v => { container.querySelector('.ein-version').textContent = v || '0.1.0'; })
    .catch(() => { container.querySelector('.ein-version').textContent = '0.1.0'; });
  bridge.getDataPath().then(p => { container.querySelector('.ein-datapath').textContent = p || '–'; })
    .catch(() => { container.querySelector('.ein-datapath').textContent = '–'; });

  function readForm() {
    st.userName = container.querySelector('.ein-name').value.trim() || 'Sebastian Kurwächter';
    st.theme = container.querySelector('.ein-theme').value;
    st.fullscreenStart = container.querySelector('.ein-fs-start').checked;
    st.sheetsUrl = container.querySelector('.ein-sheets').value.trim();
    st.updateToken = container.querySelector('.ein-token').value.trim();
  }
  container.querySelector('.ein-theme').addEventListener('change', ev => {
    st.theme = ev.target.value; applyTheme(); save(statusOf(container));
    setStatus(container, 'Ansicht umgestellt: ' + (st.theme === 'modern' ? 'Modern' : 'Klassisch') + '. Anordnung und Beschriftungen bleiben gleich.');
  });
  container.querySelector('.ein-save').addEventListener('click', ev => {
    readForm(); applyTheme(); updateClock(); save(statusOf(ev.currentTarget));
    setStatus(ev.currentTarget, 'Einstellungen gespeichert.');
  });
  container.querySelector('.ein-fs-now').addEventListener('click', async ev => {
    try {
      const isFs = await bridge.toggleFullscreen();
      setStatus(ev.currentTarget, isFs ? 'Vollbild an.' : 'Vollbild aus.');
    } catch (e) { setStatus(ev.currentTarget, 'Vollbild konnte nicht umgeschaltet werden.'); }
  });
  container.querySelector('.ein-export').addEventListener('click', async ev => {
    readForm();
    try { await bridge.exportState(S); setStatus(ev.currentTarget, 'Export erstellt.'); }
    catch (e) { setStatus(ev.currentTarget, 'Export abgebrochen oder fehlgeschlagen.'); }
  });
  container.querySelector('.ein-import').addEventListener('click', async ev => {
    if (!confirm('Import ersetzt alle aktuellen Daten. Vorher exportiert? Trotzdem fortfahren?')) return;
    try {
      const imported = await bridge.importState();
      if (!imported) { setStatus(ev.currentTarget, 'Import abgebrochen.'); return; }
      S = normalizeState(imported);
      applyTheme(); updateClock(); renderHints();
      await bridge.saveState(S);
      setStatus(ev.currentTarget, 'Import abgeschlossen. Bitte offene Fenster schließen und neu öffnen, damit alle Module den neuen Stand zeigen.');
      renderSettings(container);
    } catch (e) { setStatus(ev.currentTarget, 'Import fehlgeschlagen – Datei prüfen.'); }
  });
  container.querySelector('.ein-update').addEventListener('click', async ev => {
    readForm(); save(statusOf(container));
    const resultBox = container.querySelector('.ein-update-result');
    resultBox.textContent = 'Suche nach Updates …';
    try {
      const r = await bridge.checkUpdate(st.updateToken || '');
      if (r && r.url) lastUpdateUrl = r.url;
      if (r && r.ok) {
        resultBox.innerHTML = r.updateAvailable
          ? '<span class="ok-text">Update verfügbar: Version ' + esc(r.latestVersion || '') + '.</span> ' + esc(r.message || '')
          : '<span class="ok-text">Kein Update verfügbar.</span> ' + esc(r.message || '');
      } else {
        resultBox.innerHTML = '<span class="error-text">Update-Prüfung nicht möglich:</span> ' + esc((r && r.message) || 'Unbekannter Fehler.');
      }
    } catch (e) {
      resultBox.innerHTML = '<span class="error-text">Update-Prüfung fehlgeschlagen.</span>';
    }
  });
  container.querySelector('.ein-repo').addEventListener('click', async ev => {
    if (!lastUpdateUrl) {
      setStatus(ev.currentTarget, 'Bitte zuerst „Nach Updates suchen“ – dann ist der Link zum Repo/Update bekannt und kann geöffnet werden.');
      return;
    }
    try { await bridge.openExternal(lastUpdateUrl); }
    catch (e) { setStatus(ev.currentTarget, 'Link konnte nicht geöffnet werden.'); }
  });
}

/* ============================================================
   Modulverzeichnis (Code + Name) – Reihenfolge = Desktop
   ============================================================ */
const MODULES = [
  { code: 'FIN', name: 'Finanzplaner', render: renderFinance, width: 940, height: 640 },
  { code: 'FIX', name: 'Fixkosten & Abos', render: renderFixedCosts },
  { code: 'SPA', name: 'Sparziele', render: renderSavings },
  { code: 'AUTO', name: 'Auto-Cockpit', render: renderAuto },
  { code: 'DOK', name: 'Dokumente', render: renderDocuments, width: 980, height: 660 },
  { code: 'WERK', name: 'Dokumenten-Werkstatt', render: renderWorkshop, width: 920, height: 660 },
  { code: 'ARB', name: 'Arbeit & Arbeitgeber', render: renderWork, width: 920, height: 660 },
  { code: 'THWH', name: 'THW Helfer', render: renderThwHelper, width: 920, height: 640 },
  { code: 'THWJ', name: 'THW Jugend', render: renderThwYouth, width: 920, height: 640 },
  { code: 'INV', name: 'Inventar & Werkzeug', render: renderInventory },
  { code: 'WUN', name: 'Wunschliste', render: renderWishlist },
  { code: 'GEB', name: 'Geburtstage', render: renderBirthdays },
  { code: 'NOT', name: 'Notizen', render: renderNotes },
  { code: 'AUF', name: 'Aufgaben', render: renderTasks },
  { code: 'FLU', name: 'Fluffy fragen', render: renderFluffy },
  { code: 'EIN', name: 'Einstellungen', render: renderSettings }
];

/* ---------- Start ---------- */
async function init() {
  let loaded = null;
  try { loaded = await bridge.loadState(); } catch (e) { loaded = null; }
  S = normalizeState(loaded);
  applyTheme();
  renderDesktopIcons();
  renderHints();
  updateClock();
  setInterval(updateClock, 20000);
  setInterval(renderHints, 5 * 60 * 1000);

  document.getElementById('start-button').addEventListener('click', () => toggleStartMenu());
  document.getElementById('start-search').addEventListener('input', ev => renderStartList(ev.target.value));
  document.getElementById('start-settings').addEventListener('click', () => { toggleStartMenu(false); openModule('EIN'); });
  const toggleFs = async () => { try { await bridge.toggleFullscreen(); } catch (e) { /* still */ } };
  document.getElementById('start-fullscreen').addEventListener('click', () => { toggleStartMenu(false); toggleFs(); });
  document.getElementById('fullscreen-button').addEventListener('click', toggleFs);
  document.addEventListener('click', ev => {
    const menu = document.getElementById('start-menu');
    if (!menu.hidden && !menu.contains(ev.target) && ev.target.id !== 'start-button') toggleStartMenu(false);
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') toggleStartMenu(false);
  });
  document.getElementById('desktop').addEventListener('mousedown', ev => {
    if (ev.target.id === 'desktop' || ev.target.id === 'desktop-icons') {
      document.querySelectorAll('.desktop-icon.selected').forEach(b => b.classList.remove('selected'));
    }
  });

  if (S.settings.fullscreenStart) {
    try { await bridge.setFullscreen(true); } catch (e) { /* Vollbild ist optional */ }
  }
}
document.addEventListener('DOMContentLoaded', init);
