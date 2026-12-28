"""Small layer over Sculta-Pipe. Everything here is written in the scene's own axes (x right, y up, z toward the viewer, metres);
the writer turns that into Sculta's z-up space. Parts are grouped as "prop/joint" and named by material."""
import sys
import math, os, shutil, subprocess, numpy as np
from scipy.interpolate import PchipInterpolator
PI, TAU = math.pi, 2 * math.pi
# preview colours only: the page gives every material name its real surface
MATS = dict(linen=((.90, .86, .77), 0, .95), water=((.30, .44, .54), 0, .4), land=((.62, .56, .38), 0, .7), card=((.69, .54, .36), 0, .95), shell=((.88, .85, .79), 0, .35), shell2=((.55, .57, .6), .1, .45), frame=((.10, .11, .13), .6, .5), metal=((.62, .64, .68), 1, .3), rubber=((.05, .05, .06), 0, .8), visor=((.01, .012, .02), .2, .06),
            accent=((.80, .36, .22), .1, .4), glow=((.2, .9, 1), 0, .5), eye=((.2, .9, 1), 0, .5), core=((1, .5, .3), 0, .5), dark=((.13, .14, .16), .4, .55), wood=((.42, .27, .16), 0, .5), woodd=((.22, .14, .09), 0, .5), leather=((.36, .18, .10), 0, .5),
            fabric=((.25, .29, .35), 0, .9), stone=((.8, .79, .76), 0, .3), white=((.88, .87, .84), 0, .4), glass=((.6, .75, .85), 0, .05), leaf=((.10, .33, .12), 0, .5), leaf2=((.24, .42, .14), 0, .5), soil=((.08, .05, .03), 0, 1), brass=((.75, .56, .28), 1, .3),
            paint=((.65, .2, .15), .2, .4), yellow=((.85, .62, .1), .1, .5), red=((.8, .1, .1), 0, .4), screen=((.03, .05, .08), 0, .2), light=((1, .85, .65), 0, .5), paper=((.9, .88, .8), 0, .9), copper=((.75, .4, .25), 1, .3), key=((.2, .21, .24), 0, .6), cloth=((.6, .35, .25), 0, .9), hull=((.2, .22, .26), .7, .4), lampred=((1, .1, .1), 0, .5))

def num(v):
    s = f"{v:.4f}".rstrip("0").rstrip("."); return "0" if s in ("-0", "") else s
def tup(p): return "(" + ",".join(num(v) for v in p) + ")"
def pts(ps): return "[" + ",".join(tup(p) for p in ps) + "]"
def to(p): return (p[0], -p[2], p[1])                              # scene axes to Sculta axes

class Kit:
    def __init__(s): s.out = []; s.n = 0; s.g = "x"; s.tag = "x"; s.sm = 38; s.used = {}; s.last = None
    def on(s, path): s.g = path; return s
    def put(s, expr, mat, smooth=None):
        s.n += 1; c, m, r = MATS[mat]
        s.out.append(f'p{s.n} = {expr} | smooth({smooth or s.sm}) | mat("{mat}", color={tup(c)}, metallic={num(m)}, roughness={num(r)}) | group("{s.g}")'); return s
    def place(s, e, at=(0, 0, 0), rot=None):
        """rot = (x, y, z) degrees about the scene axes, applied x, then z, then y."""
        if rot:
            if rot[0]: e += f" | rot({num(rot[0])},0,0)"
            if rot[2]: e += f" | rot(0,{num(-rot[2])},0)"
            if rot[1]: e += f" | rot(0,0,{num(rot[1])})"
        return e + (f" | move({','.join(num(v) for v in to(at))})" if any(at) else "")
    # ---- solids
    def box(s, w, h, d, at=(0, 0, 0), mat="shell", r=.01, rot=None, seg=2):
        r = min(r, w * .45, h * .45, d * .45); e = f"box({num(w)},{num(d)},{num(h)})" + (f' | bevel(all,{num(r)},segs={seg})' if r > .0004 else ""); return s.put(s.place(e, at, rot), mat)
    def lathe(s, prof, at=(0, 0, 0), mat="shell", axis="y", segs=32, rot=None, sm=None):
        """prof = [(radius, along axis), ...] from one end to the other."""
        e = f"revolve({pts(prof)}, segs={segs})"; e += {"y": "", "x": " | rot(0,90,0)", "z": " | rot(90,0,0)"}[axis]; return s.put(s.place(e, at, rot), mat, sm)
    def disc(s, r, h, at=(0, 0, 0), mat="metal", axis="y", segs=28, b=None, rot=None, bore=0):
        b = min(r, h) * .18 if b is None else b; a = h / 2; o = [(r - b, -a), (r - b * .3, -a + b * .3), (r, -a + b), (r, a - b), (r - b * .3, a - b * .3), (r - b, a)] if b > .0005 else [(r, -a), (r, a)]
        prof = [(bore, -a)] + o + [(bore, a), (bore, -a)] if bore else [(0, -a)] + o + [(0, a)]; return s.lathe(prof, at, mat, axis, segs, rot)
    def ball(s, r, at=(0, 0, 0), mat="frame", segs=24, sc=None): e = f"sphere({num(r)}, segs={segs}, rings={segs * 2 // 3})" + (f" | scale({num(sc[0])},{num(sc[2])},{num(sc[1])})" if sc else ""); return s.put(s.place(e, at), mat, 60)
    def ring(s, R, r, at=(0, 0, 0), mat="metal", axis="y", segs=36, rings=8, rot=None): e = f"torus({num(R)},{num(r)},segs={segs},rings={rings})" + {"y": "", "x": " | rot(0,90,0)", "z": " | rot(90,0,0)"}[axis]; return s.put(s.place(e, at, rot), mat, 60)
    def tube(s, path, r, mat="rubber", n=8, closed=False, sm=60):
        prof = [(r * math.cos(TAU * k / n), r * math.sin(TAU * k / n)) for k in range(n)]; return s.put(f"sweep({pts(prof)}, {pts([to(p) for p in path])}, closed={'true' if closed else 'false'})", mat, sm)
    def cable(s, path, r=.02, mat="rubber", seg=16, n=8): return s.tube(curve(path, seg), r, mat, n)
    def rod(s, a, b, r, mat="metal", n=10): return s.tube([a, b], r, mat, n, sm=40)
    def prism(s, poly, d, at=(0, 0, 0), mat="shell", axis="z", holes=(), rot=None, r=0):
        """poly in the plane facing the axis, centred thickness d."""
        h = f", holes=[{','.join(pts(q) for q in holes)}]" if holes else ""; e = f"extrude2d({pts(poly)}, {num(-d / 2)}, {num(d / 2)}{h})" + (f" | bevel(sharp,{num(r)})" if r else "")
        e += {"y": "", "z": " | rot(90,0,0)", "x": " | rot(90,0,0) | rot(0,0,90)"}[axis]; return s.put(s.place(e, at, rot), mat)
    def raw(s, rows, t, mat="shell", closed=False, sm=50): return s.put(f"sheet([{','.join(pts([to(p) for p in r]) for r in rows)}], t={num(t)}, closed={'true' if closed else 'false'})", mat, sm)
    def pod(s, S, mat="shell", r=.02, n=28, rows=12, at=(0, 0, 0), rot=None, y0=None, y1=None, grow=0, sm=50):
        """Smooth closed body through the sections of S, with rounded ends."""
        a, b = S.y0 if y0 is None else y0, S.y1 if y1 is None else y1; r = min(r, (b - a) * .45); ys = []
        for k in range(5): t = PI / 2 * k / 5; ys.append((a + r * (1 - math.sin(t)) if False else a + r * (1 - math.cos(t)), r * (1 - math.sin(t))))
        mid = [(a + r + (b - a - 2 * r) * k / rows, 0) for k in range(rows + 1)]; top = [(a + b - y, i) for y, i in reversed(ys)]
        sec = [(y, i) for y, i in ys + mid + top]; body = ",".join(f"({num(y)},{pts([(x, z) for x, z in S.loop(y, n, grow - i)][::-1] if S.axis == 'z' else [(x, -z) for x, z in S.loop(y, n, grow - i)])})" for y, i in sec)
        e = f"loft([{body}])" + ({"y": "", "z": " | rot(90,0,0)", "x": " | rot(0,90,0)"}[S.axis]); return s.put(s.place(e, at, rot), mat, sm)
    def plate(s, S, y0, y1, a0, a1, off=.006, t=.012, mat="shell", rows=8, cols=10, corner=.5, tuck=.6, at=(0, 0, 0), sm=55):
        """Armour panel lying on S between two heights and two angles (degrees; 90 is the front, 0 is +x). Rounded corners, edges tucked in."""
        g = []
        for i in range(rows + 1):
            v = -1 + 2 * i / rows; v = math.sin(v * PI / 2); row = []
            for j in range(cols + 1):
                u = math.sin((-1 + 2 * j / cols) * PI / 2); uu = u * math.sqrt(1 - corner * v * v / 2); vv = v * math.sqrt(1 - corner * u * u / 2); e = max(abs(u), abs(v)) ** 8
                p = S.at((y0 + y1) / 2 + (y1 - y0) / 2 * vv, (a0 + a1) / 2 + (a1 - a0) / 2 * uu, off * (1 - tuck * e)); row.append(tuple(np.array(p) + at))
            g.append(row)
        return s.raw(g, t, mat, sm=sm)
    def line(s, S, pathya, r=.004, mat="frame", off=0, closed=False, at=(0, 0, 0), n=6): return s.tube([tuple(np.array(S.at(y, a, off)) + at) for y, a in pathya], r, mat, n, closed)
    # ---- output
    def write(s, name, scene=True, render=None, view="quad", size=900):
        os.makedirs("out", exist_ok=True); f = f"out/{name}.sculta"; open(f, "w").write('units("m")\n' + "\n".join(s.out) + "\n"); cmd = [NPX, "-y", "sculta-3d@0.4.7", "eval", "--strict", "--scene", "--out", f"out/{name}.glb"] + (["--render", f"out/{name}.png", "--size", str(size), "--view", view] if render else []) + [f]
        import re
        dropped, lines = [], ['units("m")'] + s.out
        while True:                                                                   # Sculta stops at the first bad part: note it, leave it out, go on, and report them all
            open(f, "w").write("\n".join(lines) + "\n"); p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace"); log = p.stdout + p.stderr; m = re.search(r"ERR: line (\d+): (.*)", log)
            if p.returncode == 0 or not m or len(dropped) > 60: break
            i = int(m[1]) - 1; g = re.search(r'mat\("(\w+)".*group\("([^"]+)"', lines[i]); dropped.append(f"{g[2]} {g[1]} {lines[i].split(' = ')[1][:5]} {re.sub(r'invariant violation on .p[0-9]+.: ', '', m[2])[:110]}" if g else m[2]); lines[i] = "# dropped"
        print(name, "ok" if p.returncode == 0 else "FAILED " + log[-300:], s.n, "parts", f"{os.path.getsize(f'out/{name}.glb') // 1024} KB" if os.path.exists(f"out/{name}.glb") else "", *[f"\n   DROPPED {d}" for d in dropped], flush=True); return len(dropped) or p.returncode
NPX = shutil.which("npx.cmd") or shutil.which("npx")

def curve(p, seg=16):
    """Centripetal Catmull-Rom through the points."""
    p = [np.array(q, float) for q in p]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]; out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for k in range(max(2, seg // (len(p) - 3))):
            t = k / max(2, seg // (len(p) - 3)); out.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out + [tuple(p[-2])]

class Body:
    """A tapering rounded-box surface. rows: (along, width, depth, corner exponent, centre x, centre z). axis z: along = z, depth = height."""
    def __init__(s, rows, axis="y"):
        rows = [tuple(r) + (0,) * (6 - len(r)) for r in rows]; a = np.array(sorted(rows), float); s.f = [PchipInterpolator(a[:, 0], a[:, k]) for k in range(1, 6)]; s.y0, s.y1 = a[0, 0], a[-1, 0]; s.axis = axis
    def par(s, y): y = min(max(y, s.y0), s.y1); return [float(f(y)) for f in s.f]
    def pt(s, y, deg, off=0):
        w, d, n, cx, cz = s.par(y); t = math.radians(deg); c, q = math.cos(t), math.sin(t); f = lambda v, h: h * math.copysign(abs(v) ** (2 / n), v); return cx + f(c, w / 2 + off), cz + f(q, d / 2 + off)
    def loop(s, y, n, off=0): return [s.pt(y, 360 * k / n, off) for k in range(n)]
    def at(s, y, deg, off=0):
        x, z = s.pt(y, deg, off); return (x, y, z) if s.axis == "y" else (x, z, y)      # axis z: second coordinate is height

def rrect(w, h, r, n=5, cx=0, cy=0):
    r = min(r, w / 2.01, h / 2.01); return [(cx + sx * (w / 2 - r) + r * math.cos(a0 + PI / 2 * k / n), cy + sy * (h / 2 - r) + r * math.sin(a0 + PI / 2 * k / n)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, 1.5 * PI)) for k in range(n + 1)]
def circ(r, n=32, cx=0, cy=0): return [(cx + r * math.cos(TAU * k / n), cy + r * math.sin(TAU * k / n)) for k in range(n)]
