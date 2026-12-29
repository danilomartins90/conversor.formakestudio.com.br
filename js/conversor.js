// Leitura de um projeto 3MF (Bambu Studio / OrcaSlicer) e conversao para outra impressora.
//
// So tres arquivos do 3MF sao reescritos: o perfil (project_settings.config), a posicao
// dos objetos (3dmodel.model) e o mapeamento de filamentos (model_settings.config).
// As malhas so sao tocadas quando ha pintura e os filamentos precisam ser renumerados.
(function (raiz) {
'use strict';

const Zip = raiz.Zip || require('./zip.js');
const PERFIS = raiz.PERFIS || require('./perfis.js');

const CFG = 'Metadata/project_settings.config';
const MODELO = '3D/3dmodel.model';
const AJUSTES = 'Metadata/model_settings.config';
const CAMADAS = 'Metadata/custom_gcode_per_layer.xml';

const COR_VAGA = '#898989';
const PURGA_PADRAO = '280';
const MARGEM_TORRE = 6;
// Um objeto com mais cores que isso nao se imprime em nenhuma das impressoras: a pagina alerta ao abrir.
const MAX_CORES_POR_OBJETO = 4;

// Perfil do autor x perfil de fabrica da impressora de origem: estas chaves sao
// copiadas como estao...
const NIVEL_IGUAL = [
  'layer_height', 'wall_loops', 'top_shell_layers', 'bottom_shell_layers',
  'top_shell_thickness', 'bottom_shell_thickness', 'sparse_infill_density',
  'sparse_infill_pattern', 'support_threshold_angle', 'support_top_z_distance',
  'support_bottom_z_distance',
];
// ...e estas sao levadas na mesma proporcao sobre o padrao da impressora de destino.
const NIVEL_PROPORCIONAL = [
  'outer_wall_speed', 'inner_wall_speed', 'sparse_infill_speed', 'internal_solid_infill_speed',
  'top_surface_speed', 'gap_infill_speed', 'initial_layer_speed', 'initial_layer_infill_speed',
  'travel_speed', 'bridge_speed', 'support_speed', 'support_interface_speed',
  'overhang_1_4_speed', 'overhang_2_4_speed', 'overhang_3_4_speed', 'overhang_4_4_speed',
  'default_acceleration', 'outer_wall_acceleration', 'inner_wall_acceleration',
  'top_surface_acceleration', 'initial_layer_acceleration', 'travel_acceleration',
];
// Chaves do processo que dizem respeito ao perfil de origem, nao ao modelo.
// Velocidade -> largura de linha que ela extruda, para o limite de vazao do filamento.
const LARGURA_DA_VELOCIDADE = {
  outer_wall_speed: 'outer_wall_line_width', inner_wall_speed: 'inner_wall_line_width',
  sparse_infill_speed: 'sparse_infill_line_width', internal_solid_infill_speed: 'internal_solid_infill_line_width',
  top_surface_speed: 'top_surface_line_width', gap_infill_speed: 'line_width',
  support_speed: 'support_line_width', support_interface_speed: 'support_line_width',
  initial_layer_speed: 'initial_layer_line_width', initial_layer_infill_speed: 'initial_layer_line_width',
};
const NAO_LEVAR = new Set([
  'print_settings_id', 'print_extruder_id', 'print_extruder_variant',
  'compatible_printers', 'compatible_printers_condition', 'inherits',
]);

const copia = (o) => JSON.parse(JSON.stringify(o));
const simples = (v) => (Array.isArray(v) ? v[0] : v);
const repetir = (n, v) => new Array(n).fill(v);

function numero(v) {
  const s = String(v == null ? '' : v).trim();
  return s === '' || s.endsWith('%') ? NaN : Number(s);
}

function mesmoValor(a, b) {
  a = simples(a); b = simples(b);
  const x = numero(a), y = numero(b);
  if (!isNaN(x) && !isNaN(y)) return x === y;
  return String(a) === String(b);
}

// O Bambu Studio grava alguns valores com um nome que o Orca converte ao abrir.
const PADROES_ZIGZAG = new Set(['sparse_infill_pattern', 'top_surface_pattern', 'bottom_surface_pattern',
  'internal_solid_infill_pattern', 'ironing_pattern', 'support_ironing_pattern']);
function canonico(chave, valor) {
  const v = String(simples(valor));
  if (PADROES_ZIGZAG.has(chave) && v === 'zig-zag') return 'rectilinear';
  if (chave === 'enable_arc_fitting' && (v === '0' || v === '1')) return v === '1' ? 'enabled' : 'disabled';
  if (chave === 'draft_shield' && v === 'limited') return 'disabled';
  return v;
}

// Valores que o Bambu Studio grava com outro nome e que o Orca nao converte sozinho.
const VALORES_BAMBU = { support_style: { tree_organic: 'organic' } };
function traduzir(chave, valor) {
  const v = String(simples(valor));
  return (VALORES_BAMBU[chave] && VALORES_BAMBU[chave][v]) || v;
}
// Compara dois valores de uma opcao como o fatiador de destino os entende.
function mesmoAjuste(chave, a, b) {
  return mesmoValor(canonico(chave, traduzir(chave, a)), canonico(chave, traduzir(chave, b)));
}
// O fatiador de destino entende este valor? (so ha o que conferir nas opcoes de lista)
function aceito(chave, valor, destino) {
  const lista = destino && PERFIS.fatiadores[destino.fatiador].aceitos[chave];
  return !lista || lista.includes(canonico(chave, traduzir(chave, valor)));
}

/* ---------- pintura por triangulo (paint_color) ---------- */

// Cada triangulo pintado guarda uma arvore em nibbles hexadecimais, escrita de tras
// para frente. Nibble = lados_divididos | (xx << 2). Folha (lados = 0): xx e o
// filamento (0 = sem pintura); xx = 3 indica que o filamento vem no nibble seguinte
// (valor + 3) ou, se esse for 15, no outro (valor + 18). No dividido: seguem lados + 1 filhos.
// Devolve a string com cada filamento trocado por visitar(filamento), ou null se malformada.
const HEX = '0123456789ABCDEF';

function percorrerPintura(str, visitar) {
  const n = str.length;
  const saida = [];
  let i = n - 1, pendentes = 1;
  const proximo = () => (i < 0 ? NaN : parseInt(str[i--], 16));
  while (pendentes > 0) {
    const c = proximo();
    if (isNaN(c)) return null;
    const lados = c & 3;
    if (lados) { saida.push(c); pendentes += lados; continue; }
    let f = c >> 2;
    if (f === 3) {
      const e = proximo();
      if (isNaN(e)) return null;
      if (e < 15) f = e + 3;
      else {
        const e2 = proximo();
        if (isNaN(e2)) return null;
        f = e2 + 18;
      }
    }
    const novo = visitar(f);
    if (novo < 3) saida.push(novo << 2);
    else if (novo <= 17) saida.push(12, novo - 3);
    else saida.push(12, 15, novo - 18);
    pendentes--;
  }
  if (i !== -1) return null;
  let r = '';
  for (let k = saida.length - 1; k >= 0; k--) r += HEX[saida[k]];
  return r;
}

function lerPintura(str) {
  const filamentos = new Set();
  let semPintura = false;
  const ok = percorrerPintura(str, (f) => { if (f) filamentos.add(f); else semPintura = true; return f; });
  return ok === null ? null : { filamentos: [...filamentos], semPintura };
}

function trocarPintura(texto, mapa, cache) {
  return texto.replace(/paint_color="([0-9A-Fa-f]+)"/g, (tudo, cod) => {
    let novo = cache.get(cod);
    if (novo === undefined) {
      novo = percorrerPintura(cod, (f) => mapa[f] || f);
      if (novo === null) novo = cod;
      if (cache.size < 50000) cache.set(cod, novo);
    }
    return 'paint_color="' + novo + '"';
  });
}

// Acumula, por objeto de um arquivo de malha, os filamentos pintados.
function criarVarredor() {
  const objetos = {};
  const cache = new Map();
  const re = /<object\b[^>]*?\bid="(\d+)"|<triangle\b([^>]*)>/g;
  let atual = null;
  const v = { objetos, ilegivel: false, pintados: 0 };
  v.bloco = (txt) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(txt))) {
      if (m[1] !== undefined) {
        atual = objetos[m[1]] || (objetos[m[1]] = { filamentos: new Set(), triangulos: 0, semPintura: 0 });
        continue;
      }
      if (!atual) continue;
      atual.triangulos++;
      const p = m[2].indexOf('paint_color="');
      const cod = p < 0 ? '' : m[2].slice(p + 13, m[2].indexOf('"', p + 13));
      if (!cod) { atual.semPintura++; continue; }
      v.pintados++;
      let info = cache.get(cod);
      if (info === undefined) {
        info = lerPintura(cod);
        if (cache.size < 50000) cache.set(cod, info);
      }
      if (!info) { v.ilegivel = true; continue; }
      for (const f of info.filamentos) atual.filamentos.add(f);
      if (info.semPintura) atual.semPintura++;
    }
  };
  return v;
}

// Le um arquivo de malha em pedacos, entregando sempre texto que termina em '>'.
async function emPedacos(entrada, usar) {
  const leitor = Zip.fluxo(entrada).pipeThrough(new TextDecoderStream()).getReader();
  let resto = '';
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    const t = resto + value;
    const corte = t.lastIndexOf('>');
    if (corte < 0) { resto = t; continue; }
    usar(t.slice(0, corte + 1));
    resto = t.slice(corte + 1);
  }
  if (resto) usar(resto);
}

// Reescreve a pintura de um arquivo de malha sem carrega-lo inteiro na memoria.
async function reescreverMalha(entrada, mapa) {
  const enc = new TextEncoder();
  const cache = new Map();
  let crc = 0xffffffff, usize = 0, resto = '';
  const emitir = (txt, ctl) => {
    const bytes = enc.encode(trocarPintura(txt, mapa, cache));
    crc = Zip.crcParcial(crc, bytes);
    usize += bytes.length;
    ctl.enqueue(bytes);
  };
  const filtro = new TransformStream({
    transform(pedaco, ctl) {
      const t = resto + pedaco;
      const corte = t.lastIndexOf('>');
      if (corte < 0) { resto = t; return; }
      resto = t.slice(corte + 1);
      emitir(t.slice(0, corte + 1), ctl);
    },
    flush(ctl) { if (resto) emitir(resto, ctl); },
  });
  const saida = Zip.fluxo(entrada)
    .pipeThrough(new TextDecoderStream('utf-8', { ignoreBOM: true }))
    .pipeThrough(filtro)
    .pipeThrough(new CompressionStream('deflate-raw'));
  const bruto = new Uint8Array(await new Response(saida).arrayBuffer());
  return { metodo: 8, crc: (crc ^ 0xffffffff) >>> 0, csize: bruto.length, usize, bruto };
}

/* ---------- leitura dos XML ---------- */

function atributo(txt, nome) {
  const m = new RegExp('\\b' + nome + '="([^"]*)"').exec(txt);
  return m ? m[1] : null;
}

function meta(txt, chave) {
  const m = new RegExp('<metadata\\s+key="' + chave + '"\\s+value="([^"]*)"').exec(txt);
  return m ? m[1] : null;
}

// Ajustes de impressao gravados no proprio objeto ou peca (o resto e estrutura do arquivo).
const CHAVES_DE_ESTRUTURA = /^(name|extruder|matrix|source_.*|mesh_stat)$/;
function ajustesProprios(txt) {
  const lista = [];
  const re = /<metadata\s+key="([^"]+)"\s+value="([^"]*)"/g;
  let m;
  while ((m = re.exec(txt))) if (!CHAVES_DE_ESTRUTURA.test(m[1])) lista.push({ chave: m[1], valor: m[2] });
  return lista;
}

function lerAjustes(xml) {
  const objetos = {};
  const reObj = /<object\s+id="(\d+)"[^>]*>([\s\S]*?)<\/object>/g;
  let m;
  while ((m = reObj.exec(xml))) {
    const corpo = m[2];
    const cabeca = corpo.split('<part')[0];
    const partes = [];
    const rePart = /<part\s+([^>]*)>([\s\S]*?)<\/part>/g;
    let p;
    while ((p = rePart.exec(corpo))) {
      partes.push({
        id: +atributo(p[1], 'id'),
        subtipo: atributo(p[1], 'subtype') || 'normal_part',
        extrusor: +meta(p[2], 'extruder') || 0,
        nome: meta(p[2], 'name') || '',
        ajustes: ajustesProprios(p[2]),
      });
    }
    const outros = [];
    const reFil = /<metadata\s+key="[a-z_]*_filament"\s+value="(\d+)"/g;
    let f;
    while ((f = reFil.exec(corpo))) if (+f[1] > 0) outros.push(+f[1]);
    objetos[+m[1]] = {
      nome: meta(cabeca, 'name') || '', extrusor: +meta(cabeca, 'extruder') || 0, partes, outros,
      ajustes: ajustesProprios(cabeca),
    };
  }
  const mesas = [];
  const reMesa = /<plate>([\s\S]*?)<\/plate>/g;
  while ((m = reMesa.exec(xml))) {
    const instancias = [];
    const reInst = /<model_instance>([\s\S]*?)<\/model_instance>/g;
    let i;
    while ((i = reInst.exec(m[1]))) {
      const obj = meta(i[1], 'object_id');
      if (obj !== null) instancias.push(+obj);
    }
    mesas.push({ id: +meta(m[1], 'plater_id') || mesas.length + 1, nome: meta(m[1], 'plater_name') || '', objetos: instancias });
  }
  return { objetos, mesas };
}

// objeto do 3dmodel.model -> malhas que o compoem ({ caminho, id })
function lerComponentes(xml) {
  const comps = {};
  const reObj = /<object\b([^>]*)>([\s\S]*?)<\/object>/g;
  let m;
  while ((m = reObj.exec(xml))) {
    const id = +atributo(m[1], 'id');
    const lista = [];
    const reComp = /<component\b([^>]*?)\/?>/g;
    let c;
    while ((c = reComp.exec(m[2]))) {
      const caminho = atributo(c[1], 'p:path');
      lista.push({ caminho: caminho ? caminho.replace(/^\//, '') : MODELO, id: +atributo(c[1], 'objectid') });
    }
    if (!lista.length && /<mesh\b/.test(m[2])) lista.push({ caminho: MODELO, id });
    comps[id] = lista;
  }
  return comps;
}

function lerItens(xml) {
  const itens = [];
  const re = /<item\b[^>]*\/>/g;
  let m;
  while ((m = re.exec(xml))) itens.push(+atributo(m[0], 'objectid'));
  return itens;
}

function lerMetadados(xml) {
  const dados = {};
  const re = /<metadata\s+name="([^"]+)"[^>]*>([^<]*)<\/metadata>/g;
  let m;
  while ((m = re.exec(xml))) dados[m[1]] = m[2];
  return dados;
}

// mesa -> filamentos pedidos por troca de filamento em uma camada
function lerTrocasDeCamada(xml) {
  const porMesa = {};
  const reMesa = /<plate>([\s\S]*?)<\/plate>/g;
  let m;
  while ((m = reMesa.exec(xml || ''))) {
    const id = +((/<plate_info\b[^>]*\bid="(\d+)"/.exec(m[1]) || [])[1] || 1);
    const reCamada = /<layer\b[^>]*>/g;
    let c;
    while ((c = reCamada.exec(m[1]))) {
      const f = +atributo(c[0], 'extruder');
      if (atributo(c[0], 'type') === '2' && f > 0) (porMesa[id] || (porMesa[id] = new Set())).add(f);
    }
  }
  return porMesa;
}

function retangulo(area) {
  if (!Array.isArray(area)) return null;
  const pts = area.map((p) => String(p).split('x').map(Number)).filter((p) => p.length === 2 && !p.some(isNaN));
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (!(x1 > x0 && y1 > y0)) return null;
  // No fatiador as mesas ficam em grade, com 1/5 da mesa de espaco entre elas.
  return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, passoX: 1.2 * (x1 - x0), passoY: 1.2 * (y1 - y0) };
}

/* ---------- abrir ---------- */

async function abrir(buffer, nomeArquivo, aoProgredir) {
  const avisar = aoProgredir || (() => {});
  const entradas = Zip.ler(buffer);
  const achar = (n) => entradas.find((e) => e.nome === n);
  const eCfg = achar(CFG);
  if (!eCfg) {
    throw new Error('Este 3MF não traz o perfil de impressão (' + CFG + '). ' +
      'Use um projeto salvo pelo Bambu Studio ou OrcaSlicer, ou baixado do MakerWorld.');
  }
  const cfg = JSON.parse(await Zip.texto(eCfg));
  const modeloXml = achar(MODELO) ? await Zip.texto(achar(MODELO)) : '';
  const ajustesXml = achar(AJUSTES) ? await Zip.texto(achar(AJUSTES)) : '';
  const camadasXml = achar(CAMADAS) ? await Zip.texto(achar(CAMADAS)) : '';

  const { objetos, mesas } = lerAjustes(ajustesXml);
  const componentes = lerComponentes(modeloXml);
  const itens = lerItens(modeloXml);
  if (!mesas.length) mesas.push({ id: 1, nome: '', objetos: itens });

  const pintura = {};
  const malhasPintadas = [];
  let ilegivel = false;
  for (const e of entradas) {
    if (!/^3D\/Objects\/.+\.model$/i.test(e.nome)) continue;
    avisar('Lendo ' + e.nome.split('/').pop());
    const v = criarVarredor();
    await emPedacos(e, v.bloco);
    pintura[e.nome] = v.objetos;
    if (v.pintados) malhasPintadas.push(e.nome);
    ilegivel = ilegivel || v.ilegivel;
  }
  let pinturaNoModelo = false;
  if (/<triangle\b/.test(modeloXml)) {
    const v = criarVarredor();
    v.bloco(modeloXml);
    pintura[MODELO] = v.objetos;
    pinturaNoModelo = v.pintados > 0;
    ilegivel = ilegivel || v.ilegivel;
  }

  const totalFilamentos = (cfg.filament_colour || []).length || 1;
  const filamentosDoObjeto = (id) => {
    const usados = new Set();
    const o = objetos[id] || { extrusor: 0, partes: [], outros: [] };
    const base = o.extrusor || 1;
    const comps = componentes[id] || [];
    const somar = (comp, extrusor) => {
      const p = comp && pintura[comp.caminho] && pintura[comp.caminho][comp.id];
      if (!p || !p.triangulos || p.semPintura > 0) usados.add(extrusor);
      if (p) p.filamentos.forEach((f) => usados.add(f));
    };
    if (!o.partes.length) {
      if (comps.length) comps.forEach((c) => somar(c, base));
      else usados.add(base);
    }
    o.partes.forEach((parte, i) => {
      if (parte.subtipo === 'normal_part') somar(comps.find((c) => c.id === parte.id) || comps[i], parte.extrusor || base);
      else if (parte.subtipo === 'modifier_part' && parte.extrusor) usados.add(parte.extrusor);
    });
    o.outros.forEach((f) => usados.add(f));
    return usados;
  };

  const trocas = lerTrocasDeCamada(camadasXml);
  const ordenar = (s) => [...s].sort((a, b) => a - b);
  const globais = new Set();
  for (const mesa of mesas) {
    const s = new Set();
    for (const id of mesa.objetos) filamentosDoObjeto(id).forEach((f) => s.add(f));
    (trocas[mesa.id] || []).forEach((f) => s.add(f));
    mesa.filamentos = ordenar(s);
    mesa.filamentos.forEach((f) => globais.add(f));
  }
  for (const id of new Set([...Object.keys(objetos).map(Number), ...itens])) {
    filamentosDoObjeto(id).forEach((f) => globais.add(f));
  }
  if (String(cfg.enable_support) === '1') {
    for (const k of ['support_filament', 'support_interface_filament']) if (+cfg[k] > 0) globais.add(+cfg[k]);
  }
  if (!globais.size) globais.add(1);

  // A troca de filamento por camada vale para a mesa inteira, entao conta para os objetos dela.
  const objetosComCoresDemais = [];
  for (const id of new Set([...Object.keys(objetos).map(Number), ...itens])) {
    const doObjeto = mesas.filter((m) => m.objetos.includes(id));
    const s = filamentosDoObjeto(id);
    doObjeto.forEach((m) => (trocas[m.id] || []).forEach((f) => s.add(f)));
    if (s.size > MAX_CORES_POR_OBJETO) {
      objetosComCoresDemais.push({ nome: (objetos[id] || {}).nome || '', mesas: doObjeto.map((m) => m.id), filamentos: ordenar(s) });
    }
  }

  objetosComCoresDemais.sort((a, b) => b.filamentos.length - a.filamentos.length);

  return {
    nome: nomeArquivo || 'projeto.3mf',
    entradas, cfg, modeloXml, ajustesXml, camadasXml,
    metadados: lerMetadados(modeloXml),
    mesas,
    objetos,
    objetosComCoresDemais,
    totalFilamentos,
    // Com pintura que nao deu para ler, a renumeracao poderia trocar cores: mantem todos.
    usados: ilegivel ? Array.from({ length: totalFilamentos }, (_, i) => i + 1) : ordenar(globais),
    malhasPintadas, pinturaNoModelo, pinturaIlegivel: ilegivel,
  };
}

/* ---------- plano de filamentos ---------- */

function normalizarCor(c) {
  const m = /^#?([0-9A-Fa-f]{6})/.exec(String(c || '').trim());
  return m ? '#' + m[1].toUpperCase() : COR_VAGA;
}

function planejar(projeto, destino) {
  const maq = destino.maquina;
  const bicos = (maq.nozzle_diameter || ['0.4']).length;
  const trocador = String(maq.single_extruder_multi_material) === '1';
  const usados = projeto.usados;
  const erros = [], avisos = [];
  const mapa = {};
  usados.forEach((f, i) => { mapa[f] = i + 1; });

  // Sem trocador, cada cor ocupa um bico: a paleta tem pelo menos o tamanho da impressora.
  // Com mais cores que bicos, todas vao para o arquivo e a distribuicao fica no fatiador.
  let n = usados.length;
  if (!trocador) {
    if (n > bicos) {
      avisos.push('A ' + destino.nome + ' tem ' + bicos + ' bicos e este projeto usa ' + n +
        ' cores. O arquivo leva todas; ajuste as cores no fatiador.');
    }
    n = Math.max(n, bicos);
  }
  if (destino.slots) {
    const cheias = projeto.mesas.filter((m) => m.filamentos.length > destino.slots).map((m) => m.id);
    if (cheias.length) {
      avisos.push('A ' + destino.nome + ' carrega ' + destino.slots + ' filamentos por vez. ' +
        (cheias.length === 1 ? 'A mesa ' + cheias[0] + ' usa' : 'As mesas ' + cheias.join(', ') + ' usam') + ' mais que isso.');
    }
  }
  const o = retangulo(projeto.cfg.printable_area), d = retangulo(maq.printable_area);
  if (o && d && (d.x1 - d.x0 < o.x1 - o.x0 || d.y1 - d.y0 < o.y1 - o.y0)) {
    avisos.push('A mesa de destino (' + (d.x1 - d.x0) + '×' + (d.y1 - d.y0) + ' mm) é menor que a de origem (' +
      (o.x1 - o.x0) + '×' + (o.y1 - o.y0) + ' mm). Confira no fatiador se as peças cabem.');
  }
  const tipos = projeto.cfg.filament_type || [];
  const naoPla = usados.filter((f) => tipos[f - 1] && !/^PLA/i.test(tipos[f - 1]));
  if (naoPla.length) {
    avisos.push('O autor usou ' + [...new Set(naoPla.map((f) => tipos[f - 1]))].join(', ') +
      ' (filamento ' + naoPla.join(', ') + '). O arquivo convertido sai com perfil de PLA: troque o filamento no fatiador.');
  }
  if (projeto.pinturaIlegivel) {
    avisos.push('Parte da pintura não pôde ser lida; todos os filamentos do projeto foram mantidos. ' +
      'A contagem de cores por objeto pode estar incompleta: confira no fatiador.');
  }

  const origem = projeto.cfg.filament_colour || [];
  const antigos = Array.from({ length: n }, (_, i) => usados[i] || null);
  const cores = antigos.map((f) => (f ? normalizarCor(origem[f - 1]) : COR_VAGA));
  return { mapa, n, antigos, cores, identidade: usados.every((f, i) => f === i + 1), erros, avisos };
}

/* ---------- perfil de impressao ---------- */

// r: valor do autor, s: padrao de fabrica da origem, y: padrao do destino.
// Leva a proporcao r/s para o destino, sem passar do que o autor pediu.
function proporcional(r, s, y) {
  if (isNaN(y) || !y || !s || !r) return r;
  const z = (y * r) / s;
  const v = r < s ? Math.max(z, Math.min(r, y)) : Math.min(z, Math.max(r, y));
  return Math.max(1, Math.round(v));
}

function matrizDePurga(src, plano, bicos) {
  const m = src.flush_volumes_matrix;
  const k = (src.filament_colour || []).length;
  if (!Array.isArray(m) || !k || m.length < k * k) return null;
  const bloco = [];
  for (let i = 0; i < plano.n; i++) {
    for (let j = 0; j < plano.n; j++) {
      const a = plano.antigos[i], b = plano.antigos[j];
      bloco.push(i === j ? '0' : a && b && a <= k && b <= k ? String(m[(a - 1) * k + (b - 1)]) : PURGA_PADRAO);
    }
  }
  return [].concat(...repetir(bicos, bloco));
}

// Torre de purga: mesma posicao em relacao ao centro da mesa, sem sair da mesa de destino.
function posicoesDaTorre(src, cfg, nMesas) {
  const xs = src.wipe_tower_x, ys = src.wipe_tower_y;
  const o = retangulo(src.printable_area), d = retangulo(cfg.printable_area);
  if (!Array.isArray(xs) || !Array.isArray(ys) || !xs.length || !ys.length || !o || !d) return null;
  const lado = Math.max(numero(simples(cfg.prime_tower_width)) || 0, 35);
  const limitar = (v, min, max) => Math.min(Math.max(v, min), Math.max(min, max));
  const x = [], y = [];
  for (let i = 0; i < nMesas; i++) {
    const px = numero(xs[Math.min(i, xs.length - 1)]), py = numero(ys[Math.min(i, ys.length - 1)]);
    if (isNaN(px) || isNaN(py)) return null;
    x.push(String(+limitar(px + d.cx - o.cx, d.x0 + MARGEM_TORRE, d.x1 - lado - MARGEM_TORRE).toFixed(3)));
    y.push(String(+limitar(py + d.cy - o.cy, d.y0 + MARGEM_TORRE, d.y1 - lado - MARGEM_TORRE).toFixed(3)));
  }
  return { x, y };
}

// O que o autor tem de diferente do padrao de fabrica da impressora dele:
// - motivo 'autor': o que ele mudou no perfil que escolheu (a lista vem no proprio arquivo);
// - motivo 'perfil': o que o perfil escolhido muda sobre o padrao (ex.: "0.16mm High Quality").
function ajustesDoAutor(src) {
  const marcadas = String((src.different_settings_to_system || [''])[0] || '').split(';').filter(Boolean);
  const lista = [];
  for (const k of marcadas) {
    if (!NAO_LEVAR.has(k) && k in src) lista.push({ chave: k, valor: simples(src[k]), motivo: 'autor' });
  }
  const fabrica = PERFIS.origens[src.printer_model];
  const nivel = String((Array.isArray(src.inherits_group) && src.inherits_group[0]) || src.print_settings_id || '');
  if (fabrica && nivel && nivel !== fabrica.processo) {
    const ja = new Set(marcadas);
    for (const k of NIVEL_IGUAL) {
      if (ja.has(k) || !(k in src) || !(k in fabrica.valores) || mesmoValor(src[k], fabrica.valores[k])) continue;
      lista.push({ chave: k, valor: simples(src[k]), motivo: 'perfil', fabrica: fabrica.valores[k] });
    }
    for (const k of NIVEL_PROPORCIONAL) {
      if (ja.has(k) || !(k in src) || !(k in fabrica.valores)) continue;
      const r = numero(simples(src[k])), s = numero(fabrica.valores[k]);
      if (isNaN(r) || isNaN(s) || r === s) continue;
      lista.push({ chave: k, valor: simples(src[k]), motivo: 'perfil', fabrica: fabrica.valores[k], proporcional: true });
    }
  }
  return lista;
}

function montarConfig(projeto, destino, plano) {
  const src = projeto.cfg;
  const maq = destino.maquina, proc = destino.processo;
  const cfg = Object.assign(copia(maq), copia(proc));
  for (const [k, v] of Object.entries(destino.filamento)) cfg[k] = Array.isArray(v) ? repetir(plano.n, v[0]) : v;

  // O que o fatiador oficial da impressora conhece: opcoes de processo, padroes e valores de lista.
  const fatiador = PERFIS.fatiadores[destino.fatiador];
  // Sobreposicoes de filamento que o perfil nao define: "nil" (sem sobreposicao), uma por filamento.
  // Com menos entradas que filamentos, o fatiador cai ao fatiar para uma impressora de varios bicos.
  for (const k of fatiador.sobreposicoes_filamento) if (!(k in cfg)) cfg[k] = repetir(plano.n, 'nil');
  const opcoes = new Set(fatiador.opcoes_processo);
  const motivos = {};
  const gravar = (k, v, motivo) => {
    cfg[k] = Array.isArray(proc[k]) ? [String(v)] : String(v);
    motivos[k] = motivo;
  };

  // 1) leva cada ajuste do autor que o destino entende; o resto fica no padrao da impressora
  const ausentes = [], invalidos = [];
  for (const a of ajustesDoAutor(src)) {
    const k = a.chave;
    if (!opcoes.has(k)) { ausentes.push(a); continue; }
    let v = traduzir(k, a.valor);
    if (!aceito(k, v, destino)) { invalidos.push(a); continue; }
    if (k.endsWith('_filament')) v = +v > 0 ? plano.mapa[+v] || 1 : 0;
    if (a.proporcional) v = proporcional(numero(a.valor), numero(a.fabrica), numero(simples(cfg[k])));
    gravar(k, v, a.motivo);
  }
  const ignorados = ausentes.map((a) => a.chave).sort();

  // 3) nada acima do que a impressora de destino alcanca
  const tetoAcel = numero(simples(maq.machine_max_acceleration_extruding));
  const tetoVel = Math.min(numero(simples(maq.machine_max_speed_x)), numero(simples(maq.machine_max_speed_y)));
  for (const k of Object.keys(motivos)) {
    const v = numero(simples(cfg[k]));
    const teto = k.endsWith('_acceleration') ? tetoAcel : k.endsWith('_speed') ? tetoVel : NaN;
    if (!isNaN(v) && teto > 0 && v > teto) gravar(k, teto, motivos[k]);
  }
  // Mais rapido que o padrao do destino so ate onde a vazao do filamento acompanha.
  const bico = numero(simples(maq.nozzle_diameter)) || 0.4;
  const vazao = numero(simples(cfg.filament_max_volumetric_speed));
  const largura = (chave) => {
    const bruto = String(simples(cfg[chave]) == null ? '' : simples(cfg[chave])).trim();
    const v = parseFloat(bruto);
    if (!(v > 0)) return bico * 1.125;
    return bruto.endsWith('%') ? (bico * v) / 100 : v;
  };
  for (const k of Object.keys(motivos)) {
    if (!(k in LARGURA_DA_VELOCIDADE) || !(vazao > 0)) continue;
    const v = numero(simples(cfg[k])), padrao = numero(simples(proc[k]));
    const altura = numero(simples(k.startsWith('initial_layer') ? cfg.initial_layer_print_height : cfg.layer_height));
    if (isNaN(v) || isNaN(padrao) || !(altura > 0) || v <= padrao) continue;
    const limite = Math.max(padrao, Math.floor(vazao / (altura * largura(LARGURA_DA_VELOCIDADE[k]))));
    if (v > limite) gravar(k, limite, motivos[k]);
  }

  // Padrao de cada opcao no destino: o perfil da impressora ou, se ele nao define, o do fatiador
  // (que e presumido: nao ha o codigo dos fatiadores oficiais para conferir).
  const padraoDe = (k) => (k in proc ? simples(proc[k]) : k in fatiador.padroes_processo ? fatiador.padroes_processo[k] : null);
  // Um item por ajuste: o que deve aparecer no fatiador de destino e em que estado.
  const conferencia = Object.keys(motivos).sort().map((k) => {
    const valor = simples(cfg[k]), padrao = padraoDe(k);
    return {
      chave: k, valor, padrao, motivo: motivos[k],
      autor: k in src ? simples(src[k]) : null,
      estado: padrao === null || !mesmoAjuste(k, valor, padrao) ? 'destacado' : 'padrao',
    };
  });
  // O destino nao conhece este valor, ou nem tem esta opcao: fica o padrao da impressora.
  for (const a of invalidos) conferencia.push({ chave: a.chave, valor: padraoDe(a.chave), padrao: padraoDe(a.chave), motivo: a.motivo, autor: a.valor, estado: 'invalido' });
  for (const a of ausentes) conferencia.push({ chave: a.chave, autor: a.valor, motivo: a.motivo, estado: 'ausente' });
  const ajustes = conferencia.filter((c) => c.estado === 'destacado');

  cfg.name = 'project_settings';
  cfg.from = 'project';
  cfg.version = fatiador.versao_projeto || src.version || '';
  cfg.printer_settings_id = destino.nome_maquina;
  cfg.print_settings_id = destino.nome_processo;
  cfg.print_compatible_printers = [destino.nome_maquina];
  cfg.filament_settings_id = repetir(plano.n, destino.nome_filamento);
  cfg.filament_ids = repetir(plano.n, destino.id_filamento);
  cfg.filament_colour = plano.cores;
  cfg.curr_bed_type = 'Textured PEI Plate';
  cfg.flush_volumes_vector = repetir(plano.n * 2, '140');
  const bicos = (maq.nozzle_diameter || ['0.4']).length;
  const matriz = matrizDePurga(src, plano, bicos);
  if (matriz) cfg.flush_volumes_matrix = matriz;
  // Multiplicador de purga: o da impressora, quando o perfil dela define um (o Anycubic Slicer Next
  // impoe esse valor de qualquer jeito); senao 1, um por bico, como o Danilo usa no Flash Studio.
  // Sem a chave o fatiador aplica o padrao dele (0.3 no Flash Studio) sobre a matriz do autor e purga bem menos.
  cfg.flush_multiplier = maq.printer_flush_multiplier != null ? String(simples(maq.printer_flush_multiplier)) : repetir(bicos, '1');
  const torre = posicoesDaTorre(src, cfg, Math.max(projeto.mesas.length, 1));
  if (torre) { cfg.wipe_tower_x = torre.x; cfg.wipe_tower_y = torre.y; }
  // Lista de alterados: o que difere do padrao e tambem o que so bate com um padrao presumido.
  // Se o padrao real do fatiador for outro, o valor do autor continua valendo.
  const alterados = conferencia.filter((c) => c.estado === 'destacado' || (c.estado === 'padrao' && !(c.chave in proc)));
  cfg.different_settings_to_system = [alterados.map((a) => a.chave).join(';'), ...repetir(plano.n + 1, '')];
  cfg.inherits_group = repetir(plano.n + 2, '');
  return { cfg, ajustes, ignorados, conferencia };
}

/* ---------- reescrita dos XML ---------- */

// Cada objeto continua no mesmo lugar em relacao ao centro da sua mesa.
function recentralizar(xml, areaOrigem, areaDestino) {
  const o = retangulo(areaOrigem), d = retangulo(areaDestino);
  if (!o || !d) return xml;
  return xml.replace(/(<item\b[^>]*?\btransform=")([^"]*)(")/g, (tudo, antes, t, depois) => {
    const v = t.trim().split(/\s+/);
    const x = Number(v[9]), y = Number(v[10]);
    if (v.length !== 12 || isNaN(x) || isNaN(y)) return tudo;
    const col = Math.round((x - o.cx) / o.passoX), lin = Math.round((y - o.cy) / o.passoY);
    v[9] = String(+(x - o.cx - col * o.passoX + d.cx + col * d.passoX).toFixed(6));
    v[10] = String(+(y - o.cy - lin * o.passoY + d.cy + lin * d.passoY).toFixed(6));
    return antes + v.join(' ') + depois;
  });
}

function reescreverAjustes(xml, plano) {
  if (!plano.identidade) {
    xml = xml.replace(/(<metadata\s+key="(?:extruder|[a-z_]*_filament)"\s+value=")(\d+)(")/g,
      (tudo, antes, v, depois) => (+v > 0 ? antes + (plano.mapa[+v] || 1) + depois : tudo));
  }
  xml = xml.replace(/(<metadata\s+key="([a-z_0-9]+)"\s+value=")([^"]*)(")/g,
    (tudo, antes, chave, v, depois) => (VALORES_BAMBU[chave] ? antes + traduzir(chave, v) + depois : tudo));
  return xml.replace(/(<metadata\s+key="filament_maps"\s+value=")[^"]*(")/g,
    (tudo, antes, depois) => antes + repetir(plano.n, '1').join(' ') + depois);
}

function reescreverCamadas(xml, plano) {
  return xml.replace(/<layer\b[^>]*>/g, (tag) => {
    const f = +atributo(tag, 'extruder');
    if (atributo(tag, 'type') !== '2' || !(f > 0)) return tag;
    return tag.replace(/\bextruder="\d+"/, 'extruder="' + (plano.mapa[f] || 1) + '"');
  });
}

/* ---------- converter ---------- */

function previa(projeto, destino) {
  const plano = planejar(projeto, destino);
  const { cfg, ajustes, ignorados, conferencia } = montarConfig(projeto, destino, plano);
  return { plano, cfg, ajustes, ignorados, conferencia };
}

function nomeDeSaida(projeto, destino) {
  return projeto.nome.replace(/\.3mf$/i, '') + '_' + destino.nome.replace(/[^A-Za-z0-9]+/g, '_') + '.3mf';
}

async function converter(projeto, destino, aoProgredir) {
  const avisar = aoProgredir || (() => {});
  const { plano, cfg, ajustes, ignorados } = previa(projeto, destino);
  if (plano.erros.length) throw new Error(plano.erros.join(' '));

  const novos = {};
  novos[CFG] = await Zip.deTexto(JSON.stringify(cfg, null, 4));

  if (projeto.modeloXml) {
    let modelo = recentralizar(projeto.modeloXml, projeto.cfg.printable_area, cfg.printable_area);
    if (!plano.identidade && projeto.pinturaNoModelo) modelo = trocarPintura(modelo, plano.mapa, new Map());
    if (modelo !== projeto.modeloXml) novos[MODELO] = await Zip.deTexto(modelo);
  }
  if (projeto.ajustesXml) {
    const ajustesXml = reescreverAjustes(projeto.ajustesXml, plano);
    if (ajustesXml !== projeto.ajustesXml) novos[AJUSTES] = await Zip.deTexto(ajustesXml);
  }
  if (projeto.camadasXml && !plano.identidade) {
    const camadas = reescreverCamadas(projeto.camadasXml, plano);
    if (camadas !== projeto.camadasXml) novos[CAMADAS] = await Zip.deTexto(camadas);
  }
  if (!plano.identidade) {
    for (const e of projeto.entradas) {
      if (!projeto.malhasPintadas.includes(e.nome)) continue;
      avisar('Renumerando a pintura de ' + e.nome.split('/').pop());
      novos[e.nome] = await reescreverMalha(e, plano.mapa);
    }
  }
  avisar('Montando o arquivo');
  return { partes: Zip.escrever(projeto.entradas, novos), nome: nomeDeSaida(projeto, destino), plano, ajustes, ignorados, cfg };
}

const Conversor = {
  abrir, previa, converter, nomeDeSaida, retangulo, ajustesDoAutor, canonico, mesmoAjuste, traduzir, aceito,
  MAX_CORES_POR_OBJETO,
  // expostos para teste
  percorrerPintura, lerPintura, reescreverMalha, criarVarredor, emPedacos,
};
raiz.Conversor = Conversor;
if (typeof module === 'object' && module.exports) module.exports = Conversor;
})(typeof self !== 'undefined' ? self : globalThis);
