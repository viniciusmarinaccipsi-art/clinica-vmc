/* Pacote 21.8.1 (OS-4) — Contratos de backend:
   1. Baseline: VERSAO_PACOTE === '21.8.1', 146 acoes no doPost (+3 OBS-35), 12 abas em _loteProntuario_(), COLUNAS_ARQUIVOS_COMP (13 colunas)
   2. Item 2.1: lerHistorico devolve `profissional: { nome, titulo, crp, genero }` aditivo em 1a pagina e paginacao (`antes > 0`)
   3. Item 2.2 (OBS-35): compartilhamento opt-in de Arquivos_Comp:
      - default estrito `'Nao'` no upload e tratamento de linhas legadas vazias como `'Nao'`
      - upload opt-in explicito (`compartilhado_paciente: 'Sim'`)
      - `profAlternarCompartArqComp` (na trava e na agenda): liga (`'Sim'`) e revoga (`'Nao'`), sanitizado e sem expor `arquivo_id`
      - `lerMeusArquivosComp`: apenas paciente autenticado (cracha estrito), retorna apenas arquivos ativos com `'Sim'` e zero `arquivo_id` + `profissional`
      - `lerMeuArqComp`: bloqueia antes de tocar o Drive qualquer arquivo privado, legado vazio, revogado, removido, de outro paciente ou sem token
      - `lerMeusLembretes`: anexa `arquivos_compartilhados: { total, ultimo_em }` somente quando `total > 0`
   4. Item 2.3 (OBS-36 / VAC-016): `_iaMedidasObjetivasSessao_`:
      - `fimSessaoMs` sobre `hora_inicio` + `duracao_min` (+30 min de margem; nunca le `hora_fim`), limitado a 1 ms antes da proxima sessao realizada do mesmo dia
      - uniao `dentroJanelaTs(infoEp) || dentroJanelaTs(infoCr)` sem duplicar
      - registro retroativo (`data_registro: '2026-11-07'`, `timestamp: '2026-12-01T18:01:35.000Z'` = 15:01 BRT) na sessao `01/12 14:00` entra com anotacao `'(episódio de 07/11/2026, registrado em 01/12/2026)'`, sem repetir na sessao `18/12 18:00`
   Uso: node scripts/testes/backend_21_8_1.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-20T10:00:00-03:00').getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnes mudou: nao achei ' + MARCA); process.exit(1); }
console.error = () => {};
const av = new Function('require', '__dirname', 'Date', fonte.slice(0, fim) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);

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
global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.base64Encode = b => Buffer.from((b || []).map(x => (x < 0 ? x + 256 : x))).toString('base64');
global.Utilities.sleep = () => {};
const newBlobAntigo = global.Utilities.newBlob;
global.Utilities.newBlob = (b, mime, name) => {
  if (Array.isArray(b)) return newBlobAntigo(b);
  const buf = Buffer.from(String(b === undefined || b === null ? '' : b), 'utf8');
  return { getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)), getDataAsString: () => buf.toString('utf8'), mime, name };
};
global.MimeType = { PLAIN_TEXT: 'text/plain' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script';

const D = { arquivos: {}, leiturasDrive: [], uploads: {}, seq: 0 };
const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq',
  getBlob: () => {
    D.leiturasDrive.push(id);
    const buf = Buffer.from((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8');
    return {
      getDataAsString: () => buf.toString('utf8'),
      getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x))
    };
  },
  getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaWrap(D.arquivos[id].pai); } }; },
  setTrashed: () => {}
});
const wrapFolder = (id, orig) => ({
  getId: () => orig.getId(),
  getFilesByName: n => orig.getFilesByName(n),
  getFoldersByName: n => {
    const it = orig.getFoldersByName(n);
    return { hasNext: () => it.hasNext(), next: () => { const f = it.next(); return wrapFolder(f.getId(), f); } };
  },
  createFolder: n => { const f = orig.createFolder(n); return wrapFolder(f.getId(), f); },
  createFile: (nome, texto, tipo) => {
    const fid = 'drv2181-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => {
    D.leiturasDrive.push('getFileById:' + id);
    return D.arquivos[id] ? arqWrap(id) : getFileAntigo(id);
  }
};

global.UrlFetchApp = {
  fetch: (url, opts) => {
    if (String(url).indexOf('uploadType=resumable') !== -1) {
      const meta = JSON.parse((opts && opts.payload) || '{}');
      const uid = 'up2181-' + (++D.seq);
      D.uploads[uid] = { nome: meta.name, mime: meta.mimeType, pai: (meta.parents && meta.parents[0]) || 'pasta-raiz', bytes: [] };
      return {
        getResponseCode: () => 200,
        getHeaders: () => ({ Location: 'https://upload.exemplo.test/' + uid }),
        getContentText: () => ''
      };
    }
    if (String(url).indexOf('https://upload.exemplo.test/') === 0) {
      const uid = String(url).split('/').pop();
      const up = D.uploads[uid];
      const payload = (opts && opts.payload) || [];
      const buf = Buffer.from(payload.map(x => (x < 0 ? x + 256 : x)));
      const fid = 'drv2181-' + (++D.seq);
      D.arquivos[fid] = { pai: up.pai, nome: up.nome, texto: buf.toString('utf8'), tipo: up.mime };
      return {
        getResponseCode: () => 200,
        getHeaders: () => ({}),
        getContentText: () => JSON.stringify({ id: fid })
      };
    }
    throw new Error('URL nao simulada: ' + url);
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, abaProfs: abaProfs, abaIndice: abaIndice, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, planilhaDe: planilhaDe, PROPS: PROPS, uuid: uuid })');
const S = expr => av(expr);
let falhas = 0;
let okCount = 0;
const ok = (nome, cond, info) => {
  if (cond) { okCount++; console.log('  OK  ' + nome); }
  else { falhas++; console.log('  FALHA ' + nome + (info !== undefined ? ' -> ' + JSON.stringify(info).slice(0, 400) : '')); }
};
const tenta = (nome, fn) => { try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + nome + ' (excecao) -> ' + (e && e.stack || e)); } };
const uuid = () => 'id-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sig => h.cracha('paciente', sig, 'PROF_NP', av(`String(celula(abaPac, linhaDe(abaPac, 'sigla', '${sig}'), 'senha_hash') || '')`));
const prof = (acao, extras) => { h.memo(); return h.post(Object.assign({ acao, token: tokProf() }, extras || {})); };
const pac = (sig, acao, extras) => { h.memo(); return h.post(Object.assign({ acao, token: tokPac(sig) }, extras || {})); };

const P1 = h.novoPaciente('Helena Teste OS4', 'p1_2181@exemplo.test');
const P2 = h.novoPaciente('Bruno Outro Paciente', 'p2_2181@exemplo.test');
h.memo(); h.aceite(P1, 'PROF_NP'); h.aceite(P2, 'PROF_NP'); h.memo();

// Configura CRP e genero do profissional de teste
prof('profSalvarMeusDados', { dados: { genero: 'M' } });
av(`(function(){ var i = cab(abaProfs).indexOf('crp') + 1; abaProfs.getRange(2, i).setValue('CRP 06/165128'); _memoZerar_(); })()`);

console.log('A. Baseline Pacote 21.8.1 (OS-4)');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const colsArq = S('COLUNAS_ARQUIVOS_COMP');
  const trava = S('ACOES_COM_TRAVA');
  const leitura = S('ACOES_SO_LEITURA');
  const pub = S('ACOES_PUBLICAS');
  ok('A1 VERSAO_PACOTE >= 21.8.1, 146 acoes no doPost, 12 abas em _loteProntuario_ e 13 colunas em COLUNAS_ARQUIVOS_COMP',
    /^(21\.(8\.[1-9]|9\.\d+|\d{2}\.\d+)|2[2-9]\.\d+)(\.\d+)?$/.test(S('VERSAO_PACOTE')) &&
    (src.match(/\n      case '/g) || []).length === 146 &&
    S('_loteProntuario_()').length === 12 &&
    colsArq.length === 13 &&
    colsArq[12] === 'compartilhado_paciente',
    { vp: S('VERSAO_PACOTE'), colsArq });

  ok('A2 classificacao estrita das 3 novas acoes OBS-35 (trava, leitura e zero publica)',
    trava.indexOf('profAlternarCompartArqComp') !== -1 &&
    S('ACOES_DA_AGENDA').indexOf('profAlternarCompartArqComp') !== -1 &&
    leitura.indexOf('profAlternarCompartArqComp') === -1 &&
    leitura.indexOf('lerMeusArquivosComp') !== -1 &&
    leitura.indexOf('lerMeuArqComp') !== -1 &&
    trava.indexOf('lerMeusArquivosComp') === -1 &&
    trava.indexOf('lerMeuArqComp') === -1 &&
    ['profAlternarCompartArqComp', 'lerMeusArquivosComp', 'lerMeuArqComp'].every(a => pub.indexOf(a) === -1));

  ok('A3 _iaMedidasObjetivasSessao_ nunca referencia coluna inexistente hora_fim (VAC-016)',
    !/hora_fim/.test(S('_iaMedidasObjetivasSessao_.toString()')));
});

console.log('B. Item 2.1 — Metadados do profissional emissor em lerHistorico');
tenta('B', () => {
  pac(P1, 'salvarAutomonitoramento', {
    dados: { id_envio: uuid(), data_registro: '2026-12-19', hora_registro: '20:00', humor_nivel: 4, neg_preenchido: 'nao', pos_preenchido: 'sim', pos_sit_o_que: 'Leitura tranquila' }
  });
  const rH1 = pac(P1, 'lerHistorico', {});
  const rH2 = pac(P1, 'lerHistorico', { antes: 1, limite: 5 });
  ok('B1 lerHistorico devolve profissional com CRP tanto na 1a pagina quanto na paginacao sem vazar segredos',
    rH1.ok === true &&
    rH1.profissional && rH1.profissional.crp === '06/165128' && rH1.profissional.titulo === 'Psicólogo Clínico' &&
    rH2.ok === true &&
    rH2.profissional && rH2.profissional.crp === '06/165128' &&
    JSON.stringify(rH1).indexOf('senha_hash') === -1,
    { p1: rH1.profissional, p2: rH2.profissional });
});

console.log('C. Item 2.2 (OBS-35) — Compartilhamento Opt-In de Arquivos_Comp e isolamento LGPD');
tenta('C', () => {
  const enviarArquivo = (sigla, nome, texto, compOpt) => {
    const idEnv = uuid();
    const b64 = Buffer.from(texto, 'utf8').toString('base64');
    const dadosIni = {
      id_envio: idEnv,
      categoria: 'informativo',
      data_ref: '2026-12-19',
      descricao: '=Guia de respiração diafragmática',
      nome: nome,
      tamanho: Buffer.byteLength(texto, 'utf8')
    };
    if (compOpt !== undefined) dadosIni.compartilhado_paciente = compOpt;
    const rIni = prof('profArqCompIniciar', { siglaPaciente: sigla, dados: dadosIni });
    const rFim = prof('profArqCompParte', { siglaPaciente: sigla, dados: { envio: idEnv, inicio: 0, dados: b64 } });
    return { idEnv, rIni, rFim };
  };

  // 1. Envio padrao nasce estritamente privado ('Nao')
  const uPriv = enviarArquivo(P1, 'laudo_privado.pdf', 'PDF-PRIVADO-DO-PSICOLOGO');
  const idPriv = uPriv.rFim.arquivos_comp[0].id;
  ok('C1 arquivo enviado sem flag nasce com compartilhado_paciente = "Nao" e zero arquivo_id exposto',
    uPriv.rIni.ok === true && uPriv.rFim.ok === true &&
    uPriv.rFim.arquivos_comp[0].compartilhado_paciente === 'Nao' &&
    JSON.stringify(uPriv.rFim).indexOf('drv2181-') === -1,
    uPriv.rFim);

  // 2. Linha legada sem a 13a coluna preenchida (vazia) tratada como 'Nao'
  av(`(function(){
    var f = _arqCompPasta_('PROF_NP', '${P1}').createFile('legado.pdf', 'PDF-LEGADO-VAZIO', 'application/pdf');
    var aba = _ageAba_(ctrl, ABA_ARQUIVOS_COMP, COLUNAS_ARQUIVOS_COMP, true);
    aba.appendRow(['\\'aq-legado-1', '\\'${P1}', '\\'teste', '\\'2026-11-10', '\\'Arquivo antes da OS-4', '\\'pdf', '\\'legado.pdf', '\\'application/pdf', '\\'16', '\\'' + f.getId(), '\\'2026-11-10 10:00', '']);
    _memoZerar_();
  })()`);
  const rAgeLeg = prof('profLerAgenda', { siglaPaciente: P1 });
  const itemLeg = (rAgeLeg.arquivos_comp || []).filter(x => x.id === 'aq-legado-1')[0];
  ok('C2 linha legada sem 13a coluna e lida estritamente como compartilhado_paciente = "Nao"',
    itemLeg && itemLeg.compartilhado_paciente === 'Nao', itemLeg);

  // 3. Enquanto privado + legado vazio: paciente ve 0 arquivos, lerMeusLembretes nao traz arquivos_compartilhados e lerMeuArqComp bloqueia sem tocar o Drive
  const rPacLista0 = pac(P1, 'lerMeusArquivosComp', {});
  const rLem0 = pac(P1, 'lerMeusLembretes', {});
  D.leiturasDrive.length = 0;
  const rBlkPriv = pac(P1, 'lerMeuArqComp', { id: idPriv });
  const rBlkLeg = pac(P1, 'lerMeuArqComp', { id: 'aq-legado-1' });
  ok('C3 paciente nao ve arquivos privados/legados e lerMeuArqComp bloqueia sem tocar o Drive',
    rPacLista0.ok === true && rPacLista0.arquivos.length === 0 &&
    rPacLista0.profissional && rPacLista0.profissional.crp === '06/165128' &&
    rLem0.ok === true && rLem0.arquivos_compartilhados === undefined &&
    rBlkPriv.ok === false && rBlkPriv.erro === 'Este arquivo não está disponível.' &&
    rBlkLeg.ok === false && rBlkLeg.erro === 'Este arquivo não está disponível.' &&
    D.leiturasDrive.length === 0,
    { rPacLista0, rLem0, rBlkPriv, rBlkLeg, leituras: D.leiturasDrive });

  // 4. Envio opt-in explicito ('Sim') + alternar compartilhamento do arquivo legado para 'Sim'
  const uOptIn = enviarArquivo(P1, 'guia_respiracao.pdf', 'CONTEUDO-GUIA-PACIENTE-P1', 'Sim');
  const idGuia = uOptIn.rFim.arquivos_comp.filter(x => x.nome === 'guia_respiracao.pdf')[0].id;
  const rLigarLeg = prof('profAlternarCompartArqComp', { siglaPaciente: P1, dados: { id: 'aq-legado-1', compartilhado_paciente: 'Sim' } });
  const rPacLista2 = pac(P1, 'lerMeusArquivosComp', {});
  const rLem2 = pac(P1, 'lerMeusLembretes', {});
  ok('C4 opt-in no upload e profAlternarCompartArqComp expõem os 2 arquivos ao paciente (zero arquivo_id) e atualizam lerMeusLembretes',
    rLigarLeg.ok === true && rLigarLeg.compartilhado_paciente === 'Sim' &&
    rPacLista2.ok === true && rPacLista2.arquivos.length === 2 &&
    JSON.stringify(rPacLista2).indexOf('drv2181-') === -1 &&
    JSON.stringify(rPacLista2).indexOf('arquivo_id') === -1 &&
    rLem2.ok === true && rLem2.arquivos_compartilhados && rLem2.arquivos_compartilhados.total === 2,
    { rPacLista2, arqResumo: rLem2.arquivos_compartilhados });

  // 5. Leitura do binario pelo paciente dono (lerMeuArqComp)
  const rBinOk = pac(P1, 'lerMeuArqComp', { id: idGuia });
  const txtDecod = rBinOk.ok && rBinOk.arquivo ? Buffer.from(rBinOk.arquivo.base64, 'base64').toString('utf8') : '';
  ok('C5 lerMeuArqComp devolve base64 fiel, nome e mime ao paciente dono autenticado',
    rBinOk.ok === true &&
    rBinOk.arquivo.nome === 'guia_respiracao.pdf' &&
    rBinOk.arquivo.tipo === 'application/pdf' &&
    txtDecod === 'CONTEUDO-GUIA-PACIENTE-P1',
    rBinOk);

  // 6. Isolamento entre pacientes (P2 tentando ler lista ou binario de P1, mesmo enviando sigla forjada no payload) e bloqueio sem token
  D.leiturasDrive.length = 0;
  const rP2Lista = pac(P2, 'lerMeusArquivosComp', { sigla: P1, siglaPaciente: P1 });
  const rP2Bin = pac(P2, 'lerMeuArqComp', { id: idGuia, sigla: P1, siglaPaciente: P1 });
  const rSemTok1 = h.post({ acao: 'lerMeusArquivosComp', sigla: P1 });
  const rSemTok2 = h.post({ acao: 'lerMeuArqComp', id: idGuia, sigla: P1 });
  const rPacTentaProf = pac(P2, 'profAlternarCompartArqComp', { siglaPaciente: P1, dados: { id: idPriv, compartilhado_paciente: 'Sim' } });
  ok('C6 isolamento total: P2 nunca acessa metadados nem binario de P1 (zero toque no Drive), sem token recusa e paciente nao executa profAlternarCompartArqComp',
    rP2Lista.ok === true && rP2Lista.arquivos.length === 0 &&
    rP2Bin.ok === false && rP2Bin.erro === 'Este arquivo não está disponível.' &&
    D.leiturasDrive.length === 0 &&
    rSemTok1.ok === false && rSemTok2.ok === false &&
    rPacTentaProf.ok === false,
    { rP2Lista, rP2Bin, leituras: D.leiturasDrive, rPacTentaProf });

  // 7. Revogar acesso ('Nao') e remover arquivo compartilhado bloqueiam imediatamente sem tocar o Drive
  const rRevoga = prof('profAlternarCompartArqComp', { siglaPaciente: P1, dados: { id: 'aq-legado-1', compartilhado_paciente: 'Nao' } });
  const rRemove = prof('profRemoverArqComp', { siglaPaciente: P1, id: idGuia });
  D.leiturasDrive.length = 0;
  const rPosRevoga = pac(P1, 'lerMeuArqComp', { id: 'aq-legado-1' });
  const rPosRemove = pac(P1, 'lerMeuArqComp', { id: idGuia });
  const rPacListaFim = pac(P1, 'lerMeusArquivosComp', {});
  const rLemFim = pac(P1, 'lerMeusLembretes', {});
  ok('C7 revogar acesso ou remover da lista bloqueia imediatamente o paciente sem tocar o Drive e zera resumo na Home',
    rRevoga.ok === true && rRevoga.compartilhado_paciente === 'Nao' &&
    rRemove.ok === true &&
    rPosRevoga.ok === false && rPosRemove.ok === false &&
    D.leiturasDrive.length === 0 &&
    rPacListaFim.arquivos.length === 0 &&
    rLemFim.arquivos_compartilhados === undefined,
    { rPosRevoga, rPosRemove, leituras: D.leiturasDrive, rLemFim });
});

console.log('D. Item 2.3 (OBS-36 / VAC-016) — fimSessaoMs com duracao_min e uniao episodio || criacao em _iaMedidasObjetivasSessao_');
tenta('D', () => {
  const P3 = h.novoPaciente('Camila Caso OBS36', 'p3_2181@exemplo.test');
  h.memo(); h.aceite(P3, 'PROF_NP'); h.memo();

  const PER = { de: '2026-11-01', ate: '2026-12-31' };
  const S16 = 'ses-s16-' + uuid();
  const S17 = 'ses-s17-' + uuid();
  const S17B = 'ses-s17b-' + uuid();
  const S18 = 'ses-s18-' + uuid();

  prof('profSalvarSessao', { periodo: PER, dados: { id: S16, sigla: P3, data: '2026-11-01', hora: '14:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: S17, sigla: P3, data: '2026-12-01', hora: '14:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: S18, sigla: P3, data: '2026-12-18', hora: '18:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });

  av(`(function () {
    var abaS = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true);
    _ageLer_(abaS).forEach(function (x) {
      if (x.id === '${S16}' || x.id === '${S17}' || x.id === '${S18}') {
        _ageGravar_(abaS, COLUNAS_SESSOES, x.__linha, { estado: 'realizada' });
      }
    });
    var pl = planilhaDe('${P3}');
    var abaA = pl.getSheetByName(ABA_AUTOMONITORAMENTO);
    var cabA = abaA.getRange(1, 1, 1, abaA.getLastColumn()).getValues()[0];
    // Registro retroativo preenchido em sessao na S17 (01/12/2026 15:01 BRT = 18:01:35Z) sobre episodio de 07/11/2026 14:42
    // Note que tanto 07/11 quanto 01/12 15:01 estao em (fim(S16 01/11 15:20), fim(S17 01/12 15:20)] -> deve entrar UMA UNICA VEZ sem duplicar!
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-01T18:01:35.000Z',
      data_registro: '2026-11-07',
      hora_registro: '14:42',
      criado_por: 'profissional',
      humor_nivel: '2',
      neg_preenchido: 'sim',
      pos_preenchido: 'nao',
      neg_sit_o_que: 'Conflito familiar antigo relatado em sessão',
      neg_emo_tristeza: '4',
      neg_pens_o_que: 'Ninguém me escuta',
      neg_comp_o_que: 'Fiquei calada'
    });
    // Segundo registro retroativo cujo episodio ocorreu ANTES de S16 (20/10/2026), mas foi registrado em 10/12/2026 (entre S17 e S18)
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-10T22:15:00.000Z',
      data_registro: '2026-10-20',
      hora_registro: '09:30',
      criado_por: 'paciente',
      humor_nivel: '3',
      neg_preenchido: 'sim',
      pos_preenchido: 'nao',
      neg_sit_o_que: 'Lembrança de outubro registrada em dezembro',
      neg_emo_ansiedade: '3'
    });
  })()`);

  const medS17 = av(`_iaMedidasObjetivasSessao_({ controle: ctrl, paciente: buscarPaciente('${P3}') }, '${P3}', { id: '${S17}', data: '2026-12-01', hora_inicio: '14:00', duracao_min: 50 })`);
  const medS18 = av(`_iaMedidasObjetivasSessao_({ controle: ctrl, paciente: buscarPaciente('${P3}') }, '${P3}', { id: '${S18}', data: '2026-12-18', hora_inicio: '18:00', duracao_min: 50 })`);

  ok('D1 S17 (01/12 14:00, dur 50 + 30 = 15:20) captura registro de 01/12 15:01 BRT (episodio 07/11) UMA unica vez com anotacao explicita',
    medS17.automonitoramento.total_registros === 1 &&
    medS17.automonitoramento.desagradaveis.length === 1 &&
    medS17.automonitoramento.desagradaveis[0].data.indexOf('(episódio de 07/11/2026, registrado em 01/12/2026)') !== -1 &&
    medS17.automonitoramento.desagradaveis[0].situacao.indexOf('Conflito familiar antigo') !== -1,
    medS17.automonitoramento);

  ok('D2 S18 (18/12 18:00) NAO repete o registro de 01/12 15:01 e captura por timestamp o registro retroativo de 20/10 gravado em 10/12',
    medS18.automonitoramento.total_registros === 1 &&
    medS18.automonitoramento.desagradaveis.length === 1 &&
    medS18.automonitoramento.desagradaveis[0].data.indexOf('(episódio de 20/10/2026, registrado em 10/12/2026)') !== -1,
    medS18.automonitoramento);

  // Teste do teto de 1 ms antes da proxima sessao realizada no mesmo dia:
  // Se houver S17B em 01/12 as 15:00, fim(S17) fica limitado a 14:59:59.999, logo o registro das 15:01 migra para S17B!
  prof('profSalvarSessao', { periodo: PER, dados: { id: S17B, sigla: P3, data: '2026-12-01', hora: '15:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
  av(`(function () {
    var abaS = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true);
    _ageLer_(abaS).forEach(function (x) {
      if (x.id === '${S17B}') _ageGravar_(abaS, COLUNAS_SESSOES, x.__linha, { estado: 'realizada' });
    });
    // Episodio de 20/10 (fora de S17), registrado as 15:01 de 01/12 -> deve cair em S17B, nao em S17, quando S17B comeca as 15:00!
    var pl = planilhaDe('${P3}');
    var abaA = pl.getSheetByName(ABA_AUTOMONITORAMENTO);
    var cabA = abaA.getRange(1, 1, 1, abaA.getLastColumn()).getValues()[0];
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-01T18:05:00.000Z',
      data_registro: '2026-10-15',
      hora_registro: '10:00',
      humor_nivel: '4',
      neg_preenchido: 'nao',
      pos_preenchido: 'sim',
      pos_sit_o_que: 'Registro na segunda sessão do mesmo dia (15:05)'
    });
  })()`);
  const medS17ComVizinha = av(`_iaMedidasObjetivasSessao_({ controle: ctrl, paciente: buscarPaciente('${P3}') }, '${P3}', { id: '${S17}', data: '2026-12-01', hora_inicio: '14:00', duracao_min: 50 })`);
  const medS17B = av(`_iaMedidasObjetivasSessao_({ controle: ctrl, paciente: buscarPaciente('${P3}') }, '${P3}', { id: '${S17B}', data: '2026-12-01', hora_inicio: '15:00', duracao_min: 50 })`);
  ok('D3 com segunda sessao realizada no mesmo dia (15:00), fim(S17 14:00) e limitado a 14:59:59.999 e registro de 15:05 vai exclusivamente para S17B',
    medS17ComVizinha.automonitoramento.agradaveis.length === 0 &&
    medS17B.automonitoramento.agradaveis.length === 1 &&
    medS17B.automonitoramento.agradaveis[0].situacao.indexOf('segunda sessão do mesmo dia') !== -1,
    { s17: medS17ComVizinha.automonitoramento, s17b: medS17B.automonitoramento });
});

console.log('\nRESULTADO: ' + (falhas === 0 ? 'OK — ' + okCount + '/' + okCount + ' provas' : falhas + ' FALHA(S)'));
process.exit(falhas === 0 ? 0 : 1);
