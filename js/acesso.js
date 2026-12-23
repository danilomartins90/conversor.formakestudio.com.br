// Tela de senha, igual a da calculadora. So afasta robos e curiosos: quem ler este arquivo
// consegue pular a tela. A senha nao fica aqui, so o SHA-256 de SAL + senha. Para trocar:
//   printf '%s' 'formake-conversor:NOVA_SENHA' | sha256sum
(function () {
'use strict';

const SAL = 'formake-conversor:';
const HASH = '754f219223f174d6565bd6afe93d594743bfe3e0b9f7b2c57fcac590a196be6f';
const CHAVE = 'conversor-liberado';

const $ = (id) => document.getElementById(id);
const portao = $('login'), app = $('app'), senha = $('senha'), erro = $('erro-login'), mostrar = $('mostrar-senha');

async function sha256(texto) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function lembrar(ligado) {
  try {
    if (ligado) sessionStorage.setItem(CHAVE, HASH);
    else sessionStorage.removeItem(CHAVE);
  } catch (e) {}
}

function liberar() {
  lembrar(true);
  erro.hidden = true;
  portao.hidden = true;
  app.classList.remove('app-bloqueado');
  app.setAttribute('aria-hidden', 'false');
  document.body.classList.remove('login-aberto');
}

function bloquear() {
  lembrar(false);
  senha.value = '';
  senha.type = 'password';
  mostrar.textContent = 'Mostrar';
  mostrar.setAttribute('aria-label', 'Mostrar senha');
  erro.hidden = true;
  portao.hidden = false;
  app.classList.add('app-bloqueado');
  app.setAttribute('aria-hidden', 'true');
  document.body.classList.add('login-aberto');
  setTimeout(() => senha.focus(), 50);
}

function mostrarErro(texto) {
  erro.textContent = texto;
  erro.hidden = false;
}

$('form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!window.crypto || !crypto.subtle) {
    mostrarErro('Este navegador não permite conferir a senha aqui. Abra a página por https.');
    return;
  }
  if (await sha256(SAL + senha.value) !== HASH) {
    mostrarErro('Senha incorreta.');
    senha.select();
    return;
  }
  liberar();
  senha.value = '';
});

senha.addEventListener('input', () => { erro.hidden = true; });

mostrar.addEventListener('click', () => {
  const oculta = senha.type === 'password';
  senha.type = oculta ? 'text' : 'password';
  mostrar.textContent = oculta ? 'Ocultar' : 'Mostrar';
  mostrar.setAttribute('aria-label', oculta ? 'Ocultar senha' : 'Mostrar senha');
});

$('bloquear').addEventListener('click', bloquear);

let lembrado = false;
try { lembrado = sessionStorage.getItem(CHAVE) === HASH; } catch (e) {}
if (lembrado) liberar();
else bloquear();
})();
