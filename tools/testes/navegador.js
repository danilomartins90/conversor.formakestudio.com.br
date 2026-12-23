// Abre o index.html real no Chrome headless (protocolo DevTools) e exercita a tela.
// Uso: mkdir -p <tmp>/telas && node tools/testes/navegador.js <raiz do projeto> <tmp> <pasta com os .3mf originais>
// Entra com a senha danilo123 (js/acesso.js).
// Precisa de ABACATE.3mf e Mini+Jesus+Otimizado.3mf na pasta dos originais.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), url = require('url');
const R = process.argv[2], S = process.argv[3], EX = process.argv[4], PORTA = 9361;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--remote-debugging-port=' + PORTA, '--user-data-dir=' + S + '/chrome', '--allow-file-access-from-files', '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' });
  let alvo;
  for (let i = 0; i < 50 && !alvo; i++) { await espera(200); try { alvo = (await (await fetch('http://127.0.0.1:' + PORTA + '/json/list')).json()).find(t => t.type === 'page'); } catch (e) {} }
  const ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const pend = {}; const problemas = [];
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
    else if (m.method === 'Runtime.exceptionThrown') problemas.push(JSON.stringify(m.params.exceptionDetails).slice(0, 400));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problemas.push(m.params.entry.text + ' ' + (m.params.entry.url || '')); });
  const cdp = (method, params) => new Promise((res) => { const id = ++seq; pend[id] = (m) => res(m.result); ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const js = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) problemas.push('JS: ' + JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result && r.result.value; };
  const foto = async (nome, largura, altura, inteira, mobile) => {
    await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: !!mobile }); await espera(250);
    await js('window.scrollTo(0, 0)');
    if (inteira) { const h = await js('document.documentElement.scrollHeight'); await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: h, deviceScaleFactor: 1, mobile: !!mobile }); await espera(300); }
    fs.writeFileSync(path.join(S, 'telas', nome), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    console.log('  foto', nome, '| altura da pagina', await js('document.documentElement.scrollHeight'), '| rolagem horizontal:', await js('document.documentElement.scrollWidth > document.documentElement.clientWidth'));
  };
  const soltarArquivo = (arq, bytes) => js(`(async () => { const antes = document.getElementById('nome-arquivo').textContent + '|' + document.getElementById('status-troca').textContent;
    const b = ${bytes ? 'new Blob([new Uint8Array([1,2,3,4])])' : `await (await fetch(${JSON.stringify(url.pathToFileURL(path.join(EX, arq)).href)})).blob()`};
    const dt = new DataTransfer(); dt.items.add(new File([b], ${JSON.stringify(arq)})); const i = document.getElementById('arquivo'); i.files = dt.files; i.dispatchEvent(new Event('change'));
    for (let k = 0; k < 900; k++) { await new Promise(r => setTimeout(r, 100)); const st = document.getElementById('status-troca'); const agora = document.getElementById('nome-arquivo').textContent + '|' + st.textContent;
      if ((agora !== antes && !st.textContent.includes('…') && !st.textContent.startsWith('Lendo')) || st.classList.contains('erro')) break; }
    return { nome: document.getElementById('nome-arquivo').textContent, status: document.getElementById('status-troca').textContent, inicioOculto: document.getElementById('inicio').hidden, trabalhoOculto: document.getElementById('trabalho').hidden }; })()`);
  const escolher = (nome) => js(`(() => { [...document.querySelectorAll('.opcao')].find(b => b.textContent.includes(${JSON.stringify(nome)})).click();
    return { ativa: [...document.querySelectorAll('.opcao.ativa b')].map(b => b.textContent).join(','), opcoes: document.querySelectorAll('.opcao').length, titulo: document.getElementById('titulo-comparacao').textContent, placar: [...document.querySelectorAll('.ponto')].map(p => p.textContent).join(' / '), download: !document.getElementById('conversao').hidden, linhas: document.querySelectorAll('.comp-linha').length }; })()`);
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Log.enable');
  await cdp('Page.navigate', { url: url.pathToFileURL(path.join(R, 'index.html')).href }); await espera(1500);
  await foto('t0-login.png', 1600, 900);
  const entrar = (senha) => js(`(async () => { document.getElementById('senha').value = ${JSON.stringify(senha)}; document.getElementById('form-login').requestSubmit();
    await new Promise(r => setTimeout(r, 300)); return { erro: document.getElementById('erro-login').hidden ? '' : document.getElementById('erro-login').textContent, bloqueado: document.body.classList.contains('login-aberto'), appVisivel: !document.getElementById('app').classList.contains('app-bloqueado') }; })()`);
  console.log('senha errada:', JSON.stringify(await entrar('errada')));
  await foto('t0b-login-erro.png', 1600, 900);
  await foto('t0c-login-celular.png', 390, 844, false, true);
  console.log('senha certa:', JSON.stringify(await entrar('danilo123')));
  await cdp('Page.reload'); await espera(1500);
  console.log('depois de recarregar continua liberado:', await js(`!document.body.classList.contains('login-aberto') && document.getElementById('login').hidden`));
  await foto('t1-inicio.png', 1600, 900);

  console.log('abrir ABACATE:', JSON.stringify(await soltarArquivo('ABACATE.3mf')));
  console.log('  sem impressora: titulo =', await js(`document.getElementById('titulo-comparacao').textContent`), '| linhas', await js(`document.querySelectorAll('.comp-linha').length`), '| download visivel', await js(`!document.getElementById('conversao').hidden`));
  await foto('t2-aberto.png', 1600, 900);
  console.log('Kobra:', JSON.stringify(await escolher('Kobra')));
  await foto('t3-kobra.png', 1600, 900);
  console.log('alturas:', JSON.stringify(await js(`(() => { const h = (s) => Math.round(document.querySelector(s).getBoundingClientRect().height); return { faixa: h('.faixa'), arquivo: h('.faixa-arquivo'), modelo: h('.faixa-modelo'), lateral: h('.lateral'), principal: h('.principal'), paraConferir: document.querySelectorAll('#comparacao > .comp .comp-linha').length, listaAberta: document.querySelector('.todos').open }; })()`)));
  console.log('AD5X (troca direta):', JSON.stringify(await escolher('AD5X')));
  const geo = await js(`(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; }; return { janela: [innerWidth, innerHeight], faixa: r('.faixa'), lateral: r('.lateral'), principal: r('.principal'), botao: r('#baixar') }; })()`);
  console.log('geometria [x, y, larg, alt]:', JSON.stringify(geo), '| botao baixar visivel sem rolar:', geo.botao[1] + geo.botao[3] <= geo.janela[1]);
  console.log('lateral fixa ao rolar:', await js(`(async () => { window.scrollTo(0, 1500); await new Promise(r => setTimeout(r, 200)); const t = Math.round(document.querySelector('.lateral').getBoundingClientRect().top), c = Math.round(document.querySelector('.comp-cab').getBoundingClientRect().top); window.scrollTo(0, 0); return 'lateral top=' + t + 'px, cabecalho da tabela top=' + c + 'px'; })()`));
  const r = await js(`(async () => { window.__b = null; HTMLAnchorElement.prototype.click = function () { window.__b = this.download; }; document.getElementById('baixar').click();
    for (let k = 0; k < 600; k++) { const s = document.getElementById('status-conversao'); if (s.classList.contains('ok') || s.classList.contains('erro')) break; await new Promise(r => setTimeout(r, 100)); } return document.getElementById('status-conversao').textContent + ' | ' + window.__b; })()`);
  console.log('baixar:', r);
  console.log('arquivo invalido com projeto aberto:', JSON.stringify(await soltarArquivo('lixo.3mf', true)), '| linhas continuam:', await js(`document.querySelectorAll('.comp-linha').length`));
  // Trocar de arquivo zera tudo: impressora, lista aberta, filtro, status e rolagem.
  await js(`(() => { document.querySelector('.todos > summary').click(); const abas = document.querySelectorAll('.aba'); if (abas[1]) abas[1].click(); window.scrollTo(0, 400); })()`);
  console.log('antes de trocar: lista aberta', await js(`document.querySelector('.todos').open`), '| filtro', await js(`(document.querySelector('.aba[aria-selected="true"]') || {}).textContent || ''`));
  console.log('trocar para Mini Jesus:', JSON.stringify(await soltarArquivo('Mini+Jesus+Otimizado.3mf')));
  const zerado = await js(`(() => ({ impressora: [...document.querySelectorAll('.opcao.ativa')].length, conversaoOculta: document.getElementById('conversao').hidden, status: document.getElementById('status-conversao').textContent, listaAberta: document.querySelector('.todos').open, rolagem: window.scrollY, titulo: document.getElementById('titulo-comparacao').textContent }))()`);
  console.log('depois de trocar:', JSON.stringify(zerado), '| zerou:', !zerado.impressora && zerado.conversaoOculta && !zerado.status && !zerado.listaAberta && zerado.rolagem === 0);
  await js(`document.querySelectorAll('.opcao')[1].click()`);
  console.log('Mini Jesus na AD5X | placar:', await js(`[...document.querySelectorAll('.ponto')].map(p => p.textContent).join(' / ')`));
  await foto('t4-mini-inteira.png', 1600, 900, true);
  await js(`document.querySelector('.todos > summary').click()`);
  await foto('t4b-mini-lista-aberta.png', 1600, 900, true);
  await js(`document.querySelector('.todos > summary').click()`);
  await foto('t5-notebook.png', 1366, 768);
  await foto('t6-celular.png', 390, 800, true, true);
  console.log('problemas:', problemas.length ? problemas : 'nenhum');
  ws.close(); chrome.kill();
})();
