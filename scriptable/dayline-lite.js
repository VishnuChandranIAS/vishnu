// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;

// DAYLINE LITE: a calendar widget and app for Scriptable.
// Uses your iPhone Calendar and Reminders. Paste it all into a new script,
// tap ▶︎ once to allow access, then add a Scriptable widget (small, medium
// or large) and pick this script. Widget parameter: "light" or "dark".

const CFG = {
  mondayFirst: true,
  h24: true,
  // A calendar or reminder list joins the first category whose words match its name.
  cats: [
    ["work",   "Work",   "#3451E8", "#E8ECFF", "work office job team"],
    ["me",     "Me",     "#7C5CFF", "#EFEAFF", "me personal home calendar reminders"],
    ["family", "Family", "#E0559B", "#FFE6F3", "family kids birthdays"],
    ["health", "Health", "#0E9F6E", "#E0F6EC", "health fitness gym sport doctor"],
    ["money",  "Money",  "#D48A00", "#FFF3D1", "money bills finance payments"],
    ["trips",  "Trips",  "#E5486A", "#FFE8EE", "trips travel holiday holidays vacation"],
  ].map(([key, label, color, soft, words]) => ({ key, label, color, soft, words: words.split(" ") })),
  fallback: "me",
};

// ── helpers ──
const DAY = 864e5;
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const p2 = n => String(n).padStart(2, "0");
const key = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const hm = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
const day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const weekStart = d => plus(day0(d), -(CFG.mondayFirst ? (d.getDay() + 6) % 7 : d.getDay()));
const mins = t => t ? +t.slice(0, 2) * 60 + +t.slice(3) : -1;
const fmt = t => {
  if (!t || CFG.h24) return t || "";
  const h = +t.slice(0, 2);
  return `${h % 12 || 12}${t.slice(2) === ":00" ? "" : t.slice(2)}${h < 12 ? "am" : "pm"}`;
};
const catOf = cal => {
  const name = ((cal && cal.title) || "").toLowerCase();
  const hit = CFG.cats.find(c => c.words.some(w => new RegExp(`\\b${w}\\b`).test(name)));
  return hit ? hit.key : CFG.fallback;
};
const cat = k => CFG.cats.find(c => c.key === k) || CFG.cats[0];
const order = (a, b) => (a.time ? mins(a.time) : -1) - (b.time ? mins(b.time) : -1);

// ── data ──
const NATIVE = {};
async function load(from, to) {
  const items = [], undated = [];
  let events = [], rems = [];
  try { events = await CalendarEvent.between(from, to); } catch (e) {}
  try { rems = await Reminder.allIncomplete(); } catch (e) {}
  for (const e of events) {
    const id = e.identifier + "@" + e.startDate.getTime();
    NATIVE[id] = e;
    const base = { id, kind: "event", title: e.title || "Untitled", cat: catOf(e.calendar), loc: e.location || "", cal: e.calendar ? e.calendar.title : "" };
    if (e.isAllDay) {
      const last = day0(new Date(Math.max(e.endDate - 1, e.startDate)));
      for (let d = day0(e.startDate); d <= last; d = plus(d, 1)) if (d >= from && d < to) items.push({ ...base, date: key(d), time: null });
    } else {
      items.push({ ...base, date: key(e.startDate), time: hm(e.startDate), end: hm(e.endDate), dur: (e.endDate - e.startDate) / 6e4 });
    }
  }
  for (const r of rems) {
    NATIVE[r.identifier] = r;
    const t = { id: r.identifier, kind: "task", title: r.title || "Untitled", cat: catOf(r.calendar), cal: r.calendar ? r.calendar.title : "" };
    if (!r.dueDate) undated.push(t);
    else items.push({ ...t, date: key(r.dueDate), time: r.dueDateIncludesTime ? hm(r.dueDate) : null });
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || order(a, b));
  const byDay = {};
  for (const i of items) (byDay[i.date] = byDay[i.date] || []).push(i);
  return { items, undated, byDay, access: events.length + rems.length > 0 };
}

function today(data) {
  const now = new Date(), t = key(now), nowM = now.getHours() * 60 + now.getMinutes();
  const list = data.byDay[t] || [];
  const timed = list.filter(i => i.kind === "event" && i.time);
  return {
    t, list, nowM,
    next: timed.filter(i => mins(i.end) > nowM),
    allDay: list.filter(i => i.kind === "event" && !i.time),
    todo: data.items.filter(i => i.kind === "task" && i.date <= t),
    hours: timed.reduce((s, i) => s + i.dur, 0) / 60,
    later: data.items.filter(i => i.date > t),
    countdown: i => { const m = mins(i.time) - nowM; return m <= 0 ? "now" : m < 60 ? `in ${m}m` : `in ${m / 60 | 0}h ${m % 60}m`; },
  };
}

// ── widget ──
function palette(force) {
  const c = (l, d) => force === "light" ? new Color(l) : force === "dark" ? new Color(d) : Color.dynamic(new Color(l), new Color(d));
  return {
    bg: c("#FFFFFF", "#131A2D"), line: c("#E6E9F2", "#232B45"), wk: c("#F5F6FA", "#10162A"),
    ink: c("#0E1530", "#EEF1FA"), mute: c("#8A91AB", "#7C84A3"), accent: c("#3451E8", "#6A82FF"),
    hot: c("#FFF1C2", "#3A3216"), soft: k => c(cat(k).soft, cat(k).color + "33"), col: k => new Color(cat(k).color),
  };
}
const F = {
  serif: s => new Font("Georgia", s),
  b: s => Font.boldSystemFont(s), sb: s => Font.semiboldSystemFont(s), r: s => Font.systemFont(s),
};
function text(stack, s, font, color, lines) {
  const t = stack.addText(String(s));
  t.font = font; t.textColor = color;
  if (lines) { t.lineLimit = lines; t.minimumScaleFactor = 0.8; }
  return t;
}
const link = d => URLScheme.forRunningScript() + (d ? "?date=" + d : "");

function row(parent, i, P, T, showTime, badge) {
  const r = parent.addStack();
  r.centerAlignContent(); r.spacing = 7; r.url = link(i.date);
  if (showTime) { const s = r.addStack(); s.size = new Size(34, 0); text(s, i.time ? fmt(i.time) : "All day", F.sb(10), P.mute, 1); }
  const bar = r.addStack(); bar.size = new Size(3, 22); bar.cornerRadius = 1.5; bar.backgroundColor = P.col(i.cat);
  const b = r.addStack(); b.layoutVertically();
  text(b, i.title, F.sb(12), P.ink, 1);
  const sub = i.loc || i.cal;
  if (sub) text(b, sub, F.r(9.5), P.mute, 1);
  r.addSpacer();
  if (badge) text(r, badge, F.sb(9.5), P.accent);
}

function grid(parent, data, P, o) {
  const now = new Date(), t = key(now), start = weekStart(new Date(now.getFullYear(), now.getMonth(), 1));
  const g = parent.addStack(); g.layoutVertically(); g.spacing = o.gap;
  const head = g.addStack(); head.spacing = o.gap;
  for (let i = 0; i < 7; i++) {
    const c = head.addStack(); c.size = new Size(o.w, 11); c.addSpacer();
    text(c, WD[(i + (CFG.mondayFirst ? 1 : 0)) % 7].slice(0, o.big ? 3 : 1).toUpperCase(), F.sb(7.5), P.mute);
    c.addSpacer();
  }
  for (let w = 0; w < o.weeks; w++) {
    const r = g.addStack(); r.spacing = o.gap;
    for (let i = 0; i < 7; i++) {
      const d = plus(start, w * 7 + i), k = key(d), inMonth = d.getMonth() === now.getMonth();
      const c = r.addStack(); c.size = new Size(o.w, o.h); c.layoutVertically(); c.url = link(k);
      if (o.big) {
        c.cornerRadius = 7; c.borderWidth = k === t ? 1.5 : 1; c.borderColor = k === t ? P.accent : P.line;
        if (inMonth && (d.getDay() === 0 || d.getDay() === 6)) c.backgroundColor = P.wk;
        c.setPadding(2, 0, 0, 0);
      }
      const top = c.addStack(); top.addSpacer();
      const n = top.addStack(); n.size = new Size(o.num, o.num); n.cornerRadius = o.num / 2; n.centerAlignContent();
      if (k === t) n.backgroundColor = P.accent;
      const nt = text(n, d.getDate(), k === t ? F.b(o.font) : F.sb(o.font), k === t ? Color.white() : P.ink);
      if (!inMonth) nt.textOpacity = 0.35;
      top.addSpacer();
      if (o.big) {
        const dots = c.addStack(); dots.spacing = 2.5; dots.addSpacer();
        for (const i2 of (data.byDay[k] || []).slice(0, 3)) { const dt = dots.addStack(); dt.size = new Size(4, 4); dt.cornerRadius = 2; dt.backgroundColor = P.col(i2.cat); }
        dots.addSpacer();
      }
      c.addSpacer();
    }
  }
}

function weeksIn(now) {
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.ceil((Math.round((first - weekStart(first)) / DAY) + days) / 7);
}

async function widget(family, param) {
  const now = new Date();
  const data = await load(plus(new Date(now.getFullYear(), now.getMonth(), 1), -7), plus(now, 45));
  const T = today(data), P = palette(param);
  const w = new ListWidget();
  w.url = link(T.t);
  w.refreshAfterDate = new Date(Date.now() + 15 * 6e4);
  const next = T.next[0];

  if (family && family.startsWith("accessory")) {
    const line = next ? `${fmt(next.time)} ${next.title}` : `${T.list.length} things today`;
    if (family === "accessoryInline") text(w, line, F.r(12), Color.white());
    else if (family === "accessoryCircular") { w.addAccessoryWidgetBackground = true; text(w, now.getDate(), F.b(20), Color.white()).centerAlignText(); text(w, `${T.list.length} things`, F.r(9), Color.white()).centerAlignText(); }
    else {
      text(w, next ? `${fmt(next.time)} · ${T.countdown(next)}` : "TODAY", F.sb(11), Color.white());
      text(w, next ? next.title : "Nothing else today", F.b(14), Color.white(), 1);
      text(w, `${T.todo.length} to do`, F.r(11), Color.white());
    }
    return w;
  }

  w.backgroundColor = P.bg;
  w.setPadding(14, 14, 12, 14);
  if (!data.access) { text(w, "Dayline", F.serif(22), P.ink); text(w, "Run the script once in Scriptable and allow Calendar and Reminders.", F.r(11), P.mute); return w; }

  if (family === "small") {
    const top = w.addStack(); top.topAlignContent();
    const h = top.addStack(); h.layoutVertically();
    text(h, WD[now.getDay()].toUpperCase(), F.b(9), P.accent);
    text(h, `${now.getDate()} ${MON[now.getMonth()].slice(0, 3)}`, F.serif(26), P.ink, 1);
    top.addSpacer();
    const badge = top.addStack(); badge.size = new Size(30, 30); badge.cornerRadius = 15; badge.backgroundColor = P.accent; badge.centerAlignContent();
    text(badge, T.list.length, F.b(12), Color.white());
    w.addSpacer(8);
    text(w, "UP NEXT", F.b(8.5), P.mute);
    w.addSpacer(4);
    const list = T.next.slice(0, 2);
    if (!list.length) text(w, "Nothing else today", F.sb(12), P.ink, 2);
    list.forEach((i, n) => {
      const r = w.addStack(); r.spacing = 6; r.setPadding(4, 6, 4, 6); r.cornerRadius = 8;
      if (n === 0) r.backgroundColor = P.hot;
      const bar = r.addStack(); bar.size = new Size(3, 24); bar.cornerRadius = 1.5; bar.backgroundColor = P.col(i.cat);
      const b = r.addStack(); b.layoutVertically();
      text(b, i.title, F.sb(11.5), P.ink, 1);
      text(b, `${fmt(i.time)} · ${T.countdown(i)}`, F.r(9.5), P.mute, 1);
    });
    w.addSpacer();
    return w;
  }

  const weeks = weeksIn(now);
  if (family === "medium") {
    const r = w.addStack(); r.spacing = 12;
    const left = r.addStack(); left.layoutVertically();
    text(left, MON[now.getMonth()], F.serif(15), P.ink);
    left.addSpacer(3);
    grid(left, data, P, { weeks, w: 17, h: weeks === 6 ? 15 : 17, gap: 1, num: 14, font: 8.5 });
    const div = r.addStack(); div.size = new Size(1, 0); div.backgroundColor = P.line;
    const right = r.addStack(); right.layoutVertically();
    const h = right.addStack(); h.bottomAlignContent();
    text(h, "Today", F.serif(19), P.ink); h.addSpacer(6);
    text(h, `${T.list.length} things · ${T.hours.toFixed(1).replace(/\.0$/, "")}h`, F.r(10), P.mute);
    right.addSpacer(6);
    const list = (T.next.length ? T.next : T.allDay.concat(T.later)).slice(0, 3);
    if (!list.length) text(right, "You're free today.", F.sb(12), P.mute);
    list.forEach((i, n) => { row(right, i, P, T, i.date === T.t, n === 0 && i.time && i.date === T.t ? T.countdown(i) : i.date !== T.t ? i.date.slice(8) * 1 + " " + MON[+i.date.slice(5, 7) - 1].slice(0, 3) : null); right.addSpacer(4); });
    right.addSpacer();
    if (T.todo.length) text(right, `☐ ${T.todo.length} to do`, F.r(10), P.mute);
    return w;
  }

  // large
  const h = w.addStack(); h.bottomAlignContent();
  text(h, `${MON[now.getMonth()]} ${now.getFullYear()}`, F.serif(22), P.ink);
  h.addSpacer();
  text(h, `${WD[now.getDay()].slice(0, 3)} ${now.getDate()}`, F.sb(11), P.accent);
  w.addSpacer(6);
  const month = key(now).slice(0, 7), chips = w.addStack(); chips.spacing = 4;
  for (const c of CFG.cats) {
    const n = data.items.filter(i => i.cat === c.key && i.date.startsWith(month)).length;
    const ch = chips.addStack(); ch.setPadding(2, 6, 2, 6); ch.cornerRadius = 8; ch.backgroundColor = P.soft(c.key);
    text(ch, `${c.label} ${n}`, F.sb(8.5), P.col(c.key), 1);
  }
  w.addSpacer(8);
  grid(w, data, P, { weeks, big: true, w: 40, h: weeks === 6 ? 25 : 28, gap: 3, num: 16, font: 9.5 });
  w.addSpacer(8);
  const th = w.addStack(); th.bottomAlignContent();
  text(th, "Today", F.serif(17), P.ink); th.addSpacer(6);
  text(th, `${T.list.length} things · ${T.hours.toFixed(1).replace(/\.0$/, "")}h booked`, F.r(9.5), P.mute);
  th.addSpacer();
  if (T.todo.length) text(th, `${T.todo.length} to do`, F.sb(9.5), P.accent);
  w.addSpacer(4);
  const list = (T.next.length ? T.next : T.allDay).slice(0, weeks === 6 ? 2 : 3);
  if (!list.length) text(w, "Nothing else today.", F.r(11), P.mute);
  list.forEach((i, n) => { row(w, i, P, T, true, n === 0 && i.time ? T.countdown(i) : null); w.addSpacer(3); });
  w.addSpacer();
  return w;
}

// ── app (runs when you tap the widget or run the script) ──
async function app(selected) {
  const now = new Date();
  const range = () => load(new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth() + 4, 1));
  const pack = d => ({ items: d.items, undated: d.undated, access: d.access, cats: CFG.cats, sel: selected || key(new Date()), monday: CFG.mondayFirst, h24: CFG.h24 });
  const wv = new WebView();
  await wv.loadHTML(page(pack(await range())));
  let open = true;
  const closed = wv.present(true).then(() => { open = false; });
  while (open) {
    let msg = null;
    try { msg = await Promise.race([wv.evaluateJavaScript("wait(completion)", true), closed]); } catch (e) { break; }
    if (!open || !msg) break;
    const m = JSON.parse(msg), n = NATIVE[m.id];
    try {
      if (m.type === "done" && n) { n.isCompleted = true; n.save(); }
      if (m.type === "open" && n) Safari.open(n.startDate ? "calshow:" + Math.floor(n.startDate / 1000 - 978307200) : "x-apple-reminderkit://");
      if (m.type === "add") {
        const [y, mo, d] = m.date.split("-").map(Number), start = new Date(y, mo - 1, d);
        if (m.time) start.setHours(+m.time.slice(0, 2), +m.time.slice(3));
        if (m.kind === "task") { const r = new Reminder(); r.title = m.title; r.dueDate = start; r.dueDateIncludesTime = !!m.time; r.save(); }
        else {
          const e = new CalendarEvent(); e.title = m.title; e.startDate = start;
          e.isAllDay = !m.time; e.endDate = m.time ? new Date(+start + 36e5) : start; e.save();
        }
      }
    } catch (e) { console.error(e); }
    try { await wv.evaluateJavaScript(`update(${JSON.stringify(pack(await range()))})`); } catch (e) { break; }
  }
}

function page(data) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>
:root{--bg:#F2F4FA;--card:#fff;--line:#E6E9F2;--ink:#0E1530;--mute:#8A91AB;--acc:#3451E8;--wk:#F5F6FA;--serif:ui-serif,"New York",Georgia,serif}
@media(prefers-color-scheme:dark){:root{--bg:#0A0E1C;--card:#131A2D;--line:#232B45;--ink:#EEF1FA;--mute:#7C84A3;--acc:#6A82FF;--wk:#10162A}}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;padding:16px 14px 40px;background:var(--bg);color:var(--ink);font:14px -apple-system,system-ui,sans-serif}
button,input,select{font:inherit;color:inherit;border:0;background:none}
.card{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:16px;margin-bottom:14px}
h1{font:400 40px/1 var(--serif);margin:4px 0 14px}h2{font:400 26px var(--serif);margin:0;flex:1}h3{font:400 22px var(--serif);margin:0 0 2px}
.eye{font-size:11px;letter-spacing:.15em;color:var(--mute);font-weight:600;text-transform:uppercase}
.row{display:flex;align-items:center;gap:8px}
.nav{width:34px;height:34px;border:1px solid var(--line);border-radius:50%}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
.chip{background:var(--s);color:var(--c);border-radius:99px;padding:4px 10px;font-size:12px;font-weight:600}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}
.wd{font-size:10px;color:var(--mute);text-align:center;font-weight:600}
.cell{border:1px solid var(--line);border-radius:12px;min-height:50px;padding:6px 2px;text-align:center}
.cell.wk{background:var(--wk)}.cell.out{opacity:.4}.cell.sel{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}
.cell b{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;font-weight:600}
.cell.now b{background:var(--acc);color:#fff}
.dots{display:flex;gap:3px;justify-content:center;margin-top:4px}.dots i{width:5px;height:5px;border-radius:50%}
.sub{color:var(--mute);font-size:12.5px}
.item{display:flex;gap:12px;padding:11px 0;border-bottom:1px solid var(--line)}.item:last-child{border:0}
.item .t{width:44px;font-weight:600;font-size:13px}.item .bar{width:3px;border-radius:3px}.item .x{flex:1;min-width:0}
.ck{width:20px;height:20px;border:1.5px solid var(--line);border-radius:50%;flex:none}
.lab{font-size:11px;letter-spacing:.15em;color:var(--mute);font-weight:600;margin:16px 0 4px;text-transform:uppercase}
.add{display:grid;gap:8px;margin-top:12px}.add input,.add select{height:44px;border:1px solid var(--line);border-radius:12px;padding:0 12px;background:var(--card)}
.btn{height:44px;border-radius:99px;background:var(--acc);color:#fff;font-weight:600}
.badge{background:var(--wk);border-radius:8px;padding:3px 7px;font-size:12px;font-weight:600}
</style></head><body><div id="app"><p style="padding:20px">Loading…</p></div><script>
window.onerror=function(m,s,l){document.getElementById("app").innerHTML='<div class="card">Dayline hit an error: '+String(m).replace(/</g,"&lt;")+" (line "+l+")</div>"};
const pk=k=>{const a=k.split("-");return new Date(+a[0],a[1]-1,+a[2])};
let D=${JSON.stringify(data).replace(/</g, "\\u003c")},view=pk(D.sel),waiter=null,queue=[];
const MON=${JSON.stringify(MON)},WD=${JSON.stringify(WD)};
const p2=n=>String(n).padStart(2,"0"),key=d=>d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate());
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const cat=k=>D.cats.find(c=>c.key===k)||D.cats[0];
const dark=matchMedia("(prefers-color-scheme:dark)").matches;
const cs=k=>{const c=cat(k);return "--c:"+c.color+";--s:"+(dark?c.color+"33":c.soft)};
const fmt=t=>{if(!t)return"All day";if(D.h24)return t;const h=+t.slice(0,2);return(h%12||12)+(t.slice(3)==="00"?"":":"+t.slice(3))+(h<12?"am":"pm")};
function send(m){if(waiter){const w=waiter;waiter=null;w(JSON.stringify(m))}else queue.push(m)}
function wait(c){queue.length?c(JSON.stringify(queue.shift())):waiter=c}
function update(d){d.sel=D.sel;D=d;render()}
function render(){
  const t=key(new Date()),y=view.getFullYear(),m=view.getMonth(),first=new Date(y,m,1);
  const off=D.monday?(first.getDay()+6)%7:first.getDay(),start=new Date(y,m,1-off);
  const by={};D.items.forEach(i=>(by[i.date]=by[i.date]||[]).push(i));
  const month=key(first).slice(0,7);
  const chips=D.cats.map(c=>'<span class="chip" style="'+cs(c.key)+'">'+c.label+" "+D.items.filter(i=>i.cat===c.key&&i.date.startsWith(month)).length+"</span>").join("");
  let cells="";for(let i=0;i<7;i++)cells+='<div class="wd">'+WD[(i+(D.monday?1:0))%7].slice(0,3).toUpperCase()+"</div>";
  for(let i=0;i<42;i++){const d=new Date(y,m,1-off+i),k=key(d),dw=d.getDay();
    cells+='<div class="cell'+(dw%6===0?" wk":"")+(d.getMonth()!==m?" out":"")+(k===t?" now":"")+(k===D.sel?" sel":"")+'" onclick="pick(\\''+k+'\\')"><b>'+d.getDate()+'</b><div class="dots">'+(by[k]||[]).slice(0,3).map(x=>'<i style="background:'+cat(x.cat).color+'"></i>').join("")+"</div></div>"}
  const s=pk(D.sel),list=by[D.sel]||[],ev=list.filter(i=>i.kind==="event"),todo=D.items.filter(i=>i.kind==="task"&&(D.sel===t?i.date<=t:i.date===D.sel));
  const hours=ev.filter(i=>i.time).reduce((a,i)=>a+i.dur,0)/60;
  const ev_html=ev.map(i=>'<div class="item" onclick="send({type:\\'open\\',id:\\''+i.id+'\\'})"><div class="t">'+fmt(i.time)+'</div><div class="bar" style="background:'+cat(i.cat).color+'"></div><div class="x"><div>'+esc(i.title)+'</div><div class="sub">'+esc(i.loc||i.cal)+"</div></div></div>").join("")||'<p class="sub">Nothing scheduled.</p>';
  const todo_html=todo.concat(D.sel===t?D.undated:[]).map(i=>'<div class="item"><button class="ck" style="border-color:'+cat(i.cat).color+'" onclick="done(\\''+i.id+'\\')"></button><div class="x"><div>'+esc(i.title)+'</div><div class="sub">'+(i.date?(i.date<t?"Overdue · ":"")+fmt(i.time):"No date")+" · "+esc(i.cal)+"</div></div></div>").join("")||'<p class="sub">No tasks.</p>';
  const up=D.items.filter(i=>i.date>t).slice(0,8).map(i=>{const n=Math.round((pk(i.date)-pk(t))/864e5);
    return '<div class="item"><div class="t" style="color:'+cat(i.cat).color+'">'+MON[+i.date.slice(5,7)-1].slice(0,3).toUpperCase()+"<br>"+(+i.date.slice(8))+'</div><div class="x"><div>'+esc(i.title)+'</div><div class="sub">'+fmt(i.time)+" · "+esc(i.cal)+'</div></div><span class="badge">'+(n===1?"Tomorrow":n+"d")+"</span></div>"}).join("")||'<p class="sub">Nothing coming up.</p>';
  let times='<option value="">All day</option>';for(let h=6;h<24;h++)for(const mm of["00","30"])times+='<option value="'+p2(h)+":"+mm+'">'+fmt(p2(h)+":"+mm)+"</option>";
  document.getElementById("app").innerHTML=
   '<div class="eye">Calendar</div><h1>Every date, one place.</h1>'+(D.access?"":'<div class="card">Allow Calendar and Reminders for Scriptable in the Settings app.</div>')+
   '<div class="card"><div class="row"><button class="nav" onclick="go(-1)">‹</button><button class="nav" onclick="go(1)">›</button><h2>'+MON[m]+" "+y+'</h2><button class="badge" onclick="pick(\\''+t+'\\',1)">Today</button></div><div class="chips">'+chips+'</div><div class="grid">'+cells+"</div></div>"+
   '<div class="card"><h3>'+(D.sel===t?"Today":WD[s.getDay()])+'</h3><div class="sub">'+s.getDate()+" "+MON[s.getMonth()]+" · "+list.length+" things · "+(Math.round(hours*10)/10)+'h booked</div><div class="lab">Schedule</div>'+ev_html+'<div class="lab">To do</div>'+todo_html+
   '<div class="add"><input id="ttl" placeholder="Add to '+(D.sel===t?"today":s.getDate()+" "+MON[s.getMonth()].slice(0,3))+'…"><div class="row"><select id="knd" style="flex:1"><option value="event">Event</option><option value="task">Task</option></select><select id="tm" style="flex:1">'+times+'</select></div><button class="btn" onclick="add()">+ Add</button></div></div>'+
   '<div class="card"><h3>Coming up</h3><div class="sub">The next eight</div>'+up+"</div>"}
function pick(k,jump){D.sel=k;if(jump)view=pk(k);render()}
function go(n){view=new Date(view.getFullYear(),view.getMonth()+n,1);render()}
function done(id){D.items=D.items.filter(i=>i.id!==id);D.undated=D.undated.filter(i=>i.id!==id);send({type:"done",id});render()}
function add(){const title=document.getElementById("ttl").value.trim();if(!title)return;
  const m={type:"add",title,kind:document.getElementById("knd").value,time:document.getElementById("tm").value||null,date:D.sel};
  D.items.push({id:"new",kind:m.kind,title,cat:"me",date:m.date,time:m.time,cal:"",dur:60});send(m);render()}
render();
<\/script></body></html>`;
}

// ── main ──
async function access() {
  const missing = [];
  let cals = [], lists = [];
  try { cals = await Calendar.forEvents(); } catch (e) {}
  try { lists = await Calendar.forReminders(); } catch (e) {}
  if (!cals.length) missing.push("Calendars");
  if (!lists.length) missing.push("Reminders");
  return missing;
}
async function showError(e) {
  const a = new Alert();
  a.title = "Dayline error";
  a.message = String(e && e.message || e);
  a.addAction("OK");
  await a.present();
}
if (config.runsInWidget || config.runsInAccessoryWidget) {
  Script.setWidget(await widget(config.widgetFamily, (args.widgetParameter || "").trim().toLowerCase()));
} else try {
  const missing = await access();
  if (missing.length) {
    const a = new Alert();
    a.title = "Dayline needs access";
    a.message = `Scriptable can't read your ${missing.join(" and ")}.\n\nOpen Settings → Apps → Scriptable. Set Calendars to Full Access and turn Reminders on. Then run Dayline again.`;
    a.addAction("Open Settings");
    a.addCancelAction("Later");
    if (await a.present() === 0) Safari.open("app-settings:");
  } else {
    const d = (args.queryParameters || {}).date;
    await app(/^\d{4}-\d\d-\d\d$/.test(d || "") ? d : null);
  }
} catch (e) { await showError(e); }
Script.complete();
