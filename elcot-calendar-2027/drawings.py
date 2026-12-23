"""One minimal pencil drawing per month. Canvas is 1000 x 420, ground at y = 380."""
import math
from pencil import Pencil
from tn_outline import TN
A, RR = Pencil.arc, Pencil.rrect
G = 380

def ground(p, x0=60, x1=940, y=G):
    p.line([(x0, y), (x1, y)], 1.8, .75, wob=1.1)
def palm(p, x, h, lean=10, y=G):
    top = (x+lean, y-h)
    p.curve([(x-4, y), (x+lean*.2-3, y-h*.5), (top[0]-2, top[1])], 1.4, .7); p.curve([(x+4, y), (x+lean*.2+4, y-h*.5), (top[0]+2, top[1])], 1.4, .7)
    for a in (-170, -145, -115, -80, -50, -22, 8, 170):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); L = h*.34
        e = (top[0]+c*L, top[1]+s*L*.75+L*.32); m = (top[0]+c*L*.55, top[1]+s*L*.6)
        p.curve([top, m, e], 1.5, .75)
        for t in (.35, .5, .65, .8, .93):
            q = Pencil.smooth([top, m, e])[int(t*20)]; p.line([q, (q[0]+c*4, q[1]+11)], .9, .5, passes=1)
def tree(p, x, r, y=G):
    p.line([(x, y), (x, y-r*1.3)], 1.6, .7)
    b = [(x+r*(1+.12*math.sin(5*t))*math.cos(t), y-r*1.95+r*(.92+.1*math.cos(4*t))*math.sin(t)) for t in [i*.35 for i in range(18)]]
    p.loop(Pencil.smooth(b, True), 1.4, .7); p.hatch([(q[0], q[1]) for q in b if q[0] > x-r*.1], 55, 6)
def block(p, x, w, h, d=34, floors=6, cols=0, y=G, side=True):
    """Office block: front face with window bands, hatched side face."""
    f = [(x, y-h), (x+w, y-h), (x+w, y), (x, y)]; k = d*.45
    if side:
        q = [(x+w, y-h), (x+w+d, y-h+k), (x+w+d, y), (x+w, y)]; p.poly(q); p.hatch(q, 62, 6)
    p.poly(f); fh = h/(floors+.8)
    for i in range(floors):
        yy = y-h+fh*(i+.55)
        p.line([(x+8, yy), (x+w-8, yy)], 1, .55, passes=1); p.line([(x+8, yy+fh*.48), (x+w-8, yy+fh*.48)], 1, .5, passes=1)
        for j in range(1, cols): cx = x+8+(w-16)*j/cols; p.line([(cx, yy), (cx, yy+fh*.48)], .8, .45, passes=1)
        if (i*7+int(x)) % 3 != 1: a = x+8+(w-16)*((i*3) % 5)/5; p.hatch([(a, yy), (a+(w-16)/5, yy), (a+(w-16)/5, yy+fh*.48), (a, yy+fh*.48)], 60, 4)

def jan(p):
    ground(p, 40, 960)
    block(p, 190, 170, 150, floors=5, cols=8); block(p, 420, 210, 215, d=42, floors=7, cols=9); block(p, 690, 120, 130, floors=4, cols=6)
    p.poly([(480, 352), (575, 352), (575, 380), (480, 380)]); p.line([(462, 350), (593, 350)], 2); p.line([(527, 352), (527, 380)], 1.1)
    palm(p, 115, 150, -10); palm(p, 938, 150, 4); tree(p, 396, 15); tree(p, 676, 13); tree(p, 160, 20)
    # Pongal pot boiling over
    x, y = 868, 398
    pot = Pencil.smooth([(x-24, y-46), (x-42, y-24), (x-28, y), (x+28, y), (x+42, y-24), (x+24, y-46)])
    p.loop(pot, 1.9, .85); p.hatch([q for q in pot if q[0] > x+6], 60, 5)
    p.line(A(x, y-47, 28, 6), 1.7); p.curve([(x-26, y-48), (x-18, y-62), (x-4, y-56), (x+6, y-66), (x+20, y-57), (x+28, y-46), (x+31, y-34)], 1.5)
    for k in (-10, 6): p.curve([(x+k, y-76), (x+k+6, y-86), (x+k-2, y-96), (x+k+5, y-106)], 1.1, .5)

def feb(p):
    cx, cy = 400, 205; r = p.r
    for i in range(11):  # fingerprint ridges, broken here and there
        a, b = 11+i*13.5, 14+i*16.5; g = r.uniform(-60, 60); s0, s1 = (168, 372) if i > 1 else (120, 400)
        if i % 3 == 1: seg = [(s0, 262+g*.3), (272+g*.3, s1)]
        elif i % 3 == 2: seg = [(s0, 330+g*.2), (339+g*.2, s1+4)]
        else: seg = [(s0-6, s1+8)]
        for u, v in seg: p.line(A(cx, cy, a, b, u, v, 0), 2.6, .72, wob=1.5)
    for i in range(0, 11):  # lower ridges flow out of the loop
        w = 11+i*13.5; e = 178*math.sqrt(1-(w/168)**2)
        for sd, y0 in ((-1, 12), (1, 24)):
            if e-y0 < 24: continue
            q = r.uniform(.35, .7); f = lambda t: (cx+sd*w*(.98-.2*t*t), cy+y0+(e-y0)*t)
            for a, b in ((0, q-.03), (q+.03, 1)): p.curve([f(a), f((a+b)/2), f(b)], 2.5, .7)
    p.line([(cx, cy+4), (cx-1, cy+90)], 2.5, .7); p.line([(cx, cy+102), (cx+1, cy+176)], 2.5, .7)
    # scan corners
    for sx in (-1, 1):
        for sy in (-1, 1):
            X, Y = cx+sx*188, cy+sy*192; p.line([(X-sx*34, Y), (X, Y)], 2); p.line([(X, Y-sy*34), (X, Y)], 2)
    # a card with a face, a number line and a code
    x, y = 655, 132; p.loop(RR(x, y, 250, 156, 12), 1.8)
    p.line([(x, y+30), (x+250, y+30)], 1.2, .6); p.rect(x+18, y+46, 52, 62, w=1.3)
    p.line(A(x+44, y+68, 10, 12), 1.3); p.line(A(x+44, y+108, 20, 22, 180, 360), 1.3)
    for k, L in enumerate((86, 62, 74)): p.line([(x+86, y+56+k*17), (x+86+L, y+56+k*17)], 1.3, .6)
    for i in range(7):
        for j in range(7):
            if r.random() < .55 or (i in (0, 6) and j in (0, 6)): q = x+190+i*6.4, y+50+j*6.4; p.hatch([q, (q[0]+6, q[1]), (q[0]+6, q[1]+6), (q[0], q[1]+6)], 40, 2.2, 1.2, .75)
    for g in range(3):
        for k in range(4): p.line(A(x+58+g*52+k*9, y+131, 2, 2), 1.7, .7, passes=1)
    p.curve([(592, 205), (612, 198), (640, 206)], 1.3, .6); p.line([(631, 199), (641, 206), (631, 213)], 1.3, .6)

def mar(p):
    x, y, w, h = 385, 85, 230, 230
    for i in range(8):   # legs and traces growing outwards like branches
        t = 22+i*(w-44)/7
        for side in (0, 1):
            Y = y+t; X = x if side == 0 else x+w; s = -1 if side == 0 else 1; b = (i-3.5)*11; L = 70+(i*37 % 5)*30
            p.rect(min(X, X+s*16), Y-4, 16, 8, w=1.2, over=1)
            p.line([(X+s*16, Y), (X+s*(42+abs(b)*.3), Y), (X+s*(62+abs(b)*1.2), Y+b), (X+s*(62+abs(b)*1.2+L), Y+b)], 1.4, .7)
            p.line(A(X+s*(67+abs(b)*1.2+L), Y+b, 5), 1.5)
        X = x+t; b = (i-3.5)*12; H = 20+(i*3 % 4)*7
        for sg, Y in ((-1, y), (1, y+h)):
            p.rect(X-4, min(Y, Y+sg*14), 8, 14, w=1.2, over=1); p.line([(X, Y+sg*14), (X, Y+sg*24), (X+b*.8, Y+sg*(24+H*.7)), (X+b*.8, Y+sg*(24+H))], 1.3, .7); p.line(A(X+b*.8, Y+sg*(28+H), 4), 1.4)
    p.poly([(x, y), (x+w, y), (x+w, y+h), (x, y+h)], w=2.2); p.rect(x+16, y+16, w-32, h-32, w=1.1, o=.5); p.line(A(x+34, y+34, 6), 1.3)
    # hand-drawn 50
    for off in (0, 7):
        p.line([(486-off*.3, 150+off), (432+off, 150+off), (428+off, 196)], 2.4, .85); p.curve([(428+off, 196), (456, 184+off), (484-off, 204), (482-off, 236), (452, 252-off), (424+off*.5, 240-off)], 2.4, .85)
        p.line(A(540, 201, 34-off, 51-off), 2.4, .85)
    p.text(500, 285, "1977 – 2027", 19)

def apr(p):
    # XR headset, three-quarter view
    band = [(362, 172), (318, 120), (400, 66), (520, 58), (628, 92), (660, 150)]; p.curve(band, 2); p.curve([(382, 176), (344, 126), (412, 82), (520, 75), (612, 105), (640, 152)], 1.5)
    top = Pencil.smooth([(420, 140), (430, 82), (500, 50), (570, 74), (596, 130)]); p.curve([(446, 150), (456, 60), (500, 34), (548, 58), (560, 145)], 1.4, .6)
    body = Pencil.smooth([(352, 176), (420, 150), (520, 142), (620, 150), (676, 172), (690, 232), (668, 290), (600, 304), (556, 292), (520, 264), (484, 292), (430, 306), (366, 292), (340, 234)], True)
    p.loop(body, 2.2, .85)
    front = Pencil.smooth([(380, 190), (450, 172), (520, 168), (600, 172), (650, 190), (660, 232), (642, 272), (598, 282), (556, 268), (520, 244), (480, 270), (432, 284), (386, 272), (368, 232)], True)
    p.loop(front, 1.4, .7, fill=False); p.hatch([q for q in front if q[1] < 215 and q[0] > 520], 58, 6); p.hatch([q for q in body if q[0] > 640], 70, 5)
    for x in (420, 612): p.line(A(x, 226, 13), 1.6); p.line(A(x, 226, 6), 1.2)
    # what it shows: gopuram, play triangle, game shapes, cube
    p.curve([(330, 236), (282, 240), (250, 246)], 1, .45); p.curve([(700, 236), (735, 238), (762, 240)], 1, .45)
    b = 372
    for i in range(6):
        w = 78-i*10; y = b-36-i*27; p.poly([(170-w, y), (170+w, y), (170+w-5, y-27), (170-w+5, y-27)], w=1.4, over=2)
        for k in range(-3+i//2, 4-i//2): p.line(A(170+k*w*.26, y-6, w*.08, 13, 180, 360), 1, .55, passes=1)
        if i % 2 == 0: p.hatch([(170+w*.55, y), (170+w, y), (170+w-5, y-27), (170+w*.5, y-27)], 60, 5)
    p.poly([(88, b), (252, b), (252, b-36), (88, b-36)], w=1.5); p.poly([(156, b), (184, b), (184, b-28), (156, b-28)], w=1.3)
    p.line(A(170, b-198, 27, 16, 180, 360), 1.6)
    for k in (-16, 0, 16): p.line([(170+k, b-212), (170+k, b-226)], 1.4)
    c = (840, 150); u = 52; H = [(c[0]+u*math.cos(math.radians(a)), c[1]+u*math.sin(math.radians(a))) for a in range(-90, 270, 60)]
    p.poly(H, w=1.7)
    for i in (1, 3, 5): p.line([c, H[i]], 1.6)
    p.hatch([c, H[1], H[2], H[3]], 62, 6)
    p.loop(A(790, 306, 27), 1.7); p.poly([(782, 293), (782, 319), (804, 306)], w=1.5, over=1)
    x, y = 896, 304; p.loop(Pencil.smooth([(x-34, y-20), (x, y-16), (x+34, y-20), (x+50, y+22), (x+36, y+30), (x+18, y+12), (x-18, y+12), (x-36, y+30), (x-50, y+22)], True), 1.7)
    p.line([(x-31, y-3), (x-15, y-3)], 1.6); p.line([(x-23, y-11), (x-23, y+5)], 1.6)
    for d in ((20, -9), (28, -2), (20, 5), (12, -2)): p.line(A(x+d[0], y+d[1], 2.5), 1.3)

def may(p):
    ground(p, 90, 910)
    block(p, 235, 105, 215, d=30, floors=11, cols=5)
    block(p, 610, 125, 255, d=36, floors=13, cols=6)
    # central curved-glass tower
    x0, x1, t = 400, 560, 40; f = Pencil.smooth([(x0, t+26), (480, t), (x1, t+30)])+[(x1, G), (x0, G)]
    sd = [(x1, t+30), (x1+36, t+58), (x1+36, G), (x1, G)]; p.poly(sd); p.hatch(sd, 64, 6)
    p.mask(f); p.curve([(x0, t+26), (480, t), (x1, t+30)], 2); p.line([(x0, t+24), (x0, G)], 2); p.line([(x1, t+28), (x1, G)], 2)
    for i in range(1, 16):
        y = t+28+i*19.6; p.curve([(x0+5, y), (480, y-10*(1-i/16)), (x1-5, y+2)], .9, .5, passes=1)
    for k in range(1, 6): x = x0+k*160/6; p.line([(x, t+18), (x, G-22)], .9, .45, passes=1)
    refl = [(425, 90), (462, 78), (440, 330), (418, 330)]; p.hatch(refl, 68, 7)
    p.line([(480, t), (480, t-28)], 1.4)
    p.poly([(440, G), (440, G-26), (520, G-26), (520, G)], w=1.5); p.line([(480, G), (480, G-26)], 1.1)
    tree(p, 180, 26); tree(p, 375, 18); tree(p, 812, 30); palm(p, 862, 110, 8); palm(p, 140, 125, -8)
    p.curve([(720, 72), (738, 56), (760, 60), (776, 46), (802, 56), (820, 72)], 1.3, .5); p.line([(716, 73), (826, 73)], 1.1, .45)
    for x, y in ((230, 95), (262, 80), (290, 100)): p.curve([(x-10, y-5), (x-4, y-8), (x, y), (x+5, y-8), (x+11, y-5)], 1.4, .65)

def jun(p):
    ground(p, 150, 850, 356)
    s = [(365, 90), (655, 90), (655, 280), (365, 280)]; p.loop(RR(357, 82, 306, 206, 10), 2.1); p.rect(373, 97, 274, 172, w=1.2)
    b = [(350, 290), (670, 290), (735, 346), (285, 346)]; p.poly(b, w=2); p.poly([(285, 346), (735, 346), (729, 356), (291, 356)], w=1.6)
    for r in range(4):
        y = 299+r*8; a = 362-(y-290)*1.0; e = 658+(y-290)*1.0; p.line([(a, y), (e, y)], 1, .55, passes=1)
        for k in range(1, 14): x = a+(e-a)*k/14; p.line([(x, y), (x+(k-7)*.7, y+7)], .8, .45, passes=1)
    p.poly([(470, 333), (550, 333), (556, 344), (464, 344)], w=1.1, o=.6)
    # on screen: the first Tamil letter, being learnt
    p.text(462, 226, "அ", 118, w=300, o=.8); p.hatch([(560, 130), (622, 130), (622, 136), (560, 136)], 0, 3)
    for k, L in enumerate((62, 46, 56, 30)): p.line([(560, 132+k*24), (560+L, 132+k*24)], 1.5, .6)
    p.hatch([(600, 97), (647, 97), (647, 150)], 55, 7)
    # books and pencil
    for i, (dx, w) in enumerate(((0, 120), (8, 104), (-4, 112))):
        y = 356-(i+1)*22; p.rect(160+dx, y, w-6, 22, w=1.6); p.line([(172+dx, y), (172+dx, y+22)], 1.1, .6)
        if i == 1: p.hatch([(160+dx, y), (154+dx+w, y), (154+dx+w, y+22), (160+dx, y+22)], 62, 6)
    # pencil stand
    p.poly([(775, 296), (825, 296), (820, 356), (780, 356)], w=1.8)
    for a, b2 in ((788, -12), (802, 4), (813, 18)):
        p.line([(a-3, 296), (a-3+b2, 236)], 1.4); p.line([(a+3, 296), (a+3+b2, 236)], 1.4); p.line([(a-3+b2, 236), (a+b2*1.2, 224), (a+3+b2, 236)], 1.4)
    p.hatch([(803, 296), (825, 296), (820, 356), (803, 356)], 62, 6)

def jul(p):
    ground(p, 120, 880)
    for n in range(4):
        x, y, w, h = 235+n*118, 92, 104, 288; p.rect(x, y, w, h, w=2)
        for i in range(9):
            Y = y+12+i*30; p.rect(x+9, Y, w-18, 22, w=1.1, o=.65, over=1)
            if (i+n) % 4 == 1: p.hatch([(x+9, Y), (x+w-9, Y), (x+w-9, Y+22), (x+9, Y+22)], 60, 5)
            else:
                for k in range(5): p.line([(x+18+k*8, Y+6), (x+18+k*8, Y+16)], 1, .55, passes=1)
            p.line(A(x+w-20, Y+11, 2.6), 1.6, .85)
            if i % 2: p.line(A(x+w-30, Y+11, 2.6), 1.2, .6)
    q = [(693, 92), (735, 112), (735, 380), (693, 380)]; p.poly(q, w=2); p.hatch(q, 64, 6)
    # overhead tray and cables, one runs off as a cloud
    p.line([(200, 52), (742, 52)], 1.7); p.line([(200, 64), (742, 64)], 1.4)
    for x in range(215, 740, 26): p.line([(x, 52), (x, 64)], 1, .55, passes=1)
    for n in range(4): x = 262+n*118; p.curve([(x, 64), (x+4, 76), (x+14, 92)], 1.4); p.curve([(x+18, 64), (x+18, 78), (x+24, 92)], 1.4)
    p.curve([(742, 58), (785, 60), (800, 90), (812, 120)], 1.6)
    p.loop(Pencil.smooth([(770, 186), (752, 166), (768, 144), (788, 146), (802, 120), (836, 120), (850, 144), (876, 148), (884, 172), (866, 187)], True), 1.9)
    p.curve([(200, 58), (150, 66), (140, 130), (150, 220), (138, 380)], 1.5)

def aug(p):
    x, y = 430, 28; p.loop(RR(x, y, 176, 344, 22), 2.2, .85); p.loop(RR(x+10, y+26, 156, 288, 6), 1.2, .6, fill=False)
    p.line([(x+72, y+13), (x+104, y+13)], 1.8); p.line(A(x+88, y+329, 7), 1.4)
    # certificate on screen, stamped
    p.poly([(x+32, y+48), (x+120, y+48), (x+144, y+72), (x+144, y+210), (x+32, y+210)], w=1.6); p.line([(x+120, y+48), (x+120, y+72), (x+144, y+72)], 1.3)
    for k, L in enumerate((52, 84, 84, 70, 84)): p.line([(x+46, y+74+k*18), (x+46+L, y+74+k*18)], 1.3, .55)
    p.line(A(x+116, y+182, 16), 1.7); p.line([(x+108, y+182), (x+114, y+189), (x+125, y+174)], 2)
    p.loop(RR(x+32, y+236, 112, 34, 17), 1.6); p.hatch(RR(x+32, y+236, 112, 34, 17), 62, 5); 
    # home on the left, office on the right, joined through the phone
    ground(p, 90, 335); p.poly([(140, 380), (140, 285), (290, 285), (290, 380)], w=1.8); r = [(120, 290), (165, 225), (268, 225), (310, 290)]; p.poly(r, w=1.8); p.hatch(r, 78, 8)
    p.rect(198, 318, 36, 62, w=1.5); p.rect(154, 312, 28, 28, w=1.2); p.rect(250, 312, 28, 28, w=1.2); p.line([(168, 312), (168, 340)], 1); p.line([(264, 312), (264, 340)], 1); palm(p, 100, 150, -8)
    ground(p, 690, 930); p.poly([(715, 380), (715, 268), (905, 268), (905, 380)], w=1.8); p.rect(702, 254, 216, 14, w=1.6); p.line(A(810, 254, 40, 34, 180, 360), 1.8); p.line([(810, 220), (810, 170)], 1.5)
    p.curve([(810, 172), (830, 168), (848, 176)], 1.5); p.curve([(810, 192), (830, 188), (848, 196)], 1.5); p.line([(848, 176), (848, 196)], 1.4)
    for k in range(6): X = 732+k*29; p.line([(X, 278), (X, 370)], 1.4); p.line([(X+9, 278), (X+9, 370)], 1.4); p.hatch([(X+5, 278), (X+9, 278), (X+9, 370), (X+5, 370)], 80, 3)
    p.line([(705, 371), (915, 371)], 1.4)
    for a, b, h in ((318, 422, 236), (614, 706, 236)):
        for t in range(6): X = a+(b-a)*t/5.5; Y = h-26*math.sin(math.pi*t/5.5); X2 = a+(b-a)*(t+.55)/5.5; Y2 = h-26*math.sin(math.pi*(t+.55)/5.5); p.line([(X, Y), (X2, Y2)], 1.5, .65, passes=1)

def sep(p):
    ground(p, 110, 890); cx, t = 500, 58; hw = lambda y: 9+(y-t)*.235
    L = [t+34*i**1.18 for i in range(0, 8)]; L = [y for y in L if y < G]+[G]
    for s in (-1, 1): p.line([(cx+s*hw(t), t), (cx+s*hw(G), G)], 2.2)
    for a, b in zip(L, L[1:]):
        p.line([(cx-hw(b), b), (cx+hw(b), b)], 1.4) if b < G else None; p.line([(cx-hw(a), a), (cx+hw(b), b)], 1.2, .65); p.line([(cx+hw(a), a), (cx-hw(b), b)], 1.2, .65)
    p.line([(cx, t), (cx, 18)], 1.8); p.line([(cx-hw(t), t), (cx+hw(t), t)], 1.8)
    for y, d in ((84, 26), (128, 34)):
        for s in (-1, 1): X = cx+s*(hw(y)+d*.6); p.rect(X-6, y-20, 12, 42, w=1.5); p.line([(X-s*6, y), (cx+s*hw(y), y)], 1.3)
        p.hatch([(X-1, y-20), (X+6, y-20), (X+6, y+22), (X-1, y+22)], 62, 4)
    p.loop(A(cx+40, 192, 19, 23, rot=-15), 1.7); p.line([(cx+40, 192), (cx+64, 186)], 1.4); p.loop(A(cx-46, 212, 17, 21, rot=15), 1.7); p.hatch(A(cx-46, 212, 17, 21, 80, 280, 15), 62, 5)
    for i in range(1, 5):
        for a, b in ((-38, 38), (142, 218)): p.line(A(cx, 40, 42+i*30, None, a*.75 if a < 0 else 180-28, b*.75 if a < 0 else 180+28), 1.5, .75-.11*i)
    # village on one side, city on the other
    for x, w, h in ((190, 62, 34), (272, 48, 28)):
        p.rect(x, G-h, w, h, w=1.5); r = [(x-9, G-h), (x+w/2, G-h-30), (x+w+9, G-h)]; p.poly(r, w=1.5); p.hatch(r, 80, 6); p.rect(x+w/2-6, G-22, 12, 22, w=1.1)
    palm(p, 160, 128, -8); palm(p, 345, 100, 7)
    block(p, 690, 58, 120, d=18, floors=6, cols=3); block(p, 780, 48, 84, d=16, floors=4, cols=3); tree(p, 868, 17); tree(p, 664, 15)
    for x, y in ((250, 170), (282, 154), (735, 165)): p.curve([(x-10, y-5), (x-4, y-8), (x, y), (x+5, y-8), (x+11, y-5)], 1.4, .6)

def oct(p):
    # film strip: four frames of a lamp being lit
    x0, y0, fw, h = 96, 92, 202, 236; p.rect(x0, y0, fw*4, h, w=2)
    for i in range(int(fw*4/25.2)):
        for y in (y0+9, y0+h-23): p.loop(RR(x0+9+i*25.2, y, 13, 14, 3), 1.1, .65)
    flames = (0, 20, 38, 62)
    for n, f in enumerate(flames):
        x = x0+n*fw; p.rect(x+8, y0+34, fw-16, h-68, w=1.4, o=.7); cx, cy = x+fw/2-6, y0+168
        bowl = [(cx-54, cy-6)]+Pencil.smooth([(cx-54, cy-6), (cx-36, cy+20), (cx-8, cy+28), (cx+24, cy+22), (cx+42, cy+6), (cx+64, cy-14)]); p.loop(bowl+Pencil.smooth([(cx+64, cy-14), (cx+34, cy-4), (cx, cy-1), (cx-54, cy-6)]), 1.9)
        p.hatch(Pencil.smooth([(cx-2, cy+2), (cx+40, cy-2), (cx+56, cy-8), (cx+36, cy+14), (cx+4, cy+27)], True), 58, 5)
        p.curve([(cx+28, cy-2), (cx+48, cy-10), (cx+58, cy-20)], 2)
        if f:
            fx, fy = cx+58, cy-20; F = Pencil.smooth([(fx, fy), (fx-f*.22, fy-f*.35), (fx-f*.08, fy-f*.75), (fx+f*.06, fy-f*1.1), (fx+f*.2, fy-f*.6), (fx+f*.2, fy-f*.25)], True); p.loop(F, 1.7)
            if f > 30: p.curve([(fx, fy-4), (fx-2, fy-f*.3), (fx+3, fy-f*.5)], 1.1, .5)
        if n == 3:
            for a in range(-160, -10, 25): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); p.line([(fx+c*30, fy-30+s*44), (fx+c*42, fy-30+s*58)], 1.4, .6)
        else: p.curve([(cx+58, cy-28), (cx+54, cy-36), (cx+60, cy-44)], 1, .4) if n == 0 else None
    # the stylus that drew it
    p.poly([(905, 332), (916, 322), (962, 372), (951, 383)], w=1.7); p.poly([(905, 332), (916, 322), (898, 314)], w=1.6); p.curve([(898, 314), (870, 352), (780, 358), (640, 352), (500, 362)], 1.4, .55)

def nov(p):
    k = 3.55; minx, maxx = min(a for a, b in TN), max(a for a, b in TN); miny, maxy = min(b for a, b in TN), max(b for a, b in TN); k = 392/(maxy-miny); ox = 470-(maxx-minx)*k/2; oy = 14
    T = lambda a, b: (ox+(a-minx)*k, oy+(b-miny)*k)
    M = lambda d: math.degrees(math.asinh(math.tan(math.radians(d)))); n, s = 13.56, 8.07
    geo = lambda lon, lat: T(minx+(lon-76.24)/(80.35-76.24)*(maxx-minx), miny+(M(n)-M(lat))/(M(n)-M(s))*(maxy-miny))
    o = [T(*q) for q in TN]; p.line(o+o[:2], 2, .85, wob=.5)
    for off in (9, 18):   # sea shading along the coast
        c = [q for q in o if q[0] > geo(78.2, 8.3)[0]-4]; i = max(range(len(o)), key=lambda j: o[j][0]-o[j][1]*.4)
    for lat, lon in ((12.6, 80.42), (11.9, 80.12), (11.2, 80.1), (10.5, 80.12), (9.7, 79.6), (8.9, 78.6)):
        x, y = geo(lon, lat); x += 16
        for d in (0, 10): p.curve([(x+d, y+d), (x+12+d, y-5+d), (x+24+d, y+d), (x+36+d, y-5+d), (x+48+d, y+d)], 1.1, .45, passes=1)
    parks = (("Hosur", 77.83, 12.74, -1, -8), ("Salem", 78.11, 11.68, 1, -6), ("Coimbatore", 77.03, 11.07, -1, 0), ("Tiruchirappalli", 78.79, 10.75, 1, 6), ("Madurai", 78.10, 9.95, -1, 0), ("Tirunelveli", 77.78, 8.86, -1, 0), ("Chennai", 80.2, 12.9, 1, -4))
    pts = {}
    for name, lon, lat, sd, dy in parks: pts[name] = geo(lon, lat)
    for a, b in (("Chennai", "Hosur"), ("Hosur", "Salem"), ("Chennai", "Tiruchirappalli"), ("Salem", "Coimbatore"), ("Salem", "Tiruchirappalli"), ("Tiruchirappalli", "Madurai"), ("Coimbatore", "Madurai"), ("Madurai", "Tirunelveli")): p.line([pts[a], pts[b]], 1, .4, passes=1)
    for name, lon, lat, sd, dy in parks:
        x, y = pts[name]; e = {"Hosur": 300, "Coimbatore": 270, "Madurai": 285, "Tirunelveli": 285, "Chennai": 690, "Salem": 690, "Tiruchirappalli": 690}[name]
        two = name == "Madurai"
        for d in ((-6, 7) if two else (0,)): p.loop(A(x+d, y, 5.5), 1.8); p.hatch(A(x+d, y, 5), 45, 2.2, 1.3, .8)
        p.line([(x+sd*(16 if two else 10), y+dy*.3), (e, y+dy)], .9, .5, passes=1); p.text(e+sd*8, y+dy+6, name+(" (2)" if two else ""), 18, "start" if sd > 0 else "end")

def dec(p):
    # drone over paddy bunds and palms
    cx, cy = 520, 118
    for s in (-1, 1):
        p.poly([(cx+s*40, cy-6), (cx+s*150, cy-30), (cx+s*150, cy-22), (cx+s*42, cy+8)], w=1.5, over=1)
        p.rect(cx+s*150-7, cy-46, 14, 28, w=1.5); p.loop(A(cx+s*150, cy-50, 74, 6), 1.3, .6); p.line([(cx+s*150-70, cy-49), (cx+s*150+70, cy-52)], 1.8)
        p.poly([(cx+s*30, cy+2), (cx+s*98, cy+6), (cx+s*98, cy+13), (cx+s*30, cy+14)], w=1.3, over=1); p.rect(cx+s*98-6, cy-8, 12, 24, w=1.4); p.line([(cx+s*98-48, cy-11), (cx+s*98+48, cy-9)], 1.6)
        p.curve([(cx+s*26, cy+22), (cx+s*44, cy+48), (cx+s*48, cy+62)], 1.6); p.line([(cx+s*30, cy+62), (cx+s*66, cy+62)], 1.8)
    body = Pencil.smooth([(cx-54, cy), (cx-34, cy-22), (cx, cy-28), (cx+34, cy-22), (cx+54, cy), (cx+34, cy+22), (cx-34, cy+22)], True); p.loop(body, 2.1, .85); p.hatch([q for q in body if q[1] > cy+4], 60, 5)
    p.loop(A(cx, cy+34, 15), 1.8); p.line(A(cx, cy+34, 7), 1.5)
    for s in (-1, 1):
        for t in range(9): f = lambda u: (cx+s*(12+u*128), cy+54+u*190); a, b = f(t/9), f((t+.5)/9); p.line([a, b], 1.1, .5, passes=1)
    # horizon, hills and terraced fields
    p.curve([(60, 300), (150, 262), (215, 284), (300, 244), (372, 288)], 1.4, .55); p.curve([(690, 290), (770, 252), (842, 280), (940, 258)], 1.4, .55)
    p.line([(60, 304), (940, 304)], 1.5, .65)
    for d in (330, 362, 402): p.curve([(50, d+4), (300, d-6), (520, d+4), (760, d-7), (950, d+4)], 1.4, .65)
    for k in range(-5, 6): p.line([(520+k*52, 306), (520+k*104, 404)], 1.1, .5, passes=1)
    r = p.r
    for _ in range(80): x, y = r.uniform(320, 720), r.uniform(334, 394); p.line([(x, y), (x-3, y-9)], 1, .5, passes=1); p.line([(x, y), (x+4, y-8)], 1, .5, passes=1)
    palm(p, 175, 150, -10, 352); palm(p, 225, 112, 8, 345); palm(p, 845, 140, 12, 352)

def cover(p):
    """One long skyline: village, park, towers, telecom, sea."""
    ground(p, 20, 980)
    p.rect(118, 346, 58, 34, w=1.5); r = [(108, 346), (147, 314), (186, 346)]; p.poly(r, w=1.5); p.hatch(r, 80, 6); palm(p, 82, 135, -8); palm(p, 212, 112, 7)
    block(p, 250, 96, 92, d=20, floors=4, cols=5); block(p, 385, 64, 176, d=20, floors=9, cols=4); block(p, 490, 92, 262, d=26, floors=13, cols=5); block(p, 634, 80, 142, d=20, floors=7, cols=4); tree(p, 372, 14); tree(p, 480, 13)
    cx, t = 800, 120; hw = lambda y: 5+(y-t)*.15; L = [120, 160, 205, 255, 312, 380]
    for s in (-1, 1): p.line([(cx+s*hw(t), t), (cx+s*hw(G), G)], 1.8)
    for a, b in zip(L, L[1:]): p.line([(cx-hw(a), a), (cx+hw(b), b)], 1.1, .65); p.line([(cx+hw(a), a), (cx-hw(b), b)], 1.1, .65); p.line([(cx-hw(b), b), (cx+hw(b), b)], 1.1, .65)
    p.line([(cx, t), (cx, 92)], 1.6)
    for i in (1, 2, 3):
        for a in (-28, 152): p.line(A(cx, 104, 14+i*15, None, a, a+56), 1.4, .75-.12*i)
    tree(p, 756, 16); palm(p, 880, 125, 8); palm(p, 922, 92, 10)
    p.line(A(330, 105, 30), 1.6, .7); p.hatch(A(330, 105, 29, None, -40, 140), 60, 6)
    for x, y in ((690, 130), (722, 112), (160, 180)): p.curve([(x-10, y-5), (x-4, y-8), (x, y), (x+5, y-8), (x+11, y-5)], 1.4, .6)

MONTHS = [jan, feb, mar, apr, may, jun, jul, aug, sep, oct, nov, dec]
def draw(f, seed): p = Pencil(seed); f(p); return p.svg()
