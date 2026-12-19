// Tela de senha. So afasta robos e curiosos: quem ler este arquivo consegue pular a tela.
// A senha nao fica aqui, so o SHA-256 de SAL + senha. Para trocar:
//   printf '%s' 'formake-conversor:NOVA_SENHA' | sha256sum
(function () {
'use strict';

const SAL = 'formake-conversor:';
const HASH = '754f219223f174d6565bd6afe93d594743bfe3e0b9f7b2c57fcac590a196be6f';
const CHAVE = 'conversor-liberado';

const $ = (id) => document.getElementById(id);

async function sha256(texto) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function liberar() {
  document.body.classList.remove('bloqueado');
  $('login').hidden = true;
  $('inicio').hidden = false;
}

let lembrado = false;
try { lembrado = sessionStorage.getItem(CHAVE) === HASH; } catch (e) {}
if (lembrado) liberar();
else $('senha').focus();

$('form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const status = $('status-login');
  if (!window.crypto || !crypto.subtle) {
    status.textContent = 'Este navegador não permite conferir a senha aqui. Abra a página por https.';
    status.className = 'status erro';
    return;
  }
  if (await sha256(SAL + $('senha').value) !== HASH) {
    status.textContent = 'Senha incorreta.';
    status.className = 'status erro';
    $('senha').select();
    return;
  }
  try { sessionStorage.setItem(CHAVE, HASH); } catch (e) {}
  $('senha').value = '';
  status.textContent = '';
  liberar();
});
})();
