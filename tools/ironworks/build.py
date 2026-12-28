"""Makes the model files in public/models from the scripts here. Only what changed is made again.

    python build.py                 the robots, the office and the city
    python build.py office          one of them: robots, office, city
    python build.py motion          the Mixamo movements (needs the two source files, see README.md)
    python build.py --check         and then check the robots (check.mjs)
    python build.py --all           make every part again

A part is made again when its Sculta source comes out different, so changing one model costs seconds. If a part fails, public/models is left alone."""
import hashlib, os, re, runpy, shutil, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); MODELS = os.path.join("..", "..", "public", "models")
if not sys.flags.utf8_mode: sys.exit(subprocess.run([sys.executable, "-X", "utf8", os.path.abspath(__file__), *sys.argv[1:]]).returncode)
os.chdir(HERE)
SETS = dict(robots=(["robots.py"], "robots"), office=(["office.py", "hq.py"], "props"), city=(["city.py"], "city")); NODE = shutil.which("node")
ORDER, PLACE = "rohv", "o_desks o_gear o_seats o_tables o_kitchen o_plants o_racks o_stations o_lab o_building o_outside o_shapes h_archive h_lobby h_work h_terrace h_signs h_details h_pillows v_vehicles v_green v_street v_roof v_water v_bridge v_far v_blocks v_ground".split() # parts finish in any order; packed in this one, the file is the same every time. In the office a later model replaces an earlier one of the same name
args = sys.argv[1:]; again, check = "--all" in args, "--check" in args; want = [a for a in args if not a.startswith("--")]; bad = [a for a in want if a not in (*SETS, "motion")]
if bad or "--help" in args: print(__doc__); sys.exit(2 if bad else 0)
os.makedirs("out", exist_ok=True); sys.path.insert(0, HERE); t0 = time.time()
sha = lambda *b: hashlib.sha1(b"\0".join(b)).hexdigest()
def load(p, mode="rb"):
    with open(p, mode) as f: return f.read()
def save(p, s):
    with open(p, "w") as f: f.write(s)
def run(*cmd):
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode: sys.exit(f"{' '.join(cmd[:4])} failed:\n{(p.stdout + p.stderr)[-1500:]}")

import sk
made, parts, whole = [], [], sk.Kit.write
def write(s, name, **_):                                                                    # stands in for Kit.write: leaves a part alone when its source is the same
    f, src = f"out/{name}", 'units("m")\n' + "\n".join(s.out) + "\n"; key = sha(src.encode()); parts.append(name)
    if not again and os.path.exists(f + ".glb") and (os.path.exists(f + ".key") and load(f + ".key", "r") == key or not os.path.exists(f + ".key") and os.path.exists(f + ".sculta") and load(f + ".sculta", "r") == src): save(f + ".key", key); return 0
    if os.path.exists(f + ".key"): os.remove(f + ".key")
    r = whole(s, name); made.append(name)
    if not r: save(f + ".key", key)
    return r
sk.Kit.write = write

for kind in [k for k in SETS if k in want or not want]:
    scripts, how = SETS[kind]; parts.clear(); made.clear()
    for f in scripts:
        for m in ("office", "hq"): sys.modules.pop(m, None)                                  # hq.py empties the list it shares with office.py
        sys.argv = [f]
        try: runpy.run_path(f, run_name="__main__")
        except SystemExit as e:
            if e.code: sys.exit(f"{f}: a part failed (see above). public/models is unchanged.")
    order = sorted(parts, key=lambda n: (ORDER.index(n[0]), PLACE.index(n) if n in PLACE else 99, n)); full, new, dst = f"out/full-{kind}.glb", f"out/iw-{kind}.glb", os.path.join(MODELS, f"iw-{kind}.glb"); drop = load("unused.txt", "r").strip() if kind == "office" else ""
    key = sha(*[load(f"out/{n}.glb") for n in order], load("pack.py"), load("simplify.mjs"), drop.encode(), load("robots.py") if kind == "robots" else b"")
    if again or not os.path.exists(new) or not os.path.exists(f"out/{kind}.key") or load(f"out/{kind}.key", "r") != key:
        if not os.path.exists("node_modules/meshoptimizer"): run(shutil.which("npm"), "install", "--prefix", ".", "--no-save", "--no-package-lock", "--ignore-scripts", "meshoptimizer@1.3.0")
        run(sys.executable, "-X", "utf8", "pack.py", "robots" if kind == "robots" else "props", full, *([] if kind == "robots" else order)); run(NODE, "simplify.mjs", full, new, how, drop); save(f"out/{kind}.key", key)
    same = os.path.exists(dst) and load(dst) == load(new)
    if not same: shutil.copyfile(new, dst)
    print(f"{kind}: {len(made)} of {len(parts)} parts made again{' (' + ', '.join(made[:8]) + ')' if made else ''}; iw-{kind}.glb {'is the same as before' if same else 'updated'}", flush=True)
if "motion" in want:
    src = [f"out/source/{n}.glb" for n in ("Xbot", "Soldier")]
    if not all(map(os.path.exists, src)): sys.exit("motion needs out/source/Xbot.glb and out/source/Soldier.glb, from examples/models/gltf in the three.js repository")
    run(sys.executable, "-X", "utf8", "motion.py", *src, os.path.join(MODELS, "iw-motion.glb")); print("motion: iw-motion.glb written")
print(f"{time.time() - t0:.0f} s")
if check: sys.exit(subprocess.run([NODE, "check.mjs"]).returncode)
