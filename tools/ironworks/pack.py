"""Packs Sculta's GLB files for the page.
    python pack.py robots <out.glb>          one mesh per robot, one primitive per material, joints as vertex attribute, skeleton in the extras
    python pack.py props <out.glb> a b c ..  one mesh per prop, one primitive per material"""
import sys
import json, struct, numpy as np
from scipy.spatial.transform import Rotation as R

def read(path):
    """[(group path, material, positions, normals, indices)] in scene axes."""
    b = open(path, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; out = []
    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; dt = {5126: "<f4", 5123: "<u2", 5125: "<u4", 5121: "u1", 5122: "<i2", 5120: "i1"}[a["componentType"]]; k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]; o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        st = v.get("byteStride", 0); s = np.dtype(dt).itemsize * k
        if st and st != s: return np.stack([np.frombuffer(B, dt, k, o + r * st) for r in range(a["count"])]).astype(float)
        return np.frombuffer(B, dt, a["count"] * k, o).reshape(-1, k)
    def go(i, M, names):
        nd = j["nodes"][i]; m = np.eye(4)
        if "matrix" in nd: m = np.array(nd["matrix"]).reshape(4, 4).T
        else: m[:3, :3] = R.from_quat(nd.get("rotation", [0, 0, 0, 1])).as_matrix() * np.array(nd.get("scale", [1, 1, 1])); m[:3, 3] = nd.get("translation", [0, 0, 0])
        M = M @ m
        if "mesh" in nd:
            for p in j["meshes"][nd["mesh"]]["primitives"]:
                v = acc(p["attributes"]["POSITION"]) @ M[:3, :3].T + M[:3, 3]; nn = acc(p["attributes"]["NORMAL"]) @ np.linalg.inv(M[:3, :3]); nn = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
                ix = acc(p["indices"])[:, 0].astype(int); ix = ix.reshape(-1, 3)[:, ::-1].ravel() if np.linalg.det(M[:3, :3]) < 0 else ix; out.append(("/".join(names), j["materials"][p["material"]]["name"], v, nn, ix))
            names = names  # the mesh node itself carries the part name, not a group
        for c in nd.get("children", []): go(c, M, names if "mesh" in j["nodes"][c] else names + [j["nodes"][c].get("name", "")])
    for r in j["scenes"][0]["nodes"]: go(r, np.eye(4), [] if "mesh" in j["nodes"][r] else [j["nodes"][r].get("name", "")])
    return out

class Glb:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version="2.0", generator="Ironworks pack.py; modelled in Sculta"), extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[]); s.m = {}
    def acc(s, a, typ, ct, target, norm=False, box=False, stride=None):
        while len(s.b) % 4: s.b.append(0)
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=a.nbytes, target=target)
        if stride: v["byteStride"] = stride
        s.j["bufferViews"].append(v); s.b += a.tobytes(); d = dict(bufferView=len(s.j["bufferViews"]) - 1, componentType=ct, count=len(a), type=typ)
        if norm: d["normalized"] = True
        if box: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        s.j["accessors"].append(d); return len(s.j["accessors"]) - 1
    def mesh(s, name, prims, extras=None):
        P = []
        for mat, v, n, ix, jt in prims:
            q = np.round(np.c_[v / .0002, n * 0]) if False else None
            key = np.c_[np.round(v, 5), np.round(n, 2)] if jt is None else np.c_[np.round(v, 5), np.round(n, 2), jt]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v, n, ix = v[first], n[first], inv.ravel()[ix]
            nn = np.zeros((len(n), 4), "i1"); nn[:, :3] = np.round(n * 127); A = dict(POSITION=s.acc(v.astype("<f4"), "VEC3", 5126, 34962, box=True)); V = dict(bufferView=None)
            a = s.acc(nn, "VEC3", 5120, 34962, True, stride=4); s.j["accessors"][a]["type"] = "VEC3"; A["NORMAL"] = a
            if jt is not None: jj = np.zeros((len(v), 4), "u1"); jj[:, 0] = jt[first]; w = np.zeros((len(v), 4), "u1"); w[:, 0] = 255; A["JOINTS_0"] = s.acc(jj, "VEC4", 5121, 34962); A["WEIGHTS_0"] = s.acc(w, "VEC4", 5121, 34962, True)
            if mat not in s.m: s.m[mat] = len(s.j["materials"]); s.j["materials"].append(dict(name=mat))
            P.append(dict(attributes=A, indices=s.acc(ix.astype("<u2" if len(v) < 65535 else "<u4"), "SCALAR", 5123 if len(v) < 65535 else 5125, 34963), material=s.m[mat]))
        s.j["meshes"].append(dict(name=name, primitives=P)); s.j["nodes"].append(dict(name=name, mesh=len(s.j["meshes"]) - 1, **({"extras": extras} if extras else {}))); s.j["scenes"][0]["nodes"].append(len(s.j["nodes"]) - 1)
    def save(s, path):
        while len(s.b) % 4: s.b.append(0)
        s.j["buffers"] = [dict(byteLength=len(s.b))]; js = json.dumps(s.j, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4); open(path, "wb").write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(s.b)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(s.b), 0x004E4942) + bytes(s.b)); print(path, f"{len(s.b) / 1e6:.2f} MB")

def join(items, jt=False):
    """Merge pieces that share a material."""
    by = {}
    for mat, v, n, ix, j in items: by.setdefault(mat, []).append((v, n, ix, j))
    out = []
    for mat, L in sorted(by.items()):
        o, I = 0, []
        for v, n, ix, j in L: I.append(ix + o); o += len(v)
        out.append((mat, np.concatenate([l[0] for l in L]), np.concatenate([l[1] for l in L]), np.concatenate(I), np.concatenate([np.full(len(l[0]), l[3]) for l in L]) if jt else None))
    return out

def joints(name, D):
    """Ordered joint list: (name, parent, offset, rest rotation)."""
    J = D["skel"][name]; e, a = D["eyes"][name], D["ant"][name]; k = J["hand"]; L = [("rig", None, (0, 0, 0)), ("pelvis", "rig", (0, J["hipY"], 0)), ("waist", "pelvis", (0, J["waist"], 0)), ("chest", "waist", (0, J["chest"], 0)), ("neck", "chest", (0, J["neck"], 0)), ("head", "neck", (0, J["head"], 0)),
        ("eyeL", "head", e["L"]), ("eyeR", "head", e["R"]), ("ant", "head", a), ("tip", "ant", (0, .13 * k, 0))]; big = 1.14 if name == "repair" else 1.
    for s, sd in (("L", -1), ("R", 1)):
        m = -sd; L += [("clav" + s, "chest", (sd * J["clavX"], J["clavY"], 0)), ("arm" + s, "clav" + s, (sd * J["shX"], J["shY"], 0)), ("fore" + s, "arm" + s, (0, -J["upper"], 0)), ("hand" + s, "fore" + s, (0, -J["fore"], 0)), ("palm" + s, "hand" + s, (0, 0, 0), R.from_euler("y", 90 * m, degrees=True))]
        for i in range(4):
            fk = (.94, 1.04, 1., .84)[i]; L += [(f"f{i}a{s}", "palm" + s, ((-.054 + i * .036) * k * big * m, -.158 * k, 0)), (f"f{i}b{s}", f"f{i}a{s}", (0, -.062 * k * fk, 0)), (f"f{i}c{s}", f"f{i}b{s}", (0, -.048 * k * fk, 0))]
        L += [("ta" + s, "palm" + s, (-.080 * k * big * m, -.050 * k, .016 * k), R.from_euler("z", -36 * m, degrees=True) * R.from_euler("y", 58 * m, degrees=True)), ("tb" + s, "ta" + s, (0, -.068 * k, 0)),
              ("leg" + s, "pelvis", (sd * J["hipX"], 0, 0)), ("knee" + s, "leg" + s, (0, -J["thigh"], 0)), ("foot" + s, "knee" + s, (0, -J["shin"], 0)), ("toe" + s, "foot" + s, (0, -J["ankle"] + .035 * k, J["toe"]))]
    if name == "repair": L += [("b0", "chest", (0, .36, -.26)), ("b1", "b0", (0, .56, 0)), ("b2", "b1", (0, .54, 0)), ("cL", "b2", (-.02, .135, 0)), ("cR", "b2", (.02, .135, 0))]
    return L
def joints_drone(D):
    L = [("rig", None, (0, 0, 0)), ("body", "rig", (0, 0, 0)), ("head", "body", (0, -.12, .16)), ("eyeL", "head", D["eyes"]["drone"]["L"]), ("ant", "body", D["ant"]["drone"]), ("tip", "ant", (0, .104, 0))] + [(f"rot{i}", "body", (x * .50, .072, z * .42)) for i, (x, z) in enumerate(((-1, -1), (-1, 1), (1, -1), (1, 1)))]
    for s, sd in (("L", -1), ("R", 1)):
        L += [("arm" + s, "body", (sd * .20, -.12, .10)), ("fore" + s, "arm" + s, (0, -.19, 0))]
        for i in range(3): q = R.from_euler("y", 120 * i, degrees=True); L.append((f"c{i}{s}", "fore" + s, tuple(q.apply([0, -.19, .020])), q))
    return L

if __name__ == "__main__":
    kind, dst = sys.argv[1:3]; G = Glb()
    if kind == "robots":
        D = json.load(open("out/robots.json"))
        for name in ("claude", "tech", "runner", "repair", "drone"):
            L = joints_drone(D) if name == "drone" else joints(name, D); idx = {l[0]: i for i, l in enumerate(L)}; W = []
            for l in L: q = l[3] if len(l) > 3 else R.identity(); pq, pp = W[idx[l[1]]] if l[1] else (R.identity(), np.zeros(3)); W.append((pq * q, pp + pq.apply(l[2])))
            items = []
            for path, mat, v, n, ix in read(f"out/r_{name}.glb"):
                j = path.split("/")[-1]; to = {"rotor": ["rot0", "rot1", "rot2", "rot3"], "handL": ["palmL"], "handR": ["palmR"]}.get(j, [j])
                if j[:3] == "toe": v = v + [0, D["skel"][name]["ankle"] - .035 * D["skel"][name]["hand"], 0]     # the toe bends just above the sole
                for t in to: q, p = W[idx[t]]; items.append((mat, q.apply(v) + p, q.apply(n), ix, idx[t]))
            prims = join(items, True); G.mesh(name, prims, dict(joints=[dict(n=l[0], p=idx[l[1]] if l[1] else -1, t=[round(float(c), 5) for c in l[2]], **({"q": [round(float(c), 6) for c in l[3].as_quat()]} if len(l) > 3 else {})) for l in L], dims=D["skel"].get(name, {})))
            print(f"  {name}: {sum(len(p[3]) for p in prims) // 3} triangles, {len(prims)} materials, {len(L)} joints")
    else:
        for f in sys.argv[3:]:
            by = {}
            for path, mat, v, n, ix in read(f"out/{f}.glb"): by.setdefault(path.split("/")[0], []).append((mat, v, n, ix, 0))
            for prop, items in by.items(): G.mesh(prop, join(items))
        T = sum(s["count"] for m in G.j["meshes"] for p in m["primitives"] for s in [G.j["accessors"][p["indices"]]]) // 3; print(f"  {len(G.j['meshes'])} props, {T} triangles")
    G.save(dst)
