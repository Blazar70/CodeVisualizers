"""Retargets Mixamo clips onto the Ironworks robot skeleton and writes iw-motion.glb.
Robot rest pose: every joint unrotated, arms hanging straight down, facing +z. Each output track is a joint's local rotation.
    python motion.py <Xbot.glb> <Soldier.glb> <out.glb>"""
import sys
import json, struct, numpy as np
from scipy.spatial.transform import Rotation as R, Slerp

def load(path):
    b = open(path, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); bin_ = b[28 + n:]
    def acc(i):
        a = j["accessors"][i]; bv = j["bufferViews"][a["bufferView"]]; dt = {5126: "<f4", 5123: "<u2", 5121: "u1", 5125: "<u4"}[a["componentType"]]; k = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
        o = bv.get("byteOffset", 0) + a.get("byteOffset", 0); return np.frombuffer(bin_, dt, a["count"] * k, o).reshape(-1, k).astype(float)
    return j, acc

BONES = {  # robot joint: (parent, Mixamo bone)
    "pelvis": (None, "Hips"), "waist": ("pelvis", "Spine"), "chest": ("waist", "Spine2"), "neck": ("chest", "Neck"), "head": ("neck", "Head"),
    **{f"{k}{s}": (p + (s if p != "chest" and p != "pelvis" else ""), side + b) for s, side in (("L", "Right"), ("R", "Left"))   # the page calls the -x side L; Mixamo's Left is +x
       for k, p, b in (("clav", "chest", "Shoulder"), ("arm", "clav", "Arm"), ("fore", "arm", "ForeArm"), ("hand", "fore", "Hand"), ("leg", "pelvis", "UpLeg"), ("knee", "leg", "Leg"), ("foot", "knee", "Foot"), ("toe", "foot", "ToeBase"))}}

def world(j, acc, anim, times):
    """World matrices of every Mixamo bone at each time, plus the bind pose."""
    N = j["nodes"]; par = {c: i for i, n in enumerate(N) for c in n.get("children", [])}; tr = {}
    for c in anim["channels"]:
        s = anim["samplers"][c["sampler"]]; tr[(c["target"]["node"], c["target"]["path"])] = (acc(s["input"])[:, 0], acc(s["output"]))
    def loc(i, t):
        n = N[i]; T = np.array(n.get("translation", [0, 0, 0.])); q = np.array(n.get("rotation", [0, 0, 0, 1.])); S = np.array(n.get("scale", [1, 1, 1.]))
        if (i, "translation") in tr: k, v = tr[(i, "translation")]; T = np.array([np.interp(t, k, v[:, a]) for a in range(3)])
        if (i, "rotation") in tr: k, v = tr[(i, "rotation")]; q = Slerp(k, R.from_quat(v))(np.clip(t, k[0], k[-1])).as_quat() if len(k) > 1 else v[0]
        M = np.eye(4); M[:3, :3] = R.from_quat(q).as_matrix() * S; M[:3, 3] = T; return M
    def fk(t):
        W = {}
        def go(i):
            if i not in W: W[i] = (go(par[i]) if i in par else np.eye(4)) @ loc(i, t)
            return W[i]
        return {N[i]["name"].split(":")[-1]: go(i) for i in range(len(N))}
    return [fk(t) for t in times]

def rotm(M): u, _, v = np.linalg.svd(M[:3, :3]); return R.from_matrix(u @ v)
def bind(j, acc):
    s = j["skins"][0]; I = acc(s["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1); return {j["nodes"][n]["name"].split(":")[-1]: np.linalg.inv(I[k]) for k, n in enumerate(s["joints"])}

def retarget(path, names, fps=30):
    j, acc = load(path); B = bind(j, acc); out = {}
    # bind pose axes: up from hips to head, right hand to left hand = +x
    P = {k: M[:3, 3] for k, M in B.items()}; up = P["Head"] - P["Hips"]; up /= np.linalg.norm(up); x = P["LeftArm"] - P["RightArm"]; x -= up * (x @ up); x /= np.linalg.norm(x); C = R.from_matrix(np.array([x, up, np.cross(x, up)]))
    unit = np.linalg.norm(P["LeftUpLeg"] - P["LeftLeg"]) + np.linalg.norm(P["LeftLeg"] - P["LeftFoot"])                    # leg length: hip travel is stored in legs
    def adj(bone, a, b):  # robot limb hangs along -y; turn it onto the bind-pose bone
        d = C.apply(P[b] - P[a]); d /= np.linalg.norm(d); s = 1 if "Left" in bone else -1; A = R.from_euler("z", 90 * s, degrees=True); have = A.apply([0, -1, 0]); ax = np.cross(have, d); n = np.linalg.norm(ax)
        return (R.from_rotvec(ax / n * np.arcsin(min(1, n))) if n > 1e-6 else R.identity()) * A
    A = {k: R.identity() for k in BONES}
    for s, side in (("L", "Right"), ("R", "Left")):
        A["arm" + s] = adj(side, side + "Arm", side + "ForeArm"); A["fore" + s] = adj(side, side + "ForeArm", side + "Hand"); A["hand" + s] = adj(side, side + "Hand", side + "HandMiddle1")
    for a in j["animations"]:
        if a["name"] not in names: continue
        T = max(acc(s["input"]).max() for s in a["samplers"]); n = max(1, round(T * fps)); ts = np.linspace(0, T, n + 1); W = world(j, acc, a, ts); tracks = {k: [] for k in BONES}; hips = []
        J = R.from_matrix(np.eye(3))
        # the animated armature may sit in another frame than the bind pose: align it by its own up and hip axis at the first frame of the T-pose bind
        N = j["nodes"]; root = W[0]
        for w in W:
            G = {}
            for k, (p, b) in BONES.items():
                Q = rotm(w[b]); D = FRAME(path) * Q * rotm(B[b]).inv() * C.inv(); G[k] = D * A[k]
            for k, (p, b) in BONES.items(): tracks[k].append((G[p].inv() * G[k] if p else G[k]).as_quat())
            hips.append(FRAME(path).apply(w["Hips"][:3, 3]) / SCALE(path, w, unit))
        tr = {k: np.array(v) for k, v in tracks.items()}
        for v in tr.values():
            for i in range(1, len(v)):
                if v[i] @ v[i - 1] < 0: v[i] *= -1
        out[names[a["name"]]] = dict(t=ts, rot=tr, hips=np.array(hips))
    return out

_frame, _scale = {}, {}
def prep(path):
    """World axes of the animated scene (y up, facing +z) and its metres-per-leg."""
    j, acc = load(path); a = next(a for a in j["animations"] if a["name"].lower() == "idle"); w = world(j, acc, a, [0.])[0]; p = lambda b: w[b][:3, 3]
    toe = (p("LeftToeBase") - p("LeftFoot")) + (p("RightToeBase") - p("RightFoot")); toe[1] = 0; toe /= np.linalg.norm(toe); up = np.array([0, 1., 0]); print(path.split("/")[-1], "facing", toe.round(2), "hips y", p("Hips").round(3))
    F = np.array([0, 0, 1.]) if toe[2] > 0 else np.array([0, 0, -1.]); _frame[path] = R.from_matrix(np.array([np.cross(up, F), up, F]))
    _scale[path] = np.linalg.norm(p("LeftUpLeg") - p("LeftLeg")) + np.linalg.norm(p("LeftLeg") - p("LeftFoot"))
def FRAME(path): return _frame[path]
def SCALE(path, w, unit): return _scale[path]

if __name__ == "__main__":
    xb, so, dst = sys.argv[1:4]
    for p in (xb, so): prep(p)
    clips = {**retarget(xb, {"idle": "Idle", "walk": "Walk", "run": "Run", "agree": "Nod", "headShake": "No", "sad_pose": "Sad"}), **retarget(so, {"Idle": "Guard"})}
    names = list(BONES); buf = bytearray(); J = dict(asset=dict(version="2.0", generator="Ironworks motion.py; motion from Mixamo clips"), scene=0, scenes=[dict(nodes=[0])], nodes=[], accessors=[], bufferViews=[], animations=[])
    for k in names: J["nodes"].append({"name": k, **({"children": ch} if (ch := [i for i, c in enumerate(names) if BONES[c][0] == k]) else {})})
    def put(a, typ):
        a = np.asarray(a, "<f4"); J["bufferViews"].append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes)); buf.extend(a.tobytes()); d = dict(bufferView=len(J["bufferViews"]) - 1, componentType=5126, count=len(a), type=typ)
        if typ == "SCALAR": d.update(min=[float(a.min())], max=[float(a.max())])
        J["accessors"].append(d); return len(J["accessors"]) - 1
    for cn, c in clips.items():
        t = put(c["t"], "SCALAR"); ch, sm = [], []
        for i, k in enumerate(names): sm.append(dict(input=t, output=put(c["rot"][k], "VEC4"))); ch.append(dict(sampler=len(sm) - 1, target=dict(node=i, path="rotation")))
        sm.append(dict(input=t, output=put(c["hips"], "VEC3"))); ch.append(dict(sampler=len(sm) - 1, target=dict(node=0, path="translation"))); J["animations"].append(dict(name=cn, channels=ch, samplers=sm))
        e = lambda k: R.from_quat(c["rot"][k]).as_euler("xyz", degrees=True)
        print(f"{cn:6} {c['t'][-1]:.2f}s hips y {c['hips'][:,1].min():.2f}..{c['hips'][:,1].max():.2f} drift z {c['hips'][-1,2]-c['hips'][0,2]:.2f}", *(f"{k} {e(k).min(0).round().astype(int).tolist()}..{e(k).max(0).round().astype(int).tolist()}" for k in ("pelvis", "armL", "foreL", "legL", "kneeL", "footL")))
    J["buffers"] = [dict(byteLength=len(buf))]; js = json.dumps(J, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
    open(dst, "wb").write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(buf), 0x004E4942) + bytes(buf)); print(dst, len(buf) // 1024, "KB")
