"""Compara dois G-codes fatiados pelo mesmo fatiador: estatisticas, configuracao gravada no fim
do arquivo e movimentos.

Uso: python3 tools/testes/comparar_gcode.py <nosso.gcode> <referencia.gcode>

Os G-codes saem do proprio fatiador pela linha de comando (ver CLAUDE.md, secao 11).
"""
import re
import sys

QUERO = ("; total layer number", "; filament used [mm]", "; filament used [g]", "; total filament used [g]",
         "; total filament change", "; print_time")


def ler(caminho):
    cfg, est, mov, dentro, trocas = {}, {}, [], False, 0
    with open(caminho, encoding="utf8", errors="replace") as f:
        for linha in f:
            linha = linha.rstrip("\n")
            if linha.startswith("; CONFIG_BLOCK_START"):
                dentro = True
            elif linha.startswith("; CONFIG_BLOCK_END"):
                dentro = False
            elif dentro and linha.startswith("; ") and " = " in linha:
                k, v = linha[2:].split(" = ", 1)
                cfg[k] = v
            elif linha[:2] in ("G0", "G1", "G2", "G3"):
                mov.append(linha)
            elif linha[:1] == "T" and linha[1:2].isdigit():
                trocas += 1
            elif linha.startswith(";"):
                for q in QUERO:
                    if linha.startswith(q):
                        est[q[2:]] = linha[len(q):].lstrip(" :=")
    est["trocas (linhas T)"] = trocas
    est["movimentos G0-G3"] = len(mov)
    return cfg, est, mov


def main():
    cn, en, mn = ler(sys.argv[1])
    cr, er, mr = ler(sys.argv[2])
    for k in en:
        print("%-24s nosso=%-44s ref=%-44s %s" % (k, str(en[k])[:44], str(er.get(k))[:44], "" if en[k] == er.get(k) else "<<<"))
    itens = lambda v: set(x.strip() for x in re.split(r"[,;]", v))
    comuns = set(cn) & set(cr)
    # A mesma lista com mais ou menos repeticoes nao muda o resultado.
    so_tamanho = [k for k in comuns if cn[k] != cr[k] and itens(cn[k]) == itens(cr[k])]
    dif = sorted(k for k in comuns if cn[k] != cr[k] and k not in so_tamanho and k != "different_settings_to_system")
    print("configuracao gravada no G-code: %d chaves nosso, %d ref | diferentes: %d | so no tamanho da lista: %d" % (
        len(cn), len(cr), len(dif), len(so_tamanho)))
    print("  so no nosso:", sorted(set(cn) - set(cr)))
    print("  so na ref:  ", sorted(set(cr) - set(cn)))
    for k in dif:
        print("  %-32s nosso=%-40s ref=%s" % (k, cn[k][:40], cr[k][:40]))
    print("movimentos iguais linha a linha: %d de %d" % (sum(1 for x, y in zip(mn, mr) if x == y), max(len(mn), len(mr))))


if __name__ == "__main__":
    main()
