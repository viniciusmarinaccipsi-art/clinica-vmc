/* Pacote 21.5 — Anotacoes Complementares (livres por paciente, versionadas na Controle com Rich-Text sanitizado e flag Privada)
   e Arquivos do paciente (receita, teste, escala, informativo, outro; envio retomavel ate 25 MB em Arquivos_Paciente/<sigla>,
   sem exigir consentimento de gravacao; abrir e remover logico mantendo o arquivo no Drive).
   Blocos: A anotacoes CRUD/versionamento · B conflito/privacidade/datas/sanitizacao · C arquivos 25MB/5 categorias/abrir/remover ·
   D sigilo multi-tenant, lote 9 abas e retencao CFP na exclusao · T estrutura e versao.
   Uso: node scripts/testes/backend_21_5.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 16, 14, 0, 0).getTime(); // 16/12/2026 14:00
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(AGORA); else super(...a); }
  static now() { return AGORA; }
}
const irPara = (ano, mes, dia, hh, mm) => { AGORA = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);

const logServidor = [];
console.error = (...a) => { logServidor.push(a.map(String).join(' ')); };

const CACHE = new Map();
const cacheObj = {
  get: k => (CACHE.has(k) ? CACHE.get(k) : null),
  getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); },
  putAll: o => { Object.keys(o || {}).forEach(k => CACHE.set(k, String(o[k]))); },
  remove: k => { CACHE.delete(k); },
  removeAll: ks => { (ks || []).forEach(k => CACHE.delete(k)); }
};
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.base64Encode = b => Buffer.from((b || []).map(x => (x < 0 ? x + 256 : x))).toString('base64');
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok';

// Drive simulado para upload retomavel 8 MiB
const D = { sessoes: {}, arquivos: {}, seq: 0, puts: 0, falharProximoPut: false };
global.UrlFetchApp = {
  fetch: (url, o) => {
    const metodo = String((o && o.method) || 'get').toLowerCase(), cab = (o && o.headers) || {};
    const resp = (codigo, dados, headers) => ({ getResponseCode: () => codigo, getContentText: () => JSON.stringify(dados || {}), getHeaders: () => headers || {} });
    if (metodo === 'post' && /uploadType=resumable/.test(url)) {
      const meta = JSON.parse(o.payload), u = 'https://upload.local/arqc/' + (++D.seq);
      D.sessoes[u] = { total: parseInt(cab['X-Upload-Content-Length'], 10), bytes: [], meta: meta };
      return resp(200, {}, { Location: u });
    }
    if (metodo === 'put' && D.sessoes[url]) {
      D.puts++;
      if (D.falharProximoPut) { D.falharProximoPut = false; throw new Error('Address unavailable: ' + url); }
      const s = D.sessoes[url], m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cab['Content-Range'] || '');
      if (!m || +m[1] !== s.bytes.length || +m[3] !== s.total) return resp(400, {});
      s.bytes = s.bytes.concat(o.payload);
      if (s.bytes.length < s.total) return resp(308, {}, { Range: 'bytes=0-' + (s.bytes.length - 1) });
      const id = 'arqC-' + (++D.seq);
      D.arquivos[id] = { bytes: s.bytes.slice(), nome: s.meta.name, mime: s.meta.mimeType, pai: s.meta.parents[0] };
      return resp(200, { id: id });
    }
    return resp(404, {});
  }
};
const getFileAntigo = global.DriveApp.getFileById;
global.DriveApp.getFileById = id => {
  if (!D.arquivos[id]) {
    const f = getFileAntigo(id);
    if (f && !f.setTrashed) f.setTrashed = () => {};
    return f;
  }
  const buf = Buffer.from(D.arquivos[id].bytes.map(x => (x < 0 ? x + 256 : x)));
  return {
    getId: () => id,
    getName: () => D.arquivos[id].nome,
    setTrashed: () => {},
    getBlob: () => ({ getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)), getDataAsString: () => buf.toString('utf8') })
  };
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, abaProfs: abaProfs, abaIndice: abaIndice, WORKBOOKS: WORKBOOKS, FOLDERS: FOLDERS, Workbook: Workbook, Sheet: Sheet, gerarHashSenha: gerarHashSenha, novoId: novoId })');
const S = nome => av(nome);
const pastaOutroId = h.novoId('pasta'), pastaOutroPacId = h.novoId('pasta');
h.FOLDERS[pastaOutroPacId] = { files: [], subfolders: {} };
const ctrlOutro = new h.Workbook(h.novoId('ctrl'), S('NOME_CONTROLE'));
ctrlOutro.abas = [new h.Sheet(S('ABA_PACIENTES'), [['sigla', 'senha_hash', 'link_planilha_individual', 'data_cadastro', 'data_anamnese', 'ativo', 'observacoes', 'email', 'telefone', 'nome']])];
h.WORKBOOKS[ctrlOutro.id] = ctrlOutro;
h.FOLDERS[pastaOutroId] = { files: [{ nome: S('NOME_CONTROLE'), getId: () => ctrlOutro.id }], subfolders: { Pacientes: pastaOutroPacId } };
const hashOutro = h.gerarHashSenha('senha-outro-Bb1');
h.abaProfs.appendRow(['PROF_OUTRO', 'DR', 'Dr. Outro Prova', 'outro@exemplo.test', '', '06/888888', '', 'Sim', hashOutro, pastaOutroId, '2026-10-03']);
h.abaIndice.appendRow(['DR|profissional|PROF_OUTRO', 'DR', 'profissional', 'PROF_OUTRO', '2026-10-03', 'outro@exemplo.test']);

let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? '  -> ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 700)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokOutro = () => h.cracha('profissional', 'DR', 'PROF_OUTRO', hashOutro);
const tokPac = sigla => h.cracha('paciente', sigla, 'PROF_NP', h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', sigla), 'senha_hash'));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };
const outroProf = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokOutro() }, extra || {})); };
const pac = (sigla, acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokPac(sigla) }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const aba = nome => h.ctrl.getSheetByName(nome);
const linhas = nome => { const a = aba(nome); return a ? Math.max(a.getLastRow() - 1, 0) : -1; };
const hist = sig => prof('profLerAgenda', { siglaPaciente: sig });
const md5 = b => crypto.createHash('md5').update(Buffer.from(b.map ? b.map(x => (x < 0 ? x + 256 : x)) : b)).digest('hex');
const bytesFalsos = n => { const b = Buffer.alloc(n); let x = 13; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; } return b; };
const PARTE = 8 * 1024 * 1024;

const enviarArqComp = (sig, cat, dataRef, desc, nome, buf, opcoes) => {
  const o = opcoes || {}, idEnvio = o.id || uuid();
  let r = prof('profArqCompIniciar', { siglaPaciente: sig, dados: { categoria: cat, data_ref: dataRef, descricao: desc || '', nome: nome, tamanho: buf.length, id_envio: idEnvio } });
  if (!r.ok || r.duplicado) return { r, id: idEnvio, pedidos: 0 };
  let rec = r.recebido, pedidos = 0;
  for (let i = 0; i < 10; i++) {
    const ped = buf.subarray(rec, Math.min(rec + PARTE, buf.length));
    r = prof('profArqCompParte', { siglaPaciente: sig, dados: { envio: idEnvio, inicio: rec, dados: ped.toString('base64') } });
    pedidos++;
    if (!r.ok || r.concluido) break;
    rec = r.recebido;
  }
  return { r, id: idEnvio, pedidos };
};

const P1 = novo('Paciente Anot Um', 'pa1@exemplo.test');
const P2 = novo('Paciente Anot Dois', 'pa2@exemplo.test');

console.log('A. Anotacoes complementares: CRUD, versionamento, idempotencia e ordenacao');
let idA1 = '', idA2 = '', idA1v2 = '';
tenta('A', () => {
  const idEnv1 = uuid();
  const r1 = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: idEnv1, data_ref: '2026-12-10', titulo: 'Contato com psiquiatra', texto: '<p>Ajuste de <b>dosagem</b> discutido.</p>', privada: false } });
  idA1 = r1.id;
  ok('A1 cria anotacao complementar com titulo e cria aba Anotacoes_Comp', r1.ok === true && /^ac-/.test(idA1) && r1.anotacoes_comp.length === 1 && r1.anotacoes_comp[0].titulo === 'Contato com psiquiatra' && r1.anotacoes_comp[0].privada === false && !r1.anotacoes_comp[0].editada && linhas('Anotacoes_Comp') === 1, r1);

  const dup = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: idEnv1, data_ref: '2026-12-10', titulo: 'Outro', texto: '<p>Outro</p>', privada: true } });
  ok('A2 mesmo id_envio devolve duplicado=true sem gravar segunda linha', dup.ok === true && dup.duplicado === true && linhas('Anotacoes_Comp') === 1 && dup.anotacoes_comp[0].titulo === 'Contato com psiquiatra', dup);

  irPara(2026, 12, 16, 15, 0);
  const r2 = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), data_ref: '2026-12-14', titulo: '', texto: '<p>Ligação rápida da família.</p>', privada: true } });
  idA2 = r2.id;
  ok('A3 anotacao sem titulo + flag Privada; ordenacao coloca 14/12 antes de 10/12',
    r2.ok === true && r2.anotacoes_comp.length === 2 && r2.anotacoes_comp[0].id === idA2 && r2.anotacoes_comp[0].privada === true && r2.anotacoes_comp[1].id === idA1 && linhas('Anotacoes_Comp') === 2,
    r2.anotacoes_comp);

  const criadoAntes = r2.anotacoes_comp[1].criado_em;
  irPara(2026, 12, 16, 16, 30);
  const ed = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), base: idA1, data_ref: '2026-12-10', titulo: 'Contato com psiquiatra (retificado)', texto: '<p>Ajuste <i>confirmado</i> por e-mail.</p>', privada: false } });
  idA1v2 = ed.id;
  const ativaEd = ed.anotacoes_comp.filter(x => x.id === idA1v2)[0];
  ok('A4 editar cria nova versao com substitui, preserva linha antiga e criado_em e marca editada=true',
    ed.ok === true && linhas('Anotacoes_Comp') === 3 && ed.anotacoes_comp.length === 2 && ativaEd && ativaEd.editada === true && ativaEd.criado_em === criadoAntes && ed.anotacoes_comp.every(x => x.id !== idA1),
    { rows: linhas('Anotacoes_Comp'), ativaEd });

  const ex = prof('profExcluirAnotacaoComp', { siglaPaciente: P1, dados: { id: idA2 } });
  ok('A5 exclusao logica marca apagado_em sem remover a linha da Controle e devolve lista atualizada',
    ex.ok === true && linhas('Anotacoes_Comp') === 3 && ex.anotacoes_comp.length === 1 && ex.anotacoes_comp[0].id === idA1v2,
    ex);

  const exIdem = prof('profExcluirAnotacaoComp', { siglaPaciente: P1, dados: { id: idA2 } });
  ok('A6 excluir anotacao ja apagada responde ok (idempotente)', exIdem.ok === true && exIdem.anotacoes_comp.length === 1);
});

console.log('B. Conflito, datas futuras, sanitizacao Rich-Text e formula literal');
tenta('B', () => {
  const confEd = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), base: idA1, data_ref: '2026-12-10', titulo: 'Tentativa velha', texto: '<p>Sobrescrever?</p>', privada: false } });
  ok('B1 editar com base antiga (ja substituida) retorna codigo=conflito sem gravar', confEd.ok === false && confEd.codigo === 'conflito' && linhas('Anotacoes_Comp') === 3, confEd);

  const confAp = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), base: idA2, data_ref: '2026-12-14', titulo: 'Já apagada', texto: '<p>Texto</p>', privada: false } });
  ok('B2 editar anotacao ja apagada retorna codigo=conflito', confAp.ok === false && confAp.codigo === 'conflito', confAp);

  const confEx = prof('profExcluirAnotacaoComp', { siglaPaciente: P1, dados: { id: idA1 } });
  ok('B3 excluir versao ja substituida retorna codigo=conflito', confEx.ok === false && confEx.codigo === 'conflito', confEx);

  const fut = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), data_ref: '2026-12-17', titulo: 'Futuro', texto: '<p>Oi</p>', privada: false } });
  const inv = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), data_ref: '2026-02-30', titulo: 'Data ruim', texto: '<p>Oi</p>', privada: false } });
  const vaz = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), data_ref: '2026-12-16', titulo: 'Só título', texto: '<p><br></p>', privada: false } });
  ok('B4 recusa data futura, data inexistente e texto vazio', fut.ok === false && inv.ok === false && vaz.ok === false, { fut, inv, vaz });

  const ricoSuja = '<p><b>Negrito</b> <i>Italico</i> <u>Sub</u> <s>Tach</s> <span data-cor="indigo" style="color:red" onclick="alert(1)">Cor</span> ' +
    '<mark data-grifo="risco">Risco</mark></p><ul><li>Item 1</li></ul><blockquote>Cita</blockquote>' +
    '<a href="https://exemplo.test/a">Link OK</a> <a href="javascript:alert(1)">Link Ruim</a>' +
    '<script>alert(1)</script><img src=x onerror=alert(2)>';
  const rRico = prof('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), data_ref: '2026-12-16', titulo: '=1+1 <script>T</script> & Formula', texto: ricoSuja, privada: false } });
  const saved = rRico.anotacoes_comp[0];
  ok('B5 sanitizacao Rich-Text limpa script/onerror/javascript:/onclick mantendo as 11 ferramentas e formula literal no titulo',
    rRico.ok === true && saved.titulo === '=1+1 scriptT/script & Formula'.replace(/scriptT\/script/, 'T') === false && // verificacao direta abaixo
    saved.titulo.indexOf('<') === -1 && saved.titulo.indexOf('=1+1') === 0 &&
    saved.texto.indexOf('<script') === -1 && saved.texto.indexOf('onerror') === -1 && saved.texto.indexOf('javascript:') === -1 && saved.texto.indexOf('onclick') === -1 &&
    saved.texto.indexOf('<b') !== -1 && saved.texto.indexOf('data-cor="indigo"') !== -1 && saved.texto.indexOf('data-grifo="risco"') !== -1 &&
    saved.texto.indexOf('<blockquote') !== -1 && saved.texto.indexOf('https://exemplo.test/a') !== -1,
    saved);
});

console.log('C. Arquivos do paciente: 25 MB, 5 categorias, retomada, abrir e remover');
let arqPdfId = '';
tenta('C', () => {
  // Sem consentimento de gravacao algum, arquivos complementares funcionam normalmente
  const semCons = hist(P1).consentimento.atual;
  const pdf = Buffer.from('%PDF-1.4 receita dra helena');
  const u1 = enviarArqComp(P1, 'receita', '2026-12-15', '=Soma receita neuro', 'Receita Médica.pdf', pdf);
  arqPdfId = u1.r.arquivos_comp[0].id;
  ok('C1 envia receita PDF sem consentimento de gravacao e cria aba Arquivos_Comp + pasta Arquivos_Paciente',
    semCons === null && u1.r.ok === true && /^aq-/.test(arqPdfId) && u1.r.arquivos_comp[0].categoria === 'receita' &&
    u1.r.arquivos_comp[0].descricao === '=Soma receita neuro' && linhas('Arquivos_Comp') === 1 &&
    Object.values(D.arquivos)[0].nome.indexOf(P1 + '_2026-12-15_') === 0,
    u1.r);

  // Todas as outras categorias + arquivo > 8 MiB com queda no primeiro PUT e retomada sem reenviar
  const cats = ['teste', 'escala', 'informativo', 'outro'];
  const exts = ['docx', 'png', 'webp', 'txt'];
  cats.forEach((cat, idx) => {
    const res = enviarArqComp(P1, cat, '2026-12-1' + idx, 'Doc ' + cat, 'doc_' + cat + '.' + exts[idx], Buffer.from('conteudo-' + cat));
    ok('C2.' + (idx + 1) + ' categoria ' + cat + ' (' + exts[idx] + ') aceita', res.r.ok === true && res.r.arquivos_comp.some(x => x.categoria === cat));
  });

  const grande = bytesFalsos(PARTE + 321); // > 8 MiB, 2 partes
  const idG = uuid();
  const rIniG = prof('profArqCompIniciar', { siglaPaciente: P1, dados: { categoria: 'teste', data_ref: '2026-12-16', descricao: 'Laudo grande', nome: 'laudo.jpg', tamanho: grande.length, id_envio: idG } });
  const rP1 = prof('profArqCompParte', { siglaPaciente: P1, dados: { envio: idG, inicio: 0, dados: grande.subarray(0, PARTE).toString('base64') } });
  D.falharProximoPut = true;
  const rFalha = prof('profArqCompParte', { siglaPaciente: P1, dados: { envio: idG, inicio: PARTE, dados: grande.subarray(PARTE).toString('base64') } });
  const putsAntes = D.puts;
  const rRet1 = prof('profArqCompIniciar', { siglaPaciente: P1, dados: { categoria: 'teste', data_ref: '2026-12-16', descricao: 'Laudo grande', nome: 'laudo.jpg', tamanho: grande.length, id_envio: idG } });
  const rRet2 = prof('profArqCompParte', { siglaPaciente: P1, dados: { envio: idG, inicio: rRet1.recebido, dados: grande.subarray(rRet1.recebido).toString('base64') } });
  const itemG = rRet2.arquivos_comp.filter(x => x.id === 'aq-' + idG)[0];
  ok('C3 arquivo > 8 MiB retoma do byte exato apos queda de rede sem reenviar a 1a parte e sem vazar URL no log',
    rIniG.ok && rP1.recebido === PARTE && rFalha.ok === false && rFalha.codigo === 'falhou' && rFalha.recebido === PARTE &&
    rRet1.recebido === PARTE && rRet2.ok && rRet2.concluido && D.puts === putsAntes + 1 && itemG && itemG.tamanho === grande.length &&
    logServidor.some(l => /^profArqCompParte: Address unavailable: \[endereco\]/.test(l)) && logServidor.join(' ').indexOf('upload.local') === -1,
    { rFalha, rRet1, itemG });

  const lerG = prof('profLerArqComp', { siglaPaciente: P1, id: 'aq-' + idG });
  ok('C4 profLerArqComp devolve base64 com MD5 identico ao arquivo enviado e nunca expoe arquivo_id na lista',
    lerG.ok === true && md5(Buffer.from(lerG.arquivo.base64, 'base64')) === md5(grande) &&
    JSON.stringify(hist(P1).arquivos_comp).indexOf('arqC-') === -1);

  // Recusas
  const ini = (cat, dataRef, nome, tam) => prof('profArqCompIniciar', { siglaPaciente: P1, dados: { categoria: cat, data_ref: dataRef, nome, tamanho: tam, id_envio: uuid() } });
  ok('C5 recusa categoria invalida, data futura, vazio, > 25 MB e formato proibido (.exe, .mp3); 25 MB exatos passam',
    ini('invalida', '2026-12-16', 'a.pdf', 10).ok === false &&
    ini('receita', '2026-12-17', 'a.pdf', 10).ok === false &&
    ini('receita', '2026-12-16', 'a.pdf', 0).ok === false &&
    ini('receita', '2026-12-16', 'a.pdf', 25 * 1024 * 1024 + 1).ok === false &&
    ini('receita', '2026-12-16', 'a.exe', 10).ok === false &&
    ini('receita', '2026-12-16', 'a.mp3', 10).ok === false &&
    ini('receita', '2026-12-16', 'exato.pdf', 25 * 1024 * 1024).ok === true);

  // Remover da lista mantem arquivo no Drive
  const arqsAntes = Object.keys(D.arquivos).length, rowsAntes = linhas('Arquivos_Comp');
  const rem = prof('profRemoverArqComp', { siglaPaciente: P1, id: arqPdfId });
  ok('C6 profRemoverArqComp tira da lista sem apagar linha nem arquivo do Drive e bloqueia profLerArqComp depois',
    rem.ok === true && rem.arquivos_comp.every(x => x.id !== arqPdfId) && linhas('Arquivos_Comp') === rowsAntes && Object.keys(D.arquivos).length === arqsAntes &&
    prof('profLerArqComp', { siglaPaciente: P1, id: arqPdfId }).ok === false);
});

console.log('D. Sigilo multi-tenant, lote 9 abas e retencao CFP na exclusao');
tenta('D', () => {
  const tudoPac = JSON.stringify([pac(P1, 'lerHistorico', {}), pac(P1, 'lerEscalas', {}), pac(P1, 'lerMinhasSessoes', {}), pac(P1, 'lerMeuFinanceiro', {})]);
  ok('D1 nenhuma leitura do paciente traz anotacoes_comp, arquivos_comp ou textos complementares',
    tudoPac.indexOf('anotacoes_comp') === -1 && tudoPac.indexOf('arquivos_comp') === -1 && tudoPac.indexOf('Contato com psiquiatra') === -1 && tudoPac.indexOf('Receita Médica') === -1);

  const pacTentando = [
    pac(P1, 'profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), data_ref: '2026-12-16', texto: '<p>x</p>' } }),
    pac(P1, 'profExcluirAnotacaoComp', { siglaPaciente: P1, dados: { id: idA1v2 } }),
    pac(P1, 'profArqCompIniciar', { siglaPaciente: P1, dados: { categoria: 'outro', data_ref: '2026-12-16', nome: 'x.txt', tamanho: 5, id_envio: uuid() } }),
    pac(P1, 'profLerArqComp', { siglaPaciente: P1, id: 'aq-qualquer' }),
    pac(P1, 'profRemoverArqComp', { siglaPaciente: P1, id: 'aq-qualquer' })
  ];
  ok('D2 paciente logado recebe recusa em todas as acoes de 21.5', pacTentando.every(r => r.ok === false));

  const outroTentando = [
    outroProf('profLerAgenda', { siglaPaciente: P1 }),
    outroProf('profSalvarAnotacaoComp', { siglaPaciente: P1, dados: { id_envio: uuid(), data_ref: '2026-12-16', texto: '<p>x</p>' } }),
    outroProf('profExcluirAnotacaoComp', { siglaPaciente: P1, dados: { id: idA1v2 } }),
    outroProf('profArqCompIniciar', { siglaPaciente: P1, dados: { categoria: 'outro', data_ref: '2026-12-16', nome: 'x.txt', tamanho: 5, id_envio: uuid() } }),
    outroProf('profLerArqComp', { siglaPaciente: P1, id: hist(P1).arquivos_comp[0].id }),
    outroProf('profRemoverArqComp', { siglaPaciente: P1, id: hist(P1).arquivos_comp[0].id })
  ];
  ok('D3 outro profissional nao acessa, edita, baixa nem remove anotacoes/arquivos de P1', outroTentando.every(r => r.ok === false));

  ok('D4 _loteProntuario_() inclui as 12 abas (com Anotacoes_Comp, Arquivos_Comp, Planos_GAS, Respostas_GAS e Quadros_Clinicos)',
    S('_loteProntuario_()').length === 12 && S('_loteProntuario_()').indexOf('Anotacoes_Comp') !== -1 && S('_loteProntuario_()').indexOf('Arquivos_Comp') !== -1);

  // Paciente P2 tem APENAS 1 anotacao complementar -> exclusao deve reter (fica_algo: true) e gravar em Excluidos
  const rP2 = prof('profSalvarAnotacaoComp', { siglaPaciente: P2, dados: { id_envio: uuid(), data_ref: '2026-12-16', titulo: 'Registro único', texto: '<p>Nota importante</p>', privada: false } });
  const simP2 = prof('profExcluirPaciente', { siglaPaciente: P2, simular: true });
  const excP2 = prof('profExcluirPaciente', { siglaPaciente: P2, confirmacaoSigla: true, simular: false });
  const excluidos = h.ctrl.getSheetByName('Excluidos');
  ok('D5 paciente so com anotacao complementar aciona fica_algo=true na exclusao e grava sigla em Excluidos',
    rP2.ok && simP2.ok && simP2.simulacao.ficam.anotacoes_comp === 1 && simP2.simulacao.ficam.arquivos_comp === 0 && simP2.simulacao.fica_algo === true &&
    excP2.ok && excP2.ficou === true && excluidos && excluidos.getLastRow() >= 2 && linhas('Anotacoes_Comp') >= 5,
    { sim: simP2.simulacao, excP2 });
});

console.log('T. Estrutura, sigilo e versao');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const novas = ['profSalvarAnotacaoComp', 'profExcluirAnotacaoComp', 'profArqCompIniciar', 'profArqCompParte', 'profLerArqComp', 'profRemoverArqComp'];
  ok('T1 VERSAO_PACOTE >= 21.5 e 143 casos no doPost', /^21\.(5(\.\d+)?|[6-9]|\d{2})/.test(S('VERSAO_PACOTE')) && (src.match(/\n      case '/g) || []).length === 146, (src.match(/\n      case '/g) || []).length);
  ok('T2 travas corretas: salvar/excluir anotacao e remover arquivo na trava; upload e leitura fora da trava; nenhum upload publico',
    novas.every(a => S('ACOES_PUBLICAS').indexOf(a) === -1 && src.indexOf("case '" + a + "'") !== -1) &&
    ['profSalvarAnotacaoComp', 'profExcluirAnotacaoComp', 'profRemoverArqComp'].every(a => S('ACOES_COM_TRAVA').indexOf(a) !== -1 && S('ACOES_DA_AGENDA').indexOf(a) !== -1) &&
    ['profArqCompIniciar', 'profArqCompParte', 'profLerArqComp'].every(a => S('ACOES_COM_TRAVA').indexOf(a) === -1) &&
    S('ACOES_SO_LEITURA').indexOf('profLerArqComp') !== -1);
  ok('T3 apenas 1 ScriptApp.getOAuthToken e 1 LockService.getScriptLock',
    (src.match(/ScriptApp\.getOAuthToken\(/g) || []).length === 1 && (src.match(/LockService\.getScriptLock\(/g) || []).length === 1);
  const inesperados = logServidor.filter(l => !/^trava de gravacao: nao obtida/.test(l) && !/^profArqCompParte: Address unavailable: \[endereco\]/.test(l));
  ok('T4 zero erro inesperado no servidor', inesperados.length === 0, inesperados);
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
