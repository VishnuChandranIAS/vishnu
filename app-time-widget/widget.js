// App time: iOS shares no Screen Time data with widgets, so the person starts and stops a timer for each app.
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const DEFAULT_APPS = "Instagram, YouTube, WhatsApp, Facebook, TikTok";
const MIN = 60000, CAP = 120 * MIN, ADD = 10 * MIN;   // a forgotten timer stops itself after 2 hours
const P = (light, dark) => ({ light, dark });
const GROUND = P("#C4122F", "#8E0B21"), WELL = P("#8C0A20", "#5A0615"), INK = "#FFFFFF", GRAY = P("#FFE6EA", "#E9C3CA"), DEEP = P("#8C0A20", "#7A081B"), TRACK = "#FFFFFF33";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };

// Time
const dayStart = (ms, back = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime(); };
const keyOf = ms => { const d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => ({ at: dayStart(now, -i - 1) + 1000, state: {} }));
const fmt = ms => { const m = Math.floor(ms / MIN); return m < 60 ? m + "m" : Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : ""); };
const long = ms => { const h = ms / 3600000; return h < 1 ? Math.round(h * 60) + "m" : h < 48 ? Math.round(h) + "h" : Math.round(h / 24) + " days"; };
const appsOf = ctx => { const read = s => [...new Set(String(s ?? "").split(",").map(a => a.trim()).filter(Boolean))].slice(0, 5); const a = read(settingsOf(ctx).text); return a.length ? a : read(DEFAULT_APPS); };
const runIn = (run, now, from) => run ? Math.max(0, Math.min(now, run.at + CAP, dayStart(from, -1)) - Math.max(run.at, from)) : 0;   // the part of a run that lies in 1 day
const spent = (ctx, app, back = 0) => { const from = dayStart(ctx.now, back), r = ctx.state.run; return (ctx.state.log[keyOf(from)]?.[app] ?? 0) + (r?.app === app ? runIn(r, ctx.now, from) : 0); };
const total = (ctx, back = 0) => appsOf(ctx).reduce((sum, a) => sum + spent(ctx, a, back), 0);
const running = ctx => { const r = ctx.state.run; return r && ctx.now < r.at + CAP && appsOf(ctx).includes(r.app) ? r.app : null; };
const pickOf = ctx => { const a = appsOf(ctx); return running(ctx) ?? (a.includes(ctx.state.pick) ? ctx.state.pick : a[0]); };
const limitOf = ctx => settingsOf(ctx).dailyGoal * MIN;
const moodOf = ctx => { const k = total(ctx) / limitOf(ctx); return k >= 1 ? 2 : k >= 0.5 ? 1 : 0; };
const put = (s, day, app, ms) => { s.log[day] = { ...s.log[day], [app]: Math.max(0, (s.log[day]?.[app] ?? 0) + ms) }; s.log = Object.fromEntries(Object.entries(s.log).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-14)); };
const settle = ctx => { const s = ctx.state, r = s.run; if (!r) return; s.last = [dayStart(r.at), dayStart(r.at, -1)].map(d => ({ day: keyOf(d), app: r.app, ms: runIn(r, ctx.now, d) })).filter(x => x.ms > 0); s.last.forEach(x => put(s, x.day, x.app, x.ms)); s.run = null; };
const canUndo = ctx => !!running(ctx) || (ctx.state.last ?? []).some(x => x.day === keyOf(ctx.now));

// Parts
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const clock = (ctx, ms, live, o) => live ? Text({ timerInterval: [ctx.now - ms, ctx.state.run.at + CAP], countsDown: false, monospacedDigit: true, lineLimit: 1, minScale: 0.7, color: INK, ...o }) : t(fmt(ms), o.font, o.weight, { contentTransition: "numericText", minScale: 0.7, ...o });
const burst = (n, inner) => { const d = []; for (let i = 0; i < n * 2; i++) { const a = Math.PI * i / n - Math.PI / 2, q = i % 2 ? inner : 0.5; d.push([i ? "L" : "M", 0.5 + Math.cos(a) * q, 0.5 + Math.sin(a) * q]); } return [...d, ["Z"]]; };
// 3 original characters: Round (calm), Block (cross), Spike (furious)
const face = (d, mood) => {
  const w = Math.max(2, d * 0.035), pen = { stroke: INK, lineWidth: Math.max(2.5, d * 0.055), lineCap: "round", width: d, height: d }, size = { width: d - w, height: d - w }, fill = "#00000066";
  const shape = o => mood === 2 ? Path({ d: burst(12, 0.4), ...size, ...o }) : mood === 1 ? RoundedRectangle({ radius: d * 0.2, width: d * 0.88, height: d * 0.88, ...o }) : Circle({ ...size, ...o });
  const tilt = [0, 0.07, 0.1][mood], eye = x => [Circle({ fill: INK, width: d * 0.17, height: d * 0.17, offset: { x, y: -d * 0.03 } }), Circle({ fill: DEEP, width: d * 0.075, height: d * 0.075, offset: { x: x * 0.8, y: -d * 0.01 } })];
  const mouth = mood === 2 ? Path({ d: [["M", 0.33, 0.74], ["Q", 0.5, 0.54, 0.67, 0.74], ["Z"]], fill: INK, width: d, height: d })
    : Path({ d: mood === 1 ? [["M", 0.36, 0.71], ["Q", 0.5, 0.62, 0.64, 0.71]] : [["M", 0.38, 0.69], ["L", 0.62, 0.69]], ...pen });
  return ZStack({ width: d, height: d, label: ["Calm red character", "Cross red character", "Furious red character"][mood] }, shape({ fill }), shape({ stroke: INK, lineWidth: w }), eye(-d * 0.14), eye(d * 0.14),
    Path({ d: [["M", 0.25, 0.34 - tilt / 2], ["L", 0.44, 0.34 + tilt / 2], ["M", 0.75, 0.34 - tilt / 2], ["L", 0.56, 0.34 + tilt / 2]], ...pen }), mouth);
};
const bubble = (words, font, h, pad) => HStack({ spacing: 0, maxWidth: "infinity" }, Path({ d: [["M", 1, 0.1], ["L", 0, 0.6], ["L", 1, 0.9], ["Z"]], fill: INK, width: 8, height: 14 }),
  Text(words, { font, weight: "bold", color: DEEP, lineLimit: 2, minScale: 0.8, lineGap: 0, textAlign: "leading", padding: { horizontal: pad }, height: h, maxWidth: "infinity", frameAlign: "leading", background: INK, cornerRadius: 12 }));
const shortWords = ctx => running(ctx) ? "Close the app!" : ["Stay off apps!", "Stop the apps!", "Put apps down!"][moodOf(ctx)];
const longWords = ctx => { const r = running(ctx); return r ? "Close " + r + "! Now!" : total(ctx) === 0 ? "Don't you dare open them!" : ["Enough. Stay off the apps!", "Stop scrolling! You're close!", "Stop! Put the phone down!"][moodOf(ctx)]; };
const bar = ctx => Progress({ value: Math.min(total(ctx), limitOf(ctx)), total: limitOf(ctx), tint: INK, label: "Share of the daily limit" });
const undo = (ctx, d = 32) => Button({ action: "undo", hidden: !canUndo(ctx) }, Icon("arrow-bend-up-left", { label: "Undo", font: 17, weight: "semibold", color: INK, width: d, height: d, border: { color: "#FFFFFF55", width: 1 }, clip: "circle" }));
const hero = (ctx, font = 34) => clock(ctx, total(ctx), !!running(ctx), { font, weight: "bold", accentable: true, maxWidth: "infinity", frameAlign: "leading", textAlign: "leading" });

const row = ctx => app => { const on = running(ctx) === app;
  return HStack({ spacing: 8, height: 40, maxWidth: "infinity", id: app }, t(app, 15, "semibold", { maxWidth: "infinity", frameAlign: "leading" }),
    clock(ctx, spent(ctx, app), on, { font: 15, weight: on ? "bold" : "regular", width: 62, frameAlign: "trailing", textAlign: "trailing" }),
    Button({ action: "add", args: { app } }, t("+10m", 15, "semibold", { label: "Add 10 minutes to " + app, width: 58, height: 32, border: { color: "#FFFFFF55", width: 1 }, clip: "capsule" })),
    Button({ action: "toggle", args: { app } }, Icon(on ? "stop" : "play", { label: (on ? "Stop " : "Start ") + app, font: 17, style: "fill", color: on ? DEEP : INK, width: 40, height: 32, background: on ? INK : WELL, clip: "capsule" }))); };
const rows = ctx => List({ id: "apps", spacing: 0 }, appsOf(ctx).map(row(ctx)));
const head = (ctx, d) => HStack({ spacing: 8, height: d, maxWidth: "infinity" }, face(d, moodOf(ctx)), VStack({ spacing: 0, align: "leading", ...FULL }, bubble(longWords(ctx), 17, 46, 12), Spacer({ minLength: 0 }),
  HStack({ spacing: 8, align: "center", padding: { leading: 8 } }, hero(ctx, 28), undo(ctx))));
const meter = ctx => VStack({ spacing: 6, maxWidth: "infinity" }, bar(ctx), HStack({ spacing: 8 }, t("Today on " + appsOf(ctx).length + " apps", 13, "regular", { color: GRAY }), Spacer({ minLength: 8 }), t("Limit " + fmt(limitOf(ctx)), 13, "regular", { color: GRAY })));
const cost = ctx => { const days = [0, 1, 2, 3, 4, 5, 6].map(i => total(ctx, i)).filter(v => v > 0), avg = days.length ? days.reduce((a, b) => a + b, 0) / days.length : limitOf(ctx);
  return VStack({ align: "leading", spacing: 8, maxWidth: "infinity" }, t(days.length ? "Time lost at this pace" : "Time lost at your limit", 15, "semibold"),
    HStack({ spacing: 8, maxWidth: "infinity" }, [["a week", 7], ["a month", 30], ["a year", 365]].map(([name, n]) => VStack({ align: "leading", spacing: 6, maxWidth: "infinity", frameAlign: "leading" }, t(long(avg * n), 15, "bold"), t(name, 13, "regular", { color: GRAY }))))); };
const week = (ctx, h) => { const v = [6, 5, 4, 3, 2, 1, 0].map(i => total(ctx, i)), top = Math.max(limitOf(ctx), ...v);
  return VStack({ align: "leading", spacing: 8, maxWidth: "infinity" }, t("Last 7 days", 15, "semibold"), HStack({ spacing: 0, maxWidth: "infinity" }, v.map((ms, i) => { const date = new Date(dayStart(ctx.now, 6 - i)), name = width => new Intl.DateTimeFormat(ctx.locale, { weekday: width }).format(date);
    return VStack({ spacing: 4, maxWidth: "infinity" }, ZStack({ align: "bottom", width: 14, height: h, frameAlign: "bottom" }, Capsule({ fill: ms > 0 || i === 6 ? INK : TRACK, width: 14, height: Math.max(14, ms / top * h) })),
      t(name("narrow"), 13, i === 6 ? "bold" : "regular", { color: i === 6 ? INK : GRAY, label: name("long") + ", " + fmt(ms) })); }))); };

widget = {
  layout: 2,
  settings: {
    dailyGoal: { title: "Daily goal", type: "number", min: 5, max: 600, step: 5, default: 60 },
    text: { title: "5 apps, with commas", type: "text", default: DEFAULT_APPS },
  },
  initialState: { log: {}, run: null, last: null, pick: "" }, refreshMinutes: 720,
  leftOut: { small: ["add", "undo"], medium: ["add"] },
  relevantNow: ctx => !!running(ctx),
  timeline(ctx) { const r = ctx.state.run, list = midnights(ctx.now);
    if (running(ctx)) { const over = [0.5, 1].map(k => ctx.now + limitOf(ctx) * k - total(ctx) + 1000), end = r.at + CAP + 1000; for (let at = ctx.now + ADD; at < end; at += ADD) over.push(at); list.push(...[...over, end].filter(at => at > ctx.now && at <= end).map(at => ({ at, state: {} }))); }
    return list.sort((a, b) => a.at - b.at); },
  actions: {
    toggle(ctx, args) { const app = args?.app ?? pickOf(ctx), on = running(ctx); settle(ctx); ctx.state.pick = app; if (on !== app) { ctx.state.run = { app, at: ctx.now }; ctx.state.last = null; } },
    add(ctx, args) { const day = keyOf(ctx.now); if (!running(ctx)) settle(ctx); put(ctx.state, day, args.app, ADD); ctx.state.last = [{ day, app: args.app, ms: ADD }]; },
    undo(ctx) { const s = ctx.state; if (s.last?.length) { s.last.forEach(x => put(s, x.day, x.app, -x.ms)); s.last = null; } else if (running(ctx)) s.run = null; },
  },
  render(ctx) {
    const f = ctx.family, on = running(ctx), pick = pickOf(ctx), apps = appsOf(ctx);
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: INK, color: INK, design: "rounded", padding: 4, spacing: 0, align: "leading", ...FULL };
    if (f === "small") return VStack(root, HStack({ spacing: 4, height: 42 }, face(42, moodOf(ctx)), bubble(shortWords(ctx), 13, 40, 6)), Spacer({ minLength: 0 }), hero(ctx, 28), Spacer({ minLength: 0 }),
      Button({ action: "toggle", args: { app: pick }, margin: { horizontal: -4, bottom: -4 } }, HStack({ spacing: 6, height: 36, maxWidth: "infinity", padding: { leading: 12, trailing: 16 }, background: INK, clip: "capsule" }, Icon(on ? "stop" : "play", { font: 17, style: "fill", color: DEEP, label: on ? "Stop" : "Start" }), t(pick, 13, "semibold", { color: DEEP, minScale: 0.6 }))));
    if (f === "medium") { const cell = app => { const live = on === app; return Button({ action: "toggle", args: { app } }, VStack({ align: "leading", spacing: 1, height: 38, maxWidth: "infinity", frameAlign: "leading", padding: { horizontal: 12 }, background: live ? INK : WELL, cornerRadius: 12 },
        t(app, 13, "semibold", { color: live ? DEEP : INK, minScale: 0.6 }), clock(ctx, spent(ctx, app), live, { font: 13, color: live ? DEEP : GRAY, maxWidth: "infinity", frameAlign: "leading", textAlign: "leading" }))); };
      const cells = [...apps.map(cell), Button({ action: "undo", hidden: !canUndo(ctx) }, Icon("arrow-bend-up-left", { label: "Undo", font: 17, weight: "semibold", color: INK, height: 38, maxWidth: "infinity", border: { color: "#FFFFFF55", width: 1 }, cornerRadius: 12 }))];
      return HStack({ ...root, spacing: 12, align: "center" }, VStack({ align: "leading", spacing: 0, width: 100, maxHeight: "infinity" },
        t(on ? "Close it!" : ["No apps!", "Stop it!", "Enough!"][moodOf(ctx)], 15, "bold", { color: DEEP, height: 30, maxWidth: "infinity", background: INK, cornerRadius: 12 }), Path({ d: [["M", 0, 0], ["L", 1, 0], ["L", 0.4, 1], ["Z"]], fill: INK, width: 14, height: 7, margin: { leading: 22 } }),
        face(50, moodOf(ctx)), Spacer({ minLength: 0 }), hero(ctx, 28)),
        VStack({ spacing: 8, margin: { vertical: -4, trailing: -4 }, maxWidth: "infinity" }, [0, 2, 4].filter(i => i < cells.length).map(i => HStack({ spacing: 8, maxWidth: "infinity" }, cells.slice(i, i + 2))))); }
    if (f === "extraWide") return HStack({ ...root, spacing: 32 }, VStack({ spacing: 0, align: "leading", ...FULL }, head(ctx, 128), Spacer({ minLength: 12 }), meter(ctx), Spacer({ minLength: 12 }), cost(ctx)), VStack({ spacing: 12, ...FULL }, rows(ctx), week(ctx, 56)));
    if (f === "extraLarge") return VStack(root, head(ctx, 92), Spacer({ minLength: 8 }), meter(ctx), VStack({ height: 200, margin: { vertical: 8 }, maxWidth: "infinity" }, rows(ctx)), cost(ctx), Spacer({ minLength: 12 }), week(ctx, 40));
    return VStack({ ...root, spacing: 4 }, head(ctx, 84), meter(ctx), rows(ctx));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => Gauge({ value: Math.min(total(ctx), limitOf(ctx)), max: limitOf(ctx), valueLabel: String(Math.floor(total(ctx) / MIN)), label: "Minutes on apps", style: "circularCapacity" }),
    rectangular: ctx => VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(shortWords(ctx), { font: 15, weight: "semibold", lineLimit: 1 }),
      running(ctx) ? Text({ timerInterval: [ctx.now - total(ctx), ctx.state.run.at + CAP], countsDown: false, font: 15, lineLimit: 1 }) : Text(fmt(total(ctx)) + " of " + fmt(limitOf(ctx)), { font: 15, lineLimit: 1 }), Progress({ value: Math.min(total(ctx), limitOf(ctx)), total: limitOf(ctx) })),
    inline: ctx => Text("Apps today: " + fmt(total(ctx)), { lineLimit: 1 }),
  },
  control: ctx => ({ title: running(ctx) ? "Stop app timer" : "Time an app", value: running(ctx) ? "Timer on" : "Timer off", icon: running(ctx) ? "stop" : "timer", action: "toggle" }),
};
