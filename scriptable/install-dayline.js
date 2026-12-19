// Dayline installer: paste into a new Scriptable script and tap ▶︎
const url = "https://raw.githubusercontent.com/VishnuChandranIAS/vishnu/claude/charming-cannon-cm4jj2/scriptable/dayline-calendar.js";
const code = await new Request(url).loadString();
const fm = FileManager.local();
const folder = module.filename.substring(0, module.filename.lastIndexOf("/"));
fm.writeString(folder + "/Dayline.js", code);
const a = new Alert();
a.title = "Dayline installed";
a.message = "Close this script. Open \"Dayline\" from your script list and tap ▶︎.";
a.addAction("OK");
await a.present();
