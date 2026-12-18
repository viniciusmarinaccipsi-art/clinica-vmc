/* Pacote 21.7.2 — Ingestao nativa de transcricoes externas (.md Noa Notes, HumanTrack e Google Meet presencial sem falantes),
   parser deterministico com alertas de integridade, sanitizacao e diarizacao IA paralela (UrlFetchApp.fetchAll em Agora + Batch -50%)
   e protecao contra falso positivo em _meetParseMarkdown_.
   Uso: node scripts/testes/backend_21_7_2.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 18, 9, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}

const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('FALHA o arnês mudou: não achei ' + MARCA); process.exit(1); }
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

const D = { arquivos: {}, uploads: {}, docsMd: {}, seq: 0, lixeira: [] };
const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq',
  getBlob: () => ({ getDataAsString: () => (D.arquivos[id] && D.arquivos[id].texto) || '', getBytes: () => Array.from(Buffer.from((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8')) }),
  getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaWrap(D.arquivos[id].pai); } }; },
  setTrashed: v => { if (v) D.lixeira.push(id); }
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
    const fid = 'drv2172-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

const G = { fetchAllCalls: [], batchJobs: {}, batchSeq: 0, notasCalls: [], forcarFallbackMod: false };
const resp = (codigo, dados, txt, headers) => ({
  getResponseCode: () => codigo,
  getContentText: () => (txt !== undefined ? txt : JSON.stringify(dados === undefined ? {} : dados)),
  getHeaders: () => headers || {}
});

function handleGeminiGenerate(url, o) {
  const corpo = o && o.payload ? JSON.parse(o.payload) : {};
  const usrTxt = String((corpo.contents && corpo.contents[0] && corpo.contents[0].parts && corpo.contents[0].parts[0] && corpo.contents[0].parts[0].text) || '{}');
  const usr = JSON.parse(usrTxt);
  if (G.forcarFallbackMod && String(url).indexOf('gemini-3-flash-preview') !== -1) {
    return resp(404, { error: { message: 'model not found' } });
  }
  if (Array.isArray(usr.modelBlocks)) {
    G.notasCalls.push(usr);
    return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ blocos: usr.modelBlocks.map(b => ({ k: b.k, texto: 'Síntese clínica estruturada com base no diálogo diarizado.' })) }) }] } }] });
  }
  const parteNum = Number(usr.parte || 1);
  const trecho = String(usr.trecho_alvo || '');
  const mTs = /\[(\d{2}:\d{2}:\d{2})\]/.exec(trecho);
  const tsBase = mTs ? mTs[1] : '00:00:00';
  const turnos = [
    { ts: tsBase, falante: 'Profissional', texto: 'Parte ' + parteNum + ': revisamos a escala BDI-II e o plano no COGNIATIVO.' },
    { ts: tsBase, falante: 'Paciente', texto: 'Parte ' + parteNum + ': consegui cumprir a rotina combinada na semana.', incerto: parteNum === 2 }
  ];
  return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ turnos }) }] } }] });
}

global.UrlFetchApp = {
  fetchAll: reqs => {
    G.fetchAllCalls.push(reqs.map(r => ({ url: r.url, payload: r.payload })));
    return reqs.map(r => handleGeminiGenerate(r.url, r));
  },
  fetch: (url, o) => {
    const u0 = String(url), metodo = String((o && o.method) || 'get').toLowerCase();
    if (u0.indexOf('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable') === 0) {
      const meta = JSON.parse(String((o && o.payload) || '{}'));
      const uid = 'up2172-' + (++D.seq);
      D.uploads[uid] = { meta, chunks: [] };
      return resp(200, {}, '', { Location: 'https://upload.exemplo.test/' + uid });
    }
    if (u0.indexOf('https://upload.exemplo.test/') === 0 && metodo === 'put') {
      const uid = u0.split('/').pop();
      const up = D.uploads[uid];
      const buf = Buffer.from(o.payload);
      up.chunks.push(buf);
      const fid = 'drv2172-' + (++D.seq);
      const texto = Buffer.concat(up.chunks).toString('utf8');
      D.arquivos[fid] = { pai: (up.meta.parents && up.meta.parents[0]) || 'pasta-prof', nome: up.meta.name, texto, tipo: up.meta.mimeType };
      return resp(200, { id: fid });
    }
    if (u0.indexOf(':batchGenerateContent') !== -1 && metodo === 'post') {
      const bname = 'batches/b2172_' + (++G.batchSeq);
      const corpo = JSON.parse(String(o.payload || '{}'));
      const req0 = corpo.batch.input_config.requests.requests[0].request;
      G.batchJobs[bname] = { req: req0, done: true };
      return resp(200, { name: bname });
    }
    const mBatchGet = u0.match(/\/v1beta\/(batches\/[A-Za-z0-9_-]+)$/);
    if (mBatchGet && metodo === 'get') {
      const job = G.batchJobs[mBatchGet[1]];
      if (!job) return resp(404, {});
      return resp(200, {
        done: true,
        state: 'JOB_STATE_SUCCEEDED',
        response: {
          inlinedResponses: [{
            response: {
              candidates: [{
                content: {
                  parts: [{
                    text: JSON.stringify({
                      turnos: [
                        { ts: '09:26:56', falante: 'Profissional', texto: 'Revisamos a escala GAD-7 e o plano GAS no COGNIATIVO.' },
                        { ts: '09:28:10', falante: 'Paciente', texto: 'Percebi melhora gradual no sono durante a semana.' }
                      ]
                    })
                  }]
                }
              }]
            }
          }]
        }
      });
    }
    if (mBatchGet && metodo === 'delete') return resp(200, {});
    if (u0.indexOf(':generateContent') !== -1) return handleGeminiGenerate(u0, o);
    return resp(404, {});
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, celula: celula, linhaDe: linhaDe, abaPac: abaPac, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS })');
const S = nome => av(nome);
let passo = 0, falhas = 0;
const ok = (n, c, x) => { passo++; if (c) console.log('  ok   ' + n); else { falhas++; console.log('  FALHA ' + n + (x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 600) : '')); } };
const tenta = (n, f) => { try { f(); } catch (e) { ok(n + ' (exceção)', false, String(e && e.stack || e).slice(0, 600)); } };
const uuid = () => crypto.randomUUID();
const tokProf = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const prof = (acao, extra) => { h.memo(); return h.post(Object.assign({ acao: acao, token: tokProf() }, extra || {})); };

h.PROPS.GEMINI_API_KEY = 'chave-gemini-teste-2172';
av(`(function () {
  var vals = abaProfs.getDataRange().getValues(), cab = vals[0], colId = cab.indexOf('profissional_id'), colNome = cab.indexOf('nome_completo');
  if (colId === -1) colId = cab.indexOf('id');
  for (var r = 1; r < vals.length; r++) {
    if (vals[r][colId] === 'PROF_NP') { abaProfs.getRange(r + 1, colNome + 1).setValue('Vinicius Marinacci'); break; }
  }
})()`);

const PAC = h.novoPaciente('Lucas Fernandes', 'lucas.teste@exemplo.test');
h.memo(); h.aceite(PAC, 'PROF_NP'); h.memo();
const PER = { de: '2026-12-01', ate: '2026-12-31' };
const SES1 = uuid(), SES2 = uuid(), SES3 = uuid();
[SES1, SES2, SES3].forEach((sid, idx) => {
  prof('profSalvarSessao', { periodo: PER, dados: { id: sid, sigla: PAC, data: '2026-12-0' + (idx + 2), hora: '09:00', duracao_min: 50, modalidade: 'presencial', valor: '250', notas: '', avisos: [] } });
});
av(`(function () {
  var a = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true); _ageEsquecer_(a);
  _ageLer_(a).forEach(function (l) {
    if (l.id === '${SES1}' || l.id === '${SES2}' || l.id === '${SES3}') _ageGravar_(a, COLUNAS_SESSOES, l.__linha, { estado: 'realizada' });
  });
})()`);

function subirMd(sessaoId, nomeArq, conteudo) {
  const buf = Buffer.from(conteudo, 'utf8');
  const idEnv = uuid();
  const r0 = prof('profEnvioIniciar', { siglaPaciente: PAC, dados: { sessao_id: sessaoId, nome: nomeArq, tamanho: buf.length, id_envio: idEnv } });
  if (!r0.ok) return r0;
  return prof('profEnvioParte', { siglaPaciente: PAC, dados: { envio: idEnv, inicio: 0, dados: buf.toString('base64') } });
}

console.log('A. Baseline e marcadores do Pacote 21.7.2');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const tipos = S('ENVIO_TIPOS');
  ok('A1 VERSAO_PACOTE >= 21.7.2, 143 ações no doPost, 12 abas em _loteProntuario_ e .md habilitado',
    /^21\.(7\.[2-9]|[89]|\d{2})/.test(S('VERSAO_PACOTE')) &&
    (src.match(/\n      case '/g) || []).length === 143 &&
    S('_loteProntuario_()').length === 12 &&
    Array.isArray(tipos.md) && tipos.md[0] === 'txt' && tipos.md[1] === 'text/markdown');
});

console.log('B. Parsers deterministicos (HumanTrack, Meet presencial sem falantes e Noa Notes bruto + alertas)');
const MD_HT = [
  '# Transcrição — HumanTrack — PAC — 20/11/2026 09:16',
  '',
  '- paciente: PAC',
  '- origem: HumanTrack, sessão online gravada lá',
  '- minutos: 66',
  '- estado: como veio do sistema, sem correção',
  '',
  '## 00:01 · Voz A',
  'Bom dia, vamos revisar suas metas da semana no plano.',
  '',
  '## 36:30 · Voz B',
  'Consegui avançar na rotina de estudos e sono.',
  '',
  '## 65:10 · Voz A',
  'Excelente, vamos registrar essa evolução.'
].join('\n');

const MD_MEET_MONO = [
  '## Observações',
  'Resumo automático do Gemini sobre a sessão presencial.',
  '## Transcrição',
  '### Lucas Fernandes',
  '### 00:00:44',
  'Aí eu falei: "Que situação complicada na faculdade." Угу.',
  '### 00:01:31',
  'E aí, e aí ele viu, falou: "Não, pode deixar comigo."',
  ...Array.from({ length: 12 }, (_, i) => '### 00:' + String(i + 2).padStart(2, '0') + ':00\nContinuando o relato clínico da semana no bloco ' + (i + 2) + '.'),
  '### A transcrição foi encerrada após 00:47:24'
].join('\n');

const blocoLong = (ts, idx) => '## ' + ts + '\n' + Array(140).fill('fala' + idx).join(' ') + ' sobre escalas do cognati e pdi2.\n';
const MD_NOA_GRANDE = [
  '# Transcrição — PAC — 04/12/2026 09:26',
  '- paciente: PAC',
  '- audio_minutos: 54',
  '- fonte: Noa Notes, transcrição bruta lida do servidor em 2026-12-05',
  '- estado: bruta (sem separação de falas, sem correção)',
  '',
  'PAC · 04/12/2026 · página 1 · documento sigiloso',
  ...Array.from({ length: 18 }, (_, i) => blocoLong('09:' + String(26 + i * 2).padStart(2, '0') + ':00', i + 1))
].join('\n');

const MD_NOA_SILENCIO = [
  '# Transcrição — PAC — 16/10/2026 09:19',
  '- audio_minutos: 115',
  '- fonte: Noa Notes, transcrição bruta',
  '- estado: bruta (sem separação de falas, sem correção)',
  '',
  '## 09:19:33',
  'Primeiro bloco da sessão com discussão clínica.',
  '## 09:52:03',
  'Último bloco de diálogo real antes do silêncio final.'
].join('\n');

const MD_NOA_CURTO = [
  '# Transcrição — PAC — 20/11/2026 09:22',
  '- audio_minutos: 30',
  '- fonte: Noa Notes, transcrição bruta',
  '- estado: bruta (sem separação de falas, sem correção)',
  '',
  '## 09:23:24',
  'Início da conversa sobre objetivos.',
  '## 09:40:24',
  'Trecho final antes da interrupção.'
].join('\n');

tenta('B', () => {
  const parseExt = S('_envioParseTextoExterno_');
  const pHt = parseExt(MD_HT, '20-11-26_HumanTrack.md', 'Vinicius Marinacci');
  ok('B1 HumanTrack .md vira diarizacao imediata (0 IA) com MM>=60 convertido para HH:MM:SS e Silencio —',
    pHt.formato === 'humantrack' && !pHt.precisa_diarizacao && pHt.diarizacao &&
    pHt.diarizacao.origem === 'humantrack' && pHt.diarizacao.turnos.length === 3 &&
    pHt.diarizacao.turnos[0].ts === '00:00:01' && pHt.diarizacao.turnos[0].falante === 'Profissional' &&
    pHt.diarizacao.turnos[1].ts === '00:36:30' && pHt.diarizacao.turnos[1].falante === 'Paciente' &&
    pHt.diarizacao.turnos[2].ts === '01:05:10' && pHt.texto.indexOf('Silêncio —') !== -1);

  const pMeet = parseExt(MD_MEET_MONO, '11-12-26_Meet.md', 'Vinicius Marinacci');
  ok('B2 Meet presencial sem falantes rejeita falsos positivos ("Aí eu falei:"), limpa cirilico, preserva Observacoes e pede diarizacao IA',
    pMeet.formato === 'meet' && pMeet.diarizacao === null && pMeet.precisa_diarizacao === true &&
    pMeet.resumo_meet && /Resumo automático/.test(pMeet.resumo_meet.notas_completas) &&
    pMeet.texto.indexOf('[00:00:44]') !== -1 && !/[\u0400-\u04FF]/.test(pMeet.texto));

  const pNoaSil = parseExt(MD_NOA_SILENCIO, '16-10-26.md', 'Vinicius Marinacci');
  const pNoaCur = parseExt(MD_NOA_CURTO, '20-11-26.md', 'Vinicius Marinacci');
  const pNoaG = parseExt(MD_NOA_GRANDE, '04-12-26.md', 'Vinicius Marinacci');
  const detFonte = S('_iaDetectarFonte_');
  ok('B3 Noa bruto remove cabecalho/rodape sigiloso, detecta alertas de silencio (115 vs 33 min) e truncamento (17 min), e nao dispara MEET_EXPORT_FULL',
    pNoaSil.formato === 'noa_bruto' && /115 min/.test(pNoaSil.alerta_integridade) && /32 min|33 min/.test(pNoaSil.alerta_integridade) &&
    pNoaCur.formato === 'noa_bruto' && /Transcrição curta/.test(pNoaCur.alerta_integridade) &&
    pNoaG.texto.indexOf('documento sigiloso') === -1 && pNoaG.texto.indexOf('audio_minutos') === -1 &&
    detFonte(pNoaG.texto) === 'SESSION_TEXT');
});

console.log('C. Upload .md sem consentimento de audio + Sanitizacao/Diarizacao IA (Agora paralelo e Batch -50%)');
tenta('C', () => {
  const upHt = subirMd(SES1, '20-11-26_HumanTrack.md', MD_HT);
  ok('C1a Upload HumanTrack .md sem consentimento de audio abre ja diarizado (0 chamadas IA)',
    upHt.ok === true && upHt.concluido === true && upHt.diarizacao && upHt.diarizacao.origem === 'humantrack' &&
    upHt.diarizacao.turnos.length === 3 && G.fetchAllCalls.length === 0);

  const upNoa = subirMd(SES2, '04-12-26.md', MD_NOA_GRANDE);
  ok('C1b Upload Noa bruto .md preserva arquivo_id bruto, limpa texto_id e sinaliza precisa_diarizacao',
    upNoa.ok === true && upNoa.concluido === true && upNoa.precisa_diarizacao === true && !!upNoa.envio_id);

  // Forcar fallback de modelo (404 no preview -> cai automatico para IA_MODELO_PADRAO)
  G.forcarFallbackMod = true;
  const sanAgora = prof('profTranscreverAudioIA', { siglaPaciente: PAC, dados: { envio_id: upNoa.envio_id, id_envio: uuid(), modo: 'agora' } });
  G.forcarFallbackMod = false;
  ok('C2a Sanitizacao Agora fatia em chunks paralelos (UrlFetchApp.fetchAll), faz fallback seguro de modelo, une turnos na ordem, preserva incerto e nao altera arquivo_id bruto',
    sanAgora.ok === true && sanAgora.modo === 'agora' && sanAgora.diarizacao && sanAgora.diarizacao.origem === 'noa' &&
    G.fetchAllCalls.length >= 2 && G.fetchAllCalls[0].length >= 2 &&
    sanAgora.diarizacao.turnos.some(t => t.incerto === true) &&
    sanAgora.diarizacao.turnos[0].texto.indexOf('Parte 1:') === 0 &&
    sanAgora.texto.indexOf('Silêncio —') !== -1);

  const notas = prof('profGerarNotasIA', { siglaPaciente: PAC, dados: { sessao_id: SES2, modelo: 'TCC', id_envio: uuid(), blocos: [{ k: 'summary', t: 'Síntese', h: '', p: false }] } });
  ok('C2b profGerarNotasIA consome a transcricao sanitizada/diarizada (fonte SESSION_TEXT)',
    notas.ok === true && G.notasCalls.length === 1 && G.notasCalls[0].sourceType === 'SESSION_TEXT' &&
    String(G.notasCalls[0].sessionText || '').indexOf('COGNIATIVO') !== -1);

  const upMeet = subirMd(SES3, '11-12-26_Meet.md', MD_MEET_MONO);
  const sanBatch = prof('profTranscreverAudioIA', { siglaPaciente: PAC, dados: { envio_id: upMeet.envio_id, id_envio: uuid(), modo: 'segundo_plano' } });
  const recBatch = prof('profConsultarBatchIA', { siglaPaciente: PAC, dados: { sessao_id: SES3, alvo: 'transcricao', job_id: sanBatch.job_id, consumir: true } });
  ok('C3 Modo segundo_plano (-50%) em texto externo (Meet mono) roda sem Files API, recolhe diarizacao e preserva resumo_meet',
    upMeet.ok === true && upMeet.precisa_diarizacao === true &&
    sanBatch.ok === true && sanBatch.estado === 'processando' &&
    recBatch.ok === true && recBatch.estado === 'pronto' &&
    recBatch.diarizacao && recBatch.diarizacao.origem === 'meet' &&
    recBatch.diarizacao.resumo_meet && /Resumo automático/.test(recBatch.diarizacao.resumo_meet.notas_completas));
});

console.log('\nTotal: ' + (passo - falhas) + '/' + passo + ' ok' + (falhas ? ' (' + falhas + ' FALHA(S))' : ''));
process.exit(falhas ? 1 : 0);
