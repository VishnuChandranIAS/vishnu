"""A small graphite-pencil engine: every stroke is a vector ribbon with hand wobble and pressure."""
import math, random
from shapely.geometry import Polygon, LineString
from shapely import affinity

class Pencil:
    def __init__(s, seed=1, color="#2f3033"):
        s.r = random.Random(seed); s.out = []; s.c = color
    # --- geometry helpers
    @staticmethod
    def smooth(p, closed=False, n=10):
        if closed: q = [p[-1]] + list(p) + [p[0], p[1]]
        else: q = [p[0]] + list(p) + [p[-1]]
        o = []
        for i in range(1, len(q) - 2):
            a, b, c, d = q[i-1:i+3]
            for k in range(n):
                t = k / n
                o.append(tuple(.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3) for j in (0, 1)))
        return o + [q[-2]]
    @staticmethod
    def arc(cx, cy, rx, ry=None, a0=0, a1=360, rot=0):
        ry = rx if ry is None else ry; n = max(12, int(abs(a1-a0)/8)); c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot)); o = []
        for i in range(n+1):
            t = math.radians(a0+(a1-a0)*i/n); x, y = rx*math.cos(t), ry*math.sin(t)
            o.append((cx+x*c-y*s, cy+x*s+y*c))
        return o
    @staticmethod
    def rrect(x, y, w, h, r):
        A = Pencil.arc
        return A(x+w-r, y+r, r, r, -90, 0)+A(x+w-r, y+h-r, r, r, 0, 90)+A(x+r, y+h-r, r, r, 90, 180)+A(x+r, y+r, r, r, 180, 270)
    # --- strokes
    def _ribbon(s, pts, w, o, wob):
        L = LineString(pts); n = max(3, min(len(pts), 18), min(140, int(L.length/7)+2)); r = s.r
        ph = [r.uniform(0, 6.28) for _ in range(4)]; f = r.uniform(.018, .03); a, b = [], []
        P = [L.interpolate(i/(n-1), normalized=True).coords[0] for i in range(n)]
        for i, (x, y) in enumerate(P):
            x0, y0 = P[max(0, i-1)]; x1, y1 = P[min(n-1, i+1)]; d = math.hypot(x1-x0, y1-y0) or 1
            nx, ny = -(y1-y0)/d, (x1-x0)/d; t = i/(n-1)*L.length
            k = wob*(math.sin(t*f+ph[0])+.5*math.sin(t*f*2.7+ph[1]))
            e = min(1, .35+min(i, n-1-i)*.3)
            q = w/2*e*(.85+.25*math.sin(t*.05+ph[2])+r.uniform(-.14, .14))
            a.append((x+nx*(k+q), y+ny*(k+q))); b.append((x+nx*(k-q), y+ny*(k-q)))
        s.out.append('<path d="M%sZ" fill="%s" opacity="%.2f"/>' % ("L".join("%.1f %.1f" % p for p in a+b[::-1]), s.c, o))
    def line(s, pts, w=1.7, o=.8, wob=.7, passes=2):
        s._ribbon(pts, w, o, wob)
        if passes > 1: s._ribbon(pts, w*.6, o*.5, wob*1.5)
    def curve(s, pts, w=1.7, o=.8, closed=False, **k): s.line(s.smooth(pts, closed), w, o, **k)
    def mask(s, pts): s.out.append('<path d="M%sZ" fill="#fff"/>' % "L".join("%.1f %.1f" % tuple(p) for p in pts))
    def poly(s, pts, w=1.7, o=.8, fill=True, over=3):
        """Closed shape, each edge drawn separately and slightly overshot, like a sketch."""
        if fill: s.mask(pts)
        for a, b in zip(pts, list(pts[1:])+[pts[0]]):
            d = math.hypot(b[0]-a[0], b[1]-a[1]) or 1; u = ((b[0]-a[0])/d*over, (b[1]-a[1])/d*over)
            s.line([(a[0]-u[0], a[1]-u[1]), (b[0]+u[0], b[1]+u[1])], w, o)
    def rect(s, x, y, wd, h, **k): s.poly([(x, y), (x+wd, y), (x+wd, y+h), (x, y+h)], **k)
    def loop(s, pts, w=1.7, o=.8, fill=True):
        if fill: s.mask(pts)
        s.line(list(pts)+list(pts[:3]), w, o)
    def hatch(s, pts, ang=45, gap=6, w=.9, o=.38):
        P = Polygon(pts).buffer(0); x0, y0, x1, y1 = P.bounds; cx, cy = (x0+x1)/2, (y0+y1)/2; R = math.hypot(x1-x0, y1-y0)/2+4; y = -R
        while y < R:
            l = affinity.rotate(LineString([(cx-R, cy+y), (cx+R, cy+y)]), ang, origin=(cx, cy)).intersection(P)
            for g in getattr(l, "geoms", [l]):
                if g.geom_type == "LineString" and g.length > 3: s._ribbon(list(g.coords), w, o*s.r.uniform(.7, 1.15), .5)
            y += gap*s.r.uniform(.82, 1.18)
    def text(s, x, y, t, size=16, anchor="middle", o=.85, w=400): s.out.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" font-weight="{w}" fill="{s.c}" opacity="{o}">{t}</text>')
    def svg(s, vb="0 0 1000 420", cls="art"): return f'<svg class="{cls}" viewBox="{vb}">{"".join(s.out)}</svg>'
