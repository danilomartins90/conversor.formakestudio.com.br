// Reconverte os .3mf originais de uma pasta para todas as impressoras e compara com os
// convertidos que ja estiverem la.
// Uso: node tools/testes/reconverter.js <raiz do projeto> <pasta com os .3mf originais> <pasta de saida>
const fs = require('fs'), path = require('path');
const R = process.argv[2], P = process.argv[3], OUT = process.argv[4];
const Zip = require(R + '/js/zip.js'), PERFIS = require(R + '/js/perfis.js'), C = require(R + '/js/conversor.js');
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
(async () => {
  const sufixos = Object.values(PERFIS.destinos).map(d => '_' + d.nome.replace(/[^A-Za-z0-9]+/g, '_') + '.3mf');
  let iguais = 0, total = 0; const difs = {};
  // fora: convertidos nossos e os da ferramenta de referencia (_projeto_, _0.4_nozzle)
  for (const orig of fs.readdirSync(P).filter(a => /\.3mf$/i.test(a) && !sufixos.some(s => a.endsWith(s)) && !/_projeto_|_nozzle\.3mf$/.test(a))) {
    fs.copyFileSync(path.join(P, orig), path.join(OUT, orig));
    const p = await C.abrir(ab(fs.readFileSync(path.join(P, orig))), orig);
    for (const d of Object.values(PERFIS.destinos)) {
      const r = await C.converter(p, d);
      fs.writeFileSync(path.join(OUT, r.nome), Buffer.concat(r.partes.map(x => Buffer.from(x.buffer, x.byteOffset, x.byteLength))));
      const antigo = path.join(P, r.nome); if (!fs.existsSync(antigo)) continue;
      total++;
      const ea = Zip.ler(ab(fs.readFileSync(antigo))), en = Zip.ler(ab(fs.readFileSync(path.join(OUT, r.nome))));
      const mud = en.filter((e, i) => e.crc !== ea[i].crc).map(e => e.nome);
      const ca = JSON.parse(await Zip.texto(ea.find(e => e.nome === 'Metadata/project_settings.config'))), cn = r.cfg;
      const ks = [...new Set([...Object.keys(ca), ...Object.keys(cn)])].filter(k => JSON.stringify(ca[k]) !== JSON.stringify(cn[k]));
      if (!mud.length) iguais++;
      for (const k of ks) (difs[k + ': ' + JSON.stringify(ca[k]) + ' -> ' + JSON.stringify(cn[k])] ||= []).push(r.nome);
      if (mud.some(m => m !== 'Metadata/project_settings.config')) console.log('ATENCAO: mudou alem do perfil em', r.nome, mud);
    }
  }
  console.log('convertidos ja existentes na pasta de origem e comparados:', total, '| identicos:', iguais);
  for (const [k, v] of Object.entries(difs)) console.log('  diferenca no perfil em', v.length, 'arquivo(s):', k);
})();
