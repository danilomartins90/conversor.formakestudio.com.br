// Tela: com um arquivo aberto, o resumo fica numa faixa no topo, a escolha da impressora
// e o download na lateral, e a comparacao autor x destino ocupa o resto da tela.
(function () {
'use strict';

const $ = (id) => document.getElementById(id);
const estado = { projeto: null, destinoId: null, filtro: null, todosAbertos: false };
const TELA = PERFIS.interface;

function el(tag, props, ...filhos) {
  const no = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') no.className = v;
    else if (k === 'aoClicar') no.addEventListener('click', v);
    else no.setAttribute(k, v);
  }
  for (const f of filhos) if (f != null && f !== '') no.append(f);
  return no;
}

const tem = (v) => v != null && String(v) !== '';

function tamanho(bytes) {
  const mb = bytes / 1048576;
  return (mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)).replace('.', ',') + ' MB';
}

// Os textos do MakerWorld chegam com as entidades HTML escapadas mais de uma vez.
function semEntidades(s) {
  const troca = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };
  let t = String(s || '');
  for (let i = 0; i < 3; i++) t = t.replace(/&(amp|lt|gt|quot|#39|apos);/g, (m) => troca[m]);
  return t;
}

function mesaEm(area) {
  const r = Conversor.retangulo(area);
  return r ? (r.x1 - r.x0) + ' × ' + (r.y1 - r.y0) + ' mm' : '';
}

function status(id, texto, classe) {
  const no = $(id);
  no.textContent = texto || '';
  no.className = 'status' + (classe ? ' ' + classe : '');
}

function cor(hex, dica) {
  return el('span', { class: 'cor', style: 'background:' + (/^#[0-9A-Fa-f]{6,8}$/.test(hex) ? hex : '#898989'), title: dica || hex });
}

function contagem(n) {
  return n + (n === 1 ? ' cor' : ' cores');
}

// O valor como o fatiador mostra: nome da opcao da lista, caixa marcada, numero com unidade.
function valorNaTela(chave, valor) {
  if (valor === null || valor === undefined) return '';
  const o = TELA.opcoes[chave] || {};
  const v = Conversor.canonico(chave, Conversor.traduzir(chave, valor));
  if (o.valores && o.valores[v]) return o.valores[v];
  if (/^coBool/.test(o.tipo || '')) return v === '1' ? '☑ marcado' : v === '0' ? '☐ desmarcado' : v;
  if (!o.unidade || v.endsWith('%')) return v;
  const unidade = o.unidade.split(/ o[ur] /)[0];
  return unidade === '%' ? v + '%' : v + ' ' + unidade;
}

/* ---------- arquivo e resumo ---------- */

function avisarArquivo(texto, classe) {
  status('status-inicio', texto, classe);
  status('status-troca', texto, classe);
}

// Se a leitura falhar, o projeto que ja estava aberto continua na tela.
async function carregar(arquivo) {
  if (!arquivo) return;
  avisarArquivo('Lendo ' + arquivo.name + '…');
  let projeto;
  try {
    projeto = await Conversor.abrir(await arquivo.arrayBuffer(), arquivo.name, (msg) => avisarArquivo(msg + '…'));
  } catch (e) {
    avisarArquivo(e.message || String(e), 'erro');
    return;
  } finally {
    $('arquivo').value = '';
  }
  avisarArquivo('');
  // Arquivo novo comeca do zero, como se a pagina tivesse sido recarregada.
  Object.assign(estado, { projeto, destinoId: null, filtro: null, todosAbertos: false });
  window.scrollTo(0, 0);
  document.querySelector('.lateral').scrollTop = 0;
  $('inicio').hidden = true;
  $('trabalho').hidden = false;
  document.body.classList.add('com-projeto');
  $('nome-arquivo').textContent = arquivo.name;
  $('tamanho-arquivo').textContent = tamanho(arquivo.size) + ' · ' + (projeto.mesas.length === 1 ? '1 mesa' : projeto.mesas.length + ' mesas');
  mostrarResumo();
  mostrarDestinos();
  alertarCores();
}

// Modelo, autor, impressora e perfil de origem, as cores e as cores de cada mesa.
// O detalhe de cada filamento fica na dica.
function mostrarResumo() {
  const p = estado.projeto, c = p.cfg;
  const autor = semEntidades(p.metadados.Designer);
  const cores = el('span', { class: 'cores' });
  (c.filament_colour || []).forEach((hex, i) => {
    const usado = p.usados.includes(i + 1);
    const tipo = (c.filament_type || [])[i] || '', perfil = (c.filament_settings_id || [])[i] || '';
    const quadro = cor(hex, (i + 1) + ' · ' + [tipo, perfil].filter(tem).join(' · ') + (usado ? '' : ' (não usado)'));
    if (!usado) quadro.classList.add('fora');
    cores.append(quadro);
  });
  const usadas = p.usados.length, total = (c.filament_colour || []).length;
  $('resumo').replaceChildren(
    el('p', { class: 'titulo-modelo' }, semEntidades(p.metadados.Title) || p.nome),
    el('p', { class: 'autor-modelo' }, [autor ? 'por ' + autor : '', c.printer_settings_id || c.printer_model, c.print_settings_id].filter(tem).join(' · ')),
    el('div', { class: 'linha-cores' }, cores,
      el('small', null, contagem(usadas) + (usadas < total ? (usadas === 1 ? ' usada de ' : ' usadas de ') + total : ''))),
    el('div', { class: 'mesas' }, ...p.mesas.map((m) => {
      const cores = el('span', { class: 'cores' });
      m.filamentos.forEach((f) => cores.append(cor((c.filament_colour || [])[f - 1], 'Filamento ' + f)));
      const nome = 'Mesa ' + m.id + (tem(m.nome) ? ' · ' + semEntidades(m.nome) : '');
      return el('div', { class: 'mesa' }, el('b', { title: nome }, nome), cores, el('small', null, contagem(m.filamentos.length)));
    })));
}

// Objeto com mais cores do que as impressoras aceitam: so alerta, a conversao continua liberada.
function alertarCores() {
  const p = estado.projeto, objetos = p.objetosComCoresDemais, max = Conversor.MAX_CORES_POR_OBJETO;
  const janela = $('alerta-cores');
  if (janela.open) janela.close();
  if (!objetos.length) return;
  $('alerta-titulo').textContent = objetos.length === 1
    ? 'Este 3MF tem um objeto com ' + contagem(objetos[0].filamentos.length)
    : 'Este 3MF tem ' + objetos.length + ' objetos com mais de ' + max + ' cores';
  $('alerta-texto').textContent = 'Suas impressoras imprimem no máximo ' + max + ' cores no mesmo objeto. Você pode converter mesmo assim, mas vai precisar reduzir as cores antes de imprimir.';
  $('alerta-lista').replaceChildren(...objetos.map((o) => {
    const cores = el('span', { class: 'cores' });
    o.filamentos.forEach((f) => cores.append(cor((p.cfg.filament_colour || [])[f - 1], 'Filamento ' + f)));
    const onde = o.mesas.length ? (o.mesas.length === 1 ? 'mesa ' : 'mesas ') + o.mesas.join(', ') : '';
    return el('li', null, el('b', null, semEntidades(o.nome) || 'Objeto sem nome'),
      el('small', null, [onde, contagem(o.filamentos.length)].filter(tem).join(' · ')), cores);
  }));
  janela.showModal();
}

/* ---------- impressora, previa e download ---------- */

function descricao(d) {
  const bicos = (d.maquina.nozzle_diameter || ['0.4']).length;
  return (bicos === 1 ? '1 bico' : bicos + ' bicos') + ' · ' + mesaEm(d.maquina.printable_area);
}

function mostrarDestinos() {
  const caixa = $('destinos');
  caixa.replaceChildren();
  const escolhido = PERFIS.destinos[estado.destinoId];
  const grade = el('div', { class: 'opcoes' });
  for (const [id, d] of Object.entries(PERFIS.destinos)) {
    grade.append(el('button', {
      type: 'button', class: 'opcao' + (id === estado.destinoId ? ' ativa' : ''),
      'aria-pressed': id === estado.destinoId ? 'true' : 'false', aoClicar: () => escolher(id),
    }, el('b', null, d.nome), el('small', null, descricao(d))));
  }
  caixa.append(grade);
  const previa = escolhido ? Conversor.previa(estado.projeto, escolhido) : null;
  mostrarPrevia(previa);
  mostrarComparacao(previa);
}

function escolher(id) {
  estado.destinoId = id;
  mostrarDestinos();
}

function mostrarPrevia(previa) {
  const p = estado.projeto, d = PERFIS.destinos[estado.destinoId];
  $('conversao').hidden = !previa;
  status('status-conversao', '');
  if (!previa) return;

  const { plano } = previa;
  const caixa = $('previa');
  caixa.replaceChildren();

  const paleta = el('span', { class: 'cores' });
  plano.cores.forEach((hex, i) => paleta.append(cor(hex, 'Filamento ' + (i + 1) + (plano.antigos[i] ? '' : ' (vago)'))));
  caixa.append(el('div', { class: 'linha-cores' }, el('h3', null, 'Paleta'), paleta,
    el('small', null, p.mesas.length === 1 ? '1 mesa' : p.mesas.length + ' mesas')));

  // O que impede a conversao fica junto do botao; o resto, abaixo dele.
  $('bloqueios').replaceChildren(...plano.erros.map((e) => el('div', { class: 'nota-caixa erro' }, e)));
  for (const a of plano.avisos) caixa.append(el('div', { class: 'nota-caixa aviso' }, a));
  const fatiador = PERFIS.fatiadores[d.fatiador];
  caixa.append(el('p', { class: 'nota' },
    'Abre no ' + fatiador.nome + ' ' + fatiador.versao + ' com o perfil "' + d.nome_processo + '". ' +
    'Filamento "' + d.nome_filamento + '": se for outro material, troque no fatiador antes de fatiar.'));
  $('baixar').disabled = plano.erros.length > 0;
}

async function baixar() {
  const p = estado.projeto, d = PERFIS.destinos[estado.destinoId];
  if (!p || !d) return;
  const botao = $('baixar');
  botao.disabled = true;
  status('status-conversao', 'Convertendo…');
  try {
    const r = await Conversor.converter(p, d, (msg) => status('status-conversao', msg + '…'));
    const blob = new Blob(r.partes, { type: 'model/3mf' });
    const link = el('a', { href: URL.createObjectURL(blob), download: r.nome });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    status('status-conversao', 'Baixado: ' + r.nome + ' (' + tamanho(blob.size) + ').', 'ok');
  } catch (e) {
    status('status-conversao', 'Não foi possível converter: ' + (e.message || e), 'erro');
  }
  botao.disabled = false;
}

/* ---------- autor x destino, lado a lado ---------- */

// O que vai na coluna do destino para um ajuste do autor. c: item de Conversor.previa().conferencia.
function celulaDoDestino(c) {
  if (!c) return { classe: 'vazio', valor: '—', nota: '' };
  if (c.estado === 'ausente') {
    return { classe: 'falta', valor: 'não disponível', nota: 'fica o padrão da impressora' };
  }
  const valor = valorNaTela(c.chave, c.valor);
  if (c.estado === 'invalido') {
    return { classe: 'falta', valor: valor || 'padrão', nota: 'opção do autor indisponível: fica o padrão' };
  }
  if (!Conversor.mesmoAjuste(c.chave, c.valor, c.autor)) {
    return { classe: 'adaptado', valor, nota: c.estado === 'padrao' ? 'adaptado: ficou no padrão dela' : 'adaptado à impressora' };
  }
  return { classe: 'ok', valor, nota: c.estado === 'padrao' ? '✓ levado (já é o padrão dela)' : '✓ levado' };
}

// Secoes na ordem das abas do fatiador, cada uma com grupos de linhas { chave, autor, destino }.
function secoesDaComparacao(p, d, previa) {
  const c = p.cfg;
  const conferidos = new Map(previa ? previa.conferencia.map((x) => [x.chave, x]) : []);
  const linhas = new Map();
  for (const a of Conversor.ajustesDoAutor(c)) {
    linhas.set(a.chave, {
      chave: a.chave,
      autor: valorNaTela(a.chave, a.valor),
      destino: celulaDoDestino(previa ? conferidos.get(a.chave) : null),
    });
  }

  const secoes = [];
  for (const aba of TELA.abas) {
    const grupos = [];
    for (const grupo of aba.grupos) {
      const dele = grupo.opcoes.filter((k) => linhas.has(k)).map((k) => linhas.get(k));
      dele.forEach((l) => linhas.delete(l.chave));
      if (dele.length) grupos.push({ titulo: grupo.titulo, linhas: dele });
    }
    if (grupos.length) secoes.push({ titulo: aba.titulo, grupos });
  }
  const resto = [...linhas.values()];
  const conhecidos = resto.filter((l) => TELA.opcoes[l.chave]);
  const soNoBambu = resto.filter((l) => !TELA.opcoes[l.chave]);
  if (conhecidos.length) secoes.push({ titulo: 'Sem aba própria', grupos: [{ titulo: '', linhas: conhecidos }] });
  if (soNoBambu.length) secoes.push({ titulo: 'Só no Bambu Studio', grupos: [{ titulo: '', linhas: soNoBambu }] });

  // Ajustes gravados no proprio objeto: ficam como estao, salvo valor que o destino nao conhece.
  const mapa = previa && !previa.plano.identidade ? previa.plano.mapa : null;
  const porObjeto = [];
  const bloco = (titulo, ajustes) => {
    if (!ajustes.length) return;
    porObjeto.push({
      titulo,
      linhas: ajustes.map((a) => {
        const filamento = mapa && /_filament$/.test(a.chave) && +a.valor > 0;
        const ok = Conversor.aceito(a.chave, a.valor, d);
        const destino = !previa ? { classe: 'vazio', valor: '—', nota: '' }
          : ok ? { classe: 'ok', valor: valorNaTela(a.chave, filamento ? String(mapa[+a.valor] || 1) : a.valor), nota: '✓ mantido no objeto' }
          : { classe: 'falta', valor: 'padrão', nota: 'opção do autor indisponível: fica o padrão' };
        return { chave: a.chave, autor: valorNaTela(a.chave, a.valor), destino };
      }),
    });
  };
  for (const o of Object.values(p.objetos)) {
    bloco(o.nome || 'Objeto', o.ajustes);
    for (const parte of o.partes) bloco((o.nome || 'Objeto') + ' › ' + (parte.nome || 'peça'), parte.ajustes);
  }
  if (porObjeto.length) secoes.push({ titulo: 'Por objeto', grupos: porObjeto, nota: 'No fatiador estes ficam na lista de objetos, não nas abas do processo.' });
  return secoes;
}

// contexto: onde o ajuste fica no fatiador; quando vem, aparece no lugar do nome em ingles.
function linhaDaComparacao(l, nomeAutor, nomeDestino, contexto) {
  const o = TELA.opcoes[l.chave] || {};
  const embaixo = contexto || (o.rotulo_en && o.rotulo_en !== o.rotulo ? o.rotulo_en : null);
  return el('div', { class: 'comp-linha ' + l.destino.classe, title: l.chave },
    el('div', { class: 'c-nome' },
      el('span', { class: 'rotulo' }, o.rotulo || l.chave),
      embaixo ? el('small', null, embaixo) : null),
    el('div', { class: 'c-autor', 'data-col': nomeAutor }, el('span', { class: 'campo' }, l.autor)),
    el('div', { class: 'c-destino', 'data-col': nomeDestino },
      el('span', { class: 'campo' }, l.destino.valor),
      l.destino.nota ? el('small', null, l.destino.nota) : null));
}

function mostrarComparacao(previa) {
  const p = estado.projeto, d = PERFIS.destinos[estado.destinoId];
  const caixa = $('comparacao');
  caixa.replaceChildren();
  if (!p) return;
  $('titulo-comparacao').textContent = d ? 'Ajustes do autor na ' + d.nome : 'Ajustes do autor';

  const secoes = secoesDaComparacao(p, d, previa);
  const todas = secoes.flatMap((s) => s.grupos.flatMap((g) => g.linhas));
  if (!todas.length) {
    caixa.append(el('p', { class: 'legenda' }, 'Nada a comparar: o autor usou o perfil "' + (p.cfg.print_settings_id || '') +
      '" sem alterações' + (d ? ', e o projeto sai com o perfil padrão da ' + d.nome + '.' : '.')));
    return;
  }

  const nomeAutor = p.cfg.printer_model || 'Autor';
  const nomeDestino = d ? d.nome : 'Destino';
  const cabecalho = () => el('div', { class: 'comp-cab' }, el('span', null, 'Ajuste'), el('span', null, nomeAutor), el('span', null, nomeDestino));
  const ajustes = (n) => n + (n === 1 ? ' ajuste' : ' ajustes');

  if (!d) {
    caixa.append(el('p', { class: 'legenda' }, 'O autor mudou ' + ajustes(todas.length) + ' em relação ao padrão da ' + nomeAutor +
      '. Escolha a impressora ao lado para ver o que vai para ela.'));
  } else {
    const conta = (classe) => todas.filter((l) => l.destino.classe === classe).length;
    const faltas = conta('falta'), adaptados = conta('adaptado');
    caixa.append(el('div', { class: 'placar' },
      el('span', { class: 'ponto ok' }, conta('ok') + (conta('ok') === 1 ? ' levado' : ' levados')),
      adaptados ? el('span', { class: 'ponto adaptado' }, adaptados + (adaptados === 1 ? ' adaptado' : ' adaptados')) : null,
      el('span', { class: 'ponto ' + (faltas ? 'falta' : 'ok') }, faltas ? faltas + (faltas === 1 ? ' não disponível na ' : ' não disponíveis na ') + d.nome : 'nenhum ficou para trás')));

    // Primeiro o que nao foi como o autor deixou; o resto fica na lista completa.
    const atencao = el('div', { class: 'comp' });
    for (const s of secoes) {
      for (const g of s.grupos) {
        for (const l of g.linhas) {
          if (l.destino.classe !== 'ok') atencao.append(linhaDaComparacao(l, nomeAutor, nomeDestino, s.titulo + (g.titulo ? ' › ' + g.titulo : '')));
        }
      }
    }
    if (atencao.children.length) {
      atencao.prepend(cabecalho());
      caixa.append(el('h3', null, 'Para conferir'),
        el('p', { class: 'legenda' }, 'Estes não vão exatamente como o autor deixou. Os outros vão iguais.'), atencao);
    } else {
      caixa.append(el('p', { class: 'tudo-certo' }, 'Todos os ' + ajustes(todas.length) + ' do autor vão para a ' + d.nome + ' como ele deixou. Nada para conferir.'));
    }
  }

  // Lista completa, recolhida; filtro por aba do fatiador, "Tudo" mostra todas em sequencia.
  const todos = el('details', { class: 'todos' });
  todos.open = estado.todosAbertos;
  todos.addEventListener('toggle', () => { estado.todosAbertos = todos.open; });
  todos.append(el('summary', null, 'Ver todos os ' + ajustes(todas.length) + ' do autor'));
  const barra = el('div', { class: 'filtros', role: 'tablist' });
  const corpo = el('div', { class: 'comp' }, cabecalho());
  const blocos = secoes.map((s) => {
    const bloco = el('section', { class: 'comp-secao' }, el('h4', null, s.titulo), s.nota ? el('p', { class: 'legenda' }, s.nota) : null);
    for (const g of s.grupos) {
      if (g.titulo) bloco.append(el('h5', null, g.titulo));
      for (const l of g.linhas) bloco.append(linhaDaComparacao(l, nomeAutor, nomeDestino));
    }
    corpo.append(bloco);
    return bloco;
  });
  const filtrar = (titulo) => {
    estado.filtro = titulo;
    [...barra.children].forEach((b) => b.setAttribute('aria-selected', b.dataset.secao === (titulo || '') ? 'true' : 'false'));
    blocos.forEach((b, i) => { b.hidden = !!titulo && secoes[i].titulo !== titulo; });
  };
  const botao = (titulo, n, secao) => {
    const b = el('button', { type: 'button', class: 'aba', role: 'tab', 'data-secao': secao || '', aoClicar: () => filtrar(secao) },
      titulo, el('span', { class: 'conta' }, String(n)));
    barra.append(b);
  };
  botao('Tudo', todas.length, null);
  for (const s of secoes) botao(s.titulo, s.grupos.reduce((n, g) => n + g.linhas.length, 0), s.titulo);
  filtrar(secoes.some((s) => s.titulo === estado.filtro) ? estado.filtro : null);

  todos.append(barra, corpo);
  caixa.append(todos);
}

/* ---------- ligacoes ---------- */

$('arquivo').addEventListener('change', (ev) => carregar(ev.target.files[0]));
$('baixar').addEventListener('click', baixar);

// O arquivo pode ser solto em qualquer lugar da pagina, depois da senha.
let arrastando = 0;
const bloqueado = () => document.body.classList.contains('login-aberto');
const marcar = (ligado) => document.body.classList.toggle('arrastando', ligado && !bloqueado());
window.addEventListener('dragenter', (ev) => { ev.preventDefault(); arrastando++; marcar(true); });
window.addEventListener('dragover', (ev) => ev.preventDefault());
window.addEventListener('dragleave', () => { arrastando = Math.max(0, arrastando - 1); if (!arrastando) marcar(false); });
window.addEventListener('drop', (ev) => {
  ev.preventDefault();
  arrastando = 0;
  marcar(false);
  if (!bloqueado()) carregar(ev.dataTransfer.files[0]);
});
})();
