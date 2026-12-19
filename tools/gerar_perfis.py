#!/usr/bin/env python3
"""Gera js/perfis.js.

Os perfis das impressoras de destino saem do fatiador oficial de cada marca, para que
o projeto convertido abra nele com o perfil de sistema e as alteracoes destacadas.
Os perfis de fabrica das Bambu (origem) saem do Bambu Studio. As abas, os rotulos em
portugues e a relacao de opcoes saem do codigo do OrcaSlicer.

Uso: python3 tools/gerar_perfis.py <OrcaSlicer> <Anycubic Slicer Next> <Flash Studio> <Bambu Studio>

  OrcaSlicer   codigo-fonte de uma versao oficial (tag vX.Y.Z), nao o da main
  os outros    pasta de instalacao do programa no Windows (a que tem "resources" dentro)

A Anycubic e a Flashforge nao publicam o codigo da versao que distribuem. Por isso a
lista do que cada fatiador conhece sai das strings da biblioteca dele (ver fatiadores()).

Os perfis usam heranca ("inherits"); aqui a cadeia e resolvida e o resultado e gravado
achatado, no formato que o conversor consome.
"""
import glob
import json
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if len(sys.argv) < 5:
    raise SystemExit(__doc__)
ORCA, ANYCUBIC, FLASH, BAMBU = sys.argv[1:5]
PERFIS_BAMBU = os.path.join(BAMBU, "resources", "profiles")
SAIDA = os.path.join(RAIZ, "js", "perfis.js")

# Fatiador oficial de cada marca: a pasta de instalacao e a biblioteca com o programa em si.
# versao_projeto e o que ele grava no campo "version" do projeto, quando difere da versao dele.
FATIADORES = {
    "anycubic": {"nome": "Anycubic Slicer Next", "pasta": ANYCUBIC, "biblioteca": "AnycubicSlicer.dll"},
    "flashforge": {"nome": "Flash Studio", "pasta": FLASH, "biblioteca": "Orca-Flashforge.dll",
                   "versao_projeto": "01.10.01.50"},
}

# Impressoras de destino. Para incluir outra, acrescente uma entrada com os nomes
# ("name") dos perfis de maquina, processo e filamento no fatiador da marca.
DESTINOS = [
    {
        "id": "any_kx", "marca": "Anycubic", "nome": "Anycubic Kobra X",
        "fatiador": "anycubic", "pasta": "Anycubic",
        "maquina": "Anycubic Kobra X 0.4 nozzle",
        "processo": "0.20mm Standard @Anycubic Kobra X 0.4 nozzle",
        "filamento": "Anycubic PLA @Anycubic Kobra X 0.4 nozzle",
    },
    {
        "id": "ff_ad5x", "marca": "Flashforge", "nome": "Flashforge AD5X",
        "fatiador": "flashforge", "pasta": "Flashforge",
        "maquina": "Flashforge AD5X 0.4 nozzle",
        "processo": "0.20mm Standard @FF AD5X",
        "filamento": "Generic PLA @System",
        "slots": 4,
    },
    {
        "id": "ff_c5", "marca": "Flashforge", "nome": "Flashforge Creator 5",
        "fatiador": "flashforge", "pasta": "Flashforge",
        "maquina": "Flashforge Creator 5 0.4 nozzle",
        "processo": "0.20mm Standard @FF C5",
        "filamento": "Generic PLA @FF C5",
    },
]

# Chaves do perfil de fabrica da impressora de origem usadas para medir o quanto
# o perfil do autor se afasta do padrao (ver js/conversor.js).
CHAVES_NIVEL = [
    "layer_height", "wall_loops", "top_shell_layers", "bottom_shell_layers",
    "top_shell_thickness", "bottom_shell_thickness", "sparse_infill_density",
    "sparse_infill_pattern", "support_threshold_angle", "support_top_z_distance",
    "support_bottom_z_distance",
    "outer_wall_speed", "inner_wall_speed", "sparse_infill_speed",
    "internal_solid_infill_speed", "top_surface_speed", "gap_infill_speed",
    "initial_layer_speed", "initial_layer_infill_speed", "travel_speed",
    "bridge_speed", "support_speed", "support_interface_speed",
    "overhang_1_4_speed", "overhang_2_4_speed", "overhang_3_4_speed",
    "overhang_4_4_speed",
    "default_acceleration", "outer_wall_acceleration", "inner_wall_acceleration",
    "top_surface_acceleration", "initial_layer_acceleration", "travel_acceleration",
]

META = {
    "name", "inherits", "from", "type", "setting_id", "instantiation", "description",
    "renamed_from", "include", "filament_id", "version", "is_custom_defined",
    "compatible_printers", "compatible_printers_condition",
    "compatible_prints", "compatible_prints_condition",
}

_indice = {}


def carregar(perfis, pasta):
    if (perfis, pasta) in _indice:
        return _indice[(perfis, pasta)]
    tabela = {}
    for tipo in ("machine", "process", "filament"):
        for arq in glob.glob(os.path.join(perfis, pasta, tipo, "**", "*.json"), recursive=True):
            try:
                with open(arq, encoding="utf8") as f:
                    dados = json.load(f)
            except (ValueError, OSError):
                continue
            if "name" in dados:
                tabela[(tipo, dados["name"])] = dados
    _indice[(perfis, pasta)] = tabela
    return tabela


def resolver(perfis, pasta, tipo, nome):
    # O perfil e procurado na pasta da marca e depois na biblioteca de filamentos. Os pais
    # dele sao resolvidos a partir de onde ele esta: a biblioteca so herda dela mesma.
    for onde in (pasta, "OrcaFilamentLibrary"):
        dados = carregar(perfis, onde).get((tipo, nome))
        if dados is not None:
            break
    else:
        raise SystemExit(f"Perfil nao encontrado: {perfis}/{pasta}/{tipo}/{nome}")
    saida = {}
    if dados.get("inherits"):
        saida.update(resolver(perfis, onde, tipo, dados["inherits"]))
    for inc in dados.get("include") or []:
        saida.update(resolver(perfis, onde, tipo, inc))
    saida.update(dados)
    return saida


def limpar(perfil):
    return {k: v for k, v in perfil.items() if k not in META}


def opcoes_de_processo(fonte):
    with open(os.path.join(fonte, "src", "libslic3r", "Preset.cpp"), encoding="utf8") as f:
        fonte = f.read()
    bloco = re.search(r"s_Preset_print_options\s*\{(.*?)\};", fonte, re.S)
    if not bloco:
        raise SystemExit("s_Preset_print_options nao encontrado em Preset.cpp")
    sem_comentarios = re.sub(r"//[^\n]*", "", bloco.group(1))
    return sorted(set(re.findall(r'"([a-z0-9_]+)"', sem_comentarios, re.I)))


def ler_po():
    """msgid -> msgstr do pt-BR do Orca (so entradas traduzidas e nao fuzzy)."""
    caminho = os.path.join(ORCA, "localization", "i18n", "pt_BR", "OrcaSlicer_pt_BR.po")
    if not os.path.exists(caminho):
        return {}
    with open(caminho, encoding="utf8") as f:
        blocos = f.read().split("\n\n")
    def texto(bloco, campo):
        m = re.search(r'^%s ((?:"(?:[^"\\]|\\.)*"\s*)+)' % campo, bloco, re.M)
        if not m:
            return None
        partes = re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(1))
        return "".join(partes).replace('\\"', '"').replace("\\n", "\n")
    # A mesma palavra pode ter traducoes por contexto (msgctxt); os rotulos das opcoes usam a sem contexto.
    tabela, com_contexto = {}, {}
    for bloco in blocos:
        if re.search(r"^#,.*fuzzy", bloco, re.M):
            continue
        origem, destino = texto(bloco, "msgid"), texto(bloco, "msgstr")
        if origem and destino:
            (com_contexto if re.search(r"^msgctxt ", bloco, re.M) else tabela).setdefault(origem, destino)
    for origem, destino in com_contexto.items():
        tabela.setdefault(origem, destino)
    return tabela


def numero_cpp(s):
    s = s.strip().rstrip("fF")
    if re.fullmatch(r"-?\d+\.?\d*(e-?\d+)?|-?\.\d+", s):
        v = float(s)
        return str(int(v)) if v == int(v) else repr(v)
    return None


def opcoes_do_codigo(fonte):
    """Rotulo, unidade, valores de enum e padrao de cada opcao, lidos de PrintConfig.cpp."""
    with open(os.path.join(fonte, "src", "libslic3r", "PrintConfig.cpp"), encoding="utf8") as f:
        fonte = f.read()
    enums = {}
    for m in re.finditer(r"s_keys_map_(\w+)\s*(?:=\s*)?\{(.*?)\};", fonte, re.S):
        pares = re.findall(r'\{\s*"([^"]*)"\s*,\s*([^}]+?)\s*\}', m.group(2))
        enums[m.group(1)] = {re.sub(r"^int\(|\)$|^\w+::", "", c.strip()).split("::")[-1]: v for v, c in pares}
    L = r'(?:L\()?"((?:[^"\\]|\\.)*)"\)?'
    saida = {}
    partes = re.split(r'def\s*=\s*this->add(?:_nullable)?\("([a-z0-9_]+)",\s*(co\w+)\)', fonte)
    for i in range(1, len(partes) - 2, 3):
        chave, tipo, corpo = partes[i], partes[i + 1], partes[i + 2]
        if chave in saida:
            continue
        info = {"tipo": tipo}
        m = re.search(r"def->label\s*=\s*" + L, corpo)
        if m and m.group(1):
            info["rotulo"] = m.group(1)
        m = re.search(r'def->sidetext\s*=\s*\(?(?:L(?:_CONTEXT)?\()?(?:u8)?"((?:[^"\\]|\\.)*)"', corpo)
        if m and m.group(1):
            info["unidade"] = m.group(1)
        valores = re.findall(r'enum_values\.(?:push_back|emplace_back)\("([^"]*)"\)', corpo)
        rotulos = re.findall(r"enum_labels\.(?:push_back|emplace_back)\(" + L + r"\)?", corpo)
        if tipo.startswith("coEnum"):
            if valores and len(valores) == len(rotulos):
                info["enum"] = dict(zip(valores, rotulos))
            m = re.search(r"ConfigOptionEnum(?:sGeneric)?<(\w+)>::get_enum_values", corpo)
            # Tudo que o fatiador aceita ler, inclusive nomes que nao aparecem na lista da tela.
            info["aceitos"] = sorted(set(valores) | set(enums.get(m.group(1), {}).values() if m else []))
        m = re.search(r"set_default_value\(new ConfigOption(\w+?)(?:Nullable)?(?:<(\w+)>)?\s*[({]\s*(.*?)\s*[)}]\s*\)\s*;", corpo, re.S)
        if m:
            classe, tipo_enum, args = m.group(1), m.group(2), m.group(3)
            primeiro = args.split(",")[0].strip()
            padrao = None
            if classe in ("Bool", "Bools"):
                padrao = {"true": "1", "false": "0"}.get(primeiro)
            elif classe in ("Float", "Floats", "Int", "Ints"):
                padrao = numero_cpp(primeiro)
            elif classe in ("Percent", "Percents"):
                padrao = numero_cpp(primeiro) and numero_cpp(primeiro) + "%"
            elif classe in ("FloatOrPercent", "FloatsOrPercents"):
                n = numero_cpp(primeiro)
                eh_pct = args.split(",")[1].strip() == "true" if "," in args else False
                padrao = n and n + ("%" if eh_pct else "")
            elif classe == "Enum" and tipo_enum:
                padrao = enums.get(tipo_enum, {}).get(primeiro.split("::")[-1])
            elif classe in ("String", "Strings"):
                s = re.fullmatch(r'"([^"]*)"', primeiro)
                padrao = s.group(1) if s else ("" if primeiro == "" else None)
            if padrao is not None:
                info["padrao"] = padrao
        saida[chave] = info
    return saida


def abas_do_processo():
    """Abas e grupos da tela de processo, na ordem do fatiador (TabPrint::build)."""
    with open(os.path.join(ORCA, "src", "slic3r", "GUI", "Tab.cpp"), encoding="utf8") as f:
        fonte = f.read()
    m = re.search(r"\nvoid TabPrint::build\(\)(.*?)\nvoid TabPrint::", fonte, re.S)
    if not m:
        raise SystemExit("TabPrint::build nao encontrado em Tab.cpp")
    abas, linha_atual = [], None
    for linha in m.group(1).split("\n"):
        if linha.strip().startswith("//"):
            continue
        pagina = re.search(r'add_options_page\(L\("([^"]+)"\)', linha)
        grupo = re.search(r'new_optgroup\(L\("([^"]+)"\)', linha)
        rotulo_linha = re.search(r'line\s*=\s*\{\s*L\("([^"]+)"\)', linha)
        opcao = re.search(r'(append_single_option_line|get_option)\("([a-z0-9_]+)"', linha)
        if pagina:
            abas.append({"titulo": pagina.group(1), "grupos": []})
        elif grupo and abas:
            abas[-1]["grupos"].append({"titulo": grupo.group(1), "opcoes": [], "linhas": {}})
            linha_atual = None
        elif rotulo_linha:
            linha_atual = rotulo_linha.group(1)
        elif opcao and abas and abas[-1]["grupos"]:
            g = abas[-1]["grupos"][-1]
            g["opcoes"].append(opcao.group(2))
            if "line.append_option" in linha and linha_atual:
                g["linhas"][opcao.group(2)] = linha_atual
    return [a for a in abas if a["titulo"] != "Dependencies"]


def interface(opcoes_processo, codigo):
    """Abas do Orca e, de cada opcao de processo, rotulo e valores como aparecem na tela."""
    po = ler_po()
    tr = lambda s: po.get(s, s)
    abas = abas_do_processo()
    linhas = {}
    for a in abas:
        for g in a["grupos"]:
            linhas.update(g.pop("linhas"))
            g["titulo_en"], g["titulo"] = g["titulo"], tr(g["titulo"])
        a["titulo_en"], a["titulo"] = a["titulo"], tr(a["titulo"])
    nas_abas = {k for a in abas for g in a["grupos"] for k in g["opcoes"]}
    opcoes = {}
    for chave in sorted(set(opcoes_processo) | nas_abas):
        info = codigo.get(chave)
        if not info:
            continue
        en = " · ".join(x for x in (linhas.get(chave), info.get("rotulo")) if x)
        pt = " · ".join(tr(x) for x in (linhas.get(chave), info.get("rotulo")) if x)
        item = {"tipo": info["tipo"]}
        if pt:
            item["rotulo"], item["rotulo_en"] = pt, en
        if info.get("unidade"):
            item["unidade"] = tr(info["unidade"])
        if info.get("enum"):
            item["valores"] = {v: tr(r) for v, r in info["enum"].items()}
        opcoes[chave] = item
    return {"abas": abas, "opcoes": opcoes}


def versao_em(arquivo, nome):
    with open(arquivo, encoding="utf8") as f:
        m = re.search(r'set\(%s\s+"([^"]+)"' % nome, f.read())
    return m.group(1) if m else ""


def no_programa(binario, texto):
    # Uma string do programa termina com o byte nulo. No Windows ela tambem comeca depois de um;
    # no Linux pode ser o final de outra string, porque o linker funde os sufixos.
    inicio = b"\0" if binario[:2] == b"MZ" else b""
    return inicio + texto.encode() + b"\0" in binario


def tabelas(opcoes, codigo):
    return {
        "opcoes_processo": sorted(opcoes),
        # Padrao do proprio fatiador, para as opcoes que o perfil da impressora nao define.
        "padroes_processo": {k: codigo[k]["padrao"] for k in sorted(opcoes) if "padrao" in codigo.get(k, {})},
        # Valores que o fatiador aceita nas opcoes de lista.
        "aceitos": {k: codigo[k]["aceitos"] for k in sorted(opcoes) if codigo.get(k, {}).get("aceitos")},
    }


def sobreposicoes_de_filamento():
    """Opcoes do filamento que sobrepoem as da extrusora (retracao etc.), de PrintConfig.cpp."""
    with open(os.path.join(ORCA, "src", "libslic3r", "PrintConfig.cpp"), encoding="utf8") as f:
        m = re.search(r"filament_extruder_override_keys\s*=\s*\{(.*?)\};", f.read(), re.S)
    if not m:
        raise SystemExit("filament_extruder_override_keys nao encontrado em PrintConfig.cpp")
    return re.findall(r'"([a-z0-9_]+)"', re.sub(r"//[^\n]*", "", m.group(1)))


def fatiadores(orca):
    """O que cada fatiador de destino conhece. orca: tabelas() do codigo do OrcaSlicer.

    Sem o codigo do fatiador, vale o que a biblioteca dele contem: uma opcao de processo do Orca
    (ou um valor de lista) e dada como conhecida se o nome aparece nela. O padrao de cada opcao
    e presumido igual ao do Orca; o conversor nao confia nele para decidir o que foi alterado.
    """
    saida = {}
    for ident, f in FATIADORES.items():
        with open(os.path.join(f["pasta"], f["biblioteca"]), "rb") as arq:
            binario = arq.read()
        arq_versao = os.path.join(f["pasta"], "resources", "build-version.txt")
        if os.path.exists(arq_versao):
            with open(arq_versao, encoding="utf8") as arq:
                versao = arq.read().strip()
        else:
            m = re.search(re.escape(f["nome"]).encode() + rb" (\d+(?:\.\d+)+)\0", binario)
            if not m:
                raise SystemExit(f"Versao nao encontrada em {f['biblioteca']}")
            versao = m.group(1).decode()
        versao_projeto = f.get("versao_projeto", versao)
        if "versao_projeto" in f and not no_programa(binario, versao_projeto):
            raise SystemExit(f"{f['nome']} {versao}: \"{versao_projeto}\" nao aparece em {f['biblioteca']}; confira versao_projeto")
        opcoes = [k for k in orca["opcoes_processo"] if no_programa(binario, k)]
        aceitos = {}
        for k in opcoes:
            achados = [v for v in orca["aceitos"].get(k, []) if no_programa(binario, v)]
            if achados:
                aceitos[k] = achados
        saida[ident] = {
            "nome": f["nome"], "versao": versao, "versao_projeto": versao_projeto,
            "opcoes_processo": opcoes,
            "padroes_processo": {k: v for k, v in orca["padroes_processo"].items() if k in opcoes},
            "aceitos": aceitos,
            # O fatiador espera uma entrada por filamento em cada uma destas, mesmo sem valor ("nil").
            "sobreposicoes_filamento": [k for k in sobreposicoes_de_filamento() if no_programa(binario, k)],
        }
    return saida


def primeiro(v):
    return v[0] if isinstance(v, list) and v else v


def destinos():
    saida = {}
    for d in DESTINOS:
        perfis = os.path.join(FATIADORES[d["fatiador"]]["pasta"], "resources", "profiles")
        maquina = resolver(perfis, d["pasta"], "machine", d["maquina"])
        processo = resolver(perfis, d["pasta"], "process", d["processo"])
        filamento = resolver(perfis, d["pasta"], "filament", d["filamento"])
        # Um preset de filamento pode trazer um valor por variante de extrusora;
        # o projeto convertido usa so a primeira.
        fil = {k: ([v[0]] if isinstance(v, list) and v else v) for k, v in limpar(filamento).items()}
        saida[d["id"]] = {
            "nome": d["nome"],
            "marca": d["marca"],
            "slots": d.get("slots"),
            "fatiador": d["fatiador"],
            "nome_maquina": d["maquina"],
            "nome_processo": d["processo"],
            "nome_filamento": d["filamento"],
            "id_filamento": filamento.get("filament_id", ""),
            "maquina": limpar(maquina),
            "processo": limpar(processo),
            "filamento": fil,
        }
    return saida


def origens():
    saida = {}
    for (tipo, nome), dados in sorted(carregar(PERFIS_BAMBU, "BBL").items()):
        if tipo != "machine" or dados.get("instantiation") != "true":
            continue
        maquina = resolver(PERFIS_BAMBU, "BBL", "machine", nome)
        if primeiro(maquina.get("nozzle_diameter")) != "0.4":
            continue
        modelo = maquina.get("printer_model")
        padrao = maquina.get("default_print_profile")
        if not modelo or not padrao or ("process", padrao) not in carregar(PERFIS_BAMBU, "BBL"):
            continue
        processo = resolver(PERFIS_BAMBU, "BBL", "process", padrao)
        saida[modelo] = {
            "processo": padrao,
            "valores": {k: str(primeiro(processo[k])) for k in CHAVES_NIVEL if k in processo},
        }
    return saida


def main():
    codigo = opcoes_do_codigo(ORCA)
    orca = tabelas(opcoes_de_processo(ORCA), codigo)
    tela = interface(orca["opcoes_processo"], codigo)
    with open(os.path.join(PERFIS_BAMBU, "BBL.json"), encoding="utf8") as f:
        versao_bambu = json.load(f).get("version", "")
    dados = {
        "orca": versao_em(os.path.join(ORCA, "version.inc"), "SoftFever_VERSION"),
        # Versao dos perfis do Bambu Studio usados como padrao de fabrica da origem.
        "bambu": versao_bambu,
        "fatiadores": fatiadores(orca),
        "interface": tela,
        "destinos": destinos(),
        "origens": origens(),
    }
    fontes = ", ".join("%s %s" % (f["nome"], f["versao"]) for f in dados["fatiadores"].values())
    corpo = json.dumps(dados, ensure_ascii=False, indent=1, sort_keys=True)
    with open(SAIDA, "w", encoding="utf8") as f:
        f.write(
            "// GERADO por tools/gerar_perfis.py. Nao edite a mao.\n"
            "// Perfis de destino: %s. Perfis de origem: Bambu Studio (perfis %s).\n"
            "// Abas, rotulos e opcoes: OrcaSlicer %s. Todos sob a licenca AGPL-3.0.\n"
            "(function (raiz) {\n"
            "const PERFIS = %s;\n"
            "raiz.PERFIS = PERFIS;\n"
            "if (typeof module === 'object' && module.exports) module.exports = PERFIS;\n"
            "})(typeof self !== 'undefined' ? self : globalThis);\n" % (fontes, versao_bambu, dados["orca"], corpo)
        )
    print("gravado", os.path.relpath(SAIDA, RAIZ), "a partir do OrcaSlicer", dados["orca"], "e de", fontes)
    if "dev" in dados["orca"].lower():
        print("AVISO: esta e uma versao de desenvolvimento do OrcaSlicer. Use o codigo de uma versao oficial.")
    for ident, d in dados["destinos"].items():
        print("  destino %-8s maquina %d, processo %d, filamento %d chaves" % (
            ident, len(d["maquina"]), len(d["processo"]), len(d["filamento"])))
    for ident, f in dados["fatiadores"].items():
        print("  fatiador %-10s %s %s: %d opcoes de processo, %d com padrao, %d de lista" % (
            ident, f["nome"], f["versao"], len(f["opcoes_processo"]), len(f["padroes_processo"]), len(f["aceitos"])))
    print("  origens Bambu (perfis %s):" % versao_bambu, ", ".join(sorted(dados["origens"])))
    print("  opcoes do Orca: %d (com rotulo na tela: %d)" % (
        len(orca["opcoes_processo"]), sum(1 for o in tela["opcoes"].values() if o.get("rotulo"))))
    print("  abas:", ", ".join("%s (%d)" % (a["titulo"], sum(len(g["opcoes"]) for g in a["grupos"])) for a in tela["abas"]))


if __name__ == "__main__":
    main()
