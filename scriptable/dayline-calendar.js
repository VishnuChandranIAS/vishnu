// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;

/* ==========================================================================
   DAYLINE CALENDAR for Scriptable
   "Every date, one place."

   A home-screen widget plus a full-screen calendar app. It uses your real
   iPhone Calendar events and Reminders.

   SETUP
   1. Install "Scriptable" from the App Store.
   2. Open it and tap "+". Paste ALL of this text and name the script "Dayline".
   3. Tap ▶︎ to run it once. Allow Calendar and Reminders access. The full app
      opens.
   4. Add a Scriptable widget to your Home Screen (small, medium or large) or
      Lock Screen. Long-press it, choose "Edit Widget" and set:
        Script            → Dayline
        When Interacting  → Run Script
      Tapping the widget, or a day in its grid, opens the app on that day.

   WIDGET PARAMETER (optional, set in "Edit Widget")
        light  / dark     force a colour theme
        notes             the small widget shows your latest day note instead

   WHAT THE APP DOES (same features as the Dayline calendar demo)
   • Month and Week views, Today button, ‹ › navigation
   • Category chips with counts (Work, Me, Family, Health, Money, Trips).
     Tap a chip to filter.
   • "To schedule" tray: reminders with no date. Drag one onto a day,
     or tap it to schedule it on the selected day.
   • Drag events and tasks between days (long-press, then drag on iPhone)
   • Tap a day to select it. Double-tap a day, or tap its +, to add.
   • Today card: schedule with hours booked, and a to-do list with checkboxes
   • Add to today: Event or Task, category, all-day or a time
   • Coming up: the next eight items, with Tomorrow / 2d / 3d badges
   • Month at a glance: events, busiest day, free evenings
   • Weekly review
   • Day notes: coming up next with countdowns, notes saved on this device,
     today-so-far rings (water, tasks, focus, habits) and tomorrow's list
   • Light and dark mode
   ========================================================================== */

// ─────────────────────────────── SETTINGS ────────────────────────────────
const CONFIG = {
  appName: "Dayline",
  weekStartsOnMonday: true,
  use24h: true,
  theme: "auto",              // "auto" | "light" | "dark"

  // Each calendar or reminder list joins the first category whose keywords
  // match its name (whole words, any case). Anything else goes to
  // `defaultCategory`.
  categories: [
    { key: "work",   label: "Work",   color: "#3451E8", soft: "#E8ECFF", match: ["work", "office", "job", "team", "company", "business"] },
    { key: "me",     label: "Me",     color: "#7C5CFF", soft: "#EFEAFF", match: ["me", "personal", "private", "home", "calendar", "reminders", "tasks"] },
    { key: "family", label: "Family", color: "#E0559B", soft: "#FFE6F3", match: ["family", "kids", "birthdays", "birthday", "shared"] },
    { key: "health", label: "Health", color: "#0E9F6E", soft: "#E0F6EC", match: ["health", "fitness", "gym", "sport", "sports", "run", "running", "doctor"] },
    { key: "money",  label: "Money",  color: "#D48A00", soft: "#FFF3D1", match: ["money", "bills", "bill", "finance", "payments", "budget", "subscriptions"] },
    { key: "trips",  label: "Trips",  color: "#E5486A", soft: "#FFE8EE", match: ["trips", "trip", "travel", "holiday", "holidays", "vacation", "flights"] },
  ],
  defaultCategory: "me",

  // Pin a calendar or list to a category by its exact name,
  // e.g. { "Kiki school": "family", "Netflix": "money" }
  calendarMap: {},

  // Only use these calendars or reminder lists (exact names). Empty = all.
  calendars: [],
  reminderLists: [],

  // "Today so far" rings in Day notes
  goals: { water: 8, focus: 6 },
  habits: ["Stretch", "Read 20 min", "Walk", "Journal", "No sugar", "Sleep by 11"],

  // Fonts used in the widget. Unknown names fall back to the system font.
  serifFont: "Georgia",

  // To preview a widget inside the app, set "small", "medium" or "large".
  previewWidget: null,
};
// ──────────────────────────── END OF SETTINGS ────────────────────────────

const C = CONFIG;
const DAY = 86400000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pad = n => String(n).padStart(2, "0");
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const weekStart = d => { const x = startOfDay(d); const off = C.weekStartsOnMonday ? (x.getDay() + 6) % 7 : x.getDay(); return addDays(x, -off); };
const fmtTime = t => {
  if (!t) return "";
  if (C.use24h) return t;
  let h = +t.slice(0, 2); const m = t.slice(3); const ap = h < 12 ? "am" : "pm"; h = h % 12 || 12;
  return h + (m === "00" ? "" : ":" + m) + ap;
};

// ───────────────────────────── categories ────────────────────────────────
const catCache = {};
function catFor(cal) {
  if (!cal) return C.defaultCategory;
  const title = cal.title || "";
  if (catCache[title]) return catCache[title];
  let key = C.calendarMap[title];
  if (!key) {
    const t = title.toLowerCase();
    const hit = C.categories.find(c => c.match.some(m => new RegExp(`(^|[^a-z])${m}([^a-z]|$)`).test(t)));
    key = hit ? hit.key : C.defaultCategory;
  }
  return (catCache[title] = key);
}
const catInfo = key => C.categories.find(c => c.key === key) || C.categories[0];

// ───────────────────────────── local storage ─────────────────────────────
const FM = FileManager.local();
const STORE = FM.joinPath(FM.documentsDirectory(), "dayline-store.json");
function loadStore() {
  try { if (FM.fileExists(STORE)) return Object.assign({ notes: {}, tracker: {} }, JSON.parse(FM.readString(STORE))); } catch (e) {}
  return { notes: {}, tracker: {} };
}
function saveStore(s) { FM.writeString(STORE, JSON.stringify(s)); }

// ───────────────────────────── data loading ──────────────────────────────
const RAW = new Map();           // item id → native CalendarEvent / Reminder
let RANGE = null;

function defaultRange(center) {
  const c = center || new Date();
  return { from: new Date(c.getFullYear(), c.getMonth() - 2, 1), to: new Date(c.getFullYear(), c.getMonth() + 5, 1) };
}

async function eventCalendars() {
  let cals = [];
  try { cals = await Calendar.forEvents(); } catch (e) { return []; }
  if (C.calendars.length) cals = cals.filter(c => C.calendars.includes(c.title));
  return cals;
}
async function reminderLists() {
  let cals = [];
  try { cals = await Calendar.forReminders(); } catch (e) { return []; }
  if (C.reminderLists.length) cals = cals.filter(c => C.reminderLists.includes(c.title));
  return cals;
}

async function buildData(range) {
  RANGE = range || RANGE || defaultRange();
  const { from, to } = RANGE;
  RAW.clear();
  const items = [];
  const unscheduled = [];

  const evCals = await eventCalendars();
  let events = [];
  if (evCals.length) { try { events = await CalendarEvent.between(from, to, evCals); } catch (e) {} }

  for (const e of events) {
    const cat = catFor(e.calendar);
    const id = `${e.identifier}|${e.startDate.getTime()}`;
    RAW.set(id, { kind: "event", obj: e });
    const base = {
      id, kind: "event", title: e.title || "(No title)", cat,
      loc: e.location || "", cal: e.calendar ? e.calendar.title : "",
      editable: !!(e.calendar && e.calendar.allowsContentModifications),
      startTs: e.startDate.getTime(),
    };
    if (e.isAllDay) {
      let d = startOfDay(e.startDate);
      const last = startOfDay(new Date(Math.max(e.endDate.getTime() - 1, e.startDate.getTime())));
      for (let i = 0; d <= last && i < 92; i++, d = addDays(d, 1)) {
        if (d >= from && d < to) items.push(Object.assign({}, base, { date: keyOf(d), allDay: true, time: null, multi: last > startOfDay(e.startDate) }));
      }
    } else {
      items.push(Object.assign({}, base, {
        date: keyOf(e.startDate), allDay: false, time: hm(e.startDate), end: hm(e.endDate),
        dur: Math.max(0, Math.round((e.endDate - e.startDate) / 60000)),
      }));
    }
  }

  const remCals = await reminderLists();
  if (remCals.length) {
    let rems = [];
    try { rems = rems.concat(await Reminder.allIncomplete(remCals)); } catch (e) {}
    try { rems = rems.concat(await Reminder.completedDueBetween(from, to, remCals)); } catch (e) {}
    const seen = new Set();
    for (const r of rems) {
      if (seen.has(r.identifier)) continue;
      seen.add(r.identifier);
      const id = r.identifier;
      RAW.set(id, { kind: "task", obj: r });
      const cat = catFor(r.calendar);
      if (!r.dueDate) {
        if (!r.isCompleted) unscheduled.push({ id, kind: "task", title: r.title || "(No title)", cat, cal: r.calendar ? r.calendar.title : "" });
        continue;
      }
      items.push({
        id, kind: "task", title: r.title || "(No title)", cat, date: keyOf(r.dueDate),
        time: r.dueDateIncludesTime ? hm(r.dueDate) : null, allDay: !r.dueDateIncludesTime,
        done: !!r.isCompleted, bill: cat === "money", cal: r.calendar ? r.calendar.title : "", editable: true,
      });
    }
  }

  const store = loadStore();
  return {
    app: C.appName, today: keyOf(new Date()), from: keyOf(from), to: keyOf(to),
    cats: C.categories.map(({ key, label, color, soft }) => ({ key, label, color, soft })),
    items, unscheduled, notes: store.notes, tracker: store.tracker,
    goals: C.goals, habits: C.habits, week1: C.weekStartsOnMonday, h24: C.use24h, theme: C.theme,
    noAccess: !evCals.length && !remCals.length,
  };
}

async function calendarFor(cat, kind) {
  const list = kind === "event" ? await eventCalendars() : await reminderLists();
  const ok = list.filter(c => c.allowsContentModifications !== false);
  const hit = ok.find(c => catFor(c) === cat);
  if (hit) return hit;
  return kind === "event" ? Calendar.defaultForEvents() : Calendar.defaultForReminders();
}

// ─────────────────────────── actions from the app ────────────────────────
async function handle(m) {
  const raw = m.id ? RAW.get(m.id) : null;
  switch (m.type) {
    case "toggle": {
      if (raw && raw.kind === "task") { raw.obj.isCompleted = !raw.obj.isCompleted; raw.obj.save(); }
      break;
    }
    case "move": {
      if (!raw) break;
      const to = parseKey(m.to);
      if (raw.kind === "event") {
        const e = raw.obj;
        const diff = Math.round((to - parseKey(m.from)) / DAY);
        if (!diff) break;
        const s = addDays(e.startDate, diff), en = addDays(e.endDate, diff);
        e.startDate = s; e.endDate = en; e.save();
      } else {
        const r = raw.obj;
        if (r.dueDate && m.from) {
          r.dueDate = addDays(r.dueDate, Math.round((to - parseKey(m.from)) / DAY));
        } else { r.dueDate = to; r.dueDateIncludesTime = false; }
        r.save();
      }
      break;
    }
    case "add": {
      const day = parseKey(m.date);
      let start = new Date(day);
      if (m.time) { const [h, mi] = m.time.split(":").map(Number); start.setHours(h, mi, 0, 0); }
      if (m.kind === "event") {
        const ev = new CalendarEvent();
        ev.title = m.title;
        ev.calendar = await calendarFor(m.cat, "event");
        if (m.loc) ev.location = m.loc;
        if (m.time) { ev.isAllDay = false; ev.startDate = start; ev.endDate = new Date(start.getTime() + (m.dur || 60) * 60000); }
        else { ev.isAllDay = true; ev.startDate = day; ev.endDate = day; }
        ev.save();
      } else {
        const r = new Reminder();
        r.title = m.title;
        r.calendar = await calendarFor(m.cat, "task");
        if (m.date) { r.dueDate = start; r.dueDateIncludesTime = !!m.time; }
        r.save();
      }
      break;
    }
    case "delete": {
      if (raw) raw.obj.remove();
      break;
    }
    case "open": {
      if (!raw) break;
      if (raw.kind === "event") Safari.open("calshow:" + Math.floor(raw.obj.startDate.getTime() / 1000 - 978307200));
      else Safari.open("x-apple-reminderkit://REMCDReminder/" + raw.obj.identifier);
      break;
    }
    case "note": {
      const s = loadStore();
      (s.notes[m.date] = s.notes[m.date] || []).push({ t: hm(new Date()), text: m.text });
      saveStore(s);
      break;
    }
    case "delNote": {
      const s = loadStore();
      if (s.notes[m.date]) { s.notes[m.date].splice(m.index, 1); if (!s.notes[m.date].length) delete s.notes[m.date]; }
      saveStore(s);
      break;
    }
    case "track": {
      const s = loadStore();
      s.tracker[m.date] = Object.assign(s.tracker[m.date] || {}, m.values);
      saveStore(s);
      break;
    }
    case "range": {
      RANGE = { from: parseKey(m.from), to: parseKey(m.to) };
      break;
    }
  }
}

// ─────────────────────────────── the app ─────────────────────────────────
async function presentApp(selected) {
  const data = await buildData(defaultRange(selected ? parseKey(selected) : new Date()));
  if (selected) data.select = selected;
  const wv = new WebView();
  await wv.loadHTML(appHTML(data), "https://dayline.local/");
  const shown = wv.present(true);
  let closed = false;
  const whenClosed = shown.then(() => { closed = true; return null; });
  while (!closed) {
    const res = await Promise.race([wv.evaluateJavaScript("__dl_wait(completion)", true), whenClosed]);
    if (!res || closed) break;
    let msg;
    try { msg = JSON.parse(res); } catch (e) { continue; }
    let error = null;
    try { await handle(msg); } catch (e) { error = String(e && e.message || e); }
    if (closed) break;
    const fresh = await buildData();
    fresh.error = error;
    await wv.evaluateJavaScript(`__dl_set(${safeJSON(fresh)})`, false);
  }
}

const safeJSON = o => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

function appHTML(data) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${APP_CSS}</style></head>
<body class="theme-${data.theme}"><div id="app"></div>
<script>window.__DATA__=${safeJSON(data)};(${DaylineApp.toString()})();<\/script></body></html>`;
}

const APP_CSS = `
:root{--bg:#F2F4FA;--card:#FFFFFF;--line:#E6E9F2;--line2:#EEF0F6;--ink:#0E1530;--ink2:#3B4260;--mute:#8A91AB;--accent:#3451E8;--accentSoft:#E8ECFF;--wk:#F5F6FA;--yellow:#FFF1C2;--field:#F5F6FA;
--serif:"Instrument Serif",ui-serif,"New York",Georgia,serif;--sans:"Geist",-apple-system,system-ui,sans-serif;--sh:0 1px 2px rgba(14,21,48,.04),0 10px 30px rgba(14,21,48,.05)}
@media (prefers-color-scheme:dark){body:not(.theme-light){--bg:#0A0E1C;--card:#131A2D;--line:#232B45;--line2:#1B2238;--ink:#EEF1FA;--ink2:#C3C9DD;--mute:#7C84A3;--accent:#6A82FF;--accentSoft:#1F2852;--wk:#10162A;--yellow:#3A3216;--field:#0F1528;--sh:none}}
body.theme-dark{--bg:#0A0E1C;--card:#131A2D;--line:#232B45;--line2:#1B2238;--ink:#EEF1FA;--ink2:#C3C9DD;--mute:#7C84A3;--accent:#6A82FF;--accentSoft:#1F2852;--wk:#10162A;--yellow:#3A3216;--field:#0F1528;--sh:none}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:14px;-webkit-text-size-adjust:100%}
button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer}
input,select{font:inherit;color:var(--ink)}
.layout{display:flex;gap:24px;max-width:1400px;margin:0 auto;padding:20px 16px calc(110px + env(safe-area-inset-bottom))}
main{flex:1;min-width:0}
.eyebrow{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--mute);font-weight:600}
h1{font-family:var(--serif);font-weight:400;font-size:44px;line-height:1.02;margin:6px 0 10px;letter-spacing:-.01em}
.lede{color:var(--ink2);line-height:1.5;margin:0 0 16px;max-width:560px}
.controls{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
.seg{display:flex;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px}
.seg button{padding:8px 18px;border-radius:999px;font-weight:500}
.seg button.on{background:var(--ink);color:var(--card)}
.pillbtn{background:var(--card);border:1px solid var(--line);border-radius:999px;padding:0 18px;height:42px;font-weight:500}
.primary{background:var(--accent);color:#fff;border-radius:999px;padding:0 20px;height:42px;font-weight:600;display:inline-flex;align-items:center;gap:8px}
.card{background:var(--card);border:1px solid var(--line);border-radius:24px;box-shadow:var(--sh);padding:20px;margin-bottom:16px}
.calhead{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.round{width:36px;height:36px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;background:var(--card)}
.calhead h2{font-family:var(--serif);font-weight:400;font-size:28px;margin:0 0 0 6px;flex:1;white-space:nowrap}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{display:inline-flex;align-items:center;gap:6px;background:var(--cs);color:var(--c);border-radius:999px;padding:5px 10px;font-weight:600;font-size:12.5px;border:1px solid transparent}
.chip i{width:6px;height:6px;border-radius:50%;background:var(--c)}
.chip em{font-style:normal;opacity:.65;font-weight:500}
.chip.off{opacity:.35}
.chip.solo{border-color:var(--c)}
.tray{border:1.5px dashed var(--line);border-radius:18px;padding:12px;margin:14px 0 16px;background:var(--wk)}
.tray .hint{color:var(--mute);font-size:12.5px;display:flex;gap:6px;align-items:center;margin-bottom:10px}
.traylist{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
.traylist::-webkit-scrollbar{display:none}
.titem{flex:none;display:flex;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 12px;font-weight:500;font-size:13px;white-space:nowrap}
.titem .grip{color:var(--mute);letter-spacing:-2px;font-size:11px}
.dot{width:8px;height:8px;border-radius:50%;background:var(--c);flex:none}
.wd{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:8px}
.wd div{text-align:center;font-size:11px;letter-spacing:.1em;color:var(--mute);font-weight:600}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.cell{position:relative;min-height:62px;border:1px solid var(--line);border-radius:14px;padding:8px 6px 6px;background:var(--card);display:flex;flex-direction:column;align-items:center;gap:6px;transition:background .12s,border-color .12s;overflow:hidden}
.cell.wk{background:var(--wk)}
.cell.out .cnum b{opacity:.4}.cell.out .pills,.cell.out .dots{opacity:.45}
.cell.out{background:transparent}
.cell.sel{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}
.cell.drop{background:var(--accentSoft);border-color:var(--accent)}
.cnum{display:flex;align-items:center;justify-content:center;width:100%;position:relative}
.cnum b{font-weight:600;font-size:14px;min-width:24px;height:24px;display:grid;place-items:center;border-radius:50%}
.cell.today .cnum b{background:var(--accent);color:#fff}
.cadd{position:absolute;right:-2px;top:0;width:22px;height:22px;border-radius:50%;color:var(--accent);font-size:17px;line-height:1;display:none}
.cell.sel .cadd{display:block}
.dots{display:flex;gap:4px;flex-wrap:wrap;justify-content:center;max-width:44px}
.dots i{width:6px;height:6px;border-radius:50%;background:var(--c)}
.pills{display:none;flex-direction:column;gap:3px;width:100%}
.pill{display:flex;align-items:center;gap:4px;background:var(--cs);color:var(--c);border-radius:6px;padding:3px 6px;font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.pill span{overflow:hidden;text-overflow:ellipsis}
.pill .cb,.todo .cb{flex:none;width:11px;height:11px;border:1.5px solid var(--c);border-radius:3px;display:grid;place-items:center}
.pill.done span{text-decoration:line-through;opacity:.7}
.pill.done .cb,.todo.done .cb{background:var(--c)}
.pill.done .cb:after,.todo.done .cb:after{content:"";width:5px;height:3px;border:solid #fff;border-width:0 0 1.6px 1.6px;transform:rotate(-45deg) translate(0,-1px)}
.more{font-size:11px;color:var(--mute);font-weight:500;padding-left:4px}
.foot{color:var(--mute);font-size:12.5px;margin-top:14px}
.week .cell{min-height:260px}
.week .pills{display:flex}.week .dots{display:none}.week .cell{align-items:stretch}.week .cnum{justify-content:flex-start}
.week .pill{white-space:normal}
.grid2{display:grid;grid-template-columns:1fr;gap:16px}
.chead{display:flex;gap:12px;align-items:flex-start;margin-bottom:18px}
.cicon{width:38px;height:38px;border-radius:12px;background:var(--accentSoft);color:var(--accent);display:grid;place-items:center;flex:none}
.chead h3{font-family:var(--serif);font-weight:400;font-size:24px;margin:0;line-height:1.1}
.chead p{margin:3px 0 0;color:var(--ink2);font-size:13px}
.label{display:flex;justify-content:space-between;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--mute);font-weight:600;margin:6px 0 8px}
.label span{letter-spacing:0;text-transform:none;font-weight:500}
.srow{display:flex;gap:14px;padding:12px 0;border-bottom:1px solid var(--line2);align-items:stretch}
.srow:last-child{border-bottom:0}
.srow .t{width:46px;flex:none;font-weight:600;font-size:13px;padding-top:1px;font-variant-numeric:tabular-nums}
.srow .bar{width:3px;border-radius:3px;background:var(--c);flex:none}
.srow .b{flex:1;min-width:0}
.srow .ti{font-weight:500;font-size:14.5px}
.srow .su{color:var(--mute);font-size:12.5px;margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.srow.past{opacity:.55}
.link{color:var(--accent);font-weight:600}
.todo{display:flex;gap:10px;padding:11px 0 11px 12px;border-bottom:1px solid var(--line2);position:relative;--cb:var(--c)}
.todo:before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:3px;background:var(--c)}
.todo .cb{width:18px;height:18px;border-radius:50%;border-color:var(--line);margin-top:1px;border-width:1.5px;border-style:solid}
.todo.done .cb{background:#0E9F6E;border-color:#0E9F6E}
.todo.done .cb:after{width:7px;height:4px}
.todo .ti{font-weight:500;font-size:14.5px}
.todo.done .ti{text-decoration:line-through;color:var(--mute)}
.todo .su{font-size:12.5px;margin-top:3px}
.empty{color:var(--mute);font-size:13px;padding:10px 0}
.tabs{display:grid;grid-template-columns:1fr 1fr;background:var(--field);border-radius:12px;padding:4px;margin-bottom:12px}
.tabs button{padding:8px;border-radius:9px;font-weight:600;font-size:13px;color:var(--mute)}
.tabs button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(14,21,48,.08)}
.field{width:100%;height:46px;border:1px solid var(--line);border-radius:12px;padding:0 14px;background:var(--card);outline:none;font-size:15px;-webkit-appearance:none;appearance:none}
.field:focus{border-color:var(--accent)}
.frow{display:flex;gap:8px;margin:10px 0 12px}
.selw{position:relative;flex:1}
.selw select{width:100%}
.selw:after{content:"";position:absolute;right:16px;top:18px;width:6px;height:6px;border:solid var(--mute);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);pointer-events:none}
.addbtn{width:100%;height:46px;border-radius:999px;background:var(--accent);color:#fff;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px}
.addbtn.dim{opacity:.5}
.crow{display:flex;gap:12px;align-items:center;padding:11px 0;border-bottom:1px solid var(--line2)}
.crow:last-child{border-bottom:0}
.dbadge{width:42px;height:44px;border-radius:12px;background:var(--cs);color:var(--c);display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none;line-height:1}
.dbadge small{font-size:9.5px;font-weight:700;letter-spacing:.04em}
.dbadge b{font-size:18px;font-weight:700;margin-top:2px}
.crow .b{flex:1;min-width:0}.crow .ti{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crow .su{color:var(--mute);font-size:12.5px;margin-top:3px}
.when{background:var(--field);border-radius:8px;padding:4px 8px;font-size:12px;font-weight:600;color:var(--ink2);flex:none}
.glance{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.gt{background:var(--field);border-radius:14px;padding:12px}
.gt small{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--mute);font-weight:500}
.gt small i{width:6px;height:6px;border-radius:50%;background:var(--c)}
.gt b{display:block;font-family:var(--serif);font-weight:400;font-size:30px;margin-top:4px}
.gt em{font-style:normal;color:var(--mute);font-size:12px}
.rail{width:340px;flex:none;background:var(--card);border:1px solid var(--line);border-radius:24px;box-shadow:var(--sh);display:flex;flex-direction:column;position:sticky;top:20px;max-height:calc(100vh - 40px);overflow:hidden}
.rhead{display:flex;gap:12px;align-items:center;padding:18px;border-bottom:1px solid var(--line2)}
.rhead .ic{width:38px;height:38px;border-radius:11px;background:linear-gradient(135deg,#3451E8,#9B5CFF);color:#fff;display:grid;place-items:center}
.rhead h4{font-family:var(--serif);font-weight:400;font-size:21px;margin:0}
.rhead p{margin:2px 0 0;color:var(--mute);font-size:12px}
.rhead .x{margin-left:auto;width:32px;height:32px;border-radius:9px;border:1px solid var(--line);display:grid;place-items:center;color:var(--mute)}
.rbody{flex:1;overflow-y:auto;padding:18px}
.rbody h5{font-family:var(--serif);font-weight:400;font-size:30px;margin:0 0 14px}
.rbody h5 i{font-style:italic}
.nx{display:flex;gap:12px;align-items:center;background:var(--field);border-radius:14px;padding:12px 14px;margin-bottom:8px}
.nx.hot{background:var(--yellow)}
.nx .bar{width:4px;align-self:stretch;border-radius:4px;background:var(--c)}
.nx .b{flex:1;min-width:0}.nx .ti{font-weight:600}.nx .su{color:var(--mute);font-size:12.5px;margin-top:2px}
.cd{background:var(--card);border-radius:999px;padding:4px 9px;font-size:12px;font-weight:600;display:flex;gap:4px;align-items:center;flex:none}
.notes{border:1px solid var(--line);border-radius:14px;padding:4px 12px;margin-bottom:18px}
.note{display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--line2);font-size:13.5px;line-height:1.4}
.note:last-child{border-bottom:0}
.note small{color:var(--mute);font-size:12px;padding-top:1px;font-variant-numeric:tabular-nums}
.note p{margin:0;flex:1}
.note button{color:var(--mute);font-size:15px;line-height:1}
.rings{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:18px}
.ring{background:var(--field);border-radius:14px;padding:10px 4px;display:flex;flex-direction:column;align-items:center}
.ring svg{width:42px;height:42px}
.ring circle{fill:none;stroke-width:3.2;stroke-linecap:round}
.ring .trk{stroke:var(--line)}
.ring b{font-size:13px;margin-top:4px}.ring small{color:var(--mute);font-size:11px}
.tm{display:flex;gap:14px;align-items:center;padding:9px 10px;font-size:13.5px}
.tm small{color:var(--mute);width:40px;font-variant-numeric:tabular-nums}
.jot{padding:12px;border-top:1px solid var(--line2);display:flex;gap:8px}
.jot input{flex:1;height:44px;border:1px solid var(--line);border-radius:999px;padding:0 16px;background:var(--card);outline:none}
.jot button{width:44px;height:44px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center}
.fab{position:fixed;right:16px;z-index:30;box-shadow:0 10px 30px rgba(52,81,232,.35)}
.fab.plus{bottom:calc(84px + env(safe-area-inset-bottom));width:52px;height:52px;border-radius:50%;background:var(--accent);color:#fff;font-size:26px;display:grid;place-items:center}
.fab.notes{bottom:calc(20px + env(safe-area-inset-bottom));height:50px;border-radius:999px;padding:0 20px;color:#fff;background:linear-gradient(135deg,#3451E8,#9B5CFF);display:flex;gap:8px;align-items:center;font-weight:600}
.scrim{position:fixed;inset:0;background:rgba(10,14,28,.35);z-index:40;display:flex;align-items:flex-end;justify-content:center;animation:fade .15s}
.sheet{background:var(--card);width:100%;max-width:520px;border-radius:24px 24px 0 0;padding:20px 20px calc(24px + env(safe-area-inset-bottom));max-height:88vh;overflow-y:auto;animation:up .2s ease-out}
@media (min-width:700px){.scrim{align-items:center}.sheet{border-radius:24px}}
.sheet h3{font-family:var(--serif);font-weight:400;font-size:26px;margin:0 0 4px}
.sheet .meta{color:var(--mute);margin-bottom:16px;line-height:1.5}
.acts{display:grid;gap:8px;margin-top:8px}
.acts button{height:46px;border-radius:12px;background:var(--field);font-weight:600}
.acts .danger{color:#E5486A}
.grab{width:40px;height:5px;border-radius:5px;background:var(--line);margin:-8px auto 14px}
.stat{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
.bars .r{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:13px}
.bars .r span{width:60px}.bars .r i{height:8px;border-radius:8px;background:var(--c)}
.toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(150px + env(safe-area-inset-bottom));background:var(--ink);color:var(--card);padding:10px 16px;border-radius:999px;font-weight:500;z-index:60;font-size:13px;animation:up .2s;white-space:nowrap}
.ghost{position:fixed;z-index:70;pointer-events:none;transform:translate(-50%,-120%) rotate(-2deg);box-shadow:0 12px 30px rgba(14,21,48,.25);opacity:.95}
body.dragging{-webkit-user-select:none;user-select:none}
@media (max-width:520px){.wl{display:none}}
.warn{background:var(--yellow);border-radius:14px;padding:12px 14px;margin-bottom:14px;font-size:13px}
@keyframes up{from{transform:translateY(20px);opacity:0}}
@keyframes fade{from{opacity:0}}
@media (min-width:760px){.pills{display:flex}.dots{display:none}.cell{align-items:stretch;min-height:104px}.cnum{justify-content:flex-start}.cnum b{font-size:13px}.cell.sel .cadd{display:none}.cell:hover .cadd{display:block}h1{font-size:54px}.layout{padding:24px}}
@media (max-width:759px){.grid.week{grid-template-columns:1fr}.week .cell{min-height:56px;flex-direction:row;align-items:flex-start;gap:10px}.week .cnum{width:64px;flex:none}.week .pills{flex:1}}
@media (min-width:980px){.grid2{grid-template-columns:1fr 1fr}.week .cell{min-height:420px}}
@media (max-width:1179px){.rail{position:fixed;inset:0 0 0 auto;width:min(380px,100%);max-height:none;border-radius:0;z-index:50;transform:translateX(105%);transition:transform .25s ease;top:0;padding-top:env(safe-area-inset-top)}.rail.open{transform:none;box-shadow:-20px 0 60px rgba(14,21,48,.25)}}
@media (min-width:1180px){.fab.notes,.rhead .x{display:none}.fab.plus{display:none}}
`;

// ───────────── The page script (runs inside the WebView) ─────────────
function DaylineApp() {
  let D = window.__DATA__;
  const S = {
    view: "month", cursor: null, sel: D.select || D.today, filter: [],
    kind: "event", title: "", cat: null, time: "", note: "",
    sheet: null, notesOpen: false, toast: null, pending: false,
  };
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WDS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const pad = n => String(n).padStart(2, "0");
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const dayDiff = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toMin = t => t ? (+t.slice(0, 2)) * 60 + (+t.slice(3, 5)) : -1;
  const fmtT = t => { if (!t) return ""; if (D.h24) return t; let h = +t.slice(0, 2); const m = t.slice(3); const ap = h < 12 ? "am" : "pm"; h = h % 12 || 12; return h + (m === "00" ? "" : ":" + m) + ap; };
  const today = () => keyOf(new Date());
  const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
  const longDay = k => { const d = parseKey(k); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const shortDay = k => { const d = parseKey(k); return `${WDS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
  const weekStart = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const off = D.week1 ? (x.getDay() + 6) % 7 : x.getDay(); return addDays(x, -off); };
  const dark = () => D.theme === "dark" || (D.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const cat = k => D.cats.find(c => c.key === k) || D.cats[0];
  const cv = k => { const c = cat(k); return `--c:${c.color};--cs:${dark() ? hexA(c.color, .2) : c.soft}`; };
  const shown = it => !S.filter.length || S.filter.includes(it.cat);
  const icon = (n, s = 16) => {
    const p = {
      left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>',
      spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/>',
      cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
      plus: '<path d="M12 5v14M5 12h14"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
      out: '<path d="M7 17L17 7M8 7h9v9"/>', inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
      note: '<path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
      panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16M10 10l2 2-2 2"/>', up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
      x: '<path d="M6 6l12 12M18 6L6 18"/>',
    }[n];
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  };

  // ── bridge to Scriptable ──
  const bridge = { q: [], w: null };
  function send(m) {
    if (bridge.w) { const w = bridge.w; bridge.w = null; w(JSON.stringify(m)); } else bridge.q.push(m);
  }
  window.__dl_wait = completion => { if (bridge.q.length) completion(JSON.stringify(bridge.q.shift())); else bridge.w = completion; };
  window.__dl_set = data => {
    D = data;
    if (data.error) flash("Couldn't save: " + data.error);
    const a = document.activeElement;
    if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) S.pending = true; else render();
  };
  document.addEventListener("focusout", () => setTimeout(() => { if (S.pending) { S.pending = false; render(); } }, 0));

  function flash(t) { S.toast = t; render(); clearTimeout(flash.t); flash.t = setTimeout(() => { S.toast = null; render(); }, 2200); }

  // ── derived data ──
  function sortIt(a, b) {
    const ka = a.time ? toMin(a.time) : (a.kind === "task" ? -3 : -2), kb = b.time ? toMin(b.time) : (b.kind === "task" ? -3 : -2);
    return ka - kb || a.title.localeCompare(b.title);
  }
  function byDay() {
    const m = {};
    for (const it of D.items) { if (!shown(it)) continue; (m[it.date] = m[it.date] || []).push(it); }
    for (const k in m) m[k].sort(sortIt);
    return m;
  }
  const dayItems = k => D.items.filter(i => i.date === k).sort(sortIt);
  const booked = list => list.filter(i => i.kind === "event" && !i.allDay).reduce((s, i) => s + (i.dur || 0), 0) / 60;
  const cursor = () => S.cursor || (S.cursor = S.view === "week" ? weekStart(parseKey(S.sel)) : (() => { const d = parseKey(S.sel); return new Date(d.getFullYear(), d.getMonth(), 1); })());

  function gridDays() {
    const c = cursor();
    if (S.view === "week") return Array.from({ length: 7 }, (_, i) => addDays(c, i));
    const s = weekStart(c);
    return Array.from({ length: 42 }, (_, i) => addDays(s, i));
  }
  function ensureRange(days) {
    const a = keyOf(days[0]), b = keyOf(days[days.length - 1]);
    if ((a < D.from || b >= D.to) && S.rangeAsked !== a + b) {
      S.rangeAsked = a + b;
      const c = cursor();
      send({ type: "range", from: keyOf(new Date(c.getFullYear(), c.getMonth() - 2, 1)), to: keyOf(new Date(c.getFullYear(), c.getMonth() + 5, 1)) });
    }
  }

  // ── render ──
  function render() {
    const y = window.scrollY;
    const app = document.getElementById("app");
    app.innerHTML = `<div class="layout"><main>${header()}${D.noAccess ? `<div class="warn">${D.app} can't see your calendars or reminders. Open the iPhone Settings app, go to Scriptable, and allow Calendars and Reminders.</div>` : ""}${calendarCard()}
      <div class="grid2"><div>${todayCard()}</div><div>${addCard()}${comingCard()}</div></div></main>
      <aside class="rail ${S.notesOpen ? "open" : ""}">${rail()}</aside></div>
      <button class="fab plus" data-act="fab-add">${icon("plus", 24)}</button>
      <button class="fab notes" data-act="notes">${icon("note", 18)} Notes</button>
      ${sheet()}${S.toast ? `<div class="toast">${esc(S.toast)}</div>` : ""}`;
    window.scrollTo(0, y);
  }

  function header() {
    return `<div class="eyebrow">Calendar</div><h1>Every date, one place.</h1>
      <p class="lede">Your events, tasks, today's plan, trips, birthdays and bills on one calendar. Drag things between days, or click anywhere to add.</p>
      <div class="controls"><div class="seg"><button class="${S.view === "month" ? "on" : ""}" data-act="view" data-v="month">Month</button><button class="${S.view === "week" ? "on" : ""}" data-act="view" data-v="week">Week</button></div>
      <button class="pillbtn" data-act="today">Today</button><button class="primary" data-act="review">${icon("spark", 17)} <span class="wl">Weekly </span>Review</button></div>`;
  }

  function calendarCard() {
    const days = gridDays(); ensureRange(days);
    const c = cursor();
    const title = S.view === "week"
      ? `${days[0].getDate()} ${MONTHS[days[0].getMonth()].slice(0, 3)} – ${days[6].getDate()} ${MONTHS[days[6].getMonth()].slice(0, 3)} ${days[6].getFullYear()}`
      : `${MONTHS[c.getMonth()]} ${c.getFullYear()}`;
    const inView = k => S.view === "week" ? (k >= keyOf(days[0]) && k <= keyOf(days[6])) : k.slice(0, 7) === keyOf(c).slice(0, 7);
    const counts = {};
    for (const it of D.items) if (inView(it.date)) counts[it.cat] = (counts[it.cat] || 0) + 1;
    const chips = D.cats.map(ct => {
      const on = !S.filter.length || S.filter.includes(ct.key);
      return `<button class="chip ${on ? "" : "off"} ${S.filter.includes(ct.key) ? "solo" : ""}" style="${cv(ct.key)}" data-act="chip" data-k="${ct.key}"><i></i>${ct.label} <em>${counts[ct.key] || 0}</em></button>`;
    }).join("");
    const tray = D.unscheduled.filter(shown);
    const map = byDay(), t = today(), wk = WDS.map((w, i) => WDS[(i + (D.week1 ? 1 : 0)) % 7]);
    const limit = S.view === "week" ? 99 : 3;
    const cells = days.map(d => {
      const k = keyOf(d), list = map[k] || [], dow = d.getDay();
      const cls = ["cell", dow === 0 || dow === 6 ? "wk" : "", S.view === "month" && d.getMonth() !== c.getMonth() ? "out" : "", k === t ? "today" : "", k === S.sel ? "sel" : ""].join(" ");
      const pills = list.slice(0, limit).map(pill).join("") + (list.length > limit ? `<div class="more">+${list.length - limit} more</div>` : "");
      const dots = list.slice(0, 3).map(i => `<i style="${cv(i.cat)}"></i>`).join("");
      return `<div class="${cls}" data-act="sel" data-date="${k}"><div class="cnum"><b>${S.view === "week" ? WDS[dow].slice(0, 3) + " " : ""}${d.getDate()}</b><button class="cadd" data-act="add-day" data-date="${k}">+</button></div><div class="pills">${pills}</div><div class="dots">${dots}</div></div>`;
    }).join("");
    return `<section class="card"><div class="calhead"><button class="round" data-act="prev">${icon("left")}</button><button class="round" data-act="next">${icon("right")}</button><h2>${title}</h2><div class="chips">${chips}</div></div>
      <div class="tray"><div class="hint">${icon("inbox", 14)} To schedule · drag onto a day, or tap to add to ${WDS[parseKey(S.sel).getDay()]} ${longDay(S.sel)}</div>
      <div class="traylist">${tray.length ? tray.map(i => `<div class="titem" data-act="schedule" data-drag="${esc(i.id)}" style="${cv(i.cat)}"><span class="grip">⋮⋮</span><span class="dot"></span>${esc(i.title)}</div>`).join("") : `<span class="empty" style="padding:4px 2px">Nothing waiting. Reminders with no date show up here.</span>`}</div></div>
      ${S.view === "month" ? `<div class="wd">${wk.map(w => `<div>${w.slice(0, 3).toUpperCase()}</div>`).join("")}</div>` : ""}
      <div class="grid ${S.view === "week" ? "week" : ""}">${cells}</div>
      <div class="foot">Drag your events to another day · double-tap a day, or its +, to add</div></section>`;
  }

  function pill(i) {
    const label = i.kind === "task" ? `<span class="cb"></span>` : "";
    const time = i.time ? fmtT(i.time) + " " : "";
    return `<div class="pill ${i.done ? "done" : ""}" style="${cv(i.cat)}" data-act="item" data-id="${esc(i.id)}" data-drag="${esc(i.id)}" data-from="${i.date}">${label}<span>${esc(time + i.title)}</span></div>`;
  }

  function todayCard() {
    const k = S.sel, list = dayItems(k).filter(shown), isT = k === today();
    const evs = list.filter(i => i.kind === "event");
    let tasks = list.filter(i => i.kind === "task");
    if (isT) tasks = D.items.filter(i => i.kind === "task" && i.date < k && !i.done && shown(i)).concat(tasks);
    const left = tasks.filter(i => !i.done).length, nm = nowMin();
    const head = isT ? "Today" : `${WDS[parseKey(k).getDay()]}`;
    const sched = evs.map(i => {
      const past = isT && i.time && toMin(i.end || i.time) < nm;
      const sub = [i.loc ? `${icon("pin", 12)} ${esc(i.loc)}` : "", esc(i.cal)].filter(Boolean).join(" · ");
      return `<div class="srow ${past ? "past" : ""}" style="${cv(i.cat)}" data-act="item" data-id="${esc(i.id)}"><div class="t">${i.allDay ? "All day" : fmtT(i.time)}</div><div class="bar"></div><div class="b"><div class="ti">${esc(i.title)}</div><div class="su">${sub} <span class="link" data-act="open" data-id="${esc(i.id)}">Open ${icon("out", 11)}</span></div></div></div>`;
    }).join("");
    const todos = tasks.map(i => `<div class="todo ${i.done ? "done" : ""}" style="${cv(i.cat)}"><button class="cb" data-act="toggle" data-id="${esc(i.id)}"></button><div class="b" data-act="item" data-id="${esc(i.id)}"><div class="ti">${esc(i.title)}</div><div class="su">${i.date < k ? `<span style="color:#E5486A;font-weight:600">Overdue · ${shortDay(i.date)}</span> · ` : ""}${i.time ? fmtT(i.time) + " · " : ""}<span class="link">${esc(i.cal || "Reminders")} ${icon("out", 11)}</span></div></div></div>`).join("");
    return `<section class="card"><div class="chead"><div class="cicon">${icon("cal", 19)}</div><div><h3>${head}</h3><p>${longDay(k)} · ${list.length} thing${list.length === 1 ? "" : "s"} · ${booked(list).toFixed(1).replace(/\.0$/, "")}h booked</p></div></div>
      <div class="label">Schedule <span>${evs.length}</span></div>${sched || `<div class="empty">Nothing scheduled. Double-tap the day to add something.</div>`}
      <div class="label" style="margin-top:18px">To do <span>${left} left</span></div>${todos || `<div class="empty">No tasks for this day.</div>`}</section>`;
  }

  function addForm() {
    const k = S.sel, cats = D.cats.map(c => `<option value="${c.key}" ${(S.cat || "me") === c.key ? "selected" : ""}>${c.label}</option>`).join("");
    const times = ['<option value="">All day</option>'];
    for (let m = 6 * 60; m <= 23 * 60; m += 30) { const t = `${pad(m / 60 | 0)}:${pad(m % 60)}`; times.push(`<option value="${t}" ${S.time === t ? "selected" : ""}>${fmtT(t)}</option>`); }
    return `<div class="tabs"><button class="${S.kind === "event" ? "on" : ""}" data-act="kind" data-v="event">Event</button><button class="${S.kind === "task" ? "on" : ""}" data-act="kind" data-v="task">Task</button></div>
      <input class="field" id="addTitle" placeholder="Add to ${k === today() ? "today" : shortDay(k)}…" value="${esc(S.title)}" data-bind="title" enterkeyhint="done">
      <div class="frow"><div class="selw"><select class="field" data-bind="cat">${cats}</select></div><div class="selw" style="flex:.6"><select class="field" data-bind="time">${times.join("")}</select></div></div>
      <button class="addbtn ${S.title.trim() ? "" : "dim"}" data-act="submit">${icon("plus", 16)} Add ${S.kind}</button>`;
  }
  function addCard() {
    const k = S.sel;
    return `<section class="card"><div class="chead"><div class="cicon" style="background:#EFEAFF;color:#7C5CFF">${icon("plus", 19)}</div><div><h3>Add to ${k === today() ? "today" : shortDay(k)}</h3><p>Pick a day above · press N to add from anywhere</p></div></div>${S.sheet && S.sheet.type === "add" ? `<div class="empty">Adding in the sheet…</div>` : addForm()}</section>`;
  }

  function comingCard() {
    const t = today();
    const up = D.items.filter(i => i.date > t && !(i.kind === "task" && i.done) && !(i.multi && D.items.some(j => j.id === i.id && j.date < i.date && j.date > t))).sort((a, b) => a.date.localeCompare(b.date) || sortIt(a, b)).slice(0, 8);
    const rows = up.map(i => {
      const d = parseKey(i.date), n = dayDiff(t, i.date);
      const sub = i.allDay ? `All day · ${i.kind === "task" ? (i.bill ? "Bill · " : "") + "Task" : esc(i.cal)}` : `${fmtT(i.time)} · ${esc(i.cal || (i.kind === "task" ? "Task" : "Your event"))}`;
      return `<div class="crow" data-act="item" data-id="${esc(i.id)}" style="${cv(i.cat)}"><div class="dbadge"><small>${MONTHS[d.getMonth()].slice(0, 3).toUpperCase()}</small><b>${d.getDate()}</b></div><div class="b"><div class="ti">${esc(i.title)}</div><div class="su">${sub}</div></div><span class="when">${n === 1 ? "Tomorrow" : n + "d"}</span></div>`;
    }).join("");
    const c = cursor(), mk = keyOf(S.view === "week" ? parseKey(S.sel) : c).slice(0, 7);
    const mon = D.items.filter(i => i.date.slice(0, 7) === mk), ev = mon.filter(i => i.kind === "event").length;
    const per = {}; mon.forEach(i => per[i.date] = (per[i.date] || 0) + 1);
    const busiest = Object.keys(per).sort((a, b) => per[b] - per[a])[0];
    const md = parseKey(mk + "-01"), dim = new Date(md.getFullYear(), md.getMonth() + 1, 0).getDate();
    let free = 0;
    for (let i = 1; i <= dim; i++) { const k = `${mk}-${pad(i)}`; if (!mon.some(x => x.date === k && x.kind === "event" && x.time && toMin(x.time) >= 17 * 60)) free++; }
    return `<section class="card"><div class="chead"><div class="cicon" style="background:#FFE8EE;color:#E5486A">${icon("clock", 19)}</div><div><h3>Coming up</h3><p>The next eight, from every calendar</p></div></div>
      ${rows || `<div class="empty">Nothing coming up.</div>`}
      <div class="label" style="margin-top:20px">${MONTHS[md.getMonth()]} at a glance</div>
      <div class="glance"><div class="gt" style="--c:#3451E8"><small><i></i>Events</small><b>${ev}</b></div><div class="gt" style="--c:#E5486A"><small><i></i>Busiest</small><b>${busiest ? parseKey(busiest).getDate() : "–"}</b><em>${busiest ? per[busiest] + " things" : ""}</em></div><div class="gt" style="--c:#0E9F6E"><small><i></i>Free eves</small><b>${free}</b></div></div></section>`;
  }

  function rail() {
    const t = today(), nm = nowMin();
    const next = dayItems(t).filter(i => i.kind === "event" && i.time && toMin(i.end || i.time) > nm).slice(0, 3);
    const cd = i => { const m = toMin(i.time) - nm; if (m <= 0) return "Now"; return m < 60 ? `${m}m` : `${m / 60 | 0}h ${m % 60}m`; };
    const nx = next.map((i, n) => `<div class="nx ${n === 0 ? "hot" : ""}" style="${cv(i.cat)}" data-act="item" data-id="${esc(i.id)}"><div class="bar"></div><div class="b"><div class="ti">${esc(i.title)}</div><div class="su">${fmtT(i.time)}–${fmtT(i.end)}${i.loc ? " · " + esc(i.loc) : ""}</div></div><span class="cd">${icon("clock", 12)} ${cd(i)}</span></div>`).join("");
    const notes = (D.notes[t] || []).map((n, i) => `<div class="note"><small>${fmtT(n.t)}</small><p>${esc(n.text)}</p><button data-act="del-note" data-i="${i}">×</button></div>`).join("");
    const tr = D.tracker[t] || {}, habits = tr.habits || [], tdy = D.items.filter(i => i.date === t && i.kind === "task");
    const ring = (v, max, color, lab, act) => { const C = 2 * Math.PI * 15, p = max ? Math.min(1, v / max) : 0; return `<button class="ring" data-act="${act}"><svg viewBox="0 0 40 40"><circle class="trk" cx="20" cy="20" r="15"/><circle cx="20" cy="20" r="15" stroke="${color}" stroke-dasharray="${(C * p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 20 20)"/></svg><b>${v}/${max}</b><small>${lab}</small></button>`; };
    const tm = addDays(parseKey(t), 1), tk = keyOf(tm);
    const tomorrow = dayItems(tk).slice(0, 6).map(i => `<div class="tm" data-act="item" data-id="${esc(i.id)}"><small>${i.time ? fmtT(i.time) : "All day"}</small><span class="dot" style="${cv(i.cat)}"></span>${esc(i.title)}</div>`).join("");
    return `<div class="rhead"><div class="ic">${icon("note", 19)}</div><div><h4>Day notes</h4><p>Up next · thoughts · saved on this device</p></div><button class="x" data-act="notes">${icon("panel", 16)}</button></div>
      <div class="rbody"><h5>Coming up <i>next.</i></h5>${nx || `<div class="empty" style="margin-bottom:12px">You're free for the rest of today.</div>`}
      <div class="label" style="margin-top:20px">Notes</div>${notes ? `<div class="notes">${notes}</div>` : `<div class="empty" style="margin-bottom:12px">Jot a thought below. It's saved on this device.</div>`}
      <div class="label">Today so far</div><div class="rings">${ring(tr.water || 0, D.goals.water, "#2D8CFF", "Water", "water")}${ring(tdy.filter(i => i.done).length, tdy.length, "#0E9F6E", "Tasks", "tasks")}${ring(tr.focus || 0, D.goals.focus, "#7C5CFF", "Focus", "focus")}${ring(habits.filter(Boolean).length, D.habits.length, "#E5486A", "Habits", "habits")}</div>
      <div class="label">Tomorrow</div>${tomorrow || `<div class="empty">Nothing yet.</div>`}</div>
      <div class="jot"><input placeholder="Jot a note…" value="${esc(S.note)}" data-bind="note" id="jot" enterkeyhint="send"><button data-act="send-note">${icon("up", 18)}</button></div>`;
  }

  function sheet() {
    const s = S.sheet;
    if (!s) return "";
    let body = "";
    if (s.type === "add") {
      body = `<div class="grab"></div><h3>Add to ${S.sel === today() ? "today" : shortDay(S.sel)}</h3><div class="meta">${WDS[parseKey(S.sel).getDay()]} ${longDay(S.sel)}</div>${addForm()}`;
    } else if (s.type === "item") {
      const i = D.items.find(x => x.id === s.id && (!s.date || x.date === s.date)) || D.items.find(x => x.id === s.id) || D.unscheduled.find(x => x.id === s.id);
      if (!i) { S.sheet = null; return ""; }
      const c = cat(i.cat);
      const when = i.date ? `${WDS[parseKey(i.date).getDay()]} ${longDay(i.date)} · ${i.allDay ? "All day" : fmtT(i.time) + (i.end ? "–" + fmtT(i.end) : "")}` : "No date yet";
      body = `<div class="grab"></div><span class="chip" style="${cv(i.cat)}"><i></i>${c.label}</span><h3 style="margin-top:10px">${esc(i.title)}</h3>
        <div class="meta">${when}${i.loc ? "<br>" + esc(i.loc) : ""}<br>${i.kind === "task" ? "Reminder" : "Event"} · ${esc(i.cal)}</div>
        <div class="acts">${i.kind === "task" && i.date ? `<button data-act="toggle" data-id="${esc(i.id)}">${i.done ? "Mark as not done" : "Mark as done"}</button>` : ""}
        ${i.editable !== false ? `<label style="display:block"><div class="label">Move to</div><input type="date" class="field" id="moveTo" value="${i.date || S.sel}"></label><button data-act="move-to" data-id="${esc(i.id)}" data-from="${i.date || ""}">Move</button>` : ""}
        <button data-act="open" data-id="${esc(i.id)}">Open in ${i.kind === "task" ? "Reminders" : "Calendar"}</button>
        ${i.editable !== false ? `<button class="danger" data-act="delete" data-id="${esc(i.id)}">Delete</button>` : ""}
        <button data-act="close">Close</button></div>`;
    } else if (s.type === "habits") {
      const h = (D.tracker[today()] || {}).habits || [];
      body = `<div class="grab"></div><h3>Habits</h3><div class="meta">Tick off what you've done today.</div>` + D.habits.map((n, i) => `<div class="todo ${h[i] ? "done" : ""}" style="--c:#E5486A"><button class="cb" data-act="habit" data-i="${i}"></button><div class="b" data-act="habit" data-i="${i}"><div class="ti">${esc(n)}</div></div></div>`).join("") + `<div class="acts"><button data-act="close">Done</button></div>`;
    } else if (s.type === "review") {
      const ws = weekStart(parseKey(S.sel)), days = Array.from({ length: 7 }, (_, i) => keyOf(addDays(ws, i)));
      const list = D.items.filter(i => days.includes(i.date)), ev = list.filter(i => i.kind === "event"), tk = list.filter(i => i.kind === "task");
      const per = {}; list.forEach(i => per[i.date] = (per[i.date] || 0) + 1);
      const busy = days.slice().sort((a, b) => (per[b] || 0) - (per[a] || 0))[0];
      const free = days.filter(k => !list.some(x => x.date === k && x.kind === "event" && x.time && toMin(x.time) >= 17 * 60)).length;
      const by = D.cats.map(c => [c, list.filter(i => i.cat === c.key).length]), mx = Math.max(1, ...by.map(b => b[1]));
      body = `<div class="grab"></div><span class="chip" style="--c:#3451E8;--cs:${dark() ? "rgba(52,81,232,.2)" : "#E8ECFF"}">${icon("spark", 13)} Weekly review</span><h3 style="margin-top:10px">${shortDay(days[0])} – ${shortDay(days[6])}</h3>
        <div class="stat"><div class="gt"><small>Events</small><b>${ev.length}</b></div><div class="gt"><small>Hours booked</small><b>${booked(list).toFixed(1).replace(/\.0$/, "")}</b></div><div class="gt"><small>Tasks done</small><b>${tk.filter(i => i.done).length}/${tk.length}</b></div><div class="gt"><small>Free evenings</small><b>${free}</b></div></div>
        <div class="label">Busiest day</div><div style="margin-bottom:14px">${per[busy] ? `${WDS[parseKey(busy).getDay()]} ${longDay(busy)} · ${per[busy]} things` : "A quiet week."}</div>
        <div class="label">By category</div><div class="bars">${by.map(([c, n]) => `<div class="r" style="${cv(c.key)}"><span>${c.label}</span><i style="width:${(n / mx * 70).toFixed(0)}%"></i><em style="font-style:normal;color:var(--mute)">${n}</em></div>`).join("")}</div>
        <div class="acts"><button data-act="close">Close</button></div>`;
    }
    return `<div class="scrim" data-act="scrim"><div class="sheet">${body}</div></div>`;
  }

  // ── optimistic local changes ──
  function localMove(id, from, to) {
    const un = D.unscheduled.find(i => i.id === id);
    if (un) { D.unscheduled = D.unscheduled.filter(i => i !== un); D.items.push(Object.assign({}, un, { date: to, allDay: true, time: null, done: false })); }
    else { const diff = dayDiff(from, to); D.items.forEach(i => { if (i.id === id) i.date = keyOf(addDays(parseKey(i.date), diff)); }); }
    send({ type: "move", id, from: un ? null : from, to });
    flash(`Moved to ${shortDay(to)}`);
  }
  function submitAdd() {
    const title = S.title.trim();
    if (!title) { const f = document.getElementById("addTitle"); if (f) f.focus(); return; }
    const m = { type: "add", kind: S.kind, title, cat: S.cat || "me", date: S.sel, time: S.time || null, dur: 60 };
    D.items.push({ id: "tmp" + Date.now(), kind: S.kind, title, cat: m.cat, date: S.sel, time: m.time, allDay: !m.time, end: m.time ? `${pad((toMin(m.time) + 60) / 60 % 24 | 0)}:${m.time.slice(3)}` : null, dur: 60, cal: "", done: false });
    send(m);
    S.title = ""; S.sheet = null;
    flash(`Added to ${S.sel === today() ? "today" : shortDay(S.sel)}`);
  }
  function track(values) { const t = today(); D.tracker[t] = Object.assign(D.tracker[t] || {}, values); send({ type: "track", date: t, values }); render(); }

  // ── events ──
  let lastTap = { k: null, t: 0 }, suppress = false;
  document.addEventListener("click", e => {
    if (suppress) { suppress = false; return; }
    const a = e.target.closest("[data-act]");
    if (!a) return;
    const act = a.dataset.act, id = a.dataset.id;
    switch (act) {
      case "view": S.view = a.dataset.v; S.cursor = null; render(); break;
      case "today": S.sel = today(); S.cursor = null; render(); break;
      case "prev": case "next": {
        const c = cursor(), dir = act === "next" ? 1 : -1;
        S.cursor = S.view === "week" ? addDays(c, 7 * dir) : new Date(c.getFullYear(), c.getMonth() + dir, 1);
        render(); break;
      }
      case "chip": { const k = a.dataset.k; S.filter = S.filter.includes(k) ? S.filter.filter(x => x !== k) : S.filter.concat(k); if (S.filter.length === D.cats.length) S.filter = []; render(); break; }
      case "sel": {
        const k = a.dataset.date, now = Date.now();
        if (lastTap.k === k && now - lastTap.t < 380) { S.sel = k; S.sheet = { type: "add" }; lastTap = { k: null, t: 0 }; render(); setTimeout(() => { const f = document.querySelector(".sheet #addTitle"); if (f) f.focus(); }, 60); break; }
        lastTap = { k, t: now }; S.sel = k; render(); break;
      }
      case "add-day": S.sel = a.dataset.date; S.sheet = { type: "add" }; render(); setTimeout(() => { const f = document.querySelector(".sheet #addTitle"); if (f) f.focus(); }, 60); break;
      case "fab-add": S.sheet = { type: "add" }; render(); setTimeout(() => { const f = document.querySelector(".sheet #addTitle"); if (f) f.focus(); }, 60); break;
      case "schedule": localMove(a.dataset.drag, null, S.sel); break;
      case "item": S.sheet = { type: "item", id, date: a.dataset.from }; render(); break;
      case "toggle": { D.items.forEach(i => { if (i.id === id) i.done = !i.done; }); send({ type: "toggle", id }); render(); break; }
      case "open": send({ type: "open", id }); break;
      case "kind": S.kind = a.dataset.v; render(); break;
      case "submit": submitAdd(); break;
      case "move-to": { const v = document.getElementById("moveTo").value; if (v) { S.sheet = null; localMove(id, a.dataset.from || null, v); } break; }
      case "delete": if (confirm("Delete this item?")) { D.items = D.items.filter(i => i.id !== id); D.unscheduled = D.unscheduled.filter(i => i.id !== id); send({ type: "delete", id }); S.sheet = null; flash("Deleted"); } break;
      case "close": S.sheet = null; render(); break;
      case "scrim": if (e.target === a) { S.sheet = null; render(); } break;
      case "review": S.sheet = { type: "review" }; render(); break;
      case "notes": S.notesOpen = !S.notesOpen; render(); break;
      case "send-note": { const t = S.note.trim(); if (!t) break; const k = today(); (D.notes[k] = D.notes[k] || []).push({ t: `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`, text: t }); S.note = ""; send({ type: "note", date: k, text: t }); render(); break; }
      case "del-note": { const k = today(), i = +a.dataset.i; D.notes[k].splice(i, 1); send({ type: "delNote", date: k, index: i }); render(); break; }
      case "water": { const v = ((D.tracker[today()] || {}).water || 0); track({ water: v >= D.goals.water ? 0 : v + 1 }); break; }
      case "focus": { const v = ((D.tracker[today()] || {}).focus || 0); track({ focus: v >= D.goals.focus ? 0 : v + 1 }); break; }
      case "habits": S.sheet = { type: "habits" }; render(); break;
      case "habit": { const h = ((D.tracker[today()] || {}).habits || []).slice(); h[+a.dataset.i] = !h[+a.dataset.i]; track({ habits: h }); break; }
      case "tasks": S.sel = today(); S.notesOpen = false; render(); setTimeout(() => { const el = document.querySelector(".todo"); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 50); break;
    }
  });
  document.addEventListener("input", e => {
    const b = e.target.dataset && e.target.dataset.bind;
    if (!b) return;
    S[b] = e.target.value;
    if (b === "title") document.querySelectorAll(".addbtn").forEach(x => x.classList.toggle("dim", !S.title.trim()));
  });
  document.addEventListener("change", e => { const b = e.target.dataset && e.target.dataset.bind; if (b) S[b] = e.target.value; });
  document.addEventListener("keydown", e => {
    const inField = /INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName);
    if (e.key === "Enter" && document.activeElement && document.activeElement.id === "addTitle") { e.preventDefault(); document.activeElement.blur(); submitAdd(); }
    else if (e.key === "Enter" && document.activeElement && document.activeElement.id === "jot") { e.preventDefault(); document.querySelector("[data-act='send-note']").click(); }
    else if (e.key === "Escape") { S.sheet = null; S.notesOpen = false; render(); }
    else if (!inField && (e.key === "n" || e.key === "N")) { e.preventDefault(); S.sheet = { type: "add" }; render(); setTimeout(() => { const f = document.querySelector(".sheet #addTitle"); if (f) f.focus(); }, 60); }
  });

  // ── drag and drop (mouse drag, or long-press then drag on touch) ──
  let drag = null;
  function startDrag(st, x, y) {
    st.active = true;
    const g = st.el.cloneNode(true); g.classList.add("ghost"); g.style.width = Math.min(st.el.offsetWidth, 220) + "px";
    document.body.appendChild(g); st.ghost = g; document.body.classList.add("dragging");
    moveGhost(x == null ? st.x : x, y == null ? st.y : y);
  }
  function moveGhost(x, y) {
    if (!drag || !drag.ghost) return;
    drag.ghost.style.left = x + "px"; drag.ghost.style.top = y + "px";
    const el = document.elementFromPoint(x, y), cell = el && el.closest(".cell");
    document.querySelectorAll(".cell.drop").forEach(c => c !== cell && c.classList.remove("drop"));
    if (cell) cell.classList.add("drop");
    drag.lx = x; drag.ly = y;
  }
  function endDrag(commit) {
    if (!drag) return;
    clearTimeout(drag.timer);
    const st = drag; drag = null;
    if (!st.active) return;
    suppress = true; setTimeout(() => suppress = false, 250);
    if (st.ghost) st.ghost.remove();
    document.body.classList.remove("dragging");
    document.querySelectorAll(".cell.drop").forEach(c => c.classList.remove("drop"));
    if (!commit) return;
    const el = document.elementFromPoint(st.lx, st.ly), cell = el && el.closest(".cell");
    if (cell && cell.dataset.date !== st.from) localMove(st.id, st.from, cell.dataset.date);
    else if (!cell || cell.dataset.date === st.from) { if (st.from) { S.sheet = { type: "item", id: st.id, date: st.from }; render(); } }
  }
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest("[data-drag]");
    if (!el || e.button > 0) return;
    drag = { el, id: el.dataset.drag, from: el.dataset.from || null, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, mouse: e.pointerType === "mouse", active: false };
    if (!drag.mouse) { const st = drag; st.timer = setTimeout(() => { if (drag === st) startDrag(st); }, 280); }
  });
  document.addEventListener("pointermove", e => {
    if (!drag) return;
    if (!drag.active) {
      const dist = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      if (drag.mouse && dist > 5) startDrag(drag, e.clientX, e.clientY);
      else if (!drag.mouse && dist > 10) { clearTimeout(drag.timer); drag = null; }
      return;
    }
    moveGhost(e.clientX, e.clientY);
  });
  document.addEventListener("pointerup", () => endDrag(true));
  document.addEventListener("pointercancel", () => { if (drag && drag.active) return; endDrag(false); });
  document.addEventListener("touchmove", e => {
    if (drag && drag.active) { e.preventDefault(); const t = e.touches[0]; moveGhost(t.clientX, t.clientY); }
  }, { passive: false });
  document.addEventListener("touchend", () => { if (drag && drag.active) endDrag(true); });
  document.addEventListener("contextmenu", e => { if (e.target.closest("[data-drag]")) e.preventDefault(); });

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);
  setInterval(() => { if (!S.sheet && !drag && !/INPUT|SELECT/.test((document.activeElement || {}).tagName)) render(); }, 60000);
  render();
}

// ─────────────────────────────── widgets ─────────────────────────────────
function themeColors(forced) {
  const mk = (l, d) => forced === "light" ? new Color(l) : forced === "dark" ? new Color(d) : Color.dynamic(new Color(l), new Color(d));
  return {
    bg: mk("#FFFFFF", "#131A2D"), page: mk("#F2F4FA", "#0A0E1C"), line: mk("#E6E9F2", "#232B45"),
    ink: mk("#0E1530", "#EEF1FA"), ink2: mk("#3B4260", "#C3C9DD"), mute: mk("#8A91AB", "#7C84A3"),
    accent: mk("#3451E8", "#6A82FF"), wk: mk("#F5F6FA", "#10162A"), yellow: mk("#FFF1C2", "#3A3216"), field: mk("#F5F6FA", "#0F1528"),
    soft: key => { const c = catInfo(key); return mk(c.soft, c.color + "33"); },
    cat: key => new Color(catInfo(key).color),
  };
}
const serif = s => new Font(C.serifFont, s);
const sans = (s, w) => w === "bold" ? Font.boldSystemFont(s) : w === "semibold" ? Font.semiboldSystemFont(s) : w === "medium" ? Font.mediumSystemFont(s) : Font.systemFont(s);

function txt(stack, s, font, color, opts = {}) {
  const t = stack.addText(String(s));
  t.font = font; t.textColor = color;
  if (opts.lines) t.lineLimit = opts.lines;
  if (opts.scale) t.minimumScaleFactor = opts.scale;
  if (opts.opacity != null) t.textOpacity = opts.opacity;
  if (opts.center) t.centerAlignText();
  return t;
}
const runURL = q => URLScheme.forRunningScript() + (q ? "?" + q : "");

function widgetModel(data) {
  const now = new Date(), t = data.today, nm = now.getHours() * 60 + now.getMinutes();
  const toMin = s => s ? +s.slice(0, 2) * 60 + +s.slice(3, 5) : -1;
  const sortIt = (a, b) => (a.time ? toMin(a.time) : (a.kind === "task" ? -3 : -2)) - (b.time ? toMin(b.time) : (b.kind === "task" ? -3 : -2));
  const todays = data.items.filter(i => i.date === t).sort(sortIt);
  const events = todays.filter(i => i.kind === "event");
  const upcoming = events.filter(i => !i.allDay && toMin(i.end || i.time) > nm);
  const allDay = events.filter(i => i.allDay);
  const tasks = todays.filter(i => i.kind === "task");
  const hours = events.filter(i => !i.allDay).reduce((s, i) => s + (i.dur || 0), 0) / 60;
  const byDay = {};
  for (const i of data.items) (byDay[i.date] = byDay[i.date] || []).push(i);
  for (const k in byDay) byDay[k].sort(sortIt);
  const later = data.items.filter(i => i.date > t && !(i.kind === "task" && i.done)).sort((a, b) => a.date.localeCompare(b.date) || sortIt(a, b));
  const countdown = i => { const m = toMin(i.time) - nm; if (m <= 0) return "now"; return m < 60 ? `in ${m}m` : `in ${m / 60 | 0}h ${m % 60}m`; };
  return { now, t, todays, events, upcoming, allDay, tasks, hours, byDay, later, countdown, nm };
}

function ringImage(frac, color, track, label, size) {
  const s = size || 44, ctx = new DrawContext();
  ctx.size = new Size(s, s); ctx.opaque = false; ctx.respectScreenScale = true;
  const lw = s * 0.1, r = s / 2 - lw / 2 - 1, cx = s / 2, cy = s / 2;
  const arc = (from, to, col) => {
    const p = new Path(), steps = Math.max(2, Math.ceil((to - from) * 60));
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * (from + (to - from) * i / steps);
      const pt = new Point(cx + r * Math.cos(a), cy + r * Math.sin(a));
      i ? p.addLine(pt) : p.move(pt);
    }
    ctx.addPath(p); ctx.setStrokeColor(col); ctx.setLineWidth(lw); ctx.strokePath();
  };
  arc(0, 1, track);
  if (frac > 0) arc(0, Math.min(frac, 0.999), color);
  if (label != null) {
    ctx.setFont(Font.boldSystemFont(s * 0.3)); ctx.setTextColor(color); ctx.setTextAlignedCenter();
    ctx.drawTextInRect(String(label), new Rect(0, s / 2 - s * 0.2, s, s * 0.4));
  }
  return ctx.getImage();
}

function scheduleRow(parent, i, T, opts) {
  const row = parent.addStack(); row.layoutHorizontally(); row.centerAlignContent(); row.spacing = 8;
  row.url = runURL("date=" + i.date);
  if (opts.time !== false) { const tt = row.addStack(); tt.size = new Size(opts.timeW || 36, 0); txt(tt, i.allDay ? "All day" : fmtTime(i.time), sans(opts.ts || 11, "semibold"), T.ink2, { scale: .6, lines: 1 }); tt.addSpacer(); }
  const bar = row.addStack(); bar.size = new Size(3, opts.h || 26); bar.cornerRadius = 1.5; bar.backgroundColor = T.cat(i.cat);
  const b = row.addStack(); b.layoutVertically();
  txt(b, i.title, sans(opts.fs || 12.5, "semibold"), T.ink, { lines: 1, scale: .8 });
  const sub = opts.sub ? opts.sub(i) : (i.loc || i.cal || "");
  if (sub && opts.subs !== false) txt(b, sub, sans(opts.ss || 10), T.mute, { lines: 1 });
  row.addSpacer();
  if (opts.right) { const r = opts.right(i); if (r) { const p = row.addStack(); p.setPadding(3, 6, 3, 6); p.cornerRadius = 7; p.backgroundColor = T.field; txt(p, r, sans(9.5, "semibold"), T.ink2); } }
  return row;
}

function monthGrid(parent, data, M, T, o) {
  const now = new Date(), first = new Date(now.getFullYear(), now.getMonth(), 1), start = weekStart(first);
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const off = (first - start) / DAY | 0, weeks = o.weeks || Math.ceil((Math.round(off) + dim) / 7);
  const g = parent.addStack(); g.layoutVertically(); g.spacing = o.gap;
  const wd = g.addStack(); wd.layoutHorizontally(); wd.spacing = o.gap;
  for (let i = 0; i < 7; i++) {
    const c = wd.addStack(); c.size = new Size(o.w, o.wdH || 12); c.centerAlignContent(); c.addSpacer();
    const n = WEEKDAYS[(i + (C.weekStartsOnMonday ? 1 : 0)) % 7];
    txt(c, o.letters ? n[0] : n.slice(0, 3).toUpperCase(), sans(o.wdF || 8, "semibold"), T.mute);
    c.addSpacer();
  }
  for (let w = 0; w < weeks; w++) {
    const row = g.addStack(); row.layoutHorizontally(); row.spacing = o.gap;
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, w * 7 + i), k = keyOf(d), inMonth = d.getMonth() === now.getMonth(), dow = d.getDay();
      const items = (M.byDay[k] || []).filter(x => !(x.kind === "task" && x.done));
      const cell = row.addStack(); cell.size = new Size(o.w, o.h); cell.layoutVertically(); cell.url = runURL("date=" + k);
      if (o.boxes) {
        cell.cornerRadius = o.r || 8; cell.borderWidth = 1;
        cell.borderColor = k === M.t ? T.accent : T.line;
        cell.backgroundColor = (dow === 0 || dow === 6) && inMonth ? T.wk : T.bg;
        if (k === M.t) cell.borderWidth = 1.5;
      }
      cell.setPadding(o.pt || 0, 0, 0, 0);
      const top = cell.addStack(); top.layoutHorizontally(); top.addSpacer();
      const num = top.addStack(); num.size = new Size(o.numBox, o.numBox); num.cornerRadius = o.numBox / 2; num.centerAlignContent();
      if (k === M.t) num.backgroundColor = T.accent;
      txt(num, d.getDate(), sans(o.nf, k === M.t ? "bold" : "semibold"), k === M.t ? Color.white() : T.ink, { opacity: inMonth ? 1 : .35 });
      top.addSpacer();
      if (o.dots) {
        cell.addSpacer(o.dotGap || 2);
        const dr = cell.addStack(); dr.layoutHorizontally(); dr.spacing = 2.5; dr.addSpacer();
        for (const it of items.slice(0, 3)) { const dt = dr.addStack(); dt.size = new Size(o.dot, o.dot); dt.cornerRadius = o.dot / 2; dt.backgroundColor = T.cat(it.cat); }
        if (!items.length) { const dt = dr.addStack(); dt.size = new Size(o.dot, o.dot); }
        dr.addSpacer();
      }
      cell.addSpacer();
    }
  }
  return weeks;
}

function header(stack, T, big) {
  const now = new Date();
  const h = stack.addStack(); h.layoutVertically();
  txt(h, WEEKDAYS[now.getDay()].toUpperCase(), sans(big ? 10 : 9, "bold"), T.accent);
  txt(h, `${now.getDate()} ${MONTHS[now.getMonth()].slice(0, 3)}`, serif(big ? 30 : 26), T.ink, { lines: 1 });
  return h;
}

function smallWidget(w, data, M, T, param) {
  const top = w.addStack(); top.layoutHorizontally(); top.topAlignContent();
  header(top, T, true); top.addSpacer();
  const done = M.tasks.filter(i => i.done).length;
  const img = top.addImage(ringImage(M.tasks.length ? done / M.tasks.length : 0, new Color(catInfo("work").color), new Color("#8A91AB", .22), M.todays.length, 40));
  img.imageSize = new Size(40, 40);
  w.addSpacer(8);
  if (param === "notes") {
    const notes = (data.notes[M.t] || []).slice(-2).reverse();
    txt(w, "NOTES", sans(8.5, "bold"), T.mute);
    w.addSpacer(4);
    if (!notes.length) txt(w, "Jot a thought in Dayline.", sans(12), T.mute, { lines: 2 });
    for (const n of notes) { txt(w, n.text, sans(11.5, "medium"), T.ink, { lines: 2 }); w.addSpacer(3); }
    w.addSpacer();
    return;
  }
  txt(w, "UP NEXT", sans(8.5, "bold"), T.mute);
  w.addSpacer(5);
  const list = M.upcoming.slice(0, 2);
  if (!list.length) {
    const t2 = M.allDay[0] || M.later[0];
    txt(w, t2 ? t2.title : "Nothing else today", sans(12.5, "semibold"), T.ink, { lines: 2 });
    if (t2) txt(w, t2.date === M.t ? "All day" : shortLabel(t2.date) + (t2.time ? " · " + fmtTime(t2.time) : ""), sans(10), T.mute);
  }
  list.forEach((i, n) => {
    const row = w.addStack(); row.layoutHorizontally(); row.spacing = 7; row.url = runURL("date=" + M.t);
    if (n === 0) { row.backgroundColor = T.yellow; row.cornerRadius = 9; row.setPadding(5, 6, 5, 6); } else row.setPadding(2, 6, 0, 6);
    const bar = row.addStack(); bar.size = new Size(3, 26); bar.cornerRadius = 1.5; bar.backgroundColor = T.cat(i.cat);
    const b = row.addStack(); b.layoutVertically();
    txt(b, i.title, sans(12, "semibold"), T.ink, { lines: 1, scale: .8 });
    txt(b, `${fmtTime(i.time)} · ${M.countdown(i)}`, sans(9.5), T.mute, { lines: 1 });
    w.addSpacer(3);
  });
  w.addSpacer();
}

function shortLabel(k) { const d = parseKey(k); return `${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()}`; }

function mediumWidget(w, data, M, T) {
  w.setPadding(12, 12, 12, 14);
  const row = w.addStack(); row.layoutHorizontally(); row.spacing = 12;
  const left = row.addStack(); left.layoutVertically();
  const now = new Date();
  txt(left, `${MONTHS[now.getMonth()]}`, serif(16), T.ink);
  left.addSpacer(3);
  const f1 = new Date(now.getFullYear(), now.getMonth(), 1);
  const wks = Math.ceil((Math.round((f1 - weekStart(f1)) / DAY) + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7);
  monthGrid(left, data, M, T, { w: 17, h: wks === 6 ? 15 : 17, gap: 1, letters: true, wdH: 11, wdF: 7.5, numBox: 14, nf: 8.5, dots: false, weeks: null });
  const div = row.addStack(); div.size = new Size(1, 0); div.backgroundColor = T.line;
  const right = row.addStack(); right.layoutVertically();
  const hd = right.addStack(); hd.layoutHorizontally(); hd.bottomAlignContent();
  txt(hd, "Today", serif(20), T.ink); hd.addSpacer(6);
  txt(hd, `${M.todays.length} things · ${M.hours.toFixed(1).replace(/\.0$/, "")}h`, sans(10), T.mute);
  right.addSpacer(6);
  let list = M.upcoming.length ? M.upcoming : M.allDay;
  const rows = list.slice(0, 3);
  if (!rows.length) {
    txt(right, "You're free for the rest of today.", sans(12, "medium"), T.ink2, { lines: 2 });
    right.addSpacer(6);
    const t2 = M.later[0];
    if (t2) { txt(right, "NEXT", sans(8.5, "bold"), T.mute); scheduleRow(right, t2, T, { time: false, h: 24, sub: i => shortLabel(i.date) + (i.time ? " · " + fmtTime(i.time) : "") }); }
  }
  rows.forEach((i, n) => { scheduleRow(right, i, T, { h: 24, fs: 12, timeW: 34, right: n === 0 && !i.allDay ? x => M.countdown(x) : null }); if (n < rows.length - 1) right.addSpacer(5); });
  const left2 = M.tasks.filter(i => !i.done).length;
  right.addSpacer();
  if (M.tasks.length) txt(right, `☐ ${left2} to do left`, sans(10, "medium"), T.mute);
}

function largeWidget(w, data, M, T, xl) {
  w.setPadding(14, 14, 12, 14);
  const now = new Date();
  if (xl) {
    // iPad extra large: month on the left, today on the right
    const row = w.addStack(); row.layoutHorizontally(); row.spacing = 16;
    const left = row.addStack(); left.layoutVertically();
    largeWidget._month(left, data, M, T, true);
    const div = row.addStack(); div.size = new Size(1, 0); div.backgroundColor = T.line;
    const right = row.addStack(); right.layoutVertically();
    largeWidget._today(right, M, T, 7, true);
    return;
  }
  largeWidget._month(w, data, M, T, false);
  w.addSpacer(8);
  largeWidget._today(w, M, T, null, false);
}
largeWidget._month = function (w, data, M, T, xl) {
  const now = new Date();
  const hd = w.addStack(); hd.layoutHorizontally(); hd.bottomAlignContent();
  txt(hd, `${MONTHS[now.getMonth()]} ${now.getFullYear()}`, serif(xl ? 28 : 22), T.ink);
  hd.addSpacer();
  txt(hd, `${WEEKDAYS[now.getDay()].slice(0, 3)} ${now.getDate()}`, sans(11, "semibold"), T.accent);
  w.addSpacer(6);
  const mk = keyOf(now).slice(0, 7), counts = {};
  for (const i of data.items) if (i.date.slice(0, 7) === mk) counts[i.cat] = (counts[i.cat] || 0) + 1;
  const chips = w.addStack(); chips.layoutHorizontally(); chips.spacing = 4;
  for (const c of C.categories) {
    const ch = chips.addStack(); ch.layoutHorizontally(); ch.centerAlignContent(); ch.spacing = 3; ch.setPadding(2, 6, 2, 6); ch.cornerRadius = 8; ch.backgroundColor = T.soft(c.key);
    txt(ch, c.label, sans(xl ? 11 : 8.5, "semibold"), T.cat(c.key), { lines: 1 });
    txt(ch, counts[c.key] || 0, sans(xl ? 11 : 8.5, "medium"), T.cat(c.key), { opacity: .65 });
  }
  w.addSpacer(8);
  const first = new Date(now.getFullYear(), now.getMonth(), 1), off = Math.round((first - weekStart(first)) / DAY);
  const weeks = Math.ceil((off + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7);
  const cw = xl ? 52 : 40, ch2 = xl ? (weeks === 6 ? 31 : 37) : (weeks === 6 ? 25 : 28);
  monthGrid(w, data, M, T, { w: cw, h: ch2, gap: 3, letters: false, wdH: 11, wdF: 7.5, numBox: xl ? 18 : 16, nf: xl ? 11 : 9.5, dots: true, dot: 4, dotGap: 1, boxes: true, r: 7, pt: 2, weeks });
  return weeks;
};
largeWidget._today = function (w, M, T, rows, xl) {
  const first = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const weeks = Math.ceil((Math.round((first - weekStart(first)) / DAY) + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
  const th = w.addStack(); th.layoutHorizontally(); th.bottomAlignContent();
  txt(th, "Today", serif(xl ? 22 : 17), T.ink); th.addSpacer(6);
  txt(th, `${M.todays.length} things · ${M.hours.toFixed(1).replace(/\.0$/, "")}h booked`, sans(9.5), T.mute);
  th.addSpacer();
  const left = M.tasks.filter(i => !i.done).length;
  if (M.tasks.length) txt(th, `${left} to do`, sans(9.5, "semibold"), T.accent);
  w.addSpacer(xl ? 10 : 4);
  const n = rows || (weeks === 6 ? 2 : 3);
  const list = (M.upcoming.length ? M.upcoming : M.allDay.concat(M.later)).slice(0, n);
  if (!list.length) txt(w, "Nothing else today.", sans(11), T.mute);
  list.forEach((i, x) => { scheduleRow(w, i, T, { h: xl ? 28 : 20, fs: 11.5, ss: 9.5, timeW: 34, ts: 10, subs: !!xl, time: i.date === M.t, right: i.date === M.t ? (x === 0 && !i.allDay ? y => M.countdown(y) : null) : y => shortLabel(y.date) }); if (x < list.length - 1) w.addSpacer(xl ? 7 : 4); });
  w.addSpacer();
};

function accessoryWidget(w, family, M) {
  const next = M.upcoming[0];
  if (family === "accessoryCircular") {
    const s = w.addStack(); s.layoutVertically(); s.centerAlignContent();
    w.addAccessoryWidgetBackground = true;
    const a = s.addStack(); a.addSpacer(); txt(a, String(new Date().getDate()), Font.boldRoundedSystemFont ? Font.boldRoundedSystemFont(20) : Font.boldSystemFont(20), Color.white()); a.addSpacer();
    const b = s.addStack(); b.addSpacer(); txt(b, `${M.todays.length} things`, Font.systemFont(9), Color.white()); b.addSpacer();
  } else if (family === "accessoryInline") {
    txt(w, next ? `${fmtTime(next.time)} ${next.title}` : `${M.todays.length} things today`, Font.systemFont(12), Color.white());
  } else {
    const s = w.addStack(); s.layoutVertically();
    txt(s, next ? `${fmtTime(next.time)} · ${M.countdown(next)}` : "DAYLINE", Font.semiboldSystemFont(11), Color.white(), { opacity: .8 });
    txt(s, next ? next.title : "Nothing else today", Font.boldSystemFont(14), Color.white(), { lines: 1 });
    const more = M.upcoming.length - 1;
    txt(s, more > 0 ? `+${more} more · ${M.tasks.filter(i => !i.done).length} to do` : `${M.tasks.filter(i => !i.done).length} to do left`, Font.systemFont(11), Color.white(), { opacity: .8 });
  }
}

async function buildWidget(family, param) {
  const now = new Date();
  const data = await buildData({ from: addDays(new Date(now.getFullYear(), now.getMonth(), 1), -7), to: addDays(new Date(now.getFullYear(), now.getMonth() + 1, 1), 45) });
  const M = widgetModel(data);
  const forced = ["light", "dark"].includes(param) ? param : (C.theme !== "auto" ? C.theme : null);
  const T = themeColors(forced);
  const w = new ListWidget();
  w.url = runURL("date=" + M.t);
  const next = M.upcoming[0];
  let refresh = new Date(Date.now() + 15 * 60000);
  if (next) { const s = parseKey(next.date); s.setHours(+next.time.slice(0, 2), +next.time.slice(3, 5)); if (s > now && s < refresh) refresh = s; }
  w.refreshAfterDate = refresh;
  if (family && family.startsWith("accessory")) { accessoryWidget(w, family, M); return w; }
  w.backgroundColor = T.bg;
  w.setPadding(14, 14, 14, 14);
  if (data.noAccess) { txt(w, "Dayline", serif(22), T.ink); txt(w, "Open the script once and allow Calendar and Reminders access.", sans(11), T.mute); return w; }
  if (family === "small") smallWidget(w, data, M, T, param);
  else if (family === "medium") mediumWidget(w, data, M, T);
  else largeWidget(w, data, M, T, family === "extraLarge");
  return w;
}

// ──────────────────────────────── main ───────────────────────────────────
const qp = args.queryParameters || {};
if (config.runsInWidget || config.runsInAccessoryWidget) {
  const param = (args.widgetParameter || "").trim().toLowerCase();
  Script.setWidget(await buildWidget(config.widgetFamily, param));
} else if (C.previewWidget) {
  const w = await buildWidget(C.previewWidget, "");
  if (C.previewWidget === "small") await w.presentSmall();
  else if (C.previewWidget === "medium") await w.presentMedium();
  else if (C.previewWidget === "extraLarge") await w.presentExtraLarge();
  else await w.presentLarge();
} else {
  await presentApp(qp.date && /^\d{4}-\d\d-\d\d$/.test(qp.date) ? qp.date : null);
}
Script.complete();
