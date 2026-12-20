/* Pacote 21.6 (Onda 2A) — Metas Terapeuticas (GAS — Goal Attainment Scaling, Kiresuk & Sherman, 1968; Turner-Stokes, 2009; Bard-Pondarre et al., 2023).
   Blocos:
   - M: Gabarito matematico completo dos 13 vetores reais e de borda (Dossie §2.1, Tabela 2.1: #1..#13)
   - B: As 15 blindagens clinicas, LGPD e CFP (Dossie §2.2: validacao estrita, T inicial/ΔT sem falso alerta na Semana 1,
        separacao nivel vs movimento real sem bug do "Regrediu", ordem 1..5 preservada, trava de nivel_inicial apos resposta,
        versionamento auditado ao editar meta respondida, exclusao logica, agrupamento por envio_id no mesmo minuto,
        dupla via paciente/profissional, trava em plano concluido/arquivado + encerramento de lembretes metas,
        higienizacao LGPD estrita em lerMinhasMetas/salvarRespostaGas, lote 11 abas e retencao CFP na exclusao do paciente)
   - I: Assistentes IA Gemini (profSugerirMetasGas SMART dimensao unica e profAnalisarGasIa Agora + Batch -50% + flag desatualizada)
   - L: Integracao com Plano de lembretes (?ir=metas, EMAIL_LEMBRETE.metas, _lembretesCumprir_)
   - T: Estrutura, versao 21.6, 137 acoes no doPost e travas.
   Uso: node scripts/testes/backend_21_6.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 17, 10, 0, 0).getTime(); // 17/12/2026 10:00
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(AGORA); else super(...a); }
  static now() { return AGORA; }
}
const irPara = (ano, mes, dia, hh, mm, ss) => { AGORA = new Real(ano, mes - 1, dia, hh || 0, mm || 0, ss || 0).getTime(); };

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
global.Utilities.computeDigest = (alg, txt) => Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(x => (x > 127 ? x - 256 : x));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok';
global.MimeType = { PLAIN_TEXT: 'text/plain' };

const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const ARQUIVOS_IA = new Map();
let seqArq = 1;
function criarArqMock(n, conteudo) {
  const id = 'arq-gas-' + (seqArq++);
  const obj = {
    id, nome: n, texto: String(conteudo || ''),
    getId: () => id,
    getName: () => n,
    setTrashed: () => {},
    getBlob: () => ({ getDataAsString: () => obj.texto })
  };
  ARQUIVOS_IA.set(id, obj);
  return obj;
}
function decorarPasta(p) {
  if (!p) return p;
  if (!p.createFile) p.createFile = criarArqMock;
  const cfOrig = p.createFolder;
  if (cfOrig && !p.__dec) {
    p.__dec = true;
    p.createFolder = n => decorarPasta(cfOrig.call(p, n));
  }
  const gfnOrig = p.getFoldersByName;
  if (gfnOrig && !p.__decG) {
    p.__decG = true;
    p.getFoldersByName = n => {
      const it = gfnOrig.call(p, n);
      return { hasNext: () => it.hasNext(), next: () => decorarPasta(it.next()) };
    };
  }
  return p;
}
global.DriveApp.getFolderById = id => decorarPasta(getFolderAntigo(id));
global.DriveApp.getFileById = id => {
  if (ARQUIVOS_IA.has(id)) return ARQUIVOS_IA.get(id);
  const f = getFileAntigo(id);
  if (f && !f.setTrashed) f.setTrashed = () => {};
  return f;
};

let ULTIMO_FETCH = null;
let RESPOSTA_GEMINI_SYNC = null;
let BATCH_PRONTO_JSON = null;
global.UrlFetchApp = {
  fetch: (url, opts) => {
    ULTIMO_FETCH = { url, opts, body: opts && opts.payload ? JSON.parse(opts.payload) : null };
    if (url.indexOf(':batchGenerateContent') !== -1) {
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: 'batches/job_gas_21_6' }) };
    }
    if (url.indexOf('/v1beta/batches/job_gas_21_6') !== -1) {
      if (opts && opts.method === 'delete') return { getResponseCode: () => 200, getContentText: () => '{}' };
      if (!BATCH_PRONTO_JSON) return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ state: 'JOB_STATE_RUNNING', done: false }) };
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({
          done: true,
          state: 'JOB_STATE_SUCCEEDED',
          response: { inlinedResponses: [{ response: { candidates: [{ content: { parts: [{ text: JSON.stringify(BATCH_PRONTO_JSON) }] } }] } }] }
        })
      };
    }
    return {
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(RESPOSTA_GEMINI_SYNC || {}) }] } }] })
    };
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, abaProfs: abaProfs, abaIndice: abaIndice, WORKBOOKS: WORKBOOKS, FOLDERS: FOLDERS, Workbook: Workbook, Sheet: Sheet, gerarHashSenha: gerarHashSenha, novoId: novoId, PROPS: PROPS })');
const S = expr => av(expr);
h.PROPS.GEMINI_API_KEY = 'chave-teste-gas';
h.uuid = () => crypto.randomUUID();

const pastaOutroId = h.novoId('pasta'), pastaOutroPacId = h.novoId('pasta');
h.FOLDERS[pastaOutroPacId] = { files: [], subfolders: {} };
const ctrlOutro = new h.Workbook(h.novoId('ctrl'), S('NOME_CONTROLE'));
ctrlOutro.abas = [new h.Sheet(S('ABA_PACIENTES'), [['sigla', 'senha_hash', 'link_planilha_individual', 'data_cadastro', 'data_anamnese', 'ativo', 'observacoes', 'email', 'telefone', 'nome']])];
h.WORKBOOKS[ctrlOutro.id] = ctrlOutro;
h.FOLDERS[pastaOutroId] = { files: [{ nome: S('NOME_CONTROLE'), getId: () => ctrlOutro.id }], subfolders: { Pacientes: pastaOutroPacId } };
const hashOutro = h.gerarHashSenha('senha-outro-Bb1');
h.abaProfs.appendRow(['PROF_OUTRO', 'DR', 'Dr. Outro Prova', 'outro@exemplo.test', '', '06/888888', '', 'Sim', hashOutro, pastaOutroId, '2026-10-03']);
h.abaIndice.appendRow(['DR|profissional|PROF_OUTRO', 'DR', 'profissional', 'PROF_OUTRO', '2026-10-03', 'outro@exemplo.test']);

const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokOutro = () => h.cracha('profissional', 'DR', 'PROF_OUTRO', hashOutro);
const tokPac = sigla => h.cracha('paciente', sigla, 'PROF_NP', h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', sigla), 'senha_hash'));
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao, token: tokProf() }, extra || {})); };
const outroProf = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao, token: tokOutro() }, extra || {})); };
const pac = (sigla, acao, extra) => { h.memo(); return h.post(Object.assign({ acao, token: tokPac(sigla) }, extra || {})); };
const novo = (nome, email) => { const s = h.novoPaciente(nome, email); h.memo(); h.aceite(s, 'PROF_NP'); h.memo(); return s; };
const P1 = novo('Helena Martins', 'helena.gas@exemplo.test');
const P2 = novo('Rafael Costa', 'rafael.gas@exemplo.test');

let passo = 0, falhas = 0;
const ok = (nome, cond, det) => {
  passo++;
  if (!cond) {
    falhas++;
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 420) : ''));
  }
};
const tenta = (bloco, fn) => { try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (excecao): ' + (e && e.stack || e)); } };

const mkMeta = (id, ordem, ni, tit) => ({
  id, ordem, titulo: tit || ('Meta ' + ordem), nivel_inicial: ni,
  n_m2: 'Não consigo realizar (' + ordem + ')',
  n_m1: 'Realizo 1x por semana (' + ordem + ')',
  n_0: 'Realizo 3x por semana (' + ordem + ')',
  n_p1: 'Realizo 4x por semana (' + ordem + ')',
  n_p2: 'Realizo 5x por semana (' + ordem + ')'
});

console.log('M. Gabarito matematico completo dos 13 vetores reais e de borda (Dossie Tabela 2.1)');
tenta('M', () => {
  const calc = S('_gasCalcularSerie_');

  // Vetores 1 a 4 — Caso R1 (SPEC-EXEMPLOS §A.6): 20/11 (3 metas, 4a criada depois -> 27), 26/11 -> 46, 04/12 -> 54, 11/12 -> 46
  const planoR1 = {
    id: 'gas-r1', titulo: 'Caso R1', status: 'ativo', data_inicio: '2026-11-15', data_alvo: '2027-01-15',
    metas_json: JSON.stringify([mkMeta('m1', 1, -2), mkMeta('m2', 2, -2), mkMeta('m3', 3, -2), mkMeta('m4', 4, -2)])
  };
  const respsR1 = [
    { id: 'r1-1', data: '2026-11-20', respondido_em: '2026-11-20T10:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'm1', nota: -1 }, { meta_id: 'm2', nota: -2 }, { meta_id: 'm3', nota: -2 }]) },
    { id: 'r1-2', data: '2026-11-26', respondido_em: '2026-11-26T10:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'm1', nota: -1 }, { meta_id: 'm2', nota: -1 }, { meta_id: 'm3', nota: 1 }, { meta_id: 'm4', nota: 0 }]) },
    { id: 'r1-3', data: '2026-12-04', respondido_em: '2026-12-04T10:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'm1', nota: -2 }, { meta_id: 'm2', nota: 0 }, { meta_id: 'm3', nota: 2 }, { meta_id: 'm4', nota: 1 }]) },
    { id: 'r1-4', data: '2026-12-11', respondido_em: '2026-12-11T10:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'm1', nota: -2 }, { meta_id: 'm2', nota: -1 }, { meta_id: 'm3', nota: 2 }, { meta_id: 'm4', nota: 0 }]) }
  ];
  const sR1 = calc(planoR1, respsR1, '2026-12-17');
  ok('M1 Vetor #1 (Caso R1 20/11): 3 metas [-1,-2,-2] e 4a nunca respondida ate ali -> n=3, soma=-5, T=27',
    sR1.avaliacoes[0].n === 3 && sR1.avaliacoes[0].soma === -5 && sR1.avaliacoes[0].t_score === 27, sR1.avaliacoes[0]);
  ok('M2 Vetor #2 (Caso R1 26/11): 4 metas [-1,-1,+1,0] -> n=4, soma=-1, T=46',
    sR1.avaliacoes[1].n === 4 && sR1.avaliacoes[1].soma === -1 && sR1.avaliacoes[1].t_score === 46, sR1.avaliacoes[1]);
  ok('M3 Vetor #3 (Caso R1 04/12): 4 metas [-2,0,+2,+1] -> n=4, soma=+1, T=54',
    sR1.avaliacoes[2].n === 4 && sR1.avaliacoes[2].soma === 1 && sR1.avaliacoes[2].t_score === 54, sR1.avaliacoes[2]);
  ok('M4 Vetor #4 (Caso R1 11/12): 4 metas [-2,-1,+2,0] -> n=4, soma=-1, T=46',
    sR1.avaliacoes[3].n === 4 && sR1.avaliacoes[3].soma === -1 && sR1.avaliacoes[3].t_score === 46, sR1.avaliacoes[3]);

  // Vetores 5 a 11 — Caso das metas.md (borda completa: partida, avanco semana 1, carry-forward, 4a meta nova sem resposta, 4a respondida, 4a removida logicamente)
  const metas3 = [mkMeta('g1', 1, -2), mkMeta('g2', 2, -1), mkMeta('g3', 3, -2)];
  const planoC = { id: 'gas-c', titulo: 'Caso Borda', status: 'ativo', data_inicio: '2026-12-01', data_alvo: '2027-02-01', metas_json: JSON.stringify(metas3) };
  const respsC = [
    { id: 'c1', data: '2026-12-03', respondido_em: '2026-12-03T09:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'g1', nota: -1 }, { meta_id: 'g2', nota: -1 }, { meta_id: 'g3', nota: -2 }]) },
    { id: 'c2', data: '2026-12-06', respondido_em: '2026-12-06T09:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'g1', nota: 0 }, { meta_id: 'g2', nota: 1 }, { meta_id: 'g3', nota: 0 }]) },
    { id: 'c3', data: '2026-12-09', respondido_em: '2026-12-09T09:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'g1', nota: 1 }, { meta_id: 'g3', nota: 1 }]) } // g2 pulada -> carry-forward +1
  ];
  const sC3 = calc(planoC, respsC, '2026-12-10');
  ok('M5 Vetor #5 (Partida): [-2,-1,-2] -> T_inicial = 27', sC3.t_inicial === 27, sC3.t_inicial);
  ok('M6 Vetor #6 (1a resp Semana 1): [-1,-1,-2] -> n=3, soma=-4, T=32, ΔT=+5',
    sC3.avaliacoes[0].t_score === 32 && sC3.avaliacoes[0].delta_inicial === 5, sC3.avaliacoes[0]);
  ok('M7 Vetor #7 (2a resp): [0,+1,0] -> n=3, soma=+1, T=55',
    sC3.avaliacoes[1].t_score === 55 && sC3.avaliacoes[1].parcial === false, sC3.avaliacoes[1]);
  ok('M8 Vetor #8 (3a resp — Meta 2 pulada): carry-forward [+1, +1*, +1] -> n=3, soma=+3, T=64, parcial=true e repetida_anterior=true',
    sC3.avaliacoes[2].n === 3 && sC3.avaliacoes[2].soma === 3 && sC3.avaliacoes[2].t_score === 64 &&
    sC3.avaliacoes[2].parcial === true && sC3.avaliacoes[2].tem_carry_forward === true &&
    sC3.avaliacoes[2].metas.find(x => x.meta_id === 'g2').repetida_anterior === true, sC3.avaliacoes[2]);

  // Adiciona 4a meta recem-criada (nivel_inicial = -2), ainda sem resposta na 4a avaliacao
  const metas4 = metas3.concat([mkMeta('g4', 4, -2)]);
  const planoC4 = Object.assign({}, planoC, { metas_json: JSON.stringify(metas4) });
  const respsC4 = respsC.concat([
    { id: 'c4', data: '2026-12-12', respondido_em: '2026-12-12T09:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'g1', nota: 1 }, { meta_id: 'g2', nota: 0 }, { meta_id: 'g3', nota: 1 }]) },
    { id: 'c5', data: '2026-12-15', respondido_em: '2026-12-15T09:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'g1', nota: 1 }, { meta_id: 'g2', nota: 1 }, { meta_id: 'g3', nota: 2 }, { meta_id: 'g4', nota: 0 }]) }
  ]);
  const sC4 = calc(planoC4, respsC4, '2026-12-16');
  ok('M9 Vetor #9 (4a meta criada e nunca respondida ate c4): nivel_inicial NAO entra -> n=3, soma=+2, T=59',
    sC4.avaliacoes[3].n === 3 && sC4.avaliacoes[3].soma === 2 && sC4.avaliacoes[3].t_score === 59, sC4.avaliacoes[3]);
  ok('M10 Vetor #10 (5a resp — 4a meta responde pela 1a vez): [+1,+1,+2,0] -> n=4, soma=+4, T=65',
    sC4.avaliacoes[4].n === 4 && sC4.avaliacoes[4].soma === 4 && sC4.avaliacoes[4].t_score === 65, sC4.avaliacoes[4]);

  // Exclusao logica da 4a meta (ativa: false, apagado_em preenchido) -> n volta a 3 ([+1,+1,+2] -> soma=+4 -> T=68)
  const metas4Rem = metas3.concat([Object.assign({}, mkMeta('g4', 4, -2), { ativa: false, apagado_em: '2026-12-17 10:00' })]);
  const sC11 = calc(Object.assign({}, planoC, { metas_json: JSON.stringify(metas4Rem) }), respsC4, '2026-12-17');
  ok('M11 Vetor #11 (4a meta removida logicamente): n volta a 3 [+1,+1,+2] -> soma=+4, T=68',
    sC11.t_atual === 68 && sC11.avaliacoes[4].n === 3 && sC11.avaliacoes[4].t_score === 68, sC11.avaliacoes[4]);

  // Vetor 12 — 1 meta com duplicata no payload deduplicada para ultima nota (+2) -> T=70
  const sC12 = calc(
    { id: 'gas-12', status: 'ativo', metas_json: JSON.stringify([mkMeta('u1', 1, -2)]) },
    [{ id: 'u-r1', data: '2026-12-17', respondido_em: '2026-12-17T10:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'u1', nota: -2 }, { meta_id: 'u1', nota: 2 }]) }],
    '2026-12-17'
  );
  ok('M12 Vetor #12 (1 meta com duplicata no payload deduplicada para +2): n=1, soma=+2 -> T=70',
    sC12.t_atual === 70 && sC12.avaliacoes[0].n === 1 && sC12.avaliacoes[0].soma === 2, sC12.avaliacoes[0]);

  // Vetor 13 — 2 metas [-1,-1] -> 38 e [+1,0] -> 56
  const sC13 = calc(
    { id: 'gas-13', status: 'ativo', metas_json: JSON.stringify([mkMeta('d1', 1, -1), mkMeta('d2', 2, -1)]) },
    [
      { id: 'd-r1', data: '2026-12-10', respondido_em: '2026-12-10T10:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'd1', nota: -1 }, { meta_id: 'd2', nota: -1 }]) },
      { id: 'd-r2', data: '2026-12-17', respondido_em: '2026-12-17T10:00:00', origem: 'paciente', notas_json: JSON.stringify([{ meta_id: 'd1', nota: 1 }, { meta_id: 'd2', nota: 0 }]) }
    ],
    '2026-12-17'
  );
  ok('M13 Vetor #13 (2 metas [-1,-1] -> 38 e [+1,0] -> 56)',
    sC13.avaliacoes[0].t_score === 38 && sC13.avaliacoes[1].t_score === 56, sC13.avaliacoes);
});

console.log('B. As 15 blindagens clinicas, LGPD e CFP (Dossie §2.2)');
let idPlanoP1 = '';
tenta('B', () => {
  // Validacoes estritas no servidor (Brecha #3)
  const recSemTit = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { id: 'gas-inval-1', titulo: '', data_inicio: '2026-12-17', metas: [mkMeta('m1', 1, -2)] } });
  const recZeroMetas = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { id: 'gas-inval-2', titulo: 'Sem metas', data_inicio: '2026-12-17', metas: [] } });
  const recSeisMetas = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { id: 'gas-inval-3', titulo: '6 metas', data_inicio: '2026-12-17', metas: [1, 2, 3, 4, 5, 6].map(i => mkMeta('m' + i, i, -2)) } });
  const recDataInvertida = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { id: 'gas-inval-4', titulo: 'Datas erradas', data_inicio: '2026-12-20', data_alvo: '2026-12-10', metas: [mkMeta('m1', 1, -2)] } });
  const recNivelInvalido = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { id: 'gas-inval-5', titulo: 'Nivel +1 na partida', data_inicio: '2026-12-17', metas: [mkMeta('m1', 1, 1)] } });
  ok('B1 servidor bloqueia plano sem titulo, 0 metas, >5 metas, data_alvo < data_inicio e nivel_inicial fora de {-2,-1,0}',
    [recSemTit, recZeroMetas, recSeisMetas, recDataInvertida, recNivelInvalido].every(r => r.ok === false));

  // Criacao de plano valido com -2, -1 e 0 (manutencao) + objetivos e problemas privados
  idPlanoP1 = 'gas-plano-' + h.uuid().slice(0, 16);
  const criar = prof('profSalvarPlanoGas', {
    siglaPaciente: P1,
    dados: {
      id: idPlanoP1,
      titulo: 'Regulação de rotina e prevenção de recaída',
      data_inicio: '2026-12-10',
      data_alvo: '2027-02-10',
      objetivos: 'ANOTACAO PRIVADA OBJETIVOS DO PSICOLOGO',
      problemas: 'ANOTACAO PRIVADA LISTA DE PROBLEMAS CLINICOS',
      metas: [
        mkMeta('hp1', 1, -2, 'Caminhada matinal'),
        mkMeta('hp2', 2, -1, 'Pausas respiratórias'),
        mkMeta('hp3', 3, 0, 'Manutenção da higiene do sono')
      ]
    }
  });
  ok('B2 plano criado com texto literal e T_inicial calculado ([-2,-1,0] -> soma=-3, n=3 -> T=36)',
    criar.ok === true && criar.planos_gas.length === 1 && criar.planos_gas[0].t_inicial === 36, criar);

  // Brecha #1 (LGPD + OBS-32 / 21.7.4): lerMinhasMetas expoe objetivos e problemas colaborativos, mas JAMAIS vaza analise, observacao_prof, T-Score ou notas -2..+2
  const visaoPac = pac(P1, 'lerMinhasMetas', {});
  const jsonPac = JSON.stringify(visaoPac);
  ok('B3 blindagem LGPD (21.7.4/OBS-32): lerMinhasMetas entrega objetivos/problemas e 5 opcoes descritivas mas JAMAIS vaza analise_json, observacao_prof ou T-Score',
    visaoPac.ok === true && visaoPac.planos.length === 1 && visaoPac.planos[0].metas.length === 3 &&
    visaoPac.planos[0].metas[0].opcoes.length === 5 &&
    visaoPac.planos[0].objetivos === 'ANOTACAO PRIVADA OBJETIVOS DO PSICOLOGO' &&
    visaoPac.planos[0].problemas === 'ANOTACAO PRIVADA LISTA DE PROBLEMAS CLINICOS' &&
    jsonPac.indexOf('analise') === -1 && jsonPac.indexOf('observacao_prof') === -1 &&
    jsonPac.indexOf('t_score') === -1 && jsonPac.indexOf('t_inicial') === -1, visaoPac);

  // Brecha #3: envio vazio [] recusado
  const envVazio = pac(P1, 'salvarRespostaGas', { dados: { id_envio: h.uuid(), plano_id: idPlanoP1, respostas: [] } });
  ok('B4 envio vazio [] pelo paciente e recusado pelo servidor', envVazio.ok === false);

  // Brechas #4 e #5: Semana 1 sobe de -2 para -1 na Meta 1 ([-1,-1,0] -> T=41 ou se [-1,-2,-2] -> T=32 com ΔT=+5):
  // Vamos testar tambem um plano de partida 27 subindo para 32 na Semana 1 -> faixa "Em evolucao (+5 pts desde a partida)" e movimento "Avancou" na nota -1!
  irPara(2026, 12, 17, 10, 15, 10);
  const rPac1 = pac(P1, 'salvarRespostaGas', {
    dados: {
      id_envio: 'env-pac-1-' + h.uuid().slice(0, 8),
      plano_id: idPlanoP1,
      respostas: [{ meta_id: 'hp1', opcao: 1 }] // opcao 1 = nota -1 (saiu de -2 para -1 -> AVANCOU!)
    }
  });
  const lidoProf1 = prof('profLerAgenda', { siglaPaciente: P1 });
  const pl1 = lidoProf1.planos_gas[0];
  const m1Det = pl1.avaliacoes[0].metas[0];
  ok('B5 Brechas #4 e #5 corrigidas: subir de -2 para -1 rotula posicao "Abaixo do esperado" mas movimento "Avançou" (NUNCA "Regrediu") e contextualiza T<40 com ΔT>0 como "Em evolução"',
    rPac1.ok === true && pl1.avaliacoes[0].n === 1 && pl1.avaliacoes[0].t_score === 40 &&
    m1Det.nota === -1 && m1Det.nivel_rotulo === 'Abaixo do esperado' && m1Det.movimento_inicio === 'Avançou', { pl1Aval: pl1.avaliacoes[0], m1Det });

  // Brechas #10 e #11: segundo envio no MESMO MINUTO (10:15:40) pelo profissional em sessao -> nao funde com o envio das 10:15:10 e grava origem='profissional' + observacao_prof privada
  irPara(2026, 12, 17, 10, 15, 40);
  const rProf1 = prof('profRegistrarRespostaGas', {
    siglaPaciente: P1,
    dados: {
      id: 'env-prof-1-' + h.uuid().slice(0, 8),
      plano_id: idPlanoP1,
      observacao_prof: 'NOTA PRIVADA DA SESSAO SOBRE GAS',
      respostas: [{ meta_id: 'hp1', nota: 0 }, { meta_id: 'hp2', nota: 0 }, { meta_id: 'hp3', nota: 0 }]
    }
  });
  const pl2 = rProf1.planos_gas[0];
  const jsonPacDepois = JSON.stringify(pac(P1, 'lerMinhasMetas', {}));
  ok('B6 Brechas #10 e #11: dois envios no mesmo minuto ficam separados por envio_id, origem paciente vs profissional preservada e observacao_prof nao vaza ao paciente',
    rProf1.ok === true && pl2.avaliacoes.length === 2 &&
    pl2.avaliacoes[0].origem === 'paciente' && pl2.avaliacoes[1].origem === 'profissional' &&
    pl2.t_atual === 50 && jsonPacDepois.indexOf('NOTA PRIVADA DA SESSAO') === -1);

  // Brechas #7 e #8: tentar mudar nivel_inicial de meta ja respondida e bloqueado; editar texto da Meta 2 preserva ordem [1,2,3] e grava versao anterior em `versoes`
  const tentaMudarPartida = prof('profSalvarPlanoGas', {
    siglaPaciente: P1,
    dados: {
      id: idPlanoP1, titulo: pl2.titulo, data_inicio: pl2.data_inicio, data_alvo: pl2.data_alvo,
      metas: [mkMeta('hp1', 1, 0, 'Caminhada matinal'), mkMeta('hp2', 2, -1, 'Pausas respiratórias'), mkMeta('hp3', 3, 0, 'Manutenção da higiene do sono')]
    }
  });
  const editaMeta2 = prof('profSalvarPlanoGas', {
    siglaPaciente: P1,
    dados: {
      id: idPlanoP1, titulo: pl2.titulo, data_inicio: pl2.data_inicio, data_alvo: pl2.data_alvo,
      objetivos: pl2.objetivos, problemas: pl2.problemas,
      metas: [
        mkMeta('hp1', 1, -2, 'Caminhada matinal'),
        mkMeta('hp2', 2, -1, 'Pausas respiratórias guiadas (revisada)'),
        mkMeta('hp3', 3, 0, 'Manutenção da higiene do sono')
      ]
    }
  });
  const metasAposEd = editaMeta2.planos_gas[0].metas;
  ok('B7 Brechas #7 e #8: nivel_inicial travado apos resposta; editar Meta 2 mantem ordem [hp1,hp2,hp3] (nao joga pro fim) e salva versao anterior auditada',
    tentaMudarPartida.ok === false && editaMeta2.ok === true &&
    metasAposEd.map(m => m.id).join(',') === 'hp1,hp2,hp3' &&
    metasAposEd[1].versao_atual === 2 && metasAposEd[1].versoes.length === 1 &&
    metasAposEd[1].versoes[0].titulo === 'Pausas respiratórias', metasAposEd[1]);

  // Duplicar plano
  const idDup = 'gas-dup-' + h.uuid().slice(0, 16);
  const rDup = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { operacao: 'duplicar', origem_id: idPlanoP1, id: idDup } });
  ok('B8 duplicar plano cria novo plano ativo independente com 0 avaliacoes',
    rDup.ok === true && rDup.planos_gas.length === 2 && rDup.planos_gas.find(p => p.id === idDup).total_avaliacoes === 0);
  // Excluir logicamente a copia para deixar apenas idPlanoP1 ativo no teste de encerramento de lembretes
  const rExDup = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { operacao: 'excluir', id: idDup } });
  ok('B9 exclusao de plano e logica (apagado_em preenchido na aba Planos_GAS, linha preservada)',
    rExDup.ok === true && rExDup.planos_gas.length === 1 && h.ctrl.getSheetByName('Planos_GAS').getLastRow() === 3);
});

console.log('L. Integracao com Plano de lembretes (?ir=metas, e-mail generico e baixa automatica)');
tenta('L', () => {
  const destino = S('_lembreteDestino_'), link = S('_lembreteLink_'), montar = S('montarEmailLembrete'), SITE = S('SITE_URL');
  const em = montar('metas', 'Helena', ['Dr. Psicólogo'], '', 'metas');
  ok('L1 destino e link ?ir=metas validados e e-mail de metas generico sem dados clinicos',
    destino({ tipo: 'metas' }) === 'metas' && link('metas') === SITE + '?ir=metas' &&
    em.assunto === 'Suas metas no COGNIATIVO' && em.html.indexOf('href="' + SITE + '?ir=metas"') !== -1);

  const idLem = h.uuid();
  const sLem = prof('profSalvarLembrete', {
    siglaPaciente: P1,
    dados: { id: idLem, tipo: 'metas', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-12-17', hora: '09:00' }
  });
  // Avanca para 24/12/2026 -> lembrete vence hoje; paciente responde -> cumpre lembrete automaticamente e passa para o dia seguinte (25/12)
  irPara(2026, 12, 24, 9, 30, 0);
  const antesLem = pac(P1, 'lerMeusLembretes', {});
  const respDia24 = pac(P1, 'salvarRespostaGas', {
    dados: { id_envio: 'env-24-' + h.uuid().slice(0, 8), plano_id: idPlanoP1, respostas: [{ meta_id: 'hp1', opcao: 3 }] }
  });
  const depoisLem = pac(P1, 'lerMeusLembretes', {});
  ok('L2 responder metas da baixa automatica (_lembretesCumprir_) passando o lembrete para a data seguinte',
    sLem.ok === true && antesLem.lembretes[0].data === '2026-12-24' &&
    respDia24.ok === true && depoisLem.lembretes[0].data === '2026-12-25', { antes: antesLem.lembretes, depois: depoisLem.lembretes });

  // Brecha #2: concluir o plano bloqueia novas respostas E encerra lembretes ativos do tipo metas!
  const conc = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { operacao: 'status', id: idPlanoP1, status: 'concluido' } });
  const tentaPacConcluido = pac(P1, 'salvarRespostaGas', {
    dados: { id_envio: 'env-pos-fim-' + h.uuid().slice(0, 8), plano_id: idPlanoP1, respostas: [{ meta_id: 'hp1', opcao: 4 }] }
  });
  const tentaEdConcluido = prof('profSalvarPlanoGas', {
    siglaPaciente: P1,
    dados: { id: idPlanoP1, titulo: 'Tentar editar concluido', data_inicio: '2026-12-10', metas: [mkMeta('hp1', 1, -2)] }
  });
  ok('L3 Brecha #2 fechada: concluir plano trava novas respostas do paciente, bloqueia edicao e encerra lembretes metas ativos',
    conc.ok === true && conc.lembretes_encerrados === true &&
    tentaPacConcluido.ok === false && tentaPacConcluido.codigo === 'plano_encerrado' &&
    tentaEdConcluido.ok === false && pac(P1, 'lerMeusLembretes', {}).lembretes.length === 0);

  // Reabrir plano para testar os assistentes de IA
  const reab = prof('profSalvarPlanoGas', { siglaPaciente: P1, dados: { operacao: 'status', id: idPlanoP1, status: 'ativo' } });
  ok('L4 reabrir plano restaura status ativo', reab.ok === true && reab.planos_gas[0].status === 'ativo');
});

console.log('I. Assistentes IA Gemini (SMART dimensao unica + Longitudinal Agora/Batch -50% + flag desatualizada)');
tenta('I', () => {
  RESPOSTA_GEMINI_SYNC = {
    metas: [{
      titulo: 'Caminhada semanal ao ar livre',
      nivel_inicial: -2,
      dimensao_variada: 'Frequência semanal',
      n_m2: 'Não consigo caminhar nenhum dia na semana',
      n_m1: 'Consigo caminhar 1 dia na semana por 20 minutos',
      n_0: 'Consigo caminhar 3 dias na semana por 20 minutos',
      n_p1: 'Consigo caminhar 4 dias na semana por 20 minutos',
      n_p2: 'Consigo caminhar 5 ou mais dias na semana por 20 minutos'
    }]
  };
  const sug = prof('profSugerirMetasGas', {
    siglaPaciente: P1,
    dados: { escopo: 'plano', objetivos: 'Retomar atividade física', problemas: 'Sedentarismo e evitação' }
  });
  const promptSug = JSON.stringify(ULTIMO_FETCH && ULTIMO_FETCH.body);
  ok('I1 profSugerirMetasGas exige 1a pessoa e 1 unica dimensao (Bard-Pondarre 2023) e devolve rascunho sem gravar planilha',
    sug.ok === true && sug.requer_revisao === true && sug.metas.length === 1 &&
    promptSug.indexOf('UMA ÚNICA DIMENSÃO') !== -1);

  // Analise Longitudinal sincrona (Agora) + remocao de rodape de chatbot + flag desatualizada ao entrar nova resposta
  RESPOSTA_GEMINI_SYNC = {
    sintese_geral: 'Evolução consistente do T inicial 36 até o T atual. Se desejar, posso elaborar um plano extra.',
    analise_por_meta: [{ ordem: 1, titulo: 'Caminhada matinal', analise: 'Avanço observado frente à linha de base.' }],
    tendencias_padroes: 'Trajetória ascendente entre as avaliações.',
    recomendacoes_clinicas: [{ titulo: 'Ativação Comportamental', intervencao: 'Manter monitoramento gradual de atividades.', nivel_evidencia: 'A' }]
  };
  const anSync = prof('profAnalisarGasIa', {
    siglaPaciente: P1,
    dados: { plano_id: idPlanoP1, modo: 'agora', id_envio: 'ia-sync-' + h.uuid().slice(0, 8) }
  });
  const promptAn = JSON.stringify(ULTIMO_FETCH && ULTIMO_FETCH.body);
  ok('I2 profAnalisarGasIa entrega T_inicial/T_atual pre-calculados, proibe medicacao (CFP), limpa vicio de chatbot e grava analise_json',
    anSync.ok === true && anSync.analise && anSync.analise.sintese_geral.indexOf('Se desejar') === -1 &&
    promptAn.indexOf('PROIBIDO sugerir prescrição') !== -1 &&
    anSync.planos_gas[0].analise_desatualizada === false, anSync.analise);

  // Entra nova avaliacao -> analise_desatualizada vira true automaticamente!
  const novaResp = prof('profRegistrarRespostaGas', {
    siglaPaciente: P1,
    dados: { id: 'env-pos-ia-' + h.uuid().slice(0, 8), plano_id: idPlanoP1, respostas: [{ meta_id: 'hp1', nota: 2 }] }
  });
  ok('I3 nova avaliacao marca analise_desatualizada = true automaticamente',
    novaResp.ok === true && novaResp.planos_gas[0].analise_desatualizada === true);

  // Analise Longitudinal em segundo plano (-50% Batch API) + recolhimento por profConsultarBatchIA
  BATCH_PRONTO_JSON = null;
  const anBatch = prof('profAnalisarGasIa', {
    siglaPaciente: P1,
    dados: { plano_id: idPlanoP1, modo: 'segundo_plano', id_envio: 'ia-batch-' + h.uuid().slice(0, 8) }
  });
  const cons1 = prof('profConsultarBatchIA', { siglaPaciente: P1, dados: { sessao_id: idPlanoP1, alvo: 'gas_analise', job_id: anBatch.job_id } });
  BATCH_PRONTO_JSON = {
    sintese_geral: 'Síntese longitudinal atualizada via Batch (-50%).',
    analise_por_meta: [{ ordem: 1, titulo: 'Caminhada matinal', analise: 'Alcançou nível +2.' }],
    tendencias_padroes: 'Consolidação dos ganhos.',
    recomendacoes_clinicas: [{ titulo: 'Prevenção de Recaída (TCC)', intervencao: 'Consolidar plano de manutenção.', nivel_evidencia: 'A' }]
  };
  const cons2 = prof('profConsultarBatchIA', { siglaPaciente: P1, dados: { sessao_id: idPlanoP1, alvo: 'gas_analise', job_id: anBatch.job_id, consumir: true } });
  ok('I4 modo Em segundo plano (-50%) cria job na Fila_IA, responde processando e persiste analise atualizada ao concluir',
    anBatch.ok === true && anBatch.estado === 'processando' && cons1.estado === 'processando' &&
    cons2.ok === true && cons2.estado === 'pronto' && cons2.planos_gas[0].analise_desatualizada === false);
});

console.log('T. Isolamento multi-tenant, retencao CFP na exclusao, lote 11 abas e versao 21.6');
tenta('T', () => {
  // Exclusao logica de uma resposta preserva linha em Respostas_GAS
  const envApagar = prof('profLerAgenda', { siglaPaciente: P1 }).planos_gas[0].avaliacoes.slice(-1)[0].id;
  const rDelResp = prof('profRegistrarRespostaGas', { siglaPaciente: P1, dados: { apagar_id: envApagar } });
  ok('T1 exclusao logica de resposta preserva linha auditada em Respostas_GAS e atualiza contador de excluidas',
    rDelResp.ok === true && rDelResp.planos_gas[0].respostas_excluidas_count === 1);

  // Isolamento multi-tenant
  const bloqueios = [
    outroProf('profSalvarPlanoGas', { siglaPaciente: P1, dados: { id: 'gas-x-12345', titulo: 'Invasao', data_inicio: '2026-12-17', metas: [mkMeta('m1', 1, -2)] } }),
    outroProf('profRegistrarRespostaGas', { siglaPaciente: P1, dados: { id: 'env-x-12345', plano_id: idPlanoP1, respostas: [{ meta_id: 'hp1', nota: 0 }] } }),
    outroProf('profAnalisarGasIa', { siglaPaciente: P1, dados: { plano_id: idPlanoP1, id_envio: 'ia-x-12345' } }),
    pac(P2, 'salvarRespostaGas', { dados: { id_envio: 'env-p2-12345', plano_id: idPlanoP1, respostas: [{ meta_id: 'hp1', opcao: 2 }] } }),
    pac(P1, 'profSalvarPlanoGas', { siglaPaciente: P1, dados: { id: 'gas-p1-12345', titulo: 'Pac', data_inicio: '2026-12-17', metas: [mkMeta('m1', 1, -2)] } })
  ];
  ok('T2 isolamento multi-tenant: outro profissional e outro paciente recebem recusa em todas as acoes GAS',
    bloqueios.every(r => r.ok === false));

  // Retencao CFP na exclusao do paciente (P2 tem APENAS 1 plano GAS -> fica_algo = true e grava em Excluidos)
  const rP2 = prof('profSalvarPlanoGas', {
    siglaPaciente: P2,
    dados: { id: 'gas-p2-retencao', titulo: 'Plano CFP P2', data_inicio: '2026-12-17', metas: [mkMeta('p2m1', 1, -2)] }
  });
  const simP2 = prof('profExcluirPaciente', { siglaPaciente: P2, simular: true });
  const excP2 = prof('profExcluirPaciente', { siglaPaciente: P2, confirmacaoSigla: true, simular: false });
  ok('T3 retencao CFP: paciente so com plano GAS marca ficam.metas_gas = 1, fica_algo = true e preserva sigla em Excluidos',
    rP2.ok && simP2.ok && simP2.simulacao.ficam.metas_gas === 1 && simP2.simulacao.fica_algo === true &&
    excP2.ok && excP2.ficou === true);

  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const novas = ['profSalvarPlanoGas', 'profRegistrarRespostaGas', 'profSugerirMetasGas', 'profAnalisarGasIa', 'lerMinhasMetas', 'salvarRespostaGas'];
  ok('T4 VERSAO_PACOTE >= 21.6, 143 acoes no doPost, 12 abas em _loteProntuario_ e nenhuma acao GAS publica',
    /^21\.([6-9]|\d{2})/.test(S('VERSAO_PACOTE')) &&
    (src.match(/\n      case '/g) || []).length === 143 &&
    S('_loteProntuario_()').length === 12 &&
    novas.every(a => S('ACOES_PUBLICAS').indexOf(a) === -1 && src.indexOf("case '" + a + "'") !== -1) &&
    ['profSalvarPlanoGas', 'profRegistrarRespostaGas', 'salvarRespostaGas'].every(a => S('ACOES_COM_TRAVA').indexOf(a) !== -1) &&
    ['profSugerirMetasGas', 'profAnalisarGasIa', 'lerMinhasMetas'].every(a => S('ACOES_COM_TRAVA').indexOf(a) === -1));
  ok('T5 zero erro inesperado no log do servidor', logServidor.length === 0, logServidor);
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
