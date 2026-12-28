"""The Ironworks office: every piece of furniture and equipment. Origin on the floor (or on the table top it stands on), front = -z, metres.
    python office.py [name ...]      writes out/o_<file>.glb; the first part of each group path is the prop's name"""
from sk import *
import random
FILES = {}
def file(f): FILES[f.__name__] = f; return f
def rows(*r): return [tuple(x) for x in r]
def rot2(x, z, a): a = math.radians(a); return x * math.cos(a) + z * math.sin(a), -x * math.sin(a) + z * math.cos(a)

def slab(K, w, h, d, y, mat="wood", r=.10, edge=.012, x=0, z=0):
    """Table top with rounded corners; y = height of its upper face."""
    K.prism([(px, -pz) for px, pz in rrect(w, d, r, 6)][::1], h, (x, y - h / 2, z), mat, "y", r=edge)
def handle(K, x, y, z, w=.22, ax="x"): # bar pull standing off the front (-z)
    a, b = ((x - w / 2, y), (x + w / 2, y)) if ax == "x" else ((x, y - w / 2), (x, y + w / 2)); K.rod((*a, z - .028), (*b, z - .028), .007, "metal", 10)
    for p in (a, b): q = (p[0] + (.02 if p is a else -.02) * (ax == "x"), p[1] + (.02 if p is a else -.02) * (ax == "y")); K.rod((*q, z + .004), (*q, z - .028), .005, "metal", 8)

@file
def desks():
    K = Kit()
    def bench(n, w, d, H, ped):
        K.on(n); slab(K, w, .045, d, H, "wood", .07, .010)
        for s in (-1, 1):                                                                 # splayed steel frames with levelling feet
            x = s * (w / 2 - .16)
            for sz in (-1, 1): K.prism(rrect(.05, .05, .008, 2), .001 + H - .10, (x + s * .02, (H - .10) / 2 + .035, sz * (d / 2 - .12)), "frame", "y", rot=None); K.disc(.035, .03, (x + s * .02, .017, sz * (d / 2 - .12)), "rubber")
            K.box(.05, .05, d - .20, (x + s * .02, H - .072, 0), "frame", .008); K.box(.04, .04, d - .30, (x + s * .02, .20, 0), "frame", .008)
        K.box(w - .36, .05, .05, (0, H - .072, d / 2 - .16), "frame", .008); K.box(w - .30, .34, .018, (0, H - .30, d / 2 - .10), "shell2", .006)  # beam and modesty panel
        K.box(w * .5, .012, .16, (-.1, H - .17, d / 2 - .22), "metal", .004)
        for i in range(5): K.cable([(-w * .2 + i * .04, H - .05, d / 2 - .2), (-w * .2 + i * .09, H - .13, d / 2 - .19 - i * .012), (-w * .1 + i * .10, H - .15, d / 2 - .21)], .006, "rubber" if i % 2 else "accent", 12, 6)
        px, pw, pd, ph = s * (w / 2 - .16 - .06 - ped / 2), ped, d - .22, H - .22; K.box(pw, ph, pd, (px, ph / 2 + .10, 0), "shell", .014); K.box(pw - .06, .07, pd - .08, (px, .068, .01), "dark", .004)   # drawer pedestal
        hs = [.20, .20, .34]; T = sum(hs); y = ph + .10 - .014
        for q in hs: a = q / T * (ph - .028); K.box(pw - .024, a - .012, .022, (px, y - a / 2, -pd / 2 - .008), "white", .006); handle(K, px, y - .05, -pd / 2 - .018, pw * .5); y -= a
        K.box(w - .5, .004, .010, (-.0, H - .049, -d / 2 + .02), "glow", .001)
        K.on(n); K.box(w * .62, .055, .07, (-w * .05, H + .027, d / 2 - .06), "frame", .012)                                          # power rail
        for i in range(4): K.disc(.020, .010, (-w * .05 + (i - 1.5) * .16, H + .03, d / 2 - .098), "dark", "z", 20)
    bench("bench", 3.2, 1.2, 1.12, .58); bench("mini", 2.2, 1.05, .92, .46); bench("benchw", 3.9, 1.2, 1.12, .58)
    # Claude's desk: walnut top on two dark cabinets, a waterfall front panel with a light line and his spark
    K.on("lead"); H = 1.12; out = [(-2.1, -.55), (-1.95, -.70), (-.9, -.62), (0, -.58), (.9, -.62), (1.95, -.70), (2.1, -.55), (2.1, .62), (2.0, .72), (-2.0, .72), (-2.1, .62)]
    K.prism([(x, -z) for x, z in out], .06, (0, H - .03, 0), "woodd", "y", r=.014); K.prism([(x * .985, -z * .97) for x, z in out], .014, (0, H - .068, 0), "brass", "y")
    for s in (-1, 1):
        K.box(.86, H - .18, 1.12, (s * 1.56, (H - .18) / 2 + .10, .04), "shell2", .02); K.box(.78, .08, 1.0, (s * 1.56, .062, .04), "dark", .004); y = H - .10
        for q in (.24, .24, .40): K.box(.82, q - .014, .024, (s * 1.56, y - q / 2, -.53), "woodd", .008); handle(K, s * 1.56, y - .06, -.542, .34); y -= q
    K.box(4.0, H - .14, .05, (0, (H - .14) / 2 + .06, .64), "shell2", .012); K.box(2.1, .62, .03, (0, .60, .675), "woodd", .01); K.box(3.7, .016, .014, (0, .96, .668), "glow", .003); K.box(3.7, .016, .014, (0, .24, .668), "glow", .003)
    K.ring(.20, .010, (0, .62, .70), "brass", "z", 48); R = [((.155 if i % 4 == 0 else .13 if i % 4 == 2 else .040) * math.cos(TAU * i / 24), (.155 if i % 4 == 0 else .13 if i % 4 == 2 else .040) * math.sin(TAU * i / 24)) for i in range(24)]; K.prism(R, .022, (0, .62, .70), "accent", "z", r=.003)
    for s in (-1, 1): K.lathe([(0, 0), (.05, 0), (.05, .012), (.03, .02), (.03, .03), (0, .03)], (s * 1.05, H, .60), "metal", "y", 24)
    K.box(1.5, .006, .52, (0, H + .003, -.26), "leather", .002)                                                                      # desk pad
    return K

@file
def gear():
    K = Kit()
    def keyboard(n, k=1.):                                                              # origin on the table, centred on the keys
        K.on(n); w, d = .66 * k, .25 * k; K.prism([(x, -z) for x, z in rrect(w, d, .02 * k, 4)], .018 * k, (0, .010 * k, 0), "frame", "y", r=.005 * k); p = .0425 * k
        rowsz = [[1] * 13 + [2], [1.5] + [1] * 12 + [1.5], [1.75] + [1] * 11 + [2.25], [2.25] + [1] * 10 + [2.75], [1.25] * 3 + [6.25] + [1.25] * 4]
        for r, ws in enumerate(rowsz):
            x = -15 * p / 2
            for i, u in enumerate(ws):
                m = "accent" if (r, i) in ((0, 0), (2, 13)) else "shell2" if u > 1.2 and u < 6 else "key"; K.prism([(a, -b) for a, b in rrect(u * p - .006 * k, p - .006 * k, .005 * k, 2)], .013 * k, (x + u * p / 2, .025 * k + (r - 2) * -.0008, (2 - r) * p), m, "y", r=.0022 * k); x += u * p
        K.box(w * .5, .003 * k, .006 * k, (0, .012 * k, d / 2 + .0005), "glow", .001)
    keyboard("keyboard"); keyboard("keyboards", .80)
    K.on("mouse"); K.pod(Body([(-.075, .070, .030, 3, 0, .016), (-.02, .085, .050, 2.6, 0, .024), (.04, .080, .046, 2.6, 0, .023), (.075, .055, .028, 2.6, 0, .015)], "z"), "shell", r=.02, n=24, rows=8); K.disc(.010, .008, (0, .046, -.035), "accent", "x", 14)
    def monitor(n, w, h, curve_=0.):                                                    # origin on the table; the picture sits at (0, y, 0) facing -z
        y = h / 2 + .20; K.on(n); K.prism(rrect(w + .030, h + .030, .018, 4), .022, (0, y, .014), "frame", "z", r=.005); K.prism(rrect(w * .86, h * .80, .06, 4), .030, (0, y, .038), "shell", "z", r=.010)
        K.pod(Body([(y - h * .20, w * .34, .03, 4, 0, .062), (y, w * .40, .055, 4, 0, .066), (y + h * .20, w * .34, .03, 4, 0, .062)]), "shell", r=.015, n=28, rows=6)
        for i in range(7): K.box(w * .22, .005, .006, (0, y + h * .30 + i * .012, .055), "dark", .001)
        K.disc(.034, .07, (0, y, .105), "metal", "z", 24); K.prism(rrect(.070, y + .02, .018, 3), .030, (0, (y + .02) / 2 + .012, .150), "metal", "z", r=.006); K.prism([(a, -b) for a, b in rrect(.34 if w > 1 else .26, .24, .05, 5)], .014, (0, .008, .10), "metal", "y", r=.004)
        K.disc(.006, .006, (w / 2 - .03, y - h / 2 - .0075, .004), "glow", "z", 12)
    for n, w, h in (("mon130", 1.30, .73), ("mon110", 1.10, .62), ("mon85", .85, .48), ("mon150", 1.50, .66), ("mon92", .92, .56)): monitor(n, w, h)
    K.on("pc"); K.box(.26, .54, .56, (0, .285, 0), "frame", .012); K.box(.012, .46, .48, (-.134, .29, .0), "visor", .004); K.box(.20, .46, .012, (0, .29, -.284), "dark", .004)
    for i in range(3): K.ring(.062, .006, (0, .13 + i * .16, -.292), "glow", "z", 32, 6); K.disc(.020, .010, (0, .13 + i * .16, -.292), "metal", "z", 16)
    for s in (-1, 1):
        for z in (-.2, .2): K.disc(.022, .02, (s * .09, .008, z), "rubber")
    K.box(.10, .006, .02, (.05, .556, -.2), "metal", .002)
    K.on("desklamp"); K.disc(.095, .022, (0, .011, 0), "frame", segs=32); a, b, c = (0, .02, 0), (.03, .36, .12), (-.02, .56, -.16)
    for o in (-.016, .016): K.rod((a[0] + o, .03, 0), (b[0] + o, b[1], b[2]), .006, "brass"); K.rod((b[0] + o, b[1], b[2]), (c[0] + o, c[1], c[2]), .006, "brass")
    K.disc(.020, .055, b, "frame", "x"); K.disc(.016, .05, c, "frame", "x"); K.lathe([(.020, .06), (.026, .06), (.040, .02), (.085, -.05), (.088, -.054), (.080, -.054), (.036, .012), (.020, .05), (.020, .06)], (c[0], c[1] - .06, c[2] - .01), "accent"); K.disc(.062, .006, (c[0], c[1] - .100, c[2] - .01), "light", segs=24); K.disc(.022, .03, (c[0], c[1] - .008, c[2] - .01), "accent")
    K.on("mug"); K.lathe([(0, -.058), (.046, -.058), (.054, -.050), (.056, -.02), (.056, .060), (.053, .062), (.050, .060), (.050, -.046), (.044, -.050), (0, -.050)], mat="accent", segs=36); K.tube(curve([(.053, .034, 0), (.082, .036, 0), (.096, .010, 0), (.086, -.022, 0), (.053, -.030, 0)], 20), .0085, "accent", 10); K.disc(.0495, .004, (0, .040, 0), "soil", segs=30, b=0)
    K.on("tube"); K.lathe([(0, -.19), (.040, -.19), (.060, -.172), (.062, -.15), (.062, .150), (.056, .160), (.056, .170), (0, .170)], mat="brass", segs=36)
    for y in (-.145, .135): K.lathe([(.058, y - .018), (.0665, y - .016), (.0665, y + .016), (.058, y + .018), (.058, y - .018)], mat="rubber")
    K.box(.050, .11, .006, (0, 0, -.0605), "paper", .003)
    K.on("tubecap"); K.lathe([(0, .172), (.056, .172), (.058, .180), (.058, .225), (.046, .240), (.020, .243), (0, .243)], mat="accent", segs=36); K.ring(.020, .006, (0, .250, 0), "metal", "x", 20, 8)
    K.on("hammer"); H = .40                                                             # the grip's middle is the origin; the head's faces point along x
    K.lathe([(0, -.170), (.016, -.170), (.024, -.160), (.0225, -.145), (.0205, -.10), (.0215, 0), (.0205, .09), (.0175, .13), (.0165, .30), (.0185, .355), (0, .355)], mat="rubber", segs=24); K.lathe([(.017, .12), (.0225, .125), (.0225, .145), (.017, .15), (.017, .12)], mat="accent"); K.lathe([(0, .33), (.0185, .33), (.0185, .455), (.012, .462), (0, .462)], mat="wood", segs=20)
    K.lathe([(0, -.085), (.036, -.085), (.042, -.079), (.042, -.050), (.034, -.040), (.034, .040), (.042, .050), (.042, .079), (.036, .085), (0, .085)], (0, H, 0), "metal", "x", 32); K.box(.050, .075, .075, (0, H, 0), "frame", .010)
    for s in (-1, 1): K.lathe([(.0415, -.006), (.0432, -.004), (.0432, .004), (.0415, .006), (.0415, -.006)], (s * .064, H, 0), "accent", "x")
    K.on("lamp"); K.lathe([(0, .30), (.045, .30), (.050, .28), (.050, .20), (.075, .18), (.30, .02), (.34, -.06), (.345, -.075), (.330, -.075), (.29, .005), (.07, .155), (.045, .165), (0, .165)], mat="shell2", segs=48); K.ring(.338, .007, (0, -.072, 0), "brass", segs=48); K.lathe([(0, -.045), (.27, -.045), (.285, -.035), (.27, -.025), (0, -.025)], mat="light", segs=40); K.disc(.012, .06, (0, .33, 0), "brass")
    K.on("cctv"); K.box(.15, .15, .36, (0, 0, .02), "white", .035); K.box(.17, .018, .30, (0, .088, .05), "white", .006); K.disc(.058, .05, (0, 0, .215), "dark", "z", 28); K.disc(.040, .014, (0, 0, .243), "visor", "z", 24); K.disc(.008, .008, (.05, .045, .204), "lampred", "z", 10); K.disc(.03, .14, (0, .13, -.10), "metal"); K.box(.15, .02, .15, (0, .20, -.10), "metal", .006)
    return K

@file
def seats():
    K = Kit()
    def base(r, y, five=True):                                                          # five-star foot, castors, gas lift
        for i in range(5): a = math.radians(i * 72 + 90); c, s = math.cos(a), math.sin(a); K.tube(curve([(.03 * c, .105, .03 * s), (r * .55 * c, .095, r * .55 * s), (r * c, .070, r * s)], 8), .018, "metal", 10); K.disc(.032, .036, (r * c, .034, r * s), "rubber", "x", 18); K.disc(.014, .03, (r * c, .062, r * s), "metal")
        K.disc(.045, .07, (0, .105, 0), "metal"); K.disc(.026, y - .15, (0, (y - .15) / 2 + .12, 0), "frame"); K.disc(.040, .05, (0, .20, 0), "rubber"); K.box(.20, .030, .24, (0, y - .03, 0), "frame", .010)
    def seat(n, w, d, y, bh, mat, arms, r):                                             # sits facing -z; y = seat top
        K.on(n); base(r, y - .07); t = .075
        K.pod(Body([(-d / 2, w * .90, t * .8, 3.6, 0, y - t / 2 - .010), (-d * .25, w, t, 3.8, 0, y - t / 2 - .004), (d * .1, w, t, 3.8, 0, y - t / 2), (d / 2, w * .88, t, 3.6, 0, y - t / 2 + .004)], "z"), mat, r=.035, n=32, rows=8)
        B = Body([(y + .10, w * .72, .055, 3.6, 0, d / 2 + .012), (y + .10 + bh * .4, w * .92, .070, 3.6, 0, d / 2 + .040), (y + .10 + bh * .8, w * .86, .060, 3.6, 0, d / 2 + .080), (y + .10 + bh, w * .60, .045, 3.4, 0, d / 2 + .105)]); K.pod(B, mat, r=.03, n=32, rows=12)
        K.raw([[(u * w * .10, yy, zz) for u in (-1, 0, 1)] for yy, zz in ((y - .06, .02), (y - .07, d / 2 - .02), (y + .02, d / 2 + .055), (y + .20, d / 2 + .072), (y + .34, d / 2 + .092))], .014, "metal")
        for i in (.28, .52, .76): K.line(B, [(y + .10 + bh * i, a) for a in np.linspace(216, 324, 12)], .0035, "dark", .0005)
        if arms:
            for s in (-1, 1): x = s * (w / 2 + .055); K.tube(curve([(s * w * .30, y - .055, .02), (x, y - .03, .03), (x, y + .14, .04), (x, y + .205, .02)], 16), .013, "metal", 10); K.pod(Body([(-.13, .060, .028, 3.4, x, y + .222), (.14, .070, .032, 3.4, x, y + .222)], "z"), "rubber", r=.012, n=20, rows=4)
    seat("chair", .54, .50, .46, .52, "fabric", False, .30); seat("bosschair", .74, .64, .56, .86, "leather", True, .40)
    K.on("bosschair"); K.pod(Body([(1.54, .34, .075, 3.2, 0, .42), (1.60, .42, .09, 3.2, 0, .425), (1.72, .36, .07, 3.2, 0, .435)]), "leather", r=.03, n=28, rows=6)
    # sofa: 3.7 m, deep enough to lie on, cushions with piping
    K.on("sofa"); W, D, S = 3.7, 1.25, .48; K.box(W - .12, .16, D - .16, (0, .20, 0), "shell2", .03)
    for sx in (-1, 1):
        for sz in (-1, 1): K.lathe([(0, .125), (.030, .125), (.018, 0), (0, 0)], (sx * (W / 2 - .22), 0, sz * (D / 2 - .18)), "brass", segs=20)
    cw = (W - .56) / 2
    for s in (-1, 1): C = Body([(-D / 2 + .02, cw * .985, .17, 6, s * cw / 2, S - .102), (-D / 2 + .35, cw * .99, .205, 6, s * cw / 2, S - .1025), (D / 2 - .34, cw * .985, .19, 6, s * cw / 2, S - .100)], "z"); K.pod(C, "fabric", r=.06, n=44, rows=8); K.line(C, [(-D / 2 + .075, a) for a in range(0, 360, 9)], .006, "accent", -.004, True)
    for s in (-1, 1): B = Body([(S - .02, cw * .97, .19, 5, s * cw / 2, D / 2 - .235), (S + .22, cw * .985, .23, 5, s * cw / 2, D / 2 - .215), (S + .46, cw * .95, .15, 5, s * cw / 2, D / 2 - .170)]); K.pod(B, "fabric", r=.055, n=44, rows=8)
    K.pod(Body([(.13, W - .10, .17, 7, 0, D / 2 - .06), (.60, W - .10, .17, 7, 0, D / 2 - .05), (.90, W - .16, .13, 6, 0, D / 2 - .035)]), "fabric", r=.05, n=48, rows=8)
    for s in (-1, 1): K.pod(Body([(-D / 2, .24, .50, 5, s * (W / 2 - .13), .39), (0, .25, .53, 5, s * (W / 2 - .13), .40), (D / 2 - .02, .24, .52, 5, s * (W / 2 - .13), .40)], "z"), "fabric", r=.06, n=36, rows=6)
    K.on("pillow"); K.pod(Body([(-.09, .30, .30, 3, 0, 0), (0, .56, .40, 4, 0, 0), (.09, .30, .30, 3, 0, 0)]), "accent", r=.035, n=36, rows=8)
    K.on("armchair"); Y = .44; K.pod(Body([(-.40, .66, .18, 5, 0, Y - .10), (.30, .66, .19, 5, 0, Y - .10)], "z"), "cloth", r=.05, n=36, rows=6)
    K.raw([[(math.sin(math.radians(a)) * (.45 + .03 * v), .20 + v * (.62 - .24 * abs(a / 118) ** 2.2), .02 + math.cos(math.radians(a)) * (.40 + .06 * v)) for a in np.linspace(-118, 118, 27)] for v in np.linspace(0, 1, 9)], .07, "leather", sm=60)
    for sx in (-1, 1):
        for sz in (-1, 1): K.rod((sx * .26, .26, sz * .24), (sx * .35, .0, sz * .34), .016, "woodd")
    K.disc(.33, .05, (0, .24, 0), "shell2")
    K.on("stool"); K.disc(.19, .05, (0, .74, 0), "wood", segs=36, b=.014)
    for i in range(4): a = math.radians(45 + 90 * i); K.rod((.10 * math.cos(a), .72, .10 * math.sin(a)), (.21 * math.cos(a), 0, .21 * math.sin(a)), .013, "frame")
    K.ring(.178, .009, (0, .24, 0), "brass", segs=40)
    return K

@file
def tables():
    K = Kit(); K.on("mtable"); W, D, H = 5.6, 1.7, .80
    top = [(W / 2 * (abs(math.cos(t)) ** (2 / 5)) * math.copysign(1, math.cos(t)), D / 2 * (abs(math.sin(t)) ** (2 / 3.2)) * math.copysign(1, math.sin(t))) for t in np.linspace(0, TAU, 73)[:-1]]; K.prism(top, .05, (0, H - .025, 0), "wood", "y", r=.014); K.prism([(x * .975, y * .92) for x, y in top], .012, (0, H - .058, 0), "frame", "y")
    for s in (-1, 1):
        for q in (-1, 1): K.raw([[(s * (1.95 + q * .10 * v + u * .10), .02 + (H - .085) * v, q * (.10 + .38 * v)) for u in (-1, 0, 1)] for v in np.linspace(0, 1, 7)], .024, "frame")
        K.prism([(x, y) for x, y in rrect(.52, .62, .10, 5)], .022, (s * 1.95, .013, 0), "frame", "y", r=.006)
    K.box(3.9, .05, .12, (0, H - .092, 0), "frame", .012); K.box(1.1, .012, .16, (0, H + .002, 0), "frame", .003)
    for i in range(5): K.box(.09, .004, .08, ((i - 2) * .17, H + .0095, 0), "metal" if i % 2 else "dark", .001)
    K.on("phone"); P = [((.26 + .11 * math.cos(3 * t)) * math.cos(t), (.26 + .11 * math.cos(3 * t)) * math.sin(t)) for t in np.linspace(0, TAU, 73)[:-1]]; K.prism(P, .045, (0, .032, 0), "frame", "y", r=.012); K.disc(.13, .018, (0, .060, 0), "shell2", segs=40)
    for i in range(3): K.ring(.034 + i * .030, .004, (0, .070, 0), "dark", segs=36, rings=6)
    for i in range(3): a = i * TAU / 3; K.disc(.020, .012, (.30 * math.cos(a), .004, .30 * math.sin(a)), "rubber")
    K.on("lowtable"); K.disc(.52, .035, (0, .37, 0), "stone", segs=56, b=.010); K.lathe([(0, 0), (.30, 0), (.30, .014), (.05, .030), (.034, .06), (.034, .32), (.12, .352), (0, .352)], mat="brass", segs=40)
    K.on("sidetable"); K.disc(.27, .026, (0, .55, 0), "woodd", segs=44, b=.008); K.disc(.014, .52, (0, .28, 0), "brass"); K.disc(.18, .016, (0, .010, 0), "brass", segs=36)
    K.on("floorlamp"); K.disc(.19, .026, (0, .013, 0), "stone", segs=40); K.tube(curve([(0, .02, 0), (0, 1.2, 0), (.05, 1.75, 0), (.30, 2.05, 0), (.58, 2.02, 0), (.70, 1.88, 0)], 40), .012, "brass", 12); K.lathe([(.012, .13), (.03, .13), (.20, .02), (.24, -.08), (.235, -.09), (.215, -.08), (.18, .0), (.02, .105), (.012, .13)], (.70, 1.76, 0), "shell", segs=44); K.ball(.060, (.70, 1.74, 0), "light", 20)
    K.on("magazines")
    for i, (m, a) in enumerate((("accent", 0), ("white", 14), ("shell2", -9))): K.box(.21, .012, .28, (.01 * i, .006 + i * .0125, 0), m, .003, (0, a, 0))
    K.on("bowl"); K.lathe([(0, 0), (.06, 0), (.065, .012), (.13, .06), (.165, .10), (.160, .104), (.12, .070), (.055, .022), (0, .018)], mat="copper", segs=44)
    for i in range(5): a = i * 1.35; K.ball(.038, (.066 * math.cos(a) * (i > 0), .055 + .02 * (i == 0), .066 * math.sin(a) * (i > 0)), "yellow" if i % 2 else "red", 18)
    return K
@file
def kitchen():
    K = Kit(); K.on("kitchen"); W, H = 4.4, 1.15                                        # back against z = 0, front toward -z, x from -2.2
    K.box(W, H - .16, .62, (0, (H - .16) / 2 + .11, -.33), "shell2", .006); K.box(W - .04, .11, .52, (0, .055, -.29), "dark", .002); K.box(W + .06, .045, .70, (0, H - .0225, -.355), "stone", .010); K.box(W, .60, .022, (0, H + .30, -.012), "white", .003)
    n = 7; p = W / n
    for i in range(n):
        x = -W / 2 + p * (i + .5)
        if i in (1, 5): y = H - .06; [(K.box(p - .012, q - .012, .024, (x, y - sum((.18, .34, .40)[:j]) - q / 2, -.652), "woodd", .005), handle(K, x, y - sum((.18, .34, .40)[:j]) - .045, -.664, p * .5)) for j, q in enumerate((.18, .34, .40))]
        else: K.box(p - .012, .908, .024, (x, H - .52, -.652), "woodd", .005); handle(K, x + (p / 2 - .06) * (1 if i % 2 else -1), H - .22, -.664, .20, "y")
    for i in range(1, 9): K.box(W, .003, .004, (0, H + i * .066, -.0245), "shell2", .0005)
    for r in range(9):
        for c in range(22): x = -W / 2 + .1 + c * .2 + (.1 if r % 2 else 0); (x < W / 2 - .02) and K.box(.003, .064, .004, (x, H + .033 + r * .066, -.0245), "shell2", .0004)
    K.box(2.9, .045, .30, (-.60, H + .82, -.155), "woodd", .008)                         # open shelf with crockery
    for x in (-1.9, -.6, .7): K.prism([(0, 0), (.24, 0), (.24, .014), (.014, .20), (0, .20)], .014, (x, H + .60, -.002), "brass", "x", rot=(0, 180, 0))
    for i in range(5): K.lathe([(0, 0), (.035, 0), (.075, .05), (.082, .075), (.077, .075), (.068, .052), (.032, .008), (0, .008)], (-1.85 + .20 * i, H + .843, -.15), "white" if i % 2 else "copper", segs=28)
    for i in range(4): K.lathe([(0, 0), (.036, 0), (.040, .01), (.040, .115), (.035, .115), (.034, .012), (0, .012)], (-.75 + .12 * i, H + .843, -.12 - .05 * (i % 2)), ("accent", "white", "shell2", "white")[i], segs=24)
    for i in range(3): K.lathe([(0, 0), (.055, 0), (.055, .17), (.045, .19), (0, .19)], (.05 + .16 * i, H + .843, -.16), "wood" if i == 1 else "stone", segs=28); K.lathe([(0, .19), (.050, .19), (.050, .215), (.012, .222), (.012, .245), (0, .245)], (.05 + .16 * i, H + .843, -.16), "brass", segs=24)
    K.box(1.0, .62, .32, (1.65, H + 1.10, -.165), "woodd", .008); handle(K, 1.65, H + .83, -.325, .4); K.box(2.8, .010, .014, (-.6, H + .792, -.26), "light", .002)
    K.box(.74, .012, .46, (.30, H + .004, -.35), "metal", .004); K.box(.62, .004, .36, (.30, H + .0105, -.35), "dark", .001); K.disc(.026, .03, (.30, H + .012, -.09), "metal"); K.tube(curve([(.30, H + .02, -.09), (.30, H + .30, -.09), (.30, H + .40, -.17), (.30, H + .36, -.27), (.30, H + .30, -.28)], 30), .013, "metal", 12); K.rod((.32, H + .09, -.09), (.39, H + .12, -.09), .007, "metal")
    # espresso machine
    x, z = -1.62, -.34; K.box(.56, .10, .44, (x, H + .065, z), "metal", .02); K.box(.56, .30, .20, (x, H + .24, z + .12), "metal", .02); K.box(.58, .17, .46, (x, H + .455, z), "accent", .035); K.box(.46, .010, .22, (x, H + .118, z - .10), "dark", .003)
    for i in (-1, 1): K.disc(.040, .06, (x + i * .13, H + .345, z - .10), "metal"); K.disc(.044, .022, (x + i * .13, H + .305, z - .10), "metal"); K.rod((x + i * .13, H + .305, z - .14), (x + i * .13, H + .290, z - .28), .012, "woodd"); K.lathe([(0, 0), (.026, 0), (.038, .05), (.036, .052), (.024, .006), (0, .006)], (x + i * .13, H + .125, z - .10), "white", segs=24)
    for i in range(4): K.disc(.013, .012, (x - .12 + i * .06, H + .465, z - .236), "glow" if i == 0 else "metal", "z", 16)
    K.disc(.035, .012, (x + .19, H + .47, z - .236), "white", "z", 28); K.tube(curve([(x - .24, H + .36, z - .12), (x - .27, H + .30, z - .17), (x - .27, H + .17, z - .19)], 12), .007, "metal")
    for i in range(6): K.lathe([(0, 0), (.026, 0), (.036, .05), (.034, .052), (.024, .006), (0, .006)], (x - .17 + (i % 3) * .10, H + .541 , z - .05 + (i // 3) * .11), "white", segs=20)
    x = 1.55; K.box(.62, .36, .42, (x, H + .185, -.30), "frame", .02); K.box(.44, .28, .012, (x - .06, H + .19, -.514), "visor", .004); handle(K, x + .20, H + .19, -.512, .22, "y"); K.box(.06, .020, .006, (x + .262, H + .29, -.512), "glow", .001)
    for i in range(3): K.disc(.012, .010, (x + .262, H + .22 - i * .05, -.514), "metal", "z", 16)
    x = .98; K.lathe([(0, .02), (.075, .02), (.085, .03), (.070, .16), (.050, .20), (0, .20)], (x, H, -.30), "metal", segs=32); K.lathe([(0, 0), (.09, 0), (.09, .018), (0, .018)], (x, H, -.30), "frame", segs=32); K.tube(curve([(x + .055, H + .185, -.30), (x + .13, H + .19, -.30), (x + .135, H + .08, -.30), (x + .080, H + .06, -.30)], 16), .010, "woodd", 10); K.ball(.014, (x, H + .212, -.30), "brass", 14)
    K.on("fridge"); K.box(1.0, 2.25, .72, (0, 1.14, -.37), "metal", .02); K.box(.485, 1.42, .05, (-.247, 1.53, -.752), "metal", .014); K.box(.485, 1.42, .05, (.247, 1.53, -.752), "metal", .014); K.box(.98, .36, .05, (0, .625, -.752), "metal", .014); K.box(.98, .36, .05, (0, .25, -.752), "metal", .014)
    for s in (-1, 1): handle(K, s * .045, 1.5, -.775, .95, "y")
    handle(K, 0, .76, -.775, .7); handle(K, 0, .385, -.775, .7); K.box(.20, .28, .010, (-.27, 1.62, -.779), "visor", .004); K.box(.10, .012, .004, (-.27, 1.71, -.785), "glow", .001)
    K.on("cooler"); K.box(.34, .98, .34, (0, .50, 0), "white", .03); K.box(.24, .20, .05, (0, .78, -.155), "dark", .01); K.disc(.012, .05, (-.05, .82, -.19), "red", "z", 14); K.disc(.012, .05, (.05, .82, -.19), "glow", "z", 14); K.lathe([(0, .99), (.05, .99), (.055, 1.03), (.135, 1.10), (.140, 1.13), (.132, 1.20), (.140, 1.27), (.132, 1.34), (.138, 1.41), (.11, 1.46), (0, 1.47)], mat="glass", segs=36)
    K.on("locker"); K.box(.80, 2.2, .60, (0, 1.14, 0), "shell2", .008); K.box(.78, .08, .54, (0, .04, .01), "dark", .002)
    for j, y in enumerate((.655, 1.715)):
        K.box(.384, 1.03, .020, (-.196, y, -.305), "paint" if j else "shell", .006); K.box(.384, 1.03, .020, (.196, y, -.305), "shell" if j else "shell", .006)
        for s in (-1, 1): [K.box(.20, .008, .008, (s * .196, y + .40 - i * .022, -.314), "dark", .001) for i in range(5)]; K.box(.024, .10, .016, (s * .05, y - .02, -.318), "metal", .005); K.box(.09, .035, .004, (s * .196, y + .24, -.316), "paper", .001)
    K.on("bin"); K.lathe([(0, 0), (.15, 0), (.16, .01), (.18, .52), (.17, .52), (.15, .02), (0, .02)], mat="frame", segs=36); K.ring(.176, .008, (0, .52, 0), "metal", segs=36)
    K.on("extinguisher"); K.lathe([(0, 0), (.070, 0), (.075, .01), (.075, .40), (.05, .46), (.022, .48), (.022, .52), (0, .52)], mat="red", segs=32); K.box(.12, .016, .022, (.03, .545, 0), "frame", .004); K.tube(curve([(-.02, .50, 0), (-.09, .46, 0), (-.095, .28, 0), (-.085, .20, 0)], 14), .010, "rubber"); K.box(.085, .12, .004, (0, .25, -.0765), "paper", .001); K.disc(.014, .012, (0, .51, -.026), "white", "z", 14)
    return K

def leaf(K, base, yaw, lean, L, w, mat, bend=.9, fold=.18, n=7, t=.004, twist=0):
    """One blade: starts at base, leans over as it goes, with a folded midrib."""
    y0 = math.radians(yaw); a = math.radians(lean); p = np.array(base, float); R = []; d = np.array([math.sin(y0), 0, math.cos(y0)]); side = np.array([math.cos(y0), 0, -math.sin(y0)])
    for i in range(n + 1):
        u = i / n; ww = w * max(.10, math.sin(PI * min(1, .10 + u * .90)) ** .75) * (1 if u < .97 else .5); f = d * math.cos(a) + np.array([0, math.sin(a), 0]); up = -d * math.sin(a) + np.array([0, math.cos(a), 0]); tw = twist * u; sd = side * math.cos(tw) + up * math.sin(tw)
        R.append([tuple(p + sd * ww * s + up * fold * ww * abs(s)) for s in (-1, 0, 1)]); p = p + f * L / n; a -= bend / n
    K.raw(R, t, mat, sm=70)
def bush(K, rnd, x, z, y, n, L, mats=("leaf", "leaf2"), hi=78, lo=18, w=.24, stem=0):
    for i in range(n): yaw = i * 137.5 + rnd.uniform(-15, 15); u = i / max(1, n - 1); e = hi + (lo - hi) * u; l = L * rnd.uniform(.8, 1.1); q = (x + math.sin(math.radians(yaw)) * .025, y, z + math.cos(math.radians(yaw)) * .025); leaf(K, q, yaw, e, l, l * w, mats[rnd.random() < .35], rnd.uniform(.7, 1.3))
@file
def plants():
    K = Kit(); R = random.Random(4); K.on("planter")                                    # 2.7 m trough, planted full
    K.prism(rrect(2.7, .48, .06, 5), .52, (0, .30, 0), "shell2", "y", r=.012); K.prism(rrect(2.58, .36, .04, 4), .02, (0, .553, 0), "soil", "y"); K.box(2.5, .05, .36, (0, .025, 0), "dark", .006); K.box(2.56, .014, .012, (0, .10, -.242), "glow", .003); K.box(2.56, .014, .012, (0, .10, .242), "glow", .003)
    for i, x in enumerate((-1.08, -.55, 0, .54, 1.07)):
        if i in (1, 3): 
            for j in range(9): a = R.uniform(0, 360); r = R.uniform(.02, .12); leaf(K, (x + r * math.cos(a), .55, r * math.sin(a)), a * 57, 86 - R.uniform(0, 8), R.uniform(.55, .95), .036, "leaf2" if j % 3 == 0 else "leaf", .12, .35, 6, .005, R.uniform(-.6, .6))
        else: bush(K, R, x, 0, .55, 15, .46 if i == 2 else .40, w=.17)
    K.on("plant_big")                                                                   # a tall monstera-like plant in a glazed pot
    K.lathe([(0, 0), (.20, 0), (.24, .02), (.31, .36), (.32, .48), (.30, .50), (.275, .48), (.265, .42), (0, .42)], mat="stone", segs=44); K.lathe([(0, .42), (.268, .42), (.268, .435), (0, .445)], mat="soil", segs=32)
    for i in range(13):
        yaw = i * 137.5; h = .55 + i * .115; r = .24 + .22 * math.sin(PI * (i + 2) / 16); a = math.radians(yaw); p0 = (.03 * math.sin(a), .43, .03 * math.cos(a)); p1 = (r * .45 * math.sin(a), .43 + h * .62, r * .45 * math.cos(a)); p2 = (r * math.sin(a), .43 + h, r * math.cos(a)); K.tube(curve([p0, p1, p2], 8), .0085, "leaf2", 7); leaf(K, p2, yaw, 30, .50, .165, "leaf" if i % 3 else "leaf2", 1.25, .16, 8, .005)
    K.on("plant_tall"); K.lathe([(0, 0), (.22, 0), (.24, .02), (.24, .44), (.215, .44), (.215, .38), (0, .38)], mat="accent", segs=44); K.lathe([(0, .38), (.216, .38), (.216, .395), (0, .40)], mat="soil", segs=30)
    for i in range(17): a = i * 137.5; r = .03 + .008 * i; leaf(K, (r * math.sin(math.radians(a)), .38, r * math.cos(math.radians(a))), a, 88 - i * .8, 1.35 - .045 * i, .050, "leaf2" if i % 4 == 0 else "leaf", .10 + .012 * i, .35, 8, .006, (-1) ** i * .5)
    K.on("plant_small"); K.lathe([(0, 0), (.055, 0), (.065, .01), (.080, .13), (.072, .13), (.066, .11), (0, .11)], mat="white", segs=30); K.disc(.064, .008, (0, .112, 0), "soil"); bush(K, R, 0, 0, .112, 12, .19, w=.20)
    return K

@file
def racks():
    K = Kit(); X = [-.84, -.28, .28, .84]; Y = [.42, .72, 1.02, 1.32, 1.62, 1.92, 2.22]
    def shell(n):
        K.on(n)
        for s in (-1, 1): K.box(.05, 2.60, 1.26, (s * 1.195, 1.40, 0), "frame", .010); K.box(.05, 2.56, .05, (s * 1.145, 1.38, -.60), "metal", .008); [K.box(.012, .018, .90, (s * 1.224, .5 + i * .22, 0), "dark", .003) for i in range(9)]
        K.box(2.44, .08, 1.28, (0, 2.68, 0), "frame", .014); K.box(2.44, .14, 1.24, (0, .12, 0), "frame", .012); K.box(2.34, .05, 1.10, (0, .025, 0), "dark", .004); K.box(2.34, 2.46, .03, (0, 1.40, .61), "dark", .004)
        for i in (-1, 0, 1): K.disc(.17, .03, (i * .74, 2.735, .12), "dark", segs=32); K.ring(.17, .010, (i * .74, 2.75, .12), "metal", segs=32, rings=6)
        for s in (-1, 1): K.disc(.03, .05, (s * 1.05, .02, -.5), "rubber")
    shell("rack")
    for y in Y: K.box(2.28, .014, 1.12, (0, y - .143, .02), "metal", .003)
    for x in (-.56, 0, .56): K.box(.018, 2.16, .03, (x, 1.32, -.60), "frame", .004)
    K.box(2.44, .30, .16, (0, 2.90, -.52), "frame", .02); K.box(1.56, .29, .012, (-.3, 2.90, -.604), "visor", .004); [K.box(.012, .16, .006, (.62 + i * .030, 2.90, -.602), "dark", .001) for i in range(5)]
    shell("rackoff"); K.box(2.28, 2.20, 1.10, (0, 1.32, .04), "dark", .01)
    for y in Y:
        for x in X: K.box(.53, .268, .03, (x, y, -.525), "shell2", .008, seg=1); K.box(.030, .15, .022, (x + .205, y, -.548), "metal", 0); K.box(.30, .10, .004, (x - .06, y - .035, -.5415), "dark", 0)
    K.on("drive"); K.box(.50, .24, .98, (0, 0, .01), "metal", .012); K.box(.53, .268, .045, (0, 0, -.505), "shell2", .010); [K.box(.30, .010, .006, (-.06, -.075 + i * .024, -.5285), "dark", .001) for i in range(4)]; K.box(.32, .050, .008, (-.06, .062, -.5285), "visor", .002)
    K.tube(curve([(.195, -.085, -.525), (.195, -.085, -.565), (.195, .085, -.565), (.195, .085, -.525)], 14), .010, "accent", 10); [K.box(.012, .008, .90, (s * .252, 0, .02), "dark", .002) for s in (-1, 1)]
    [K.disc(.05, .006, (-.1 + i * .16, .1215, .1), "dark", segs=20) for i in range(2)]
    K.on("crate"); K.box(.40, .28, .40, (0, .14, 0), "wood", .010); K.box(.41, .05, .41, (0, .14, 0), "accent", .004); [K.box(.41, .286, .05, (0, .14, s * .14), "woodd", .004) for s in (-1, 1)]; K.box(.12, .09, .004, (.08, .19, -.2065), "paper", .001)
    K.on("carton"); K.box(1, .74, 1, (0, .37, 0), "card", .012); K.box(.14, .748, 1.012, (0, .374, 0), "paper", .003); K.box(.30, .20, .004, (.26, .46, -.5025), "white", .001)
    K.on("cart"); [K.prism([(a, -b) for a, b in rrect(.80, 1.4, .06, 4)], .03, (0, y, 0), "metal", "y", r=.006) for y in (.36, 1.02)]; [K.box(.80, .05, .014, (0, y + .035, s * .69), "metal", .004) for y in (.36, 1.02) for s in (-1, 1)]
    for x in (-.36, .36):
        for z in (-.64, .64): K.disc(.016, .92, (x, .60, z), "frame"); K.disc(.055, .035, (x, .058, z), "rubber", "x", 24); K.box(.012, .07, .05, (x + .024, .085, z), "metal", .003); K.box(.012, .07, .05, (x - .024, .085, z), "metal", .003); K.box(.06, .014, .06, (x, .125, z), "metal", .003)
    K.tube(curve([(-.36, 1.05, .69), (-.36, 1.22, .80), (.36, 1.22, .80), (.36, 1.05, .69)], 20), .016, "rubber", 12)
    K.on("toolbox"); K.box(1.0, .40, .46, (0, .21, 0), "paint", .025); K.box(1.02, .10, .48, (0, .45, 0), "paint", .02); K.tube(curve([(-.24, .49, 0), (-.22, .60, 0), (.22, .60, 0), (.24, .49, 0)], 20), .016, "metal", 12); [K.box(.07, .11, .02, (s * .32, .38, -.243), "metal", .006) for s in (-1, 1)]; [K.box(.06, .06, .06, (sx * .48, .03, sz * .21), "rubber", .012) for sx in (-1, 1) for sz in (-1, 1)]; K.box(.24, .07, .004, (0, .22, -.2315), "paper", .001)
    return K

@file
def stations():
    K = Kit()
    K.on("bay"); [K.box(.42, 2.70, 1.80, (s * 1.28, 1.35, 0), "shell2", .04) for s in (-1, 1)]; K.box(2.98, .50, 1.86, (0, 2.70, 0), "shell", .05); K.box(2.2, 2.44, .08, (0, 1.23, .86), "dark", .01); K.box(2.14, .05, 1.70, (0, .025, 0), "metal", .008)
    for s in (-1, 1):
        [K.box(.10, .008, .16, (s * 1.28 + (i % 2 - .5) * .14, .5 + (i // 2) * .1, -.905), "dark", .001) for i in range(8)]; K.box(.030, 2.0, .020, (s * 1.105, 1.2, -.905), "glow", .004); K.box(.16, .36, .06, (s * 1.29, 1.45, -.91), "visor" if s > 0 else "yellow", .012)
        for y in (.7, 1.25, 1.8): K.tube(curve([(s * 1.05, y, .3), (s * .86, y, .45), (s * .72, y - .05, .5)], 10), .035, "metal", 14); K.ball(.055, (s * .70, y - .055, .5), "accent", 18)
    K.disc(.62, .035, (0, .065, .05), "frame", segs=48); K.ring(.56, .014, (0, .084, .05), "glow", segs=56); K.box(1.9, .20, .05, (0, 2.62, -.935), "visor", .012); K.lathe([(0, 2.95), (.15, 2.95), (.15, 3.0), (.12, 3.02), (0, 3.02)], (.9, 0, -.55), "frame", segs=28)
    [K.cable([(1.0, 2.90, .5 + i * .12), (1.45, 2.95 - i * .1, .8 + i * .05), (1.56, 1.6, .85 + i * .04), (1.60, .04, .95 + i * .05)], .030, "rubber" if i else "accent", 24) for i in range(3)]
    K.on("baydoor")                                                                     # hangs from its top edge
    for i in range(12): K.box(2.10, .172, .035, (0, -.09 - i * .1755, 0), "metal" if i < 11 else "yellow", .010)
    K.on("dock"); [K.box(4.7, .13, .05, (0, .74, s * .40), "shell2", .010) for s in (-1, 1)]; [K.disc(.038, .74, (-2.25 + i * .25, .755, 0), "metal", "z", 18) for i in range(19)]
    for x in (-2.0, 0, 2.0): [(K.box(.07, .68, .07, (x, .34, s * .36), "frame", .008), K.box(.14, .02, .12, (x, .01, s * .36), "rubber", .005)) for s in (-1, 1)]; K.box(.05, .05, .70, (x, .22, 0), "frame", .006)
    K.box(4.5, .010, .008, (0, .74, -.427), "glow", .002)
    for x in (-1.0, 1.0): K.tube([(x, .75, -.44), (x, 1.24, -.44), (x, 1.33, -.40), (x, 1.37, -.31), (x, 1.37, .31), (x, 1.33, .40), (x, 1.24, .44), (x, .75, .44)], .028, "yellow", 12)
    K.on("console"); K.prism([(-.24, 0), (.24, 0), (.24, .92), (-.24, 1.08)], .52, (0, 0, 0), "shell2", "x", r=.02); K.box(.40, .014, .30, (0, 1.012, .0), "visor", .004, (-18.4, 0, 0)); K.box(.54, .06, .54, (0, .03, 0), "dark", .01); K.box(.40, .30, .02, (0, .45, -.245), "shell", .008)
    K.on("pushbutton"); K.lathe([(0, 0), (.062, 0), (.062, .014), (.050, .020), (0, .020)], mat="metal", segs=32); K.lathe([(0, .018), (.042, .018), (.042, .034), (.036, .040), (0, .042)], mat="accent", segs=32)
    K.on("shelf"); W, H = 2.6, 2.3; [K.box(.045, H, .38, (s * W / 2, H / 2, 0), "woodd", .006) for s in (-1, 1)]; K.box(W, H - .04, .018, (0, H / 2, .18), "woodd", .003); [K.box(W - .04, .036, .36, (0, y, 0), "wood", .005) for y in (.06, .60, 1.14, 1.68, 2.24)]; K.box(W + .07, .035, .41, (0, H + .015, 0), "woodd", .008); K.box(W - .2, .012, .010, (0, 2.215, -.15), "light", .002)
    K.on("book"); K.box(.030, .40, .27, (-.0, 0, .002), "paper", .003); K.raw([[(x, y, z) for y in np.linspace(-.208, .208, 3)] for x, z in ((-.034, .14), (-.035, -.10), (-.030, -.138), (0, -.148), (.030, -.138), (.035, -.10), (.034, .14))], .006, "accent"); [K.box(.060, .008, .006, (0, y, -.150), "brass", .002) for y in (-.13, .13)]
    K.on("board"); K.box(6.3, 2.85, .05, (0, 2.0, .02), "frame", .015); [K.box(6.36, .06, .09, (0, y, -.02), "metal", .015) for y in (.565, 3.435)]; [K.box(.06, 2.93, .09, (s * 3.15, 2.0, -.02), "metal", .015) for s in (-1, 1)]; K.box(2.2, .035, .13, (0, .54, -.09), "metal", .008); [K.disc(.013, .15, (-.6 + i * .24, .57, -.10), m, "x", 12) for i, m in enumerate(("accent", "glow", "yellow", "red"))]; K.box(.16, .05, .07, (.62, .585, -.10), "shell2", .01)
    K.on("tv"); K.prism(rrect(3.62, 2.10, .03, 4), .05, (0, 1.95, .02), "frame", "z", r=.012); K.box(2.4, 1.2, .07, (0, 1.95, .075), "shell2", .03); [K.box(.09, 1.7, .05, (s * .30, 1.05, .10), "metal", .012) for s in (-1, 1)]; K.box(1.0, .30, .10, (0, .72, .0), "frame", .02); [K.disc(.055, .02, (s * .34, .72, -.052), "dark", "z", 28) for s in (-1, 1)]
    K.box(1.9, .035, .09, (0, .20, .10), "metal", .01); [K.box(.09, .035, .80, (s * .75, .12, .08), "metal", .012) for s in (-1, 1)]; [K.disc(.045, .04, (s * .75, .045, z), "rubber", "x", 24) for s in (-1, 1) for z in (-.28, .44)]; [K.box(.05, .07, .05, (s * .75, .165, .10), "metal", .008) for s in (-1, 1)]
    K.on("bell"); K.lathe([(0, 0), (.27, 0), (.27, .03), (.16, .06), (.12, .12), (.10, .85), (.15, .95), (.24, .98), (.24, 1.01), (0, 1.01)], mat="shell2", segs=44); K.ring(.236, .010, (0, 1.012, 0), "brass", segs=44); K.lathe([(0, 1.0), (.12, 1.0), (.12, 1.02), (.10, 1.032), (0, 1.032)], mat="metal", segs=36); K.disc(.014, 1.15, (0, 1.55, .17), "brass"); K.lathe([(0, 2.10), (.08, 2.10), (.08, 2.13), (0, 2.13)], (0, 0, .17), "frame", segs=28)
    K.on("tank"); K.lathe([(0, 0), (.62, 0), (.64, .02), (.64, .10), (.56, .16), (0, .16)], mat="shell2", segs=52); K.lathe([(0, 3.0), (.56, 3.0), (.64, 3.05), (.64, 3.13), (.50, 3.19), (.16, 3.21), (.16, 3.30), (0, 3.30)], mat="shell2", segs=52); [K.ring(.555, .022, (0, y, 0), "metal", segs=52) for y in (.17, 1.08, 2.0, 2.99)]
    for i in range(4): a = TAU * (i + .5) / 4; K.disc(.022, 2.9, (.585 * math.cos(a), 1.58, .585 * math.sin(a)), "metal"); 
    K.tube([(.10, 3.26, .10), (.50, 3.30, .10), (.66, 3.24, .10), (.72, 3.08, .10), (.72, .30, .10), (.66, .14, .10), (.50, .08, .10)], .035, "copper", 14); K.disc(.09, .04, (0, .34, -.565), "white", "z", 32); K.ring(.09, .010, (0, .34, -.585), "metal", "z", 32); K.box(.006, .06, .006, (.012, .355, -.588), "red", .001, (0, 0, -35))
    return K

@file
def lab():
    K = Kit()
    K.on("scanbase"); K.lathe([(0, 0), (.24, 0), (.24, .03), (.17, .06), (.15, .15), (.09, .19), (.06, .30), (0, .30)], mat="shell2", segs=44); K.ring(.19, .008, (0, .055, 0), "glow", segs=44)
    K.on("scanhead"); K.lathe([(0, -.13), (.13, -.13), (.17, -.10), (.17, -.05), (.155, -.04), (.155, .04), (.17, .05), (.17, .10), (.13, .13), (0, .13)], mat="shell", segs=44); K.lathe([(.154, -.036), (.158, -.036), (.158, .036), (.154, .036), (.154, -.036)], mat="visor", segs=44); K.disc(.032, .014, (0, 0, -.160), "glow", "z", 24); K.disc(.06, .03, (0, .14, 0), "accent")
    K.on("scantable"); K.box(1.9, .02, .74, (0, .010, 0), "frame", .006)
    K.on("radio"); K.prism([(-.17, 0), (.17, 0), (.17, .30), (-.05, .30)], 1.5, (0, 0, 0), "shell2", "x", r=.012)
    A = math.degrees(math.atan2(.12, .30)); P = lambda u, v, off=0: (u, .15 + v * math.cos(math.radians(A)) + off * math.sin(math.radians(A)), -.11 + v * math.sin(math.radians(A)) - off * math.cos(math.radians(A)))
    for i in range(5): K.disc(.040, .030, P(-.62 + i * .13, -.05, .014), "metal", "z", 28, rot=(A, 0, 0)); K.box(.006, .030, .004, P(-.62 + i * .13, -.035, .031), "accent", .001, (A, 0, 0)); K.disc(.010, .010, P(-.62 + i * .13, .07, .004), "glow" if i % 2 else "yellow", "z", 14, rot=(A, 0, 0))
    K.box(.32, .20, .012, P(.26, 0, .004), "paper", .003, (A, 0, 0)); K.box(.35, .23, .008, P(.26, 0, .001), "metal", .003, (A, 0, 0)); [K.box(.05, .10, .018, P(.52 + i * .07, 0, .008), "key", .006, (A, 0, 0)) for i in range(3)]
    K.on("router"); K.box(.62, .20, .40, (0, .115, 0), "frame", .012); K.box(.62, .16, .38, (0, .30, .01), "shell2", .012); [K.box(.030, .024, .008, (-.25 + i * .045, .13, -.201), "dark", .002) for i in range(12)]; [K.box(.030, .024, .008, (-.25 + i * .045, .09, -.201), "dark", .002) for i in range(12)]; [K.cable([(-.25 + i * .09, .11, -.205), (-.25 + i * .085, .05, -.27), (-.22 + i * .03, .015, -.22 + .06 * (i % 2))], .006, ("accent", "glow", "yellow", "white")[i % 4], 12, 6) for i in range(6)]
    [K.disc(.006, .33, (x, .54, .15), "rubber") for x in (-.24, .24)]; [K.disc(.02, .03, (x, .38, .15), "frame") for x in (-.24, .24)]
    K.on("mastin"); H = 2.6; b, tp = .20, .05; leg = lambda i, y: ((b + (tp - b) * y / H) * math.cos(TAU * i / 3 + .5), y, (b + (tp - b) * y / H) * math.sin(TAU * i / 3 + .5)); [K.rod(leg(i, 0), leg(i, H), .014, "metal") for i in range(3)]
    for j in range(8): [K.rod(leg(i, j * H / 8), leg((i + 1) % 3, (j + 1) * H / 8), .006, "metal", 6) for i in range(3)]; [K.rod(leg(i, (j + 1) * H / 8), leg((i + 1) % 3, (j + 1) * H / 8), .006, "metal", 6) for i in range(3)]
    K.disc(.26, .02, (0, .010, 0), "frame", segs=36); K.disc(.012, .42, (0, H + .2, 0), "metal"); [K.rod((-r, H - .3 + i * .24, 0), (r, H - .3 + i * .24, 0), .007, "accent", 8) for i, r in enumerate((.42, .32, .22))]
    K.on("dishant"); K.raw([[(r * math.cos(a), r * r * .9, r * math.sin(a)) for a in np.linspace(0, TAU, 33)[:-1]] for r in np.linspace(.03, .34, 8)], .010, "white", closed=True); [K.rod((.30 * math.cos(a), .10, .30 * math.sin(a)), (0, .32, 0), .005, "metal", 8) for a in (0, TAU / 3, 2 * TAU / 3)]; K.disc(.03, .05, (0, .32, 0), "accent"); K.ball(.04, (0, -.03, 0), "metal", 18)
    K.on("dishfoot"); K.disc(.12, .02, (0, .010, 0), "metal", segs=32); K.disc(.022, .30, (0, .16, 0), "metal"); K.ball(.045, (0, .31, 0), "frame", 18)
    K.on("receiver"); K.lathe([(0, 0), (.17, 0), (.18, .01), (.18, .05), (.14, .07), (.095, .09), (.090, .055), (0, .055)], mat="brass", segs=44); K.ring(.135, .010, (0, .078, 0), "glow", segs=44)
    K.on("flange"); K.lathe([(.198, -.05), (.26, -.05), (.265, -.04), (.265, .04), (.26, .05), (.198, .05), (.198, -.05)], mat="brass", segs=44); [K.disc(.016, .018, (.235 * math.cos(a), s * .056, .235 * math.sin(a)), "metal", segs=6, b=0) for a in np.linspace(0, TAU, 9)[:-1] for s in (-1, 1)]
    K.on("mouth"); K.lathe([(.198, .10), (.23, .10), (.23, .04), (.27, -.06), (.31, -.12), (.31, -.14), (.285, -.14), (.24, -.05), (.198, .03), (.198, .10)], mat="brass", segs=48)
    K.on("pipe"); K.lathe([(.185, 0), (.20, 0), (.20, 1), (.185, 1), (.185, 0)], mat="brass", segs=44)
    K.on("elbow"); K.tube([(.36 - .36 * math.cos(t), .36 * math.sin(t), 0) for t in np.linspace(0, PI / 2, 15)], .20, "brass", 40)
    K.on("lampjar"); K.lathe([(0, 0), (.07, 0), (.075, .01), (.075, .03), (.06, .04), (0, .04)], mat="frame", segs=32); [K.disc(.004, .13, (.055 * math.cos(a), .10, .055 * math.sin(a)), "brass") for a in np.linspace(0, TAU, 5)[:-1]]; K.lathe([(0, .16), (.062, .16), (.055, .18), (.01, .19), (.01, .21), (0, .21)], mat="brass", segs=28)
    return K

@file
def building():
    K = Kit(); H = 6.2
    K.on("mullion"); K.prism([(-.06, -.05), (.06, -.05), (.06, .05), (.025, .05), (.025, .11), (-.025, .11), (-.025, .05), (-.06, .05)], H, (0, H / 2, 0), "frame", "y", r=.004); [K.box(.16, .05, .17, (0, y, .02), "metal", .008) for y in (.33, H - .32)]
    K.on("kick"); K.box(3.0, .30, .16, (0, .15, 0), "frame", .012); K.box(3.0, .02, .05, (0, .31, .03), "metal", .004); K.box(2.9, .012, .008, (0, .06, -.082), "glow", .002)
    K.on("header"); K.box(3.0, .26, .24, (0, 0, 0), "frame", .014); K.box(3.0, .03, .30, (0, .13, 0), "metal", .006); K.box(2.96, .025, .02, (0, -.10, -.122), "glow", .004)
    K.on("truss"); L = 4.0; [K.rod((-L / 2, .16, s * .12), (L / 2, .16, s * .12), .030, "frame", 10) for s in (-1, 1)]; K.rod((-L / 2, -.18, 0), (L / 2, -.18, 0), .036, "frame", 12)
    for i in range(5):
        x = -L / 2 + i * .8 + .4
        for s in (-1, 1): K.rod((x - .4, -.18, 0), (x, .16, s * .12), .014, "metal", 7); K.rod((x, .16, s * .12), (x + .4, -.18, 0), .014, "metal", 7)
        K.rod((x, .16, -.12), (x, .16, .12), .012, "metal", 7)
    K.on("rail"); L = 2.6; K.box(L, .07, .20, (0, .035, 0), "frame", .012); K.box(L - .06, .012, .15, (0, -.004, 0), "light", .003); [K.box(L, .035, .012, (0, .0, s * .094), "metal", .003) for s in (-1, 1)]; [K.disc(.0035, .8, (s * (L / 2 - .3), .47, 0), "metal", segs=8, b=0) for s in (-1, 1)]
    K.on("tray"); L = 2.5; [K.box(L, .10, .018, (0, .05, s * .25), "yellow", .004) for s in (-1, 1)]; [K.box(.03, .016, .50, (-L / 2 + .125 + i * .25, .012, 0), "yellow", .004) for i in range(10)]; [K.tube([(-L / 2, .035 + .012 * (i % 2), -.19 + i * .055), (0, .040 + .010 * ((i + 1) % 2), -.19 + i * .055 + .01), (L / 2, .035 + .012 * (i % 2), -.19 + i * .055)], .018, m, 8) for i, m in enumerate(("rubber", "accent", "rubber", "shell2", "rubber", "rubber", "glow", "rubber"))]
    [K.disc(.007, 2.4, (0, 1.25, s * .262), "metal", segs=10, b=0) for s in (-1, 1)]; K.box(.05, .03, .58, (0, -.015, 0), "metal", .005)
    K.on("door"); w, h = 1.56, 4.1; [K.box(.07, h, .05, (s * (w / 2 - .035), h / 2 + .02, 0), "metal", .010) for s in (-1, 1)]; [K.box(w, q, .05, (0, y, 0), "metal", .010) for y, q in ((.09, .18), (1.30, .05), (h, .08))]
    K.on("pull"); K.disc(.016, .9, (0, 1.35, -.075), "brass"); K.disc(.016, .9, (0, 1.35, .075), "brass"); [K.disc(.010, .15, (0, y, 0), "metal", "z") for y in (1.0, 1.7)]
    K.on("portal"); [K.box(.20, 4.36, .30, (s * 1.72, 2.18, 0), "shell2", .02) for s in (-1, 1)]; K.box(3.64, .20, .30, (0, 4.42, 0), "shell2", .02); [K.box(.016, 4.2, .02, (s * 1.62, 2.12, z), "glow", .004) for s in (-1, 1) for z in (-.14, .14)]; K.box(6.6, .10, .12, (0, 4.26, .16), "frame", .012); [K.box(.10, .22, .03, (1.72, 1.25, z), "visor", .008) for z in (-.16, .16)]
    K.on("sign"); K.box(2.3, .46, .05, (0, 0, 0), "frame", .012); [K.disc(.008, .30, (s * .9, .37, 0), "metal") for s in (-1, 1)]
    K.on("halfwall"); K.box(3.5, .95, .10, (0, .52, 0), "shell2", .012); K.box(3.5, .10, .16, (0, .05, 0), "frame", .012); K.box(3.5, .05, .16, (0, 1.01, 0), "metal", .012); [K.box(.07, 1.45, .13, (s * 1.715, .73, 0), "frame", .012) for s in (-1, 1)]; K.box(3.40, .04, .05, (0, 1.44, 0), "metal", .010); K.box(3.36, .38, .012, (0, 1.22, 0), "glass", .002); [K.box(1.05, .70, .012, ((i - 1) * 1.12, .54, s * .053), "shell", .005) for i in range(3) for s in (-1, 1)]
    K.on("halfend"); K.box(3.2, .95, .10, (0, .52, 0), "shell2", .012); K.box(3.2, .10, .16, (0, .05, 0), "frame", .012); K.box(3.2, .05, .16, (0, 1.01, 0), "metal", .012); [K.box(.07, 1.45, .13, (s * 1.565, .73, 0), "frame", .012) for s in (-1, 1)]; K.box(3.1, .04, .05, (0, 1.44, 0), "metal", .010); K.box(3.06, .38, .012, (0, 1.22, 0), "glass", .002); [K.box(.95, .70, .012, ((i - 1) * 1.02, .54, s * .053), "shell", .005) for i in range(3) for s in (-1, 1)]
    K.on("charger"); K.prism(rrect(1.5, 1.5, .16, 6), .05, (0, .025, 0), "frame", "y", r=.014); K.disc(.52, .012, (0, .052, 0), "shell2", segs=48); K.ring(.56, .012, (0, .052, 0), "glow", segs=56); K.box(.34, 1.25, .16, (0, .64, .84), "shell", .04); K.box(.20, .28, .012, (0, 1.05, .756), "visor", .004); K.box(.016, .60, .010, (0, .55, .757), "glow", .003); K.tube(curve([(.10, .86, .80), (.26, .84, .72), (.26, .42, .72), (.12, .30, .78)], 18), .016, "rubber", 10)
    K.on("lanepost"); K.lathe([(0, 0), (.13, 0), (.13, .02), (.03, .04), (.026, .90), (.04, .92), (.04, .98), (0, .99)], mat="metal", segs=28)
    return K

@file
def outside():
    K = Kit()
    K.on("ac"); K.box(3.2, 1.45, 2.2, (0, .80, 0), "shell2", .04); K.box(3.0, .10, 2.0, (0, .05, 0), "dark", .01); [K.box(.14, .06, 2.1, (s * 1.2, .03, 0), "metal", .008) for s in (-1, 1)]
    for s in (-1, 1): x = s * .78; K.lathe([(.60, 0), (.70, 0), (.70, .26), (.66, .30), (.62, .30), (.60, .26), (.60, 0)], (x, 1.50, 0), "frame", segs=44); [K.ring(r, .008, (x, 1.80, 0), "metal", segs=40, rings=6) for r in (.16, .32, .48)]; [K.rod((x - .64 * math.cos(a), 1.80, -.64 * math.sin(a)), (x + .64 * math.cos(a), 1.80, .64 * math.sin(a)), .008, "metal", 6) for a in (0, PI / 4, PI / 2, .75 * PI)]; K.disc(.60, .02, (x, 1.53, 0), "dark", segs=40)
    [K.box(2.7, .045, .05, (0, .28 + i * .085, z), "metal", .008, (28 * (1 if z < 0 else -1), 0, 0)) for i in range(13) for z in (-1.115, 1.115)]; K.box(.02, .8, .7, (1.61, .8, 0), "shell", .006); K.box(.03, .10, .05, (1.625, .85, -.25), "metal", .008); K.box(.012, .12, .18, (1.622, 1.06, .1), "yellow", .002)
    [K.tube([(-1.5 + i * .12, .5, .9), (-1.75 + i * .12 - .1, .5, .9 + i * .1), (-1.95, .42, .95 + i * .1), (-2.0, .22, .95 + i * .1), (-2.0, -.0, .95 + i * .1)], .055, "copper" if i else "metal", 14) for i in range(2)]
    K.on("fan"); K.disc(.10, .10, mat="metal", segs=24); [K.raw([[(math.cos(a) * r - math.sin(a) * v * .13, .045 * v + .0, math.sin(a) * r + math.cos(a) * v * .13) for v in (-1, 0, 1)] for r in (.09, .25, .42, .56)], .012, "shell") for a in np.linspace(0, TAU, 6)[:-1]]
    K.on("watertank"); [K.rod((x * 1.25, 0, z * 1.25), (x * 1.05, 2.3, z * 1.05), .075, "metal", 12) for x in (-1, 1) for z in (-1, 1)]; [K.rod((x * 1.22, .3, z * 1.22), (x * (1.06 if a else -1.06), 2.1, z * (-1.06 if a else 1.06)), .022, "metal", 7) for a in (0, 1) for x, z in ((1, 1), (-1, -1))]; K.lathe([(0, 2.28), (1.70, 2.28), (1.72, 2.36), (1.70, 5.30), (0, 5.30)], mat="wood", segs=56); [K.ring(1.715, .035, (0, y, 0), "metal", segs=56, rings=8) for y in (2.6, 3.2, 3.8, 4.4, 5.0)]
    K.lathe([(0, 5.28), (1.84, 5.28), (1.86, 5.33), (.12, 6.05), (.12, 6.18), (0, 6.2)], mat="shell2", segs=44); [K.rod((s * .20, .1, 1.95), (s * .20, 5.6, 1.86), .020, "metal", 8) for s in (-1, 1)]; [K.rod((-.20, .4 + i * .32, 1.945 - i * .0052), (.20, .4 + i * .32, 1.945 - i * .0052), .014, "metal", 7) for i in range(16)]; K.disc(.09, 2.4, (0, 1.2, 0), "copper")
    K.on("vent"); K.lathe([(0, 0), (.58, 0), (.58, .10), (.46, .14), (.44, 1.55), (0, 1.55)], mat="metal", segs=40); [K.lathe([(.40, y), (.62, y - .06), (.63, y - .05), (.42, y + .03), (.40, y)], mat="shell2", segs=40) for y in (1.62, 1.78, 1.94)]; K.lathe([(0, 2.02), (.66, 2.02), (.68, 2.05), (.30, 2.22), (0, 2.25)], mat="shell2", segs=40); [K.disc(.02, .5, (.36 * math.cos(a), 1.80, .36 * math.sin(a)), "frame") for a in np.linspace(0, TAU, 5)[:-1]]
    K.on("mast"); H = 9.; [K.rod((.28 * math.cos(a), 0, .28 * math.sin(a)), (.09 * math.cos(a), H, .09 * math.sin(a)), .030, "metal", 10) for a in (0, TAU / 3, 2 * TAU / 3)]
    for j in range(12):
        r0, r1 = .28 - .19 * j / 12, .28 - .19 * (j + 1) / 12
        for i in range(3): a, b = i * TAU / 3, (i + 1) * TAU / 3; K.rod((r0 * math.cos(a), j * H / 12, r0 * math.sin(a)), (r1 * math.cos(b), (j + 1) * H / 12, r1 * math.sin(b)), .012, "metal", 6)
    for y, a in ((6.3, 0), (6.3, 180), (7.8, 90), (7.8, 270)): t = math.radians(a); K.box(.26, 1.25, .12, (.42 * math.sin(t), y, .42 * math.cos(t)), "white", .03, (0, a, 0)); K.rod((0, y, 0), (.36 * math.sin(t), y, .36 * math.cos(t)), .022, "metal", 8)
    K.lathe([(0, 0), (.42, 0), (.50, .06), (.50, .10), (.36, .14), (0, .14)], (0, 4.7, .42), "white", "z", 36); K.disc(.05, .10, (0, 9.05, 0), "frame"); K.ball(.10, (0, 9.18, 0), "lampred", 18)
    K.on("parapet"); K.box(4.0, 1.0, .36, (0, .5, 0), "stone", .02); K.box(4.0, .10, .48, (0, 1.05, 0), "metal", .02); [K.box(1.86, .66, .03, (s * 1.0, .5, .185), "shell2", .01) for s in (-1, 1)]; [K.disc(.024, .55, (s * 1.2, 1.36, 0), "metal") for s in (-1, 1)]; K.rod((-2, 1.62, 0), (2, 1.62, 0), .028, "metal", 12); K.box(3.8, .02, .02, (0, .97, .245), "glow", .004)
    K.on("pipes"); L = 4.0; [K.tube([(-L / 2, y, z), (L / 2, y, z)], r, m, 18) for y, z, r, m in ((.50, 0, .20, "shell2"), (.98, .06, .14, "copper"), (1.30, -.06, .09, "red"))]; [K.lathe([(r, -.05), (r + .05, -.05), (r + .05, .05), (r, .05), (r, -.05)], (1.2, y, z), "metal", "x", 28) for y, z, r in ((.50, 0, .20), (.98, .06, .14))]; K.box(.10, 1.55, .10, (0, .775, .34), "frame", .01); K.box(.10, 1.55, .10, (0, .775, -.34), "frame", .01); [K.box(.08, .06, .74, (0, y, 0), "frame", .008) for y in (.26, .80, 1.17)]
    K.ring(.10, .014, (-1.1, .98, .34), "red", "z", 28); K.rod((-1.1, .98, .19), (-1.1, .98, .34), .016, "metal", 8); [K.rod((-1.1 - .1 * math.cos(a), .98 - .1 * math.sin(a), .34), (-1.1 + .1 * math.cos(a), .98 + .1 * math.sin(a), .34), .008, "red", 6) for a in (0, PI / 2)]
    # patrol drone, hover car, freight ship: nose toward +z
    K.on("pdrone"); K.pod(Body([(-.75, .24, .16, 3, 0, 0), (-.35, .62, .30, 3, 0, .02), (.15, .70, .32, 3, 0, .01), (.60, .42, .22, 2.6, 0, -.01), (.80, .14, .10, 2.2, 0, -.02)], "z"), "shell2", r=.05, n=36, rows=12); K.box(.10, .012, .8, (0, .185, -.05), "accent", .004); K.pod(Body([(.30, .30, .12, 2.4, 0, .11), (.62, .22, .08, 2.2, 0, .07)], "z"), "visor", r=.03, n=28, rows=5)
    for sx in (-1, 1):
        for sz in (-1, 1): c = (sx * .92, .06, sz * .62); K.tube(curve([(sx * .22, .02, sz * .26), (sx * .5, .06, sz * .42), c], 8), .045, "frame", 12); K.lathe([(.38, -.06), (.42, -.08), (.45, -.05), (.45, .05), (.42, .07), (.39, .05), (.38, -.06)], c, "shell", segs=44); K.ring(.45, .010, c, "accent", segs=44); K.disc(.06, .14, c, "metal"); [K.rod((c[0], .02, c[2]), (c[0] + .39 * math.cos(a), .02, c[2] + .39 * math.sin(a)), .012, "frame", 6) for a in (0, TAU / 3, 2 * TAU / 3)]
    K.ball(.17, (0, -.20, .18), "frame", 26); K.lathe([(0, .05), (.115, .05), (.125, .11), (.115, .135), (.10, .13), (.095, .10), (0, .10)], (0, -.20, .18), "metal", "z", 30, rot=(60, 0, 0)); K.disc(.05, .10, (0, -.09, .18), "metal")
    K.on("prop"); [K.raw([[(math.cos(a) * r - math.sin(a) * v * .035, .012 * v, math.sin(a) * r + math.cos(a) * v * .035) for v in (-1, 1)] for r in (.05, .2, .37)], .008, "dark") for a in (0, PI / 2, PI, 1.5 * PI)]
    K.on("car"); K.pod(Body([(-2.15, 1.30, .34, 4, 0, .52), (-1.7, 1.78, .62, 4, 0, .60), (-.6, 1.90, .66, 4, 0, .60), (.9, 1.88, .58, 4, 0, .57), (1.8, 1.66, .42, 3.6, 0, .52), (2.2, 1.20, .24, 3, 0, .48)], "z"), "hull", r=.10, n=40, rows=14); K.pod(Body([(-1.35, 1.10, .20, 3, 0, .96), (-.75, 1.46, .58, 3, 0, 1.02), (.10, 1.48, .62, 3, 0, 1.02), (.80, 1.36, .34, 3, 0, .94), (1.25, 1.10, .12, 3, 0, .84)], "z"), "visor", r=.10, n=36, rows=10)
    for s in (-1, 1): [K.lathe([(0, -.10), (.34, -.10), (.38, -.04), (.38, .08), (.32, .14), (.26, .14), (.24, .04), (0, .04)], (s * .92, .34, z), "frame", segs=30) for z in (-1.35, 1.25)]; [K.disc(.23, .02, (s * .92, .24, z), "glow", segs=26) for z in (-1.35, 1.25)]; K.box(.30, .07, .05, (s * .55, .56, 2.12), "light", .012); K.box(.42, .05, .05, (s * .46, .66, -2.10), "lampred", .01)
    K.box(1.2, .03, .36, (0, 1.02, -1.78), "hull", .01, (-8, 0, 0)); K.box(1.2, .012, .012, (0, .60, 2.2), "glow", .003)
    K.on("carlo"); K.pod(Body([(-2.15, 1.30, .34, 4, 0, .52), (-1.5, 1.80, .62, 4, 0, .60), (.9, 1.88, .58, 4, 0, .57), (2.2, 1.20, .24, 3, 0, .48)], "z"), "hull", r=.10, n=14, rows=4); K.pod(Body([(-1.35, 1.10, .20, 3, 0, .96), (-.3, 1.48, .62, 3, 0, 1.02), (1.25, 1.10, .12, 3, 0, .84)], "z"), "visor", r=.10, n=12, rows=3)
    for s in (-1, 1): [K.disc(.36, .26, (s * .92, .36, z), "frame", segs=12, b=0) for z in (-1.35, 1.25)]; [K.disc(.23, .02, (s * .92, .22, z), "glow", segs=10, b=0) for z in (-1.35, 1.25)]; K.box(.34, .09, .05, (s * .55, .56, 2.14), "light", 0); K.box(.46, .08, .05, (s * .46, .64, -2.14), "lampred", 0)
    K.on("ship"); K.pod(Body([(-9.5, 3.2, 1.6, 4, 0, .3), (-8, 4.8, 2.6, 4, 0, .2), (0, 5.4, 3.0, 4.5, 0, 0), (6, 4.6, 2.6, 4, 0, .1), (9, 2.6, 1.4, 3, 0, .3), (10.2, 1.0, .6, 2.4, 0, .5)], "z"), "hull", r=.3, n=44, rows=16); K.pod(Body([(3.2, 2.0, .9, 3.5, 0, 1.7), (4.6, 2.4, 1.3, 3.5, 0, 1.75), (6.0, 1.8, .7, 3, 0, 1.55)], "z"), "shell2", r=.2, n=36, rows=8); K.pod(Body([(4.7, 2.2, .4, 3, 0, 1.95), (6.05, 1.5, .3, 3, 0, 1.75)], "z"), "light", r=.08, n=30, rows=4)
    [K.box(2.0, 1.3, 2.6, (s * 1.06, 2.05, -5.6 + i * 2.75), ("accent", "shell2", "yellow", "white", "copper", "shell2")[i + 3 * (s > 0)], .04) for i in range(3) for s in (-1, 1)]
    for s in (-1, 1): K.pod(Body([(-9.8, 1.2, 1.2, 2, s * 3.1, -.3), (-8.5, 1.7, 1.7, 2, s * 3.1, -.3), (-4.5, 1.6, 1.6, 2, s * 3.1, -.3), (-3.2, 1.0, 1.0, 2, s * 3.1, -.3)], "z"), "shell2", r=.2, n=36, rows=8); K.disc(.50, .10, (s * 3.1, -.3, -9.85), "glow", "z", 30); K.box(1.2, .3, 2.2, (s * 2.6, -.2, -6.5), "frame", .08); K.box(.06, .22, 9, (s * 2.72, .5, 0), "light", .02); K.ball(.14, (s * 2.6, 0, 3.0), "lampred" if s < 0 else "glow", 14)
    [K.box(.5, .10, .5, (0, -1.52, -5 + i * 3.4), "light", .02) for i in range(4)]; K.disc(.06, 1.6, (0, 2.9, 4.4), "metal"); K.ball(.11, (0, 3.75, 4.4), "lampred", 14)
    return K

def shapes():                                                                 # plain base shapes the page stretches to size (OF.solid): walls, plinths, handles, lamps
    K = Kit(); K.on("u_box"); K.box(1, 1, 1, (0, 0, 0), "shell", .25, seg=2); K.on("u_hard"); K.box(1, 1, 1, (0, 0, 0), "shell", 0)
    K.on("u_cyl"); K.lathe([(0, -.5), (1, -.5), (1, .5), (0, .5)], mat="shell", segs=48, sm=30); K.on("u_rod"); K.lathe([(0, -.5), (1, -.5), (1, .5), (0, .5)], mat="shell", segs=12, sm=40)
    K.on("u_ball"); K.ball(1, (0, 0, 0), "shell", 36); K.on("u_ball_lo"); K.ball(1, (0, 0, 0), "shell", 10)
    K.on("u_ring"); K.ring(1, .1, (0, 0, 0), "shell", "z", 48, 8)
    K.on("u_beacon"); K.lathe([(0, 0), (.05, 0), (.05, .06), (.036, .092), (0, .10)], mat="shell", segs=24)
    K.on("u_bulb"); K.lathe([(.042, .06), (.045, .085), (.070, .120), (.100, .175), (.105, .225), (.085, .27), (.045, .295), (0, .30)], mat="shell", segs=28, sm=60)
    K.on("u_bulbcap"); K.lathe([(0, -.006), (.012, -.004), (.030, .004), (.042, .014), (.046, .024), (.042, .032), (.046, .042), (.042, .05), (.046, .06), (.044, .065)], mat="shell", segs=28, sm=60)
    K.on("u_cable"); K.lathe([(0, -.5)] + [(1, -.5 + i / 24) for i in range(25)] + [(0, .5)], mat="shell", segs=8, sm=60)
    K.on("u_flat"); K.lathe([(.9, 0), (1, 0), (1, .05), (.9, .05), (.9, 0)], mat="shell", segs=72, sm=30)
    return K
FILES["shapes"] = shapes

if __name__ == "__main__":
    import concurrent.futures as cf
    want = sys.argv[1:] or list(FILES); kits = {n: FILES[n]() for n in want}
    with cf.ThreadPoolExecutor(6) as ex: res = list(ex.map(lambda kv: kv[1].write("o_" + kv[0]), kits.items()))
    sys.exit(max(res))
