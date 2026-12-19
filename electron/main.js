// App de desktop: abre a mesma página (index.html) numa janela própria, sem servidor e sem internet.
// A lógica do conversor continua toda na página; aqui só ficam a janela, os links e o download.
const { app, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const PAGINA = path.join(__dirname, '..', 'index.html');

// Como o Chrome: salva em Downloads e, se o nome já existe, acrescenta " (1)", " (2)"...
function caminhoLivre(pasta, nome) {
  const ext = path.extname(nome), base = path.basename(nome, ext);
  let destino = path.join(pasta, nome);
  for (let i = 1; fs.existsSync(destino); i++) destino = path.join(pasta, `${base} (${i})${ext}`);
  return destino;
}

function abrirJanela() {
  const janela = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Conversor 3MF | Formake Studio',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#04142b',
    autoHideMenuBar: true,
    show: false,
  });

  // Links para fora (o logo aponta para o site) abrem no navegador; a janela nunca sai da página.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  janela.webContents.on('will-navigate', (ev, url) => {
    ev.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });

  // A versão vem do package.json, para não ter que manter duas cópias.
  janela.webContents.on('did-finish-load', () => {
    janela.webContents.executeJavaScript(`document.getElementById('versao').textContent = ${JSON.stringify('v' + app.getVersion())}`);
  });

  janela.webContents.session.on('will-download', (ev, item) => {
    item.setSavePath(caminhoLivre(app.getPath('downloads'), item.getFilename()));
  });

  janela.once('ready-to-show', () => {
    janela.maximize();
    janela.show();
  });
  janela.loadFile(PAGINA);
}

app.whenReady().then(abrirJanela);
app.on('window-all-closed', () => app.quit());
