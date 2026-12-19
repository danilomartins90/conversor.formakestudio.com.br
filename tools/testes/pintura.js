// Testa a leitura e a renumeracao da pintura por triangulo (paint_color).
// Uso: node tools/testes/pintura.js <raiz do projeto> <pasta com os .3mf originais> <pasta de saida>
// Precisa de Cenoura.3mf, Mini+Jesus+Otimizado.3mf e jesus_sitting_AMS.3mf na pasta dos originais.
const fs = require('fs'), path = require('path');
const R = process.argv[2], EX = process.argv[3], OUT = process.argv[4];
const Zip = require(R + '/js/zip.js'), PERFIS = require(R + '/js/perfis.js'), C = require(R + '/js/conversor.js');
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const junta = (partes) => Buffer.concat(partes.map(x => Buffer.from(x.buffer, x.byteOffset, x.byteLength)));
(async () => {
  // (a) ida e volta de todas as strings de pintura + (b) reescrita com mapa identidade = bytes originais
  for (const arq of ['Cenoura.3mf', 'Mini+Jesus+Otimizado.3mf', 'jesus_sitting_AMS.3mf']) {
    const entradas = Zip.ler(ab(fs.readFileSync(path.join(EX, arq))));
    for (const e of entradas) {
      if (!/^3D\/Objects\/.+\.model$/.test(e.nome)) continue;
      let total = 0, falhas = 0, diferentes = 0, divididos = 0; const vistos = new Set(); const hist = {};
      await C.emPedacos(e, (txt) => {
        const re = /paint_color="([0-9A-Fa-f]+)"/g; let m;
        while ((m = re.exec(txt))) {
          total++;
          if (vistos.has(m[1])) continue; vistos.add(m[1]);
          const r = C.percorrerPintura(m[1], (f) => { hist[f] = (hist[f] || 0) + 1; return f; });
          if (r === null) falhas++; else if (r !== m[1]) diferentes++;
          if (m[1].length > 2) divididos++;
        }
      });
      if (!total) continue;
      const t0 = Date.now();
      const igual = await C.reescreverMalha(e, {});
      console.log(arq, e.nome, '| triangulos pintados', total, '| strings distintas', vistos.size, '(com divisao:', divididos + ')',
        '| malformadas', falhas, '| ida-e-volta diferente', diferentes, '| filamentos', JSON.stringify(Object.keys(hist)),
        '| reescrita identidade: crc igual', igual.crc === e.crc, 'tamanho igual', igual.usize === e.usize, (Date.now() - t0) + 'ms');
    }
  }
  // (c)+(d) projeto sintetico: Cenoura com a pintura movida para os filamentos 3 e 1, e 3 filamentos no perfil
  const orig = Zip.ler(ab(fs.readFileSync(path.join(EX, 'Cenoura.3mf'))));
  const malha = orig.find(e => /^3D\/Objects\//.test(e.nome));
  const cfg = JSON.parse(await Zip.texto(orig.find(e => e.nome === 'Metadata/project_settings.config')));
  cfg.filament_colour = ['#111111', '#222222', '#333333'];
  cfg.flush_volumes_matrix = ['0', '12', '13', '21', '0', '23', '31', '32', '0'];
  const sint = junta(Zip.escrever(orig, {
    [malha.nome]: await C.reescreverMalha(malha, { 1: 3, 2: 1 }),
    'Metadata/project_settings.config': await Zip.deTexto(JSON.stringify(cfg)),
  }));
  const p = await C.abrir(ab(sint), 'sintetico.3mf');
  console.log('\nsintetico: usados', JSON.stringify(p.usados), '| mesas', JSON.stringify(p.mesas.map(m => m.filamentos)));
  const r = await C.converter(p, PERFIS.destinos.any_kx);
  const saida = Zip.ler(ab(junta(r.partes)));
  const esperado = await C.reescreverMalha(malha, { 1: 2, 2: 1 });
  const obtido = saida.find(e => e.nome === malha.nome);
  const v = C.criarVarredor(); await C.emPedacos(obtido, v.bloco);
  console.log('   mapa', JSON.stringify(r.plano.mapa), '| cores', r.plano.cores.join(','), '| matriz', JSON.stringify(r.cfg.flush_volumes_matrix),
    '| malha convertida = esperada (crc):', obtido.crc === esperado.crc, '| filamentos na malha convertida:', JSON.stringify(Object.values(v.objetos).map(o => [...o.filamentos])));
  const ms = await Zip.texto(saida.find(e => e.nome === 'Metadata/model_settings.config'));
  console.log('   extruder no model_settings:', (ms.match(/key="extruder" value="\d+"/g) || []).join(' '));
  fs.writeFileSync(path.join(OUT, 'sintetico_Kobra.3mf'), junta(r.partes));
  // erro esperado: mais cores que bicos
  const toy = JSON.parse(JSON.stringify({ usados: [1, 2, 3, 4, 5], mesas: [{ id: 1, filamentos: [1, 2, 3, 4, 5] }], cfg: p.cfg, pinturaIlegivel: false }));
  try { C.previa(Object.assign({}, p, toy), PERFIS.destinos.ff_c5).plano.erros.forEach(e => console.log('   erro esperado:', e)); } catch (e) { console.log('EXC', e); }
  console.log('   aviso slots:', JSON.stringify(C.previa(Object.assign({}, p, toy), PERFIS.destinos.ff_ad5x).plano.avisos));
})().catch(e => { console.error(e); process.exit(1); });
