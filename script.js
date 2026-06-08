/* NightShift — Copyright (c) 2026 Indraneel Mandal. All Rights Reserved. */
"use strict";

/* ============================================================
   NightShift — a private, offline sleep & circadian tracker.
   Architecture:
     1. Constants & seed data
     2. Small utilities (DOM, time, math, storage)
     3. State (load / save / defaults)
     4. Analysis (duration, midpoints, debt, consistency, jetlag, efficiency, correlations)
     5. SVG chart builders
     6. View renderers
     7. Forms & interactions
     8. UI infrastructure (drawer, modal, toast, tooltip, tabs, theme, menu)
     9. Bootstrap
   Nothing leaves the browser. All data persists in localStorage.
   ============================================================ */

/* ---------- 1. CONSTANTS & SEED DATA ---------- */

const DB_KEY = "nightshift.v1";

const FACTORS = [
  { key: "caffeine", label: "Late caffeine", short: "Caffeine", icon: "caffeine" },
  { key: "screens",  label: "Pre-bed screens", short: "Screens", icon: "screens" },
  { key: "exercise", label: "Exercise", short: "Exercise", icon: "exercise", good: true },
  { key: "nap",      label: "Daytime nap", short: "Nap", icon: "nap" },
  { key: "alcohol",  label: "Alcohol", short: "Alcohol", icon: "alcohol" },
];

const ICONS = {
  caffeine: '<path d="M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Z"/><path d="M17 9h2.2a2.3 2.3 0 0 1 0 4.6H17" stroke-linecap="round"/><path d="M8 3.5c-.6 1 .6 1.6 0 2.6M12 3.5c-.6 1 .6 1.6 0 2.6" stroke-linecap="round"/>',
  screens: '<rect x="3" y="4.5" width="18" height="12" rx="1.6"/><line x1="9" y1="20" x2="15" y2="20" stroke-linecap="round"/><line x1="12" y1="16.5" x2="12" y2="20"/>',
  exercise: '<path d="M6.5 6.5l11 11" stroke-linecap="round"/><rect x="2.5" y="8" width="4" height="8" rx="1" transform="rotate(-45 4.5 12)"/><rect x="17.5" y="8" width="4" height="8" rx="1" transform="rotate(-45 19.5 12)"/>',
  nap: '<path d="M3 18h18" stroke-linecap="round"/><path d="M3 18v-3a3 3 0 0 1 3-3h7a4 4 0 0 1 4 4v2"/><path d="M7 12V9a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 12 9v3"/>',
  alcohol: '<path d="M6 3h12l-5 8v7" stroke-linecap="round" stroke-linejoin="round"/><line x1="9" y1="21" x2="15" y2="21" stroke-linecap="round"/>',
  avg: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
  debt: '<path d="M3 17l6-6 4 4 7-7" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 8h4v4" stroke-linecap="round" stroke-linejoin="round"/>',
  cons: '<path d="M3 12h3l2-7 4 14 2-7h6" stroke-linecap="round" stroke-linejoin="round"/>',
  eff: '<path d="M5.5 18a8 8 0 1 1 13 0" stroke-linecap="round"/><path d="M12 13l3.5-3.5" stroke-linecap="round"/><circle cx="12" cy="13" r="1.3" fill="currentColor" stroke="none"/>',
  sjl: '<path d="M4 9a8 8 0 0 1 13.7-3.3M18 3.5V6h-2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 15a8 8 0 0 1-13.7 3.3M6 20.5V18h2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  drift: '<path d="M3 16c3-4 6-4 9 0s6 4 9 0" stroke-linecap="round"/><circle cx="3" cy="16" r="1.3" fill="currentColor" stroke="none"/><circle cx="21" cy="16" r="1.3" fill="currentColor" stroke="none"/>',
};

const QUALITY_WORDS = ["", "Poor", "Fair", "Okay", "Good", "Excellent"];

const CHRONO_QUESTIONS = [
  { q: "If you were entirely free to plan your day, what time would you get up?",
    opts: [{ t: "Before 6:30 am", p: 5 }, { t: "6:30 – 7:45 am", p: 4 }, { t: "7:45 – 9:30 am", p: 3 }, { t: "9:30 – 11:00 am", p: 2 }, { t: "After 11:00 am", p: 1 }] },
  { q: "And what time would you choose to go to bed?",
    opts: [{ t: "Before 9:00 pm", p: 5 }, { t: "9:00 – 10:15 pm", p: 4 }, { t: "10:15 pm – 12:30 am", p: 3 }, { t: "12:30 – 1:45 am", p: 2 }, { t: "After 1:45 am", p: 1 }] },
  { q: "In the first half hour after waking, how alert do you feel?",
    opts: [{ t: "Very alert", p: 4 }, { t: "Fairly alert", p: 3 }, { t: "Fairly groggy", p: 2 }, { t: "Very groggy", p: 1 }] },
  { q: "At what time of day do you feel at your best?",
    opts: [{ t: "Early morning", p: 5 }, { t: "Late morning", p: 4 }, { t: "Afternoon", p: 3 }, { t: "Evening", p: 2 }, { t: "Late night", p: 1 }] },
  { q: "You've probably heard of \u201Cmorning\u201D and \u201Cevening\u201D people. Which feels truer?",
    opts: [{ t: "Definitely a morning person", p: 6 }, { t: "Rather more morning", p: 4 }, { t: "Rather more evening", p: 2 }, { t: "Definitely an evening person", p: 0 }] },
];

const CHRONO_TYPES = [
  { min: 21, icon: "\u{1F305}", label: "Definite morning lark", desc: "You rise easily and feel sharpest early. Protect your evenings \u2014 a consistent, earlier bedtime keeps this rhythm working for you." },
  { min: 17, icon: "\u2600\uFE0F", label: "Moderate morning type", desc: "You lean early. Mornings suit your focus; try to wind down before late-night momentum pushes your bedtime back." },
  { min: 12, icon: "\u26C5", label: "Intermediate type", desc: "You sit comfortably in the middle. You can flex either way \u2014 regular sleep and wake times matter more for you than the exact hour." },
  { min: 8,  icon: "\u{1F306}", label: "Moderate evening type", desc: "You lean late. Energy builds through the day. Where life allows, a slightly later, consistent schedule will feel most natural." },
  { min: 0,  icon: "\u{1F319}", label: "Definite evening owl", desc: "You come alive at night and mornings are hard. Consistency and morning light exposure can ease the daily friction." },
];

const DEFAULT_ROUTINE = [
  { id: "r1", text: "Dim the lights, cool the room", mins: 5 },
  { id: "r2", text: "Put screens away", mins: 10 },
  { id: "r3", text: "Herbal tea or a glass of water", mins: 5 },
  { id: "r4", text: "Read a few pages", mins: 15 },
  { id: "r5", text: "Slow breathing or a gentle stretch", mins: 5 },
];

function defaultSettings() {
  return {
    targetHours: 8,
    theme: "system",
    chronotype: null,
    routine: DEFAULT_ROUTINE.map((r) => ({ ...r })),
    reminder: { enabled: false, time: "23:00", note: "" },
  };
}

/* Seeded PRNG (mulberry32) so the demo dataset is believable and stable. */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSeedEntries() {
  const rnd = mulberry32(20260117);
  const pick = (p) => rnd() < p;
  const jitter = (n) => Math.round((rnd() - 0.5) * 2 * n);
  const entries = [];
  const today = startOfToday();
  const DAYS = 30;
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const wd = d.getDay(); // 0 Sun .. 6 Sat (wake day)
    const weekend = wd === 0 || wd === 6;

    let bed = weekend ? 25 * 60 + jitter(45) : 23 * 60 + 5 + jitter(35); // minutes (may exceed 1440 => past midnight)
    let wake = weekend ? 8 * 60 + 40 + jitter(45) : 6 * 60 + 55 + jitter(30);
    // Occasional rough night
    if (pick(0.12)) { bed += 60 + jitter(40); wake -= 25 + jitter(25); }

    bed = ((bed % 1440) + 1440) % 1440;
    wake = ((wake % 1440) + 1440) % 1440;

    const factors = {
      caffeine: pick(weekend ? 0.18 : 0.28),
      screens: pick(0.46),
      exercise: pick(weekend ? 0.34 : 0.42),
      nap: pick(weekend ? 0.22 : 0.1),
      alcohol: pick(weekend ? 0.32 : 0.14),
    };

    const dur = durationMin(bed, wake);
    // Quality correlates with duration & factors (gives the insights real signal).
    let q = 3.5 + (dur - 450) / 110;
    if (factors.caffeine) q -= 0.7;
    if (factors.alcohol) q -= 0.95;
    if (factors.screens) q -= 0.45;
    if (factors.nap) q -= 0.15;
    if (factors.exercise) q += 0.55;
    q += (rnd() - 0.5) * 0.9;
    q = clamp(Math.round(q), 1, 5);

    const notes = ["", "", "", "Woke once but fell back quickly.", "Felt rested.", "Restless, mind racing.", "Slept like a stone.", "", "Up early without an alarm."];
    entries.push({
      id: uid(),
      date: toISO(d),
      bedtime: toHM(bed),
      wake: toHM(wake),
      quality: q,
      factors,
      note: notes[Math.floor(rnd() * notes.length)],
    });
  }
  return entries;
}

/* ---------- 2. UTILITIES ---------- */

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }
function toISO(date) {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, "0"), d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function fromISO(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); }
function daysBetween(aISO, bISO) { return Math.round((fromISO(bISO) - fromISO(aISO)) / 86400000); }

function parseHM(hm) { const [h, m] = hm.split(":").map(Number); return h * 60 + m; }
function toHM(min) { const h = Math.floor(min / 60) % 24, m = min % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; }

function durationMin(bedMin, wakeMin) {
  let d = wakeMin - bedMin;
  if (d <= 0) d += 1440;
  return d;
}
function midpointClock(bedMin, durMin) { return (((bedMin + durMin / 2) % 1440) + 1440) % 1440; }

function fmtClock(min) {
  min = ((Math.round(min) % 1440) + 1440) % 1440;
  let h = Math.floor(min / 60), m = min % 60;
  const ap = h < 12 ? "AM" : "PM";
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2, "0")} ${ap}`;
}
function fmtClockShort(min) {
  min = ((Math.round(min) % 1440) + 1440) % 1440;
  let h = Math.floor(min / 60); const m = min % 60;
  const ap = h < 12 ? "AM" : "PM"; h = h % 12; if (h === 0) h = 12;
  return m === 0 ? `${h} ${ap}` : `${h}:${String(m).padStart(2, "0")} ${ap}`;
}
function fmtDur(min) { min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60), m = min % 60; return `${h}h ${String(m).padStart(2, "0")}m`; }
function fmtDurShort(min) { min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60), m = min % 60; return h === 0 ? `${m}m` : `${h}h ${String(m).padStart(2, "0")}m`; }

function svgIcon(name, cls = "icon") { return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`; }
function infoBtn(label, tip) {
  return `<button class="info info--sm" type="button" aria-label="About ${escapeHTML(label)}" data-tooltip="${escapeHTML(tip)}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16.5" stroke-linecap="round"/><circle cx="12" cy="7.7" r="0.6" fill="currentColor" stroke="none"/></svg></button>`;
}
function escapeHTML(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) * (r1 - r0)) / ((d1 - d0) || 1);

function mean(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }
function stdev(arr) { if (arr.length < 2) return 0; const m = mean(arr); return Math.sqrt(mean(arr.map((v) => (v - m) ** 2))); }

/* Circular statistics for clock times (minutes 0..1440). */
function circularMean(mins) {
  if (!mins.length) return 0;
  let sx = 0, sy = 0;
  for (const m of mins) { const a = (m / 1440) * 2 * Math.PI; sx += Math.cos(a); sy += Math.sin(a); }
  let ang = Math.atan2(sy / mins.length, sx / mins.length);
  if (ang < 0) ang += 2 * Math.PI;
  return (ang / (2 * Math.PI)) * 1440;
}
function circularDiff(a, b) { let d = Math.abs(a - b) % 1440; if (d > 720) d = 1440 - d; return d; }
/* Unwrap a clock value to sit near a reference (avoids midnight jump in line charts). */
function unwrapNear(value, ref) {
  let v = value;
  while (v - ref > 720) v -= 1440;
  while (ref - v > 720) v += 1440;
  return v;
}

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ---------- 3. STATE ---------- */

let state = { entries: [], settings: defaultSettings() };
const ui = { tab: "overview", window: 14, chrono: { step: 0, answers: [], showingResult: false } };

function sanitizeEntry(e) {
  if (!e || typeof e !== "object") return null;
  if (typeof e.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return null;
  if (typeof e.bedtime !== "string" || typeof e.wake !== "string") return null;
  const f = e.factors || {};
  return {
    id: e.id || uid(),
    date: e.date,
    bedtime: e.bedtime,
    wake: e.wake,
    quality: clamp(parseInt(e.quality, 10) || 3, 1, 5),
    factors: {
      caffeine: !!f.caffeine, screens: !!f.screens, exercise: !!f.exercise, nap: !!f.nap, alcohol: !!f.alcohol,
    },
    note: typeof e.note === "string" ? e.note.slice(0, 200) : "",
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) { seedFresh(); return; }
    const parsed = JSON.parse(raw);
    const entries = Array.isArray(parsed.entries) ? parsed.entries.map(sanitizeEntry).filter(Boolean) : [];
    const s = parsed.settings || {};
    state = {
      entries,
      settings: {
        ...defaultSettings(),
        ...s,
        reminder: { ...defaultSettings().reminder, ...(s.reminder || {}) },
        routine: Array.isArray(s.routine) && s.routine.length
          ? s.routine.map((r) => ({ id: r.id || uid(), text: String(r.text || "").slice(0, 80), mins: clamp(parseInt(r.mins, 10) || 5, 1, 180) }))
          : DEFAULT_ROUTINE.map((r) => ({ ...r })),
      },
    };
    // Note: an existing-but-empty log is respected (the user cleared it on purpose).
    // Fresh seeding only happens on true first run (no saved key), handled above.
  } catch (err) {
    console.warn("NightShift: could not read saved data, starting fresh.", err);
    seedFresh();
  }
}
function seedFresh() { state = { entries: buildSeedEntries(), settings: defaultSettings() }; }
function flushSave() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(state)); }
  catch (err) { /* storage unavailable or full */ }
}
const saveState = debounce(() => {
  try { localStorage.setItem(DB_KEY, JSON.stringify(state)); }
  catch (err) { toast("Couldn't save \u2014 storage may be full.", "error"); }
}, 120);

function sortedEntries() { return [...state.entries].sort((a, b) => a.date.localeCompare(b.date)); }

/* ---------- 4. ANALYSIS ---------- */

function decorate(e) {
  const bed = parseHM(e.bedtime), wakeM = parseHM(e.wake);
  const dur = durationMin(bed, wakeM);
  return { ...e, bed, wakeM, dur, mid: midpointClock(bed, dur), eff: effEstimate(e) * 100, wd: fromISO(e.date).getDay() };
}
function effEstimate(e) {
  let v = 0.86 + (e.quality - 3) * 0.025;
  if (e.factors.caffeine) v -= 0.04;
  if (e.factors.alcohol) v -= 0.055;
  if (e.factors.screens) v -= 0.02;
  if (e.factors.nap) v -= 0.012;
  if (e.factors.exercise) v += 0.02;
  return clamp(v, 0.7, 0.98);
}
function windowFilter(decorated, days) {
  if (!days) return decorated;
  if (!decorated.length) return [];
  const latest = decorated[decorated.length - 1].date;
  const cutISO = toISO(addDays(fromISO(latest), -(days - 1)));
  return decorated.filter((e) => e.date >= cutISO);
}
function runningDebtSeries(win, targetMin) {
  let debt = 0; const out = [];
  for (const e of win) { debt = Math.max(0, debt + (targetMin - e.dur)); out.push({ date: e.date, debt }); }
  return out;
}
function consistencyScore(win) {
  if (win.length < 2) return null;
  const mids = win.map((e) => e.mid);
  const ref = mids.slice().sort((a, b) => a - b)[Math.floor(mids.length / 2)];
  const unwrapped = mids.map((m) => unwrapNear(m, ref));
  const sd = stdev(unwrapped);
  return { score: clamp(Math.round(100 - sd / 1.8), 0, 100), sd };
}
function socialJetlag(win) {
  const weekday = win.filter((e) => e.wd >= 1 && e.wd <= 5).map((e) => e.mid);
  const weekend = win.filter((e) => e.wd === 0 || e.wd === 6).map((e) => e.mid);
  if (weekday.length < 2 || weekend.length < 2) return null;
  return { min: circularDiff(circularMean(weekend), circularMean(weekday)), weekday: circularMean(weekday), weekend: circularMean(weekend) };
}
function consistencyBand(score) {
  if (score >= 85) return "Very steady";
  if (score >= 70) return "Steady";
  if (score >= 50) return "Variable";
  return "Irregular";
}

function computeMetrics(days) {
  const all = sortedEntries().map(decorate);
  const target = state.settings.targetHours * 60;
  const win = windowFilter(all, days);
  // Previous comparable window for deltas.
  let prev = [];
  if (days && all.length) {
    const latest = fromISO(all[all.length - 1].date);
    const start = toISO(addDays(latest, -(days * 2 - 1)));
    const end = toISO(addDays(latest, -days));
    prev = all.filter((e) => e.date >= start && e.date <= end);
  }
  const debtSeries = runningDebtSeries(win, target);
  const cons = consistencyScore(win);
  const sjl = socialJetlag(win);
  return {
    target,
    targetH: state.settings.targetHours,
    count: win.length,
    win, all,
    avgDur: win.length ? mean(win.map((e) => e.dur)) : null,
    prevAvgDur: prev.length ? mean(prev.map((e) => e.dur)) : null,
    debtSeries,
    currentDebt: debtSeries.length ? debtSeries[debtSeries.length - 1].debt : 0,
    consistency: cons ? cons.score : null,
    consistencySd: cons ? cons.sd : null,
    eff: win.length ? mean(win.map((e) => e.eff)) : null,
    prevEff: prev.length ? mean(prev.map((e) => e.eff)) : null,
    sjl,
  };
}

function computeCorrelations() {
  const all = sortedEntries().map(decorate);
  const rows = [];
  for (const f of FACTORS) {
    const withF = all.filter((e) => e.factors[f.key]);
    const woF = all.filter((e) => !e.factors[f.key]);
    if (withF.length < 2 || woF.length < 2) continue;
    const dq = mean(withF.map((e) => e.quality)) - mean(woF.map((e) => e.quality));
    const dd = mean(withF.map((e) => e.dur)) - mean(woF.map((e) => e.dur));
    rows.push({ ...f, dq, dd, nWith: withF.length });
  }
  rows.sort((a, b) => Math.abs(b.dq) - Math.abs(a.dq));
  return rows;
}

/* ---------- 5. SVG CHART BUILDERS ---------- */

function themeColors() {
  const cs = getComputedStyle(document.documentElement);
  const g = (n) => cs.getPropertyValue(n).trim();
  return {
    accent: g("--accent"), accentBright: g("--accent-bright"), accentText: g("--accent-text"),
    dawn: g("--accent-2"), dawnSoft: g("--accent-2-soft"),
    text: g("--text"), muted: g("--text-muted"), subtle: g("--text-subtle"),
    line: g("--line"), lineStrong: g("--line-strong"),
    surface: g("--surface"), surface3: g("--surface-3"),
    success: g("--success"), danger: g("--danger"),
  };
}

function emptyChart(msg) {
  return `<div class="chart-empty">${svgIcon("drift")}<span>${escapeHTML(msg)}</span></div>`;
}

/* Per-night sleep timeline on a 6pm -> 6pm axis. */
function chartTimeline(decorated, c) {
  const rows = decorated.slice(-10).reverse();
  if (!rows.length) return emptyChart("Log a night to see your timeline.");
  const W = 660, PL = 58, PR = 14, PT = 6, PB = 26, rowH = 26;
  const H = rows.length * rowH + PT + PB;
  const x0 = 1080, x1 = 2520;
  const sx = scale(x0, x1, PL, W - PR);
  const ax = (m) => (m < 1080 ? m + 1440 : m);
  const ticks = [1080, 1260, 1440, 1620, 1800, 1980, 2160, 2340, 2520];
  const labelTicks = [1080, 1440, 1800, 2160, 2520];

  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sleep timeline for the last ${rows.length} nights.">`;
  s += `<defs><linearGradient id="tlg" gradientUnits="userSpaceOnUse" x1="${sx(x0)}" y1="0" x2="${sx(x1)}" y2="0">
    <stop offset="0" stop-color="${c.accent}"/><stop offset="0.55" stop-color="${c.accentBright}"/><stop offset="1" stop-color="${c.dawn}"/></linearGradient></defs>`;
  // gridlines
  for (const t of ticks) {
    const x = sx(t);
    s += `<line class="grid-line" x1="${x}" y1="${PT}" x2="${x}" y2="${H - PB}"/>`;
  }
  // bars
  rows.forEach((e, i) => {
    const y = PT + i * rowH;
    const by = y + 5, bh = rowH - 12;
    let xb = sx(ax(e.bed)), xw = sx(ax(e.wakeM));
    if (xw < xb) { const t = xb; xb = xw; xw = t; }
    const d = fromISO(e.date);
    const tip = `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()} · ${fmtClock(e.bed)}–${fmtClock(e.wakeM)} · ${fmtDur(e.dur)} · quality ${e.quality}/5`;
    s += `<g class="night-bar" data-tooltip="${escapeHTML(tip)}">`;
    s += `<rect x="${PL}" y="${by}" width="${W - PR - PL}" height="${bh}" rx="${bh / 2}" fill="${c.surface3}"/>`;
    s += `<rect class="night-bar__seg" x="${xb}" y="${by}" width="${Math.max(2, xw - xb)}" height="${bh}" rx="${bh / 2}" fill="url(#tlg)"/>`;
    s += `<text x="${PL - 10}" y="${by + bh / 2 + 3.5}" text-anchor="end" class="axis-text" fill="${c.muted}">${DOW[d.getDay()]} ${d.getDate()}</text>`;
    s += `</g>`;
  });
  // axis labels
  for (const t of labelTicks) {
    s += `<text x="${sx(t)}" y="${H - 8}" text-anchor="middle" class="axis-text">${fmtClockShort(t)}</text>`;
  }
  s += `</svg>`;
  return s;
}

/* Average duration by weekday (Mon..Sun). */
function chartWeekly(win, target, c) {
  if (win.length < 1) return emptyChart("Not enough nights yet.");
  const order = [1, 2, 3, 4, 5, 6, 0];
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const data = order.map((wd) => {
    const subset = win.filter((e) => e.wd === wd);
    return subset.length ? mean(subset.map((e) => e.dur)) : null;
  });
  const targetMin = target;
  const maxV = Math.max(targetMin + 60, ...data.filter((v) => v != null), 480);
  const W = 660, PL = 36, PR = 14, PT = 14, PB = 26;
  const H = 230;
  const sy = scale(0, maxV / 60, H - PB, PT);
  const band = (W - PL - PR) / 7;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Average sleep duration by day of week.">`;
  s += `<defs><linearGradient id="wkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.accentBright}"/><stop offset="1" stop-color="${c.accent}"/></linearGradient>
        <linearGradient id="wkgw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.dawnSoft}"/><stop offset="1" stop-color="${c.dawn}"/></linearGradient></defs>`;
  // y gridlines (every 2h)
  for (let h = 0; h <= maxV / 60; h += 2) {
    const y = sy(h);
    s += `<line class="grid-line" x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}"/>`;
    s += `<text x="${PL - 8}" y="${y + 3}" text-anchor="end" class="axis-text">${h}h</text>`;
  }
  // target line
  const ty = sy(targetMin / 60);
  s += `<line class="target-line" x1="${PL}" y1="${ty}" x2="${W - PR}" y2="${ty}"/>`;
  s += `<text x="${W - PR}" y="${ty - 6}" text-anchor="end" class="target-text">target ${(targetMin / 60).toFixed(1)}h</text>`;
  // bars
  data.forEach((v, i) => {
    const cx = PL + band * i + band / 2;
    const bw = Math.min(38, band * 0.56);
    const weekend = order[i] === 0 || order[i] === 6;
    if (v == null) {
      s += `<rect x="${cx - bw / 2}" y="${H - PB - 6}" width="${bw}" height="6" rx="3" fill="${c.surface3}"/>`;
    } else {
      const y = sy(v / 60), h = (H - PB) - y;
      const tip = `${labels[i]} · avg ${fmtDur(v)} across ${win.filter((e) => e.wd === order[i]).length} night(s)`;
      s += `<rect class="bar-rect" x="${cx - bw / 2}" y="${y}" width="${bw}" height="${Math.max(2, h)}" rx="6" fill="url(#${weekend ? "wkgw" : "wkg"})" data-tooltip="${escapeHTML(tip)}"/>`;
    }
    s += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="axis-text" fill="${weekend ? c.dawn : c.subtle}">${labels[i]}</text>`;
  });
  s += `</svg>`;
  return s;
}

/* Sleep midpoint over time (circadian drift). */
function chartDrift(win, c) {
  if (win.length < 2) return emptyChart("A few more nights and your rhythm will appear.");
  const mids = win.map((e) => e.mid);
  const ref = mids.slice().sort((a, b) => a - b)[Math.floor(mids.length / 2)];
  const pts = win.map((e, i) => ({ i, y: unwrapNear(e.mid, ref), e }));
  const ys = pts.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const padY = Math.max(45, (hi - lo) * 0.25); lo -= padY; hi += padY;
  const W = 660, PL = 52, PR = 16, PT = 14, PB = 26, H = 230;
  const sx = scale(0, Math.max(1, pts.length - 1), PL, W - PR);
  const sy = scale(lo, hi, H - PB, PT);

  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sleep midpoint over time.">`;
  s += `<defs><linearGradient id="dfg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.accent}" stop-opacity="0.28"/><stop offset="1" stop-color="${c.accent}" stop-opacity="0"/></linearGradient></defs>`;
  // y gridlines at round clock hours
  const startH = Math.ceil(lo / 60), endH = Math.floor(hi / 60);
  for (let h = startH; h <= endH; h++) {
    if ((h - startH) % 1 !== 0) continue;
    const y = sy(h * 60);
    s += `<line class="grid-line" x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}"/>`;
    s += `<text x="${PL - 8}" y="${y + 3}" text-anchor="end" class="axis-text">${fmtClockShort(h * 60)}</text>`;
  }
  // area + line
  const linePts = pts.map((p) => `${sx(p.i)},${sy(p.y)}`).join(" ");
  const areaPts = `${sx(0)},${H - PB} ${linePts} ${sx(pts.length - 1)},${H - PB}`;
  s += `<polygon points="${areaPts}" fill="url(#dfg)"/>`;
  s += `<polyline points="${linePts}" fill="none" stroke="${c.accent}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  // dots
  pts.forEach((p) => {
    const weekend = p.e.wd === 0 || p.e.wd === 6;
    const d = fromISO(p.e.date);
    const tip = `${DOW[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()} · midpoint ${fmtClock(p.e.mid)}${weekend ? " · weekend" : ""}`;
    s += `<circle class="dot" cx="${sx(p.i)}" cy="${sy(p.y)}" r="${weekend ? 4.5 : 3.5}" fill="${weekend ? c.dawn : c.accent}" stroke="${c.surface}" stroke-width="1.5" data-tooltip="${escapeHTML(tip)}"/>`;
  });
  s += `</svg>`;
  return s;
}

/* Running sleep-debt area chart. */
function chartDebt(series, c) {
  if (series.length < 2) return emptyChart("Track a few nights to see debt build or clear.");
  const ys = series.map((p) => p.debt / 60);
  const maxV = Math.max(1, Math.ceil(Math.max(...ys) + 0.5));
  const W = 660, PL = 40, PR = 16, PT = 16, PB = 26, H = 230;
  const sx = scale(0, Math.max(1, series.length - 1), PL, W - PR);
  const sy = scale(0, maxV, H - PB, PT);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative sleep debt over time.">`;
  s += `<defs><linearGradient id="dbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.dawn}" stop-opacity="0.34"/><stop offset="1" stop-color="${c.dawn}" stop-opacity="0"/></linearGradient></defs>`;
  for (let h = 0; h <= maxV; h += Math.max(1, Math.round(maxV / 4))) {
    const y = sy(h);
    s += `<line class="grid-line" x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}"/>`;
    s += `<text x="${PL - 8}" y="${y + 3}" text-anchor="end" class="axis-text">${h}h</text>`;
  }
  const linePts = series.map((p, i) => `${sx(i)},${sy(p.debt / 60)}`).join(" ");
  s += `<polygon points="${sx(0)},${H - PB} ${linePts} ${sx(series.length - 1)},${H - PB}" fill="url(#dbg)"/>`;
  s += `<polyline points="${linePts}" fill="none" stroke="${c.dawn}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
  series.forEach((p, i) => {
    if (series.length > 22 && i % 2 === 1) return;
    const d = fromISO(p.date);
    const tip = `${MON[d.getMonth()]} ${d.getDate()} · ${p.debt < 6 ? "caught up" : fmtDur(p.debt) + " behind"}`;
    s += `<circle class="dot" cx="${sx(i)}" cy="${sy(p.debt / 60)}" r="3" fill="${c.dawn}" stroke="${c.surface}" stroke-width="1.4" data-tooltip="${escapeHTML(tip)}"/>`;
  });
  s += `</svg>`;
  return s;
}

/* ---------- 6. VIEW RENDERERS ---------- */

function animateValue(el, to, fmt, dur = 850) {
  if (!el) return;
  if (reducedMotion()) { el.textContent = fmt(to); return; }
  const start = performance.now();
  function tick(now) {
    const p = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(to * e);
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function renderMetrics(m) {
  const grid = $("#metricsGrid");
  const dash = "\u2014";
  const cards = [];

  // Average sleep
  let avgDelta = "";
  if (m.avgDur != null && m.prevAvgDur != null) {
    const d = Math.round(m.avgDur - m.prevAvgDur);
    const cls = d > 4 ? "good" : d < -4 ? "bad" : "flat";
    const sign = d > 0 ? "+" : d < 0 ? "\u2212" : "";
    avgDelta = `<span class="metric__delta ${cls}">${sign}${fmtDurShort(Math.abs(d))}</span> vs previous`;
  } else { avgDelta = "in this window"; }
  cards.push({
    icon: "avg", label: "Avg sleep", id: "mv-avg",
    anim: m.avgDur != null ? { to: m.avgDur, fmt: (v) => fmtDur(v) } : null,
    text: m.avgDur != null ? fmtDur(m.avgDur) : dash, unit: "",
    sub: m.avgDur != null ? `target ${m.targetH}h · ${avgDelta}` : "no nights logged yet",
  });

  // Sleep debt
  const debtH = m.currentDebt / 60;
  let debtSub, debtClass;
  if (m.count === 0) { debtSub = "no nights logged yet"; debtClass = "flat"; }
  else if (m.currentDebt < 12) { debtSub = `<span class="metric__delta good">rested</span> at or above target`; }
  else if (debtH < 3) { debtSub = `<span class="metric__delta warn">mild</span> below your target`; }
  else if (debtH < 6) { debtSub = `<span class="metric__delta warn">building</span> below your target`; }
  else { debtSub = `<span class="metric__delta bad">high</span> well below target`; }
  cards.push({
    icon: "debt", label: "Sleep debt", id: "mv-debt",
    anim: m.count ? { to: debtH, fmt: (v) => v.toFixed(1) } : null,
    text: m.count ? debtH.toFixed(1) : dash, unit: m.count ? "h" : "",
    sub: debtSub,
  });

  // Consistency
  cards.push({
    icon: "cons", label: "Consistency", id: "mv-cons",
    anim: m.consistency != null ? { to: m.consistency, fmt: (v) => String(Math.round(v)) } : null,
    text: m.consistency != null ? String(m.consistency) : dash, unit: m.consistency != null ? "%" : "",
    sub: m.consistency != null ? consistencyBand(m.consistency) + " bedtimes" : "needs 2+ nights",
    tip: "How tightly your sleep midpoints cluster. Higher means a steadier body clock.",
  });

  // Efficiency (estimated)
  let effDelta = "estimated";
  if (m.eff != null && m.prevEff != null) {
    const d = Math.round(m.eff - m.prevEff);
    const cls = d > 0 ? "good" : d < 0 ? "bad" : "flat";
    const sign = d > 0 ? "+" : d < 0 ? "\u2212" : "";
    effDelta = `est. · <span class="metric__delta ${cls}">${sign}${Math.abs(d)}%</span>`;
  }
  cards.push({
    icon: "eff", label: "Efficiency", id: "mv-eff",
    anim: m.eff != null ? { to: m.eff, fmt: (v) => String(Math.round(v)) } : null,
    text: m.eff != null ? String(Math.round(m.eff)) : dash, unit: m.eff != null ? "%" : "",
    sub: m.eff != null ? effDelta : "no nights logged yet",
    tip: "A rough estimate from your quality ratings and factors \u2014 not a clinical measurement of time asleep vs in bed.",
  });

  // Social jetlag
  cards.push({
    icon: "sjl", label: "Social jetlag", id: "mv-sjl",
    anim: m.sjl ? { to: m.sjl.min, fmt: (v) => fmtDurShort(v) } : null,
    text: m.sjl ? fmtDurShort(m.sjl.min) : dash, unit: "",
    sub: m.sjl ? "weekday vs weekend midpoint" : "needs 2+ weekday & weekend",
    tip: "The gap between your typical weekday and weekend sleep midpoints. A large gap is like jet-lagging yourself each week.",
  });

  grid.innerHTML = cards.map((card, i) => `
    <article class="metric reveal" style="--d:${i}">
      <div class="metric__label">${svgIcon(card.icon)}<span>${card.label}</span>${card.tip ? infoBtn(card.label, card.tip) : ""}</div>
      <div class="metric__value"><span id="${card.id}">${card.text}</span>${card.unit ? `<small>${card.unit}</small>` : ""}</div>
      <div class="metric__sub">${card.sub}</div>
    </article>`).join("");

  cards.forEach((card) => { if (card.anim) animateValue($("#" + card.id), card.anim.to, card.anim.fmt); });
}

function renderCharts(m) {
  const c = themeColors();
  $("#chartTimeline").innerHTML = chartTimeline(m.win, c);
  $("#chartWeekly").innerHTML = chartWeekly(m.win, m.target, c);
  $("#chartDrift").innerHTML = chartDrift(m.win, c);
  $("#chartDebt").innerHTML = chartDebt(m.debtSeries, c);
}

function renderReminderBanner() {
  const host = $("#overviewContent");
  const existing = $("#reminderBanner");
  if (existing) existing.remove();
  const r = state.settings.reminder;
  if (!r.enabled) return;
  const total = state.settings.routine.reduce((a, b) => a + b.mins, 0);
  const start = ((parseHM(r.time) - total) % 1440 + 1440) % 1440;
  const banner = document.createElement("div");
  banner.id = "reminderBanner";
  banner.className = "reminder-banner";
  banner.innerHTML = `${svgIcon("avg")}<div><strong class="reminder-banner__time">Begin winding down at ${fmtClock(start)}</strong>
    <div class="reminder-banner__note">Bedtime ${fmtClock(parseHM(r.time))}${r.note ? " \u00b7 " + escapeHTML(r.note) : ""}</div></div>`;
  host.insertBefore(banner, host.firstChild);
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still up? Here's your sleep picture.";
  if (h < 12) return "Good morning. Here's how you've been resting.";
  if (h < 18) return "Good afternoon. A quiet read on your sleep.";
  return "Good evening. Here's how you've been resting.";
}

function renderOverview() {
  const m = computeMetrics(ui.window);
  $("#overviewSubtitle").textContent = greeting();
  renderMetrics(m);
  renderCharts(m);
  renderReminderBanner();
}

function renderLog() {
  const list = $("#logList");
  const empty = $("#logEmpty");
  const entries = sortedEntries().reverse().map(decorate);
  $("#logCount").textContent = entries.length
    ? `${entries.length} night${entries.length === 1 ? "" : "s"} recorded \u00b7 tap any to edit`
    : "Every night you've recorded.";
  if (!entries.length) { list.innerHTML = ""; list.hidden = true; empty.hidden = false; return; }
  list.hidden = false; empty.hidden = true;
  list.innerHTML = entries.map((e) => {
    const d = fromISO(e.date);
    const chips = FACTORS.filter((f) => e.factors[f.key]).map((f) =>
      `<span class="mini-chip">${svgIcon(f.icon)}${f.short}</span>`).join("");
    const stars = [1, 2, 3, 4, 5].map((n) =>
      `<span class="s"><svg viewBox="0 0 24 24" class="${n <= e.quality ? "star-on" : "star-off"}" stroke-width="1.5"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 18.9 6.1 20.5l1.3-6.6L2.5 9.4l6.6-.8z"/></svg></span>`).join("");
    return `<button class="entry" type="button" data-edit="${e.id}">
      <div class="entry__date">
        <div class="entry__day">${d.getDate()}</div>
        <div class="entry__mon">${MON[d.getMonth()]}</div>
        <div class="entry__weekday">${DOW[d.getDay()]}</div>
      </div>
      <div class="entry__main">
        <div class="entry__times"><span>${fmtClock(e.bed)}</span><span class="arrow">\u2192</span><span>${fmtClock(e.wakeM)}</span></div>
        <div class="entry__dur">${fmtDur(e.dur)}<small>${e.eff.toFixed(0)}% est. efficiency</small></div>
        ${chips ? `<div class="entry__chips">${chips}</div>` : ""}
      </div>
      <div class="entry__right">
        <div class="entry__stars" aria-label="quality ${e.quality} of 5">${stars}</div>
        ${e.note ? `<div class="entry__note">${escapeHTML(e.note)}</div>` : ""}
      </div>
    </button>`;
  }).join("");
}

function renderCorrelations() {
  const host = $("#correlationsList");
  const rows = computeCorrelations();
  if (!rows.length) { host.innerHTML = `<div class="corr-empty">Log a handful more nights \u2014 with and without each factor \u2014 and patterns will appear here.</div>`; return; }
  const top = rows[0];
  const dir = top.dq >= 0 ? "higher" : "lower";
  const takeaway = `<p class="corr__takeaway">On nights with <strong>${escapeHTML(top.label.toLowerCase())}</strong>, your sleep quality was about <strong>${Math.abs(top.dq).toFixed(1)} ${dir}</strong>.</p>`;
  host.innerHTML = takeaway + rows.map((r) => {
    const pos = r.dq >= 0;
    const pct = clamp(Math.abs(r.dq) / 2, 0, 1) * 50; // half-width max
    const fill = pos
      ? `left:50%;width:${pct}%`
      : `left:${50 - pct}%;width:${pct}%`;
    const durSign = r.dd >= 0 ? "+" : "\u2212";
    return `<div class="corr">
      <div class="corr__name">${svgIcon(r.icon)}<span>${r.label}</span></div>
      <div class="corr__bar"><span class="corr__bar-mid"></span><span class="corr__fill ${pos ? "pos" : "neg"}" style="${fill}"></span></div>
      <div class="corr__val ${pos ? "pos" : "neg"}">
        <span class="q">${pos ? "+" : "\u2212"}${Math.abs(r.dq).toFixed(1)} quality</span>
        <span class="d">${durSign}${fmtDurShort(Math.abs(r.dd))} sleep</span>
      </div>
    </div>`;
  }).join("");
}

function renderChronoResult() {
  const host = $("#chronotypeResult");
  const ct = state.settings.chronotype;
  if (!ct) {
    host.innerHTML = `<p class="chrono-card__none">Take a quick five-question check to see whether you lean lark or owl \u2014 useful context for your timing.</p>`;
    $("#openChronotype").textContent = "Take the 5-question check";
    return;
  }
  const pct = clamp(((ct.score - 5) / 20) * 100, 0, 100);
  host.innerHTML = `<div class="chrono-card">
    <div class="chrono-card__icon" aria-hidden="true">${ct.icon}</div>
    <div class="chrono-card__label">${escapeHTML(ct.label)}</div>
    <div class="cq__meter"><span class="cq__meter-pin" style="left:${pct}%"></span></div>
    <div class="cq__meter-labels"><span>Night owl</span><span>Morning lark</span></div>
    <p class="chrono-card__desc">${escapeHTML(ct.desc)}</p>
  </div>`;
  $("#openChronotype").textContent = "Retake the check";
}

function renderRoutine() {
  const host = $("#routineList");
  const r = state.settings.routine;
  const total = r.reduce((a, b) => a + b.mins, 0);
  $("#windDownTotal").textContent = `${total} min`;
  if (!r.length) { host.innerHTML = `<li class="routine__empty">No steps yet \u2014 add a calming step below.</li>`; return; }
  host.innerHTML = r.map((step, i) => `
    <li class="routine__item" data-id="${step.id}" draggable="true">
      <button class="routine__handle" type="button" aria-label="Reorder ${escapeHTML(step.text)}. Use arrow keys to move." data-handle="${step.id}">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.4" fill="currentColor" stroke="none"/></svg>
      </button>
      <span class="routine__num">${i + 1}</span>
      <span class="routine__text">${escapeHTML(step.text)}</span>
      <span class="routine__mins">${step.mins}m</span>
      <button class="routine__del" type="button" aria-label="Remove ${escapeHTML(step.text)}" data-del="${step.id}">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" stroke-linecap="round"/><line x1="18" y1="6" x2="6" y2="18" stroke-linecap="round"/></svg>
      </button>
    </li>`).join("");
}

function renderSettingsValues() {
  const t = state.settings.targetHours;
  $("#targetValue").textContent = t.toFixed(1);
  $("#targetRange").value = String(t);
  $$("[data-theme-choice]").forEach((b) => {
    const on = b.dataset.themeChoice === state.settings.theme;
    b.classList.toggle("is-active", on);
    if (on) b.setAttribute("aria-pressed", "true"); else b.removeAttribute("aria-pressed");
  });
  // data stats
  const n = state.entries.length;
  $("#statNights").textContent = String(n);
  let span = 0;
  if (n > 1) { const s = sortedEntries(); span = daysBetween(s[0].date, s[s.length - 1].date) + 1; }
  else if (n === 1) span = 1;
  $("#statSpan").textContent = String(span);
  const bytes = new Blob([JSON.stringify(state)]).size;
  $("#statSize").textContent = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

/* Re-render everything that depends on the data (cheap; containers exist even when hidden). */
function dataChanged() {
  saveState();
  renderOverview();
  renderLog();
  renderCorrelations();
  renderRoutine();
  renderChronoResult();
  renderSettingsValues();
}

/* ---------- 7. FORMS & INTERACTIONS ---------- */

let editingId = null;
let formQuality = null;
const formFactors = { caffeine: false, screens: false, exercise: false, nap: false, alcohol: false };

function openEntry(id) {
  editingId = id || null;
  const form = $("#entryForm");
  form.reset();
  clearErrors();
  const del = $("#deleteEntryBtn");

  if (id) {
    const e = state.entries.find((x) => x.id === id);
    if (!e) return;
    $("#drawerTitle").textContent = "Edit night";
    $("#entryId").value = e.id;
    $("#fDate").value = e.date;
    $("#fBed").value = e.bedtime;
    $("#fWake").value = e.wake;
    setQuality(e.quality);
    FACTORS.forEach((f) => setFactor(f.key, !!e.factors[f.key]));
    $("#fNote").value = e.note || "";
    del.hidden = false;
  } else {
    $("#drawerTitle").textContent = "Log a night";
    $("#entryId").value = "";
    $("#fDate").value = toISO(startOfToday());
    $("#fBed").value = "23:00";
    $("#fWake").value = "07:00";
    setQuality(null);
    FACTORS.forEach((f) => setFactor(f.key, false));
    del.hidden = true;
  }
  $("#fDate").max = toISO(startOfToday());
  updateDurationReadout();
  openDrawer($("#entryDrawer"));
}

function setQuality(v) {
  formQuality = v;
  const stars = $$("#qualityRating .rating__star");
  stars.forEach((s) => {
    const val = Number(s.dataset.val);
    const on = v != null && val <= v;
    s.classList.toggle("on", on);
    s.setAttribute("aria-checked", v === val ? "true" : "false");
    s.tabIndex = (v === val || (v == null && val === 1)) ? 0 : -1;
  });
  $("#qualityLabel").textContent = v ? QUALITY_WORDS[v] : "Tap to rate";
}

function setFactor(key, on) {
  formFactors[key] = on;
  const chip = $(`#factorChips .chip[data-factor="${key}"]`);
  if (chip) chip.setAttribute("aria-pressed", on ? "true" : "false");
}

function updateDurationReadout() {
  const bed = $("#fBed").value, wake = $("#fWake").value;
  const out = $("#durationReadout .duration-readout__num");
  if (!bed || !wake) { out.textContent = "\u2014"; return; }
  const dur = durationMin(parseHM(bed), parseHM(wake));
  out.textContent = fmtDur(dur);
}

function clearErrors() {
  ["errDate", "errBed", "errWake", "errQuality"].forEach((id) => { const el = $("#" + id); el.textContent = ""; el.classList.remove("show"); });
  ["fDate", "fBed", "fWake"].forEach((id) => $("#" + id).removeAttribute("aria-invalid"));
}
function showError(inputId, errId, msg) {
  const err = $("#" + errId); err.textContent = msg; err.classList.add("show");
  if (inputId) $("#" + inputId).setAttribute("aria-invalid", "true");
}

function saveEntry(ev) {
  ev.preventDefault();
  clearErrors();
  const date = $("#fDate").value, bed = $("#fBed").value, wake = $("#fWake").value;
  let firstBad = null;
  if (!date) { showError("fDate", "errDate", "Pick a date."); firstBad = firstBad || "fDate"; }
  else if (date > toISO(startOfToday())) { showError("fDate", "errDate", "That date is in the future."); firstBad = firstBad || "fDate"; }
  if (!bed) { showError("fBed", "errBed", "Add a bedtime."); firstBad = firstBad || "fBed"; }
  if (!wake) { showError("fWake", "errWake", "Add a wake time."); firstBad = firstBad || "fWake"; }
  if (bed && wake && parseHM(bed) === parseHM(wake)) { showError("fWake", "errWake", "Wake time must differ from bedtime."); firstBad = firstBad || "fWake"; }
  if (!formQuality) { showError(null, "errQuality", "Rate how you slept."); firstBad = firstBad || "qualityRating"; }
  if (firstBad) { const t = $("#" + firstBad) || $("#qualityRating .rating__star"); if (t.focus) t.focus(); return; }

  const payload = {
    date, bedtime: bed, wake,
    quality: formQuality,
    factors: { ...formFactors },
    note: $("#fNote").value.trim(),
  };

  let msg;
  if (editingId) {
    const e = state.entries.find((x) => x.id === editingId);
    Object.assign(e, payload);
    msg = "Night updated.";
  } else {
    const clash = state.entries.find((x) => x.date === date);
    if (clash) { Object.assign(clash, payload); msg = `Updated your night of ${MON[fromISO(date).getMonth()]} ${fromISO(date).getDate()}.`; }
    else { state.entries.push({ id: uid(), ...payload }); msg = "Night saved."; }
  }
  dataChanged();
  closeDrawer($("#entryDrawer"));
  toast(msg, "success");
}

function deleteEntry() {
  if (!editingId) return;
  const e = state.entries.find((x) => x.id === editingId);
  const d = e ? fromISO(e.date) : null;
  confirmDialog({
    title: "Delete this night?",
    text: `This removes your entry${d ? ` for ${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}` : ""}. This can't be undone.`,
    okLabel: "Delete night",
    danger: true,
    onOk: () => {
      state.entries = state.entries.filter((x) => x.id !== editingId);
      editingId = null;
      dataChanged();
      closeDrawer($("#entryDrawer"));
      toast("Night deleted.", "info");
    },
  });
}

/* Quality rating keyboard handling */
function qualityKey(ev) {
  const cur = formQuality || 0;
  let next = null;
  if (ev.key === "ArrowRight" || ev.key === "ArrowUp") next = clamp(cur + 1, 1, 5);
  else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") next = clamp(cur - 1, 1, 5);
  else if (ev.key === "Home") next = 1;
  else if (ev.key === "End") next = 5;
  else if (ev.key === " " || ev.key === "Enter") {
    const focused = document.activeElement;
    if (focused && focused.dataset.val) next = Number(focused.dataset.val);
  }
  if (next != null) {
    ev.preventDefault();
    setQuality(next);
    const star = $(`#qualityRating .rating__star[data-val="${next}"]`);
    if (star) star.focus();
  }
}

/* Routine builder */
function addRoutineStep(ev) {
  ev.preventDefault();
  const text = $("#routineText").value.trim();
  const mins = clamp(parseInt($("#routineMins").value, 10) || 5, 1, 120);
  if (!text) { $("#routineText").focus(); return; }
  state.settings.routine.push({ id: uid(), text: text.slice(0, 60), mins });
  $("#routineText").value = ""; $("#routineMins").value = "10";
  saveState(); renderRoutine(); renderReminderBanner();
  $("#routineText").focus();
}
function removeRoutineStep(id) {
  state.settings.routine = state.settings.routine.filter((r) => r.id !== id);
  saveState(); renderRoutine(); renderReminderBanner();
}
function moveRoutineStep(id, dir) {
  const arr = state.settings.routine;
  const i = arr.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  saveState(); renderRoutine(); renderReminderBanner();
  const h = $(`#routineList [data-handle="${id}"]`);
  if (h) h.focus();
}
function reorderRoutineFromDOM() {
  const ids = $$("#routineList .routine__item").map((li) => li.dataset.id);
  state.settings.routine.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  saveState(); renderRoutine(); renderReminderBanner();
}

/* Chronotype quiz */
function openChrono() {
  if (state.settings.chronotype) { ui.chrono.showingResult = true; }
  else { ui.chrono = { step: 0, answers: [], showingResult: false }; }
  renderChronoStep();
  openModal($("#chronoScrim"));
}
function chronoTypeFor(score) { return CHRONO_TYPES.find((t) => score >= t.min) || CHRONO_TYPES[CHRONO_TYPES.length - 1]; }

function renderChronoStep() {
  const body = $("#chronoBody");
  const back = $("#chronoBack"), next = $("#chronoNext"), prog = $("#chronoStep").parentElement;
  if (ui.chrono.showingResult) {
    const ct = state.settings.chronotype;
    const pct = clamp(((ct.score - 5) / 20) * 100, 0, 100);
    body.innerHTML = `<div class="cq__result">
      <div class="cq__result-icon" aria-hidden="true">${ct.icon}</div>
      <div class="cq__result-label">${escapeHTML(ct.label)}</div>
      <div class="cq__meter"><span class="cq__meter-pin" style="left:${pct}%"></span></div>
      <div class="cq__meter-labels"><span>Night owl</span><span>Morning lark</span></div>
      <p class="cq__result-desc">${escapeHTML(ct.desc)}</p>
    </div>`;
    $("#chronoTitle").textContent = "Your chronotype";
    prog.style.visibility = "hidden";
    back.textContent = "Retake"; back.disabled = false;
    next.textContent = "Done"; next.disabled = false;
    return;
  }
  prog.style.visibility = "visible";
  $("#chronoTitle").textContent = "Chronotype check";
  const step = ui.chrono.step;
  const Q = CHRONO_QUESTIONS[step];
  $("#chronoStep").textContent = String(step + 1);
  body.innerHTML = `<div class="cq">
    <p class="cq__question">${escapeHTML(Q.q)}</p>
    <div class="cq__options" role="radiogroup" aria-label="${escapeHTML(Q.q)}">
      ${Q.opts.map((o, i) => `<button class="cq__opt ${ui.chrono.answers[step] === i ? "selected" : ""}" type="button" role="radio" aria-checked="${ui.chrono.answers[step] === i}" data-opt="${i}">
        <span class="cq__radio"></span><span>${escapeHTML(o.t)}</span></button>`).join("")}
    </div></div>`;
  back.textContent = "Back"; back.disabled = step === 0;
  next.textContent = step === CHRONO_QUESTIONS.length - 1 ? "See result" : "Next";
  next.disabled = ui.chrono.answers[step] == null;
}
function chronoSelect(i) {
  ui.chrono.answers[ui.chrono.step] = i;
  renderChronoStep();
}
function chronoNext() {
  if (ui.chrono.showingResult) { closeModal($("#chronoScrim")); return; }
  if (ui.chrono.step < CHRONO_QUESTIONS.length - 1) { ui.chrono.step++; renderChronoStep(); return; }
  // finish
  const score = ui.chrono.answers.reduce((sum, ans, qi) => sum + CHRONO_QUESTIONS[qi].opts[ans].p, 0);
  const t = chronoTypeFor(score);
  state.settings.chronotype = { score, label: t.label, icon: t.icon, desc: t.desc };
  ui.chrono.showingResult = true;
  saveState(); renderChronoResult(); renderChronoStep();
  toast("Chronotype saved.", "success");
}
function chronoBack() {
  if (ui.chrono.showingResult) { ui.chrono = { step: 0, answers: [], showingResult: false }; renderChronoStep(); return; }
  if (ui.chrono.step > 0) { ui.chrono.step--; renderChronoStep(); }
}

/* Target setting */
function setTarget(v) {
  state.settings.targetHours = clamp(Math.round(v * 4) / 4, 5, 10);
  renderSettingsValues();
  saveState();
  renderOverview();
}

/* Export / Import / Reset */
function exportData() {
  const data = JSON.stringify({ app: "NightShift", version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `nightshift-backup-${toISO(startOfToday())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Backup downloaded.", "success");
}
function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const entries = Array.isArray(parsed.entries) ? parsed.entries.map(sanitizeEntry).filter(Boolean) : null;
      if (!entries) throw new Error("No valid entries found.");
      const s = parsed.settings || {};
      state = {
        entries,
        settings: {
          ...defaultSettings(), ...s,
          reminder: { ...defaultSettings().reminder, ...(s.reminder || {}) },
          routine: Array.isArray(s.routine) && s.routine.length
            ? s.routine.map((r) => ({ id: r.id || uid(), text: String(r.text || "").slice(0, 80), mins: clamp(parseInt(r.mins, 10) || 5, 1, 180) }))
            : DEFAULT_ROUTINE.map((r) => ({ ...r })),
        },
      };
      applyTheme(state.settings.theme);
      syncFormsFromState();
      dataChanged();
      toast(`Imported ${entries.length} night${entries.length === 1 ? "" : "s"}.`, "success");
    } catch (err) {
      toast("That file couldn't be read as NightShift data.", "error");
    }
  };
  reader.onerror = () => toast("Couldn't read that file.", "error");
  reader.readAsText(file);
}
function resetData() {
  confirmDialog({
    title: "Reset to sample data?",
    text: "This replaces your current log with NightShift's demo nights. Your existing entries in this browser will be permanently removed. Consider exporting a backup first.",
    okLabel: "Reset everything",
    danger: true,
    onOk: () => {
      seedFresh();
      applyTheme(state.settings.theme);
      syncFormsFromState();
      dataChanged();
      toast("Reset to sample data.", "info");
    },
  });
}

function syncFormsFromState() {
  const r = state.settings.reminder;
  $("#reminderEnabled").checked = !!r.enabled;
  $("#reminderTime").value = r.time || "23:00";
  $("#reminderNote").value = r.note || "";
}

/* ---------- 8. UI INFRASTRUCTURE ---------- */

/* Tabs */
function selectTab(name, focusPanel) {
  ui.tab = name;
  $$(".tab").forEach((t) => {
    const on = t.id === "tab-" + name;
    t.classList.toggle("is-active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
    t.tabIndex = on ? 0 : -1;
  });
  $$(".panel").forEach((p) => { p.hidden = p.id !== "panel-" + name; });
  positionInk();
  if (focusPanel) { const p = $("#panel-" + name); if (p) p.focus(); }
  // window scroll to top of content on small screens
  if (window.innerWidth < 600) window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
}
function positionInk() {
  const active = $(".tab.is-active");
  const ink = $(".tabs__ink");
  if (!active || !ink) return;
  ink.style.left = active.offsetLeft + "px";
  ink.style.width = active.offsetWidth + "px";
}
function tabKey(ev) {
  const tabs = $$(".tab");
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  let n = null;
  if (ev.key === "ArrowRight") n = (i + 1) % tabs.length;
  else if (ev.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
  else if (ev.key === "Home") n = 0;
  else if (ev.key === "End") n = tabs.length - 1;
  if (n != null) { ev.preventDefault(); tabs[n].focus(); selectTab(tabs[n].id.replace("tab-", "")); }
}

/* Drawer & Modal with focus trap */
let lastFocused = null;
function focusables(container) {
  return $$('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', container)
    .filter((el) => el.offsetParent !== null || el === document.activeElement);
}
function trapKey(container) {
  return (ev) => {
    if (ev.key !== "Tab") return;
    const f = focusables(container);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
  };
}
let drawerTrap = null, modalTrap = null;

function openDrawer(drawer) {
  lastFocused = document.activeElement;
  $("#scrim").hidden = false;
  drawer.hidden = false;
  drawerTrap = trapKey(drawer);
  drawer.addEventListener("keydown", drawerTrap);
  requestAnimationFrame(() => { const first = $(".input", drawer); if (first) first.focus(); });
}
function closeDrawer(drawer) {
  closeWithAnim(drawer, () => { drawer.hidden = true; });
  closeWithAnim($("#scrim"), () => { $("#scrim").hidden = true; });
  if (drawerTrap) drawer.removeEventListener("keydown", drawerTrap);
  if (lastFocused && lastFocused.focus) lastFocused.focus();
}
function openModal(scrim) {
  lastFocused = document.activeElement;
  scrim.hidden = false;
  const modal = $(".modal", scrim);
  modalTrap = trapKey(modal);
  scrim.addEventListener("keydown", modalTrap);
  requestAnimationFrame(() => { const f = focusables(modal); if (f.length) f[0].focus(); });
}
function closeModal(scrim) {
  closeWithAnim(scrim, () => { scrim.hidden = true; });
  if (modalTrap) scrim.removeEventListener("keydown", modalTrap);
  if (lastFocused && lastFocused.focus) lastFocused.focus();
}
function closeWithAnim(el, done) {
  if (reducedMotion()) { done(); return; }
  el.classList.add("closing");
  let finished = false;
  const finish = () => { if (finished) return; finished = true; el.classList.remove("closing"); done(); };
  el.addEventListener("animationend", finish, { once: true });
  setTimeout(finish, 320);
}

/* Confirm dialog (generic, reuses #confirmModal) */
let confirmCb = null;
function confirmDialog({ title, text, okLabel, danger, onOk }) {
  $("#confirmTitle").textContent = title;
  $("#confirmText").textContent = text;
  const ok = $("#confirmOk");
  ok.textContent = okLabel || "Confirm";
  ok.className = "btn " + (danger ? "btn--danger" : "btn--primary");
  confirmCb = onOk;
  openModal($("#confirmScrim"));
}

/* Toasts */
function toast(msg, type = "info") {
  const region = $("#toasts");
  const t = document.createElement("div");
  t.className = `toast toast--${type}`;
  const icon = type === "success"
    ? '<path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round"/>'
    : type === "error"
      ? '<line x1="6" y1="6" x2="18" y2="18" stroke-linecap="round"/><line x1="18" y1="6" x2="6" y2="18" stroke-linecap="round"/>'
      : '<line x1="12" y1="8" x2="12" y2="13" stroke-linecap="round"/><circle cx="12" cy="16.5" r="0.6" fill="currentColor" stroke="none"/>';
  t.innerHTML = `<span class="toast__icon"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></span><span>${escapeHTML(msg)}</span>`;
  region.appendChild(t);
  setTimeout(() => { closeWithAnim(t, () => t.remove()); }, 3200);
}

/* Tooltip (shared, follows mouse target / focus) */
const tooltipEl = () => $("#tooltip");
let tipTarget = null;
function showTooltip(target) {
  const text = target.getAttribute("data-tooltip");
  if (!text) return;
  tipTarget = target;
  const tip = tooltipEl();
  tip.textContent = text;
  tip.hidden = false;
  positionTooltip(target);
  requestAnimationFrame(() => tip.classList.add("show"));
}
function positionTooltip(target) {
  const tip = tooltipEl();
  const r = target.getBoundingClientRect();
  const tr = tip.getBoundingClientRect();
  let left = r.left + r.width / 2 - tr.width / 2;
  let top = r.top - tr.height - 9;
  left = clamp(left, 8, window.innerWidth - tr.width - 8);
  if (top < 8) top = r.bottom + 9;
  tip.style.left = left + "px";
  tip.style.top = top + "px";
}
function hideTooltip() {
  const tip = tooltipEl();
  tip.classList.remove("show");
  tipTarget = null;
  setTimeout(() => { if (!tipTarget) tip.hidden = true; }, 140);
}

/* Theme */
const sysMedia = window.matchMedia("(prefers-color-scheme: dark)");
function resolveTheme(pref) { return pref === "system" ? (sysMedia.matches ? "dark" : "light") : pref; }
function applyTheme(pref) {
  state.settings.theme = pref;
  const resolved = resolveTheme(pref);
  document.documentElement.setAttribute("data-theme", resolved);
  renderSettingsValues();
}
function toggleTheme() {
  const resolved = resolveTheme(state.settings.theme);
  const next = resolved === "dark" ? "light" : "dark";
  applyTheme(next);
  saveState();
  renderCharts(computeMetrics(ui.window));
}

/* Kebab menu */
function toggleMenu(open) {
  const panel = $("#menuPanel"), btn = $("#menuBtn");
  const show = open != null ? open : panel.hidden;
  panel.hidden = !show;
  btn.setAttribute("aria-expanded", show ? "true" : "false");
}

/* ---------- 9. EVENT WIRING & BOOTSTRAP ---------- */

function wireEvents() {
  // Tabs
  $$(".tab").forEach((t) => t.addEventListener("click", () => selectTab(t.id.replace("tab-", ""), true)));
  $(".tabs__inner").addEventListener("keydown", tabKey);

  // Add-sleep buttons
  ["#addSleepBtn", "#addSleepBtn2", "#emptyAddBtn"].forEach((sel) => { const b = $(sel); if (b) b.addEventListener("click", () => openEntry(null)); });

  // Window segmented control (overview)
  $$('.seg [data-window]').forEach((b) => b.addEventListener("click", () => {
    ui.window = Number(b.dataset.window);
    $$('.seg [data-window]').forEach((x) => { x.classList.toggle("is-active", x === b); if (x === b) x.setAttribute("aria-pressed", "true"); else x.removeAttribute("aria-pressed"); });
    const m = computeMetrics(ui.window);
    renderMetrics(m); renderCharts(m);
  }));

  // Theme
  $("#themeToggle").addEventListener("click", toggleTheme);
  $$("[data-theme-choice]").forEach((b) => b.addEventListener("click", () => { applyTheme(b.dataset.themeChoice); saveState(); renderCharts(computeMetrics(ui.window)); }));
  sysMedia.addEventListener("change", () => { if (state.settings.theme === "system") { applyTheme("system"); renderCharts(computeMetrics(ui.window)); } });

  // Kebab menu
  $("#menuBtn").addEventListener("click", (e) => { e.stopPropagation(); toggleMenu(); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".menu")) toggleMenu(false); });

  // Data actions (delegated; menu + settings)
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-action]");
    if (!a) return;
    toggleMenu(false);
    const act = a.dataset.action;
    if (act === "export") exportData();
    else if (act === "import") $("#importInput").click();
    else if (act === "reset") resetData();
  });
  $("#importInput").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) importData(f); e.target.value = ""; });

  // Entry drawer
  $("#drawerClose").addEventListener("click", () => closeDrawer($("#entryDrawer")));
  $("#cancelEntryBtn").addEventListener("click", () => closeDrawer($("#entryDrawer")));
  $("#scrim").addEventListener("click", () => closeDrawer($("#entryDrawer")));
  $("#entryForm").addEventListener("submit", saveEntry);
  $("#deleteEntryBtn").addEventListener("click", deleteEntry);
  $("#fBed").addEventListener("input", updateDurationReadout);
  $("#fWake").addEventListener("input", updateDurationReadout);

  // Quality rating
  $("#qualityRating").addEventListener("click", (e) => { const s = e.target.closest(".rating__star"); if (s) setQuality(Number(s.dataset.val)); });
  $("#qualityRating").addEventListener("keydown", qualityKey);

  // Factor chips
  $("#factorChips").addEventListener("click", (e) => { const c = e.target.closest(".chip"); if (c) setFactor(c.dataset.factor, c.getAttribute("aria-pressed") !== "true"); });

  // Log list (edit)
  $("#logList").addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) openEntry(b.dataset.edit); });

  // Routine
  $("#routineForm").addEventListener("submit", addRoutineStep);
  $("#routineList").addEventListener("click", (e) => { const d = e.target.closest("[data-del]"); if (d) removeRoutineStep(d.dataset.del); });
  $("#routineList").addEventListener("keydown", (e) => {
    const h = e.target.closest("[data-handle]");
    if (!h) return;
    if (e.key === "ArrowUp") { e.preventDefault(); moveRoutineStep(h.dataset.handle, -1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); moveRoutineStep(h.dataset.handle, 1); }
  });
  wireRoutineDrag();

  // Reminder
  $("#reminderEnabled").addEventListener("change", (e) => { state.settings.reminder.enabled = e.target.checked; saveState(); renderReminderBanner(); });
  $("#reminderTime").addEventListener("input", (e) => { state.settings.reminder.time = e.target.value; saveState(); renderReminderBanner(); });
  $("#reminderNote").addEventListener("input", (e) => { state.settings.reminder.note = e.target.value; saveState(); renderReminderBanner(); });

  // Chronotype
  $("#openChronotype").addEventListener("click", openChrono);
  $("#chronoClose").addEventListener("click", () => closeModal($("#chronoScrim")));
  $("#chronoNext").addEventListener("click", chronoNext);
  $("#chronoBack").addEventListener("click", chronoBack);
  $("#chronoBody").addEventListener("click", (e) => { const o = e.target.closest("[data-opt]"); if (o) chronoSelect(Number(o.dataset.opt)); });

  // Confirm modal
  $("#confirmCancel").addEventListener("click", () => closeModal($("#confirmScrim")));
  $("#confirmOk").addEventListener("click", () => { const cb = confirmCb; confirmCb = null; closeModal($("#confirmScrim")); if (cb) cb(); });

  // Target stepper / range
  $("#targetUp").addEventListener("click", () => setTarget(state.settings.targetHours + 0.25));
  $("#targetDown").addEventListener("click", () => setTarget(state.settings.targetHours - 0.25));
  $("#targetRange").addEventListener("input", (e) => setTarget(Number(e.target.value)));

  // Global Esc closes overlays
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("#chronoScrim").hidden) closeModal($("#chronoScrim"));
    else if (!$("#confirmScrim").hidden) closeModal($("#confirmScrim"));
    else if (!$("#entryDrawer").hidden) closeDrawer($("#entryDrawer"));
    else if (!$("#menuPanel").hidden) toggleMenu(false);
  });

  // Tooltips (pointer + focus, works for SVG elements too)
  document.addEventListener("pointerover", (e) => { const t = e.target.closest("[data-tooltip]"); if (t && t !== tipTarget) showTooltip(t); });
  document.addEventListener("pointerout", (e) => { const t = e.target.closest("[data-tooltip]"); if (t && t === tipTarget) hideTooltip(); });
  document.addEventListener("focusin", (e) => { const t = e.target.closest && e.target.closest("[data-tooltip]"); if (t) showTooltip(t); });
  document.addEventListener("focusout", () => hideTooltip());
  window.addEventListener("scroll", () => { if (tipTarget) hideTooltip(); }, true);

  // Resize: reposition tab ink
  window.addEventListener("resize", debounce(positionInk, 120));
}

/* Routine drag-and-drop (mouse/desktop); touch users use arrow keys on the handle. */
let dragId = null;
function wireRoutineDrag() {
  const list = $("#routineList");
  list.addEventListener("dragstart", (e) => {
    const li = e.target.closest(".routine__item"); if (!li) return;
    dragId = li.dataset.id; li.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", dragId); } catch (err) { /* some browsers require this */ }
  });
  list.addEventListener("dragover", (e) => {
    e.preventDefault();
    const li = e.target.closest(".routine__item");
    const dragging = $(".routine__item.dragging");
    if (!li || !dragging || li === dragging) return;
    const rect = li.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    list.insertBefore(dragging, after ? li.nextSibling : li);
  });
  list.addEventListener("drop", (e) => { e.preventDefault(); });
  list.addEventListener("dragend", () => {
    const dragging = $(".routine__item.dragging");
    if (dragging) dragging.classList.remove("dragging");
    if (dragId) reorderRoutineFromDOM();
    dragId = null;
  });
}

function init() {
  loadState();
  flushSave(); // persist loaded-or-seeded state immediately so first-run data is durable
  applyTheme(state.settings.theme);
  syncFormsFromState();
  wireEvents();

  // Flush synchronously when the page is being hidden/closed (covers the debounce gap)
  window.addEventListener("pagehide", flushSave);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSave(); });

  // Initial window seg state
  $$('.seg [data-window]').forEach((x) => { const on = Number(x.dataset.window) === ui.window; x.classList.toggle("is-active", on); if (on) x.setAttribute("aria-pressed", "true"); else x.removeAttribute("aria-pressed"); });

  // Build all panels (cheap; they live in DOM even when hidden)
  renderLog();
  renderCorrelations();
  renderRoutine();
  renderChronoResult();
  renderSettingsValues();

  // Overview: brief skeleton on first paint for a premium load (skipped under reduced motion)
  const skeleton = $("#overviewSkeleton"), content = $("#overviewContent");
  const reveal = () => { skeleton.hidden = true; content.hidden = false; renderOverview(); requestAnimationFrame(positionInk); };
  if (reducedMotion()) { reveal(); }
  else { setTimeout(reveal, 440); }

  // Position ink once fonts are ready (metrics for offset can shift)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(positionInk);
  requestAnimationFrame(positionInk);
}

init();
