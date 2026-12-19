"""Confere, pela caixa envolvente das malhas, se as pecas cabem na mesa de destino e se a torre de purga encosta nelas."""
import zipfile, sys, os, re, json, math
pasta = sys.argv[1]
DEST = {"Anycubic_Kobra_X": 260, "Flashforge_AD5X": 220, "Flashforge_Creator_5": 256}
def mat(s): 
    v = [float(x) for x in s.split()] if s else None
    return v if v and len(v) == 12 else None
def aplica(cx, m):
    if cx is None: return None
    if m is None: return cx
    mn = [1e18] * 3; mx = [-1e18] * 3
    for x in (cx[0], cx[3]):
        for y in (cx[1], cx[4]):
            for z in (cx[2], cx[5]):
                p = [x * m[0] + y * m[3] + z * m[6] + m[9], x * m[1] + y * m[4] + z * m[7] + m[10], x * m[2] + y * m[5] + z * m[8] + m[11]]
                for i in range(3): mn[i] = min(mn[i], p[i]); mx[i] = max(mx[i], p[i])
    return mn + mx
def junta(a, b):
    if a is None: return b
    if b is None: return a
    return [min(a[i], b[i]) for i in range(3)] + [max(a[i + 3], b[i + 3]) for i in range(3)]
def caixas_malha(z, nome):
    res = {}; atual = None; resto = ""
    rx = re.compile(r'<object\b[^>]*?\bid="(\d+)"|<vertex\s+x="([^"]*)"\s+y="([^"]*)"\s+z="([^"]*)"')
    with z.open(nome) as f:
        while True:
            b = f.read(1 << 22)
            if not b: break
            t = resto + b.decode("utf8", "replace"); c = t.rfind(">")
            if c < 0: resto = t; continue
            resto = t[c + 1:]
            for m in rx.finditer(t[:c + 1]):
                if m.group(1) is not None: atual = res.setdefault(int(m.group(1)), [1e18] * 3 + [-1e18] * 3); continue
                if atual is None: continue
                p = (float(m.group(2)), float(m.group(3)), float(m.group(4)))
                for i in range(3):
                    if p[i] < atual[i]: atual[i] = p[i]
                    if p[i] > atual[i + 3]: atual[i + 3] = p[i]
    return res
cache = {}
def caixas_objetos(z):
    md = z.read("3D/3dmodel.model").decode()
    malhas = {n: caixas_malha(z, n) for n in z.namelist() if n.startswith("3D/Objects/") and n.endswith(".model")}
    res = {}
    for m in re.finditer(r'<object\b([^>]*)>(.*?)</object>', md, re.S):
        oid = int(re.search(r'\bid="(\d+)"', m.group(1)).group(1)); cx = None
        for c in re.findall(r'<component\b[^>]*>', m.group(2)):
            path = re.search(r'p:path="/?([^"]+)"', c).group(1); cid = int(re.search(r'objectid="(\d+)"', c).group(1))
            t = re.search(r'transform="([^"]*)"', c)
            cx = junta(cx, aplica(malhas.get(path, {}).get(cid), mat(t.group(1) if t else None)))
        res[oid] = cx
    return res
for arq in sorted(os.listdir(pasta)):
    alvo = next((d for d in DEST if arq.endswith("_" + d + ".3mf")), None)
    if not alvo: continue
    base = arq[:-len("_" + alvo + ".3mf")]; bd = DEST[alvo]; sd = bd * 1.2
    if base not in cache: cache[base] = caixas_objetos(zipfile.ZipFile(os.path.join(pasta, base + ".3mf")))
    z = zipfile.ZipFile(os.path.join(pasta, arq)); cfg = json.loads(z.read("Metadata/project_settings.config"))
    md = z.read("3D/3dmodel.model").decode(); ms = z.read("Metadata/model_settings.config").decode()
    mesas = {}  # (col,lin) -> caixa local unida
    fora = []
    for m in re.finditer(r'<item objectid="(\d+)"[^>]*transform="([^"]+)"', md):
        t = mat(m.group(2)); cx = aplica(cache[base].get(int(m.group(1))), t)
        if cx is None: continue
        col = round((t[9] - bd / 2) / sd); lin = round((t[10] - bd / 2) / sd)
        loc = [cx[0] - col * sd, cx[1] - lin * sd, cx[3] - col * sd, cx[4] - lin * sd, cx[5]]
        if loc[0] < -0.01 or loc[1] < -0.01 or loc[2] > bd + 0.01 or loc[3] > bd + 0.01: fora.append((m.group(1), [round(v, 1) for v in loc[:4]]))
        a = mesas.get((col, lin))
        mesas[(col, lin)] = loc if a is None else [min(a[0], loc[0]), min(a[1], loc[1]), max(a[2], loc[2]), max(a[3], loc[3]), max(a[4], loc[4])]
    altura = float(cfg["printable_height"]); alto = max(v[4] for v in mesas.values())
    print("\n=== %s (mesa %d, altura %g)" % (arq, bd, altura))
    print("   pecas dentro da mesa:", "SIM" if not fora else "NAO -> %d objeto(s) passam da borda: %s" % (len(fora), fora[:4]), "| altura maxima %.1f mm %s" % (alto, "OK" if alto <= altura else "PASSA DA ALTURA"))
    W = float(cfg.get("prime_tower_width", 35)); tx = cfg.get("wipe_tower_x"); ty = cfg.get("wipe_tower_y")
    placas = re.findall(r'<plate>(.*?)</plate>', ms, re.S); cols = math.ceil(math.sqrt(len(placas))) if placas else 1
    for i, pl in enumerate(placas):
        chave = (i % cols, -(i // cols)); cx = mesas.get(chave)
        if cx is None or not tx: continue
        x, y = float(tx[min(i, len(tx) - 1)]), float(ty[min(i, len(ty) - 1)])
        sobre = not (x + W < cx[0] or x > cx[2] or y + W < cx[1] or y > cx[3])
        print("   mesa %d: pecas ocupam x %.0f..%.0f, y %.0f..%.0f | torre em (%g, %g) largura %g: %s" % (i + 1, cx[0], cx[2], cx[1], cx[3], x, y, W, "SOBREPOE a area das pecas" if sobre else "livre"))
