// Alerta de objeto com mais de 4 cores (a conversao continua liberada), em 3MFs minimos montados na hora.
// Uso: node tools/testes/cores_por_objeto.js <raiz do projeto> [arquivos .3mf para tambem conferir]
const fs = require('fs'), path = require('path');
const R = path.resolve(process.argv[2]);
const Zip = require(R + '/js/zip.js'), PERFIS = require(R + '/js/perfis.js'), C = require(R + '/js/conversor.js');
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

// objetos: uma lista de extrusoras por objeto (uma peca para cada); trocas: filamentos trocados por camada na mesa 1
async function montar(objetos, trocas) {
  const cfg = { printer_model: 'Bambu Lab A1', filament_colour: Array.from({ length: 9 }, (_, i) => '#00000' + i), printable_area: ['0x0', '256x0', '256x256', '0x256'] };
  const ajustes = '<config>' + objetos.map((ext, i) => '<object id="' + (i + 1) + '"><metadata key="name" value="obj' + (i + 1) + '"/><metadata key="extruder" value="' + ext[0] + '"/>' +
    ext.map((e, k) => '<part id="' + (k + 1) + '" subtype="normal_part"><metadata key="extruder" value="' + e + '"/></part>').join('') + '</object>').join('') +
    '<plate><metadata key="plater_id" value="1"/>' + objetos.map((_, i) => '<model_instance><metadata key="object_id" value="' + (i + 1) + '"/></model_instance>').join('') + '</plate></config>';
  const arquivos = { 'Metadata/project_settings.config': JSON.stringify(cfg), 'Metadata/model_settings.config': ajustes };
  if (trocas) arquivos['Metadata/custom_gcode_per_layer.xml'] = '<plate><plate_info id="1"/>' + trocas.map((f) => '<layer type="2" extruder="' + f + '"/>').join('') + '</plate>';
  const entradas = Object.keys(arquivos).map((nome) => ({ nome, nomeBytes: new TextEncoder().encode(nome), flags: 0, hora: 0, data: 0 }));
  const novos = {};
  for (const [nome, texto] of Object.entries(arquivos)) novos[nome] = await Zip.deTexto(texto);
  return ab(Buffer.concat(Zip.escrever(entradas, novos).map((x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength))));
}

(async () => {
  let falhas = 0;
  const conferir = async (titulo, buffer, esperado) => {
    const p = await C.abrir(buffer, titulo + '.3mf');
    const acusados = p.objetosComCoresDemais;
    for (const d of Object.values(PERFIS.destinos)) {
      const r = await C.converter(p, d);
      const certo = r.partes.length > 0 && !r.plano.erros.length && (esperado === undefined || acusados.length === esperado);
      if (!certo) falhas++;
      console.log(certo ? 'ok   ' : 'FALHA', titulo, '|', d.nome, '|', !acusados.length ? 'sem alerta' : 'alerta: ' + acusados.map((o) => o.nome + ' (' + o.filamentos.length + ')').join(', '));
    }
  };
  await conferir('objeto com 4 cores', await montar([[1, 2, 3, 4]]), 0);
  await conferir('objeto com 5 cores', await montar([[1, 2, 3, 4, 5]]), 1);
  await conferir('6 cores em dois objetos de 3', await montar([[1, 2, 3], [4, 5, 6]]), 0);
  await conferir('so um dos dois objetos passa', await montar([[1, 2], [3, 4, 5, 6, 7]]), 1);
  await conferir('4 trocas por camada sobre 1 cor', await montar([[1]], [2, 3, 4, 5]), 1);
  await conferir('3 trocas por camada sobre 1 cor', await montar([[1]], [2, 3, 4]), 0);
  for (const a of process.argv.slice(3)) await conferir(path.basename(a), ab(fs.readFileSync(a)));
  console.log(falhas ? falhas + ' FALHA(S)' : 'TODAS AS VERIFICACOES PASSARAM');
  process.exitCode = falhas ? 1 : 0;
})();
