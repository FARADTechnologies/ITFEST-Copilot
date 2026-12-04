/* Recycling Collection Planner: dispatcher dashboard.
   Plain JavaScript, no build step, no external requests: everything comes from the
   FastAPI backend on the same origin (see backend/main.py). The planner itself lives
   in the backend; this file only collects inputs, calls the API and draws results.
   Icons: Lucide (https://lucide.dev, ISC license), inlined as SVG paths. */
'use strict';

const URGENT_PCT = 85;
const STORE_KEY = 'farad.collection-planner.v1';
const LOG_LIMIT = 400;

/* ---------------------------------------------------------------- icons -- */

const ICONS = {
  recycle: '<path d="M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.785 1.785 0 0 1-.004-1.784L7.196 9.5"/><path d="M11 19h8.203a1.83 1.83 0 0 0 1.556-.89 1.784 1.784 0 0 0 0-1.775l-1.226-2.12"/><path d="m14 16-3 3 3 3"/><path d="M8.293 13.596 7.196 9.5 3.1 10.598"/><path d="m9.344 5.811 1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.784 1.784 0 0 1 1.546.888l3.943 6.843"/><path d="m13.378 9.633 4.096 1.098 1.097-4.096"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  weight: '<circle cx="12" cy="5" r="3"/><path d="M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  alertCircle: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  flask: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
  siren: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  circleCheckFill: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  sparkle: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
};

function icon(name, cls = '') {
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* -------------------------------------------------------------- helpers -- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Numbers from the API arrive as JSON numbers; show integers without decimals. */
function fmt(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

const sum = (items, key) => items.reduce((acc, item) => acc + Number(item[key] || 0), 0);
const joinIds = (ids) => (ids && ids.length ? ids.join('+') : 'none');
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const hhmm = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Send what the dispatcher typed: numbers as numbers, anything else as text so
    the API can name the field that needs fixing. */
function toValue(raw) {
  if (typeof raw === 'number') return raw;
  const text = String(raw ?? '').trim().replace(',', '.');
  return /^[-+]?\d+(\.\d+)?$/.test(text) ? Number(text) : text;
}

let rowSeq = 0;
const rowKey = () => `r${Date.now().toString(36)}${(rowSeq++).toString(36)}`;

function siteRow(site) {
  return {
    k: rowKey(),
    id: String(site.id ?? ''),
    name: String(site.name ?? ''),
    material: String(site.material ?? ''),
    fill_pct: String(site.fill_pct ?? ''),
    load_kg: String(site.load_kg ?? ''),
    round_trip_min: String(site.round_trip_min ?? ''),
  };
}

function sitePayload(row) {
  return {
    id: row.id.trim(),
    name: row.name.trim(),
    material: row.material.trim(),
    fill_pct: toValue(row.fill_pct),
    load_kg: toValue(row.load_kg),
    round_trip_min: toValue(row.round_trip_min),
  };
}

function isUrgentText(fill) {
  const v = toValue(fill);
  return typeof v === 'number' && v >= URGENT_PCT && v <= 100;
}

/* ------------------------------------------------------------------ API -- */

async function api(path, body) {
  const options = body === undefined
    ? {}
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  let response;
  try {
    response = await fetch(path, options);
  } catch (err) {
    setConnection(false);
    return { ok: false, offline: true, status: 0, data: null };
  }
  setConnection(true);
  let data = null;
  try { data = await response.json(); } catch (err) { data = null; }
  return { ok: response.ok, offline: false, status: response.status, data };
}

function setConnection(online) {
  const el = $('#conn');
  if (!el) return;
  el.classList.toggle('is-online', online);
  el.classList.toggle('is-offline', !online);
  $('.conn-text', el).textContent = online ? 'Planner online' : 'Planner offline: start it with python run.py';
}

/* ------------------------------------------------------------ scenarios -- */

// The case guide's starting table; expectations apply only while the sites match it.
const CASE_SITES = [
  { id: 'A', fill_pct: 90, load_kg: 30, round_trip_min: 15 },
  { id: 'B', fill_pct: 95, load_kg: 20, round_trip_min: 20 },
  { id: 'C', fill_pct: 88, load_kg: 25, round_trip_min: 15 },
  { id: 'D', fill_pct: 60, load_kg: 10, round_trip_min: 10 },
];

/** Active and completed rows together must be the case guide's table (in any order). */
function sitesMatchCase(rows) {
  if (rows.length !== CASE_SITES.length) return false;
  const sorted = rows.map(sitePayload).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return CASE_SITES.every((c, i) => {
    const r = sorted[i];
    return r.id === c.id && r.fill_pct === c.fill_pct && r.load_kg === c.load_kg && r.round_trip_min === c.round_trip_min;
  });
}

const deferredOf = (v, id) => (v.deferred || []).find((d) => d.id === id);
const limitsOf = (items) => (items || []).map((x) => x.limit).sort();

const SINGLE_SCENARIOS = [
  {
    id: 'start', group: 'Starting data', label: 'Starting data',
    note: 'Sites from data/sites.json and limits from data/limits.json.',
    limits: null,
    checks: [{
      when: { kg: 50, min: 35, completed: [] },
      text: 'A+B: 2 urgent, 50 kg, 35 min; adding C exceeds both limits.',
      pass: (v) => sameList(v.runIds, ['A', 'B']) && v.urgent === 2 && v.weight === 50 && v.time === 35
        && sameList(limitsOf(deferredOf(v, 'C')?.exceeds_if_added), ['time', 'weight']),
    }],
  },
  {
    id: 'j1', group: 'Judges’ control runs', label: 'J1: 50 kg, 35 min',
    note: 'Control run 1 from the case guide.',
    limits: [50, 35],
    checks: [{
      when: { kg: 50, min: 35, completed: [] },
      text: 'A+B: 2 urgent, 50 kg, 35 min; adding C exceeds both limits.',
      pass: (v) => sameList(v.runIds, ['A', 'B']) && v.urgent === 2 && v.weight === 50 && v.time === 35
        && sameList(limitsOf(deferredOf(v, 'C')?.exceeds_if_added), ['time', 'weight']),
    }],
  },
  {
    id: 'j2', group: 'Judges’ control runs', label: 'J2: 50 kg, 30 min',
    note: 'Control run 2 from the case guide.',
    limits: [50, 30],
    checks: [{
      when: { kg: 50, min: 30, completed: [] },
      text: 'A+D: 1 urgent, 40 kg, 25 min; A+C exceeds the weight limit.',
      pass: (v) => sameList(v.runIds, ['A', 'D']) && v.urgent === 1 && v.weight === 40 && v.time === 25
        && sameList(deferredOf(v, 'C')?.blocking_limits || [], ['weight'])
        && sameList(deferredOf(v, 'C')?.blocking_check || [], ['A', 'C']),
    }],
  },
  {
    id: 'j3', group: 'Judges’ control runs', label: 'J3: time limit 9 min',
    note: 'Control run 3: no site fits in 9 minutes.',
    limits: [50, 9],
    checks: [{
      when: { kg: 50, min: 9, completed: [] },
      text: 'No feasible trip: totals 0, the previous plan is cleared.',
      pass: (v) => v.runIds.length === 0 && v.weight === 0 && v.time === 0 && !!v.reason,
    }],
  },
  {
    id: 'j4', group: 'Judges\u2019 control runs', label: 'J4: replanning after A is serviced',
    note: 'Control run 4. Apply the steps in order, or make the same changes by hand.',
    limits: [50, 35],
    steps: [
      { label: 'Mark A serviced', run: (tab) => markServiced(tab, 'A'), done: (st) => st.completed.some((c) => c.id.trim().toUpperCase() === 'A') },
      { label: 'Set the time limit to 30 min', run: (tab) => setLimit(tab, 'time_limit_min', '30'), done: (st) => toValue(st.limits.time_limit_min) === 30 },
      { label: 'Set the weight limit to 25 kg', run: (tab) => setLimit(tab, 'capacity_kg', '25'), done: (st) => toValue(st.limits.capacity_kg) === 25 },
    ],
    checks: [
      {
        when: { kg: 50, min: 35, completed: [] },
        text: 'Before replanning: A+B, 2 urgent, 50 kg, 35 min.',
        pass: (v) => sameList(v.runIds, ['A', 'B']) && v.weight === 50 && v.time === 35,
      },
      {
        when: { kg: 50, min: 35, completed: ['A'] },
        text: 'A serviced: its 30 kg and 15 min stay in the run; 20 kg and 20 min remain; run A+B, 50 kg, 35 min.',
        pass: (v) => v.mode === 'replan' && sameList(v.completedIds, ['A']) && v.remAfterDone.kg === 20
          && v.remAfterDone.min === 20 && sameList(v.runIds, ['A', 'B']) && v.weight === 50 && v.time === 35,
      },
      {
        when: { kg: 50, min: 30, completed: ['A'] },
        text: 'After A, 20 kg and 15 min remain; D fits; run A+D = 40 kg, 25 min.',
        pass: (v) => v.mode === 'replan' && v.remAfterDone.kg === 20 && v.remAfterDone.min === 15
          && sameList(v.runIds, ['A', 'D']) && v.weight === 40 && v.time === 25,
      },
      {
        when: { kg: 25, min: 30, completed: ['A'] },
        text: 'The 30 kg already loaded exceeds the 25 kg capacity by 5 kg; no new sites.',
        pass: (v) => v.blocked && v.planned.length === 0
          && v.excess.some((e) => e.limit === 'weight' && Number(e.excess) === 5),
      },
    ],
  },
  {
    id: 'cmp45', group: 'Baseline comparison', label: '45 kg, 35 min: planner beats baseline',
    note: 'The baseline takes sites in ID order while both limits allow.',
    limits: [45, 35],
    checks: [{
      when: { kg: 45, min: 35, completed: [] },
      text: 'Planner B+C (2 urgent); baseline A+D (1 urgent).',
      pass: (v) => sameList(v.runIds, ['B', 'C']) && v.urgent === 2
        && !!v.baseline && sameList(v.baseline.selected, ['A', 'D']) && v.baseline.urgent_count === 1,
    }],
  },
  {
    id: 'equal', group: 'Baseline comparison', label: '50 kg, 35 min: equal to baseline',
    note: 'A shift where the simple baseline already finds the best run.',
    limits: [50, 35],
    checks: [{
      when: { kg: 50, min: 35, completed: [] },
      text: 'Planner and baseline both take A+B (2 urgent, 50 kg, 35 min).',
      pass: (v) => sameList(v.runIds, ['A', 'B']) && !!v.comparison && v.comparison.equal === true,
    }],
  },
];

function scenarioById(list, id) {
  return list.find((s) => s.id === id) || list[0];
}

function scenarioOptions(list, selected) {
  const groups = [];
  for (const s of list) {
    let g = groups.find((x) => x.name === s.group);
    if (!g) { g = { name: s.group, items: [] }; groups.push(g); }
    g.items.push(s);
  }
  return groups.map((g) => `<optgroup label="${esc(g.name)}">${g.items
    .map((s) => `<option value="${s.id}"${s.id === selected ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</optgroup>`).join('');
}

/* ---------------------------------------------------------------- state -- */

const S = {
  tab: 'single',
  defaults: null,
  // snap/summary: inputs and result of the last valid calculation, for before -> after in the log.
  single: { scenario: 'start', sites: [], limits: { capacity_kg: '50', time_limit_min: '35' }, completed: [], snap: null, summary: null },
  fleet: { scenario: 'case', sites: [], vehicles: [], completed: [], snap: null, summary: null },
  compare: { scenario: 'cmp45', sites: [], limits: { capacity_kg: '45', time_limit_min: '35' }, completed: [], snap: null, summary: null },
  log: [],
};

// Runtime only: last valid result, current errors, pending timers.
const R = {
  single: { last: null, errors: [], token: 0, timer: null, ghost: null, errSig: '' },
  fleet: { last: null, errors: [], token: 0, timer: null, ghost: null, errSig: '' },
  compare: { last: null, errors: [], token: 0, timer: null, errSig: '' },
};

/* ---------------------------------------------------------- persistence -- */

let saveTimer = null;

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const keep = { v: 1, tab: S.tab, log: S.log.slice(0, LOG_LIMIT) };
    for (const t of Object.keys(TABS)) keep[t] = S[t];
    try { localStorage.setItem(STORE_KEY, JSON.stringify(keep)); } catch (err) { /* storage full or disabled */ }
  }, 200);
}

function restore() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (err) { saved = null; }
  const restored = new Set();
  if (!saved || saved.v !== 1) return restored;
  for (const t of Object.keys(TABS)) {
    const x = saved[t];
    if (!x || !Array.isArray(x.sites)) continue;
    if (t === 'fleet' && !(Array.isArray(x.vehicles) && x.vehicles.length === 2)) continue;
    S[t] = { ...S[t], ...x };
    restored.add(t);
  }
  S.log = Array.isArray(saved.log) ? saved.log : [];
  S.tab = saved.tab && TABS[saved.tab] ? saved.tab : 'single';
  return restored;
}

/* ------------------------------------------------------------------ log -- */

const SITE_FIELDS = {
  id: ['ID', ''], name: ['name', ''], material: ['material', ''],
  fill_pct: ['fill', ' %'], load_kg: ['load', ' kg'], round_trip_min: ['round trip', ' min'],
};
const TAB_NAMES = { single: 'One vehicle', fleet: 'Two vehicles', compare: 'Compare' };

function rowsSnapshot(rows) {
  return rows.map((r) => ({
    k: r.k, id: r.id.trim(), name: r.name.trim(), material: r.material.trim(),
    fill_pct: r.fill_pct.trim(), load_kg: r.load_kg.trim(), round_trip_min: r.round_trip_min.trim(),
  }));
}

function showVal(v, unit) {
  return v === '' ? '(empty)' : `${v}${unit}`;
}

/** Human-readable differences between two input snapshots. */
function diffSites(before, after, movedKeys) {
  const out = [];
  const old = new Map(before.map((r) => [r.k, r]));
  const now = new Map(after.map((r) => [r.k, r]));
  for (const r of after) {
    const o = old.get(r.k);
    if (!o) { if (!movedKeys.has(r.k)) out.push(`Added site ${r.id || '(no ID)'}`); continue; }
    for (const [f, [label, unit]] of Object.entries(SITE_FIELDS)) {
      if (o[f] === r[f]) continue;
      if (f === 'id') out.push(`Site ID ${showVal(o.id, '')} \u2192 ${showVal(r.id, '')}`);
      else if (f === 'name' || f === 'material') out.push(`Site ${r.id} ${label} \u201c${o[f]}\u201d \u2192 \u201c${r[f]}\u201d`);
      else out.push(`Site ${r.id} ${label} ${showVal(o[f], unit)} \u2192 ${showVal(r[f], unit)}`);
    }
  }
  for (const o of before) {
    if (!now.has(o.k) && !movedKeys.has(o.k)) out.push(`Removed site ${o.id || '(no ID)'}`);
  }
  return out;
}

function diffFields(before, after, labels) {
  const out = [];
  for (const [f, [label, unit]] of Object.entries(labels)) {
    if (before[f] !== after[f]) out.push(`${label} ${showVal(before[f], unit)} \u2192 ${showVal(after[f], unit)}`);
  }
  return out;
}

function addLog(entry) {
  S.log.unshift({ at: new Date().toISOString(), ...entry });
  if (S.log.length > LOG_LIMIT) S.log.length = LOG_LIMIT;
  renderLog();
  save();
}

/** Log a valid calculation: what changed in the inputs and the result before -> after. */
function logValid(tab, cause, view) {
  const T = TABS[tab];
  const st = S[tab];
  const snap = T.snapshot(st);
  const after = T.summary(view);
  const before = st.summary;
  const changes = st.snap ? T.diff(st.snap, snap) : [];
  st.snap = snap;
  st.summary = after;
  R[tab].errSig = '';
  if ((!cause && !changes.length) || (cause && cause.silent)) { save(); return; }
  let title;
  let details = changes;
  if (cause && cause.title) { title = cause.title; details = cause.kind === 'calc' ? changes : []; }
  else if (cause && cause.kind === 'calc') { title = changes.length ? 'Recalculated after input changes' : 'Recalculated (no input change)'; }
  else if (changes.length === 1) { title = changes[0]; details = []; }
  else { title = `${changes.length} input changes`; }
  addLog({ tab, kind: cause ? cause.kind : 'input', title, details, before, after });
}

/** Log a rejected input once per distinct set of errors; the last valid result stays. */
function logInvalid(tab, cause, errors) {
  const sig = errors.map((e) => `${e.field}|${e.message}`).join(';');
  if (sig === R[tab].errSig && !cause) return;
  R[tab].errSig = sig;
  const T = TABS[tab];
  const st = S[tab];
  const changes = st.snap ? T.diff(st.snap, T.snapshot(st)) : [];
  const title = cause && cause.title ? cause.title : (changes.length === 1 ? changes[0] : `${changes.length || 'Input'} input change${changes.length === 1 ? '' : 's'}`);
  addLog({
    tab, kind: 'invalid', title,
    details: changes.length > 1 ? changes : [],
    note: `Not valid: ${errors[0].message}${errors.length > 1 ? ` (and ${errors.length - 1} more)` : ''} Kept the last valid result.`,
    before: st.summary, after: null,
  });
}

function deltaCell(before, after, key, unit = '') {
  const a = after ? after[key] : null;
  const b = before ? before[key] : null;
  if (after === null) return b === null || b === undefined ? '<span class="muted">—</span>' : `<span class="muted">kept ${esc(b)}${unit}</span>`;
  if (b === null || b === undefined || String(b) === String(a)) return `${esc(a)}${unit}`;
  return `<span class="was">${esc(b)}${unit}</span><span class="arrow">\u2192</span><b>${esc(a)}${unit}</b>`;
}

const KIND_LABELS = {
  input: ['Input', ''], calc: ['Recalculated', ''], serviced: ['Serviced', 'badge-ok'], scenario: ['Scenario', ''],
  invalid: ['Invalid', 'badge-warn'], reset: ['Reset', ''],
};

function renderLog() {
  const el = $('#log');
  if (!el) return;
  const rows = S.log.map((e) => {
    const [kind, cls] = KIND_LABELS[e.kind] || [e.kind, ''];
    const details = (e.details || []).length ? `<ul class="log-details">${e.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : '';
    const note = e.note ? `<div class="log-note">${esc(e.note)}</div>` : '';
    return `<tr>
      <td class="log-time">${clock(e.at)}</td>
      <td class="log-view">${esc(TAB_NAMES[e.tab] || e.tab)}</td>
      <td><span class="badge ${cls || 'badge-done'}">${esc(kind)}</span></td>
      <td class="log-event">${esc(e.title)}${details}${note}</td>
      <td class="log-plan">${deltaCell(e.before, e.after, 'plan')}</td>
      <td class="num">${deltaCell(e.before, e.after, 'urgent')}</td>
      <td class="num">${deltaCell(e.before, e.after, 'weight', ' kg')}</td>
      <td class="num">${deltaCell(e.before, e.after, 'time', ' min')}</td>
    </tr>`;
  }).join('');
  el.innerHTML = `
    <div class="panel-head">
      <h2>${icon('history', 'i-sm')}Operation log<span class="count">${S.log.length}</span></h2>
      <span class="head-meta">Every input change, serviced mark and recalculation, newest first. Kept in this browser.</span>
      <div class="head-actions">${S.log.length ? `<button class="btn btn-ghost btn-sm" data-action="clear-log">Clear log</button>` : ''}</div>
    </div>
    ${S.log.length ? `<div class="log-scroll"><table class="table log-table">
      <thead><tr><th>When</th><th>View</th><th>Type</th><th>Change</th><th>Plan</th><th class="num">Urgent</th><th class="num">Weight</th><th class="num">Trip time</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`
    : `<div class="log-empty">Nothing yet. Change a limit or a site and the change appears here with the result before and after.</div>`}`;
}

/* ------------------------------------------------------- input handling -- */

const PATH_RE = /^(\w+)(?:\[(\d+)\])?(?:\.(\w+))?/;

function setByPath(tab, path, value) {
  const m = PATH_RE.exec(path);
  if (!m) return;
  const [, root, index, field] = m;
  const st = S[tab];
  if (index !== undefined) {
    const row = st[root][Number(index)];
    if (row && field) row[field] = value;
  } else if (field) {
    st[root][field] = value;
  }
}

function scheduleRecalc(tab, delay = 350) {
  clearTimeout(R[tab].timer);
  R[tab].timer = setTimeout(() => recalc(tab), delay);
}

/* ------------------------------------------------------------ recalc ---- */

const TABS = {};

async function recalc(tab, cause = null) {
  clearTimeout(R[tab].timer);
  const T = TABS[tab];
  const token = ++R[tab].token;
  const { path, body } = T.request(S[tab]);
  const res = await api(path, body);
  if (token !== R[tab].token) return; // a newer calculation has started
  R[tab].offline = !!res.offline;
  if (res.offline) { T.renderResults(); return; }
  if (res.status === 422 && res.data && Array.isArray(res.data.errors)) {
    R[tab].errors = res.data.errors;
    logInvalid(tab, cause, res.data.errors);
    T.renderResults();
    return;
  }
  if (!res.ok) {
    R[tab].errors = [{ field: 'body', message: `The planner returned HTTP ${res.status}.` }];
    T.renderResults();
    return;
  }
  R[tab].errors = [];
  R[tab].last = { at: new Date().toISOString(), data: res.data, view: T.view(res.data) };
  logValid(tab, cause, R[tab].last.view);
  T.renderResults();
}

/* ------------------------------------------------------ shared rendering -- */

function numField(label, unit, path, value, hint = '') {
  return `<label class="num-field">
    <span class="nf-label">${esc(label)}</span>
    <span class="nf-box" data-box-for="${path}">
      <input inputmode="decimal" autocomplete="off" data-path="${path}" value="${esc(value)}" aria-label="${esc(label)} (${unit})">
      <span class="unit">${unit}</span>
    </span>
    ${hint}
  </label>`;
}

/* ------------------------------------------------------- validation UX -- */

const FIELD_NAMES = {
  id: 'ID', name: 'name', material: 'material', fill_pct: 'fill %', load_kg: 'load (kg)',
  round_trip_min: 'round trip (min)', capacity_kg: 'weight limit', time_limit_min: 'time limit',
};

/** "sites[2].fill_pct" -> "Site C (row 3) fill %": the field named the way the dispatcher sees it. */
function humanField(tab, field) {
  const m = PATH_RE.exec(field || '');
  if (!m) return field || 'input';
  const [, root, index, key] = m;
  const i = index === undefined ? null : Number(index);
  const st = S[tab];
  const what = key ? FIELD_NAMES[key] || key : '';
  if (root === 'sites' && i !== null) {
    const id = st.sites[i] && st.sites[i].id.trim();
    return `Site ${id ? `${id} ` : ''}(row ${i + 1})${what ? ` ${what}` : ''}`;
  }
  if (root === 'limits') return what ? what.charAt(0).toUpperCase() + what.slice(1) : 'Vehicle limits';
  if (root === 'vehicles' && i !== null) {
    const v = st.vehicles && st.vehicles[i];
    return `${v ? v.id : `Vehicle ${i + 1}`}${what ? ` ${what}` : ''}`;
  }
  if ((root === 'serviced' || root === 'completed') && i !== null) {
    const c = completedList(tab)[i];
    return `Completed site ${c ? c.id : i + 1}`;
  }
  if (root === 'sites') return 'Sites table';
  return 'Request';
}

function completedList(tab) {
  const st = S[tab];
  if (!st.completed) return [];
  return st.completed.map((c) => (c.site ? c.site : c));
}

/** Mark every field the API named, and list the messages under the inputs. */
function applyErrors(tab) {
  const root = $(`#view-${tab}`);
  if (!root) return;
  $$('.is-invalid', root).forEach((el) => {
    el.classList.remove('is-invalid');
    el.removeAttribute('aria-invalid');
    if (el.dataset.title !== undefined) { el.title = el.dataset.title; delete el.dataset.title; }
  });
  $$('.nf-msg', root).forEach((el) => el.parentNode.removeChild(el));
  const errors = R[tab].errors || [];
  for (const err of errors) {
    const targets = [];
    // Exact field first; for whole-row errors every field below the path;
    // for deeper paths (completed[0].site.load_kg) the nearest marked parent.
    let path = err.field;
    while (path && !targets.length) {
      const exact = $$(`[data-path="${CSS.escape(path)}"]`, root);
      if (exact.length) targets.push(...exact);
      else $$(`[data-path^="${CSS.escape(path)}."], [data-path^="${CSS.escape(path)}["]`, root).forEach((el) => targets.push(el));
      path = path.replace(/(\.\w+|\[\d+\])$/, '') === path ? '' : path.replace(/(\.\w+|\[\d+\])$/, '');
    }
    for (const el of targets) {
      const box = el.closest('.nf-box');
      const mark = box || el;
      mark.classList.add('is-invalid');
      el.setAttribute('aria-invalid', 'true');
      if (!box) { if (el.dataset.title === undefined) el.dataset.title = el.title || ''; el.title = err.message; }
      if (box && !box.parentElement.querySelector('.nf-msg')) {
        box.insertAdjacentHTML('afterend', `<p class="nf-msg">${esc(err.message)}</p>`);
      }
    }
  }
  const list = $(`#${tab}-errors`);
  if (list) {
    list.innerHTML = errors.length ? `<div class="err-box" role="alert">
        <div class="err-head">${icon('alertCircle', 'i-sm')}<b>Fix ${errors.length === 1 ? 'this field' : `these ${errors.length} fields`} to recalculate</b></div>
        <ul>${errors.map((e) => `<li><button class="err-link" data-action="focus-field" data-tab="${tab}" data-field="${esc(e.field)}">${esc(humanField(tab, e.field))}</button><span>${esc(e.message)}</span></li>`).join('')}</ul>
      </div>` : '';
  }
}

function focusField(tab, field) {
  const root = $(`#view-${tab}`);
  let path = field;
  let el = null;
  while (path && !el) {
    el = $(`[data-path="${CSS.escape(path)}"]`, root) || $(`[data-path^="${CSS.escape(path)}."]`, root);
    const up = path.replace(/(\.\w+|\[\d+\])$/, '');
    path = up === path ? '' : up;
  }
  if (el) { el.focus(); if (el.select) el.select(); }
}

/** Banner above a result that no longer matches the inputs. */
function staleBanner(tab) {
  const r = R[tab];
  const last = r.last;
  if (r.offline) {
    return `<div class="banner banner-error">${icon('alertCircle', 'i-sm')}<div><b>The planner is not reachable.</b> ${last ? `Showing last valid result (${hhmm(last.at)}).` : ''} Start it with <code>python run.py</code>, then press Calculate.</div></div>`;
  }
  if (!r.errors.length || !last) return '';
  const first = humanField(tab, r.errors[0].field);
  const more = r.errors.length > 1 ? ` and ${r.errors.length - 1} more` : '';
  return `<div class="banner banner-warn stale">${icon('alert', 'i-sm')}<div><b>Showing last valid result (${hhmm(last.at)}) — fix: ${esc(first)}${more}</b><br>${esc(r.errors[0].message)}</div></div>`;
}

/** Fill level; urgent sites (fill of at least 85 %) in red with a marker. */
function fillCell(s) {
  return s.urgent
    ? `<span class="fill is-urgent" title="Urgent: fill level of at least ${URGENT_PCT} %">${icon('alertCircle', 'i-xs')}${fmt(s.fill_pct)}<span class="unit-s">%</span></span>`
    : `<span class="fill">${fmt(s.fill_pct)}<span class="unit-s">%</span></span>`;
}

function urgentBadge(urgent) {
  return urgent ? `<span class="badge badge-urgent" title="Urgent: fill level of at least ${URGENT_PCT} %">${icon('alertCircle', 'i-xs')}<span class="bt">Urgent</span></span>` : '';
}

function sitesTable(tab, rows) {
  const body = rows.map((r, i) => `
    <tr data-k="${r.k}" data-row-site="${esc(r.id.trim().toUpperCase())}">
      <td><input class="cell cell-id" data-path="sites[${i}].id" value="${esc(r.id)}" aria-label="Site ID, row ${i + 1}" autocomplete="off"></td>
      <td><input class="cell" data-path="sites[${i}].name" value="${esc(r.name)}" aria-label="Name, row ${i + 1}" autocomplete="off"></td>
      <td><input class="cell" data-path="sites[${i}].material" value="${esc(r.material)}" aria-label="Material, row ${i + 1}" list="materials" autocomplete="off"></td>
      <td><input class="cell num" inputmode="decimal" data-path="sites[${i}].fill_pct" value="${esc(r.fill_pct)}" aria-label="Fill level %, row ${i + 1}" autocomplete="off"></td>
      <td><input class="cell num" inputmode="decimal" data-path="sites[${i}].load_kg" value="${esc(r.load_kg)}" aria-label="Load kg, row ${i + 1}" autocomplete="off"></td>
      <td><input class="cell num" inputmode="decimal" data-path="sites[${i}].round_trip_min" value="${esc(r.round_trip_min)}" aria-label="Round trip minutes, row ${i + 1}" autocomplete="off"></td>
      <td class="badge-cell">${urgentBadge(isUrgentText(r.fill_pct))}</td>
      <td><button class="icon-btn" data-action="remove-site" data-tab="${tab}" data-k="${r.k}" aria-label="Remove site ${esc(r.id)}" title="Remove site">${icon('x', 'i-sm')}</button></td>
    </tr>`).join('');
  return `<div class="scroll-x"><table class="grid">
    <colgroup><col class="col-id"><col><col class="col-mat"><col class="col-num"><col class="col-num"><col class="col-num"><col class="col-badge"><col class="col-rm"></colgroup>
    <thead><tr><th>ID</th><th>Name</th><th>Material</th><th class="num">Fill %</th><th class="num">Load kg</th><th class="num">Trip min</th><th></th><th></th></tr></thead>
    <tbody>${body}</tbody>
  </table></div>
  <datalist id="materials"><option value="Paper"><option value="Plastic"><option value="Glass"><option value="Metal"><option value="Mixed"></datalist>`;
}

/** Segmented load bar: one segment per site, the limit as a marker, overflow hatched red. */
function loadBar({ limit, segments, ghost, unit }) {
  const used = segments.reduce((a, s) => a + s.value, 0);
  const total = used + (ghost ? ghost.value : 0);
  const scale = Math.max(limit, total) || 1;
  const pct = (v) => `${(v / scale) * 100}%`;
  let x = 0;
  const parts = segments.map((s) => {
    const html = `<div class="seg seg-${s.kind}" style="left:${pct(x)};width:${pct(s.value)}" title="${esc(s.id)}: ${fmt(s.value)} ${unit}${s.kind === 'done' ? ' (completed)' : ''}">${esc(s.id)}</div>`;
    x += s.value;
    return html;
  });
  if (ghost) {
    parts.push(`<div class="seg seg-ghost" style="left:${pct(used)};width:${pct(ghost.value)}" title="If ${esc(ghost.id)} were added: +${fmt(ghost.value)} ${unit}">${esc(ghost.id)}</div>`);
  }
  if (total > limit) {
    parts.push(`<div class="seg-over" style="left:${pct(limit)};width:${pct(total - limit)}"></div>`);
  }
  const limitInside = limit < scale;
  return `<div class="lbar">
    <div class="lbar-track">${parts.join('')}</div>
    <div class="lbar-limit" style="left:${pct(limit)}" aria-hidden="true"></div>
    <div class="lbar-scale"><span style="left:0">0</span><span class="s-limit${limitInside ? ' is-inside' : ''}" style="left:${pct(limit)}">limit ${fmt(limit)} ${unit}</span></div>
  </div>`;
}

function siteChip(id, cls = '') {
  return `<span class="sid ${cls}">${esc(id)}</span>`;
}

/** Explanation lines start with "C (urgent, 88 % ≥ 85 %): ..."; the card header already says that. */
function stripLead(line, id) {
  const lead = new RegExp(`^${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\([^)]*\\):?\\s*`);
  const rest = line.replace(lead, '');
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/* --------------------------------------------------- one vehicle: view -- */

function singleView(data) {
  const sitesIn = data.input.sites;
  if (data.replan) {
    const r = data.replan;
    const np = r.new_plan;
    const completed = r.serviced_sites;
    return {
      mode: 'replan',
      limits: { kg: Number(r.capacity_kg), min: Number(r.time_limit_min) },
      sitesIn,
      completed,
      completedIds: completed.map((s) => s.id),
      planned: np.selected_sites,
      runIds: r.full_run,
      urgent: r.urgent_count,
      weight: Number(r.total_weight),
      time: Number(r.total_time),
      spent: { kg: Number(r.spent_weight), min: Number(r.spent_time) },
      remAfterDone: { kg: Number(np.capacity_kg), min: Number(np.time_limit_min) },
      deferred: np.deferred,
      reason: r.reason || np.reason,
      blocked: r.blocked,
      excess: r.excess || [],
      baseline: null,
      comparison: null,
    };
  }
  const p = data.plan;
  const planned = p.selected_sites;
  return {
    mode: 'plan',
    limits: { kg: Number(p.capacity_kg), min: Number(p.time_limit_min) },
    sitesIn,
    completed: [],
    completedIds: [],
    planned,
    runIds: planned.map((s) => s.id),
    urgent: p.urgent_count,
    weight: Number(p.total_weight),
    time: Number(p.total_time),
    remKg: Number(p.remaining_capacity),
    remMin: Number(p.remaining_time),
    deferred: p.deferred,
    reason: p.reason,
    blocked: false,
    excess: [],
    baseline: data.baseline,
    comparison: data.comparison,
  };
}

function singleRequest(st) {
  const body = {
    sites: st.sites.map(sitePayload),
    limits: { capacity_kg: toValue(st.limits.capacity_kg), time_limit_min: toValue(st.limits.time_limit_min) },
  };
  if (!st.completed.length) return { path: '/api/plan', body };
  // Completed sites travel as snapshots: their load and time stay fixed in the run.
  body.serviced = st.completed.map(sitePayload);
  return { path: '/api/replan', body };
}

/* ------------------------------------------------- one vehicle: inputs -- */

function renderSingleInputs() {
  const st = S.single;
  $('#single-inputs').innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Shift inputs</h2>
        <div class="head-actions">
          <button class="btn btn-primary btn-sm" data-action="calc" data-tab="single">${icon('refresh', 'i-sm')}Calculate</button>
        </div>
      </div>
      <div class="section">
        <label class="field-label" for="single-scenario">Scenario</label>
        <select id="single-scenario" class="select" data-scenario-select="single">${scenarioOptions(SINGLE_SCENARIOS, st.scenario)}</select>
        <div id="single-expect"></div>
      </div>
      <div class="section">
        <div class="section-head"><h3>Vehicle limits</h3></div>
        <div class="limits">
          ${numField('Weight limit', 'kg', 'limits.capacity_kg', st.limits.capacity_kg)}
          ${numField('Time limit', 'min', 'limits.time_limit_min', st.limits.time_limit_min)}
        </div>
      </div>
      <div class="section section-flush">
        <div class="section-head">
          <h3>Sites<span class="count">${st.sites.length}</span></h3>
          <button class="btn btn-ghost btn-sm" data-action="add-site" data-tab="single">${icon('plus', 'i-sm')}Add site</button>
        </div>
        ${sitesTable('single', st.sites)}
      </div>
      ${completedSection('single', st.completed)}
      <div id="single-errors" class="errors-slot"></div>
      <div class="panel-foot">Results recalculate on every valid change. A site is urgent when its fill level is at least ${URGENT_PCT} %.</div>
    </div>`;
  renderExpect('single');
  applyErrors('single');
}

function completedSection(tab, list) {
  if (!list.length) return '';
  const rows = list.map((c, i) => `
    <li class="done-row" data-row-site="${esc(c.id.trim().toUpperCase())}">
      ${c.vehicle ? `<span class="veh-tag">${esc(c.vehicle)}</span>` : ''}
      ${siteChip(c.id, 'is-done')}
      <span class="done-name">${esc(c.name || c.id)}</span>
      <span class="done-nums" data-path="${c.vehicle ? 'completed' : 'serviced'}[${i}]">${esc(c.load_kg)} kg, ${esc(c.round_trip_min)} min</span>
      <button class="btn btn-ghost btn-sm" data-action="undo-serviced" data-tab="${tab}" data-k="${c.k}" title="Put ${esc(c.id)} back into the sites table">${icon('undo', 'i-sm')}Undo</button>
    </li>`).join('');
  const kg = list.reduce((a, c) => a + Number(toValue(c.load_kg) || 0), 0);
  const min = list.reduce((a, c) => a + Number(toValue(c.round_trip_min) || 0), 0);
  return `<div class="section done-section">
    <div class="section-head"><h3>${icon('lock', 'i-sm')}Completed<span class="count">${list.length}</span></h3><span class="section-note">Locked: ${fmt(kg)} kg and ${fmt(min)} min stay in this run</span></div>
    <ul class="done-list">${rows}</ul>
  </div>`;
}

function renderSteps(tab, sc) {
  if (!sc.steps) return '';
  const st = S[tab];
  let nextFound = false;
  const items = sc.steps.map((step, i) => {
    const done = step.done(st);
    const isNext = !done && !nextFound;
    if (isNext) nextFound = true;
    return `<li class="step${done ? ' is-done' : ''}${isNext ? ' is-next' : ''}">
      <span class="step-n">${done ? icon('check', 'i-xs') : i + 1}</span>
      <span class="step-label">${esc(step.label)}</span>
      ${isNext ? `<button class="btn btn-secondary btn-sm" data-action="step" data-tab="${tab}" data-step="${i}">Apply</button>` : ''}
    </li>`;
  }).join('');
  return `<ol class="steps">${items}</ol>`;
}

function singleCheck(tab) {
  const st = S[tab];
  const sc = scenarioById(SINGLE_SCENARIOS, st.scenario);
  if (!sitesMatchCase([...st.sites, ...completedList(tab)])) return { sc, check: null, why: 'Sites differ from the case guide table, so no expected values apply.' };
  const kg = toValue(st.limits.capacity_kg);
  const min = toValue(st.limits.time_limit_min);
  const done = st.completed.map((c) => c.id).sort();
  const check = sc.checks.find((c) => c.when.kg === kg && c.when.min === min && sameList(c.when.completed, done));
  return { sc, check, why: check ? '' : 'Inputs were changed after loading this scenario, so no expected values apply.' };
}

function renderExpect(tab) {
  const box = $(`#${tab}-expect`);
  if (!box) return;
  const { sc, check, why } = TABS[tab].check(tab);
  const last = R[tab].last;
  const fresh = last && !R[tab].errors.length;
  let cls = '';
  let status = '';
  let ico = icon('flask', 'i-sm');
  if (check && fresh) {
    const ok = check.pass(last.view);
    cls = ok ? 'is-pass' : 'is-fail';
    ico = icon(ok ? 'checkCircle' : 'alertCircle', 'i-sm');
    const what = check.source === 'Built to show' ? 'what the example is built to show' : 'the case guide';
    status = `<span class="expect-status">${ok ? `Result matches ${what}` : `Result differs from ${what}`}</span>`;
  }
  box.innerHTML = `
    <p class="scenario-note">${esc(sc.note)}</p>
    ${renderSteps(tab, sc)}
    ${check
      ? `<div class="expect ${cls}">${ico}<div><b>${esc(check.source || 'Case guide expects')}:</b> ${esc(check.text)}${status}</div></div>`
      : ((sc.checks || []).length ? `<div class="expect">${icon('info', 'i-sm')}<div>${esc(why)}</div></div>` : '')}`;
}

/* ------------------------------------------------ one vehicle: results -- */

function calcFromBar(tab, last) {
  const input = last.data.input;
  const st = S[tab];
  const limits = input.limits;
  const ids = input.sites.map((s) => s.id);
  return `<div class="calc-from">
      <span class="cf-label">Calculated from</span>
      <span class="chip">Weight limit <b>${fmt(limits.capacity_kg)} kg</b></span>
      <span class="chip">Time limit <b>${fmt(limits.time_limit_min)} min</b></span>
      <span class="chip"><b>${ids.length}</b> sites ${esc(ids.join(', '))}</span>
      ${input.serviced && input.serviced.length ? `<span class="chip chip-done">${icon('lock', 'i-xs')}Completed <b>${esc(input.serviced.map((x) => `${x.id} (${fmt(x.load_kg)} kg, ${fmt(x.round_trip_min)} min)`).join(', '))}</b></span>` : ''}
      <span class="cf-time" title="Time of this calculation">${clock(last.at)}</span>
    </div>`;
}

function kpiStrip(v, ghostId) {
  const ghostSite = ghostId ? v.sitesIn.find((s) => s.id === ghostId) : null;
  const run = [...v.completed.map((s) => ({ ...s, kind: 'done' })), ...v.planned.map((s) => ({ ...s, kind: 'plan' }))];
  const urgentAll = [...v.completed, ...v.sitesIn].filter((s) => s.urgent);
  const servedIds = new Set(run.map((s) => s.id));
  const chips = urgentAll.map((s) => siteChip(s.id, servedIds.has(s.id) ? (v.completed.some((c) => c.id === s.id) ? 'is-done' : 'is-plan') : 'is-miss')).join('');

  const bar = (key, unit, limit, label, ico) => {
    const used = key === 'load_kg' ? v.weight : v.time;
    const segs = run.map((s) => ({ id: s.id, value: Number(s[key]), kind: s.kind }));
    const ghost = ghostSite ? { id: ghostSite.id, value: Number(ghostSite[key]) } : null;
    const withGhost = used + (ghost ? ghost.value : 0);
    const over = used > limit;
    let foot;
    if (ghost) {
      foot = withGhost > limit
        ? `<span>With ${esc(ghost.id)}: ${fmt(withGhost)} ${unit}</span><span class="is-over">${fmt(withGhost - limit)} ${unit} over</span>`
        : `<span>With ${esc(ghost.id)}: ${fmt(withGhost)} ${unit}</span><span>fits</span>`;
    } else if (over) {
      foot = `<span>${fmt(used)} ${unit} used</span><span class="is-over">${fmt(used - limit)} ${unit} over the limit</span>`;
    } else {
      foot = `<span>${fmt(limit - used)} ${unit} left</span><span>${limit ? Math.round((used / limit) * 100) : 0} % used</span>`;
    }
    return `<div class="kpi">
      <div class="kpi-label">${icon(ico, 'i-sm')}${label}</div>
      <div class="kpi-value${over ? ' is-over' : ''}"><span class="big">${fmt(used)}</span><span class="of">of ${fmt(limit)} ${unit}</span></div>
      ${loadBar({ limit, segments: segs, ghost, unit })}
      <div class="kpi-foot">${foot}</div>
    </div>`;
  };

  return `<div class="kpis" id="single-kpis">
    <div class="kpi">
      <div class="kpi-label">${icon('alertCircle', 'i-sm')}Urgent sites served</div>
      <div class="kpi-value"><span class="big">${v.urgent}</span><span class="of">of ${urgentAll.length}</span></div>
      <div class="kpi-chips">${chips || '<span class="muted">No urgent sites in this shift</span>'}</div>
      <div class="kpi-foot"><span>Urgent: fill of at least ${URGENT_PCT} %</span></div>
    </div>
    ${bar('load_kg', 'kg', v.limits.kg, 'Weight', 'weight')}
    ${bar('round_trip_min', 'min', v.limits.min, 'Time', 'clock')}
  </div>`;
}

function routePanel(v) {
  const rows = [...v.completed.map((s) => ({ ...s, kind: 'done' })), ...v.planned.map((s) => ({ ...s, kind: 'plan' }))];
  if (!rows.length) {
    return `<div class="panel">
      <div class="panel-head"><h2>Collection run</h2><span class="head-meta">empty plan</span></div>
      <div class="empty">
        <span class="empty-icon">${icon('alert')}</span>
        <h3>No feasible trip</h3>
        <p>${esc(v.reason || 'No site fits within the limits.')}</p>
        <p class="muted">Totals are 0 kg and 0 min. The previous plan was cleared.</p>
      </div>
    </div>`;
  }
  let cumKg = 0;
  let cumMin = 0;
  const body = rows.map((s, i) => {
    cumKg += Number(s.load_kg);
    cumMin += Number(s.round_trip_min);
    return `<tr data-site="${esc(s.id)}" class="${s.kind === 'done' ? 'is-done' : ''}">
      <td><span class="stop-n">${i + 1}</span></td>
      <td><div class="site-cell">${siteChip(s.id, s.kind === 'done' ? 'is-done' : 'is-plan')}<span class="nm-stack"><span class="nm">${esc(s.name || s.id)}</span><span class="sub">${esc(s.material || '')}</span></span></div></td>
      <td class="num">${fillCell(s)}</td>
      <td class="num">${fmt(s.load_kg)}<span class="unit-s">kg</span></td>
      <td class="num">${fmt(s.round_trip_min)}<span class="unit-s">min</span></td>
      <td class="num"><b>${fmt(cumKg)}</b><span class="unit-s">kg</span></td>
      <td class="num"><b>${fmt(cumMin)}</b><span class="unit-s">min</span></td>
      <td class="act">${actionCell(s)}</td>
    </tr>`;
  }).join('');
  const kgTerms = rows.map((s) => fmt(s.load_kg)).join(' + ');
  const minTerms = rows.map((s) => fmt(s.round_trip_min)).join(' + ');
  const overKg = v.weight - v.limits.kg;
  const overMin = v.time - v.limits.min;
  return `<div class="panel">
    <div class="panel-head"><h2>Collection run</h2><span class="head-meta">${esc(joinIds(rows.map((r) => r.id)))}, from the depot and back after each site</span></div>
    <div class="scroll-x"><table class="table route">
      <colgroup><col class="c-stop"><col><col class="c-fill"><col class="c-load"><col class="c-trip"><col class="c-cum"><col class="c-cum"><col class="c-act"></colgroup>
      <thead><tr><th>Stop</th><th>Site</th><th class="num">Fill</th><th class="num">Load</th><th class="num">Round trip</th><th class="num" title="Cumulative weight after this stop">Weight so far</th><th class="num" title="Cumulative time after this stop">Time so far</th><th class="act"></th></tr></thead>
      <tbody>${body}</tbody>
    </table></div>
    <div class="formulas">
      <div class="formula"><span class="f-label">Total weight</span><span class="f-expr">${kgTerms} = <b>${fmt(v.weight)} kg</b></span>
        <span class="f-limit${overKg > 0 ? ' is-over' : ''}">${overKg > 0 ? `${fmt(overKg)} kg over the ${fmt(v.limits.kg)} kg limit` : `limit ${fmt(v.limits.kg)} kg, ${fmt(v.limits.kg - v.weight)} kg left`}</span></div>
      <div class="formula"><span class="f-label">Total time</span><span class="f-expr">${minTerms} = <b>${fmt(v.time)} min</b></span>
        <span class="f-limit${overMin > 0 ? ' is-over' : ''}">${overMin > 0 ? `${fmt(overMin)} min over the ${fmt(v.limits.min)} min limit` : `limit ${fmt(v.limits.min)} min, ${fmt(v.limits.min - v.time)} min left`}</span></div>
    </div>
  </div>`;
}

function actionCell(s) {
  if (s.kind === 'done') return `<span class="badge badge-done">${icon('lock', 'i-xs')}Completed</span>`;
  const stale = R.single.errors.length > 0 || R.single.offline;
  return `<button class="btn btn-secondary btn-sm" data-action="serviced" data-tab="single" data-id="${esc(s.id)}"${stale ? ' disabled title="Fix the inputs first"' : ''}>${icon('check', 'i-sm')}Mark serviced</button>`;
}

function blockedBanner(v) {
  if (!v.blocked) return '';
  const lines = v.excess.map((e) => `<li>${e.limit === 'weight' ? 'Weight' : 'Time'}: ${fmt(e.needed)} ${e.limit === 'weight' ? 'kg' : 'min'} already used, limit ${fmt(e.allowed)} ${e.limit === 'weight' ? 'kg' : 'min'}, excess <b>${fmt(e.excess)} ${e.limit === 'weight' ? 'kg' : 'min'}</b></li>`).join('');
  return `<div class="banner banner-error">${icon('ban', 'i-sm')}<div><b>New trips are blocked.</b> ${esc(v.reason || '')}<ul>${lines}</ul></div></div>`;
}

function deferredPanel(v) {
  const items = [...(v.deferred || [])].sort((a, b) => Number(b.urgent) - Number(a.urgent));
  if (!items.length) return '';
  const byId = Object.fromEntries(v.sitesIn.map((s) => [s.id, s]));
  const list = items.map((d) => {
    const site = byId[d.id] || {};
    const lines = d.explanation.map((line, i) => {
      const text = i === 0 ? stripLead(line, d.id) : line;
      if (/^Best plan containing/.test(line)) {
        return `<p class="def-line is-alt">${icon('route', 'i-sm')}<span>${esc(text)}</span></p>`;
      }
      return `<p class="def-line${i === 0 ? ' is-first' : ''}">${esc(text)}</p>`;
    }).join('');
    const blocks = (d.blocking_limits || []).map((l) => `<span class="lim">${esc(l)}</span>`).join('');
    return `<li class="def" tabindex="0" data-site="${esc(d.id)}" data-ghost="${esc(d.id)}">
      <div class="def-head">${siteChip(d.id, d.urgent ? 'is-miss' : '')}<span class="def-name">${esc(site.name || d.id)}</span>${urgentBadge(d.urgent)}
        ${blocks ? `<span class="def-blocks">Blocking limit ${blocks}</span>` : ''}</div>
      ${lines}
    </li>`;
  }).join('');
  const remNote = v.mode === 'replan'
    ? `<div class="note-line">${icon('info', 'i-sm')}Checked against what remains after the completed sites: ${fmt(v.remAfterDone.kg)} kg and ${fmt(v.remAfterDone.min)} min.</div>`
    : '';
  return `<div class="panel">
    <div class="panel-head"><h2>Deferred sites<span class="count">${items.length}</span></h2><span class="head-meta">Point at a site to see it on the load bars</span></div>
    ${remNote}
    <ul class="deferred">${list}</ul>
  </div>`;
}

function baselineNote(v) {
  if (!v.baseline || !v.comparison) return '';
  const b = v.baseline;
  const same = v.comparison.equal;
  return `<div class="panel"><div class="note-line">${icon('info', 'i-sm')}
    <span>Simple baseline (ID order): ${esc(joinIds(b.selected))}, ${b.urgent_count} urgent, ${fmt(b.total_weight)} kg, ${fmt(b.total_time)} min. ${same ? 'Same result as the planner.' : `The planner serves ${v.comparison.urgent_gain >= 0 ? '+' : ''}${v.comparison.urgent_gain} urgent, ${Number(v.comparison.weight_gain) >= 0 ? '+' : ''}${fmt(v.comparison.weight_gain)} kg.`}</span>
    <button class="btn btn-quiet-accent btn-sm" data-action="open-compare">Compare these inputs</button></div></div>`;
}

function renderSingleResults() {
  const el = $('#single-results');
  const r = R.single;
  const last = r.last;
  applyErrors('single');
  if (!last) {
    el.innerHTML = r.offline ? staleBanner('single') : `<div class="panel"><div class="empty"><span class="empty-icon">${icon('info')}</span><h3>${r.errors.length ? 'No valid result yet' : 'Waiting for the first calculation'}</h3><p>${r.errors.length ? `Fix ${esc(humanField('single', r.errors[0].field))}: ${esc(r.errors[0].message)}` : 'Results appear here as soon as the inputs are valid.'}</p></div></div>`;
    renderExpect('single');
    return;
  }
  const v = last.view;
  el.classList.toggle('is-stale', !!r.errors.length || !!r.offline);
  el.innerHTML = `
    ${staleBanner('single')}
    ${calcFromBar('single', last)}
    ${blockedBanner(v)}
    ${kpiStrip(v, r.ghost)}
    ${routePanel(v)}
    ${deferredPanel(v)}
    ${baselineNote(v)}`;
  renderExpect('single');
}

const LIMIT_FIELDS = { capacity_kg: ['Weight limit', ' kg'], time_limit_min: ['Time limit', ' min'] };

TABS.single = {
  request: singleRequest,
  view: singleView,
  renderInputs: renderSingleInputs,
  renderResults: renderSingleResults,
  snapshot: (st) => ({
    limits: { capacity_kg: String(st.limits.capacity_kg).trim(), time_limit_min: String(st.limits.time_limit_min).trim() },
    sites: rowsSnapshot(st.sites),
    completed: rowsSnapshot(st.completed),
  }),
  diff: (a, b) => {
    const moved = new Set([...a.completed, ...b.completed].map((r) => r.k));
    return [...diffFields(a.limits, b.limits, LIMIT_FIELDS), ...diffSites(a.sites, b.sites, moved)];
  },
  summary: (v) => ({ plan: joinIds(v.runIds), urgent: v.urgent, weight: v.weight, time: v.time }),
};

/* ------------------------------------------------- two vehicles: model -- */

function shiftSites(shift) {
  if (Array.isArray(shift.sites)) return shift.sites;
  return S.defaults ? S.defaults.sites : CASE_SITES;
}

function applyBreakdownTo(st, breakdown) {
  for (const c of breakdown.completed || []) {
    const id = typeof c.site === 'string' ? c.site : c.site.id;
    const i = findRow(st.sites, id);
    if (i < 0) continue;
    const [row] = st.sites.splice(i, 1);
    row.idx = i;
    row.vehicle = c.vehicle;
    st.completed.push(row);
  }
  for (const ch of breakdown.limit_changes || []) {
    const v = st.vehicles.find((x) => x.id === ch.vehicle);
    if (!v) continue;
    if (ch.capacity_kg !== undefined && ch.capacity_kg !== null) v.capacity_kg = String(ch.capacity_kg);
    if (ch.time_limit_min !== undefined && ch.time_limit_min !== null) v.time_limit_min = String(ch.time_limit_min);
  }
}

function fleetStateFor(sc) {
  const sh = sc.shift;
  const st = {
    sites: shiftSites(sh).map(siteRow),
    vehicles: sh.vehicles.map((v) => ({ id: String(v.id), capacity_kg: String(v.capacity_kg), time_limit_min: String(v.time_limit_min) })),
    completed: [],
  };
  if (sc.breakdown) applyBreakdownTo(st, sh.breakdown);
  return st;
}

/** Inputs that decide the result, in a form that ignores row order and typing details. */
function fleetSig(st) {
  const all = [...st.sites, ...st.completed].map(sitePayload).map((p) => [p.id, p.fill_pct, p.load_kg, p.round_trip_min]);
  all.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return JSON.stringify({
    all,
    vehicles: st.vehicles.map((v) => [v.id.trim(), toValue(v.capacity_kg), toValue(v.time_limit_min)]),
    done: st.completed.map((c) => `${c.vehicle}:${c.id.trim()}`).sort(),
  });
}

const runOf = (plan, vehicle) => plan.runs.find((r) => r.vehicle === vehicle) || { sites: [], planned: [], completed: [] };

const FLEET_EXPECT = {
  case: {
    source: 'Case guide expects',
    text: 'V1: A; V2: B+C; 3 urgent sites, 75 kg.',
    pass: (v) => sameList(runOf(v.joint, 'V1').sites, ['A']) && sameList(runOf(v.joint, 'V2').sites, ['B', 'C'])
      && v.urgent === 3 && v.weight === 75,
  },
  'case:breakdown': {
    source: 'Case guide expects',
    text: 'V1 keeps A in its history; V2’s remainder is C+D (35 kg, 25 min); shift total 2 urgent sites, 65 kg.',
    pass: (v) => {
      const v1 = runOf(v.joint, 'V1');
      const v2 = runOf(v.joint, 'V2');
      return sameList(v1.completed, ['A']) && sameList(v2.planned, ['C', 'D']) && Number(v2.load_kg) === 35
        && Number(v2.time_min) === 25 && v.urgent === 2 && v.weight === 65;
    },
  },
  'own-urgent': {
    source: 'Built to show',
    text: 'Sequential planning (V2 first) serves one urgent site fewer: it misses G.',
    pass: (v) => v.comparison.sequential_vs_joint.urgent === -1 && v.comparison.sequential_vs_joint.missed.includes('G'),
  },
  'own-weight': {
    source: 'Built to show',
    text: 'Sequential planning (V2 first) collects 10 kg less: it misses A.',
    pass: (v) => Number(v.comparison.sequential_vs_joint.weight) === -10 && v.comparison.sequential_vs_joint.missed.includes('A'),
  },
};

function fleetScenarios() {
  const shifts = (S.defaults && S.defaults.fleet && S.defaults.fleet.shifts) || [];
  const list = [];
  for (const sh of shifts) {
    const group = sh.id === 'case' ? 'Case guide' : 'Own examples';
    const base = { id: sh.id, group, label: sh.title, note: sh.description, shift: sh, breakdown: false };
    list.push(base);
    if (sh.breakdown) {
      list.push({
        id: `${sh.id}:breakdown`, group,
        label: `${sh.title.replace(/\s*\([^)]*\)\s*$/, '')}: after the breakdown`,
        note: `Breakdown: ${sh.breakdown.description}.`,
        shift: sh, breakdown: true,
      });
    }
  }
  for (const sc of list) {
    const ids = sc.breakdown ? [sc.id] : [sc.id, `${sc.id}:breakdown`];
    sc.checks = ids.filter((id) => FLEET_EXPECT[id] && list.some((x) => x.id === id)).map((id) => {
      const target = list.find((x) => x.id === id);
      return { sig: fleetSig(fleetStateFor(target)), ...FLEET_EXPECT[id] };
    });
    if (!sc.breakdown && sc.shift.breakdown) {
      const after = fleetSig(fleetStateFor({ ...sc, breakdown: true }));
      sc.steps = [{
        label: `Apply the breakdown: ${sc.shift.breakdown.description}`,
        run: (tab) => applyBreakdown(tab, sc.shift.breakdown),
        done: (st) => fleetSig(st) === after,
      }];
    }
  }
  return list;
}

function fleetCheck(tab) {
  const st = S[tab];
  const list = fleetScenarios();
  const sc = scenarioById(list, st.scenario) || { checks: [], note: '' };
  const sig = fleetSig(st);
  const check = (sc.checks || []).find((c) => c.sig === sig) || null;
  return { sc, check, why: check ? '' : 'Inputs were changed after loading this scenario, so no expected values apply.' };
}

function fleetRequest(st) {
  return {
    path: '/api/fleet/plan',
    body: {
      sites: st.sites.map(sitePayload),
      vehicles: st.vehicles.map((v) => ({ id: v.id.trim(), capacity_kg: toValue(v.capacity_kg), time_limit_min: toValue(v.time_limit_min) })),
      completed: st.completed.map((c) => ({ vehicle: c.vehicle, site: sitePayload(c) })),
    },
  };
}

function fleetView(data) {
  const sitesIn = data.input.sites;
  const doneRows = data.input.completed.map((c) => ({ ...c.site, vehicle: c.vehicle }));
  const byId = {};
  for (const s of [...sitesIn, ...doneRows]) byId[s.id] = s;
  const j = data.joint;
  return {
    sitesIn,
    completed: doneRows,
    byId,
    vehicles: data.input.vehicles,
    joint: j,
    sequential: data.sequential,
    idOrder: data.id_order,
    comparison: data.comparison,
    urgent: j.urgent_count,
    weight: Number(j.total_weight),
    time: Number(j.total_time),
  };
}

/* ------------------------------------------------ two vehicles: inputs -- */

function renderFleetInputs() {
  const st = S.fleet;
  const list = fleetScenarios();
  const vehicleRows = st.vehicles.map((v, i) => `
    <div class="veh-row">
      <span class="veh-id">${icon('truck', 'i-sm')}${esc(v.id)}</span>
      ${numField(`${v.id} weight limit`, 'kg', `vehicles[${i}].capacity_kg`, v.capacity_kg)}
      ${numField(`${v.id} time limit`, 'min', `vehicles[${i}].time_limit_min`, v.time_limit_min)}
    </div>`).join('');
  $('#fleet-inputs').innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Shift inputs</h2>
        <div class="head-actions">
          <button class="btn btn-primary btn-sm" data-action="calc" data-tab="fleet">${icon('refresh', 'i-sm')}Calculate</button>
        </div>
      </div>
      <div class="section">
        <label class="field-label" for="fleet-scenario">Scenario</label>
        <select id="fleet-scenario" class="select" data-scenario-select="fleet">${scenarioOptions(list, st.scenario)}</select>
        <div id="fleet-expect"></div>
      </div>
      <div class="section">
        <div class="section-head"><h3>Vehicles</h3><span class="section-note">Both leave the depot together</span></div>
        <div class="veh-grid">${vehicleRows}</div>
      </div>
      <div class="section section-flush">
        <div class="section-head">
          <h3>Sites<span class="count">${st.sites.length}</span></h3>
          <button class="btn btn-ghost btn-sm" data-action="add-site" data-tab="fleet">${icon('plus', 'i-sm')}Add site</button>
        </div>
        ${sitesTable('fleet', st.sites)}
      </div>
      ${completedSection('fleet', st.completed)}
      <div id="fleet-errors" class="errors-slot"></div>
      <div class="panel-foot">Each selected site is collected in full by one vehicle. Joint planning searches every skip / V1 / V2 assignment.</div>
    </div>`;
  renderExpect('fleet');
  applyErrors('fleet');
}

/* ----------------------------------------------- two vehicles: results -- */

function fleetCalcFrom(last) {
  const input = last.data.input;
  const ids = input.sites.map((s) => s.id);
  const vehicles = input.vehicles.map((v) => `<span class="chip">${esc(v.id)} <b>${fmt(v.capacity_kg)} kg, ${fmt(v.time_limit_min)} min</b></span>`).join('');
  const done = input.completed.length
    ? `<span class="chip chip-done">${icon('lock', 'i-xs')}Completed <b>${esc(input.completed.map((c) => `${c.vehicle}: ${c.site.id}`).join(', '))}</b></span>`
    : '';
  return `<div class="calc-from">
    <span class="cf-label">Calculated from</span>
    ${vehicles}
    <span class="chip"><b>${ids.length}</b> sites ${esc(ids.join(', '))}</span>
    ${done}
    <span class="cf-time" title="Time of this calculation">${clock(last.at)}</span>
  </div>`;
}

function fleetKpis(v) {
  const served = new Set(v.joint.served);
  const urgentAll = [...v.completed, ...v.sitesIn].filter((s) => s.urgent);
  const doneIds = new Set(v.completed.map((s) => s.id));
  const chips = urgentAll.map((s) => siteChip(s.id, served.has(s.id) ? (doneIds.has(s.id) ? 'is-done' : 'is-plan') : 'is-miss')).join('');
  const capacity = v.joint.runs.reduce((a, r) => a + Number(r.capacity_kg), 0);
  const timeTerms = v.joint.runs.map((r) => `${r.vehicle} ${fmt(r.time_min)}`).join(' + ');
  const unserved = v.joint.unserved.map((u) => siteChip(u.id, u.urgent ? 'is-miss' : '')).join('');
  return `<div class="kpis kpis-4">
    <div class="kpi">
      <div class="kpi-label">${icon('alertCircle', 'i-sm')}Urgent sites served</div>
      <div class="kpi-value"><span class="big">${v.urgent}</span><span class="of">of ${urgentAll.length}</span></div>
      <div class="kpi-chips">${chips || '<span class="muted">None in this shift</span>'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${icon('weight', 'i-sm')}Weight collected</div>
      <div class="kpi-value"><span class="big">${fmt(v.weight)}</span><span class="of">kg of ${fmt(capacity)} kg capacity</span></div>
      <div class="kpi-foot"><span>${v.joint.runs.map((r) => `${r.vehicle} ${fmt(r.load_kg)}`).join(' + ')} = ${fmt(v.weight)} kg</span></div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${icon('clock', 'i-sm')}Total trip time</div>
      <div class="kpi-value"><span class="big">${fmt(v.time)}</span><span class="of">min</span></div>
      <div class="kpi-foot"><span>${timeTerms} = ${fmt(v.time)} min</span></div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${icon('ban', 'i-sm')}Not served</div>
      <div class="kpi-value"><span class="big">${v.joint.unserved.length}</span><span class="of">site${v.joint.unserved.length === 1 ? '' : 's'}</span></div>
      <div class="kpi-chips">${unserved || '<span class="muted">Every site is served</span>'}</div>
    </div>
  </div>`;
}

function vehicleCard(v, run, ghostId) {
  const ghostSite = ghostId ? v.byId[ghostId] : null;
  const rows = [...run.completed.map((id) => ({ ...v.byId[id], kind: 'done' })), ...run.planned.map((id) => ({ ...v.byId[id], kind: 'plan' }))];
  const segs = (key) => rows.map((s) => ({ id: s.id, value: Number(s[key]), kind: s.kind }));
  const ghost = (key) => (ghostSite ? { id: ghostSite.id, value: Number(ghostSite[key]) } : null);
  const kgLimit = Number(run.capacity_kg);
  const minLimit = Number(run.time_limit_min);
  const load = Number(run.load_kg);
  const time = Number(run.time_min);
  const list = rows.length ? rows.map((s) => `
    <tr data-site="${esc(s.id)}" class="${s.kind === 'done' ? 'is-done' : ''}">
      <td><div class="site-cell">${siteChip(s.id, s.kind === 'done' ? 'is-done' : 'is-plan')}<span class="nm-stack"><span class="nm">${esc(s.name || s.id)}</span><span class="sub">${fmt(s.load_kg)} kg, ${fmt(s.round_trip_min)} min</span></span>${urgentBadge(s.urgent)}</div></td>
      <td class="act">${s.kind === 'done'
        ? `<span class="badge badge-done">${icon('lock', 'i-xs')}Completed</span>`
        : `<button class="btn btn-secondary btn-sm" data-action="serviced" data-tab="fleet" data-vehicle="${esc(run.vehicle)}" data-id="${esc(s.id)}"${R.fleet.errors.length || R.fleet.offline ? ' disabled title="Fix the inputs first"' : ''}>${icon('check', 'i-sm')}Mark serviced</button>`}</td>
    </tr>`).join('')
    : `<tr><td colspan="2" class="muted veh-empty">No sites for ${esc(run.vehicle)}${run.blocked ? ': new trips are blocked' : ''}.</td></tr>`;
  const kgTerms = rows.length ? `${rows.map((s) => fmt(s.load_kg)).join(' + ')} = ` : '';
  const minTerms = rows.length ? `${rows.map((s) => fmt(s.round_trip_min)).join(' + ')} = ` : '';
  const blocked = run.blocked
    ? `<div class="banner banner-error veh-banner">${icon('ban', 'i-sm')}<div><b>New trips are blocked.</b> ${run.excess.map((e) => `${e.limit === 'weight' ? 'Weight' : 'Time'} ${fmt(e.needed)} &gt; ${fmt(e.allowed)} ${e.limit === 'weight' ? 'kg' : 'min'} (excess ${fmt(e.excess)})`).join('; ')}.</div></div>`
    : '';
  return `<div class="panel veh-card">
    <div class="panel-head">
      <h2 class="veh-title">${icon('truck', 'i-sm')}${esc(run.vehicle)}</h2>
      <span class="head-meta">${fmt(kgLimit)} kg, ${fmt(minLimit)} min</span>
      <div class="head-actions"><span class="veh-run">${esc(joinIds(run.sites))}</span></div>
    </div>
    ${blocked}
    <div class="veh-bars">
      <div class="veh-bar">
        <div class="veh-bar-head"><span>${icon('weight', 'i-xs')}Weight</span><span><b class="${load > kgLimit ? 'is-over' : ''}">${fmt(load)}</b> of ${fmt(kgLimit)} kg</span></div>
        ${loadBar({ limit: kgLimit, segments: segs('load_kg'), ghost: ghost('load_kg'), unit: 'kg' })}
      </div>
      <div class="veh-bar">
        <div class="veh-bar-head"><span>${icon('clock', 'i-xs')}Time</span><span><b class="${time > minLimit ? 'is-over' : ''}">${fmt(time)}</b> of ${fmt(minLimit)} min</span></div>
        ${loadBar({ limit: minLimit, segments: segs('round_trip_min'), ghost: ghost('round_trip_min'), unit: 'min' })}
      </div>
    </div>
    <table class="table veh-table">
      <colgroup><col><col class="c-act"></colgroup>
      <thead><tr><th>Sites in this run</th><th class="act"></th></tr></thead>
      <tbody>${list}</tbody>
    </table>
    <div class="formulas">
      <div class="formula"><span class="f-label">Load</span><span class="f-expr">${kgTerms}<b>${fmt(load)} kg</b></span>
        <span class="f-limit${load > kgLimit ? ' is-over' : ''}">${load > kgLimit ? `${fmt(load - kgLimit)} kg over the limit` : `${fmt(kgLimit - load)} kg left`}</span></div>
      <div class="formula"><span class="f-label">Time</span><span class="f-expr">${minTerms}<b>${fmt(time)} min</b></span>
        <span class="f-limit${time > minLimit ? ' is-over' : ''}">${time > minLimit ? `${fmt(time - minLimit)} min over the limit` : `${fmt(minLimit - time)} min left`}</span></div>
    </div>
  </div>`;
}

function vehicleGrid(v, ghostId) {
  return `<div class="veh-cols" id="fleet-vehicles">${v.joint.runs.map((run) => vehicleCard(v, run, ghostId)).join('')}</div>`;
}

function unservedPanel(v) {
  const items = v.joint.unserved;
  if (!items.length) return '';
  const list = items.map((u) => {
    const site = v.byId[u.id] || {};
    const [head, ...rest] = u.explanation;
    const lines = rest.map((line) => {
      const m = /^(?:Adding \S+ to (\S+)|(\S+) is blocked)/.exec(line);
      const veh = m ? (m[1] || m[2]) : '';
      return `<li class="def-line">${veh ? `<span class="veh-tag">${esc(veh)}</span>` : ''}<span>${esc(line)}</span></li>`;
    }).join('');
    return `<li class="def" tabindex="0" data-site="${esc(u.id)}" data-ghost="${esc(u.id)}">
      <div class="def-head">${siteChip(u.id, u.urgent ? 'is-miss' : '')}<span class="def-name">${esc(site.name || u.id)}</span>${urgentBadge(u.urgent)}
        <span class="def-blocks">${u.no_vehicle_can_serve ? '<span class="lim">no vehicle can serve it</span>' : ''}</span></div>
      ${/is not served:$/.test(head) ? '' : `<p class="def-line is-first">${esc(stripLead(head, u.id))}</p>`}
      <ul class="veh-lines">${lines}</ul>
    </li>`;
  }).join('');
  return `<div class="panel">
    <div class="panel-head"><h2>Not served<span class="count">${items.length}</span></h2><span class="head-meta">Why, for each vehicle. Point at a site to see it on both vehicles’ bars</span></div>
    <ul class="deferred">${list}</ul>
  </div>`;
}

function signed(n, unit) {
  const x = Number(n);
  if (x === 0) return `±0 ${unit}`;
  return `${x > 0 ? '+' : '−'}${fmt(Math.abs(x))} ${unit}`;
}

function planColumn(title, sub, plan, highlight, cls) {
  const runs = plan.runs.map((r) => `
    <div class="pc-run"><span class="veh-tag">${esc(r.vehicle)}</span>
      <span class="pc-sites">${r.sites.length ? r.sites.map((id) => `<span class="pc-site${highlight.has(id) ? ` ${cls}` : ''}" data-site="${esc(id)}">${siteChip(id, highlight.has(id) ? (cls === 'is-key' ? 'is-plan' : 'is-miss') : 'is-plan')}</span>`).join('') : '<span class="muted">no sites</span>'}</span>
      <span class="pc-nums">${fmt(r.load_kg)} kg, ${fmt(r.time_min)} min</span></div>`).join('');
  return `<div class="pc">
    <div class="pc-head"><b>${esc(title)}</b><span>${esc(sub)}</span></div>
    ${runs}
    <div class="pc-total">${plan.urgent_count} urgent, ${fmt(plan.total_weight)} kg, ${fmt(plan.total_time)} min</div>
  </div>`;
}

function jointVsSequential(v) {
  const d = v.comparison.sequential_vs_joint;
  const missed = new Set(d.missed);
  const extra = new Set(d.extra);
  const same = Number(d.urgent) === 0 && Number(d.weight) === 0 && Number(d.time) === 0;
  const names = (ids) => ids.map((id) => `${id}${v.byId[id] && v.byId[id].urgent ? ' (urgent)' : ''}`).join(', ');
  let verdict;
  if (same) {
    verdict = `<div class="verdict is-same">${icon('checkCircle', 'i-sm')}<span>Sequential planning matches the joint plan on this shift. Load an own example to see a shift where it loses.</span></div>`;
  } else {
    const parts = [];
    if (d.missed.length) parts.push(`Joint planning serves <b>${esc(names(d.missed))}</b>, which sequential planning leaves behind`);
    if (d.extra.length) parts.push(`sequential serves ${esc(names(d.extra))} instead`);
    verdict = `<div class="verdict is-diff">${icon('alert', 'i-sm')}<div><b>Sequential vs joint: ${d.urgent > 0 ? '+' : d.urgent < 0 ? '−' : '±'}${Math.abs(d.urgent)} urgent, ${signed(d.weight, 'kg')}, ${signed(d.time, 'min')}.</b> ${parts.join('; ')}.</div></div>`;
  }
  const idLine = v.comparison.summary[1] || '';
  return `<div class="panel">
    <div class="panel-head"><h2>Joint vs sequential</h2><span class="head-meta">Sequential: V2 takes its best run first, then V1 plans from what is left</span></div>
    <div class="pc-grid">
      ${planColumn('Joint plan (C)', 'both vehicles planned together', v.joint, missed, 'is-key')}
      ${planColumn('Sequential (B)', 'V2 first, then V1', v.sequential, extra, 'is-extra')}
    </div>
    ${verdict}
    <div class="note-line">${icon('info', 'i-sm')}<span>ID order (A), each site to the first vehicle with room: ${esc(joinIds(v.idOrder.runs[0].sites))} / ${esc(joinIds(v.idOrder.runs[1].sites))}. ${esc(idLine)}</span></div>
  </div>`;
}

function renderFleetResults() {
  const el = $('#fleet-results');
  const r = R.fleet;
  const last = r.last;
  applyErrors('fleet');
  if (!last) {
    el.innerHTML = r.offline ? staleBanner('fleet') : `<div class="panel"><div class="empty"><span class="empty-icon">${icon('info')}</span><h3>${r.errors.length ? 'No valid result yet' : 'Waiting for the first calculation'}</h3><p>${r.errors.length ? `Fix ${esc(humanField('fleet', r.errors[0].field))}: ${esc(r.errors[0].message)}` : 'Results appear here as soon as the inputs are valid.'}</p></div></div>`;
    renderExpect('fleet');
    return;
  }
  const v = last.view;
  el.classList.toggle('is-stale', !!r.errors.length || !!r.offline);
  el.innerHTML = `
    ${staleBanner('fleet')}
    ${fleetCalcFrom(last)}
    ${fleetKpis(v)}
    ${vehicleGrid(v, r.ghost)}
    ${unservedPanel(v)}
    ${jointVsSequential(v)}`;
  renderExpect('fleet');
}

const VEHICLE_FIELDS = { capacity_kg: ['weight limit', ' kg'], time_limit_min: ['time limit', ' min'] };

TABS.fleet = {
  request: fleetRequest,
  view: fleetView,
  renderInputs: renderFleetInputs,
  renderResults: renderFleetResults,
  scenarios: fleetScenarios,
  check: fleetCheck,
  snapshot: (st) => ({
    vehicles: st.vehicles.map((v) => ({ id: v.id.trim(), capacity_kg: String(v.capacity_kg).trim(), time_limit_min: String(v.time_limit_min).trim() })),
    sites: rowsSnapshot(st.sites),
    completed: rowsSnapshot(st.completed),
  }),
  diff: (a, b) => {
    const out = [];
    b.vehicles.forEach((v, i) => {
      const o = a.vehicles[i];
      if (!o) return;
      const labels = Object.fromEntries(Object.entries(VEHICLE_FIELDS).map(([f, [l, u]]) => [f, [`${v.id} ${l}`, u]]));
      out.push(...diffFields(o, v, labels));
    });
    const moved = new Set([...a.completed, ...b.completed].map((r) => r.k));
    return [...out, ...diffSites(a.sites, b.sites, moved)];
  },
  summary: (v) => ({ plan: v.joint.runs.map((r) => `${r.vehicle} ${joinIds(r.sites)}`).join(', '), urgent: v.urgent, weight: v.weight, time: v.time }),
  load: (tab, id, cause = null) => {
    const list = fleetScenarios();
    const sc = scenarioById(list, id);
    if (!sc) return;
    const st = S[tab];
    const fresh = fleetStateFor(sc);
    st.scenario = sc.id;
    st.sites = fresh.sites;
    st.vehicles = fresh.vehicles;
    st.completed = fresh.completed;
    TABS[tab].renderInputs();
    recalc(tab, cause || { kind: 'scenario', title: `Loaded scenario ${sc.label}` });
  },
  loadDefault: (tab, cause) => TABS.fleet.load(tab, 'case', cause),
};

function applyBreakdown(tab, breakdown) {
  const st = S[tab];
  const before = st.vehicles.map((v) => ({ ...v }));
  applyBreakdownTo(st, breakdown);
  const changes = st.vehicles.map((v, i) => (v.time_limit_min !== before[i].time_limit_min ? `${v.id} time limit ${before[i].time_limit_min} → ${v.time_limit_min} min` : null)
    || (v.capacity_kg !== before[i].capacity_kg ? `${v.id} weight limit ${before[i].capacity_kg} → ${v.capacity_kg} kg` : null)).filter(Boolean);
  const done = (breakdown.completed || []).map((c) => `${c.vehicle} has collected ${typeof c.site === 'string' ? c.site : c.site.id}`);
  TABS[tab].renderInputs();
  recalc(tab, { kind: 'scenario', title: `Applied the breakdown: ${[...done, ...changes].join('; ')}` });
}

/* ------------------------------------------------------------- compare -- */

const COMPARE_SCENARIOS = [
  {
    id: 'cmp45', group: 'Case guide', label: '45 kg, 35 min: planner beats baseline',
    note: 'The case guide’s comparison: the baseline fills up on A and misses two urgent sites.',
    limits: [45, 35],
    checks: [{
      when: { kg: 45, min: 35, completed: [] },
      text: 'Baseline A+D (1 urgent); planner B+C (2 urgent).',
      pass: (v) => sameList(v.baseline.selected, ['A', 'D']) && v.baseline.urgent_count === 1
        && sameList(v.plan.selected, ['B', 'C']) && v.plan.urgent_count === 2,
    }],
  },
  {
    id: 'equal', group: 'Case guide', label: '50 kg, 35 min: both methods equal',
    note: 'A shift where the simple rule already finds the best run.',
    limits: [50, 35],
    checks: [{
      when: { kg: 50, min: 35, completed: [] },
      text: 'Both take A+B: 2 urgent, 50 kg, 35 min.',
      pass: (v) => v.comparison.equal === true && sameList(v.plan.selected, ['A', 'B']),
    }],
  },
  {
    id: 'from-single', group: 'Your inputs', label: 'Sites and limits from the One vehicle tab',
    note: 'A copy of the One vehicle inputs, without completed sites. Edits here do not change that tab.',
    limits: null,
    checks: [],
  },
];

function compareCheck(tab) {
  const st = S[tab];
  const sc = scenarioById(COMPARE_SCENARIOS, st.scenario);
  if (!sc.checks.length) return { sc, check: null, why: '' };
  if (!sitesMatchCase(st.sites)) return { sc, check: null, why: 'Sites differ from the case guide table, so no expected values apply.' };
  const kg = toValue(st.limits.capacity_kg);
  const min = toValue(st.limits.time_limit_min);
  const check = sc.checks.find((c) => c.when.kg === kg && c.when.min === min) || null;
  return { sc, check, why: check ? '' : 'Limits were changed after loading this scenario, so no expected values apply.' };
}

function compareView(data) {
  return {
    sitesIn: data.input.sites,
    completed: [],
    limits: { kg: Number(data.input.limits.capacity_kg), min: Number(data.input.limits.time_limit_min) },
    plan: data.plan,
    baseline: data.baseline,
    comparison: data.comparison,
  };
}

function renderCompareInputs() {
  const st = S.compare;
  $('#compare-inputs').innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h2>Shift inputs</h2>
        <div class="head-actions">
          <button class="btn btn-primary btn-sm" data-action="calc" data-tab="compare">${icon('refresh', 'i-sm')}Calculate</button>
        </div>
      </div>
      <div class="section">
        <label class="field-label" for="compare-scenario">Scenario</label>
        <select id="compare-scenario" class="select" data-scenario-select="compare">${scenarioOptions(COMPARE_SCENARIOS, st.scenario)}</select>
        <div id="compare-expect"></div>
      </div>
      <div class="section">
        <div class="section-head"><h3>Vehicle limits</h3></div>
        <div class="limits">
          ${numField('Weight limit', 'kg', 'limits.capacity_kg', st.limits.capacity_kg)}
          ${numField('Time limit', 'min', 'limits.time_limit_min', st.limits.time_limit_min)}
        </div>
      </div>
      <div class="section section-flush">
        <div class="section-head">
          <h3>Sites<span class="count">${st.sites.length}</span></h3>
          <button class="btn btn-ghost btn-sm" data-action="add-site" data-tab="compare">${icon('plus', 'i-sm')}Add site</button>
        </div>
        ${sitesTable('compare', st.sites)}
      </div>
      <div id="compare-errors" class="errors-slot"></div>
      <div class="panel-foot">The baseline is the case guide’s simple rule: visit sites in ID order and take the next one if both remaining limits allow it.</div>
    </div>`;
  renderExpect('compare');
  applyErrors('compare');
}

/** The baseline's decisions, one site at a time, from the same rows the API used. */
function baselineTrace(sites, limits) {
  const ordered = [...sites].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const eps = 1e-9;
  let w = 0;
  let t = 0;
  return ordered.map((s) => {
    const nw = w + Number(s.load_kg);
    const nt = t + Number(s.round_trip_min);
    const okW = nw <= limits.kg + eps;
    const okT = nt <= limits.min + eps;
    if (okW && okT) {
      w = nw;
      t = nt;
      return { s, taken: true, text: `Taken: now ${fmt(w)} of ${fmt(limits.kg)} kg, ${fmt(t)} of ${fmt(limits.min)} min` };
    }
    const why = [
      okW ? '' : `weight ${fmt(nw)} > ${fmt(limits.kg)} kg`,
      okT ? '' : `time ${fmt(nt)} > ${fmt(limits.min)} min`,
    ].filter(Boolean).join(' and ');
    return { s, taken: false, text: `Skipped: ${why}` };
  });
}

function methodPanel(title, sub, plan, v, mark, extraHtml) {
  const byId = Object.fromEntries(v.sitesIn.map((s) => [s.id, s]));
  const sel = plan.selected.map((id) => byId[id]).filter(Boolean);
  const segs = (key) => sel.map((s) => ({ id: s.id, value: Number(s[key]), kind: 'plan' }));
  const chips = plan.selected.length
    ? plan.selected.map((id) => `<span class="pc-site${mark.has(id) ? ` ${mark.cls}` : ''}" data-site="${esc(id)}">${siteChip(id, 'is-plan')}</span>`).join('')
    : '<span class="muted">no sites</span>';
  return `<div class="panel method">
    <div class="panel-head"><h2>${esc(title)}</h2><span class="head-meta">${esc(sub)}</span></div>
    <div class="method-body">
      <div class="method-pick"><span class="pc-sites">${chips}</span><span class="method-total">${plan.urgent_count} urgent, ${fmt(plan.total_weight)} kg, ${fmt(plan.total_time)} min</span></div>
      <div class="veh-bar">
        <div class="veh-bar-head"><span>${icon('weight', 'i-xs')}Weight</span><span><b>${fmt(plan.total_weight)}</b> of ${fmt(v.limits.kg)} kg</span></div>
        ${loadBar({ limit: v.limits.kg, segments: segs('load_kg'), ghost: null, unit: 'kg' })}
      </div>
      <div class="veh-bar">
        <div class="veh-bar-head"><span>${icon('clock', 'i-xs')}Time</span><span><b>${fmt(plan.total_time)}</b> of ${fmt(v.limits.min)} min</span></div>
        ${loadBar({ limit: v.limits.min, segments: segs('round_trip_min'), ghost: null, unit: 'min' })}
      </div>
    </div>
    ${extraHtml}
  </div>`;
}

function renderCompareResults() {
  const el = $('#compare-results');
  const r = R.compare;
  const last = r.last;
  applyErrors('compare');
  if (!last) {
    el.innerHTML = r.offline ? staleBanner('compare') : `<div class="panel"><div class="empty"><span class="empty-icon">${icon('info')}</span><h3>${r.errors.length ? 'No valid result yet' : 'Waiting for the first calculation'}</h3><p>${r.errors.length ? `Fix ${esc(humanField('compare', r.errors[0].field))}: ${esc(r.errors[0].message)}` : 'Results appear here as soon as the inputs are valid.'}</p></div></div>`;
    renderExpect('compare');
    return;
  }
  const v = last.view;
  const c = v.comparison;
  const onlyPlanner = new Set(v.plan.selected.filter((id) => !v.baseline.selected.includes(id)));
  onlyPlanner.cls = 'is-key';
  const onlyBaseline = new Set(v.baseline.selected.filter((id) => !v.plan.selected.includes(id)));
  onlyBaseline.cls = 'is-extra';

  const trace = baselineTrace(v.sitesIn, v.limits);
  const traceOk = sameList(trace.filter((x) => x.taken).map((x) => x.s.id), v.baseline.selected);
  const traceHtml = traceOk ? `<ol class="trace">${trace.map((x) => `
      <li class="${x.taken ? 'is-taken' : 'is-skipped'}" data-site="${esc(x.s.id)}">
        ${siteChip(x.s.id, x.taken ? 'is-plan' : '')}
        <span class="trace-nums">${fmt(x.s.load_kg)} kg, ${fmt(x.s.round_trip_min)} min</span>
        <span class="trace-text">${esc(x.text)}</span>
      </li>`).join('')}</ol>` : '';

  const deferred = (v.plan.deferred || []).filter((d) => d.urgent);
  const n = v.sitesIn.length;
  const plannerExtra = `<div class="method-note">
      <p>Checks all 2<sup>${n}</sup> = ${2 ** n} combinations of the ${n} sites and ranks them: most urgent sites, then most weight, then shortest time, then alphabetically first IDs.</p>
      ${deferred.length ? `<ul class="method-deferred">${deferred.map((d) => `<li data-site="${esc(d.id)}">${siteChip(d.id, 'is-miss')}<span>${esc(stripLead(d.explanation[0], d.id))}</span></li>`).join('')}</ul>` : '<p class="muted">Every urgent site is in the plan.</p>'}
    </div>`;

  const stat = (label, value, unit, note) => `<div class="kpi">
      <div class="kpi-label">${label}</div>
      <div class="kpi-value"><span class="big">${value}</span><span class="of">${unit}</span></div>
      <div class="kpi-foot"><span>${note}</span></div>
    </div>`;
  const sign = (x) => (x > 0 ? '+' : x < 0 ? '−' : '±');
  const ug = Number(c.urgent_gain);
  const wg = Number(c.weight_gain);
  const td = Number(c.time_diff);

  el.classList.toggle('is-stale', !!r.errors.length || !!r.offline);
  el.innerHTML = `
    ${staleBanner('compare')}
    ${calcFromBar('compare', last)}
    <div class="verdict-strip ${c.equal ? 'is-same' : 'is-diff'}">
      ${icon(c.equal ? 'checkCircle' : 'sparkle', 'i-sm')}<div><b>${c.equal ? 'Both methods choose the same run.' : 'The planner beats the baseline on this shift.'}</b> ${esc(c.summary)}</div>
    </div>
    <div class="kpis">
      ${stat(`${icon('alertCircle', 'i-sm')}Urgent sites`, `${sign(ug)}${Math.abs(ug)}`, 'planner vs baseline', `planner ${v.plan.urgent_count}, baseline ${v.baseline.urgent_count}`)}
      ${stat(`${icon('weight', 'i-sm')}Weight collected`, `${sign(wg)}${fmt(Math.abs(wg))}`, 'kg', `planner ${fmt(v.plan.total_weight)} kg, baseline ${fmt(v.baseline.total_weight)} kg`)}
      ${stat(`${icon('clock', 'i-sm')}Trip time`, `${sign(td)}${fmt(Math.abs(td))}`, 'min', `planner ${fmt(v.plan.total_time)} min, baseline ${fmt(v.baseline.total_time)} min (limit ${fmt(v.limits.min)})`)}
    </div>
    <div class="cmp-cols">
      ${methodPanel('Baseline', 'ID order, take a site if both limits allow', v.baseline, v, onlyBaseline, traceHtml)}
      ${methodPanel('Planner', 'exact search, urgent sites first', v.plan, v, onlyPlanner, plannerExtra)}
    </div>`;
  renderExpect('compare');
}

TABS.compare = {
  request: (st) => ({
    path: '/api/plan',
    body: {
      sites: st.sites.map(sitePayload),
      limits: { capacity_kg: toValue(st.limits.capacity_kg), time_limit_min: toValue(st.limits.time_limit_min) },
    },
  }),
  view: compareView,
  renderInputs: renderCompareInputs,
  renderResults: renderCompareResults,
  scenarios: () => COMPARE_SCENARIOS,
  check: compareCheck,
  snapshot: (st) => ({
    limits: { capacity_kg: String(st.limits.capacity_kg).trim(), time_limit_min: String(st.limits.time_limit_min).trim() },
    sites: rowsSnapshot(st.sites),
    completed: [],
  }),
  diff: (a, b) => [...diffFields(a.limits, b.limits, LIMIT_FIELDS), ...diffSites(a.sites, b.sites, new Set())],
  summary: (v) => ({
    plan: `${joinIds(v.plan.selected)} (baseline ${joinIds(v.baseline.selected)})`,
    urgent: v.plan.urgent_count,
    weight: Number(v.plan.total_weight),
    time: Number(v.plan.total_time),
  }),
  load: (tab, id, cause = null) => {
    const sc = scenarioById(COMPARE_SCENARIOS, id);
    const st = S[tab];
    st.scenario = sc.id;
    if (sc.id === 'from-single') {
      st.sites = S.single.sites.map((r) => siteRow(r));
      st.limits = { ...S.single.limits };
    } else {
      st.sites = (S.defaults ? S.defaults.sites : CASE_SITES).map(siteRow);
      st.limits = { capacity_kg: String(sc.limits[0]), time_limit_min: String(sc.limits[1]) };
    }
    st.completed = [];
    TABS[tab].renderInputs();
    recalc(tab, cause || { kind: 'scenario', title: `Loaded scenario ${sc.label}` });
  },
  loadDefault: (tab, cause) => TABS.compare.load(tab, 'cmp45', cause),
};

/* ------------------------------------------------------- hover linking -- */

let hoverId = null;
let hoverTab = null;

function setHover(tab, id) {
  if (tab === hoverTab && id === hoverId) return;
  if (hoverTab) {
    $$(`#view-${hoverTab} .is-linked`).forEach((el) => el.classList.remove('is-linked'));
  }
  const prevTab = hoverTab;
  hoverId = id;
  hoverTab = id ? tab : null;
  if (id) {
    const key = id.toUpperCase();
    $$(`#view-${tab} [data-row-site="${CSS.escape(key)}"]`).forEach((el) => el.classList.add('is-linked'));
    $$(`#view-${tab} [data-site="${CSS.escape(id)}"]`).forEach((el) => el.classList.add('is-linked'));
  }
  // Ghost segment on the load bars while a deferred site is pointed at.
  for (const t of new Set([prevTab, tab].filter(Boolean))) {
    const ghost = t === hoverTab && id && $(`#view-${t} [data-ghost="${CSS.escape(id)}"]`) ? id : null;
    if (R[t] && R[t].ghost !== ghost && 'ghost' in R[t]) {
      R[t].ghost = ghost;
      redrawBars(t);
    }
  }
}

function redrawBars(tab) {
  if (tab === 'single' && R.single.last) {
    const old = $('#single-kpis');
    if (old) old.outerHTML = kpiStrip(R.single.last.view, R.single.ghost);
  }
  if (tab === 'fleet' && R.fleet.last) {
    const old = $('#fleet-vehicles');
    if (old) old.outerHTML = vehicleGrid(R.fleet.last.view, R.fleet.ghost);
  }
}

function hoverTarget(el) {
  const tabRoot = el.closest('[data-tabroot]');
  if (!tabRoot) return [null, null];
  const tab = tabRoot.dataset.tabroot;
  const res = el.closest('[data-site]');
  if (res) return [tab, res.dataset.site];
  const row = el.closest('[data-row-site]');
  if (row && row.dataset.rowSite) {
    // Map the typed ID back to the site's ID as the API returned it.
    const last = R[tab] && R[tab].last;
    const known = last ? (last.view.sitesIn || []).concat(last.view.completed || []) : [];
    const match = known.find((s) => s.id.toUpperCase() === row.dataset.rowSite);
    return [tab, match ? match.id : row.dataset.rowSite];
  }
  return [tab, null];
}

document.addEventListener('mouseover', (e) => {
  const [tab, id] = hoverTarget(e.target);
  setHover(tab, id);
});
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('[data-ghost]')) return;
  const [tab, id] = hoverTarget(e.target);
  setHover(tab, id);
});

/* -------------------------------------------------------------- events -- */

document.addEventListener('input', (e) => {
  const el = e.target;
  const path = el.dataset.path;
  if (!path) return;
  const tab = el.closest('[data-tabroot]').dataset.tabroot;
  setByPath(tab, path, el.value);
  const tr = el.closest('tr[data-k]');
  if (tr && /\.fill_pct$/.test(path)) {
    $('.badge-cell', tr).innerHTML = urgentBadge(isUrgentText(el.value));
  }
  if (tr && /\.id$/.test(path)) tr.dataset.rowSite = el.value.trim().toUpperCase();
  renderExpect(tab);
  scheduleRecalc(tab);
  save();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.path) {
    const tab = e.target.closest('[data-tabroot]').dataset.tabroot;
    recalc(tab);
  }
});

document.addEventListener('change', (e) => {
  const sel = e.target.closest('[data-scenario-select]');
  if (sel) TABS[sel.dataset.scenarioSelect].load(sel.dataset.scenarioSelect, sel.value);
});

document.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('.tab[data-tab]');
  if (tabBtn) { showTab(tabBtn.dataset.tab); return; }
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'reset') { resetAll(); return; }
  if (btn.dataset.action === 'clear-log') { S.log = []; renderLog(); save(); return; }
  if (btn.dataset.action === 'open-compare') { showTab('compare'); TABS.compare.load('compare', 'from-single'); return; }
  const tab = btn.dataset.tab;
  const action = btn.dataset.action;
  if (action === 'calc') recalc(tab, { kind: 'calc' });
  else if (action === 'add-site') addSite(tab);
  else if (action === 'remove-site') removeSite(tab, btn.dataset.k);
  else if (action === 'focus-field') focusField(tab, btn.dataset.field);
  else if (action === 'serviced') markServiced(tab, btn.dataset.id, btn.dataset.vehicle || null);
  else if (action === 'undo-serviced') undoServiced(tab, btn.dataset.k);
  else if (action === 'step') runStep(tab, Number(btn.dataset.step));
});

function nextSiteId(rows) {
  const used = new Set(rows.map((r) => r.id.trim().toUpperCase()));
  for (let c = 65; c <= 90; c++) {
    const id = String.fromCharCode(c);
    if (!used.has(id)) return id;
  }
  let n = rows.length + 1;
  while (used.has(`S${n}`)) n++;
  return `S${n}`;
}

function addSite(tab) {
  const st = S[tab];
  st.sites.push(siteRow({ id: nextSiteId(st.sites), name: '', material: '', fill_pct: '', load_kg: '', round_trip_min: '' }));
  TABS[tab].renderInputs();
  const rows = $$(`#view-${tab} .grid tbody tr`);
  const name = rows.length ? $('input[data-path$=".name"]', rows[rows.length - 1]) : null;
  if (name) name.focus();
  recalc(tab);
}

function removeSite(tab, k) {
  const st = S[tab];
  st.sites = st.sites.filter((r) => r.k !== k);
  TABS[tab].renderInputs();
  recalc(tab);
}

function findRow(rows, id) {
  const key = String(id).trim().toUpperCase();
  return rows.findIndex((r) => r.id.trim().toUpperCase() === key);
}

function markServiced(tab, id, vehicle = null) {
  const st = S[tab];
  const i = findRow(st.sites, id);
  if (i < 0) return;
  const [row] = st.sites.splice(i, 1);
  row.idx = i;
  if (vehicle) row.vehicle = vehicle;
  st.completed.push(row);
  TABS[tab].renderInputs();
  const where = vehicle ? `${vehicle}\u2019s run` : 'the run';
  recalc(tab, { kind: 'serviced', title: `Marked ${row.id.trim()} serviced${vehicle ? ` by ${vehicle}` : ''}: ${row.load_kg} kg and ${row.round_trip_min} min kept in ${where}` });
}

function undoServiced(tab, k) {
  const st = S[tab];
  const i = st.completed.findIndex((c) => c.k === k);
  if (i < 0) return;
  const [row] = st.completed.splice(i, 1);
  st.sites.splice(Math.min(row.idx ?? st.sites.length, st.sites.length), 0, row);
  delete row.idx;
  TABS[tab].renderInputs();
  recalc(tab, { kind: 'serviced', title: `Undid serviced mark on ${row.id.trim()}: back in the sites table` });
}

function setLimit(tab, key, value) {
  S[tab].limits[key] = value;
  const el = $(`#view-${tab} [data-path="limits.${key}"]`);
  if (el) el.value = value;
  renderExpect(tab);
  recalc(tab);
}

function runStep(tab, index) {
  const sc = scenarioById(TABS[tab].scenarios(), S[tab].scenario);
  if (sc.steps && sc.steps[index]) sc.steps[index].run(tab);
}

function loadScenario(tab, id, cause = null) {
  const st = S[tab];
  const sc = scenarioById(SINGLE_SCENARIOS, id);
  st.scenario = sc.id;
  st.sites = (S.defaults ? S.defaults.sites : CASE_SITES).map(siteRow);
  const lim = sc.limits || (S.defaults ? [S.defaults.limits.capacity_kg, S.defaults.limits.time_limit_min] : [50, 35]);
  st.limits = { capacity_kg: String(lim[0]), time_limit_min: String(lim[1]) };
  st.completed = [];
  TABS[tab].renderInputs();
  recalc(tab, cause || { kind: 'scenario', title: `Loaded scenario ${sc.label}` });
}

TABS.single.loadDefault = (tab, cause) => loadScenario(tab, 'start', cause);
TABS.single.load = loadScenario;
TABS.single.scenarios = () => SINGLE_SCENARIOS;
TABS.single.check = singleCheck;

async function resetAll() {
  const res = await api('/api/defaults');
  if (res.ok) S.defaults = res.data;
  for (const t of Object.keys(TABS)) {
    TABS[t].loadDefault(t, { kind: 'reset', title: 'Reset to starting data' });
  }
}

function showTab(tab) {
  S.tab = tab;
  save();
  $$('.tab[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  $$('.view').forEach((v) => { v.hidden = v.dataset.tabroot !== tab; });
}

/* ---------------------------------------------------------------- boot -- */

async function boot() {
  $('#brand-mark').innerHTML = icon('recycle');
  $('#reset-btn').insertAdjacentHTML('afterbegin', icon('rotate', 'i-sm'));
  const res = await api('/api/defaults');
  if (res.ok) S.defaults = res.data;
  const restored = restore();
  renderLog();
  for (const t of Object.keys(TABS)) {
    if (restored.has(t)) {
      TABS[t].renderInputs();
      recalc(t);
    } else {
      TABS[t].loadDefault(t, { kind: 'scenario', silent: true });
    }
  }
  showTab(S.tab);
}

boot();
