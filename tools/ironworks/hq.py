"""The headquarters: archive, open office, lift lobby, mail counter, booths and the roof terrace. Same rules as office.py.
    python hq.py [name ...]      writes out/h_<file>.glb"""
from office import *
from office import leaf, bush
FILES.clear()
RA = .3805

@file
def archive():
    K = Kit(); X = [-.84, -.28, .28, .84]; Y = [.42, .72, 1.02, 1.32, 1.62, 1.92, 2.22]
    def shell(n):
        K.on(n)
        for s in (-1, 1): K.box(.045, 2.60, 1.24, (s * 1.197, 1.38, .01), "wood", .008)
        K.box(2.46, .05, 1.29, (0, 2.695, 0), "wood", .010); K.box(2.425, .14, 1.16, (0, .11, .03), "frame", .006); K.box(2.34, 2.46, .02, (0, 1.40, .60), "woodd", .003); K.box(2.34, .03, 1.18, (0, .245, .0), "wood", .004)
    shell("rack")
    for y in Y: K.box(2.33, .016, 1.14, (0, y - .143, .01), "wood", .003)
    for x in (-.56, 0, .56): K.box(.020, 2.16, 1.10, (x, 1.32, .02), "wood", .003)
    K.box(2.46, .32, .10, (0, 2.88, -.55), "wood", .012); K.box(1.60, .27, .010, (-.3, 2.90, -.603), "visor", .004)
    shell("rackoff"); K.box(2.30, 2.22, 1.08, (0, 1.33, .05), "woodd", .004)
    for y in Y:
        for x in X: K.box(.538, .278, .024, (x, y, -.522), "white", .006, seg=1); K.box(.16, .045, .005, (x, y + .058, -.536), "brass", .001); K.box(.145, .033, .003, (x, y + .058, -.539), "paper", 0); K.box(.17, .014, .022, (x, y - .055, -.545), "brass", .004)
    K.on("drive")                                                                                   # a file drawer: oak box, hanging folders, a painted front
    for s in (-1, 1): K.box(.014, .20, .95, (s * .243, -.014, .015), "wood", .003)
    K.box(.48, .012, .95, (0, -.108, .015), "wood", .002); K.box(.48, .20, .014, (0, -.014, .483), "wood", .003); K.box(.53, .268, .040, (0, 0, -.505), "shell2", .008)
    for i in range(13): z = -.43 + i * .068; K.box(.44, .205 + (.012 if i % 3 == 0 else 0), .030 if i % 4 else .044, (0, .003, z), ("card", "paper", "card", "accent")[i % 4], .003, (4 if i % 2 else -3, 0, 0)); K.box(.085, .022, .004, (-.15 + (i % 4) * .10, .120, z - .010), "paper", .001)
    K.box(.32, .050, .008, (-.06, .062, -.5285), "visor", .002); K.box(.30, .055, .006, (-.06, -.004, -.527), "brass", .002); K.box(.28, .040, .004, (-.06, -.004, -.5305), "paper", 0)
    K.tube(curve([(-.12, -.076, -.522), (-.115, -.076, -.556), (.115, -.076, -.556), (.12, -.076, -.522)], 7), .007, "brass", 10)
    K.on("crate"); K.box(.40, .28, .40, (0, .14, 0), "card", .008); K.box(.075, .284, .404, (0, .1405, 0), "paper", .002); K.box(.15, .10, .004, (.10, .17, -.2015), "white", .001); K.box(.11, .018, .004, (.10, .20, -.2035), "accent", 0)
    return K

@file
def lobby():
    K = Kit(); K.on("bay")                                                                          # a lift: stone front with a brass reveal, a panelled car behind it
    for s in (-1, 1): K.box(1.24, 3.30, .09, (s * 1.69, 1.65, -.885), "stone", .008); K.box(.05, 2.50, .16, (s * 1.065, 1.25, -.865), "brass", .006); K.box(.05, 2.55, 1.50, (s * 1.14, 1.275, .05), "woodd", .006); K.box(.030, .030, 1.30, (s * 1.06, 1.00, .06), "brass", .010); [K.box(.06, .02, .02, (s * 1.09, 1.0, z), "brass", .004) for z in (-.5, .6)]; [K.box(.012, 2.3, .012, (s * 1.112, 1.25, z), "brass", .002) for z in (-.28, .28)]
    K.box(2.14, .80, .09, (0, 2.90, -.885), "stone", .008); K.box(2.18, .05, .16, (0, 2.50, -.865), "brass", .006); K.box(2.30, 2.55, .05, (0, 1.275, .80), "woodd", .006); K.box(1.5, 1.3, .012, (0, 1.70, .770), "metal", .004); K.box(1.9, .03, .03, (0, 1.0, .72), "brass", .010)
    K.box(2.24, .05, 1.62, (0, .025, .0), "stone", .004); K.box(2.14, .012, .14, (0, .046, -.80), "metal", .003); K.box(2.30, .05, 1.60, (0, 2.58, .0), "white", .004); K.box(1.5, .012, .9, (0, 2.548, .05), "light", .002); K.box(.62, .20, .02, (0, 2.78, -.938), "visor", .006)
    K.on("baydoor"); K.box(1.075, 2.45, .032, (0, 1.265, 0), "metal", .005); [K.box(.014, 2.42, .040, (s * .50, 1.265, 0), "brass", .003) for s in (-1, 1)]
    K.on("console"); K.prism([(-.20, 0), (.20, 0), (.20, .93), (-.20, 1.065)], .40, (0, 0, 0), "woodd", "x", r=.014); K.box(.36, .012, .30, (0, 1.004, .0), "visor", .004, (-18.4, 0, 0)); K.box(.46, .03, .46, (0, .015, 0), "brass", .006); K.box(.22, .22, .012, (0, .62, -.202), "brass", .004)
    K.on("nook")                                                                                    # where a robot stands to charge: a felt niche with a warm light
    K.box(1.30, .012, 1.10, (0, .006, -.10), "rubber", .004); K.ring(.36, .010, (0, .010, -.15), "glow", segs=48); K.box(1.54, 2.62, .05, (0, 1.31, .66), "fabric", .010)
    for q in (-1, 1): K.box(.045, 2.62, .36, (q * .772, 1.31, .49), "wood", .008)
    K.box(1.59, .06, .42, (0, 2.64, .48), "wood", .008); K.box(1.2, .014, .05, (0, 2.603, .42), "light", .003); K.box(.18, .34, .04, (0, 1.18, .622), "white", .02); K.box(.05, .10, .01, (0, 1.22, .598), "glow", .003)
    K.on("reception"); [K.box(.045, 1.02, .05, (-1.20 + i * .06, .53, -.36), "wood", .014) for i in range(41)]; K.box(2.52, .045, .80, (0, 1.075, 0), "stone", .010); K.box(2.44, 1.02, .05, (0, .53, -.32), "woodd", .004); [K.box(.05, 1.05, .70, (s * 1.22, .525, .0), "woodd", .006) for s in (-1, 1)]; K.box(2.4, .035, .60, (0, .74, .12), "wood", .006); K.box(2.40, .03, .03, (0, .025, -.33), "brass", .004); K.box(2.3, .010, .012, (0, 1.045, -.38), "light", .002)
    K.on("dock")                                                                                    # the mail counter: pigeonholes in front, rollers on top
    [K.box(4.7, .13, .05, (0, .74, s * .40), "wood", .010) for s in (-1, 1)]; [K.disc(.038, .74, (-2.25 + i * .25, .755, 0), "metal", "z", 16) for i in range(19)]; K.box(4.7, .05, .84, (0, .085, 0), "frame", .006); K.box(4.66, .55, .02, (0, .40, .38), "woodd", .003); K.box(4.66, .02, .80, (0, .685, 0), "wood", .003); K.box(4.66, .018, .76, (0, .40, 0), "wood", .003)
    [K.box(.024 if i % 10 else .05, .57, .80, (-2.33 + i * .466, .40, 0), "wood", .004) for i in range(11)]
    for i in range(20):
        if i % 3 != 1: K.box(.30, .05 + .035 * (i % 4), .36, (-2.097 + (i % 10) * .466, (.128 if i < 10 else .427) + .018 * (i % 4), -.16), ("paper", "card", "white", "accent")[i % 4], .004)
    K.box(4.5, .010, .008, (0, .74, -.427), "light", .002); [K.box(4.68, .05, .03, (0, .05, -.41), "frame", .004)]
    return K

# a marker hand: each letter is one to three pen strokes, x-height 1
PEN = {"a": (.95, [(.8, .85), (.4, 1), (.05, .6), (.1, .15), (.45, 0), (.8, .4), (.8, 1), (.82, .2), (1, 0)]), "b": (.95, [(.05, 1.7), (.05, 0)], [(.05, .5), (.45, 1), (.85, .6), (.7, .1), (.35, 0), (.05, .25)]), "d": (.95, [(.8, .8), (.4, 1), (.05, .55), (.3, 0), (.78, .35)], [(.82, 1.7), (.82, .1), (.95, 0)]),
       "e": (.85, [(.05, .5), (.8, .6), (.5, 1), (.1, .7), (.1, .2), (.45, 0), (.85, .2)]), "f": (.65, [(.7, 1.6), (.45, 1.65), (.3, 1.3), (.3, 0)], [(0, .95), (.65, 1)]), "h": (.85, [(.05, 1.7), (.05, 0)], [(.05, .6), (.4, 1), (.75, .75), (.78, 0)]), "i": (.25, [(.1, 1), (.1, 0)], [(.1, 1.4), (.13, 1.5)]),
       "k": (.75, [(.05, 1.7), (.05, 0)], [(.65, 1), (.07, .45)], [(.25, .6), (.7, 0)]), "l": (.3, [(.1, 1.7), (.08, .2), (.25, 0)]), "n": (.85, [(.05, 1), (.05, 0)], [(.05, .6), (.4, 1), (.75, .75), (.78, 0)]), "p": (.9, [(.05, 1), (.05, -.65)], [(.05, .6), (.45, 1), (.85, .6), (.6, .05), (.3, 0), (.05, .25)]),
       "r": (.6, [(.05, 1), (.05, 0)], [(.05, .55), (.3, .95), (.6, .95)]), "s": (.7, [(.65, .85), (.35, 1), (.1, .8), (.35, .52), (.65, .28), (.4, 0), (.05, .12)]), "t": (.65, [(.3, 1.5), (.28, .25), (.5, 0), (.65, .08)], [(0, 1), (.6, 1.02)]), "u": (.85, [(.05, 1), (.08, .25), (.4, 0), (.75, .35)], [(.78, 1), (.78, 0)]),
       "P": (.9, [(.05, 1.7), (.05, 0)], [(.05, 1.65), (.6, 1.65), (.85, 1.3), (.6, .9), (.05, .85)]), " ": (.5,)}
def board_ink(K):
    """What is on the wheeled whiteboard. u runs left to right for the reader (so x = -u), z just off the face."""
    def ink(q, mat, w=.0030, z=-.0127, smooth=True):
        q = np.array(q, float)
        if smooth and len(q) > 2:
            e = np.vstack([2 * q[0] - q[1], q, 2 * q[-1] - q[-2]]); o = []
            for i in range(1, len(e) - 2):
                for t in np.arange(0, 1, .2): a, b, c, d = e[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            q = np.array(o + [q[-1]])
        q = q[np.r_[True, np.linalg.norm(np.diff(q, axis=0), axis=1) > 2e-4]]; g = np.diff(q, axis=0); L = np.linalg.norm(g, axis=1); an = np.unwrap(np.arctan2(g[:, 1], g[:, 0])); i = 0
        while i < len(g):                                                                       # cut where the pen turns hard, so no piece folds over itself
            j = i + 1
            while j < len(g) and abs(an[j] - an[i]) < 1.9 and abs(an[j] - an[j - 1]) < .8 and abs(an[j] - an[j - 1]) * w * 1.3 < min(L[j], L[j - 1]): j += 1
            pc = q[i:j + 1].copy(); u0, u1 = g[i] / L[i], g[j - 1] / L[j - 1]; pc[0] -= u0 * w * .45; pc[-1] += u1 * w * .45; d = np.gradient(pc, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
            K.raw([[(-(u - v2 * w), v + v1 * w, z), (-(u + v2 * w), v - v1 * w, z)] for (u, v), (v1, v2) in zip(pc, d)], .0012, mat, sm=20); i = j
    def write(text, u, v, h, mat, w=.0030, z=-.0127):
        for i, ch in enumerate(text):
            for st in PEN[ch][1:]: ink([(u + (x + .10 * y) * h, v + y * h + .05 * h * math.sin(i * 2.1)) for x, y in st], mat, w, z)
            u += (PEN[ch][0] + .22) * h
        return u
    wide = lambda text, h: sum(PEN[c][0] + .22 for c in text) * h
    write("Plan", -.86, 1.765, .062, "paint", .0044); ink([(-.87, 1.735), (-.70, 1.742), (-.56, 1.736)], "paint", .0030)
    U = (-.72, -.40, -.08, .24)
    for i, (u, t) in enumerate(zip(U, ("read", "build", "test", "ship"))):                       # four steps, boxed by hand
        a, b, r = .115, .062, .022; box = [(-a + r, b), (0, b + .003), (a - r, b), (a, b - r), (a + .002, 0), (a, -b + r), (a - r, -b), (0, -b - .002), (-a + r, -b), (-a, -b + r), (-a - .002, 0), (-a, b - r), (-a + r + .008, b + .004)]
        ink([(u + x, 1.60 + y) for x, y in box], "frame", .0026); write(t, u - wide(t, .036) / 2 + .004, 1.578, .036, "hull" if i != 1 else "paint", .0027)
        if i < 3: ink([(u + .135, 1.60), (u + .185, 1.603)], "frame", .0024); ink([(u + .165, 1.618), (u + .188, 1.603), (u + .163, 1.586)], "frame", .0024, smooth=False)
    ink([(-.09, 1.515), (-.12, 1.462), (-.24, 1.440), (-.36, 1.462), (-.392, 1.512)], "paint", .0024); ink([(-.412, 1.490), (-.393, 1.516), (-.367, 1.496)], "paint", .0024, smooth=False)
    for i, t in enumerate(("desks", "lift", "plants")):                     # a list, half of it ticked off
        v = 1.285 - i * .118; q = .024; ink([(-.85, v + .044), (-.85 + 2 * q, v + .046), (-.85 + 2 * q, v - .002), (-.852, v), (-.85, v + .046)], "frame", .0024, smooth=False); write(t, -.765, v, .038, "hull", .0027)
        if i < 2: ink([(-.843, v + .028), (-.828, v + .010), (-.788, v + .066)], "leaf2", .0036, smooth=False)
    ink([(-.28, .90), (-.28, 1.31)], "frame", .0026, smooth=False); ink([(-.30, .92), (.34, .92)], "frame", .0026, smooth=False)      # a graph going the right way
    ink([(-.27, .96), (-.18, .985), (-.10, 1.05), (.0, 1.045), (.09, 1.13), (.19, 1.16), (.30, 1.27)], "water", .0036); ink([(-.27, 1.20), (-.14, 1.13), (.0, 1.10), (.14, 1.01), (.30, .975)], "paint", .0030)
    R = random.Random(5); notes = [("yellow", "read"), ("water", "test"), ("accent", "lift"), ("yellow", "plan"), ("white", "help"), ("water", "ship")]
    for i, (m, t) in enumerate(notes):                                                          # sticky notes, held along the top edge, the bottom curling away
        u, v, a, s = .53 + (i % 2) * .235, 1.70 - (i // 2) * .235, R.uniform(-.07, .07), .088; c, n = math.cos(a), math.sin(a); at = lambda x, y: (u + x * c - y * n, v + x * n + y * c); curl = lambda y: -.0135 - .022 * max(0, .0 - y / s) ** 2
        K.raw([[(-at(x * s, y * s)[0], at(x * s, y * s)[1], curl(y * s)) for x in (-1, 0, 1)] for y in (1, .5, 0, -.25, -.5, -.75, -1)], .0012, m, sm=40)
        e = u - wide(t, .034) / 2; 
        for j, ch in enumerate(t):
            for st in PEN[ch][1:]: ink([(e + (x + .1 * y) * .034, v + .018 + y * .034) for x, y in st], "hull", .0024, -.0156)
            e += (PEN[ch][0] + .22) * .034
@file
def work():
    K = Kit(); s2 = (-1, 1)
    K.on("hub")                                                                                     # a video phone: fabric body, a screen leaning back, a big answer key in its middle (the page draws the picture)
    c, s = math.cos(RA), math.sin(RA); K.prism([(-.135, 0), (.10, 0), (.10, .05), (-.02, .285), (-.055, .285)], .40, (0, 0, 0), "fabric", "x", r=.014); K.box(.41, .274, .018, (0, .15, -.103), "visor", .008, (-math.degrees(RA) * -1, 0, 0)); K.box(.43, .014, .26, (0, .007, -.01), "frame", .005); K.disc(.045, .012, (0, .15, -.112), "accent", "z", 32, rot=(math.degrees(RA), 0, 0))
    K.on("globe"); K.lathe([(0, 0), (.10, 0), (.10, .014), (.06, .026), (.018, .040), (.014, .075), (0, .075)], mat="brass", segs=36); arc = [(.186 * math.cos(math.radians(a)), .262 + .186 * math.sin(math.radians(a)), 0) for a in range(-114, 68, 7)]; K.tube(arc, .007, "brass", 10); K.rod((-.076, .092, 0), (.071, .433, 0), .004, "brass", 8)
    def desk(n, w, d, H): K.on(n); slab(K, w, .028, d, H, "wood", .03, .006); [(K.box(.05, H - .05, .05, (sx * (w / 2 - .07), (H - .03) / 2, sz * (d / 2 - .07)), "white", .010)) for sx in s2 for sz in s2]; [K.box(w - .16, .05, .03, (0, H - .055, sz * (d / 2 - .07)), "white", .005) for sz in s2]; [K.box(.03, .05, d - .16, (sx * (w / 2 - .07), H - .055, 0), "white", .005) for sx in s2]; K.box(.90, .06, .14, (0, H - .10, d / 2 - .18), "white", .01)
    desk("hotdesk", 1.60, .80, .74); K.on("pedestal"); K.box(.40, .54, .56, (0, .30, 0), "white", .010); [K.box(.385, h, .016, (0, y, -.286), "shell", .005) for h, y in ((.13, .49), (.13, .352), (.255, .152))]; [K.box(.12, .010, .018, (0, y, -.298), "frame", .003) for y in (.545, .407, .270)]; K.box(.39, .04, .54, (0, .59, 0), "cloth", .018); [K.disc(.025, .02, (x * .15, .022, z * .22), "rubber", "x", 18) for x in s2 for z in s2]
    for n, w, m in (("divider", 3.2, "fabric"), ("divider2", 1.60, "cloth")): K.on(n); K.box(w - .04, .50, .034, (0, .25, 0), m, .014); K.box(w - .034, .014, .042, (0, .498, 0), "wood", .004); [K.box(.05, .08, .07, (x * (w / 2 - .3), .02, 0), "frame", .006) for x in s2]
    K.on("credenza"); K.box(2.40, .60, .44, (0, .44, 0), "wood", .010); K.box(2.44, .024, .47, (0, .752, 0), "stone", .006); [K.box(.586, .56, .018, (-.885 + i * .59, .44, -.226), "white" if i % 3 else "woodd", .005) for i in range(4)]; [K.box(.012, .16, .018, (x, .56, -.240), "brass", .004) for x in (-.63, -.55, .55, .63)]; [K.disc(.012, .14, (x * 1.1, .07, z * .16), "brass", segs=14) for x in s2 for z in s2]
    K.on("slat"); K.box(2.40, 3.20, .03, (0, 1.60, .035), "dark", .003); [K.box(.052, 3.20, .040, (-1.16 + i * .08, 1.60, 0), "wood", .006, seg=1) for i in range(30)]
    K.on("slatd"); K.box(2.40, 3.20, .03, (0, 1.60, .035), "dark", .003); [K.box(.052, 3.20, .040, (-1.16 + i * .08, 1.60, 0), "woodd", .006, seg=1) for i in range(30)]
    K.on("baffle"); [K.box(2.40, .26, .030, (0, -.13, -1.0 + i * .25), "wood", .006, seg=1) for i in range(9)]; [K.box(.03, .03, 2.1, (x * .8, .015, 0), "frame", .004) for x in s2]
    K.on("linear"); K.box(2.40, .055, .075, (0, 0, 0), "frame", .010); K.box(2.36, .010, .055, (0, -.030, 0), "light", .002); [K.disc(.003, 1.5, (x * .95, .775, 0), "frame", segs=8) for x in s2]
    K.on("beam"); K.box(4.0, .20, .09, (0, 0, 0), "shell", .010)
    K.on("booth"); [K.box(.07, 2.30, 1.24, (x * .625, 1.15, 0), "fabric", .020) for x in s2]; K.box(1.32, .10, 1.26, (0, 2.33, 0), "fabric", .020); K.box(1.20, 2.25, .06, (0, 1.15, .58), "cloth", .010); K.box(1.26, .05, 1.22, (0, .025, 0), "wood", .006); K.box(.9, .012, .5, (0, 2.272, .1), "light", .002); K.box(1.10, .035, .36, (0, 1.02, .38), "wood", .008); K.lathe([(0, .05), (.20, .05), (.20, .066), (.03, .085), (.025, .66), (0, .66)], (0, 0, -.12), "frame", segs=32); K.lathe([(0, .66), (.15, .66), (.18, .69), (.18, .72), (.15, .745), (0, .745)], (0, 0, -.12), "leather", segs=32); [K.box(.045, 2.24, .05, (x * .57, 1.17, -.60), "frame", .006) for x in s2]; K.box(1.18, .045, .05, (0, 2.26, -.60), "frame", .006); K.box(.03, .30, .04, (.50, 1.10, -.64), "brass", .010)
    K.on("printer"); K.box(.66, .62, .64, (0, .34, 0), "shell", .018); [K.box(.60, .155, .016, (0, .14 + i * .18, -.326), "white", .006) for i in range(3)]; [K.box(.20, .018, .012, (0, .19 + i * .18, -.337), "frame", .003) for i in range(3)]; K.box(.66, .20, .64, (0, .92, .0), "shell2", .016); K.box(.66, .10, .20, (0, .73, .22), "shell2", .010); [K.box(.05, .20, .60, (x * .305, .73, 0), "shell2", .008) for x in s2]; K.box(.52, .02, .44, (0, .672, -.04), "paper", .003); K.box(.60, .06, .50, (0, 1.05, .05), "shell", .02); K.box(.26, .014, .15, (.10, 1.035, -.27), "visor", .004, (18, 0, 0)); [K.disc(.03, .03, (x * .27, .022, z * .26), "rubber", "x", 16) for x in s2 for z in s2]
    K.on("wboard"); K.box(1.90, 1.15, .024, (0, 1.36, 0), "white", .008); K.box(1.94, .03, .034, (0, 1.945, 0), "metal", .006); K.box(1.94, .03, .034, (0, .775, 0), "metal", .006); [(K.box(.03, 1.2, .034, (x * .96, 1.36, 0), "metal", .006), K.box(.04, .80, .03, (x * .80, .42, 0), "frame", .006), K.box(.05, .03, .62, (x * .80, .075, 0), "frame", .008)) for x in s2]; K.box(1.2, .016, .07, (0, .765, -.045), "metal", .004); [K.disc(.009, .12, (-.3 + i * .16, .783, -.05), m, "x", 10) for i, m in enumerate(("accent", "glow", "leaf"))]; [K.disc(.03, .025, (x * .80, .03, z * .28), "rubber", "x", 18) for x in s2 for z in s2]; board_ink(K)
    K.on("coats"); K.lathe([(0, 0), (.19, 0), (.19, .02), (.03, .035), (.016, .06), (.016, 1.74), (.024, 1.76), (0, 1.78)], mat="frame", segs=28); [K.rod((0, 1.66 - .12 * (i % 2), 0), (.17 * math.cos(i * 1.047), 1.74 - .12 * (i % 2), .17 * math.sin(i * 1.047)), .008, "wood", 8) for i in range(6)]; K.raw([[(.17 + .10 * math.cos(a) * w, y, .06 * math.sin(a) * w) for a in np.linspace(0, TAU, 17)[:-1]] for y, w in ((1.63, .35), (1.55, .95), (1.2, 1.05), (.80, 1.35))], .008, "fabric", True); K.raw([[(-.17 + .09 * math.cos(a) * w, y, .06 * math.sin(a) * w) for a in np.linspace(0, TAU, 17)[:-1]] for y, w in ((1.63, .35), (1.55, .95), (1.25, 1.0), (.95, 1.25))], .008, "cloth", True)
    K.on("seatbench"); K.box(1.80, .11, .48, (0, .41, 0), "cloth", .040); K.box(1.76, .035, .44, (0, .338, 0), "wood", .008); [K.box(.035, .32, .40, (x * .74, .16, 0), "frame", .008) for x in s2]
    K.on("shelfdiv"); W = 2.0; [K.box(.03, 1.32, .36, (x * W / 2, .66, 0), "wood", .006) for x in s2]; [K.box(W - .02, .028, .35, (0, y, 0), "wood", .005) for y in (.06, .48, .90, 1.31)]; [K.box(.022, .42, .34, (x, .27 + .42 * r, 0), "wood", .004) for r, xs in enumerate(((-.33, .33), (.0,), (-.45, .4))) for x in xs]
    for r, y in enumerate((.075, .495, .915)):
        x = -W / 2 + .06 + .3 * ((r * 2) % 3)
        for i in range(9 if r != 1 else 6): w = .030 + .013 * ((i * 7 + r) % 4); K.box(w, .24 + .022 * ((i * 5 + r) % 4), .20, (x + w / 2, y + .13, .02), ("fabric", "accent", "paper", "woodd", "leaf", "cloth")[(i * 5 + r * 2) % 6], .004, seg=1); x += w + .003
    K.box(.34, .24, .28, (.72, .615, 0), "card", .010); K.box(.28, .20, .26, (-.72, 1.02 - .005, 0), "white", .012); K.lathe([(0, 0), (.06, 0), (.075, .10), (.05, .18), (.03, .20), (0, .20)], (.70, .915, 0), "stone", segs=28)
    K.on("trough"); K.box(1.96, .20, .28, (0, .10, 0), "white", .012); K.box(1.90, .02, .22, (0, .195, 0), "soil", .002)
    R = random.Random(2)
    for i in range(13):                                                                    # snake plants, ferny grass and a broad-leaved one, in turn
        x = -.88 + i * .147; z = .018 * (-1) ** i
        if i % 3 == 1:
            for j in range(9): leaf(K, (x + R.uniform(-.015, .015), .20, z + R.uniform(-.015, .015)), j * 137.5 + R.uniform(-15, 15), 84 - j * 5.5, R.uniform(.20, .30), .0105, "leaf2" if j % 3 else "leaf", 1.25, .30, 6, .002, R.uniform(-.4, .4))
        elif i % 3 == 2:
            for j in range(8): leaf(K, (x + .008 * math.cos(j * 2.4), .20, z + .008 * math.sin(j * 2.4)), j * 137.5 + 20 * i, 80 - j * 6, R.uniform(.15, .205), .031, "leaf" if j % 4 else "leaf2", 1.15, .20, 6, .0022)
        else:
            for j in range(6): leaf(K, (x + .016 * math.cos(j * 2.4), .20, z + .016 * math.sin(j * 2.4)), j * 137.5 + 50 * i, 87 - j * 2.4, R.uniform(.24, .34) - .012 * j, .0165, "leaf" if j % 3 else "leaf2", .16, .36, 6, .0028, (-1) ** j * .55)
    K.on("mat"); K.prism([(x, -z) for x, z in rrect(3.0, 2.0, .04, 3)], .010, (0, .005, 0), "fabric", "y")
    return K

def bush_at(K, x, y, z, i):
    for j in range(5): a = j * 1.257 + i; h = .20 + .06 * ((i + j) % 3); q = [(x, y - .01, z), (x + math.cos(a) * .05, y + h * .6, z + math.sin(a) * .04), (x + math.cos(a) * .13, y + h * .82, z + math.sin(a) * .10)]; w = .020; K.raw([[(px - math.sin(a) * w * f, py, pz + math.cos(a) * w * f) for f in (-1, 0, 1)] if k < 2 else [(px - math.sin(a) * .004 * f, py, pz + math.cos(a) * .004 * f) for f in (-1, 0, 1)] for k, (px, py, pz) in enumerate(q)], .003, "leaf" if (i + j) % 3 else "leaf2")

def outlines(text, h):
    """Letter outlines from DejaVu Sans Bold (free licence), capital height h, centred: [(outer, holes)]."""
    from matplotlib.textpath import TextPath; from matplotlib.font_manager import FontProperties; from matplotlib.path import Path
    P = [np.array(q)[:-1] for q in TextPath((0, 0), text, 100, prop=FontProperties(family="DejaVu Sans", weight="bold")).to_polygons(closed_only=True)]; P = [q[np.linalg.norm(q - np.roll(q, 1, 0), axis=1) > .05] for q in P]
    a = np.concatenate(P); k = h / 72.9; x = (a[:, 0].min() + a[:, 0].max()) / 2; area = lambda q: float(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])) / 2
    out = []; inner = []
    for q in P: (inner if any(o is not q and abs(area(o)) > abs(area(q)) and Path(o).contains_point(q[0]) for o in P) else out).append(q)
    f = lambda q, ccw: [((u - x) * k, (v - 36.45) * k) for u, v in (q if (area(q) > 0) == ccw else q[::-1])]
    return [(f(o, True), [f(i, True) for i in inner if Path(o).contains_point(i[0])]) for o in out]
@file
def signs():                                                                                # raised letters, facing -z like every other model, standing on z = 0
    K = Kit()
    def word(name, text, h, d, side, face=None):
        K.on(name)
        for o, holes in outlines(text, h):
            m = lambda q: [(-x, y) for x, y in q][::-1]
            K.prism(m(o), d, (0, 0, -d / 2), side, "z", [m(q) for q in holes])
            if face: K.prism(m(o), .003, (0, 0, -d - .0015), face, "z", [m(q) for q in holes])
    word("s_archive", "ARCHIVE", .29, .035, "brass", "light"); word("s_office", "OFFICE", .29, .035, "brass", "light")
    word("s_meeting", "Meeting", .125, .010, "white")
    for c in "ABCDE": word("s_" + c.lower(), c, .40, .022, "white")
    return K

# coastlines by eye, a few dozen points each: enough to be recognised on a ball 33 cm across
EARTH = [
 [(-168,66),(-156,71),(-128,70),(-110,68),(-95,72),(-82,69),(-94,60),(-92,57),(-82,55),(-79,51),(-77,57),(-72,62),(-65,59),(-56,53),(-66,49),(-61,46),(-70,43),(-76,37),(-81,31),(-80,25),(-83,29),(-90,30),(-97,27),(-97,21),(-91,19),(-87,21),(-88,16),(-83,15),(-83,10),(-79,8),(-86,12),(-95,16),(-105,20),(-109,26),(-115,31),(-121,35),(-124,41),(-124,48),(-133,56),(-146,61),(-155,58),(-165,55),(-158,59),(-166,62)],
 [(-79,8),(-72,12),(-62,10),(-52,5),(-50,0),(-37,-5),(-35,-9),(-39,-15),(-41,-22),(-48,-27),(-54,-34),(-58,-38),(-65,-42),(-67,-50),(-69,-55),(-74,-51),(-73,-40),(-71,-30),(-70,-18),(-77,-13),(-81,-5),(-78,2)],
 [(-52,60),(-44,60),(-32,68),(-20,71),(-18,79),(-35,83),(-60,82),(-72,78),(-58,75),(-54,68)],
 [(-17,15),(-16,21),(-10,29),(-6,35),(10,37),(11,33),(20,31),(32,31),(35,27),(43,12),(51,12),(46,4),(40,-3),(40,-15),(35,-20),(33,-27),(27,-34),(18,-34),(12,-17),(13,-6),(9,2),(5,6),(-8,5),(-13,9)],
 [(-9,37),(-9,43),(-1,44),(-4,48),(4,52),(8,54),(11,57),(6,59),(6,62),(15,68),(26,71),(41,67),(45,67),(60,69),(70,73),(82,74),(104,78),(114,74),(140,73),(160,70),(180,69),(180,65),(172,61),(163,58),(160,52),(156,58),(142,59),(137,54),(141,49),(132,43),(128,37),(126,35),(125,39),(118,39),(122,36),(121,29),(114,22),(107,20),(109,12),(105,9),(101,13),(103,2),(99,7),(98,16),(91,22),(86,20),(80,14),(78,8),(74,15),(72,21),(67,25),(57,26),(50,30),(56,25),(59,22),(52,16),(44,13),(39,21),(35,28),(36,36),(28,37),(27,40),(23,37),(19,42),(13,45),(18,40),(15,38),(9,44),(3,43),(-1,38)],
 [(114,-22),(122,-18),(130,-12),(136,-12),(136,-16),(141,-17),(142,-11),(146,-19),(153,-26),(150,-37),(144,-39),(138,-35),(131,-31),(123,-34),(115,-34)],
 [(49,-12),(50,-16),(47,-25),(44,-24),(44,-17)], [(-5,50),(1,51),(0,54),(-3,58),(-6,57),(-3,54)], [(131,31),(136,34),(141,36),(142,43),(145,43),(140,41),(137,37),(132,34)], [(95,5),(104,-3),(106,-6),(102,-4)], [(109,1),(114,5),(119,6),(117,-3),(111,-3)], [(131,-1),(141,-3),(150,-10),(141,-9),(134,-4)], [(105,-6),(114,-7),(114,-9),(106,-7)], [(173,-35),(178,-38),(171,-46),(167,-46),(173,-40)], [(-24,64),(-14,65),(-16,67),(-23,66)], [(-85,22),(-75,20),(-74,20),(-82,23)], [(120,18),(122,18),(126,7),(122,7),(120,14)], [(119,0),(125,1),(122,-5),(120,-5)]]
@file
def details():                                                                              # small things on the desks, and the shapes behind smoke, sparks and beams
    from matplotlib.path import Path
    K = Kit(); s2 = (-1, 1)
    # ---- the globe's ball: a sea, and land standing 2 mm out of it
    K.on("earth"); K.ball(.1655, (0, 0, 0), "water", 48); NA, NB = 132, 66
    segs = [(np.array(a, float), np.array(b, float)) for q in EARTH for a, b in zip(q, q[1:] + q[:1])]; A = np.array([a for a, _ in segs]); B = np.array([b for _, b in segs]); polys = [Path(q) for q in EARTH]
    def height(lon, lat):
        c = max(.12, math.cos(math.radians(lat))); P = np.array([lon, lat]); w = np.array([c, 1]); d = B - A; t = np.clip((((P - A) * w) * (d * w)).sum(1) / (((d * w) ** 2).sum(1) + 1e-9), 0, 1); D = float(np.sqrt((((A + d * t[:, None] - P) * w) ** 2).sum(1)).min()); inside = any(q.contains_point((lon, lat)) for q in polys) or lat < -70 - 5 * math.sin(math.radians(lon * 2 + 40)); D = 4 if lat < -80 else D if lat > -62 else abs(lat + 70 + 5 * math.sin(math.radians(lon * 2 + 40)))
        return (.0020 + .0006 * math.sin(lon * .31) * math.cos(lat * .37)) * min(1, D / 1.6) if inside else -.0022 * min(1, D / 1.6)
    rows = []
    for j in range(NB + 1):
        lat = -88 + 176 * j / NB; row = []
        for i in range(NA): lon = -180 + 360 * i / NA; r = .1655 + height(lon, lat); a, b = math.radians(lon), math.radians(lat); row.append((r * math.cos(b) * math.sin(a), r * math.sin(b), r * math.cos(b) * math.cos(a)))
        rows.append(row)
    K.raw(rows, .0004, "land", True, 60); K.disc(.0085, .012, (0, .169, 0), "brass"); K.disc(.0085, .012, (0, -.169, 0), "brass"); K.ring(.1675, .0009, (0, 0, 0), "brass", "y", 72, 6)
    # ---- the street map: a relief model of the town, milled out of card, with a river let into it
    K.on("relief"); K.box(1.84, .006, .68, (0, .003, 0), "paper", .002); R = random.Random(8); river = lambda x: -.10 + .11 * math.sin(x * 3.1 + .7) - .10 * x
    K.raw([[(x, .0076, river(x) - .036 - .006 * math.sin(x * 9)), (x, .0076, river(x) + .036 + .006 * math.cos(x * 7))] for x in [-.918 + 1.836 * i / 40 for i in range(41)]], .0024, "water")
    for i in range(23):
        for j in range(9):
            x, z = -.88 + i * .080, -.305 + j * .0765; far = abs(z - river(x))
            if far < .078: continue
            if R.random() < .11: K.box(.068, .0024, .064, (x, .0070, z), "leaf2", .001); [K.ball(.0062, (x + R.uniform(-.026, .026), .0125, z + R.uniform(-.024, .024)), "leaf", 8) for _ in range(5)]; continue
            K.box(.068, .0022, .064, (x, .0070, z), "white", .0008); n = R.choice((1, 2, 2, 4)); back = .45 + .55 * (z + .34) / .68
            for a in range(n):
                w, d = (.054, .050) if n == 1 else (.026, .050) if n == 2 else (.026, .024); px = x + (0 if n == 1 else (-.014, .014)[a % 2]); pz = z + (0 if n < 4 else (-.013, .013)[a // 2]); h = R.uniform(.004, .017) * back; K.box(w, h, d, (px, .0080 + h / 2, pz), R.choice(("card", "white", "white", "paper")), .0008, seg=1)
    for x in (-.52, .10, .60): K.box(.018, .0022, .125, (x, .0102, river(x)), "white", .001); [K.box(.002, .004, .125, (x + e * .009, .0122, river(x)), "metal", .0004) for e in s2]
    for x, z, m in ((-.34, .20, "accent"), (.38, -.20, "accent"), (.22, .22, "brass")): K.rod((x, .008, z), (x, .034, z), .0014, "metal", 8); K.ball(.0075, (x, .037, z), m, 14)
    # ---- the nameplate on the lead desk
    K.on("s_claude"); K.box(.64, .13, .012, (0, 0, -.006), "dark", .004); K.box(.56, .0025, .003, (0, -.046, -.0125), "brass", .0005)
    for o, holes in outlines(" ".join("CLAUDE"), .054): m = lambda q: [(-x, y + .006) for x, y in q][::-1]; K.prism(m(o), .006, (0, 0, -.015), "white", "z", [m(q) for q in holes])
    # ---- effects: a billow of smoke, a spark, a wedge of light
    K.on("fx_puff"); rows = []
    for j in range(13):
        b = -math.pi / 2 + math.pi * (j + .15) / 12.3; row = []
        for i in range(18): a = TAU * i / 18; r = .5 * (1 + .13 * math.sin(3 * a + 1.3 * j) * math.cos(b) + .08 * math.sin(5 * a - j * .9) * math.cos(b)) / 1.18; row.append((r * math.cos(b) * math.cos(a), r * math.sin(b), r * math.cos(b) * math.sin(a)))
        rows.append(row)
    K.raw(rows, .002, "white", True, 80)
    K.on("fx_spark"); K.lathe([(0, -.5), (.20, -.38), (.34, -.12), (.30, .12), (.14, .36), (0, .5)], mat="light", axis="z", segs=7, sm=70)
    K.on("fx_fan"); K.prism([(0, 0), (.5, 1), (-.5, 1)], .002, (0, 0, 0), "light", "y")
    return K

@file
def terrace():
    K = Kit(); s2 = (-1, 1)
    K.on("tree"); K.box(1.10, .62, 1.10, (0, .31, 0), "shell2", .03); K.box(1.0, .03, 1.0, (0, .60, 0), "soil", .004); R = random.Random(11)
    K.tube(curve([(0, .58, 0), (0, .80, 0), (.05, 1.25, .03), (-.04, 1.9, 0), (.03, 2.5, .04)], 22), .046, "woodd", 14); K.lathe([(.115, 0), (.078, .035), (.057, .09), (.046, .17), (.030, .175), (0, .175)], (0, .60, 0), "woodd", segs=20, sm=70); tw = []
    for i in range(9):
        a = i * 2.4; h0 = 1.50 + .11 * i; out = .60 + .10 * (i % 3) - .025 * i; e = np.array([math.cos(a) * out, h0 + .62, math.sin(a) * out]); c = curve([(0, h0, 0), (e[0] * .5, h0 + .38, e[2] * .5), tuple(e)], 10); K.tube(c, .015, "woodd", 6); tw.append([np.array(q, float) for q in c][3:])
        for s in (-1, 1): b = a + s * .75; q0 = np.array(c[5], float); q1 = q0 + np.array([math.cos(b) * .34, .16 + .05 * s, math.sin(b) * .34]); d2 = curve([tuple(q0), tuple((q0 + q1) / 2 + [0, .04, 0]), tuple(q1)], 6); K.tube(d2, .0075, "woodd", 5); tw.append([np.array(q, float) for q in d2][1:])
    tw.append([np.array(q, float) for q in curve([(.03, 2.5, .04), (.02, 2.72, .02), (-.03, 2.94, 0)], 8)]); K.tube(curve([(.03, 2.48, .04), (.02, 2.72, .02), (-.03, 2.94, 0)], 8), .013, "woodd", 6)
    for n, c in enumerate(tw):                                                              # leaves sit along the twigs, in turn left and right, and a tuft closes each end
        L = sum(np.linalg.norm(c[k + 1] - c[k]) for k in range(len(c) - 1)); m = max(9, int(L / .040))
        for j in range(m + 4):
            u = min(1, j / (m - 1)); x = u * (len(c) - 1); k = min(len(c) - 2, int(x)); p = c[k] + (c[k + 1] - c[k]) * (x - k); g = c[k + 1] - c[k]; yaw = math.degrees(math.atan2(g[0], g[2])) + (j * 137.5 if u >= 1 else (-1) ** j * R.uniform(40, 80)); leaf(K, tuple(p), yaw + R.uniform(-14, 14), R.uniform(-8, 58), R.uniform(.15, .215), .040 + R.uniform(-.004, .007), "leaf2" if R.random() < .24 else "leaf", R.uniform(.7, 1.4), .20, 3, .003, R.uniform(-.5, .5))
    K.on("hedge"); K.box(2.40, .52, .62, (0, .26, 0), "shell2", .02); K.box(2.30, .03, .52, (0, .50, 0), "soil", .003); K.box(2.10, .28, .30, (0, .65, 0), "leaf", .10); R = random.Random(3); G = 0
    for i in range(520):                                                                    # a clipped box hedge: small leaves standing out of every side
        t = i * .754877666 % 1; w = i * .569840291 % 1; x = (t - .5) * 2.16; per = .30 + .36 + .30; q = w * per
        if q < .30: p, d = (x, .54 + q, .15), (0, 1)
        elif q < .66: p, d = (x, .79, .15 - (q - .30) / .36 * .30), (None, 0)
        else: p, d = (x, .54 + (q - .66), -.15), (180, 1)
        yaw = R.uniform(0, 360) if d[0] is None else d[0] + R.uniform(-60, 60); leaf(K, p, yaw, R.uniform(38, 85) if d[0] is None else R.uniform(10, 62), R.uniform(.085, .125), .026, "leaf2" if R.random() < .22 else "leaf", .7, .20, 2, .0025, R.uniform(-.4, .4))
    for s in s2:
        for i in range(34): leaf(K, (s * 1.05, .55 + .24 * R.random(), R.uniform(-.14, .14)), s * 90 + R.uniform(-55, 55), R.uniform(10, 65), R.uniform(.085, .115), .026, "leaf2" if i % 5 == 0 else "leaf", .7, .20, 2, .0025)
    K.on("osofa"); K.box(2.30, .10, .90, (0, .19, 0), "wood", .010); [K.box(.08, .16, .08, (x * 1.05, .08, z * .36), "wood", .008) for x in s2 for z in s2]; [K.box(1.10, .17, .80, (x * .56, .325, -.03), "white", .05) for x in s2]; [K.box(1.08, .40, .17, (x * .56, .60, .37), "white", .06, (-9, 0, 0)) for x in s2]; [K.box(.09, .36, .88, (x * 1.13, .40, 0), "wood", .012) for x in s2]; K.box(2.30, .34, .05, (0, .42, .45), "wood", .010); K.box(.42, .38, .12, (-.78, .60, .22), "cloth", .05, (-16, 0, 6)); K.box(.42, .38, .12, (.80, .60, .22), "fabric", .05, (-16, 0, -8))
    K.on("otable"); [K.box(1.20, .028, .095, (0, .36, -.30 + i * .10), "wood", .005) for i in range(7)]; [K.box(.05, .345, .05, (x * .54, .172, z * .28), "frame", .006) for x in s2 for z in s2]; K.box(1.10, .04, .04, (0, .325, 0), "frame", .005)
    K.on("lounger"); K.box(.70, .06, 1.30, (0, .30, -.32), "wood", .012); K.box(.70, .06, .72, (0, .52, .58), "wood", .012, (-36, 0, 0)); K.box(.62, .08, 1.30, (0, .365, -.32), "white", .035); K.box(.62, .08, .74, (0, .575, .55), "white", .035, (-36, 0, 0)); [K.box(.05, .28, .05, (x * .30, .14, z), "wood", .008) for x in s2 for z in (-.88, .22)]
    K.on("parasol"); K.disc(.30, .06, (0, .03, 0), "stone", segs=36); K.disc(.024, 2.60, (0, 1.33, 0), "wood", segs=16); n = 8; R = 1.55
    K.raw([[(r * R * math.cos(TAU * i / 32) * (1 - .04 * (1 - abs(math.cos(4 * TAU * i / 32)))), 2.62 - .52 * r ** 1.5, r * R * math.sin(TAU * i / 32) * (1 - .04 * (1 - abs(math.cos(4 * TAU * i / 32))))) for i in range(32)] for r in (.03, .35, .68, 1.0)], .012, "white", True); [K.rod((0, 2.24, 0), (.88 * R * math.cos(TAU * i / n), 2.17, .88 * R * math.sin(TAU * i / n)), .008, "wood", 6) for i in range(n)]
    K.on("pergola"); W, D, H = 5.6, 3.6, 2.7; [K.box(.12, H, .12, (x * (W / 2 - .06), H / 2, z * (D / 2 - .06)), "wood", .010) for x in s2 for z in s2]; [K.box(W + .3, .18, .07, (0, H + .04, z * (D / 2 - .06)), "wood", .008) for z in s2]; [K.box(.05, .13, D + .3, (-W / 2 + .2 + i * (W - .4) / 15, H + .18, 0), "wood", .006, seg=1) for i in range(16)]; K.box(W - .4, .012, .03, (0, H - .06, D / 2 - .06), "light", .002); K.box(W - .4, .012, .03, (0, H - .06, -D / 2 + .06), "light", .002)
    K.on("bistro"); K.lathe([(0, 0), (.22, 0), (.22, .015), (.025, .03), (.022, .71), (0, .71)], mat="frame", segs=28); K.disc(.35, .024, (0, .735, 0), "stone", segs=40)
    for q in s2: K.box(.42, .03, .42, (0, .45, q * .62), "wood", .014); [K.box(.028, .44, .028, (x * .18, .22, q * .62 + z * .18), "frame", .006) for x in s2 for z in s2]; [K.box(.028, .42, .028, (x * .18, .65, q * .80), "frame", .006) for x in s2]; [K.box(.40, .06, .018, (0, .64 + i * .10, q * .80), "wood", .006) for i in range(3)]
    K.on("rail"); [K.box(.05, 1.12, .07, (x * 1.0, .56, 0), "frame", .008) for x in s2]; K.box(2.02, .05, .09, (0, 1.13, 0), "wood", .012); K.box(2.0, .08, .10, (0, .05, 0), "frame", .008); K.box(1.9, .010, .012, (0, 1.10, .0), "light", .002)
    K.on("fire"); K.box(1.30, .36, 1.30, (0, .18, 0), "stone", .03); K.box(.80, .05, .80, (0, .36, 0), "dark", .01); random.seed(5); [K.ball(.055, (random.uniform(-.32, .32), .395, random.uniform(-.32, .32)), "stone", 10) for _ in range(26)]
    K.on("skylight"); K.box(2.2, .30, 1.5, (0, .15, 0), "shell2", .02); K.box(2.0, .02, 1.3, (0, .31, 0), "visor", .004); K.box(.05, .03, 1.3, (0, .32, 0), "frame", .003)
    K.on("plantroom"); K.box(5.0, 2.5, 2.6, (0, 1.25, 0), "shell2", .03); [K.box(4.6, .05, .06, (0, .5 + i * .16, -1.31), "frame", .006, (28, 0, 0), seg=1) for i in range(11)]; K.box(5.12, .10, 2.72, (0, 2.54, 0), "frame", .015); [K.box(.06, 2.4, .08, (x, 1.25, -1.32), "frame", .008) for x in (-2.35, 0, 2.35)]
    return K

@file
def pillows():                                                                              # the two under Claude's head on the lounge sofa; origin on the cushion below the head, axes as in the room
    K = Kit(); K.on("headpillows"); g = lambda n: [math.sin(PI / 2 * (-1 + 2 * i / n)) for i in range(n + 1)]
    head = lambda x, z: .347 + 1.4 * (x - .045) ** 2 + 1.2 * z * z + 10 * z ** 4              # underside of the sleeping head
    def pillow(a, b, lo, mid, hi, turn, mat, trim, dent=None):                                # a, b = half sizes; seam at mid, plump down to lo and up to hi
        c, s = math.cos(turn), math.sin(turn)
        def at(u, v, k):
            x, z = a * u * (1 - .07 * (1 - v * v)), b * v * (1 - .06 * (1 - u * u)); x, z = c * x + s * z, c * z - s * x
            f = max(0, (1 - abs(u) ** 2.4) * (1 - abs(v) ** 2.8)) ** .5; f = 1 - (1 - f) ** 2.3; y = mid + (hi - mid) * f if k > 0 else mid - (mid - lo) * f
            if dent and k > 0: d = y - dent(x, z); w = .012; y -= 0 if d < -w else d if d > w else (d + w) ** 2 / (4 * w)   # soft edge round the hollow
            return x, y, z
        for k in (1, -1): K.raw([[at(u, v * k, k) for v in g(26)] for u in g(20)], .003, mat, sm=70)
        e = [-1 + i / 7 for i in range(15)]; K.tube([at(*q, 0) for q in [(u, -1) for u in e[:-1]] + [(1, v) for v in e[:-1]] + [(-u, 1) for u in e[:-1]] + [(-1, -v) for v in e[:-1]]], .0055, trim, 7, True)
    pillow(.205, .300, .000, .066, .175, .05, "linen", "cloth"); pillow(.195, .285, .169, .246, .392, -.05, "cloth", "linen", head)
    return K

if __name__ == "__main__":
    bad = 0
    for n in sys.argv[1:] or FILES: bad += bool(FILES[n]().write("h_" + n, render=True))
    sys.exit(bad)
