"""The Ironworks crew: Claude, technician, runner, repair unit and survey drone. Each joint's parts are modelled around that joint, limbs hanging straight down, front = +z.
    python robots.py            writes out/robots.glb (joints are listed in SKEL, mirrored in the page)"""
import json
from sk import *

# joint offsets from their parent (metres). x is given for the +x side.
def skel(k, hipx=.17, shx=.425, legs=1., arms=1.):
    return dict(hipY=1.16 * k * legs, hipX=hipx * k, thigh=.50 * k * legs, shin=.52 * k * legs, ankle=.14 * k * legs, toe=.17 * k, waist=.08 * k, chest=.20 * k, clavX=.13 * k, clavY=.40 * k, shX=(shx - .13) * k, shY=.035 * k, neck=.50 * k, head=.10 * k, upper=.44 * k * arms, fore=.42 * k * arms, hand=k)
SKEL = dict(claude=skel(1), tech=skel(.76), runner=skel(.76, .15, .39, 1.05), repair=skel(.80, .20, .505, .96, 1.02))

def hand(K, path, m, k, big=1.):
    """Palm faces +z, fingers hang along -y, thumb on the -x side for m = 1. Three joints per finger, two in the thumb."""
    w = .036 * k * big; K.on(path + "/hand" + ("L" if m > 0 else "R")); P = Body([(-.155 * k, .148 * k * big, .050 * k, 3.4), (-.09 * k, .150 * k * big, .056 * k, 3.4), (-.02 * k, .105 * k * big, .058 * k, 3), (.012 * k, .085 * k, .056 * k, 2.4)])
    K.pod(P, "frame", r=.014 * k, rows=6); K.plate(P, -.142 * k, -.022 * k, 228, 312, .005 * k, .009 * k, "shell", 6, 8, .35, .3); K.plate(P, -.138 * k, -.05 * k, 50, 130, .003 * k, .008 * k, "rubber", 5, 6)
    K.disc(.034 * k, .068 * k, (0, .004 * k, 0), "metal", "x", 20)
    L = (.062 * k, .048 * k, .040 * k)
    for i in range(4):
        fk = (.94, 1.04, 1., .84)[i]
        for j, l in enumerate(L):
            l *= fk; K.on(f"{path}/f{i}{'abc'[j]}{'L' if m > 0 else 'R'}"); t = w * (1, .93, .86)[j]; F = Body([(-l + t * .30, t * .84, t * .84, 3), (-l * .5, t * .92, t * .92, 3), (-t * .30, t * .88, t * .88, 3)])
            K.disc(t * .44, t * 1.0, (0, 0, 0), "metal", "x", 14); K.pod(F, "frame" if j < 2 else "rubber", r=t * .22, n=16, rows=4); K.plate(F, -l + t * .30, -t * .42, 222, 318, .003 * k, .005 * k, "shell", 3, 4, .3, .3)
    for j, l in enumerate((.068 * k, .056 * k)):
        K.on(f"{path}/t{'ab'[j]}{'L' if m > 0 else 'R'}"); t = w * (1.1, 1.0)[j]; F = Body([(-l + t * .3, t * .86, t * .84, 3), (-l * .5, t * .95, t * .92, 3), (-t * .3, t * .88, t * .88, 3)])
        K.ball(t * .52, mat="metal", segs=14); K.pod(F, "frame" if j == 0 else "rubber", r=t * .24, n=16, rows=4); K.plate(F, -l + t * .32, -t * .45, 222, 318, .003 * k, .005 * k, "shell", 3, 4, .3, .3)

def joint(K, r, w, at=(0, 0, 0), k=1.):
    """Round hinge seen from the side: metal drum, coloured ring, hub with bolts."""
    K.disc(r, w, at, "frame", "x", 32, .012 * k)
    for sd in (-1, 1):
        x = at[0] + sd * w / 2; K.ring(r * .74, .006 * k, (x, at[1], at[2]), "accent", "x", 32, 6); K.disc(r * .5, .016 * k, (x + sd * .004 * k, at[1], at[2]), "metal", "x", 24)
        K.disc(r * .2, .012 * k, (x + sd * .014 * k, at[1], at[2]), "frame", "x", 6, .001)

def humanoid(K, name):
    J = SKEL[name]; k = J["hand"]; b = dict(claude=1., tech=.95, runner=.84, repair=1.22)[name]; on = lambda j: K.on(f"{name}/{j}")
    w = lambda v: v * k * b; h = lambda v: v * k
    # ---- hips
    on("pelvis"); P = Body([(h(-.13), w(.20), w(.20), 3), (h(-.07), w(.29), w(.26), 3.2), (h(.02), w(.33), w(.27), 3.2), (h(.085), w(.27), w(.23), 3)])
    K.pod(P, "frame", r=h(.025)); K.plate(P, h(-.115), h(.07), 52, 128, h(.012), h(.014), "shell"); K.plate(P, h(-.09), h(.07), 225, 315, h(.012), h(.014), "shell")
    K.ring(w(.125), h(.012), (0, h(.088), 0), "metal")
    for sd in (-1, 1): K.disc(w(.072), h(.05), (sd * (J["hipX"] - h(.075) * b), 0, 0), "metal", "x")
    # ---- waist: ribbed sleeve
    on("waist"); prof = [(0, h(-.012))]
    for i in range(6): y = h(-.012 + i * .031); R = .138 if i else .108; prof += [(w(R - .018), y), (w(R), y + h(.010)), (w(R), y + h(.018)), (w(R - .018), y + h(.028))]
    K.lathe(prof + [(0, prof[-1][1])], mat="rubber", segs=32)
    # ---- chest
    on("chest"); C = Body([(h(-.02), w(.31), w(.25), 3), (h(.06), w(.42), w(.32), 3.2), (h(.22), w(.57), w(.38), 3.2), (h(.34), w(.58), w(.37), 3.2), (h(.44), w(.44), w(.29), 3), (h(.485), w(.26), w(.22), 2.6)])
    K.pod(C, "frame", r=h(.03), n=40, rows=18); K.plate(C, h(.02), h(.445), 18, 162, h(.014), h(.018), "shell", 14, 22, .35, .5)
    K.plate(C, h(.03), h(.44), 200, 340, h(.012), h(.016), "shell", 12, 18, .35, .5); K.lathe([(w(.105), h(.455)), (w(.14), h(.47)), (w(.14), h(.495)), (w(.105), h(.505)), (w(.105), h(.455))], mat="metal")
    for sd in (0, 180):                                                                  # side vents between the front and back shells
        for i in range(4): K.line(C, [(h(.12 + i * .045), sd + a) for a in (-13, -5, 5, 13)], h(.007), "metal", h(.004))
    zc = C.at(h(.24), 90, h(.022))[2]
    K.lathe([(h(.078), h(-.05)), (h(.108), h(-.05)), (h(.108), h(.008)), (h(.098), h(.018)), (h(.084), h(.018)), (h(.078), h(.010)), (h(.078), h(-.05))], (0, h(.24), zc), "metal", "z", 40); K.disc(h(.079), h(.03), (0, h(.24), zc - h(.012)), "visor", "z", 36)
    if name == "claude":                                                                 # the core: a twelve-ray spark
        R = [(h(.060 if i % 4 == 0 else .050 if i % 4 == 2 else .016) * math.cos(TAU * i / 24), h(.060 if i % 4 == 0 else .050 if i % 4 == 2 else .016) * math.sin(TAU * i / 24)) for i in range(24)]; K.prism(R, h(.014), (0, h(.24), zc + h(.009)), "core")
    else: K.ring(h(.05), h(.008), (0, h(.24), zc + h(.006)), "core", "z"); K.disc(h(.022), h(.016), (0, h(.24), zc + h(.006)), "core", "z", 20)
    for sd in (-1, 1): K.line(C, [(h(.40), 90 - sd * 16), (h(.375), 90 - sd * 30), (h(.32), 90 - sd * 47), (h(.24), 90 - sd * 55), (h(.13), 90 - sd * 52)], h(.0055), "accent", h(.021))
    zb = C.at(h(.24), 270, h(.018))[2]                                                   # back: power pack with cooling fins and two light bars
    B = Body([(h(.07), w(.24), h(.10), 4), (h(.16), w(.32), h(.13), 4), (h(.36), w(.32), h(.13), 4), (h(.42), w(.24), h(.09), 4)]); at = (0, 0, zb - h(.02)); K.pod(B, "shell2", r=h(.02), at=at)
    for i in range(6): K.box(w(.19), h(.012), h(.03), (0, h(.155 + i * .038), zb - h(.088)), "frame", h(.004))
    for sd in (-1, 1): K.box(h(.014), h(.19), h(.014), (sd * w(.125), h(.25), zb - h(.084)), "glow", h(.005))
    # ---- neck and head
    on("neck"); K.lathe([(0, h(-.05)), (w(.075), h(-.05)), (w(.075), h(-.02)), (w(.062), h(-.012)), (w(.072), h(.004)), (w(.062), h(.018)), (w(.072), h(.034)), (w(.062), h(.048)), (w(.070), h(.062)), (w(.070), h(.12)), (0, h(.12))], mat="rubber")
    on("head"); HEADS[name](K, name, k, h)
    # ---- arms
    for s, sd in (("L", -1), ("R", 1)):
        on("clav" + s); x = J["shX"]; q = [(sd * h(.0), 0, 0), (sd * x * .55, h(.012), 0), (sd * x, J["shY"], 0)]; K.tube(curve(q, 8), w(.066), "frame", 18)
        for i in range(3): K.ring(w(.066), h(.009), (sd * (x - w(.115) - i * h(.026)), h(.018), 0), "rubber", "x")
        on("arm" + s); r = w(.112); K.ball(w(.082), mat="metal")
        cap = lambda R, a0, a1, e0, e1, mat, t: K.raw([[(sd * R * math.cos(math.radians(e)) * math.cos(math.radians(a)), R * math.sin(math.radians(e)), R * math.cos(math.radians(e)) * math.sin(math.radians(a))) for a in np.linspace(a0, a1, 17)] for e in np.linspace(e0, e1, 10)], t, mat)
        cap(r, -82, 82, -38, 74, "shell", h(.016)); cap(r + h(.011), -60, 60, 2, 14, "accent", h(.008))
        U = Body([(-J["upper"] + h(.075), w(.108), w(.118), 3), (-J["upper"] * .55, w(.136), w(.146), 3), (h(-.075), w(.112), w(.124), 2.8)]); K.pod(U, "frame", r=h(.02)); K.plate(U, -J["upper"] + h(.10), h(-.125), -78 if sd > 0 else 102, 78 if sd > 0 else 258, h(.012), h(.014), "shell")
        on("fore" + s); joint(K, w(.066), w(.122), k=k); F = Body([(-J["fore"] + h(.055), w(.090), w(.096), 3), (-J["fore"] * .62, w(.136), w(.142), 3), (-J["fore"] * .30, w(.150), w(.158), 3), (h(-.055), w(.112), w(.12), 2.8)])
        K.pod(F, "frame", r=h(.02)); K.plate(F, -J["fore"] + h(.085), h(-.085), -84 if sd > 0 else 96, 84 if sd > 0 else 264, h(.012), h(.015), "shell", 10, 12); K.plate(F, -J["fore"] + h(.12), h(-.115), 170 if sd > 0 else -10, 190 if sd > 0 else 10, h(.004), h(.010), "shell2", 6, 5)
        K.line(F, [(y, 0 if sd > 0 else 180) for y in np.linspace(-J["fore"] + h(.125), h(-.135), 7)], h(.0065), "glow", h(.021)); K.disc(w(.050), h(.022), (0, -J["fore"] + h(.045), 0), "metal"); K.disc(w(.043), h(.03), (0, -J["fore"] + h(.026), 0), "rubber")
        hand(K, name, -sd, k, 1.14 if name == "repair" else 1.)
    # ---- legs
    for s, sd in (("L", -1), ("R", 1)):
        t, q = J["thigh"], J["shin"]; on("leg" + s); K.ball(w(.078), mat="metal"); T = Body([(-t + h(.075), w(.136), w(.150), 3), (-t * .60, w(.176), w(.196), 3), (-t * .28, w(.194), w(.218), 3), (h(-.045), w(.150), w(.17), 2.6)])
        K.pod(T, "frame", r=h(.025)); K.plate(T, -t + h(.10), h(-.085), 22, 158, h(.013), h(.015), "shell", 10, 14); K.plate(T, -t + h(.12), h(-.11), 205, 335, h(.011), h(.013), "shell2", 8, 12)
        K.line(T, [(y, 0 if sd > 0 else 180) for y in np.linspace(-t + h(.13), h(-.13), 7)], h(.0065), "glow", h(.004))
        on("knee" + s); joint(K, w(.080), w(.146), k=k); K.raw([[(w(.058) * u * (1 - .18 * v * v), w(.078) * v, w(.084) + h(.020) - w(.030) * u * u - w(.034) * v * v) for u in np.linspace(-1, 1, 9)] for v in np.linspace(-1, 1, 9)], h(.014), "accent" if name != "repair" else "shell2")
        G = Body([(-q + h(.075), w(.098), w(.110), 3, 0, 0), (-q * .66, w(.128), w(.146), 3, 0, h(-.004)), (-q * .34, w(.158), w(.190), 3, 0, h(-.012)), (h(-.055), w(.126), w(.140), 2.8)]); K.pod(G, "frame", r=h(.022)); K.plate(G, -q + h(.10), h(-.105), 14, 166, h(.013), h(.015), "shell", 10, 14); K.plate(G, -q * .74, h(-.115), 208, 332, h(.010), h(.013), "shell2", 8, 12)
        for e in (-1, 1): K.rod((e * w(.036), -q * .60, -w(.085)), (e * w(.036), -q + h(.03), -w(.062)), h(.011), "metal")
        on("foot" + s); a = J["ankle"]; K.ball(w(.058), mat="metal"); K.lathe([(w(.066), h(-.052)), (w(.072), h(-.03)), (w(.062), h(.004)), (w(.054), h(.004)), (w(.054), h(-.052)), (w(.066), h(-.052))], mat="rubber")
        z1 = J["toe"] - h(.006); foot = lambda z, wd, top: (z, wd, top + a - h(.03), 3.4, 0, (top - a + h(.03)) / 2)      # keeps the underside flat, just above the sole
        X = Body([foot(-h(.135), w(.125), h(-.055)), foot(-h(.06), w(.155), h(-.018)), foot(h(.03), w(.168), h(-.022)), foot(z1, w(.166), h(-.068))], "z"); K.pod(X, "shell", r=h(.022), rows=10)
        sole = lambda z, wd: (z, wd, h(.034), 5, 0, -a + h(.017)); K.pod(Body([sole(-h(.142), w(.120)), sole(-h(.06), w(.158)), sole(z1, w(.172))], "z"), "rubber", r=h(.012), rows=6)
        K.box(w(.07), h(.016), h(.07), (0, h(-.030), h(.075)), "accent", h(.006), (24, 0, 0))
        on("toe" + s); y = -a + h(.052); K.disc(h(.028), w(.150), (0, -a + h(.036), 0), "rubber", "x", 20); K.pod(Body([(h(.002), w(.164), h(.062), 3.4, 0, y - h(.0)), (h(.06), w(.156), h(.054), 3.2, 0, y - h(.006)), (h(.118), w(.120), h(.040), 2.8, 0, y - h(.013))], "z"), "shell", r=h(.016), rows=6)
        K.pod(Body([(h(.0), w(.170), h(.030), 5, 0, -a + h(.015)), (h(.07), w(.160), h(.030), 4.5, 0, -a + h(.015)), (h(.126), w(.122), h(.030), 3.6, 0, -a + h(.016))], "z"), "rubber", r=h(.011), rows=5)

def eyes(K, name, S, y, a, wy, wa, k, off, at=(0, 0, 0)):
    """Two lit lenses lying on the visor. Each has its own joint at its centre so it can blink."""
    for s, sd in (("L", 1), ("R", -1)):
        c = np.array(S.at(y, 90 + sd * a, off)) + at; K.on(f"{name}/eye{s}"); K.plate(S, y - wy, y + wy, 90 + sd * a - wa, 90 + sd * a + wa, off, .006 * k, "eye", 8, 8, .8, 0, tuple(np.array(at) - c)); EYES.setdefault(name, {})[s] = [round(float(v), 4) for v in c]
EYES = {}

def ears(K, x, y, z, r, k, glow=True):
    for sd in (-1, 1):
        K.lathe([(0, -.03 * k), (r, -.03 * k), (r * 1.04, 0), (r * .94, .018 * k), (r * .70, .024 * k), (r * .66, .012 * k), (0, .012 * k)] if sd > 0 else [(0, -.012 * k), (r * .66, -.012 * k), (r * .70, -.024 * k), (r * .94, -.018 * k), (r * 1.04, 0), (r, .03 * k), (0, .03 * k)], (sd * x, y, z), "accent", "x", 32)
        K.disc(r * .46, .02 * k, (sd * (x + .012 * k), y, z), "metal", "x", 24)
        if glow: K.ring(r * .60, .005 * k, (sd * (x + .016 * k), y, z), "glow", "x", 28, 6)

def antenna(K, name, at, k, mat="metal", side=0):
    K.disc(.018 * k, .022 * k, at, "frame"); K.on(f"{name}/ant"); K.lathe([(0, 0), (.008 * k, 0), (.006 * k, .06 * k), (.004 * k, .12 * k), (0, .12 * k)], mat=mat, segs=12); K.on(f"{name}/tip"); K.ball(.017 * k, mat="eye", segs=14); ANT[name] = [round(float(v), 4) for v in at]
ANT = {}

def head_claude(K, name, k, h):
    H = Body([(h(-.02), h(.24), h(.24), 2.8, 0, h(.01)), (h(.05), h(.38), h(.37), 2.9, 0, h(.01)), (h(.17), h(.445), h(.425), 3, 0, 0), (h(.29), h(.42), h(.41), 2.9, 0, h(-.005)), (h(.385), h(.27), h(.27), 2.5, 0, h(-.012)), (h(.41), h(.14), h(.14), 2.2, 0, h(-.014))])
    K.pod(H, "shell", r=h(.02), n=44, rows=22); K.plate(H, h(.075), h(.305), 24, 156, h(.004), h(.012), "visor", 12, 22, .5, .9); K.line(H, [(h(.19) + h(.128) * math.sin(t), 90 + 71 * math.cos(t) * math.sqrt(1 - .28 * math.sin(t) ** 2)) for t in np.linspace(0, TAU, 49)[:-1]], h(.006), "frame", h(.002), True)
    ears(K, h(.222), h(.175), h(-.02), h(.078), k)
    K.raw([[(h(.026) * u, *np.array(H.at(y, 270 if back else 90, h(.006)))[1:]) for u in (-1, -.5, 0, .5, 1)] for y, back in [(h(v), 0) for v in (.335, .36, .38, .40)] + [(h(v), 1) for v in (.40, .37, .33, .27, .2, .13)]], h(.01), "accent")
    for i in range(3): K.box(h(.07 - i * .012), h(.008), h(.012), (0, h(.052 - i * .017), H.at(h(.052 - i * .017), 90)[2]), "frame", h(.003))
    antenna(K, name, (h(.10), h(.375), h(-.06)), k); eyes(K, name, H, h(.195), 21, h(.052), 8.2, k, h(.0125))

def head_tech(K, name, k, h):
    H = Body([(h(-.01), h(.22), h(.24), 2.8, 0, h(.01)), (h(.07), h(.36), h(.36), 3.2, 0, h(.01)), (h(.19), h(.40), h(.40), 3.4), (h(.31), h(.38), h(.38), 3.2), (h(.385), h(.26), h(.27), 2.6)])
    K.pod(H, "shell", r=h(.03), n=40, rows=18); K.plate(H, h(.085), h(.265), 30, 150, h(.004), h(.012), "visor", 10, 20, .6, .9); K.plate(H, h(.285), h(.34), 40, 140, h(.010), h(.012), "accent", 5, 14, .5, .5); ears(K, h(.20), h(.18), 0, h(.074), k)
    K.tube(curve([(sd * h(.205) * math.cos(t), h(.20) + h(.225) * math.sin(t), h(-.01)) for sd, t in ((1, .35), (1, .9), (1, PI / 2), (-1, .9), (-1, .35))], 24), h(.014), "frame", 10); K.cable([(h(.215), h(.13), h(.03)), (h(.20), h(.05), h(.14)), (h(.10), h(.03), h(.21))], h(.007), "frame"); K.ball(h(.014), (h(.10), h(.03), h(.21)), "rubber", 12)
    antenna(K, name, (h(-.13), h(.36), h(-.04)), k); eyes(K, name, H, h(.175), 20, h(.040), 8, k, h(.0125))

def head_runner(K, name, k, h):
    H = Body([(h(-.01), h(.18), h(.22), 2.6, 0, h(.02)), (h(.06), h(.29), h(.36), 2.6, 0, h(.02)), (h(.18), h(.34), h(.42), 2.5, 0, h(-.005)), (h(.28), h(.31), h(.40), 2.4, 0, h(-.03)), (h(.35), h(.18), h(.26), 2.2, 0, h(-.05))])
    K.pod(H, "shell", r=h(.03), n=40, rows=18); K.plate(H, h(.12), h(.235), 22, 158, h(.004), h(.012), "visor", 8, 22, .5, .9)
    for sd in (-1, 0, 1): K.raw([[(sd * h(.062) + h(.007) * u, h(.30 + .055 * math.sin(PI * t) - abs(sd) * .018) + h(.05) * v * math.sin(PI * min(1, t * 1.1)), h(.13 - .36 * t)) for v in (0, .5, 1)] for t in np.linspace(.04, .9, 14) for u in (0,)], h(.012), "accent")
    ears(K, h(.166), h(.17), h(-.03), h(.056), k); antenna(K, name, (0, h(.30), h(-.20)), k); eyes(K, name, H, h(.178), 22, h(.027), 11, k, h(.0125))

def head_repair(K, name, k, h):
    H = Body([(h(-.02), h(.30), h(.28), 4, 0, h(.01)), (h(.04), h(.42), h(.36), 4.5), (h(.20), h(.45), h(.38), 4.8), (h(.31), h(.42), h(.35), 4.5), (h(.345), h(.34), h(.28), 4)])
    K.pod(H, "shell", r=h(.03), n=44, rows=16); K.plate(H, h(.10), h(.25), 46, 134, h(.006), h(.014), "visor", 10, 16, .3, .8); K.line(H, [(h(.175) + h(.092) * math.copysign(abs(math.sin(t)) ** .6, math.sin(t)), 90 + 49 * math.copysign(abs(math.cos(t)) ** .5, math.cos(t))) for t in np.linspace(0, TAU, 45)[:-1]], h(.010), "metal", h(.006), True)
    K.box(h(.46), h(.034), h(.14), (0, h(.295), h(.165)), "accent", h(.014), (8, 0, 0)); ears(K, h(.225), h(.15), h(-.01), h(.070), k, False)
    for sd in (-1, 1): K.disc(h(.045), h(.05), (sd * h(.12), h(.045), h(.17)), "metal", "z", 20); K.disc(h(.032), h(.03), (sd * h(.12), h(.045), h(.19)), "rubber", "z", 20)
    K.disc(h(.036), h(.05), (h(-.15), h(.365), h(-.03)), "frame"); K.ball(h(.034), (h(-.15), h(.395), h(-.03)), "core", 16); antenna(K, name, (h(.15), h(.345), h(-.06)), k); eyes(K, name, H, h(.175), 17, h(.034), 9.5, k, h(.015))
HEADS = dict(claude=head_claude, tech=head_tech, runner=head_runner, repair=head_repair)

def backarm(K, name="repair"):
    k = .80
    for j, L in (("b0", .56), ("b1", .54)):
        K.on(f"{name}/{j}"); joint(K, .070, .11, k=k); A = Body([(.06, .085, .10, 3), (L * .5, .10, .118, 3.2), (L - .06, .075, .088, 3)]); K.pod(A, "shell", r=.016); K.line(A, [(y, 0) for y in np.linspace(.12, L - .12, 5)], .005, "glow", .004); K.rod((0, .08, -.066), (0, L - .06, -.052), .010, "metal")
    K.on(f"{name}/b2"); joint(K, .055, .09, k=k); K.disc(.042, .07, (0, .07, 0), "metal"); K.disc(.056, .03, (0, .115, 0), "frame"); K.ball(.026, (0, .13, .03), "eye", 14)
    for sd, j in ((-1, "cL"), (1, "cR")): K.on(f"{name}/{j}"); K.disc(.018, .05, mat="metal", axis="z", segs=14); K.raw([[(sd * (.012 + .034 * math.sin(PI * t * .9)), .13 * t, .022 * u) for u in (-1, -.3, .3, 1)] for t in np.linspace(0, 1, 9)], .016, "accent")

def drone(K):
    n = "drone"; K.on(f"{n}/body"); B = Body([(-.10, .30, .30, 2.6), (-.05, .50, .46, 2.8), (.02, .56, .52, 2.9), (.085, .40, .38, 2.7), (.115, .22, .22, 2.4)]); K.pod(B, "shell", r=.02, n=44, rows=12); K.line(B, [(-.012, a) for a in range(0, 360, 10)], .010, "frame", .002, True); K.line(B, [(.03, a) for a in range(35, 146, 10)], .006, "glow", .003)
    K.lathe([(.05, .10), (.085, .10), (.09, .125), (.07, .14), (.05, .14), (.05, .10)], mat="accent")
    for x in (-1, 1):
        for z in (-1, 1):
            c = (x * .50, .05, z * .42); K.tube(curve([(x * .20, 0, z * .17), (x * .36, .035, z * .30), (c[0], .03, c[2])], 10), .024, "frame", 12)
            K.lathe([(.245, -.035), (.262, -.045), (.276, -.03), (.278, .02), (.268, .036), (.252, .030), (.245, .0), (.245, -.035)], c, "shell2", segs=48); K.ring(.271, .006, (c[0], c[1] + .034, c[2]), "accent", segs=48); K.lathe([(0, -.05), (.036, -.05), (.044, -.02), (.036, .012), (0, .02)], c, "metal", segs=20)
            for a in (0, 120, 240): t = math.radians(a + 15); K.rod((c[0] + .03 * math.cos(t), c[1] - .03, c[2] + .03 * math.sin(t)), (c[0] + .25 * math.cos(t), c[1] - .025, c[2] + .25 * math.sin(t)), .007, "frame", 6)
    K.on(f"{n}/rotor")
    for a in (0, 120, 240):
        t = math.radians(a); d, e = np.array([math.cos(t), 0, math.sin(t)]), np.array([-math.sin(t), 0, math.cos(t)]); K.raw([[tuple(d * r + e * .024 * u * (1.1 - r * 1.6) + np.array([0, .012 * u, 0])) for u in (-1, 0, 1)] for r in np.linspace(.03, .232, 7)], .005, "frame")
    K.disc(.03, .03, (0, .006, 0), "accent")
    K.on(f"{n}/head"); K.ball(.150, mat="shell2", segs=32); K.lathe([(0, .05), (.128, .05), (.136, .10), (.122, .135), (.108, .128), (.100, .11), (0, .11)], (0, 0, 0), "frame", "z", 40); K.disc(.104, .02, (0, 0, .116), "visor", "z", 36)
    E = Body([(-.2, .4, .26, 2), (.2, .4, .26, 2)])
    K.on(f"{n}/eyeL"); K.ring(.066, .011, (0, 0, 0), "eye", "z", 36); K.disc(.032, .012, (0, 0, 0), "eye", "z", 28); EYES[n] = dict(L=[0, 0, .130])
    for sd in (-1, 1): K.on(f"{n}/head"); K.disc(.05, .03, (sd * .152, 0, 0), "accent", "x", 24)
    for s, sd in (("L", -1), ("R", 1)):
        K.on(f"{n}/arm{s}"); K.ball(.036, mat="metal"); K.pod(Body([(-.17, .040, .044, 3), (-.09, .052, .056, 3), (-.02, .042, .046, 3)]), "shell", r=.01)
        K.on(f"{n}/fore{s}"); joint(K, .030, .056, k=.6); K.pod(Body([(-.17, .034, .038, 3), (-.08, .046, .050, 3), (-.022, .036, .04, 3)]), "shell", r=.01); K.disc(.030, .02, (0, -.18, 0), "metal")
        for i in range(3):
            K.on(f"{n}/c{i}{s}"); K.disc(.010, .022, mat="metal", axis="x", segs=12); K.raw([[(.011 * u, -.085 * t, .014 * math.sin(PI * t) - .004) for u in (-1, 0, 1)] for t in np.linspace(0, 1, 8)], .010, "rubber")
    antenna(K, n, (0, .128, -.05), .8)

if __name__ == "__main__":
    import concurrent.futures as cf
    kits = {}
    for n in SKEL: kits[n] = Kit(); humanoid(kits[n], n)
    backarm(kits["repair"]); kits["drone"] = Kit(); drone(kits["drone"])
    with cf.ThreadPoolExecutor(5) as ex: res = list(ex.map(lambda kv: kv[1].write("r_" + kv[0]), kits.items()))
    json.dump(dict(skel=SKEL, eyes=EYES, ant=ANT), open("out/robots.json", "w")); sys.exit(max(res))
