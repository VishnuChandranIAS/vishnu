"""python3 build.py  ->  calendar.html ; then: node print.js  ->  PDF"""
import calendar, os
from datetime import date
from html import escape as e
from pencil import Pencil
import drawings as W
from dates import *
os.chdir(os.path.dirname(os.path.abspath(__file__)))
RED = "#c3271b"
def ring(seed, c=RED):
    p = Pencil(seed, c); p.curve([(16,9),(34,4),(56,10),(64,30),(52,52),(28,56),(8,44),(6,24),(20,7),(40,3)], 2.6, .85, wob=1); return p.svg("0 0 70 60", "ring")
def cell(d):
    k = (d.month, d.day); n, t = tamil(d); hol = HOLIDAYS.get(k, []); red = (hol and k != (4,1)) or d.weekday() == 6
    h = f'<div class="d{" red" if red else ""}"><div class="n">{ring(d.toordinal()) if hol and k != (4,1) else ring(1, "#2f3033") if k == (3,21) else ""}<b{" class=s" if d.day < 10 else ""}>{d.day}</b><i>{n+" " if t == 1 or d.day == 1 else ""}{t}</i></div>'
    for ta, en in hol: h += f'<p class="{"f" if k == (4,1) else "h"}">{ta}<span>{e(en)}</span></p>'
    if k in FESTIVALS: h += f'<p class="f">{FESTIVALS[k][0]}<span>{e(FESTIVALS[k][1])}</span></p>'
    if k in DAYS: h += f'<p class="t{" big" if k == (3,21) else ""}"><span>{e(DAYS[k])}</span></p>'
    return h+"</div>"
def month(m):
    wk = calendar.Calendar(6).monthdatescalendar(YEAR, m); a, b = tamil(date(YEAR,m,1))[0], tamil(date(YEAR,m,28))[0]
    g = "".join(f'<div class="w{" red" if i == 0 else ""}">{t}<span>{n}</span></div>' for i, (n, t) in enumerate(WD))
    g += "".join(cell(d) if d.month == m else '<div class="d x"></div>' for w in wk for d in w); c = CAPTIONS[m-1]
    return f'''<section><header><h1>{EN[m-1]}</h1><div class="ta">{TA[m-1]}<span>{a} – {b}</span></div><div class="yr">2027</div></header>
<figure>{W.draw(W.MONTHS[m-1], m*11)}<figcaption><b>{c[0]}</b><span>{c[1]}</span></figcaption></figure>
<div class="grid" style="grid-template-rows:9mm repeat({len(wk)},1fr)">{g}</div><div class="notes"><b>Notes <span>குறிப்புகள்</span></b><hr><hr><hr><hr></div><footer>ELCOT</footer></section>'''
def lst(items): return "".join(f'<tr{" class=red" if r else ""}><td>{d.day} {EN[d.month-1][:3]}<td>{WD[(d.weekday()+1)%7][0]}<td>{ta}<td>{e(en)}</tr>' for d, ta, en, r in items)
hol = [(date(YEAR,*k), ta, en, k != (4,1)) for k in sorted(HOLIDAYS) for ta, en in HOLIDAYS[k]]
fes = [(date(YEAR,*k), *FESTIVALS[k], False) for k in sorted(FESTIVALS)]
cover = f'<section class="cover"><div class="c1"><h1>2027</h1><p>எல்காட் நாட்காட்டி</p></div>{W.draw(W.cover, 5)}<div class="c2"><h2>ELCOT</h2><p>Electronics Corporation of Tamil Nadu<br>1977 – 2027</p></div></section>'
back = f'''<section class="back"><header><h1>Holidays 2027</h1><div class="ta">விடுமுறை நாட்கள்</div></header><div class="two"><div><h3>Tamil Nadu Government holidays</h3><table>{lst(hol)}</table></div><div><h3>Tamil festivals and observances</h3><table>{lst(fes)}</table></div></div>
<p class="fine">Government holidays follow G.O. (Ms.) No. 613. Dates that depend on the moon may be revised. Small grey numerals on each page are Tamil calendar dates by the Vakya almanac; other almanacs can differ by a day. Vaikunta Ekadasi does not fall in 2027; the next is on 8 January 2028. Map outline: @svg-maps/india, CC BY 4.0.</p>
<div class="notes long"><b>Plans for 2028 <span>குறிப்புகள்</span></b>{"<hr>"*9}</div><footer>ELCOT</footer></section>'''
ff = "".join(f"@font-face{{font-family:Cat;font-weight:{w};src:url(fonts/catamaran-{s}-{w}-normal.woff2);unicode-range:{u}}}" for w in (300,400,600) for s, u in (("latin","U+0000-00FF,U+2013-2019"),("tamil","U+0B80-0BFF,U+200C-200D,U+25CC")))
css = ff+'''
@page{size:297mm 420mm;margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Cat,sans-serif;color:#2b2c2f;-webkit-print-color-adjust:exact}
section{width:297mm;height:420mm;padding:13mm 14mm 9mm;display:flex;flex-direction:column;break-after:page;overflow:hidden;background:#fff;position:relative}
section:last-child{break-after:auto}
header{display:flex;align-items:baseline;gap:7mm}h1{font-weight:300;font-size:58pt;line-height:1;letter-spacing:-.02em}
.ta{font-size:19pt;line-height:1.25}.ta span{font-size:13pt;color:#6b6d72;margin-left:5mm}.yr{margin-left:auto;font-weight:300;font-size:30pt}
.art{width:100%;display:block}.art text{font-family:Cat}figure{margin-top:1mm}figcaption{display:flex;gap:4mm;font-size:12pt;margin:1mm 0 4mm;align-items:baseline}figcaption span{color:#6b6d72;font-size:11pt}b{font-weight:600}
.grid{flex:1;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border-top:.35mm solid #55575c}
.w{font-size:11.5pt;font-weight:600;padding:1.6mm 0 0 2mm;border-bottom:.2mm solid #9a9ca1;white-space:nowrap}.w span{font-weight:400;color:#6b6d72;font-size:10pt;margin-left:1.6mm}
.d{border-bottom:.2mm solid #b9bbbf;border-right:.2mm solid #dcdde0;padding:1.4mm 1mm 0 2mm;min-height:0}.d:nth-child(7n){border-right:0}
.n{display:flex;justify-content:space-between;align-items:flex-start;position:relative}.n b{font-size:21pt;line-height:1.05;font-weight:400;position:relative}.n i{font-style:normal;font-size:9.5pt;color:#74767b;padding-right:1mm}
.ring{position:absolute;left:-1.6mm;top:-1.1mm;width:11.4mm}.n b.s{left:1.6mm}.n+p{margin-top:1.7mm!important}.red .n b,.red.w,.red.w span,.h,.red td{color:#c3271b}
.d p{font-size:9.6pt;line-height:1.22;margin-top:.7mm}.d p span{display:block;font-size:9pt}.h{font-weight:600}.h span{font-weight:400}.t{color:#5d5f64}.t.big span{font-weight:600;font-size:11pt;color:#2b2c2f}
.notes{margin-top:5mm;font-size:12pt}.notes span{color:#6b6d72;font-weight:400;font-size:11pt;margin-left:2mm}hr{border:0;border-bottom:.2mm solid #c4c6ca;height:8.6mm}.notes b+hr{height:5mm}
footer{margin-top:3mm;font-size:10pt;font-weight:600;letter-spacing:.04em;text-align:right}
.cover{padding:30mm 22mm 24mm;justify-content:space-between}.cover h1{font-size:190pt;line-height:.85}.cover .art{width:297mm;margin:0 -22mm}.c1 p{font-size:30pt;margin-top:6mm}.c2 h2{font-weight:600;font-size:34pt;line-height:1.1}.c2 p{font-size:15pt;line-height:1.5;color:#55575c}
.two{display:grid;grid-template-columns:1.12fr 1fr;gap:12mm;margin-top:10mm}h3{font-size:14pt;font-weight:600;margin-bottom:3mm}table{width:100%;border-collapse:collapse;font-size:10.6pt}td{padding:1.15mm 1.5mm 1.15mm 0;border-bottom:.2mm solid #dcdde0;vertical-align:top}td:nth-child(-n+2){white-space:nowrap}
.fine{font-size:10pt;line-height:1.45;color:#5d5f64;margin-top:6mm;max-width:235mm}.long{margin-top:auto}.long hr{height:9.5mm}'''
open("calendar.html","w").write(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>ELCOT calendar 2027</title><style>{css}</style></head><body>{cover}{"".join(month(m) for m in range(1,13))}{back}</body></html>')
