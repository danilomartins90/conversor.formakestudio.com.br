"""Validador independente (Python) dos 3MF convertidos. Nao usa o codigo JS do conversor."""
import zipfile, sys, os, re, json
pasta = sys.argv[1]
DEST = {"Anycubic_Kobra_X": dict(maq="Anycubic Kobra X 0.4 nozzle", mesa=260, bicos=1, fixo=False),
        "Flashforge_AD5X": dict(maq="Flashforge AD5X 0.4 nozzle", mesa=220, bicos=1, fixo=False),
        "Flashforge_Creator_5": dict(maq="Flashforge Creator 5 0.4 nozzle", mesa=256, bicos=4, fixo=True)}
CFG, MOD, SET = "Metadata/project_settings.config", "3D/3dmodel.model", "Metadata/model_settings.config"

def decod(s):
    nb = [int(c, 16) for c in reversed(s)]; i = 0; pend = 1; est = []
    while pend > 0:
        c = nb[i]; i += 1
        if c & 3: pend += c & 3; continue
        st = c >> 2
        if st == 3:
            e = nb[i]; i += 1
            if e < 15: st = e + 3
            else: st = nb[i] + 18; i += 1
        est.append(st); pend -= 1
    assert i == len(nb), s
    return est

_cache = {}
def pintura(z, nome):
    """{objid: (set estados>0, tem_sem_pintura, n_triangulos)}"""
    res = {}; atual = None; resto = ""
    rx = re.compile(r'<object\b[^>]*?\bid="(\d+)"|<triangle\b([^>]*)>')
    with z.open(nome) as f:
        while True:
            b = f.read(1 << 22)
            if not b: break
            t = resto + b.decode("utf8", "replace"); corte = t.rfind(">")
            if corte < 0: resto = t; continue
            resto = t[corte + 1:]
            for m in rx.finditer(t[:corte + 1]):
                if m.group(1) is not None:
                    atual = res.setdefault(int(m.group(1)), [set(), False, 0]); continue
                if atual is None: continue
                atual[2] += 1
                p = re.search(r'paint_color="([0-9A-Fa-f]*)"', m.group(2))
                if not p or not p.group(1): atual[1] = True; continue
                e = _cache.get(p.group(1))
                if e is None: e = _cache[p.group(1)] = decod(p.group(1))
                for s in e:
                    if s: atual[0].add(s)
                    else: atual[1] = True
    return res

def meta(txt, k):
    m = re.search(r'<metadata\s+key="%s"\s+value="([^"]*)"' % k, txt); return m.group(1) if m else None

def usados(z):
    ms = z.read(SET).decode(); md = z.read(MOD).decode()
    pint = {n: pintura(z, n) for n in z.namelist() if n.startswith("3D/Objects/") and n.endswith(".model")}
    comps = {}
    for m in re.finditer(r'<object\b([^>]*)>(.*?)</object>', md, re.S):
        oid = int(re.search(r'\bid="(\d+)"', m.group(1)).group(1))
        comps[oid] = [(re.search(r'p:path="/?([^"]+)"', c).group(1), int(re.search(r'objectid="(\d+)"', c).group(1))) for c in re.findall(r'<component\b[^>]*>', m.group(2))]
    por_obj = {}
    for m in re.finditer(r'<object\s+id="(\d+)"[^>]*>(.*?)</object>', ms, re.S):
        oid = int(m.group(1)); corpo = m.group(2); base = int(meta(corpo.split("<part")[0], "extruder") or 0) or 1
        u = set()
        for i, p in enumerate(re.finditer(r'<part\s+([^>]*)>(.*?)</part>', corpo, re.S)):
            sub = (re.search(r'subtype="([^"]*)"', p.group(1)) or [None, "normal_part"])[1]
            ext = int(meta(p.group(2), "extruder") or 0)
            pid = int(re.search(r'\bid="(\d+)"', p.group(1)).group(1))
            if sub != "normal_part":
                if sub == "modifier_part" and ext: u.add(ext)
                continue
            c = next((c for c in comps.get(oid, []) if c[1] == pid), None)
            info = pint.get(c[0], {}).get(c[1]) if c else None
            if not info or not info[2] or info[1]: u.add(ext or base)
            if info: u |= info[0]
        for v in re.findall(r'key="[a-z_]*_filament"\s+value="(\d+)"', corpo):
            if int(v): u.add(int(v))
        por_obj[oid] = u
    mesas = []
    for m in re.finditer(r'<plate>(.*?)</plate>', ms, re.S):
        s = set()
        for o in re.findall(r'key="object_id"\s+value="(\d+)"', m.group(1)): s |= por_obj.get(int(o), {1})
        mesas.append(sorted(s))
    g = set()
    for u in por_obj.values(): g |= u
    return sorted(g) or [1], mesas, pint

def itens(md):
    return [(m.group(1), m.group(2).split()) for m in re.finditer(r'<item objectid="(\d+)"[^>]*transform="([^"]+)"', md)]

ok_total = True
def chk(cond, msg):
    global ok_total
    print(("      OK   " if cond else "      FALHA ") + msg)
    if not cond: ok_total = False

orig_cache = {}
for arq in sorted(os.listdir(pasta)):
    alvo = next((d for d in DEST if arq.endswith("_" + d + ".3mf")), None)
    if not alvo: continue
    base = arq[:-len("_" + alvo + ".3mf")]; d = DEST[alvo]
    zo = zipfile.ZipFile(os.path.join(pasta, base + ".3mf")); zc = zipfile.ZipFile(os.path.join(pasta, arq))
    print("\n=== %s" % arq)
    if base not in orig_cache: orig_cache[base] = usados(zo)
    us, mesas, pint_o = orig_cache[base]
    co = json.loads(zo.read(CFG)); cc = json.loads(zc.read(CFG))
    io = {i.filename: i for i in zo.infolist()}; ic = {i.filename: i for i in zc.infolist()}
    # A. zip
    chk(zc.testzip() is None, "zip integro (CRC de todas as entradas)")
    chk([i.filename for i in zo.infolist()] == [i.filename for i in zc.infolist()], "mesmas %d entradas, na mesma ordem do original" % len(io))
    mud = sorted(k for k in ic if (ic[k].CRC, ic[k].file_size) != (io[k].CRC, io[k].file_size))
    mapa = {f: i + 1 for i, f in enumerate(us)}; ident = all(k == v for k, v in mapa.items())
    tem_pint = any(v[0] for o in pint_o.values() for v in o.values())
    esperadas = {CFG, MOD, SET} | ({n for n, o in pint_o.items() if any(v[0] for v in o.values())} if not ident else set())
    chk(set(mud) <= esperadas, "so mudaram: %s" % ", ".join(m.split("/")[-1] for m in mud))
    chk(all(ic[k].CRC == io[k].CRC for k in ic if k.startswith("3D/Objects/")) or not ident, "malhas e pintura identicas ao original" if ident else "malhas reescritas (renumeracao)")
    # B. filamentos
    n_esp = max(d["bicos"], len(us)) if d["fixo"] else len(us)
    n = len(cc["filament_colour"])
    print("      filamentos do original: %d definidos, usados %s, por mesa %s | mapa %s" % (len(co["filament_colour"]), us, mesas, mapa))
    chk(n == n_esp, "paleta com %d filamentos (esperado %d)" % (n, n_esp))
    cores_esp = [co["filament_colour"][f - 1][:7].upper() for f in us] + ["#898989"] * (n_esp - len(us))
    chk(cc["filament_colour"] == cores_esp, "cores %s" % cc["filament_colour"])
    k = len(co["filament_colour"]); mo = co.get("flush_volumes_matrix")
    if mo:
        bloco = [("0" if i == j else (str(mo[(a - 1) * k + (b - 1)]) if a and b else "280")) for i, a in enumerate(us + [0] * (n - len(us))) for j, b in enumerate(us + [0] * (n - len(us)))]
        chk(cc.get("flush_volumes_matrix") == bloco * d["bicos"], "matriz de purga %dx%d x %d bico(s) com os valores do autor" % (n, n, d["bicos"]))
    # C. perfil
    chk(cc["printer_settings_id"] == d["maq"] and cc["printable_area"][2] == "%dx%d" % (d["mesa"], d["mesa"]), "impressora %s, mesa %s" % (cc["printer_settings_id"], cc["printable_area"][2]))
    chk(len(cc["nozzle_diameter"]) == d["bicos"], "bicos: %d" % len(cc["nozzle_diameter"]))
    chk(len(cc["different_settings_to_system"]) == n + 2 and len(cc["inherits_group"]) == n + 2, "listas de diferenca/heranca com n+2 = %d entradas" % (n + 2))
    for kk in ("filament_settings_id", "filament_ids", "filament_type", "nozzle_temperature", "filament_max_volumetric_speed", "filament_diameter"):
        if kk in cc and len(cc[kk]) != n: chk(False, "%s tem %d entradas (esperado %d)" % (kk, len(cc[kk]), n))
    tam = {}
    for kk, v in cc.items():
        if isinstance(v, list): tam.setdefault(len(v), []).append(kk)
    perm = {0, 1, 2, 4, n, 2 * n, n * n * d["bicos"], n + 2, d["bicos"], 2 * d["bicos"], len(mesas)}
    # listas que ja vem assim do perfil do Orca e nao dependem do numero de filamentos
    proprias = {"default_filament_profile", "small_area_infill_flow_compensation_model", "wiping_volumes_extruders"}
    estranhos = {t: [k for k in ks if k not in proprias] for t, ks in tam.items() if t not in perm}
    estranhos = {t: ks for t, ks in estranhos.items() if ks}
    chk(not estranhos, "tamanhos de lista coerentes" + ("" if not estranhos else " -> " + json.dumps(estranhos)[:300]))
    chk(set(cc["filament_type"]) == {"PLA"}, "filamentos saem como %s (%s)" % (set(cc["filament_type"]), cc["filament_settings_id"][0]))
    nplacas = max(len(mesas), 1)
    if "wipe_tower_x" in cc:
        dentro = all(0 <= float(x) <= d["mesa"] - 30 and 0 <= float(y) <= d["mesa"] - 30 for x, y in zip(cc["wipe_tower_x"], cc["wipe_tower_y"]))
        chk(len(cc["wipe_tower_x"]) == nplacas and dentro, "torre de purga dentro da mesa: x=%s y=%s (autor: x=%s y=%s)" % (cc["wipe_tower_x"], cc["wipe_tower_y"], co.get("wipe_tower_x"), co.get("wipe_tower_y")))
    # D. posicoes
    mo_, mc_ = zo.read(MOD).decode(), zc.read(MOD).decode()
    bo = float(co["printable_area"][2].split("x")[0]); bd = float(d["mesa"]); so, sd = bo * 1.2, bd * 1.2
    ruins = 0; fora = 0
    for (ida, a), (idb, b) in zip(itens(mo_), itens(mc_)):
        ax, ay, bx, by = float(a[9]), float(a[10]), float(b[9]), float(b[10])
        col = round((ax - bo / 2) / so); lin = round((ay - bo / 2) / so)
        ex = ax - bo / 2 - col * so + bd / 2 + col * sd; ey = ay - bo / 2 - lin * so + bd / 2 + lin * sd
        if ida != idb or a[:9] != b[:9] or a[11] != b[11] or abs(ex - bx) > 1e-5 or abs(ey - by) > 1e-5: ruins += 1
        lx = bx - col * sd; ly = by - lin * sd
        if not (0 <= lx <= bd and 0 <= ly <= bd): fora += 1
    chk(ruins == 0 and len(itens(mo_)) == len(itens(mc_)), "%d objetos na mesma posicao relativa ao centro da mesa (rotacao, escala e Z intactos)" % len(itens(mc_)))
    chk(fora == 0, "centro de todos os objetos dentro da mesa de destino" + ("" if not fora else " (%d fora)" % fora))
    chk(re.sub(r'<item [^>]*>', '', mo_) == re.sub(r'<item [^>]*>', '', mc_), "resto do 3dmodel.model identico")
    # E. model_settings
    so_, sc_ = zo.read(SET).decode(), zc.read(SET).decode()
    esp = re.sub(r'(key="(?:extruder|[a-z_]*_filament)"\s+value=")(\d+)(")', lambda m: m.group(1) + (str(mapa.get(int(m.group(2)), 1)) if int(m.group(2)) else "0") + m.group(3), so_)
    esp = re.sub(r'(key="filament_maps"\s+value=")[^"]*(")', lambda m: m.group(1) + " ".join(["1"] * n) + m.group(2), esp)
    chk(esp == sc_, "model_settings: extrusoras renumeradas pelo mapa e nada mais alterado")
    exts = sorted({int(v) for v in re.findall(r'key="extruder"\s+value="(\d+)"', sc_)})
    # extruder="0" existe em pecas que nao imprimem (ex.: support_enforcer) e vem assim do original
    chk(all(0 <= e <= n for e in exts), "extrusoras usadas %s dentro da paleta de %d" % (exts, n))
    # F. ajustes
    aut = [x for x in co.get("different_settings_to_system", [""])[0].split(";") if x]
    lev = [x for x in cc["different_settings_to_system"][0].split(";") if x]
    s = lambda v: v[0] if isinstance(v, list) and v else v
    naolev = [x for x in aut if x not in lev and x in co and x in cc and str(s(co[x])) != str(s(cc[x]))]
    print("      ajustes do autor: %d | levados: %d | do autor com valor diferente no convertido: %s" % (len(aut), len(lev), [(x, s(co[x]), s(cc[x])) for x in naolev]))
    print("      valores levados (chave: autor -> convertido): " + "; ".join("%s: %s -> %s" % (x, s(co.get(x, "-")), s(cc[x])) for x in lev))
print("\nRESULTADO GERAL:", "TODAS AS VERIFICACOES PASSARAM" if ok_total else "HOUVE FALHAS")
