"""The city's street, water and roof models (Sculta). Real sizes in metres; vehicles and boats face +z. Drawn hundreds of times, so every part is lean.
    python city.py [vehicles green street roof water bridge]"""
import sys, random
from sk import *
MATS.update(cpaint=((.6, .2, .15), .3, .3), cglass=((.03, .04, .06), .2, .1), cdark=((.05, .05, .055), .2, .6), crim=((.6, .62, .65), 1, .3), chead=((1, .95, .8), 0, .5), ctail=((1, .1, .05), 0, .5), ctaxi=((1, .8, .3), 0, .5), cwin=((1, .75, .45), 0, .5), cwhite=((.8, .8, .78), 0, .5),
            csteel=((.35, .36, .38), .8, .5), clamp=((1, .8, .5), 0, .5), cbark=((.12, .09, .06), 0, .9), ccrown=((.12, .22, .07), 0, .9), cwood=((.33, .2, .11), 0, .8), cgrey=((.5, .5, .5), 0, .7), cstone=((.42, .38, .33), 0, .8), croad=((.05, .05, .055), 0, .9), csail=((.85, .82, .76), 0, .8), cnavy=((.05, .08, .16), 0, .5),
            cred=((.55, .08, .05), 0, .5), cgreen=((.05, .2, .1), 0, .6), sred=((1, .1, .05), 0, .5), samber=((1, .6, .1), 0, .5), sgreen=((.1, 1, .5), 0, .5))
MATS.update(bwall=((.55, .52, .46), 0, .8), btrim=((.68, .65, .58), 0, .7), bmetal=((.12, .13, .15), .6, .5), bbrick=((.42, .20, .13), 0, .9), bglow=((1, .8, .5), 0, .5), bglass=((.4, .5, .55), 0, .1), bawn=((.6, .2, .15), 0, .8), bstripe=((.85, .82, .75), 0, .8), bsign=((1, .8, .5), 0, .5), bscreen=((.3, .3, .5), 0, .4),
            gpave=((.45, .44, .41), 0, .9), gkerb=((.55, .53, .49), 0, .9), gwall=((.32, .30, .27), 0, .9), gdark=((.08, .08, .085), .3, .7))
_box = Kit.box
Kit.box = lambda s, w, h, d, at=(0, 0, 0), mat="shell", r=.01, rot=None, seg=1: _box(s, w, h, d, at, mat, r, rot, seg)  # one bevel step is plenty out here
FILES = {}
def model(f): FILES[f.__name__] = f; return f
S2 = (-1, 1)

def wheels(K, zs, x, r=.33, w=.20, n=14, lo=False):
    for s in S2:
        for z in zs:
            K.disc(r, w, (s * (x - w / 2 + .012), r, z), "cdark", "x", n, b=0 if lo else .025)
            if not lo: K.disc(r * .64, .03, (s * (x + .008), r, z), "crim", "x", 10, b=0); K.disc(r * .22, .04, (s * (x + .014), r, z), "cdark", "x", 8, b=0)

def sedan(K, taxi=False, lo=False):
    n, rw = (10, 3) if lo else (20, 7)
    K.pod(Body([(-2.24, 1.50, .44, 6, 0, .60), (-2.02, 1.76, .62, 6, 0, .57), (-1.2, 1.84, .70, 7, 0, .57), (.6, 1.84, .68, 7, 0, .56), (1.55, 1.82, .59, 7, 0, .525), (2.05, 1.72, .47, 6, 0, .49), (2.26, 1.46, .32, 4, 0, .46)], "z"), "cpaint", r=.07, n=n, rows=rw)
    K.pod(Body([(-1.72, 1.24, .12, 4, 0, .90), (-1.12, 1.42, .50, 4, 0, 1.08), (-.4, 1.46, .56, 4, 0, 1.10), (.12, 1.44, .52, 4, 0, 1.09), (1.05, 1.34, .10, 4, 0, .86)], "z"), "cglass", r=.05, n=12 if lo else 20, rows=4 if lo else 8)
    K.pod(Body([(-1.22, 1.14, .06, 4, 0, 1.345), (-.4, 1.22, .07, 4, 0, 1.375), (.22, 1.14, .06, 4, 0, 1.335)], "z"), "cpaint", r=.02, n=10 if lo else 16, rows=2 if lo else 4)
    wheels(K, (-1.36, 1.36), .93, lo=lo)
    for s in S2: K.box(.40, .13, .16, (s * .58, .585, 2.185), "chead", 0 if lo else .03, (0, s * 12, 0)); K.box(.46, .12, .10, (s * .54, .70, -2.215), "ctail", 0 if lo else .025, (0, s * -5, 0))
    if not lo:
        K.box(.86, .14, .04, (0, .44, 2.245), "cdark", .012); K.box(1.3, .10, .05, (0, .40, -2.225), "cdark", .012); K.box(.46, .10, .02, (0, .56, -2.245), "cwhite", .004)
        for s in S2:
            K.box(.17, .11, .10, (s * 1.0, .96, .72), "cpaint", .03); K.box(.02, .07, 3.0, (s * .905, .36, 0), "cdark", .006); [K.disc(.40, .02, (s * .906, .345, z), "cdark", "x", 18, b=0) for z in (-1.36, 1.36)]
            [K.box(.012, .02, .13, (s * .921, .76, z), "crim", .004) for z in (-.72, .20)]
            K.rod((s * .72, .87, .98), (s * .60, 1.34, .18), .030, "cpaint", 5); K.rod((s * .66, .92, -1.62), (s * .58, 1.34, -1.16), .045, "cpaint", 5); K.rod((s * .735, .88, -.36), (s * .645, 1.35, -.38), .028, "cpaint", 5)
    if taxi: K.box(.62, .16, .20, (0, 1.48, -.45), "ctaxi", .03)

@model
def vehicles():
    K = Kit(); K.on("c_car"); sedan(K); K.on("c_taxi"); sedan(K, True); 
    K.on("c_suv")
    K.pod(Body([(-2.22, 1.66, .56, 7, 0, .68), (-2.05, 1.84, .76, 7, 0, .67), (-1.0, 1.91, .82, 8, 0, .68), (.8, 1.91, .80, 8, 0, .67), (1.7, 1.88, .71, 7, 0, .645), (2.1, 1.78, .58, 6, 0, .61), (2.26, 1.56, .40, 5, 0, .58)], "z"), "cpaint", r=.07, n=20, rows=7)
    K.pod(Body([(-2.08, 1.40, .30, 5, 0, 1.16), (-1.75, 1.52, .62, 5, 0, 1.31), (-.4, 1.56, .68, 5, 0, 1.33), (.25, 1.52, .62, 5, 0, 1.31), (1.12, 1.42, .12, 5, 0, 1.06)], "z"), "cglass", r=.05, n=16, rows=6)
    K.pod(Body([(-1.95, 1.28, .07, 4, 0, 1.63), (-.6, 1.36, .08, 4, 0, 1.68), (.28, 1.26, .07, 4, 0, 1.615)], "z"), "cpaint", r=.02, n=16, rows=4); wheels(K, (-1.34, 1.38), .965, r=.38, w=.24)
    for s in S2:
        K.box(.40, .14, .16, (s * .62, .735, 2.19), "chead", .03, (0, s * 11, 0)); K.box(.18, .30, .14, (s * .74, .84, -2.17), "ctail", .03); K.box(.18, .13, .10, (s * 1.02, 1.16, .74), "cpaint", .03); [K.disc(.45, .02, (s * .942, .40, z), "cdark", "x", 18, b=0) for z in (-1.34, 1.38)]; K.box(.02, .10, 3.0, (s * .942, .44, 0), "cdark", .006)
        K.rod((s * .76, 1.07, 1.04), (s * .64, 1.62, .24), .032, "cpaint", 5); K.rod((s * .76, 1.02, -.42), (s * .70, 1.65, -.44), .032, "cpaint", 5); K.rod((s * .74, 1.02, -1.62), (s * .66, 1.63, -1.40), .055, "cpaint", 5); K.rod((s * .52, 1.75, -1.7), (s * .52, 1.75, .02), .018, "cdark", 5)
    K.box(.92, .20, .04, (0, .60, 2.245), "cdark", .012); K.box(1.4, .13, .05, (0, .48, -2.215), "cdark", .012); K.box(.46, .10, .02, (0, .74, -2.228), "cwhite", .004)
    K.on("c_van")
    K.pod(Body([(-2.72, 1.86, 1.96, 9, 0, 1.36), (-2.62, 1.96, 2.04, 9, 0, 1.37), (.70, 1.96, 2.04, 9, 0, 1.37), (1.05, 1.94, 1.94, 8, 0, 1.32)], "z"), "cpaint", r=.05, n=28, rows=5)
    K.pod(Body([(.92, 1.92, 1.90, 7, 0, 1.30), (1.30, 1.88, 1.66, 6, 0, 1.18), (1.95, 1.82, .92, 5, 0, .80), (2.55, 1.74, .62, 5, 0, .66), (2.74, 1.50, .42, 4, 0, .60)], "z"), "cpaint", r=.05, n=24, rows=9)
    K.pod(Body([(.98, 1.93, .98, 7, 0, 1.775), (1.30, 1.90, .80, 6, 0, 1.63), (1.62, 1.86, .52, 5, 0, 1.44), (1.95, 1.72, .10, 4, 0, 1.24)], "z"), "cglass", r=.02, n=20, rows=6); [K.rod((s * .80, 1.26, 1.92), (s * .80, 2.20, 1.02), .035, "cpaint", 5) for s in S2]; wheels(K, (-1.70, 1.75), .985, r=.36, w=.23)
    for s in S2:
        K.box(.03, .56, .62, (s * .965, 1.60, .62), "cglass", .01); K.box(.34, .18, .18, (s * .62, .735, 2.665), "chead", .03, (0, s * 11, 0)); K.box(.12, .46, .05, (s * .88, 1.10, -2.725), "ctail", .015)
        K.box(.16, .26, .10, (s * 1.08, 1.36, 1.36), "cdark", .03); [K.disc(.43, .02, (s * .978, .38, z), "cdark", "x", 18, b=0) for z in (-1.70, 1.75)]; K.box(.02, .10, 5.0, (s * .975, .40, -.1), "cdark", .006); K.box(.015, .03, 2.1, (s * .985, 1.50, -1.3), "cdark", .004)
        K.box(.62, .50, .03, (s * .42, 1.72, -2.735), "cglass", .02)
    K.box(1.0, .20, .04, (0, .56, 2.735), "cdark", .012); K.box(.02, 1.7, .02, (0, 1.36, -2.74), "cdark", .004); K.box(1.8, .14, .08, (0, .42, -2.74), "cdark", .02)
    K.on("c_bus"); L = 5.7
    K.pod(Body([(-L, 2.36, 2.62, 10, 0, 1.68), (-L + .15, 2.50, 2.74, 10, 0, 1.68), (L - .25, 2.50, 2.74, 10, 0, 1.68), (L, 2.34, 2.60, 9, 0, 1.68)], "z"), "cpaint", r=.08, n=28, rows=4); wheels(K, (-3.2, 3.4), 1.265, r=.48, w=.28)
    for s in S2:
        K.box(.03, 1.02, 10.7, (s * 1.248, 2.05, -.05), "cdark", .01); [K.box(.03, .88, 1.22, (s * 1.262, 2.05, -4.66 + i * 1.32), "cwin", .02) for i in range(8)]; K.box(.02, .10, 11, (s * 1.255, 1.02, 0), "cwhite", .004)
        [K.disc(.58, .02, (s * 1.250, .50, z), "cdark", "x", 18, b=0) for z in (-3.2, 3.4)]; K.box(.36, .18, .05, (s * .88, .80, L + .01), "chead", .02); K.box(.16, .40, .05, (s * 1.0, 1.0, -L - .005), "ctail", .02); K.tube(curve([(s * 1.0, 2.86, L - .1), (s * 1.28, 2.82, L + .24), (s * 1.34, 2.5, L + .28)], 5), .025, "cdark", 5); K.box(.10, .40, .16, (s * 1.34, 2.34, L + .28), "cdark", .03)
    K.box(2.14, 1.22, .05, (0, 1.92, L + .005), "cglass", .02); K.box(1.7, .26, .05, (0, 2.74, L - .002), "ctaxi", .02); K.box(1.9, .80, .05, (0, 2.10, -L - .005), "cglass", .02); K.box(1.7, .22, 2.6, (0, 3.12, -2.6), "cwhite", .06); K.box(1.3, .14, 1.4, (0, 3.10, 1.6), "cwhite", .05); K.box(2.2, .22, .06, (0, .48, L), "cdark", .02)
    return K

def crown(K, tips, r, segs, seed):
    random.seed(seed)
    for i, (x, y, z) in enumerate(tips): q = r * random.uniform(.80, 1.18); K.ball(q, (x, y, z), "ccrown", segs, (random.uniform(.92, 1.15), random.uniform(.70, .88), random.uniform(.92, 1.15)))
@model
def green():
    K = Kit()
    for nm, sd in (("c_tree1", 3), ("c_tree2", 8)):                                   # round street trees: trunk, forked branches, a crown of overlapping leaf clouds
        K.on(nm); random.seed(sd); tw = random.uniform(-.15, .15); K.tube(curve([(0, 0, 0), (tw, 1.4, .05), (-tw * .6, 2.7, -.06), (0, 3.6, 0)], 5), .13, "cbark", 7); K.lathe([(0, 0), (.26, 0), (.15, .35), (0, .35)], mat="cbark", segs=8); tips = []
        for i in range(6):
            a = i * TAU / 6 + sd; R = random.uniform(.90, 1.22); y = random.uniform(4.5, 5.5); e = (R * math.cos(a), y, R * math.sin(a)); K.tube(curve([(0, 2.6 + i * .15, 0), (e[0] * .45, 3.7 + i * .06, e[2] * .45), e], 3), .055, "cbark", 5); tips += [e]
        tips += [(math.cos(a) * .95, 6.35 + .25 * math.sin(3 * a), math.sin(a) * .95) for a in (sd, sd + 1.7, sd + 3.3, sd + 4.9)] + [(0, 7.15, .1), (0, 5.4, 0)] + [(math.cos(a) * 1.25, 5.35, math.sin(a) * 1.25) for a in (sd + .5, sd + 2.6, sd + 4.4)]
        crown(K, tips, .96, 9, sd)
    K.on("c_poplar"); K.tube([(0, 0, 0), (.02, 2.2, 0), (0, 5, 0)], .11, "cbark", 6); random.seed(4); crown(K, [(random.uniform(-.28, .28) + .42 * math.cos(i * 2.4) * (1 - i / 14), 2.3 + i * .52, random.uniform(-.2, .2) + .42 * math.sin(i * 2.4) * (1 - i / 14)) for i in range(12)], .80, 8, 5)
    K.on("c_treelo"); K.disc(.13, 3.8, (0, 1.9, 0), "cbark", segs=5, b=0); crown(K, [(math.cos(a) * 1.0, 5.0 + .3 * math.sin(2 * a), math.sin(a) * 1.0) for a in (0, 1.4, 2.8, 4.2, 5.4)] + [(.2, 6.6, .1), (-.4, 6.2, -.3)], 1.22, 6, 2)
    K.on("c_planter"); K.box(2.6, .55, 1.0, (0, .275, 0), "cstone", .05, seg=1); K.box(2.4, .02, .8, (0, .55, 0), "cbark", 0); crown(K, [(-.9 + i * .3, .72 + .1 * (i % 2), .16 * (-1) ** i) for i in range(7)], .34, 7, 6)
    return K
@model
def street():
    K = Kit()
    K.on("c_lamp"); K.lathe([(0, 0), (.20, 0), (.20, .10), (.13, .16), (.12, .95), (.085, 1.05), (.055, 7.4), (0, 7.4)], mat="csteel", segs=9); K.tube(curve([(0, 7.2, 0), (0, 7.75, -.12), (0, 8.0, -.62), (0, 8.02, -1.35)], 4), .045, "csteel", 6); K.pod(Body([(-2.02, .20, .06, 3, 0, 8.02), (-1.7, .34, .13, 3, 0, 8.05), (-1.25, .20, .12, 3, 0, 8.04)], "z"), "csteel", r=.03, n=10, rows=3); K.box(.26, .03, .54, (0, 7.985, -1.68), "clamp", .008, seg=1)
    K.lathe([(0, 0), (.15, 0), (.10, .32), (0, .32)], (0, 4.0, 0), "csteel", segs=8) if False else None; K.tube(curve([(0, 4.4, 0), (0, 4.62, .18), (0, 4.6, .52)], 3), .025, "csteel", 5); K.lathe([(0, 0), (.13, 0), (.15, .05), (.06, .26), (0, .26)], (0, 4.32, .52), "csteel", segs=8); K.disc(.11, .02, (0, 4.315, .52), "clamp", segs=8, b=0)
    K.on("c_signal"); K.lathe([(0, 0), (.17, 0), (.17, .08), (.085, .16), (.07, 5.9), (0, 5.9)], mat="csteel", segs=8); K.tube(curve([(0, 5.5, 0), (0, 5.85, .5), (0, 5.95, 6.0)], 4), .05, "csteel", 6)
    for z, y in ((2.9, 5.42), (5.8, 5.42), (-.26, 3.0)):                             # heads look along +x at the coming cars
        K.box(.24, .98, .34, (.06, y, z), "cdark", .03, seg=1); K.box(.03, 1.10, .46, (-.06, y, z), "cdark", .01, seg=1); [K.disc(.105, .03, (.19, y + dy, z), m, "x", 10, b=0) for dy, m in ((.30, "sred"), (0, "samber"), (-.30, "sgreen"))]; [K.raw([[(.18 + q * .17, y + dy + .125 * math.sin(a), z + .125 * math.cos(a)) for a in (.1, .9, 1.57, 2.24, 3.04)] for q in (0, 1)], .008, "cdark") for dy in (.30, 0, -.30)]
    K.on("c_bench"); [K.box(1.9, .045, .11, (0, .45, -.17 + i * .135), "cwood", .01, seg=1) for i in range(4)]; [K.box(1.9, .11, .04, (0, .62 + i * .15, .30 + i * .03), "cwood", .01, (-10, 0, 0), seg=1) for i in range(2)]
    for s in S2: K.box(.06, .43, .48, (s * .78, .215, .03), "cdark", .01, seg=1); K.box(.06, .46, .05, (s * .78, .66, .34), "cdark", .008, (-10, 0, 0), seg=1)
    K.on("c_beam"); K.prism([(-1.9, -14), (1.9, -14), (1.0, -2.2), (-1.0, -2.2)], .004, (0, .06, 0), "cdark", "y")          # the pool of light in front of a car
    K.on("c_bin"); K.lathe([(0, 0), (.24, 0), (.27, .75), (.29, .78), (.27, .92), (.16, .98), (0, .98)], mat="cgreen", segs=12); K.disc(.275, .05, (0, .80, 0), "cdark", segs=12, b=0)
    K.on("c_shelter"); K.box(4.6, .10, 1.7, (0, 2.62, 0), "cdark", .03, seg=1); K.box(4.4, .03, .20, (0, 2.555, -.2), "cwin", .006, seg=1); [K.box(.08, 2.58, .08, (s * 2.1, 1.29, z), "csteel", .01, seg=1) for s in S2 for z in (.70, -.55)]; K.box(4.1, 1.9, .03, (0, 1.40, .74), "cglass", .006, seg=1); K.box(.10, 1.9, 1.15, (2.1, 1.40, .08), "cdark", .02, seg=1); K.box(.02, 1.7, .98, (2.155, 1.40, .08), "cwin", .004, seg=1); K.box(.02, 1.7, .98, (2.045, 1.40, .08), "cwin", .004, seg=1); K.box(2.8, .06, .40, (-.4, .48, .45), "cwood", .012, seg=1); [K.box(.06, .46, .32, (x, .23, .45), "csteel", .01, seg=1) for x in (-1.5, .7)]
    K.on("c_kiosk"); K.lathe([(0, 0), (1.25, 0), (1.25, .25), (1.15, .30), (1.15, 2.45), (0, 2.45)], mat="cgreen", segs=8, sm=20); K.lathe([(0, 2.4), (1.65, 2.4), (1.70, 2.48), (1.05, 2.85), (.45, 3.05), (.12, 3.2), (.05, 3.5), (0, 3.5)], mat="cdark", segs=16); [K.box(.66, 1.0, .04, (1.075 * math.sin(a), 1.65, 1.075 * math.cos(a)), "cwin", .01, (0, math.degrees(a), 0), seg=1) for a in [math.radians(22.5 + 45 * i) for i in range(8)]]
    K.on("c_umbrella"); K.disc(.28, .06, (0, .03, 0), "cstone", segs=10, b=0); K.disc(.03, 2.4, (0, 1.2, 0), "cwood", segs=6, b=0); K.lathe([(0, 2.62), (.4, 2.52), (1.35, 2.12), (1.34, 2.06), (.4, 2.45), (0, 2.54)], mat="csail", segs=8, sm=20); K.disc(.38, .04, (0, .74, 0), "cwood", segs=12, b=0); [(K.box(.42, .05, .42, (.72 * math.cos(a), .45, .72 * math.sin(a)), "cwood", .01, (0, -math.degrees(a), 0), seg=1), K.box(.05, .42, .42, (.92 * math.cos(a), .68, .92 * math.sin(a)), "cwood", .01, (0, -math.degrees(a), 0), seg=1), K.disc(.16, .43, (.72 * math.cos(a), .215, .72 * math.sin(a)), "cdark", segs=6, b=0)) for a in (.6, 2.7, 4.8)]
    return K
@model
def roof():
    K = Kit()
    K.on("c_ac"); K.box(3.4, .16, 2.0, (0, .20, 0), "csteel", .02, seg=1); [K.box(.12, .14, 2.0, (x, .07, 0), "cdark", 0) for x in (-1.4, 1.4)]; K.box(3.3, 1.25, 1.9, (0, .90, 0), "cgrey", .05, seg=1); [K.box(3.0, .04, .05, (0, .46 + i * .13, s * .965), "cdark", .008, (s * 25, 0, 0), seg=1) for i in range(7) for s in S2]
    for x in (-.82, .82): K.lathe([(.60, 0), (.72, 0), (.70, .24), (.62, .24), (.60, 0)], (x, 1.52, 0), "csteel", segs=12); K.disc(.61, .04, (x, 1.56, 0), "cdark", segs=12, b=0); [K.box(1.16, .02, .16, (x, 1.66, 0), "cgrey", .005, (14, a, 0), seg=1) for a in (0, 60, 120)]; K.disc(.12, .12, (x, 1.68, 0), "csteel", segs=8, b=0)
    K.box(.9, .7, .7, (2.05, .55, .3), "cgrey", .03, seg=1); K.tube(curve([(2.3, .7, .3), (2.8, .7, .3), (3.0, .35, .3), (3.0, 0, .3)], 3), .16, "csteel", 8)
    K.on("c_tank"); [K.box(.16, 3.2, .16, (x * 1.15, 1.6, z * 1.15), "csteel", 0, (z * -3, 0, x * 3)) for x in S2 for z in S2]; [K.rod((s * 1.2, .5, q * 1.2), (-s * 1.08, 2.8, q * 1.08), .035, "csteel", 4) for s in S2 for q in S2]; [K.rod((q * 1.2, .5, s * 1.2), (q * 1.08, 2.8, -s * 1.08), .035, "csteel", 4) for s in S2 for q in S2]; K.box(2.9, .16, 2.9, (0, 3.22, 0), "csteel", .02, seg=1)
    K.lathe([(0, 3.3), (1.55, 3.3), (1.50, 6.3), (0, 6.3)], mat="cwood", segs=20); [K.ring(1.56 - .012 * i, .03, (0, 3.55 + i * .62, 0), "cdark", segs=20, rings=4) for i in range(5)]; K.lathe([(0, 6.25), (1.70, 6.25), (1.68, 6.34), (.12, 7.35), (0, 7.4)], mat="cdark", segs=20); K.rod((0, 3.2, 0), (0, 0, 0), .10, "csteel", 7)
    for s in S2: K.rod((1.62, .2, s * .18), (1.62, 6.3, s * .18), .022, "csteel", 4)
    [K.rod((1.62, .5 + i * .45, -.18), (1.62, .5 + i * .45, .18), .015, "csteel", 4) for i in range(13)]
    K.on("c_stair"); K.box(4.2, 2.7, 3.0, (0, 1.35, 0), "cgrey", .04, seg=1); K.box(4.6, .16, 3.4, (0, 2.78, 0), "cdark", .03, seg=1); K.box(.98, 2.1, .06, (-1.0, 1.07, 1.50), "cdark", .015, seg=1); K.box(1.4, .08, .9, (-1.0, 2.32, 1.9), "cdark", .02, seg=1); K.box(.44, .10, .16, (-1.0, 2.24, 1.56), "clamp", .02, seg=1); K.box(1.3, .8, .05, (1.1, 1.6, 1.50), "cwin", .012, seg=1); [K.box(.03, .8, .07, (1.1 + x, 1.6, 1.51), "cdark", .004, seg=1) for x in (-.22, .22)]
    K.on("c_aclo"); K.box(3.3, 1.45, 1.9, (0, .78, 0), "cgrey", 0); K.box(3.1, .9, 1.96, (0, .80, 0), "csteel", 0); [K.disc(.70, .22, (x, 1.62, 0), "cdark", segs=8, b=0) for x in (-.82, .82)]
    K.on("c_core"); K.box(8, 3.6, 6, (0, 1.8, 0), "cgrey", .06); K.box(8.3, .22, 6.3, (0, 3.68, 0), "csteel", .04); [K.box(3.0, 2.2, .06, (x, 1.9, s * 3.0), "cdark", .01) for x in (-1.9, 1.9) for s in S2]; [K.box(2.9, .07, .16, (x, .98 + i * .26, s * 3.05), "csteel", .01, (s * 28, 0, 0)) for x in (-1.9, 1.9) for i in range(8) for s in S2]
    [K.box(.06, 2.1, 1.0, (s * 4.0, 1.08, -1.2), "cdark", .012) for s in S2]; [K.box(.16, .12, .5, (s * 4.06, 2.36, -1.2), "clamp", .02) for s in S2]; K.box(2.4, .9, 1.8, (-1.9, 4.2, 0), "csteel", .05); [K.disc(.55, .22, (-1.9 + x, 4.72, 0), "cdark", segs=12, b=0) for x in (-.6, .6)]; K.disc(.5, 1.5, (2.0, 4.5, .9), "csteel", segs=12, b=.03); K.disc(.62, .10, (2.0, 5.3, .9), "cgrey", segs=12, b=0); K.disc(.32, 1.9, (2.0, 4.7, -1.1), "csteel", segs=10, b=.03)
    K.on("c_drum"); K.lathe([(0, 0), (10, 0), (10, 4.6), (10.3, 4.6), (10.3, 5), (0, 5)], mat="cgrey", segs=32, sm=20); [K.box(.12, 3.6, .5, (10.1 * math.cos(a), 2.4, 10.1 * math.sin(a)), "csteel", .02, (0, 90 - math.degrees(a), 0)) for a in [i * TAU / 48 for i in range(48)]]; K.box(6, 1.2, 4, (0, 5.6, 0), "csteel", .06); [K.disc(1.0, .3, (x, 6.3, 0), "cdark", segs=14, b=0) for x in (-1.6, 1.6)]
    K.on("c_vent"); K.lathe([(0, 0), (.42, 0), (.42, .08), (.26, .12), (.26, .70), (0, .70)], mat="csteel", segs=12); K.lathe([(0, .62), (.36, .62), (.44, .78), (.40, 1.0), (.22, 1.16), (0, 1.2)], mat="cgrey", segs=12); [K.box(.03, .30, .05, (.41 * math.cos(a), .85, .41 * math.sin(a)), "cdark", .005, (0, -math.degrees(a), 0), seg=1) for a in [i * TAU / 10 for i in range(10)]]
    K.on("c_dish"); K.lathe([(0, 0), (.5, 0), (.5, .1), (.12, .2), (.10, 1.5), (0, 1.5)], mat="csteel", segs=10); K.lathe([(0, 0), (.5, .05), (1.0, .22), (1.35, .46), (1.33, .50), (1.0, .27), (.5, .10), (0, .05)], (0, 1.9, .1), "cwhite", segs=20, rot=(48, 0, 0)); d = (0, math.cos(math.radians(48)), math.sin(math.radians(48))); f = (0, 1.9 + d[1] * 1.15, .1 + d[2] * 1.15); [K.rod((1.15 * math.cos(a), 1.9 + .36 * d[1] + 1.15 * math.sin(a) * -d[2], .1 + .36 * d[2] + 1.15 * math.sin(a) * d[1]), f, .02, "csteel", 4) for a in (.5, 2.6, 4.7)]; K.ball(.10, f, "cdark", 8); K.rod((0, 1.35, 0), (0, 1.93, .13), .10, "csteel", 6)
    K.on("c_mast"); H = 24                                                               # a lattice mast, tapering, with dishes, aerials and a lamp on top
    leg = lambda y, a: ((1.0 - .74 * y / H) * math.cos(a), y, (1.0 - .74 * y / H) * math.sin(a)); A = [PI / 2 + i * TAU / 3 for i in range(3)]
    [K.rod(leg(0, a), leg(H - 4, a), .055, "cred", 5) for a in A]
    for i in range(10):
        y0, y1 = i * 2.0, (i + 1) * 2.0
        for k in range(3): K.rod(leg(y0, A[k]), leg(y1, A[(k + 1) % 3]), .025, "cwhite" if i % 2 else "cred", 4); K.rod(leg(y1, A[k]), leg(y1, A[(k + 1) % 3]), .025, "cwhite" if i % 2 else "cred", 4)
    K.disc(.40, .08, (0, H - 4, 0), "csteel", segs=8, b=0); K.rod((0, H - 4, 0), (0, H, 0), .05, "cwhite", 6); [K.disc(.5, .26, (.62 * math.cos(a), y, .62 * math.sin(a)), "cwhite", "x", 12, b=.05, rot=(0, -math.degrees(a), 0)) for a, y in ((.4, 13.2), (2.5, 14.6), (4.4, 11.4))]
    K.on("c_deckchairs"); [(K.box(.6, .06, 1.3, (x, .30, 0), "csail", .02, seg=1), K.box(.6, .06, .66, (x, .50, -.86), "csail", .02, (38, 0, 0), seg=1), [K.box(.05, .28, .05, (x + s * .26, .14, z), "cwood", 0) for s in S2 for z in (-.5, .55)]) for x in (-1.8, -.6, .6, 1.8)]
    return K
@model
def water():
    K = Kit()
    K.on("c_ferry"); K.pod(Body([(-13, 5.2, 2.2, 7, 0, .9), (-12, 6.6, 2.6, 7, 0, .8), (4, 7.0, 2.6, 7, 0, .8), (9.5, 5.4, 2.6, 5, 0, .9), (12.4, 2.4, 2.4, 3, 0, 1.1), (13.8, .5, 1.6, 2.4, 0, 1.4)], "z"), "cnavy", r=.15, n=26, rows=12); K.pod(Body([(-12.6, 5.6, .35, 7, 0, 2.02), (4, 6.9, .35, 7, 0, 2.02), (9.5, 5.3, .35, 5, 0, 2.15), (12.6, 2.2, .35, 3, 0, 2.3)], "z"), "cwhite", r=.05, n=20, rows=8)
    K.pod(Body([(-11.4, 5.6, 2.4, 9, 0, 3.3), (4.6, 5.8, 2.4, 9, 0, 3.3), (7.4, 4.2, 2.3, 6, 0, 3.3)], "z"), "cwhite", r=.10, n=26, rows=5); K.box(6.3, .16, 17.6, (0, 4.55, -2.4), "cwhite", .04, seg=1); K.pod(Body([(-7.2, 4.8, 2.2, 9, 0, 5.7), (2.0, 4.9, 2.2, 9, 0, 5.7), (4.0, 3.8, 2.0, 6, 0, 5.6)], "z"), "cwhite", r=.10, n=24, rows=4); K.box(5.4, .14, 12.4, (0, 6.86, -2.0), "cwhite", .04, seg=1); K.pod(Body([(-.6, 3.0, 1.7, 8, 0, 7.7), (1.5, 3.1, 1.7, 8, 0, 7.7), (2.2, 2.6, 1.4, 6, 0, 7.7)], "z"), "cwhite", r=.08, n=20, rows=3); K.box(3.5, .12, 3.6, (0, 8.62, .8), "cred", .04, seg=1)
    for s in S2: [K.box(.05, 1.0, 1.35, (s * 2.90, 3.55, -10.4 + i * 1.75), "cwin", .02, seg=1) for i in range(9)]; [K.box(.05, .95, 1.25, (s * 2.44, 5.9, -6.3 + i * 1.65), "cwin", .02, seg=1) for i in range(5)]; K.box(.05, .7, 1.5, (s * 1.54, 7.9, .5), "cwin", .02, seg=1); K.rod((s * 3.05, 5.55, -11.0), (s * 3.05, 5.55, -7.3), .03, "csteel", 4); [K.rod((s * 3.05, 4.6, z), (s * 3.05, 5.55, z), .025, "csteel", 4) for z in (-11, -9.8, -8.5, -7.3)]
    K.rod((-3.05, 5.55, -11), (3.05, 5.55, -11), .03, "csteel", 4); K.box(2.3, .6, .05, (0, 7.95, 2.19), "cwin", .02, seg=1); K.lathe([(0, 0), (.85, 0), (.75, 2.2), (0, 2.2)], (0, 6.9, -4.2), "cred", segs=14); K.disc(.79, .45, (0, 8.75, -4.2), "cdark", segs=14, b=0); K.rod((0, 8.6, .6), (0, 11.8, .4), .06, "cwhite", 5); K.ball(.16, (0, 11.9, .4), "chead", 8); [K.box(.5, .5, 1.9, (s * 2.4, 7.3, -5.6), "cred", .15, seg=1) for s in S2]
    K.on("c_yacht"); K.pod(Body([(-5.2, 2.2, 1.0, 4, 0, .55), (-3, 3.1, 1.3, 3.4, 0, .45), (1, 3.2, 1.4, 3, 0, .45), (4.4, 1.6, 1.2, 2.6, 0, .65), (6.2, .25, .7, 2.2, 0, .95)], "z"), "cwhite", r=.08, n=20, rows=10); K.pod(Body([(-2.0, 1.7, .5, 4, 0, 1.30), (0, 1.9, .7, 4, 0, 1.35), (2.4, 1.0, .3, 3, 0, 1.25)], "z"), "cwood", r=.06, n=16, rows=5); [K.box(.03, .20, .52, (s * .945, 1.42, -.9 + i * .75), "cwin", .008, seg=1) for i in range(3) for s in S2]; K.rod((0, 1.0, .8), (0, 14.4, .55), .08, "cwhite", 6); K.rod((0, 2.3, .75), (0, 2.25, -4.6), .06, "cwhite", 5)
    K.raw([[(.28 * math.sin(PI * q) * (1 - t) ** .6, 2.45 + 11.4 * t, .62 - (5.0 * (1 - t) ** .9) * q) for q in (0, .25, .5, .75, 1)] for t in (0, .2, .4, .6, .8, .97)], .03, "csail"); K.raw([[(.45 * math.sin(PI * q) * (1 - t), 1.7 + 10.6 * t, .8 + (4.9 * (1 - t)) * q + .05) for q in (0, .3, .6, 1)] for t in (0, .25, .5, .75, .97)], .03, "csail"); K.ball(.14, (0, 14.5, .55), "chead", 8)
    K.on("c_cargo"); K.pod(Body([(-34, 10, 6.4, 7, 0, 1.6), (-32, 12, 7.0, 8, 0, 1.4), (20, 12.4, 7.0, 8, 0, 1.4), (29, 8, 7.4, 4, 0, 1.7), (35, 1.2, 6.0, 2.6, 0, 2.8)], "z"), "cnavy", r=.3, n=26, rows=12); K.pod(Body([(-34, 10.05, 1.4, 7, 0, -1.2), (20, 12.45, 1.4, 8, 0, -1.2), (28, 8, 1.4, 4, 0, -1.2)], "z"), "cred", r=.1, n=20, rows=6); random.seed(9)
    for i in range(8):
        for j in range(4):
            for k in range(random.randint(1, 3)): K.box(2.5, 2.5, 6.0, (-3.9 + j * 2.6, 6.2 + k * 2.55, -19 + i * 6.3), random.choice(("cred", "cnavy", "cgrey", "cgreen", "cwood", "cwhite")), .04, seg=1)
    K.box(10.5, 11, 6.5, (0, 10, -28), "cwhite", .15, seg=1); K.box(12.6, 2.6, 5.0, (0, 16.6, -28), "cwhite", .15, seg=1); K.box(12.0, 1.3, .1, (0, 16.9, -25.48), "cwin", .02, seg=1); [K.box(1.1, 1.0, .1, (-3.9 + i * 1.95, 7.4 + 2.6 * k, -24.73), "cwin", .02, seg=1) for i in range(5) for k in range(3)]; K.box(3, 4.5, 3, (0, 18, -31.5), "cred", .1, seg=1); K.rod((0, 17.8, -27), (0, 24, -27), .18, "cwhite", 5); K.ball(.4, (0, 24, -27), "chead", 8); K.rod((0, 4, 31), (0, 12, 31), .15, "cwhite", 5); K.ball(.35, (0, 12, 31), "chead", 8)
    return K
@model
def bridge():
    """Origin on the roadway at the middle of the bay; runs along z from -240 to 240, towers at -140 and 140. The road sits 13.5 m over the water."""
    K = Kit(); T = 140; top = 62
    K.on("c_tower")                                                                      # one tower, its own origin on the roadway
    for s in S2:
        for y0, y1, w, d in ((-15.5, 0, 3.4, 4.4), (0, 20, 3.0, 3.9), (20, 40, 2.7, 3.5), (40, 61, 2.4, 3.1)): c = .45; K.prism([(-w / 2 + c, -d / 2), (w / 2 - c, -d / 2), (w / 2, -d / 2 + c), (w / 2, d / 2 - c), (w / 2 - c, d / 2), (-w / 2 + c, d / 2), (-w / 2, d / 2 - c), (-w / 2, -d / 2 + c)], y1 - y0, (s * 11.2, (y0 + y1) / 2, 0), "cstone", "y"); K.box(w + .5, .7, d + .5, (s * 11.2, y1, 0), "cstone", .12, seg=1); [K.box(w * .34, y1 - y0 - 3, .16, (s * 11.2, (y0 + y1) / 2, q * d / 2), "cstone", .05, seg=1) for q in S2 if y0 >= 0]
        K.box(2.0, 1.6, 4.2, (s * 11.2, 62.0, 0), "cstone", .3, seg=1); K.ball(.55, (s * 11.2, 63.6, 0), "ctail", 10); K.box(5.6, 3.2, 8.6, (s * 11.2, -14.4, 0), "cstone", .5, seg=1)
    for y, h in ((20, 3.2), (40, 2.8), (59.5, 3.0)): K.box(20.4, h, 2.2, (0, y, 0), "cstone", .15, seg=1); K.box(18.6, .30, 2.6, (0, y + h / 2, 0), "cstone", .06, seg=1); K.box(18.6, .30, 2.6, (0, y - h / 2, 0), "cstone", .06, seg=1); [K.box(.5, h - .5, 2.44, (-7.5 + i * 2.5, y, 0), "cstone", .08, seg=1) for i in range(7)]
    for y in (20, 40): [K.box(.7, 4.2, 1.7, (s * 8.7, y - 3.0, 0), "cstone", .08, (0, 0, s * 45), seg=1) for s in S2]
    K.box(22, 2.4, 3.0, (0, -3.4, 0), "cstone", .15, seg=1)
    K.on("c_deck"); L = 20                                                               # one 20 m bay of the deck
    K.box(18.6, .5, L, (0, -.25, 0), "croad", 0)
    for s in S2:
        K.box(1.6, .22, L, (s * 8.4, .10, 0), "cstone", 0); K.box(.55, 1.6, L, (s * 9.35, -.55, 0), "csteel", 0); K.box(.35, .35, L, (s * 9.35, -3.3, 0), "csteel", 0); K.box(.14, .10, L, (s * 9.45, 1.35, 0), "csteel", 0); K.box(.06, .06, L, (s * 9.45, .85, 0), "csteel", 0)
        [K.box(.10, 1.1, .10, (s * 9.45, .78, -L / 2 + 1.25 + i * 2.5), "csteel", 0) for i in range(8)]
        for i in range(4): z = -L / 2 + i * 5; K.rod((s * 9.35, -1.3, z + .1), (s * 9.35, -3.2, z + 2.5), .13, "csteel", 4); K.rod((s * 9.35, -3.2, z + 2.5), (s * 9.35, -1.3, z + 4.9), .13, "csteel", 4)
        K.lathe([(0, 0), (.16, 0), (.10, .5), (.06, 6.6), (0, 6.6)], (s * 8.7, .2, 0), "csteel", segs=6); K.tube(curve([(s * 8.7, 6.7, 0), (s * 8.3, 7.2, 0), (s * 7.2, 7.25, 0)], 3), .05, "csteel", 5); K.box(.7, .10, .26, (s * 7.0, 7.18, 0), "clamp", .02, seg=1)
    for i in range(4): K.box(18.6, .7, .4, (0, -.85, -L / 2 + 2.5 + i * 5), "csteel", 0); K.box(18.6, .22, .22, (0, -3.3, -L / 2 + 2.5 + i * 5), "csteel", 0)
    K.on("c_cable")                                                                      # both main cables with their clamps and hangers
    yc = lambda z: 3 + (top - 3) * ((240 - abs(z)) / (240 - T)) ** 1.6 if abs(z) > T else 6 + (top - 6) * (z / T) ** 2
    for s in S2:
        for a, b in ((-240, -T), (-T, T), (T, 240)): n = round((b - a) / 10); P = [(s * 11.2, yc(a + (b - a) * i / n), a + (b - a) * i / n) for i in range(n + 1)]; K.tube(P, .42, "cstone", 7)
        for i in range(-23, 24):
            z = i * 10
            if abs(abs(z) - T) < 1: continue
            y = yc(z); K.rod((s * 11.2, y, z), (s * 9.7, -.4, z) if False else (s * 11.2, -.3, z), .09, "csteel", 4); K.disc(.52, .7, (s * 11.2, y, z), "cstone", "z", 7, b=0); K.box(2.2, .5, .5, (s * 10.4, -.45, z), "csteel", .05, seg=1)
    K.on("c_ramp"); N = 18; Z = [-66 + 66 * i / N for i in range(N + 1)]; e = lambda z: (lambda k: k * k * (3 - 2 * k) * 13.5 - 13.5)(min(1, max(0, (z + 69) / 68)))    # from street level up to the deck; z = 0 meets the deck
    strip = lambda lo, hi: [(-z, e(z) + hi) for z in Z] + [(-z, e(z) + lo) for z in reversed(Z)]
    K.prism(strip(-.7, 0), 18.6, (0, 0, 0), "croad", "x"); [K.prism(strip(-.4, .21), 1.6, (s * 8.4, 0, 0), "cstone", "x") for s in S2]; [K.prism(strip(-1.35, 1.05), .30, (s * 9.45, 0, 0), "cstone", "x") for s in S2]; K.prism([(-z, e(z) - .6) for z in Z if z > -58] + [(0, -17.5), (57, -17.5)], 18.2, (0, 0, 0), "cstone", "x")
    for i in range(7):                                                        # stone piers and recessed joints along the ramp's side walls
        z = -1.2 - 8.6 * i; h = e(z) - 1.5 + 17.5
        if h > 1: [(K.box(.24, h, 1.5, (s * 9.2, -17.5 + h / 2, z), "cstone", 0), K.box(.40, .5, 1.9, (s * 9.2, -17.5 + h - .2, z), "cgrey", 0)) for s in S2]
    [K.box(.5, 1.6, 40, (s * 9.25, -16.2, -20), "cgrey", 0) for s in S2]
    K.on("c_pier"); K.box(15, 1.6, 3.6, (0, -2.6, 0), "cstone", .2, seg=1); [K.lathe([(0, -17), (1.5, -17), (1.2, -3.2), (0, -3.2)], (s * 5.2, 0, 0), "cstone", segs=12) for s in S2]
    return K

@model
def far():
    """The same things for the distance: a handful of flat faces with the right outline and lights in the right places."""
    K = Kit(); hexa = lambda lo, hi, mat: K.raw([lo, hi], .01, mat) if False else None
    def side(pts, w, mat, taper=0, at=0): K.prism([(-z, y) for z, y in pts], w, (at, 0, 0), mat, "x")                       # an outline seen from the side (z forward, y up), w wide
    def tyres(zs, x, r): [K.disc(r, .24, (s * (x - .10), r, z), "cdark", "x", 8, b=0) for s in S2 for z in zs]
    for nm in ("c_car_lo", "c_taxi_lo"):
        K.on(nm); side([(-2.24, .30), (2.24, .28), (2.26, .58), (1.0, .86), (-1.75, .92), (-2.24, .80)], 1.80, "cpaint"); side([(-1.72, .90), (1.05, .86), (.18, 1.33), (-1.15, 1.33)], 1.40, "cglass"); K.box(1.24, .05, 1.35, (0, 1.36, -.48), "cpaint", 0); tyres((-1.36, 1.36), .92, .33)
        [(K.box(.40, .13, .06, (s * .58, .52, 2.26), "chead", 0), K.box(.46, .12, .06, (s * .54, .70, -2.25), "ctail", 0)) for s in S2]
        if nm == "c_taxi_lo": K.box(.62, .16, .20, (0, 1.46, -.45), "ctaxi", 0)
    K.on("c_suv_lo"); side([(-2.22, .30), (2.24, .30), (2.26, .78), (1.1, 1.06), (-2.05, 1.08), (-2.22, .98)], 1.88, "cpaint"); side([(-2.05, 1.06), (1.10, 1.05), (.28, 1.62), (-1.90, 1.62)], 1.50, "cglass"); K.box(1.36, .06, 2.2, (0, 1.66, -.82), "cpaint", 0); tyres((-1.34, 1.38), .96, .38); [(K.box(.40, .14, .06, (s * .62, .70, 2.26), "chead", 0), K.box(.18, .30, .06, (s * .78, .84, -2.23), "ctail", 0)) for s in S2]
    K.on("c_van_lo"); side([(-2.72, .36), (2.74, .36), (2.74, .80), (1.95, 1.20), (1.0, 2.26), (.7, 2.36), (-2.66, 2.36), (-2.72, 2.3)], 1.94, "cpaint"); K.prism([(-1.86, 1.30), (-1.94, 1.38), (-1.10, 2.28), (-1.02, 2.2)], 1.62, (0, 0, 0), "cglass", "x"); tyres((-1.70, 1.75), .98, .36); [(K.box(.34, .18, .06, (s * .62, .70, 2.75), "chead", 0), K.box(.12, .46, .06, (s * .86, 1.10, -2.73), "ctail", 0), K.box(.62, .50, .05, (s * .42, 1.72, -2.73), "cglass", 0)) for s in S2]
    K.on("c_bus_lo"); K.box(2.50, 2.70, 11.4, (0, 1.68, 0), "cpaint", .10); tyres((-3.2, 3.4), 1.26, .48); [(K.box(.03, .92, 10.4, (s * 1.25, 2.05, -.05), "cwin", 0), K.box(.36, .18, .05, (s * .88, .80, 5.71), "chead", 0), K.box(.16, .40, .05, (s * 1.0, 1.0, -5.71), "ctail", 0)) for s in S2]; K.box(2.14, 1.22, .05, (0, 1.92, 5.70), "cglass", 0); K.box(1.7, .22, 2.6, (0, 3.12, -2.6), "cwhite", 0)
    K.on("c_core_lo"); K.box(8, 3.6, 6, (0, 1.8, 0), "cgrey", 0); K.box(8.3, .22, 6.3, (0, 3.68, 0), "csteel", 0); [K.box(3.0, 2.2, .1, (x, 1.9, s * 3.0), "cdark", 0) for x in (-1.9, 1.9) for s in S2]; K.box(2.4, 1.1, 1.8, (-1.9, 4.3, 0), "csteel", 0); K.disc(.55, 1.5, (2.0, 4.5, .9), "csteel", segs=7, b=0)
    K.on("c_tank_lo"); [K.box(.16, 3.2, .16, (x * 1.15, 1.6, z * 1.15), "csteel", 0, (z * -3, 0, x * 3)) for x in S2 for z in S2]; K.lathe([(0, 3.2), (1.55, 3.2), (1.50, 6.3), (0, 6.3)], mat="cwood", segs=12); K.lathe([(0, 6.25), (1.70, 6.25), (0, 7.4)], mat="cdark", segs=12)
    K.on("c_vent_lo"); K.disc(.30, .8, (0, .4, 0), "csteel", segs=6, b=0); K.disc(.42, .4, (0, .95, 0), "cgrey", segs=6, b=0)
    K.on("c_stair_lo"); K.box(4.2, 2.7, 3.0, (0, 1.35, 0), "cgrey", 0); K.box(4.6, .16, 3.4, (0, 2.78, 0), "cdark", 0); K.box(.98, 2.1, .06, (-1.0, 1.07, 1.50), "cdark", 0); K.box(1.3, .8, .06, (1.1, 1.6, 1.50), "cwin", 0)
    K.on("c_lamp_lo"); K.lathe([(0, 0), (.16, 0), (.055, 7.9), (0, 7.9)], mat="csteel", segs=5); K.rod((0, 7.85, 0), (0, 8.05, -1.4), .045, "csteel", 4); K.box(.34, .10, .70, (0, 8.06, -1.68), "csteel", 0); K.box(.28, .04, .56, (0, 7.99, -1.68), "clamp", 0)
    K.on("c_signal_lo"); K.lathe([(0, 0), (.12, 0), (.07, 5.9), (0, 5.9)], mat="csteel", segs=5); K.rod((0, 5.8, 0), (0, 5.95, 6.0), .05, "csteel", 4)
    for z, y in ((2.9, 5.42), (5.8, 5.42), (-.26, 3.0)): K.box(.24, 1.02, .38, (.04, y, z), "cdark", 0); [K.box(.03, .19, .19, (.17, y + dy, z), m, 0) for dy, m in ((.30, "sred"), (0, "samber"), (-.30, "sgreen"))]
    K.on("c_bench_lo"); K.box(1.9, .05, .50, (0, .45, .03), "cwood", 0); K.box(1.9, .30, .05, (0, .70, .32), "cwood", 0); [K.box(.06, .43, .48, (s * .78, .215, .03), "cdark", 0) for s in S2]
    K.on("c_kiosk_lo"); K.disc(1.2, 2.45, (0, 1.22, 0), "cgreen", segs=8, b=0); K.disc(1.23, 1.0, (0, 1.65, 0), "cwin", segs=8, b=0); K.lathe([(0, 2.4), (1.65, 2.4), (.12, 3.2), (0, 3.4)], mat="cdark", segs=8)
    K.on("c_mast_lo"); K.lathe([(0, 0), (.55, 0), (.16, 20), (0, 20)], mat="cred", segs=4); K.rod((0, 20, 0), (0, 24, 0), .06, "cwhite", 4); [K.disc(.5, .26, (.5 * math.cos(a), y, .5 * math.sin(a)), "cwhite", "x", 8, b=0, rot=(0, -math.degrees(a), 0)) for a, y in ((.4, 13.2), (2.5, 14.6), (4.4, 11.4))]
    K.on("c_drum_lo"); K.lathe([(0, 0), (10, 0), (10, 4.6), (10.3, 4.6), (10.3, 5), (0, 5)], mat="cgrey", segs=28, sm=20); K.box(6, 1.2, 4, (0, 5.6, 0), "csteel", 0)
    return K

# ---- buildings: every part has its outside toward +z and lines up with the window grid in city.js. Piers are 1 m tall and stretched upward, bands 1 m long and stretched
# sideways, so their profile never changes shape. PIER = (width, depth, centre offset), BAND = (low, high, depth) in metres from a floor line
PIER = [(.13, .20, 0), (1.36, .34, 0), (.09, .26, 0), (.62, .20, 0), (.30, .44, .156), (1.30, .24, 0)]
BAND = [(-.05, .60, .09), (-.72, .94, .18), (-.36, 1.31, .20), (-.56, .26, .14), (-.14, .18, .16), (-.73, .80, .13)]
def blocks():
    K = Kit()
    K.on("b_block"); K.box(1, 1, 1, (0, .5, 0), "bwall", 0)
    K.on("b_drum"); K.lathe([(0, 0), (.5, 0), (.5, 1), (0, 1)], mat="bwall", segs=48, sm=30)
    K.on("b_plate"); K.box(1, 1, 1, (0, -.5, 0), "bwall", 0)
    K.on("b_dome"); K.ball(1, (0, 0, 0), "bwall", 48)
    for k, (w, d, o) in enumerate(PIER):
        K.on(f"b_pier{k}"); h = w / 2; B = -.05
        if k == 0: K.box(w, 1, .10 - B, (0, .5, (.10 + B) / 2), "bmetal", 0); K.box(w * .45, 1, d - .08, (0, .5, (d + .08) / 2), "btrim", 0)
        elif k == 1: K.box(w, 1, d - .10 - B, (0, .5, (d - .10 + B) / 2), "bwall", 0); [K.box(.30, 1, .12, (s * (h - .17), .5, d - .06), "btrim", 0) for s in (-1, 1)]
        elif k == 4: K.box(w, 1, .16 - B, (0, .5, (.16 + B) / 2), "bmetal", 0); K.box(.10, 1, d - .14, (0, .5, (d + .14) / 2), "btrim", 0)
        elif k == 5: K.box(w, 1, d - B, (0, .5, (d + B) / 2), "bbrick", 0)
        else: K.box(w, 1, d - B, (0, .5, (d + B) / 2), "bwall" if k == 3 else "bmetal", 0)
    for k, (a, b, d) in enumerate(BAND):
        K.on(f"b_band{k}"); B = -.05; bar = lambda y0, y1, z, m: K.box(1, y1 - y0, z - B, (0, (y0 + y1) / 2, (z + B) / 2), m, 0)
        if k in (1, 5): bar(a + .16, b - .12, d, "bwall" if k == 1 else "bbrick"); bar(b - .12, b, d + .12, "btrim"); bar(a, a + .16, d + .06, "btrim")
        elif k == 2: bar(a, b - .09, d, "bwall"); bar(b - .09, b, d + .10, "btrim")
        elif k == 3: bar(a, -.10, d - .05, "bwall"); bar(-.10, .14, d + .16, "btrim"); bar(.14, b, d - .05, "bwall")
        else: bar(a, b, d, "bmetal" if k == 4 else "btrim")
        K.on(f"b_ring{k}"); f = lambda y0, y1, z, m: K.lathe([(9.9, y0), (10 + z, y0), (10 + z, y1), (9.9, y1), (9.9, y0)], mat=m, segs=48, sm=30)
        f(a, b - .10, d, {1: "bwall", 2: "bwall", 3: "bwall", 5: "bbrick", 4: "bmetal"}.get(k, "btrim")); f(b - .10, b, d + .10, "btrim")
    K.on("b_cap0"); K.box(1, 1.10, .34, (0, .15, .06), "bmetal", 0); K.box(1, .07, .46, (0, .735, .06), "btrim", 0)           # plain coping
    K.on("b_cap1"); K.box(1, 1.0, .40, (0, .05, .04), "bwall", 0); [K.box(1, h, d + .16, (0, y, d / 2 - .08), "btrim", 0) for y, h, d in ((-.36, .14, .42), (.36, .12, .50), (.48, .12, .62), (.61, .14, .74))]   # stepped cornice
    K.on("b_glow"); K.box(1, .50, .20, (0, -.50, .05), "bglow", 0); K.box(1, .12, .40, (0, -.19, .10), "bmetal", 0); K.box(1, .12, .40, (0, -.81, .10), "bmetal", 0); K.box(1, .75, .34, (0, .24, .06), "bmetal", 0)
    K.on("b_course"); K.box(1, .34, .46, (0, 5.40, .18), "btrim", 0); K.box(1, .14, .56, (0, 5.62, .20), "btrim", 0)
    K.on("b_fill"); K.box(1, 5.3, .36, (0, 2.65, .12), "bwall", 0); K.box(1, .5, .46, (0, .25, .14), "btrim", 0)
    K.on("b_balcony"); K.box(3.0, .16, 1.0, (0, .02, .60), "btrim", .02, seg=1); K.box(2.96, .05, .05, (0, 1.10, 1.05), "bmetal", 0); [K.box(.05, .05, .92, (s * 1.455, 1.10, .59), "bmetal", 0) for s in (-1, 1)]
    K.box(2.90, .86, .02, (0, .60, 1.05), "bglass", 0); [K.box(.02, .86, .88, (s * 1.455, .60, .59), "bglass", 0) for s in (-1, 1)]; [K.box(.045, 1.0, .045, (x, .59, 1.05), "bmetal", 0) for x in (-1.455, 0, 1.455)]
    def shop(n):
        K.on(n); [K.box(.60, 5.3, .40, (s * 2.90, 2.65, .14), "bwall", 0) for s in (-1, 1)]; [K.box(.70, .55, .50, (s * 2.85, .275, .17), "btrim", 0) for s in (-1, 1)]; [K.box(.70, .20, .50, (s * 2.85, 5.05, .17), "btrim", 0) for s in (-1, 1)]
        K.box(5.2, .40, .26, (0, .20, .08), "bwall", 0); K.box(5.2, .46, .24, (0, 3.90, .07), "bmetal", 0); K.box(5.2, .60, .20, (0, 4.98, .05), "bwall", 0); K.box(5.2, .10, .30, (0, 4.73, .10), "btrim", 0)
        K.box(4.2, .52, .16, (0, 4.42, .16), "bsign", .03, seg=1); K.box(4.36, .64, .10, (0, 4.42, .11), "bmetal", .02, seg=1)
        [K.box(.07, 3.27, .12, (x, 2.035, .06), "bmetal", 0) for x in (-1.45, -.55, .55, 1.45)]; K.box(5.2, .06, .12, (0, 2.95, .06), "bmetal", 0)
        for s in (-1, 1): K.box(.46, 2.5, .05, (s * .27, 1.65, .10), "bglass", 0); K.box(.03, .9, .05, (s * .06, 1.55, .16), "btrim", 0)
        K.box(1.3, .42, .30, (0, .21, .12), "btrim", 0)
    shop("b_shop0"); [K.prism([(.18, 3.66), (.18, 3.60), (1.08, 2.98), (1.12, 2.98), (1.12, 3.04)][::1], .62, (x, 0, 0), m, "x") for x, m in zip([-2.17 + .62 * i for i in range(8)], ["bawn", "bstripe"] * 4)]
    shop("b_shop1"); K.box(5.0, .10, 1.10, (0, 3.68, .70), "bmetal", .01, seg=1); K.box(4.7, .03, .16, (0, 3.62, .85), "bglow", 0); [K.rod((s * 2.2, 4.75, .22), (s * 2.2, 3.72, 1.15), .025, "bmetal", 6) for s in (-1, 1)]
    shop("b_shop2"); K.box(.06, .06, .80, (2.62, 4.30, .72), "bmetal", 0); K.disc(.36, .10, (2.62, 3.90, .86), "bsign", "x", 14, b=0); [K.box(.09, .16, .30, (x, 3.98, .34), "bmetal", 0) for x in (-1.7, 0, 1.7)]; [K.box(.12, .08, .12, (x, 3.87, .46), "bglow", 0) for x in (-1.7, 0, 1.7)]
    K.on("b_shop_lo"); [K.box(.64, 5.3, .44, (s * 2.88, 2.65, .14), "bwall", 0) for s in (-1, 1)]; K.box(5.2, .42, .26, (0, .21, .08), "btrim", 0); K.box(5.2, 1.5, .22, (0, 4.42, .07), "bmetal", 0); K.box(4.2, .52, .16, (0, 4.42, .18), "bsign", 0); K.box(1.2, 2.9, .08, (0, 1.85, .05), "bglass", 0)
    K.on("b_door"); K.box(4.6, .24, 2.0, (0, 3.70, 1.1), "bmetal", .03, seg=1); K.box(4.2, .03, 1.6, (0, 3.57, 1.1), "bglow", 0); [K.lathe([(0, 0), (.16, 0), (.13, .12), (.11, .2), (.11, 3.58), (0, 3.58)], (s * 2.0, 0, 1.85), "btrim", segs=8) for s in (-1, 1)]; [K.box(.3, 3.6, .3, (s * 2.0, 1.8, .12), "btrim", 0) for s in (-1, 1)]
    K.on("b_screen"); K.box(1.0, 2.0, .05, (0, 0, .075), "bscreen", 0); [K.box(.04, 2.08, .11, (s * .52, 0, .055), "bmetal", 0) for s in (-1, 1)]; [K.box(1.08, .04, .11, (0, s * 1.02, .055), "bmetal", 0) for s in (-1, 1)]
    K.on("b_bulb"); K.ball(1, (0, 0, 0), "bglow", 10)
    return K
# ---- the ground: pavements with real kerbs, the quay, and what is let into the street
def ground():
    K = Kit(); r = 3.0
    def plate(n, w, d, round_=(1, 1, 1, 1)):
        def loop(g):
            p = []
            for (sx, sz, a), q in zip(((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)), round_):
                R = r - g if q else .02
                for i in range(7 if q else 1): t = math.radians(a + (15 * i if q else 45)); p.append((sx * (w / 2 - g - R) + R * math.cos(t), sz * (d / 2 - g - R) + R * math.sin(t)))
            return p
        K.on(n); K.prism([(x, -z) for x, z in loop(.32)][::-1], .5, (0, -.25, 0), "gpave", "y"); K.prism([(x, -z) for x, z in loop(0)][::-1], .5, (0, -.256, 0), "gkerb", "y", holes=[[(x, -z) for x, z in loop(.32)][::-1]], r=.03)
    plate("g_ss", 49.6, 49.6); plate("g_ls", 113.6, 49.6); plate("g_sl", 49.6, 113.6); plate("g_ll", 113.6, 113.6); plate("g_sq", 49.6, 28.8, (0, 0, 1, 1)); plate("g_lq", 113.6, 28.8, (0, 0, 1, 1))
    K.on("g_quay"); K.box(8, 4.2, .5, (0, -2.15, .20), "gwall", 0); K.box(8, .34, .95, (0, -.15, .05), "gkerb", .03, seg=1); [K.box(.10, 4.0, .06, (x, -2.2, .47), "gdark", 0) for x in (-4, 0)]; [K.box(.34, 2.2, .26, (x, -1.6, .58), "cbark", .03, seg=1) for x in (-2, 2)]
    K.on("g_rail"); [K.box(.07, 1.06, .07, (x, .53, 0), "csteel", .01, seg=1) for x in (-3, -1, 1, 3)]; K.box(8, .06, .10, (0, 1.08, 0), "cwood", .015, seg=1); [K.box(8, .02, .02, (0, y, 0), "csteel", 0) for y in (.25, .45, .65, .85)]
    K.on("g_bollard"); K.lathe([(0, 0), (.24, 0), (.24, .05), (.15, .10), (.13, .40), (.22, .48), (.22, .54), (.12, .60), (0, .61)], mat="cdark", segs=18)
    K.on("g_ladder"); [K.box(.05, 4.1, .05, (s * .22, -1.95, .62), "csteel", 0) for s in (-1, 1)]; [K.box(.44, .035, .035, (0, -.3 - .32 * i, .62), "csteel", 0) for i in range(11)]
    K.on("g_manhole"); K.disc(.36, .03, (0, .012, 0), "gdark", segs=24, b=.004); K.ring(.38, .018, (0, .012, 0), "csteel", segs=24, rings=6); [K.box(.5, .012, .03, (0, .030, z), "csteel", 0) for z in (-.16, -.08, 0, .08, .16)]
    K.on("g_drain"); K.box(.80, .03, .40, (0, .005, 0), "gdark", 0); [K.box(.04, .02, .36, (-.34 + .085 * i, .024, 0), "csteel", 0) for i in range(9)]
    K.on("g_grate"); K.prism([(-.8, -.8), (.8, -.8), (.8, .8), (-.8, .8)], .03, (0, .010, 0), "gdark", "y", holes=[[(.34 * math.cos(-TAU * i / 12), .34 * math.sin(-TAU * i / 12)) for i in range(12)]]); [K.box(.03, .014, 1.56, (x, .030, 0), "csteel", 0) for x in (-.70, -.58, -.46, .46, .58, .70)]
    K.on("g_hydrant"); K.lathe([(0, 0), (.17, 0), (.17, .05), (.11, .07), (.11, .52), (.14, .54), (.14, .58), (.09, .68), (.03, .72), (0, .72)], mat="cred", segs=16); K.disc(.055, .34, (0, .42, 0), "cwhite", "x", 12); K.disc(.07, .10, (0, .40, .13), "cwhite", "z", 12)
    K.on("g_meter"); K.disc(.035, 1.15, (0, .575, 0), "csteel", segs=10); K.box(.17, .34, .12, (0, 1.30, 0), "cdark", .03); K.box(.11, .09, .01, (0, 1.36, .064), "cwin", 0)
    K.on("g_step"); [K.box(1, .15, .34 * (3 - i), (0, .075 + .15 * i, .17 * (3 - i)), "gkerb", 0) for i in range(3)]
    return K
FILES.update(blocks=blocks, ground=ground)

if __name__ == "__main__":
    bad = 0
    for n in sys.argv[1:] or FILES: bad += bool(FILES[n]().write("v_" + n, render=True))
    sys.exit(bad)
