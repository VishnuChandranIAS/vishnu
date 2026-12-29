// UsageWidget - daily app usage, break alerts and a daily quote (Scriptable, iOS)
//
// iOS does not let Scriptable read Screen Time. Shortcuts automations call this
// script with "open <App>" / "close <App>" and it adds up the time itself.
// Setup steps: see README.md next to this file.

// ───────────── SETTINGS: edit these ─────────────
const CONFIG = {
  // Daily limit in minutes. major: true = red alert + notifications.
  apps: {
    Instagram: { limit: 30, major: true },
    YouTube:   { limit: 45, major: true },
    WhatsApp:  { limit: 60, major: true },
    Facebook:  { limit: 30, major: true },
    Chrome:    { limit: 60, major: false },
  },
  defaultLimit: 60,      // for apps not listed above
  totalLimit: 180,       // all tracked apps together, per day
  breakAfter: 20,        // "take a break" after this many minutes in one go
  nagEvery: 10,          // once over the limit, remind again every N minutes
  maxSession: 90,        // longest single session counted, if iOS misses a "close"
};
// ────────────────────────────────────────────────

const MIN = 60 * 1000;
const NAGS = 3;
const COLORS = {
  bg: new Color("#14161c"), text: new Color("#ffffff"), dim: new Color("#9aa0ac"),
  track: new Color("#2c303a"), ok: new Color("#34c759"),
  warn: new Color("#ff9f0a"), alert: new Color("#ff453a"),
};
const FALLBACK_QUOTES = [
  ["Almost everything will work again if you unplug it for a few minutes, including you.", "Anne Lamott"],
  ["It is not that we have a short time to live, but that we waste a lot of it.", "Seneca"],
  ["The journey of a thousand miles begins with a single step.", "Lao Tzu"],
];

const fm = FileManager.local();
const ROOT = fm.joinPath(fm.documentsDirectory(), "usage-widget");
const EVENTS = fm.joinPath(ROOT, "events");
const QUOTE_FILE = fm.joinPath(ROOT, "quote.json");
if (!fm.fileExists(EVENTS)) fm.createDirectory(EVENTS, true);

// ───────────── Usage log ─────────────
// One empty file per event, with the data in its name. "close A" and "open B"
// often run at the same moment, and separate files can't overwrite each other.

function appName(raw) {
  const name = raw.trim();
  const known = Object.keys(CONFIG.apps).find(k => k.toLowerCase() === name.toLowerCase());
  return known || name;
}

function settingsFor(app) {
  return CONFIG.apps[app] || { limit: CONFIG.defaultLimit, major: false };
}

function logEvent(type, app, now) {
  fm.writeString(fm.joinPath(EVENTS, `${now}_${type}_${encodeURIComponent(app)}`), "");
}

function readEvents() {
  return fm.listContents(EVENTS)
    .map(f => f.match(/^(\d+)_(open|close)_(.+)$/))
    .filter(Boolean)
    .map(m => ({ t: Number(m[1]), type: m[2], app: decodeURIComponent(m[3]), file: m[0] }))
    .sort((a, b) => a.t - b.t);
}

function pruneEvents(now) {
  for (const e of readEvents()) {
    if (now - e.t > 48 * 60 * MIN) fm.remove(fm.joinPath(EVENTS, e.file));
  }
}

function startOfDay(now) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Returns { total, apps: [{ app, ms, limit, major, over, ratio }] } for today.
function usageToday(now) {
  const dayStart = startOfDay(now);
  const used = {};
  let current = null;

  const finish = end => {
    const stop = Math.min(end, current.t + CONFIG.maxSession * MIN);
    const ms = stop - Math.max(current.t, dayStart); // only the part after midnight
    if (ms > 0) used[current.app] = (used[current.app] || 0) + ms;
    current = null;
  };

  for (const e of readEvents()) {
    if (e.t > now) continue;
    if (e.type === "open") {
      if (current) finish(e.t);  // only one app is on screen at a time
      current = e;
    } else if (current && current.app === e.app) {
      finish(e.t);
    }
  }
  if (current) finish(now);

  const apps = Object.keys(used).map(app => {
    const { limit, major } = settingsFor(app);
    const ratio = used[app] / (limit * MIN);
    return { app, ms: used[app], limit, major, ratio, over: ratio >= 1 };
  }).sort((a, b) => b.ms - a.ms);
  return { total: apps.reduce((sum, a) => sum + a.ms, 0), apps };
}

// ───────────── Break notifications ─────────────

function alertIds(app) {
  const ids = [`usage-${app}-limit`, `usage-${app}-break`];
  for (let i = 1; i <= NAGS; i++) ids.push(`usage-${app}-nag${i}`);
  return ids;
}

async function notify(id, title, body, when) {
  const n = new Notification();
  n.identifier = id;
  n.title = title;
  n.body = body;
  n.sound = "alert";
  if (when) n.setTriggerDate(new Date(when));
  await n.schedule();
}

async function onOpen(app, now) {
  logEvent("open", app, now);
  await Notification.removePending([...new Set([app, ...Object.keys(CONFIG.apps)])].flatMap(alertIds));

  const { limit, major } = settingsFor(app);
  if (!major) return;
  const entry = usageToday(now).apps.find(a => a.app === app);
  const used = entry ? entry.ms : 0;
  const left = limit * MIN - used;
  const limitAt = now + Math.max(left, 0);

  // Queued now, delivered by iOS while the app is in use, cancelled on close.
  if (left <= 0) {
    await notify(`usage-${app}-limit`, `🔴 ${app}: limit already crossed`,
      `${fmt(used)} used today (limit ${fmt(limit * MIN)}). Please take a break.`);
  } else {
    await notify(`usage-${app}-limit`, `🔴 ${app}: daily limit reached`,
      `You have used your ${fmt(limit * MIN)} for today. Time to put the phone down.`, limitAt);
  }
  for (let i = 1; i <= NAGS; i++) {
    await notify(`usage-${app}-nag${i}`, `🔴 Still on ${app}`,
      `${fmt(Math.max(used, limit * MIN) + i * CONFIG.nagEvery * MIN)} today. Take a break now.`,
      limitAt + i * CONFIG.nagEvery * MIN);
  }
  if (left > CONFIG.breakAfter * MIN) {
    await notify(`usage-${app}-break`, "☕ Take a break",
      `${CONFIG.breakAfter} minutes on ${app} without a pause. Stretch and rest your eyes.`,
      now + CONFIG.breakAfter * MIN);
  }
}

async function onClose(app, now) {
  logEvent("close", app, now);
  await Notification.removePending(alertIds(app));
  pruneEvents(now);
}

// ───────────── Daily quote ─────────────

async function dailyQuote(now) {
  const today = startOfDay(now);
  if (fm.fileExists(QUOTE_FILE)) {
    try {
      const saved = JSON.parse(fm.readString(QUOTE_FILE));
      if (saved.day === today) return saved;
    } catch (e) { /* damaged cache: fetch again */ }
  }
  const sources = [
    { url: "https://zenquotes.io/api/today", via: " · ZenQuotes.io", pick: r => [r[0].q, r[0].a] },
    { url: "https://dummyjson.com/quotes/random", via: "", pick: r => [r.quote, r.author] },
  ];
  for (const s of sources) {
    try {
      const req = new Request(s.url);
      req.timeoutInterval = 6;
      const [text, author] = s.pick(await req.loadJSON());
      if (!text || !author) continue;
      const quote = { day: today, text: text.trim(), author: author.trim() + s.via };
      fm.writeString(QUOTE_FILE, JSON.stringify(quote));
      return quote;
    } catch (e) { /* offline or blocked: try the next source */ }
  }
  const [text, author] = FALLBACK_QUOTES[new Date(now).getDate() % FALLBACK_QUOTES.length];
  return { text, author };
}

// ───────────── Widget ─────────────

function fmt(ms) {
  const m = Math.floor(ms / MIN);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

function colorFor(ratio, major) {
  if (ratio >= 1) return major ? COLORS.alert : COLORS.warn;
  return ratio >= 0.75 ? COLORS.warn : COLORS.ok;
}

function addText(stack, text, font, color, lines = 1) {
  const t = stack.addText(text);
  t.font = font;
  t.textColor = color;
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.7;
  return t;
}

function barImage(width, height, ratio, color) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const fill = (w, c) => {
    const p = new Path();
    p.addRoundedRect(new Rect(0, 0, w, height), height / 2, height / 2);
    ctx.addPath(p);
    ctx.setFillColor(c);
    ctx.fillPath();
  };
  fill(width, COLORS.track);
  if (ratio > 0) fill(Math.max(height, width * Math.min(ratio, 1)), color);
  return ctx.getImage();
}

function addAppRow(w, a, small) {
  const color = colorFor(a.ratio, a.major);
  const red = a.over && a.major;
  const row = w.addStack();
  row.centerAlignContent();
  const name = row.addStack();
  if (!small) name.size = new Size(86, 0);
  addText(name, (red ? "🔴 " : "") + a.app, Font.mediumSystemFont(12), red ? COLORS.alert : COLORS.text);
  if (!small) {
    name.addSpacer();
    row.addSpacer(6);
    const img = row.addImage(barImage(90, 6, a.ratio, color));
    img.imageSize = new Size(90, 6);
  }
  row.addSpacer();
  addText(row, small ? fmt(a.ms) : `${fmt(a.ms)} / ${fmt(a.limit * MIN)}`,
    Font.semiboldSystemFont(small ? 12 : 11), color);
}

async function buildWidget(family, now) {
  const small = family === "small";
  const large = family === "large" || family === "extraLarge";
  const usage = usageToday(now);
  const redApps = usage.apps.filter(a => a.over && a.major);
  const totalOver = usage.total >= CONFIG.totalLimit * MIN;
  const needBreak = redApps.length > 0 || totalOver;

  const w = new ListWidget();
  w.backgroundColor = COLORS.bg;
  w.setPadding(12, 14, 12, 14);
  w.url = URLScheme.forRunningScript();
  w.refreshAfterDate = new Date(Math.min(now + 5 * MIN, startOfDay(now + 24 * 60 * MIN) + 1000));

  const head = w.addStack();
  head.centerAlignContent();
  addText(head, fmt(usage.total), Font.boldSystemFont(small ? 20 : 22), totalOver ? COLORS.alert : COLORS.text);
  if (!small) {
    head.addSpacer(6);
    addText(head, "today", Font.systemFont(12), COLORS.dim);
  }
  head.addSpacer();
  if (needBreak) {
    const badge = head.addStack();
    badge.backgroundColor = COLORS.alert;
    badge.cornerRadius = 7;
    badge.setPadding(3, 7, 3, 7);
    addText(badge, small ? "BREAK" : "TAKE A BREAK", Font.boldSystemFont(10), COLORS.text);
  }
  w.addSpacer(6);

  if (usage.apps.length === 0) {
    addText(w, "No app use recorded yet today", Font.systemFont(12), COLORS.dim, 2);
  }
  // Red apps first, so an alert is never pushed off a small widget.
  const rest = usage.apps.filter(a => !redApps.includes(a));
  for (const a of [...redApps, ...rest].slice(0, large ? 9 : small ? 3 : 4)) {
    addAppRow(w, a, small);
    w.addSpacer(large ? 7 : 3);
  }

  w.addSpacer();
  const quote = await dailyQuote(now);
  addText(w, `“${quote.text}”`, Font.italicSystemFont(large ? 13 : 10), COLORS.dim, large ? 5 : 2);
  if (!small) addText(w, `— ${quote.author}`, Font.systemFont(large ? 11 : 9), COLORS.dim);
  return w;
}

// ───────────── Opened inside the Scriptable app ─────────────

async function showMenu(now) {
  const log = readEvents().slice(-5).reverse()
    .map(e => `${new Date(e.t).toLocaleTimeString()}  ${e.type} ${e.app}`);
  const menu = new Alert();
  menu.title = "App usage";
  menu.message = log.length ? `Last events:\n${log.join("\n")}`
    : "No events yet. Add the Shortcuts automations from the README.";
  menu.addAction("Preview small");
  menu.addAction("Preview medium");
  menu.addAction("Preview large");
  menu.addAction("Send test alert");
  menu.addDestructiveAction("Clear usage data");
  menu.addCancelAction("Close");
  const choice = await menu.presentSheet();
  if (choice === 0) await (await buildWidget("small", now)).presentSmall();
  if (choice === 1) await (await buildWidget("medium", now)).presentMedium();
  if (choice === 2) await (await buildWidget("large", now)).presentLarge();
  if (choice === 3) await notify("usage-test", "🔴 Test alert", "Break alerts are working.");
  if (choice === 4) readEvents().forEach(e => fm.remove(fm.joinPath(EVENTS, e.file)));
}

// ───────────── Start ─────────────

const now = Date.now();
const input = args.shortcutParameter || (args.plainTexts || [])[0];
if (input) {
  const m = String(input).trim().match(/^(open|close)\s+(.+)$/i);
  if (!m) throw new Error(`Parameter must look like "open Instagram" or "close Instagram", got "${input}"`);
  const app = appName(m[2]);
  await (m[1].toLowerCase() === "open" ? onOpen : onClose)(app, now);
} else if (config.runsInWidget) {
  Script.setWidget(await buildWidget(config.widgetFamily, now));
} else {
  await showMenu(now);
}
Script.complete();
