/* Pacote 21.7.3 (OS-1) — Contratos de backend:
   1. Baseline: VERSAO_PACOTE === '21.7.3', IA_VERSAO_PROMPT === '1c1-v3', 143 acoes no doPost, 12 abas em _loteProntuario_()
   2. _meetParseMarkdown_ + _meetIdentificarFalante_: heuristica Profissional vs Paciente (paciente falando primeiro, variante de nome, primeiro nome igual, ambiguidade -> incerto: true)
   3. profGerarNotasIA '1c1-v3': instrucoes de omissao de blocos sem evidencia real (texto: "") preservando nextSessionThemes
   4. _iaNotasFormatar_: omite blocos retornados vazios pela IA mantendo apenas blocos com substancia clinica real
   Uso: node scripts/testes/backend_21_7_3.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 18, 10, 0, 0).getTime();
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

const D = { arquivos: {}, seq: 0 };
const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq',
  getBlob: () => ({ getDataAsString: () => (D.arquivos[id] && D.arquivos[id].texto) || '', getBytes: () => Array.from(Buffer.from((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8')) }),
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
    const fid = 'drv2173-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

let ULTIMA_CHAMADA_IA = null;
global.UrlFetchApp = {
  fetch: (url, o) => {
    const corpo = o && o.payload ? JSON.parse(o.payload) : {};
    ULTIMA_CHAMADA_IA = {
      url,
      instrucao: (corpo.systemInstruction && corpo.systemInstruction.parts && corpo.systemInstruction.parts[0] && corpo.systemInstruction.parts[0].text) || ''
    };
    const respIa = {
      blocos: [
        { k: 'summary', texto: 'Sessão focada em rotina de sono e manejo de ansiedade antecipatória.' },
        { k: 'agendaAndHomeworkReview', texto: '' },
        { k: 'situationsAndThoughts', texto: 'Paciente relatou aumento de tensão antes de reunião importante.' },
        { k: 'interventions', texto: '   ' },
        { k: 'nextSteps', texto: '' },
        { k: 'nextSessionThemes', texto: '- Rotina de sono na semana\n- Situação gatilho no trabalho\n- Estratégia de pausa breve' }
      ]
    };
    return {
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(respIa) }] } }] }),
      getHeaders: () => ({})
    };
  },
  fetchAll: () => []
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS })');
const S = expr => av(expr);
let falhas = 0, passou = 0;
const ok = (nome, cond, extra) => {
  if (cond) { passou++; console.log('  ok   ' + nome); }
  else { falhas++; console.log('  FALHA ' + nome + (extra !== undefined ? ' -> ' + JSON.stringify(extra).slice(0, 500) : '')); }
};
const tenta = (bloco, fn) => {
  try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' excecao: ' + (e && e.stack ? e.stack : e)); }
};

const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao, token: tokProf() }, extra || {})); };

h.PROPS.GEMINI_API_KEY = 'chave-teste-2173';
av(`(function () {
  var vals = abaProfs.getDataRange().getValues(), cab = vals[0], colId = cab.indexOf('profissional_id'), colNome = cab.indexOf('nome_completo');
  if (colId === -1) colId = cab.indexOf('id');
  for (var r = 1; r < vals.length; r++) {
    if (vals[r][colId] === 'PROF_NP') { abaProfs.getRange(r + 1, colNome + 1).setValue('Vinicius Marinacci Cardim'); break; }
  }
})()`);
const PAC = h.novoPaciente('João Pedro Silva', 'joao.teste@exemplo.test');
h.memo(); h.aceite(PAC, 'PROF_NP'); h.memo();
const PER = { de: '2026-12-01', ate: '2026-12-31' };
const SES1 = uuid();
prof('profSalvarSessao', { periodo: PER, dados: { id: SES1, sigla: PAC, data: '2026-12-18', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
av(`(function () {
  var a = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true); _ageEsquecer_(a);
  _ageLer_(a).forEach(function (l) {
    if (l.id === '${SES1}') _ageGravar_(a, COLUNAS_SESSOES, l.__linha, { estado: 'realizada' });
  });
})()`);

console.log('A. Baseline Pacote 21.7.3 / 21.7.3.1');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const vp = S('VERSAO_PACOTE');
  const ip = S('IA_VERSAO_PROMPT');
  ok('A1 VERSAO_PACOTE >= 21.7.3 (21.8.0+), IA_VERSAO_PROMPT >= 1c1-v3 (1c1-v5), 143 acoes e 12 abas',
    /^(21\.7\.([3-9]|\d{2})|21\.([89]|\d{2})\.\d+)(\.\d+)?$/.test(vp) &&
    /^1c1-v([3-9]|\d{2,})$/.test(ip) &&
    (src.match(/\n      case '/g) || []).length === 146 &&
    S('_loteProntuario_()').length === 12,
    { vp, ip });
});

console.log('B. Heuristica Profissional vs Paciente em _meetParseMarkdown_ (ERR-10)');
tenta('B', () => {
  const parse = S('_meetParseMarkdown_');
  const ident = S('_meetIdentificarFalante_');

  ok('B1 _meetIdentificarFalante_ diferencia profissional e paciente com acento/variante',
    ident('Dr. Vinícius Cardim', 'Vinicius Marinacci Cardim', 'Joao Pedro Silva') === 'prof' &&
    ident('Joao Silva', 'Vinicius Marinacci Cardim', 'João Pedro Silva') === 'pac' &&
    ident('João', 'Vinicius Marinacci Cardim', 'João Pedro Silva') === 'pac' &&
    ident('Vinicius', 'Vinicius Marinacci Cardim', 'João Pedro Silva') === 'prof');

  const mdPacPrimeiro = [
    '## Transcrição',
    '### 00:00:05',
    '**João Silva:** Oi, tudo bem? Comecei eu mesmo falando da semana difícil.',
    '**Psi. Vinícius Cardim:** Tudo bem, João. Pode me contar com calma como foi.'
  ].join('\n');
  const r1 = parse(mdPacPrimeiro, 'Vinicius Marinacci Cardim', 'João Pedro Silva');
  ok('B2 Paciente falando primeiro nao inverte papeis',
    r1.diarizacao && r1.diarizacao.turnos.length === 2 &&
    r1.diarizacao.turnos[0].falante === 'Paciente' &&
    r1.diarizacao.turnos[1].falante === 'Profissional' &&
    !r1.diarizacao.turnos[0].incerto &&
    !r1.diarizacao.turnos[1].incerto, r1.diarizacao && r1.diarizacao.turnos);

  const mdSoPacCasa = [
    '## Transcrição',
    '### 00:00:10',
    '**João Pedro:** Essa semana consegui caminhar dois dias.',
    '**Consultório Principal:** Que bom saber desse avanço.'
  ].join('\n');
  const r2 = parse(mdSoPacCasa, 'Vinicius Marinacci Cardim', 'João Pedro Silva');
  ok('B3 Quando apenas o paciente casa com certeza, o outro falante vira Profissional',
    r2.diarizacao &&
    r2.diarizacao.turnos[0].falante === 'Paciente' &&
    r2.diarizacao.turnos[1].falante === 'Profissional', r2.diarizacao && r2.diarizacao.turnos);

  const mdHom = [
    '## Transcrição',
    '### 00:00:15',
    '**Ana Souza:** Senti ansiedade na terça-feira.',
    '**Ana Martins:** O que passou pela sua cabeça naquele momento?'
  ].join('\n');
  const r3 = parse(mdHom, 'Ana Martins Costa', 'Ana Paula Souza');
  ok('B4 Desambiguacao por sobrenome quando ambos compartilham primeiro nome',
    r3.diarizacao &&
    r3.diarizacao.turnos[0].falante === 'Paciente' &&
    r3.diarizacao.turnos[1].falante === 'Profissional', r3.diarizacao && r3.diarizacao.turnos);

  const mdDesconhecido = [
    '## Transcrição',
    '### 00:00:20',
    '**Conta Alpha:** Olá, vamos começar.',
    '**Conta Beta:** Claro, estou pronto.'
  ].join('\n');
  const r4 = parse(mdDesconhecido, 'Vinicius Marinacci Cardim', 'João Pedro Silva');
  ok('B5 Quando nenhum nome casa, aplica incerto: true para revisao humana',
    r4.diarizacao && r4.diarizacao.turnos.length === 2 &&
    r4.diarizacao.turnos[0].incerto === true &&
    r4.diarizacao.turnos[1].incerto === true, r4.diarizacao && r4.diarizacao.turnos);
});

console.log('C. profGerarNotasIA 1c1-v3 e _iaNotasFormatar_ omitindo blocos vazios (OBS-06)');
tenta('C', () => {
  const formatar = S('_iaNotasFormatar_');
  const alvo = [
    { k: 'summary', t: 'Síntese da sessão' },
    { k: 'agendaAndHomeworkReview', t: 'Pauta e revisão da tarefa' },
    { k: 'situationsAndThoughts', t: 'Situações e pensamentos' },
    { k: 'interventions', t: 'Intervenções' },
    { k: 'nextSteps', t: 'Tarefa de casa e combinados' },
    { k: 'nextSessionThemes', t: 'Temas para a próxima sessão' }
  ];
  const out = formatar(alvo, {
    blocos: [
      { k: 'summary', texto: 'Resumo real da sessão.' },
      { k: 'agendaAndHomeworkReview', texto: '' },
      { k: 'situationsAndThoughts', texto: '   \n  ' },
      { k: 'interventions', texto: 'Psicoeducação sobre ansiedade.' },
      { k: 'nextSteps', texto: '' },
      { k: 'nextSessionThemes', texto: '- Sono\n- Trabalho\n- Autocuidado' }
    ]
  });
  ok('C1 _iaNotasFormatar_ omite blocos vazios mantendo apenas os com substancia',
    out.length === 3 &&
    out.map(b => b.k).join(',') === 'summary,interventions,nextSessionThemes', out);

  // Grava envio texto na sessao e chama profGerarNotasIA via doPost
  av(`(function () {
    var pasta = _envioPasta_('PROF_NP', '${PAC}');
    var arq = pasta.createFile('transc_2173.txt', 'Paciente relatou sono ruim e tensão antes de reunião importante.', MimeType.PLAIN_TEXT);
    var abaE = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageGravar_(abaE, COLUNAS_ENVIOS_SESSAO, 0, {
      id: 'en-2173', sigla: '${PAC}', sessao_id: '${SES1}', tipo: 'txt', nome: 'sessao.txt',
      mime: 'text/plain', tamanho: '64', arquivo_id: arq.getId(), estado: 'texto',
      consentimento_de: '', enviado_em: '2026-12-18 10:55', removido_em: '', texto_id: arq.getId()
    });
  })()`);
  const rIa = prof('profGerarNotasIA', { siglaPaciente: PAC, dados: { sessao_id: SES1, modelo: 'TCC', id_envio: uuid(), forcar: true } });
  ok('C2 profGerarNotasIA instrui omissao de blocos vazios e devolve apenas blocos com evidencia',
    rIa && rIa.ok && Array.isArray(rIa.blocos) && rIa.blocos.length === 3 &&
    rIa.blocos.map(b => b.k).join(',') === 'summary,situationsAndThoughts,nextSessionThemes' &&
    ULTIMA_CHAMADA_IA &&
    /texto:\s*""/.test(ULTIMA_CHAMADA_IA.instrucao) &&
    /nextSessionThemes/.test(ULTIMA_CHAMADA_IA.instrucao) &&
    /PROIBIDO preencher com frases burocr/.test(ULTIMA_CHAMADA_IA.instrucao),
    { rIa, instr: ULTIMA_CHAMADA_IA && ULTIMA_CHAMADA_IA.instrucao.slice(-360) });
});

console.log('D. Hotfix 21.7.3.1 — nextSteps alinhado a Regra 6 (1c1-v4) e fallback legado _iaLerTextoSessao_');
tenta('D', () => {
  const papelNext = S("_iaPapelBlocoNota_('nextSteps', 'Tarefa de casa')");
  ok('D1 IA_VERSAO_PROMPT >= 1c1-v4 (1c1-v5) e nextSteps pede string vazia sem frase burocratica',
    /^(21\.7\.([3-9]|\d{2})|21\.([89]|\d{2})\.\d+)(\.\d+)?$/.test(S('VERSAO_PACOTE')) &&
    /^1c1-v([4-9]|\d{2,})$/.test(S('IA_VERSAO_PROMPT')) &&
    /retorne string vazia \(""\)/.test(papelNext) &&
    !/declare em 1 frase objetiva/i.test(papelNext),
    { papelNext });

  const SES2 = uuid();
  prof('profSalvarSessao', { periodo: PER, dados: { id: SES2, sigla: PAC, data: '2026-12-18', hora: '14:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
  const mdLegado = [
    '## Transcrição',
    '### 00:00:05',
    '**João Silva:** Comecei a semana bem cansado e ansioso.',
    '**Psi. Vinícius Cardim:** Vamos olhar juntos o que mais pesou nessa semana.'
  ].join('\n');
  av(`(function () {
    var pasta = _envioPasta_('PROF_NP', '${PAC}');
    var arq = pasta.createFile('Transcrição do Meet (18/12/2026).txt', ${JSON.stringify(mdLegado)}, MimeType.PLAIN_TEXT);
    var abaE = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageGravar_(abaE, COLUNAS_ENVIOS_SESSAO, 0, {
      id: 'en-legado-21731', sigla: '${PAC}', sessao_id: '${SES2}', tipo: 'txt', nome: 'Transcrição do Meet (18/12/2026).txt',
      mime: 'text/plain', tamanho: String(${mdLegado.length}), arquivo_id: arq.getId(), estado: 'texto',
      consentimento_de: '', enviado_em: '2026-12-18 14:55', removido_em: '', texto_id: ''
    });
  })()`);
  const lido = av(`_iaLerTextoSessao_(ctrl, '${PAC}', '${SES2}', '', 'Vinicius Marinacci Cardim')`);
  ok('D2 _iaLerTextoSessao_ fallback legado passa nomeProf e resolve nomePac sem inverter falantes',
    lido && lido.ok &&
    /Paciente:\s*Comecei a semana/.test(lido.texto) &&
    /Profissional:\s*Vamos olhar juntos/.test(lido.texto),
    { lido });
});

console.log('\nResultado: ' + passou + ' ok, ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
