// Compara, par a par, o original, o nosso convertido e o da ferramenta de referencia.
// Uso: node tools/testes/comparar_referencia.js <raiz do projeto> <pasta>
// A pasta tem tres subpastas: orig/<nome>.3mf, nosso/<nome>_<Impressora>.3mf e ref/<nome>_<Impressora>.3mf,
// com <Impressora> igual a Anycubic_Kobra_X, Flashforge_AD5X ou Flashforge_Creator_5.
const fs = require('fs'), path = require('path');
const [R, V] = process.argv.slice(2);
const Zip = require(R + '/js/zip.js'), P = require(R + '/js/perfis.js'), C = require(R + '/js/conversor.js');
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const s = (v) => (Array.isArray(v) ? v[0] : v);
const j = (v) => (v === undefined ? '<aus>' : JSON.stringify(v));
const curto = (v, n = 46) => { const t = j(v).replace(/\\n/g, '⏎'); return t.length > n ? t.slice(0, n) + '…' : t; };
const IDS = { Anycubic_Kobra_X: 'any_kx', Flashforge_AD5X: 'ff_ad5x', Flashforge_Creator_5: 'ff_c5' };
const ler = async (arq) => { const es = Zip.ler(ab(fs.readFileSync(arq))); const m = new Map(es.map((e) => [e.nome, e])); return { es, m, txt: async (n) => (m.has(n) ? Zip.texto(m.get(n)) : null) }; };
(async () => {
  for (const arq of fs.readdirSync(V + '/ref').sort()) {
    const mm = arq.match(/^(.*)_(Anycubic_Kobra_X|Flashforge_AD5X|Flashforge_Creator_5)\.3mf$/);
    const id = IDS[mm[2]], d = P.destinos[id], fat = P.fatiadores[d.fatiador];
    const o = await ler(`${V}/orig/${mm[1]}.3mf`), n = await ler(`${V}/nosso/${arq}`), r = await ler(`${V}/ref/${arq}`);
    console.log('\n' + '='.repeat(110) + '\n' + mm[1] + '  ->  ' + d.nome + '\n' + '='.repeat(110));
    // 1. zip
    const mesmoModelo = o.es.length === r.es.length && o.es.every((e) => r.m.has(e.nome));
    const dn = n.es.filter((e) => o.m.get(e.nome).crc !== e.crc).map((e) => e.nome);
    const dr = mesmoModelo ? r.es.filter((e) => o.m.get(e.nome).crc !== e.crc).map((e) => e.nome) : null;
    console.log('1. ZIP   entradas: original', o.es.length, 'nosso', n.es.length, 'ref', r.es.length, mesmoModelo ? '' : '  <<< A REFERENCIA E OUTRO MODELO (entradas diferentes)');
    console.log('   nosso mudou em relacao ao original:', dn.map((x) => x.replace(/^.*\//, '')).join(', '));
    if (dr) console.log('   ref   mudou em relacao ao original:', dr.map((x) => x.replace(/^.*\//, '')).join(', '));
    const nr = mesmoModelo ? n.es.filter((e) => r.m.get(e.nome).crc !== e.crc).map((e) => e.nome) : [];
    if (mesmoModelo) console.log('   nosso x ref, conteudo diferente:', nr.map((x) => x.replace(/^.*\//, '')).join(', ') || 'nenhum');
    // 2. posicoes
    if (mesmoModelo) {
      const itens = (x) => [...x.matchAll(/<item\b[^>]*transform="([^"]*)"/g)].map((m) => m[1]);
      const a = itens(await n.txt('3D/3dmodel.model')), b = itens(await r.txt('3D/3dmodel.model'));
      let maior = 0; a.forEach((t, i) => { const x = t.split(/\s+/).map(Number), y = (b[i] || '').split(/\s+/).map(Number); x.forEach((v, k) => { maior = Math.max(maior, Math.abs(v - y[k])); }); });
      console.log('2. POSICAO  objetos:', a.length, b.length, '| maior diferenca em qualquer numero da transformacao:', maior.toExponential(1), a.length === b.length && maior < 1e-4 ? '=> IGUAL' : '=> DIFERENTE');
      const ma = await n.txt('Metadata/model_settings.config'), mb = await r.txt('Metadata/model_settings.config');
      const la = ma.split('\n').map((x) => x.trim()), lb = mb.split('\n').map((x) => x.trim());
      const sa = lb.filter((x) => !la.includes(x)), sb = la.filter((x) => !lb.includes(x));
      console.log('3. OBJETOS (model_settings)  linhas so na ref:', sa.length ? sa.join(' ') : 'nenhuma', '| so no nosso:', sb.length ? sb.join(' ') : 'nenhuma');
    }
    // 4. perfil
    const O = JSON.parse(await o.txt('Metadata/project_settings.config')), N = JSON.parse(await n.txt('Metadata/project_settings.config')), Rr = JSON.parse(await r.txt('Metadata/project_settings.config'));
    console.log('4. IDENTIDADE');
    for (const k of ['printer_settings_id', 'print_settings_id', 'filament_settings_id', 'printer_model', 'version'])
      console.log('   ' + k.padEnd(22), j(N[k]) === j(Rr[k]) ? 'IGUAL  ' + curto(s(N[k]), 60) : 'DIF    nosso=' + curto(N[k], 60) + ' ref=' + curto(Rr[k], 60));
    if (!mesmoModelo) { console.log('   (cores, purga, torre e ajustes do autor nao sao comparaveis: outro modelo)'); }
    else {
      console.log('5. PROJETO');
      for (const k of ['filament_colour', 'flush_volumes_matrix', 'flush_volumes_vector', 'flush_multiplier', 'wipe_tower_x', 'wipe_tower_y', 'curr_bed_type', 'enable_prime_tower'])
        console.log('   ' + k.padEnd(22), j(N[k]) === j(Rr[k]) ? 'IGUAL  ' + curto(N[k], 70) : 'DIF    nosso=' + curto(N[k], 60) + ' | ref=' + curto(Rr[k], 60) + ' | autor=' + curto(O[k], 40));
      const lista = (x) => new Set(String((x.different_settings_to_system || [''])[0]).split(';').filter(Boolean));
      const ln = lista(N), lr = lista(Rr), lo = lista(O);
      const todos = [...new Set([...ln, ...lr])].sort();
      const iguais = todos.filter((k) => ln.has(k) && lr.has(k) && C.mesmoAjuste(k, s(N[k]), s(Rr[k])));
      console.log('6. AJUSTES DO AUTOR  marcados pelo autor:', lo.size, '| alterados no nosso:', ln.size, '| na ref:', lr.size, '| nos dois com o mesmo valor:', iguais.length);
      for (const k of todos.filter((k) => !iguais.includes(k)))
        console.log('   >>> ' + k.padEnd(30), 'autor=' + curto(s(O[k]), 16).padEnd(18), 'nosso=' + (curto(s(N[k]), 16) + (ln.has(k) ? '*' : '')).padEnd(19), 'ref=' + (curto(s(Rr[k]), 16) + (lr.has(k) ? '*' : '')).padEnd(19), 'padrao destino=' + curto(s(d.processo[k]), 14));
      // marcados pelo autor que nenhum levou / que so um trata diferente
      const fora = [...lo].filter((k) => !ln.has(k) && !lr.has(k));
      console.log('   marcados pelo autor e nao alterados em nenhum dos dois:', fora.map((k) => k + '(autor ' + curto(s(O[k]), 12) + ', nosso ' + curto(s(N[k]), 12) + ', ref ' + curto(s(Rr[k]), 12) + ')').join('; ') || 'nenhum');
    }
    // 7. base
    const lnn = new Set(String(N.different_settings_to_system[0]).split(';')), lrr = new Set(String(Rr.different_settings_to_system[0]).split(';'));
    const cmp = (nome, chaves, pular) => {
      const dif = chaves.filter((k) => !(pular && (lnn.has(k) || lrr.has(k))) && k in Rr && !(C.mesmoAjuste(k, s(N[k]), s(Rr[k]))));
      const falta = chaves.filter((k) => !(k in Rr));
      console.log(`   ${nome}: ${chaves.length} chaves do perfil | iguais ${chaves.length - dif.length - falta.length} | diferentes ${dif.length} | ausentes na ref ${falta.length}`);
      for (const k of dif) console.log('      ' + k.padEnd(34), 'nosso=' + curto(s(N[k]), 30).padEnd(32), 'ref=' + curto(s(Rr[k]), 30));
    };
    console.log('7. PERFIL BASE (o que nao e ajuste do autor)');
    cmp('processo ', Object.keys(d.processo), mesmoModelo);
    cmp('filamento', Object.keys(d.filamento));
    cmp('maquina  ', Object.keys(d.maquina));
  }
})();
