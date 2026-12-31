/* Pacote 21.7.4 (OS-2) — Contratos de backend:
   1. Baseline: VERSAO_PACOTE === '21.7.4', IA_VERSAO_PROMPT === '1c1-v5', IA_MODELO_PADRAO, IA_MODELO_CLINICO === 'gemini-4-hydrogen', 143 acoes, 12 abas
   2. OBS-31: genero ('M'|'F'|'N'|'') no cadastro/edicao/leitura e _iaTratamentoPaciente_ sem nome proprio (LGPD)
   3. D3: _iaModeloClinicoAtivo_ (override + bloqueio de modelo descontinuado), thinkingConfig MINIMAL so em flash-lite, fallback 404/410 em _iaChamarGemini_ e _iaEnviarBatchGemini_
   4. ERR-17/OBS-20A/OBS-30A/VAC-003: _iaMedidasObjetivasSessao_ com janela por timestamp (mesmo dia + borda UTC->BRT), Automonitoramento e alerta_risco_flag
   5. ERR-14/OBS-26: <mark class="prt-mark-risco|prt-mark-atencao"> estrito em _limparRicoHtml_ e _iaTextoParaNotasHtml_ + instrucoes IA
   6. ERR-16/OBS-24/OBS-28: profAnalisarGasIa (dd/MM/yyyy, +, t_inicial != 1a aval, divergencias, empates invertidos, zero "o(a) paciente", zero jargao)
   7. OBS-32/KEEP-11: lerMinhasMetas expoe objetivos/problemas e mantem observacao_prof, analise_json e T-Score blindados
   Uso: node scripts/testes/backend_21_7_4.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-19T18:00:00-03:00').getTime();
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
    const fid = 'drv2174-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

const IA = { calls: [], failCodes: [] };
global.UrlFetchApp = {
  fetch: (url, o) => {
    const u = String(url || '');
    const corpo = o && o.payload ? JSON.parse(o.payload) : {};
    const inst = (corpo.systemInstruction && corpo.systemInstruction.parts && corpo.systemInstruction.parts[0] && corpo.systemInstruction.parts[0].text) ||
      (corpo.batch && corpo.batch.input_config && corpo.batch.input_config.requests.requests[0].request.systemInstruction.parts[0].text) || '';
    const usrTxt = (corpo.contents && corpo.contents[0] && corpo.contents[0].parts && corpo.contents[0].parts[0] && corpo.contents[0].parts[0].text) ||
      (corpo.batch && corpo.batch.input_config && corpo.batch.input_config.requests.requests[0].request.contents[0].parts[0].text) || '{}';
    let usr = {};
    try { usr = JSON.parse(usrTxt); } catch (e) { usr = {}; }
    const genCfg = corpo.generationConfig || (corpo.batch && corpo.batch.input_config.requests.requests[0].request.generationConfig) || {};
    IA.calls.push({ url: u, inst, usr, genCfg });

    if (IA.failCodes.length) {
      const code = IA.failCodes.shift();
      return { getResponseCode: () => code, getContentText: () => JSON.stringify({ error: { code, message: 'mock' } }) };
    }
    if (/:batchGenerateContent$/.test(u)) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: 'batches/b2174-' + IA.calls.length }) };
    }
    let outObj = {};
    if (usr.modelBlocks) {
      outObj = { blocos: usr.modelBlocks.map(b => ({ k: b.k, texto: b.k === 'summary' ? '**Sessão:** <mark class="prt-mark-atencao">cutucar unhas</mark>.' : '' })) };
    } else if (usr.objectiveMeasures) {
      outObj = {
        registro: 'Atendimento realizado.',
        demanda: 'Regulação emocional.',
        evolucao: 'Evolução observada.',
        procedimentos: ['Revisão de segurança'],
        encaminhamentos: ['Manter automonitoramento']
      };
    } else if (usr.metricas_autoritativas) {
      outObj = {
        sintese_geral: 'Síntese clínica.',
        analise_por_meta: [{ ordem: 1, titulo: 'Meta 1', analise: 'Oscilação.' }],
        tendencias_padroes: 'Inversão de perfis.',
        recomendacoes_clinicas: [{ titulo: 'Ativação', intervencao: 'Planejar passos graduais.', nivel_evidencia: 'A' }]
      };
    } else if (usr.modelo_solicitado) {
      outObj = {
        titulo: 'Mapa da sessão',
        foco_terapeutico: 'Organização de limites',
        orientacao_paciente: 'Observe os gatilhos.',
        blocos: [{ id: 'b1', categoria: 'narrativa', titulo: 'Eixo', conteudo: 'Conteúdo.' }],
        arestas: []
      };
    } else {
      outObj = { ok: true };
    }
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(outObj) }] } }] }) };
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, cab: cab, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, planilhaDe: planilhaDe, ind: ind, PROPS: PROPS, uuid: uuid })');
const S = expr => av(expr);
let falhas = 0;
let okCount = 0;
const ok = (nome, cond, info) => {
  if (cond) { okCount++; console.log('  OK  ' + nome); }
  else { falhas++; console.log('  FALHA ' + nome + (info !== undefined ? ' -> ' + JSON.stringify(info).slice(0, 400) : '')); }
};
const tenta = (nome, fn) => { try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + nome + ' (excecao) -> ' + (e && e.stack || e)); } };
const uuid = () => 'id-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

h.PROPS.GEMINI_API_KEY = 'chave-gemini-teste-2174';
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokPac = sig => h.cracha('paciente', sig, 'PROF_NP', av(`String(celula(abaPac, linhaDe(abaPac, 'sigla', '${sig}'), 'senha_hash') || '')`));
const prof = (acao, extras) => { h.memo(); return h.post(Object.assign({ acao, token: tokProf() }, extras || {})); };
const pac = (sig, acao, extras) => { h.memo(); return h.post(Object.assign({ acao, token: tokPac(sig) }, extras || {})); };

const P1 = h.novoPaciente('Maria Clara Teste', 'p1@exemplo.test');
h.memo(); h.aceite(P1, 'PROF_NP'); h.memo();

console.log('A. Baseline Pacote 21.7.4 / D3');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('A1 VERSAO_PACOTE >= 21.7.4, IA_VERSAO_PROMPT >= 1c1-v5, IA_MODELO_CLINICO = gemini-4-hydrogen, 146 acoes e 12 abas',
    /^(21\.7\.([4-9]|\d{2})|21\.([89]|\d{2})\.\d+)(\.\d+)?$/.test(S('VERSAO_PACOTE')) &&
    /^1c1-v([5-9]|\d{2,})$/.test(S('IA_VERSAO_PROMPT')) &&
    S('IA_MODELO_PADRAO') === 'gemini-3.5-flash-lite' &&
    S('IA_MODELO_CLINICO') === 'gemini-4-hydrogen' &&
    (src.match(/\n      case '/g) || []).length === 153 &&
    S('_loteProntuario_()').length === 12);
});

console.log('B. OBS-31 — genero e _iaTratamentoPaciente_');
tenta('B', () => {
  ok('B1 _iaTratamentoPaciente_ mapeia M/F/N/vazio corretamente',
    S("_iaTratamentoPaciente_('M')") === 'o paciente' &&
    S("_iaTratamentoPaciente_('F')") === 'a paciente' &&
    S("_iaTratamentoPaciente_('N')") === 'a pessoa atendida' &&
    S("_iaTratamentoPaciente_('')") === 'a pessoa atendida');

  const recInv = prof('profEditarPaciente', { siglaPaciente: P1, id_envio: uuid(), dados: { nome: 'Maria Clara Teste', email: 'p1@exemplo.test', telefone: '11999990001', genero: 'X' } });
  ok('B2 profEditarPaciente rejeita genero invalido', recInv.ok === false);

  const edF = prof('profEditarPaciente', { siglaPaciente: P1, id_envio: uuid(), dados: { nome: 'Maria Clara Teste', email: 'p1@exemplo.test', telefone: '11999990001', genero: 'F' } });
  const lidoEd = prof('profEditarPaciente', { siglaPaciente: P1 });
  const lidoPac = prof('profLerDadosPaciente', { siglaPaciente: P1 });
  const lista = prof('profListarPacientes', {});
  const itemP1 = (lista.pacientes || []).filter(p => p.sigla === P1)[0];
  ok('B3 genero gravado aditivamente e retornado em editar, lerDados e listarPacientes',
    edF.ok === true && edF.cadastro.genero === 'F' &&
    lidoEd.cadastro.genero === 'F' &&
    lidoPac.genero_cadastro === 'F' &&
    itemP1 && itemP1.genero === 'F', { edF, lidoPac: lidoPac.genero_cadastro, itemP1 });

  const edN = prof('profEditarPaciente', { siglaPaciente: P1, id_envio: uuid(), dados: { nome: 'Maria Clara Teste', email: 'p1@exemplo.test', telefone: '11999990001', genero: 'N' } });
  ok('B4 genero aceita N e atualiza corretamente', edN.ok === true && edN.cadastro.genero === 'N');
});

console.log('C. D3 — override, thinkingConfig e fallback 404/410');
tenta('C', () => {
  delete h.PROPS.IA_MODELO_CLINICO_OVERRIDE;
  ok('C1 _iaModeloClinicoAtivo_ usa gemini-4-hydrogen por padrao', S('_iaModeloClinicoAtivo_()') === 'gemini-4-hydrogen');
  h.PROPS.IA_MODELO_CLINICO_OVERRIDE = 'gemini-2.5-flash';
  ok('C2 bloqueia override gemini-2.5-flash (descontinuado)', S('_iaModeloClinicoAtivo_()') === 'gemini-4-hydrogen');
  h.PROPS.IA_MODELO_CLINICO_OVERRIDE = 'models/gemini-2.5-flash-001';
  ok('C2b bloqueia override models/gemini-2.5-flash-001', S('_iaModeloClinicoAtivo_()') === 'gemini-4-hydrogen');
  h.PROPS.IA_MODELO_CLINICO_OVERRIDE = 'invalido/../modelo com espaco';
  ok('C2c bloqueia override fora do padrao ^gemini-[a-z0-9.-]+$', S('_iaModeloClinicoAtivo_()') === 'gemini-4-hydrogen');
  h.PROPS.IA_MODELO_CLINICO_OVERRIDE = 'models/gemini-3.8-flash';
  ok('C3 aceita override GA valido (normalizando prefixo models/)', S('_iaModeloClinicoAtivo_()') === 'gemini-3.8-flash');
  delete h.PROPS.IA_MODELO_CLINICO_OVERRIDE;

  const bodyLite = av("_iaMontarCorpoGemini_('inst', {a:1}, {type:'object'}, 'gemini-3.5-flash-lite')");
  const bodyHyd = av("_iaMontarCorpoGemini_('inst', {a:1}, {type:'object'}, 'gemini-4-hydrogen')");
  const bodyPrev = av("_iaMontarCorpoGemini_('inst', {a:1}, {type:'object'}, 'gemini-3-flash-preview')");
  ok('C4 thinkingConfig MINIMAL aplicado SO quando modelo contem flash-lite',
    bodyLite.generationConfig.thinkingConfig && bodyLite.generationConfig.thinkingConfig.thinkingLevel === 'MINIMAL' &&
    bodyHyd.generationConfig.thinkingConfig === undefined &&
    bodyPrev.generationConfig.thinkingConfig === undefined,
    { lite: bodyLite.generationConfig, hyd: bodyHyd.generationConfig, prev: bodyPrev.generationConfig });

  IA.calls.length = 0; IA.failCodes = [404];
  const r404 = av("_iaChamarGemini_('inst', {a:1}, {type:'object'}, 'gemini-4-hydrogen')");
  ok('C5 fallback 404 em _iaChamarGemini_ cai para IA_MODELO_PADRAO com MINIMAL',
    r404.ok === true && r404.modelo_usado === 'gemini-3.5-flash-lite' &&
    IA.calls.length === 2 &&
    IA.calls[0].url.indexOf('gemini-4-hydrogen:generateContent') !== -1 &&
    IA.calls[0].genCfg.thinkingConfig === undefined &&
    IA.calls[1].url.indexOf('gemini-3.5-flash-lite:generateContent') !== -1 &&
    IA.calls[1].genCfg.thinkingConfig && IA.calls[1].genCfg.thinkingConfig.thinkingLevel === 'MINIMAL', IA.calls);

  IA.calls.length = 0; IA.failCodes = [410];
  const r410 = av("_iaEnviarBatchGemini_('evo', 'j1', 'inst', {a:1}, {type:'object'}, 'gemini-4-hydrogen')");
  ok('C6 fallback 410 em _iaEnviarBatchGemini_ cai para IA_MODELO_PADRAO',
    r410.ok === true && r410.modelo_usado === 'gemini-3.5-flash-lite' &&
    IA.calls.length === 2 &&
    IA.calls[1].url.indexOf('gemini-3.5-flash-lite:batchGenerateContent') !== -1 &&
    IA.calls[1].genCfg.thinkingConfig && IA.calls[1].genCfg.thinkingConfig.thinkingLevel === 'MINIMAL');
});

console.log('D. ERR-17/OBS-20A/OBS-30A/VAC-003 — Janela temporal, Automonitoramento e alerta_risco_flag');
tenta('D', () => {
  // Atualiza genero para M para verificar concordancia nas sinteses
  prof('profEditarPaciente', { siglaPaciente: P1, id_envio: uuid(), dados: { nome: 'Maria Clara Teste', email: 'p1@exemplo.test', telefone: '11999990001', genero: 'M' } });

  const PER = { de: '2026-12-01', ate: '2026-12-31' };
  const S1 = uuid(), S2 = uuid();
  prof('profSalvarSessao', { periodo: PER, dados: { id: S1, sigla: P1, data: '2026-12-18', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: S2, sigla: P1, data: '2026-12-18', hora: '23:00', duracao_min: 50, modalidade: 'online', valor: '250', notas: '', avisos: [] } });

  av(`(function () {
    var abaS = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true);
    _ageLer_(abaS).forEach(function (x) {
      if (x.id === '${S1}' || x.id === '${S2}') _ageGravar_(abaS, COLUNAS_SESSOES, x.__linha, { estado: 'realizada' });
    });
    var pl = planilhaDe('${P1}');
    var abaA = pl.getSheetByName(ABA_AUTOMONITORAMENTO);
    var cabA = abaA.getRange(1, 1, 1, abaA.getLastColumn()).getValues()[0];
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-18T12:00:00Z', data_registro: '2026-12-18', hora_registro: '09:00',
      humor_nivel: '4', neg_preenchido: 'nao', pos_preenchido: 'sim', pos_sit_o_que: 'Antes da S1'
    });
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-18T14:35:00Z', data_registro: '2026-12-18', hora_registro: '11:35',
      humor_nivel: '2', neg_preenchido: 'sim', pos_preenchido: 'nao',
      neg_sit_tipo_desempenho: 'Prazo apertado no projeto',
      neg_emo_ansiedade: 'Ansioso(a):4',
      neg_pens_sobre_mim: 'Não dou conta:5',
      neg_comp_evitacao: 'Adiei a entrega'
    });
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-18T17:00:00Z', data_registro: '2026-12-18', hora_registro: '14:00',
      humor_nivel: '2', neg_preenchido: 'sim', pos_preenchido: 'nao',
      neg_sit_o_que: 'Reunião tensa', neg_emo_ansiedade: '4', neg_pens_o_que: 'Vou falhar', neg_comp_o_que: 'Evitei responder', neg_comp_evitacao: 'sim'
    });
    _anexarPorCabecalho_(abaA, cabA, {
      timestamp: '2026-12-19T01:30:00Z', data_registro: '2026-12-18', hora_registro: '22:30',
      humor_nivel: '4', neg_preenchido: 'nao', pos_preenchido: 'sim',
      pos_sit_o_que: 'Caminhada noturna', pos_emo_calma: '4', pos_pens_o_que: 'Consegui pausar', pos_comp_o_que: 'Respirei fundo', pos_comp_autocuidado: 'sim'
    });
    var abaE = pl.getSheetByName(ABA_ESCALAS);
    var cabE = abaE.getRange(1, 1, 1, abaE.getLastColumn()).getValues()[0];
    _anexarPorCabecalho_(abaE, cabE, {
      timestamp: '2026-12-19T01:30:00Z', data_aplicacao: '2026-12-18', instrumento: 'PHQ-9',
      escore_total: '15', faixa: 'Moderadamente grave',
      alerta_risco_flag: 'SIM', alerta_risco_item: 'PHQ9_item9', alerta_risco_valor: '2'
    });
    var pasta = _envioPasta_('PROF_NP', '${P1}');
    var arq = pasta.createFile('s2.txt', 'Paciente: cutuquei as unhas até sangrar no meio da semana.', MimeType.PLAIN_TEXT);
    var abaEnv = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageGravar_(abaEnv, COLUNAS_ENVIOS_SESSAO, 0, {
      id: 'en-2174-s2', sigla: '${P1}', sessao_id: '${S2}', tipo: 'txt', nome: 's2.txt', mime: 'text/plain', tamanho: '55',
      arquivo_id: arq.getId(), estado: 'texto', consentimento_de: '', enviado_em: '2026-12-18 23:55', removido_em: '', texto_id: ''
    });
    var abaN = _ageAba_(ctrl, ABA_NOTAS_SESSAO, COLUNAS_NOTAS_SESSAO, true);
    _ageGravar_(abaN, COLUNAS_NOTAS_SESSAO, 0, {
      id: 'nt-2174-s2', sigla: '${P1}', sessao_id: '${S2}', substitui: '', modelo: 'TCC',
      blocos: JSON.stringify([
        { k: 'summary', t: 'Síntese', h: '<p>SEGREDO_PRIVADO_NUNCA_ENVIAR</p>', p: true },
        { k: 'interventions', t: 'Intervenções', h: '<p>Questionamento socrático.</p>', p: false }
      ]),
      salvo_em: '2026-12-18 23:58', salvo_por: 'PROF_NP'
    });
  })()`);

  const medS1 = av(`_iaMedidasObjetivasSessao_({ controle: ctrl, paciente: buscarPaciente('${P1}') }, '${P1}', { id: '${S1}', data: '2026-12-18', hora_inicio: '10:00', duracao_min: 50 })`);
  const med = av(`_iaMedidasObjetivasSessao_({ controle: ctrl, paciente: buscarPaciente('${P1}') }, '${P1}', { id: '${S2}', data: '2026-12-18', hora_inicio: '23:00', duracao_min: 50 })`);
  ok('D1 janela timestamp exata (fim S1 11:20 com +30min margem -> fim S2 00:20, sem sobreposicao) + borda UTC->BRT (01:30Z -> 18/12/2026 22:30) + subitens reais 45 grupos',
    medS1.automonitoramento.total_registros === 1 &&
    medS1.automonitoramento.agradaveis[0].situacao === 'Antes da S1' &&
    med.automonitoramento.total_registros === 3 &&
    med.automonitoramento.humor_medio === 2.7 &&
    med.automonitoramento.desagradaveis.length === 2 &&
    med.automonitoramento.desagradaveis[0].situacao.indexOf('Prazo apertado') !== -1 &&
    med.automonitoramento.desagradaveis[0].pensamento_chave.indexOf('Não dou conta:5') !== -1 &&
    med.automonitoramento.desagradaveis[0].comportamento.indexOf('Adiei a entrega') !== -1 &&
    med.automonitoramento.desagradaveis[1].situacao === 'Reunião tensa' &&
    med.automonitoramento.agradaveis.length === 1 &&
    med.automonitoramento.agradaveis[0].data === '18/12/2026' &&
    med.automonitoramento.agradaveis[0].hora === '22:30' &&
    med.alerta_risco_flag === true &&
    med.escalas.length === 1 && med.escalas[0].data === '18/12/2026' && med.escalas[0].alerta_risco_flag === true, { medS1, med });

  IA.calls.length = 0;
  const rEvo = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: S2, id_envio: uuid(), tipo: 'Acompanhamento', forcar: true } });
  const cEvo = IA.calls[0];
  ok('D2 profGerarEvolucaoIA usa gemini-4-hydrogen, injeta automonitoramento/tratamento_gramatical, orienta seguranca para alerta_risco e exclui bloco Privada',
    rEvo.ok === true && cEvo &&
    cEvo.url.indexOf('gemini-4-hydrogen:generateContent') !== -1 &&
    cEvo.usr.tratamento_gramatical === 'o paciente' &&
    cEvo.usr.automonitoramento && cEvo.usr.automonitoramento.total_registros === 3 &&
    cEvo.usr.objectiveMeasures && cEvo.usr.objectiveMeasures.alerta_risco_flag === true &&
    JSON.stringify(cEvo.usr).indexOf('SEGREDO_PRIVADO_NUNCA_ENVIAR') === -1 &&
    JSON.stringify(cEvo.usr).indexOf('Maria Clara Teste') === -1 &&
    /verifica[cç][aã]o.*seguran[cç]a/i.test(cEvo.inst) &&
    /revis[aã]o direta.*profissional/i.test(cEvo.inst) &&
    !/\bconsulta(s)?\b/i.test(cEvo.inst), { inst: cEvo && cEvo.inst });

  IA.calls.length = 0;
  const rQdr = prof('profGerarQuadroIa', { siglaPaciente: P1, dados: { sessao_id: S2, id_envio: uuid(), modelo: 'mapa_clinico', modo: 'agora' } });
  const cQdr = IA.calls[0];
  ok('D3 profGerarQuadroIa usa gemini-4-hydrogen, injeta tratamento_gramatical + automonitoramento e exclui Privada e nome',
    rQdr.ok === true && cQdr &&
    cQdr.url.indexOf('gemini-4-hydrogen:generateContent') !== -1 &&
    cQdr.usr.tratamento_gramatical === 'o paciente' &&
    cQdr.usr.automonitoramento && cQdr.usr.automonitoramento.total_registros === 3 &&
    JSON.stringify(cQdr.usr).indexOf('SEGREDO_PRIVADO_NUNCA_ENVIAR') === -1 &&
    JSON.stringify(cQdr.usr).indexOf('Maria Clara Teste') === -1, { rQdr, cQdr: cQdr && { url: cQdr.url, usr: cQdr.usr } });
});

console.log('E. ERR-14/OBS-26 — <mark> 2 niveis e profGerarNotasIA');
tenta('E', () => {
  const m1 = av(`_notasHtml_('<p><mark class="prt-mark-risco">ideação</mark> e <mark class="prt-mark-atencao">BFRB</mark> e <mark class="evil">x</mark> e <mark class="prt-mark-risco extra" onclick="alert(1)">y</mark></p>')`);
  const mUnwrap = av(`_notasHtml_('<p><mark class="evil">normal</mark> e <mark style="background:red">colado</mark></p>')`);
  const m2 = av(`_evoHtml_('<p><mark class="prt-mark-risco">risco</mark> limpo</p>')`);
  const m3 = av(`_iaTextoParaNotasHtml_('- **Alerta:** <mark class="prt-mark-atencao">cutucar unhas</mark> <script>alert(1)</script> <mark class="outra">abc</mark>')`);
  const m4 = av(`_iaTextoParaNotasHtml_('<mark class="prt-mark-risco">sem fechar')`);
  const m5 = av(`_iaTextoParaNotasHtml_('**<mark class="prt-mark-atencao">negrito externo</mark>** e **<mark class="prt-mark-risco">cruzado**</mark>')`);
  ok('E1 _notasHtml_ aceita SO prt-mark-risco e prt-mark-atencao (desembrulhando atributos desconhecidos sem </mark> orfao); _evoHtml_ remove mark; _iaTextoParaNotasHtml_ sanitiza e balanceia sem cruzar tags',
    m1 === '<p><mark class="prt-mark-risco">ideação</mark> e <mark class="prt-mark-atencao">BFRB</mark> e x e y</p>' &&
    mUnwrap.indexOf('<mark') === -1 && mUnwrap.indexOf('</mark>') === -1 && mUnwrap.indexOf('normal') !== -1 && mUnwrap.indexOf('colado') !== -1 &&
    m2.indexOf('<mark') === -1 &&
    m3.indexOf('<mark class="prt-mark-atencao">cutucar unhas</mark>') !== -1 &&
    m3.indexOf('<script') === -1 && m3.indexOf('<mark class="outra"') === -1 &&
    m4 === '<p><mark class="prt-mark-risco">sem fechar</mark></p>' &&
    m5.indexOf('<mark class="prt-mark-atencao"><b>negrito externo</b></mark>') !== -1 &&
    m5.indexOf('<b><mark') === -1, { m1, mUnwrap, m2, m3, m4, m5 });

  IA.calls.length = 0;
  const sessaoId = av(`_ageLer_(_ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, false)).filter(function(x){return x.hora_inicio==='23:00';})[0].id`);
  const rN = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: sessaoId, modelo: 'TCC', id_envio: uuid(), forcar: true, blocos: [{ k: 'summary', t: 'Síntese', h: '', p: false }] } });
  const cN = IA.calls[0];
  ok('E2 profGerarNotasIA usa gemini-4-hydrogen, tratamento_gramatical sem nome, orienta <mark> 2 niveis e devolve mark preservado',
    rN.ok === true && cN &&
    cN.url.indexOf('gemini-4-hydrogen:generateContent') !== -1 &&
    cN.usr.tratamento_gramatical === 'o paciente' &&
    JSON.stringify(cN.usr).indexOf('Maria Clara Teste') === -1 &&
    cN.inst.indexOf('prt-mark-risco') !== -1 &&
    cN.inst.indexOf('prt-mark-atencao') !== -1 &&
    !/\bconsulta(s)?\b/i.test(cN.inst) &&
    rN.blocos[0].h.indexOf('<mark class="prt-mark-atencao">cutucar unhas</mark>') !== -1, rN);
});

console.log('F. ERR-16/OBS-24/OBS-28/OBS-32 — Hardening profAnalisarGasIa e lerMinhasMetas');
tenta('F', () => {
  const criar = prof('profSalvarPlanoGas', {
    siglaPaciente: P1,
    dados: {
      id: 'pl2174test001',
      titulo: 'Plano Teste OS-2',
      data_inicio: '2026-11-20',
      data_alvo: '2026-11-20',
      objetivos: 'OBJETIVOS COLABORATIVOS VISIVEIS',
      problemas: 'PROBLEMAS COLABORATIVOS VISIVEIS',
      metas: [
        { id: 'm1', titulo: 'Meta 1', nivel_inicial: -2, n_m2: '0x', n_m1: '1x', n_0: '2x', n_p1: '3x', n_p2: '4x' },
        { id: 'm2', titulo: 'Meta 2', nivel_inicial: -1, n_m2: '0m', n_m1: '10m', n_0: '20m', n_p1: '30m', n_p2: '40m' }
      ]
    }
  });
  ok('F1 plano GAS criado', criar.ok === true);

  // Aval 1: divergencia de base na M2 (-1 no plano vs -2 na 1a aval) -> t_inicial != 1a aval
  prof('profRegistrarRespostaGas', {
    siglaPaciente: P1,
    dados: { id: 'rg2174av0001', plano_id: 'pl2174test001', data: '2026-11-20', observacao_prof: 'OBS_PRIVADA_GAS', respostas: [{ meta_id: 'm1', nota: -2 }, { meta_id: 'm2', nota: -2 }] }
  });
  // Aval 2: M1=+1, M2=-1 (soma=0 -> T=50)
  prof('profRegistrarRespostaGas', {
    siglaPaciente: P1,
    dados: { id: 'rg2174av0002', plano_id: 'pl2174test001', data: '2026-12-03', respostas: [{ meta_id: 'm1', nota: 1 }, { meta_id: 'm2', nota: -1 }] }
  });
  // Aval 3: empate T=50 com perfis invertidos (M1=-1, M2=+1 -> soma=0 -> T=50)
  prof('profRegistrarRespostaGas', {
    siglaPaciente: P1,
    dados: { id: 'rg2174av0003', plano_id: 'pl2174test001', data: '2026-12-11', respostas: [{ meta_id: 'm1', nota: -1 }, { meta_id: 'm2', nota: 1 }] }
  });

  IA.calls.length = 0;
  const rGas = prof('profAnalisarGasIa', { siglaPaciente: P1, dados: { plano_id: 'pl2174test001', id_envio: uuid(), modo: 'agora' } });
  const cGas = IA.calls[0];
  const u = cGas ? cGas.usr : {};
  ok('F2 profAnalisarGasIa usa gemini-4-hydrogen, datas dd/MM/yyyy, sinal +, alertas de divergencia e empate invertido, zero o(a) paciente',
    rGas.ok === true &&
    cGas.url.indexOf('gemini-4-hydrogen:generateContent') !== -1 &&
    u.tratamento_gramatical === 'o paciente' &&
    u.plano.data_inicio === '20/11/2026' &&
    u.serie_temporal[1].data === '03/12/2026' &&
    u.serie_temporal[1].metas_no_envio[0].nota_texto === '+1' &&
    u.metricas_autoritativas.t_inicial_diferente_da_primeira_avaliacao === true &&
    u.alertas_analise.divergencias_linha_de_base.length === 1 &&
    u.alertas_analise.empates_t_score_com_perfis_invertidos.length === 1 &&
    cGas.inst.indexOf('o(a) paciente') === -1 &&
    cGas.inst.indexOf('manutenção da última nota conhecida') !== -1 &&
    !/\bconsulta(s)?\b/i.test(cGas.inst), { u, inst: cGas && cGas.inst });

  const mp = pac(P1, 'lerMinhasMetas', {});
  const mpJson = JSON.stringify(mp);
  ok('F3 lerMinhasMetas expoe objetivos/problemas e oculta observacao_prof, analise_json e T-Score',
    mp.ok === true &&
    mp.planos[0].objetivos === 'OBJETIVOS COLABORATIVOS VISIVEIS' &&
    mp.planos[0].problemas === 'PROBLEMAS COLABORATIVOS VISIVEIS' &&
    mpJson.indexOf('OBS_PRIVADA_GAS') === -1 &&
    mpJson.indexOf('analise') === -1 &&
    mpJson.indexOf('t_score') === -1 &&
    mpJson.indexOf('t_inicial') === -1, mp);
});

console.log('\nTotal: ' + okCount + ' ok, ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
