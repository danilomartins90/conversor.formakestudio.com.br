// Leitura e escrita de ZIP (o 3MF e um zip). As entradas que nao mudam sao
// copiadas como estao, ainda comprimidas, entao saem identicas byte a byte.
(function (raiz) {
'use strict';

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

// Estado inicial 0xffffffff; o CRC final e (estado ^ 0xffffffff) >>> 0.
function crcParcial(estado, bytes) {
  for (let i = 0; i < bytes.length; i++) estado = TABELA_CRC[(estado ^ bytes[i]) & 0xff] ^ (estado >>> 8);
  return estado >>> 0;
}

function crc32(bytes) {
  return (crcParcial(0xffffffff, bytes) ^ 0xffffffff) >>> 0;
}

function ler(buffer) {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let fim = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error('O arquivo não é um ZIP/3MF válido.');
  const total = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  if (total === 0xffff || p === 0xffffffff) throw new Error('Arquivo ZIP64 (maior que 4 GB) não é suportado.');

  const dec = new TextDecoder();
  const entradas = [];
  for (let n = 0; n < total; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Diretório do ZIP corrompido.');
    const tamNome = dv.getUint16(p + 28, true);
    const tamExtra = dv.getUint16(p + 30, true);
    const tamComentario = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const csize = dv.getUint32(p + 20, true);
    const usize = dv.getUint32(p + 24, true);
    if (csize === 0xffffffff || usize === 0xffffffff || local === 0xffffffff) {
      throw new Error('Arquivo ZIP64 (maior que 4 GB) não é suportado.');
    }
    const nomeBytes = u8.slice(p + 46, p + 46 + tamNome);
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const metodo = dv.getUint16(p + 10, true);
    if (metodo !== 0 && metodo !== 8) throw new Error('Método de compressão não suportado no ZIP.');
    entradas.push({
      nome: dec.decode(nomeBytes),
      nomeBytes,
      flags: dv.getUint16(p + 8, true),
      metodo,
      hora: dv.getUint16(p + 12, true),
      data: dv.getUint16(p + 14, true),
      crc: dv.getUint32(p + 16, true),
      csize,
      usize,
      bruto: u8.subarray(inicio, inicio + csize),
    });
    p += 46 + tamNome + tamExtra + tamComentario;
  }
  return entradas;
}

// Fluxo de bytes descomprimidos de uma entrada.
function fluxo(entrada) {
  const s = new Blob([entrada.bruto]).stream();
  return entrada.metodo === 8 ? s.pipeThrough(new DecompressionStream('deflate-raw')) : s;
}

function texto(entrada) {
  return new Response(fluxo(entrada)).text();
}

async function comprimir(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// Conteudo novo (texto) no formato esperado por escrever().
async function deTexto(str) {
  const bytes = new TextEncoder().encode(str);
  const bruto = await comprimir(bytes);
  return { metodo: 8, crc: crc32(bytes), csize: bruto.length, usize: bytes.length, bruto };
}

// entradas: lista vinda de ler(); novos: { nome: conteudo } substitui o conteudo da entrada.
// Devolve as partes do arquivo, prontas para um Blob.
function escrever(entradas, novos) {
  const partes = [];
  const central = [];
  let pos = 0;
  for (const e of entradas) {
    const c = novos && novos[e.nome] ? novos[e.nome] : e;
    const flags = e.flags & 0x0800;
    const cab = new Uint8Array(30 + e.nomeBytes.length);
    const dv = new DataView(cab.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, flags, true);
    dv.setUint16(8, c.metodo, true);
    dv.setUint16(10, e.hora, true);
    dv.setUint16(12, e.data, true);
    dv.setUint32(14, c.crc, true);
    dv.setUint32(18, c.csize, true);
    dv.setUint32(22, c.usize, true);
    dv.setUint16(26, e.nomeBytes.length, true);
    cab.set(e.nomeBytes, 30);

    const dir = new Uint8Array(46 + e.nomeBytes.length);
    const dd = new DataView(dir.buffer);
    dd.setUint32(0, 0x02014b50, true);
    dd.setUint16(4, 20, true);
    dd.setUint16(6, 20, true);
    dd.setUint16(8, flags, true);
    dd.setUint16(10, c.metodo, true);
    dd.setUint16(12, e.hora, true);
    dd.setUint16(14, e.data, true);
    dd.setUint32(16, c.crc, true);
    dd.setUint32(20, c.csize, true);
    dd.setUint32(24, c.usize, true);
    dd.setUint16(28, e.nomeBytes.length, true);
    dd.setUint32(42, pos, true);
    dir.set(e.nomeBytes, 46);
    central.push(dir);

    partes.push(cab, c.bruto);
    pos += cab.length + c.bruto.length;
    if (pos > 0xfffffffe) throw new Error('O arquivo convertido passaria de 4 GB.');
  }
  let tamCentral = 0;
  for (const d of central) { partes.push(d); tamCentral += d.length; }
  const fim = new Uint8Array(22);
  const df = new DataView(fim.buffer);
  df.setUint32(0, 0x06054b50, true);
  df.setUint16(8, entradas.length, true);
  df.setUint16(10, entradas.length, true);
  df.setUint32(12, tamCentral, true);
  df.setUint32(16, pos, true);
  partes.push(fim);
  return partes;
}

const Zip = { ler, fluxo, texto, comprimir, deTexto, escrever, crc32, crcParcial };
raiz.Zip = Zip;
if (typeof module === 'object' && module.exports) module.exports = Zip;
})(typeof self !== 'undefined' ? self : globalThis);
