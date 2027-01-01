/* Pacote 21.15.0 / 21.15.0.1 (@155/@156 · 205ª/206ª edição — Onda 2 UX Completa + Hotfix Pós-QA VAC-027):
   Suíte determinística e adversarial (backend real Código.js + motores puros do frontend):
   - A: Paridade de versão (21.15.0.1), linha 2 de index-dev.html, 151 ações no doPost, 12 abas em _loteProntuario_()
        e sigla presente em _hojeVisao_ (FIN.inicio.sessoes_hoje);
   - B: Matriz completa estado x ação no motor real Código.js:
        * _sessaoAceitaPreparoENotas_ (agendada, realizada, '' legado na linha vs cancelada, falta, engano, null/undefined);
        * profSalvarNotas, profGerarNotasIA, profEnvioIniciar, profBuscarMeetSessao, profGerarQuadroIa e profSalvarQuadro
          aceitando 'agendada' e 'realizada' e rejeitando 'cancelada', 'falta' e 'engano' (_ageSemRegistro_);
        * profSalvarEvolucao e profGerarEvolucaoIA rejeitando estritamente 'agendada', 'cancelada', 'falta' e 'engano'
          (Resolução CFP 001/2009), aceitando exclusivamente 'realizada';
   - C: Preservação somente-leitura (agendada -> falta/cancelada após receber notas/envios/quadros):
        * bloqueio de novas mutações (profSalvarNotas, profEnvioIniciar, profRemoverEnvio, profSalvarTranscricaoEnvio,
          profSalvarQuadro) preservando 100% da leitura histórica via profLerEnvio e profLerAgenda;
        * _iaMedidasObjetivasSessao_ em sessão agendada ancorando na última realizada anterior e teto max(fimDaSessao, agora);
   - D: Modelagem segura no frontend (prtDados_, prtSessaoHtml_, prtListaHtml_, prtEvoHtml_, prtConsolSessoesFiltradas_,
        prtTetoSessaoBrt_, prtConfirmarMarcarRealizada_ e Semana Clínica):
        * s.n === null nas agendadas e preservadas, zero '#null'/'#undefined'/'#0', exclusão estrita do Prontuário Consolidado;
        * corte temporal <= fimDaSessao(s) preservado nas realizadas passadas (VAC-024) e max(fimDaSessao(s), agora_BRT) nas agendadas;
        * bloqueio de "Marcar sessão como Realizada" quando s.data > hoje_BRT e abertura de #modalConfirma quando s.data <= hoje_BRT;
        * OS-UX-06: zero tarjas 6px em .cal-mini/.cal-legenda/.cal-header, cápsula Dia|Semana|Mês, Semana clínica 100% local e 0 PII em localStorage.
   Uso: node scripts/testes/backend_21_15_0_onda2_agenda_ux.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-30T14:00:00-03:00').getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length === 0) super(AGORA); else super(...a); }
  static now() { return AGORA; }
}

let falhas = 0, passo = 0;
function ok(nome, cond, det) {
  passo++;
  if (cond) console.log('  ok   ' + nome);
  else {
    falhas++;
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 700) : ''));
  }
}
function tenta(bloco, fn) {
  try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (exceção) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
console.error = () => {};
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl })');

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
const newBlobOrig = global.Utilities.newBlob;
global.Utilities.newBlob = (b, mime, name) => {
  if (Array.isArray(b)) return newBlobOrig(b);
  const buf = Buffer.from(String(b === undefined || b === null ? '' : b), 'utf8');
  return { getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)), getDataAsString: () => buf.toString('utf8'), mime, name };
};
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script-21150';

S("PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', 'key-21150-test')");

const D = { arquivos: {}, uploads: {}, docsMd: {}, conferences: {}, seq: 0 };
const getFolderOrig = global.DriveApp.getFolderById;
const getFileOrig = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq.txt',
  getBlob: () => {
    const txt = (D.arquivos[id] && D.arquivos[id].texto) || '';
    const buf = Buffer.from(txt, 'utf8');
    return {
      getDataAsString: () => txt,
      getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x))
    };
  },
  getParents: () => { let usou = false; return { hasNext: () => !usou, next: () => { usou = true; return pastaWrap(D.arquivos[id].pai); } }; },
  setTrashed: () => { if (D.arquivos[id]) D.arquivos[id].lixeira = true; }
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
    const fid = 'drv21150-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain' };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderOrig(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileOrig(id))
};

global.UrlFetchApp = {
  fetch: (url, o) => {
    const u = String(url || '');
    const met = String((o && o.method) || 'get').toLowerCase();
    // Resumable upload start
    if (u.indexOf('upload/drive/v3/files?uploadType=resumable') !== -1 && met === 'post') {
      const meta = JSON.parse(o.payload || '{}');
      const upId = 'up21150-' + (++D.seq);
      D.uploads[upId] = { nome: meta.name, pai: (meta.parents && meta.parents[0]) || '', buf: Buffer.alloc(0) };
      return {
        getResponseCode: () => 200,
        getHeaders: () => ({ Location: 'https://upload.drive.test/' + upId }),
        getContentText: () => '{}'
      };
    }
    // Resumable upload chunk
    if (u.indexOf('https://upload.drive.test/') === 0 && met === 'put') {
      const upId = u.split('/').pop();
      const up = D.uploads[upId];
      const bytes = Buffer.from((o.payload || []).map(x => (x < 0 ? x + 256 : x)));
      up.buf = Buffer.concat([up.buf, bytes]);
      const fid = 'drv21150-' + (++D.seq);
      D.arquivos[fid] = { pai: up.pai, nome: up.nome, texto: up.buf.toString('utf8'), tipo: 'text/plain' };
      return {
        getResponseCode: () => 200,
        getHeaders: () => ({}),
        getContentText: () => JSON.stringify({ id: fid, size: String(up.buf.length) })
      };
    }
    // Meet v2 conferenceRecords
    if (u.indexOf('meet.googleapis.com/v2/conferenceRecords?') !== -1) {
      const m = /space\.name%3D%22([^%]+)%22/.exec(u) || /space\.name="([^"]+)"/.exec(decodeURIComponent(u));
      const sp = m ? decodeURIComponent(m[1]) : '';
      return {
        getResponseCode: () => 200,
        getHeaders: () => ({}),
        getContentText: () => JSON.stringify({ conferenceRecords: D.conferences[sp] || [] })
      };
    }
    if (/meet\.googleapis\.com\/v2\/conferenceRecords\/[^/]+\/smartNotes/.test(u)) {
      const crId = u.split('conferenceRecords/')[1].split('/')[0];
      let notes = [];
      Object.values(D.conferences).forEach(arr => arr.forEach(c => { if (c.name === 'conferenceRecords/' + crId) notes = c.smartNotes || []; }));
      return { getResponseCode: () => 200, getHeaders: () => ({}), getContentText: () => JSON.stringify({ smartNotes: notes }) };
    }
    if (u.indexOf('/export?mimeType=text%2Fmarkdown') !== -1) {
      const docId = decodeURIComponent(u.split('/files/')[1].split('/export')[0]);
      const md = D.docsMd[docId] || '';
      return { getResponseCode: () => (md ? 200 : 404), getHeaders: () => ({}), getContentText: () => md };
    }
    // Gemini generateContent (Notas / Evolucao / Quadro)
    if (u.indexOf('generativelanguage.googleapis.com') !== -1 && u.indexOf(':generateContent') !== -1) {
      const payload = JSON.parse(o.payload || '{}');
      const inst = String(payload.systemInstruction && payload.systemInstruction.parts && payload.systemInstruction.parts[0] && payload.systemInstruction.parts[0].text || '');
      let out;
      if (inst.indexOf('mapas terapêuticos colaborativos') !== -1) {
        out = {
          titulo: 'Ciclo preparado na sessão agendada',
          foco_terapeutico: 'Mapeamento prévio para a sessão.',
          orientacao_paciente: 'Revisaremos juntos em atendimento.',
          blocos: [
            { id: 'b1', categoria: 'gatilho', titulo: 'Gatilho', conteudo: 'Pressão no trabalho' },
            { id: 'b2', categoria: 'pensamento', titulo: 'Pensamento', conteudo: 'Não vou dar conta' },
            { id: 'b3', categoria: 'emocao', titulo: 'Emoção', conteudo: 'Ansiedade elevada' },
            { id: 'b4', categoria: 'comportamento', titulo: 'Comportamento', conteudo: 'Adiar tarefas' }
          ],
          arestas: [
            { id: 'a1', origem: 'b1', destino: 'b2', rotulo: 'Ativa' },
            { id: 'a2', origem: 'b2', destino: 'b3', rotulo: 'Gera' },
            { id: 'a3', origem: 'b3', destino: 'b4', rotulo: 'Leva a' },
            { id: 'a4', origem: 'b4', destino: 'b1', rotulo: 'Mantém' }
          ]
        };
      } else if (inst.indexOf('Resolução CFP') !== -1 || inst.indexOf('Evolução') !== -1) {
        out = {
          registro: 'Atendimento realizado conforme agendamento.',
          demanda: 'Acompanhamento de ansiedade.',
          evolucao: 'Paciente apresentou boa adesão ao plano semanal.',
          procedimentos: 'Reestruturação cognitiva e revisão de tarefas.',
          encaminhamentos: 'Manter registros inter-sessões.'
        };
      } else {
        out = {
          blocos: [
            { chave: 'summary', texto: 'Síntese estruturada a partir da transcrição.' },
            { chave: 'nextSteps', texto: 'Retomar exercício respiratório.' }
          ]
        };
      }
      return {
        getResponseCode: () => 200,
        getHeaders: () => ({}),
        getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] })
      };
    }
    return { getResponseCode: () => 200, getHeaders: () => ({}), getContentText: () => '{}' };
  }
};

const srcCodigo = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairBlocoEntre(inicioStr, fimStr) {
  const i = html.indexOf(inicioStr);
  if (i === -1) throw new Error('Não achou início: ' + inicioStr);
  const j = html.indexOf(fimStr, i);
  if (j === -1) throw new Error('Não achou fim: ' + fimStr);
  return html.slice(i, j);
}

let uidSeq = 0;
const uid = p => (p || 'id') + '-21150-' + String(++uidSeq).padStart(4, '0');
const tokProf = S("cracha('profissional', 'NP', sProf.profissional_id, hashProf)");
const prof = (acao, extra) => h.post(Object.assign({ acao, token: tokProf }, extra || {}));
const PER = { de: '2026-12-01', ate: '2027-01-15' };

console.log('Pacote 21.15.0.1 — Onda 2 UX Completa + Hotfix Pós-QA VAC-027 (OS-UX-05 + OS-UX-06)');

/* ============================================================
   A. PARIDADE DE VERSÃO, CONTRATOS GERAIS E _hojeVisao_
   ============================================================ */
const P1 = h.novoPaciente('Caso P1 Onda Dois', 'p1.21150@exemplo.test');
const sReal = uid('sreal'), sAgHoje = uid('saghoje'), sAgFut = uid('sagfut'), sFalta = uid('sfalta'), sCanc = uid('scanc'), sEngano = uid('sengano'), sTransicao = uid('strans');

tenta('A. Paridade de versão e contratos', () => {
  const ping = h.post({ acao: 'ping' });
  ok('A1. VERSAO_PACOTE >= 21.15.0.1 no ping do Código.js',
    ping && ping.ok === true && /^(21\.(1[5-9]|[2-9]\d)\.\d+|2[2-9]\.\d+)(\.\d+)?$/.test(ping.versao_pacote),
    ping);
  ok('A2. Linha 2 de index-dev.html termina com Pacote <VERSAO_PACOTE> (dd/mm/aaaa) -->',
    new RegExp('Pacote ' + String((ping && ping.versao_pacote) || '').replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1].trim()),
    linhasHtml[1].slice(-120));
  const casosDoPost = (srcCodigo.match(/\n      case '/g) || []).length;
  const abasLote = S('Object.keys(_loteProntuario_(planilhaDe(pastaProfId)))');
  ok('A3. Mantidas 151 ações no doPost e 12 abas em _loteProntuario_() (0 ações/abas novas)',
    casosDoPost === 153 && abasLote.length === 12,
    { casosDoPost, abasLote: abasLote.length });

  const grade = [1, 2, 3, 4, 5, 6].map(d => ({ dia_semana: d, hora_inicio: '08:00', hora_fim: '19:00', modalidade: 'ambas', ativo: 'sim' }));
  prof('profSalvarGrade', { config: { duracao_slot_min: 60, antecedencia_min_horas: 24 }, grade });

  AGORA = new Real('2026-12-20T09:00:00-03:00').getTime();
  prof('profSalvarSessao', { periodo: PER, dados: { id: sReal, sigla: P1, data: '2026-12-23', hora: '10:00', modalidade: 'online', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: sFalta, sigla: P1, data: '2026-12-24', hora: '10:00', modalidade: 'presencial', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: sCanc, sigla: P1, data: '2026-12-26', hora: '10:00', modalidade: 'online', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: sEngano, sigla: P1, data: '2026-12-27', hora: '10:00', modalidade: 'presencial', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: sAgHoje, sigla: P1, data: '2026-12-30', hora: '16:00', modalidade: 'online', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: sTransicao, sigla: P1, data: '2026-12-30', hora: '17:30', modalidade: 'presencial', avisos: [] } });
  prof('profSalvarSessao', { periodo: PER, dados: { id: sAgFut, sigla: P1, data: '2027-01-06', hora: '15:00', modalidade: 'online', avisos: [] } });

  AGORA = new Real('2026-12-30T14:00:00-03:00').getTime();
  prof('profMarcarSituacao', { id: sReal, situacao: 'realizada', periodo: PER });
  prof('profMarcarSituacao', { id: sFalta, situacao: 'falta', periodo: PER });
  prof('profCancelarSessao', { id: sCanc, opcoes: { quem: 'profissional' }, periodo: PER });
  prof('profApagarSessao', { id: sEngano, periodo: PER });

  const rFinIni = prof('profLerFinanceiro', { so: 'inicio' });
  const sh = (rFinIni && rFinIni.inicio && rFinIni.inicio.sessoes_hoje) || [];
  ok('A4. _hojeVisao_ devolve sigla do paciente em FIN.inicio.sessoes_hoje para ponte direta de 1 clique',
    sh.length >= 1 && sh.every(x => x.sigla === P1),
    sh);
});

/* ============================================================
   B. MATRIZ ESTADO × AÇÃO NO MOTOR REAL CÓDIGO.JS (OS-UX-05)
   ============================================================ */
tenta('B. Matriz estado x ação no backend', () => {
  const fnAceita = S('_sessaoAceitaPreparoENotas_');
  ok('B1. _sessaoAceitaPreparoENotas_ aceita apenas agendada/realizada (e "" legado em objeto) e rejeita cancelada/falta/engano/null/undefined (VAC-026)',
    fnAceita('agendada') === true &&
    fnAceita('realizada') === true &&
    fnAceita({ id: 'x', estado: '' }) === true &&
    fnAceita({ id: 'x', estado: 'agendada' }) === true &&
    fnAceita({ id: 'x', estado: 'realizada' }) === true &&
    fnAceita('cancelada') === false &&
    fnAceita('falta') === false &&
    fnAceita('engano') === false &&
    fnAceita('') === false &&
    fnAceita(null) === false &&
    fnAceita(undefined) === false &&
    fnAceita({ id: 'x', estado: 'agendada', cancelada_por: 'engano' }) === false &&
    fnAceita({ id: 'x', estado: 'agendada', cancelada_por: 'edicao_serie' }) === false);

  const blocosNota = [{ k: 'summary', t: 'Síntese de preparo', h: '<p>Foco terapêutico para a sessão agendada.</p>', p: false }];

  // 1) profSalvarNotas
  const nAg = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sAgHoje, base: '', modelo: 'TCC', id_envio: uid('nt'), blocos: blocosNota } });
  const nRe = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sReal, base: '', modelo: 'TCC', id_envio: uid('nt'), blocos: blocosNota } });
  const nFa = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sFalta, base: '', modelo: 'TCC', id_envio: uid('nt'), blocos: blocosNota } });
  const nCa = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sCanc, base: '', modelo: 'TCC', id_envio: uid('nt'), blocos: blocosNota } });
  const nEn = prof('profSalvarNotas', { siglaPaciente: P1, dados: { sessao_id: sEngano, base: '', modelo: 'TCC', id_envio: uid('nt'), blocos: blocosNota } });
  ok('B2. profSalvarNotas aceita agendada e realizada, e rejeita falta, cancelada e engano',
    nAg.ok === true && nRe.ok === true && nFa.ok === false && nCa.ok === false && nEn.ok === false,
    { nAg: nAg.ok, nRe: nRe.ok, nFa, nCa, nEn });

  // 2) profEnvioIniciar (+ profEnvioParte para deixar texto pronto na sessão agendada)
  const idEnvAg = uid('envag'), idEnvRe = uid('envre');
  const txtMd = Buffer.from('[00:01:00] Terapeuta: Como passou desde a última sessão?\n[00:01:15] Paciente: Consegui aplicar o registro diário.', 'utf8');
  const eAg = prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sAgHoje, nome: 'preparo.txt', tamanho: txtMd.length, id_envio: idEnvAg } });
  const eAgPt = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: idEnvAg, inicio: 0, dados: txtMd.toString('base64') } });
  const eRe = prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sReal, nome: 'real.txt', tamanho: txtMd.length, id_envio: idEnvRe } });
  const eRePt = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: idEnvRe, inicio: 0, dados: txtMd.toString('base64') } });
  const eFa = prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sFalta, nome: 'f.txt', tamanho: 12, id_envio: uid('envfa') } });
  const eCa = prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sCanc, nome: 'c.txt', tamanho: 12, id_envio: uid('envca') } });
  const eEn = prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sEngano, nome: 'e.txt', tamanho: 12, id_envio: uid('enven') } });
  ok('B3. profEnvioIniciar aceita agendada e realizada (concluindo upload .txt), e rejeita falta, cancelada e engano',
    eAg.ok === true && eAgPt.ok === true && eAgPt.concluido === true &&
    eRe.ok === true && eRePt.ok === true && eRePt.concluido === true &&
    eFa.ok === false && eCa.ok === false && eEn.ok === false,
    { eAg: eAg.ok, eAgPt: eAgPt.ok, eFa, eCa, eEn });

  // 3) profGerarNotasIA
  const gnAg = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: sAgHoje, modelo: 'TCC', id_envio: uid('gnag'), blocos: [{ k: 'nextSteps', t: 'Próximos passos' }] } });
  const gnRe = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: sReal, modelo: 'TCC', id_envio: uid('gnre'), blocos: [{ k: 'nextSteps', t: 'Próximos passos' }] } });
  const gnFa = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: sFalta, modelo: 'TCC', id_envio: uid('gnfa') } });
  const gnCa = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: sCanc, modelo: 'TCC', id_envio: uid('gnca') } });
  const gnEn = prof('profGerarNotasIA', { siglaPaciente: P1, dados: { sessao_id: sEngano, modelo: 'TCC', id_envio: uid('gnen') } });
  ok('B4. profGerarNotasIA aceita agendada e realizada, e rejeita falta, cancelada e engano',
    gnAg.ok === true && Array.isArray(gnAg.blocos) &&
    gnRe.ok === true && Array.isArray(gnRe.blocos) &&
    gnFa.ok === false && gnCa.ok === false && gnEn.ok === false,
    { gnAg: gnAg.ok, gnRe: gnRe.ok, gnFa, gnCa, gnEn });

  // 4) profBuscarMeetSessao
  const abaSes = h.ctrl.getSheetByName('Sessoes');
  const idxMeet = h.cab(abaSes).indexOf('meet_space') + 1;
  abaSes.getRange(h.linhaDe(abaSes, 'id', sAgFut), idxMeet).setValue('spaces/spAg21150');
  abaSes.getRange(h.linhaDe(abaSes, 'id', sReal), idxMeet).setValue('spaces/spRe21150');
  D.docsMd['gdoc-ag-21150'] = '# Transcrição\n[00:00:15] Terapeuta: Início da sessão.\n[00:00:25] Paciente: Tudo pronto.';
  D.conferences['spaces/spAg21150'] = [{
    name: 'conferenceRecords/crAg21150', startTime: '2027-01-06T18:00:00Z',
    smartNotes: [{ state: 'FILE_GENERATED', docsDestination: { document: 'gdoc-ag-21150' } }]
  }];
  D.conferences['spaces/spRe21150'] = [{
    name: 'conferenceRecords/crRe21150', startTime: '2026-12-23T13:00:00Z',
    smartNotes: [{ state: 'FILE_GENERATED', docsDestination: { document: 'gdoc-ag-21150' } }]
  }];
  const mAg = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: sAgFut, id_envio: uid('mag') } });
  const mRe = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: sReal, id_envio: uid('mre') } });
  const mFa = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: sFalta, id_envio: uid('mfa') } });
  const mCa = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: sCanc, id_envio: uid('mca') } });
  const mEn = prof('profBuscarMeetSessao', { siglaPaciente: P1, dados: { sessao_id: sEngano, id_envio: uid('men') } });
  ok('B5. profBuscarMeetSessao aceita agendada e realizada, e rejeita falta, cancelada e engano',
    mAg.ok === true && mAg.importado === true &&
    mRe.ok === true && mRe.importado === true &&
    mFa.ok === false && mCa.ok === false && mEn.ok === false,
    { mAg: mAg.ok, mRe: mRe.ok, mFa, mCa, mEn });

  // 5) profGerarQuadroIa e profSalvarQuadro (escopo === 'sessao')
  const qAg = prof('profGerarQuadroIa', { siglaPaciente: P1, dados: { sessao_id: sAgHoje, modelo: 'ciclo_manutencao', modo: 'agora', id_envio: uid('qag') } });
  const qRe = prof('profGerarQuadroIa', { siglaPaciente: P1, dados: { sessao_id: sReal, modelo: 'ciclo_manutencao', modo: 'agora', id_envio: uid('qre') } });
  const qFa = prof('profGerarQuadroIa', { siglaPaciente: P1, dados: { sessao_id: sFalta, modelo: 'ciclo_manutencao', modo: 'agora', id_envio: uid('qfa') } });
  const qCa = prof('profGerarQuadroIa', { siglaPaciente: P1, dados: { sessao_id: sCanc, modelo: 'ciclo_manutencao', modo: 'agora', id_envio: uid('qca') } });
  const sqFa = prof('profSalvarQuadro', { siglaPaciente: P1, dados: { operacao: 'criar', escopo: 'sessao', sessao_id: sFalta, modelo: 'mapa_clinico', titulo: 'Bloq', doc: {}, id_envio: uid('sqfa') } });
  ok('B6. profGerarQuadroIa e profSalvarQuadro (escopo sessao) aceitam agendada e realizada, e rejeitam falta e cancelada',
    qAg.ok === true && qRe.ok === true && qFa.ok === false && qCa.ok === false && sqFa.ok === false,
    { qAg: qAg.ok, qRe: qRe.ok, qFa, qCa, sqFa });

  // 6) Guarda Ética Inegociável CFP 001/2009: profSalvarEvolucao e profGerarEvolucaoIA
  const camposEvo = { tipo: 'Acompanhamento', registro: 'Atendimento.', demanda: 'Ansiedade.', evolucao: 'Boa evolução.', procedimentos: 'TCC.', encaminhamentos: '' };
  const evAg = prof('profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: sAgHoje, base: '', id_envio: uid('evag'), campos: camposEvo } });
  const evFa = prof('profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: sFalta, base: '', id_envio: uid('evfa'), campos: camposEvo } });
  const evCa = prof('profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: sCanc, base: '', id_envio: uid('evca'), campos: camposEvo } });
  const evEn = prof('profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: sEngano, base: '', id_envio: uid('even'), campos: camposEvo } });
  const evRe = prof('profSalvarEvolucao', { siglaPaciente: P1, dados: { sessao_id: sReal, base: '', id_envio: uid('evre'), campos: camposEvo } });

  const geAg = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: sAgHoje, tipo: 'Acompanhamento', id_envio: uid('geag') } });
  const geFa = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: sFalta, tipo: 'Acompanhamento', id_envio: uid('gefa') } });
  const geCa = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: sCanc, tipo: 'Acompanhamento', id_envio: uid('geca') } });
  const geEn = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: sEngano, tipo: 'Acompanhamento', id_envio: uid('geen') } });
  const geRe = prof('profGerarEvolucaoIA', { siglaPaciente: P1, dados: { sessao_id: sReal, tipo: 'Acompanhamento', id_envio: uid('gere') } });

  ok('B7. CFP 001/2009 inegociável: profSalvarEvolucao e profGerarEvolucaoIA rejeitam agendada, falta, cancelada e engano, aceitando APENAS realizada',
    evAg.ok === false && evFa.ok === false && evCa.ok === false && evEn.ok === false && evRe.ok === true &&
    geAg.ok === false && geFa.ok === false && geCa.ok === false && geEn.ok === false && geRe.ok === true,
    { evAg, evRe: evRe.ok, geAg, geRe: geRe.ok });
});

/* ============================================================
   C. PRESERVAÇÃO SOMENTE-LEITURA (agendada -> falta) E CORTE TEMPORAL BACKEND
   ============================================================ */
let envioPreservadoId = '';
tenta('C. Preservação somente-leitura e janela inter-sessões', () => {
  // Gravar nota, envio e quadro enquanto sTransicao está agendada
  const rNt = prof('profSalvarNotas', {
    siglaPaciente: P1,
    dados: { sessao_id: sTransicao, base: '', modelo: 'TCC', id_envio: uid('nttr'), blocos: [{ k: 'summary', t: 'Preparo pré-sessão', h: '<p>Roteiro preparado antes da falta.</p>', p: false }] }
  });
  const idEnvTr = uid('envtr');
  const bufTr = Buffer.from('Anotação anexada antes da falta do paciente.', 'utf8');
  prof('profEnvioIniciar', { siglaPaciente: P1, dados: { sessao_id: sTransicao, nome: 'anexo_previo.txt', tamanho: bufTr.length, id_envio: idEnvTr } });
  const rPtTr = prof('profEnvioParte', { siglaPaciente: P1, dados: { envio: idEnvTr, inicio: 0, dados: bufTr.toString('base64') } });
  envioPreservadoId = (rPtTr.envios && rPtTr.envios[0] && rPtTr.envios[0].id) || ('en-' + idEnvTr);
  const rQdTr = prof('profSalvarQuadro', {
    siglaPaciente: P1,
    dados: { operacao: 'criar', escopo: 'sessao', sessao_id: sTransicao, modelo: 'mapa_clinico', titulo: 'Mapa pré-sessão', doc: { blocos: [{ id: 'b1', categoria: 'narrativa', titulo: 'Foco', conteudo: 'Tema' }], arestas: [] }, id_envio: uid('qdtr') }
  });

  // Agora marcar sTransicao como falta
  const rFalta = prof('profMarcarSituacao', { id: sTransicao, situacao: 'falta', periodo: PER });
  ok('C1. Sessão agendada com nota, envio e mapa transiciona para falta sem apagar registros no banco',
    rNt.ok === true && rPtTr.ok === true && rQdTr.ok === true && rFalta.ok === true);

  // Tentar editar/remover após virar falta -> tudo bloqueado (somente-leitura)
  const mutNt = prof('profSalvarNotas', {
    siglaPaciente: P1,
    dados: { sessao_id: sTransicao, base: rNt.notas.id, modelo: 'TCC', id_envio: uid('ntbloq'), blocos: [{ k: 'summary', t: 'Tentativa', h: '<p>Editar falta</p>', p: false }] }
  });
  const mutRmEnv = prof('profRemoverEnvio', { siglaPaciente: P1, id: envioPreservadoId });
  const mutQd = prof('profSalvarQuadro', {
    siglaPaciente: P1,
    dados: { operacao: 'salvar', id: rQdTr.quadro.id, revisao_base: '1', titulo: 'Alterado', doc: {}, id_envio: uid('qdbloq') }
  });
  // Leitura histórica continua 100% liberada
  const lerEnv = prof('profLerEnvio', { siglaPaciente: P1, id: envioPreservadoId, modo: 'texto' });
  const lerAg = prof('profLerAgenda', Object.assign({ siglaPaciente: P1 }, PER));

  ok('C2. Após virar falta, novas mutações de nota/envio/mapa são recusadas, mas profLerEnvio e profLerAgenda preservam 100% da leitura histórica',
    mutNt.ok === false && mutRmEnv.ok === false && mutQd.ok === false &&
    lerEnv.ok === true && lerEnv.texto.indexOf('antes da falta') !== -1 &&
    !!(lerAg.notas && lerAg.notas[sTransicao]) &&
    Array.isArray(lerAg.envios && lerAg.envios[sTransicao]) && lerAg.envios[sTransicao].length === 1,
    { mutNt, mutRmEnv, mutQd, lerEnv: lerEnv.ok });
});

/* ============================================================
   D. MODELAGEM FRONTEND (s.n = null, #null ZERO, CONSOLIDADO, CORTE TEMPORAL, BLOQUEIO FUTURO & OS-UX-06)
   ============================================================ */
tenta('D. Modelagem prtDados_, corte temporal VAC-024, bloqueio futuro e Agenda Editorial', () => {
  const lerAg = prof('profLerAgenda', Object.assign({ siglaPaciente: P1 }, PER));

  // Extrair funções reais do Prontuário e Agenda do index-dev.html em sandbox VM
  const blocoPrt = extrairBlocoEntre('function prtSessaoTemRegistro_(', 'function prtArqCompContarSigla_(');
  const blocoSessaoHtml = extrairBlocoEntre('function vmcPartesBrtDeDate_(', 'function prtAba_(');
  const blocoListaHtml = extrairBlocoEntre('function prtTopoHtml_(', 'function vmcPartesBrtDeDate_(');
  const blocoEvoHtml = extrairBlocoEntre('function prtConfirmarMarcarRealizada_(', 'function prtEvoIdent_(');
  const blocoTeto = extrairBlocoEntre('function prtTetoSessaoBrt_(', 'function prtPrepAbrirAutoFicha_(');
  const blocoConsol = extrairBlocoEntre('function prtConsolSessoesFiltradas_(', 'function prtConsolCompletudeInfo_(');
  const blocoSemClinica = extrairBlocoEntre('function calRenderSemanaClinica_()', '/* Abre a tela da Agenda');

  let ultimoModalConfirma = null;
  const domEls = { calSemanaClinicaBox: { innerHTML: '' } };
  const sandbox = vm.createContext({
    Date: DataFixa,
    Intl,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
    parseInt,
    isNaN,
    PRT_DIAS_ANTES: 7,
    HIS_DIAS: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
    ESC_ESCALAS: { PHQ9: { nome: 'PHQ-9' } },
    PRT_CONSOL: { modoPeriodo: 'todas', de: '', ate: '' },
    HIS: { sigla: P1, dados: lerAg },
    PROF_PACIENTE_SEL: {
      sigla: P1,
      nome: 'Caso P1 Onda Dois',
      escalas: [
        { instrumento: 'PHQ9', data_aplicacao: '2026-12-22', timestamp: '2026-12-22T12:00:00-03:00' },
        { instrumento: 'PHQ9', data_aplicacao: '2026-12-30', timestamp: '2026-12-30T13:30:00-03:00' }
      ]
    },
    PRT: {
      sigla: P1, vista: 'sessao', id: sAgHoje, aba: 'prep', ocultarDados: false, modoFocado: false,
      origemDiretaSecao: 'sec-prof-agenda-cal', rascunhos: {}, evoRevisar: {}, salvando: false,
      gerandoIA: '', conferindoBatch: '', msg: null, notas: {}
    },
    CAL_SESSOES: [
      { id: sReal, data: '2026-12-28', hora: '10:00', duracao_min: 60, estado: 'realizada', confirmada: true, local: '' },
      { id: sAgHoje, data: '2026-12-30', hora: '16:00', duracao_min: 60, estado: 'agendada', confirmada: false, local: '' },
      { id: 'sag-conf', data: '2026-12-31', hora: '11:00', duracao_min: 60, estado: 'agendada', confirmada: true, local: '' }
    ],
    CAL_GRADE_JANELAS: {
      1: [{ inicio: '10:00', fim: '12:00', modalidade: 'ambas' }],
      3: [{ inicio: '16:00', fim: '18:00', modalidade: 'ambas' }],
      4: [{ inicio: '11:00', fim: '12:00', modalidade: 'ambas' }]
    },
    CAL_FILTRO: {},
    calDataRef: new DataFixa('2026-12-30T12:00:00-03:00'),
    AGE: { agenda: { config: { duracao_slot_min: 60 }, bloqueios: [] } },
    document: { getElementById: id => domEls[id] || null },
    esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    prtSensivel_: s => s,
    prtNotaVazia_: hStr => !String(hStr || '').replace(/<[^>]*>/g, '').trim(),
    qdrQuadrosDoPaciente_: () => lerAg.quadros_clinicos || [],
    ageIso_: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
    ageMin_: hr => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hr || '')); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 0; },
    calSegundaDaSemana_: d => { const r = new DataFixa(d); const dif = (r.getDay() + 6) % 7; r.setDate(r.getDate() - dif); return r; },
    lemHojeIso_: () => '2026-12-30',
    lemDataBR_: iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (m[3] + '/' + m[2] + '/' + m[1]) : String(iso || ''); },
    lemDiaDaSemana_: iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? new DataFixa(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay() : 0; },
    prtConsHtml_: () => '<div>cons</div>',
    prtPrepHtml_: () => '<div>prep</div>',
    prtNotasHtml_: () => '<div>notas</div>',
    prtEnvioHtml_: () => '<div>envio</div>',
    prtMetasHtml_: () => '<div>metas</div>',
    prtQuadroHtml_: () => '<div>quadro</div>',
    prtEscalasHtml_: () => '<div>escalas</div>',
    prtFonteMudouBannerHtml_: () => '',
    prtEvoDesatualizadaBannerHtml_: () => '',
    prtBatchBannerHtml_: () => '',
    prtBotaoMenuIAHtml_: () => '<button>IA</button>',
    prtEvoPendenciasCfp_: () => [],
    prtQuandoBR_: s => String(s || ''),
    prtEvoDocHtml_: () => '<div>doc</div>',
    prtEvoEditorHtml_: () => '<div>ed</div>',
    prtDataHoraLocalMs_: (dStr, hStr, tsStr) => {
      const iso = String(dStr || (tsStr ? tsStr.slice(0, 10) : '')).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
      const hhmm = /^\d{2}:\d{2}/.test(String(hStr || '')) ? String(hStr).slice(0, 5) : (tsStr && /T(\d{2}:\d{2})/.test(tsStr) ? RegExp.$1 : '');
      const ms = hhmm ? Real.parse(iso + 'T' + hhmm + ':00-03:00') : Real.parse(iso + 'T00:00:00-03:00');
      return { iso, hhmm, temHora: !!hhmm, ms };
    },
    prtSessaoAtual_: () => sandbox.prtBuscarSessao_(sandbox.prtDados_(P1), sandbox.PRT.id),
    prtRender_: () => {},
    abrirModalConfirma: cfg => { ultimoModalConfirma = cfg; },
    fecharModalConfirma: () => {},
    chamarServidor: async () => ({ ok: true }),
    agePeriodo_: () => PER,
    ageAplicar_: () => {},
    prtEvoEscrever_: () => {},
    hisCarregar_: () => {},
    iniLerQuieto: async () => ({ ok: true })
  });

  vm.runInContext([blocoPrt, blocoListaHtml, blocoSessaoHtml, blocoEvoHtml, blocoTeto, blocoConsol, blocoSemClinica].join('\n'), sandbox);

  const dadosPrt = sandbox.prtDados_(P1);
  ok('D1. prtDados_ numera exclusivamente realizadas (#1..#N), atribui s.n === null às agendadas e preserva falta com registro prévio como somenteLeitura',
    dadosPrt.realizadas.length === 1 && dadosPrt.realizadas[0].id === sReal && dadosPrt.realizadas[0].n === 1 &&
    dadosPrt.agendadas.length === 2 && dadosPrt.agendadas.every(x => x.n === null && x.somenteLeitura === false) &&
    dadosPrt.preservadas.length === 1 && dadosPrt.preservadas[0].id === sTransicao && dadosPrt.preservadas[0].n === null && dadosPrt.preservadas[0].somenteLeitura === true &&
    dadosPrt.outras.every(x => x.id !== sTransicao && x.id !== sEngano),
    {
      realizadas: dadosPrt.realizadas.map(x => ({ id: x.id, n: x.n })),
      agendadas: dadosPrt.agendadas.map(x => ({ id: x.id, n: x.n })),
      preservadas: dadosPrt.preservadas.map(x => ({ id: x.id, n: x.n, sl: x.somenteLeitura }))
    });

  const htmlLista = sandbox.prtListaHtml_(dadosPrt);
  const sesAgObj = dadosPrt.agendadas.find(x => x.id === sAgHoje);
  const sesPresObj = dadosPrt.preservadas[0];
  const htmlSesAg = sandbox.prtSessaoHtml_(dadosPrt, sesAgObj);
  const htmlSesPres = sandbox.prtSessaoHtml_(dadosPrt, sesPresObj);
  ok('D2. Zero ocorrência de #null, #undefined ou #0 em prtListaHtml_ e prtSessaoHtml_ (cabeçalho "Sessão agendada · <Dia>, DD/MM/AAAA às HH:MM" + banner somente-leitura)',
    !/#null|#undefined|Sessão null|Sessão undefined|#0\b/i.test(htmlLista + htmlSesAg + htmlSesPres) &&
    htmlSesAg.includes('Sessão agendada · Quarta, 30/12/2026 às 16:00') &&
    htmlSesPres.includes('prtBannerSomenteLeitura') &&
    htmlLista.includes('prtGrupoAgendadas') &&
    htmlLista.includes('prtGrupoPreservadas'));

  const consol = sandbox.prtConsolSessoesFiltradas_(P1);
  ok('D3. Prontuário Consolidado (OBS-23) exclui estritamente sessões agendadas e faltas/canceladas preservadas',
    consol.length === 1 && consol[0].id === sReal && consol[0].n === 1,
    consol);

  // Corte temporal VAC-024:
  // sReal foi em 2026-12-23 10:00 -> escala/evento de 2026-12-30 13:30 NÃO entra em sReal, mas ENTRA em sAgHoje (e também numa agendada pendente de 2026-12-29!)
  const sesRealObj = dadosPrt.realizadas[0];
  const sesAgPendente = { id: 'sag-pend', data: '2026-12-29', hora: '09:00', estado: 'agendada' };
  const entraEmRealPassada = sandbox.prtDentroJanela_(null, sesRealObj, '2026-12-30', '13:30', '2026-12-30T13:30:00-03:00');
  const entraEmAgHoje = sandbox.prtDentroJanela_(sesRealObj, sesAgObj, '2026-12-30', '13:30', '2026-12-30T13:30:00-03:00');
  const entraEmAgPendente = sandbox.prtDentroJanela_(sesRealObj, sesAgPendente, '2026-12-30', '13:30', '2026-12-30T13:30:00-03:00');
  ok('D4. Corte temporal VAC-024: sessão realizada passada mantém corte estrito <= fimDaSessao(s), enquanto agendada inclui registros até max(fimDaSessao(s), agora_BRT)',
    entraEmRealPassada === false && entraEmAgHoje === true && entraEmAgPendente === true,
    { entraEmRealPassada, entraEmAgHoje, entraEmAgPendente });

  // Bloqueio de "Marcar sessão como Realizada" no futuro (sAgFut = 2027-01-06 > 2026-12-30) vs hoje (sAgHoje = 2026-12-30)
  const sesAgFutObj = dadosPrt.agendadas.find(x => x.id === sAgFut);
  sandbox.PRT.aba = 'evo';
  const htmlEvoFut = sandbox.prtEvoHtml_(sesAgFutObj);
  const htmlEvoHoje = sandbox.prtEvoHtml_(sesAgObj);

  ultimoModalConfirma = null;
  sandbox.PRT.id = sAgFut;
  sandbox.prtConfirmarMarcarRealizada_();
  const bloqueouFuturoJs = ultimoModalConfirma === null && !!(sandbox.PRT.msg && sandbox.PRT.msg.erro);

  sandbox.PRT.msg = null;
  sandbox.PRT.id = sAgHoje;
  sandbox.prtConfirmarMarcarRealizada_();
  const abriuConfirmaHoje = !!(ultimoModalConfirma && ultimoModalConfirma.titulo === 'Marcar sessão como Realizada?');

  ok('D5. Botão "Marcar sessão como Realizada" nasce disabled + bloqueado por guarda JS quando s.data > hoje_BRT e abre #modalConfirma quando s.data <= hoje_BRT',
    htmlEvoFut.includes('id="prtEvoBloqFuturo"') &&
    /id="prtBtnMarcarRealizada"[^>]*disabled/.test(htmlEvoFut) &&
    !/id="prtBtnMarcarRealizada"[^>]*disabled/.test(htmlEvoHoje) &&
    bloqueouFuturoJs === true &&
    abriuConfirmaHoje === true,
    { bloqueouFuturoJs, abriuConfirmaHoje });

  // OS-UX-06: Semana clínica local + zero tarjas 6px na Agenda + cápsula Dia|Semana|Mês + localStorage puro
  sandbox.calRenderSemanaClinica_();
  const htmlSem = domEls.calSemanaClinicaBox.innerHTML;
  // Grade total na semana (hoje = Qua 2026-12-30 12:00): Seg 28/12 já passou (0 livres) + Qua 2h (16:00 ocupada, 17:00 livre = 1 livre) + Qui 1h (1 ocupada = 0 livres) => 1 vaga livre futura (21.24.0 desconta passados), 2 agendadas, 1 realizada, 1 pendente confirmação
  ok('D6. Semana clínica calcula localmente 100% sobre CAL_SESSOES + CAL_GRADE_JANELAS descontando horários já passados (2 agendadas, 1 realizada, 1 vaga livre futura, 1 pendente)',
    htmlSem.includes('id="calSemKpiAg">2<') &&
    htmlSem.includes('id="calSemKpiReal">1<') &&
    htmlSem.includes('id="calSemKpiVagas">1<') &&
    htmlSem.includes('id="calSemKpiPend">1<'),
    htmlSem);

  const temTarja6pxAgenda = /\.(cal-mini|cal-legenda|cal-header)\b[^}]*border-left:\s*6px/.test(html);
  const temCapsulaDiaSemMes = html.includes('id="calBtnDia"') && html.includes('id="calBtnSemana"') && html.includes('id="calBtnMes"') && html.includes('class="cal-seg-visao"');
  const escritasLs = html.match(/localStorage\.setItem\([^)]+\)/g) || [];
  ok('D7. OS-UX-06: zero border-left: 6px em .cal-mini/.cal-legenda/.cal-header, cápsula Dia|Semana|Mês presente e localStorage restrito a vmc_tema e vmc_cal_lat_recolhida',
    temTarja6pxAgenda === false &&
    temCapsulaDiaSemMes === true &&
    escritasLs.every(x => x.includes("'vmc_tema'") || x.includes("'vmc_cal_lat_recolhida'")));

  // E. Hotfix Pós-QA VAC-027 (P1-A, P1-B, P1-C, P2-A, P2-B, P2-C)
  const blocoDiar = extrairBlocoEntre('function prtDiarHtml_(', '/* Word e PDF:');
  const blocoRemover = extrairBlocoEntre('function prtEnvioRemover_(', 'async function prtEnvioBuscarMeet_(');
  const blocoSessaoAtual = extrairBlocoEntre('function prtSessaoAtual_(', 'function prtQuandoBR_(');
  const blocoQdrCard = extrairBlocoEntre('function qdrMapaSessaoSomenteLeitura_(', '/* ---- 3. Visão Global');
  const blocoGasCard = extrairBlocoEntre('function gasCardResumoHtml_(', '/* ---- Gráficos SVG Nativos');
  const blocoFmtSem = extrairBlocoEntre('function calFmtDia_(', '/* ---------- Renderização da grade');

  sandbox.PRT.envio = {
    verTexto: 'env-diar-1',
    salvandoDiar: false,
    ocultarCurtas: false,
    buscaDiar: '',
    remover: 'env-diar-1',
    alertas: {},
    editDiar: {},
    diarSuja: {},
    diarizacoes: {
      'env-diar-1': {
        origem: 'audio',
        estatisticas: { profissional_pct: 45, paciente_pct: 50, silencio_pct: 5 },
        turnos: [{ falante: 'Profissional', texto: 'Turno preservado.' }]
      }
    }
  };
  sandbox.prtDiarAtiva_ = id => sandbox.PRT.envio.diarizacoes[id] || null;
  sandbox.prtDiarSujo_ = id => !!sandbox.PRT.envio.diarSuja[id];
  sandbox.prtCapturaDataHora_ = () => '28/12/2026 às 14:00';
  sandbox.prtDiarNomePacienteCurto_ = () => 'Paciente';
  sandbox.prtMeetNotasHtml_ = () => '';
  sandbox.prtDiarListaHtml_ = () => '<li>turno</li>';
  sandbox.prtRender_ = () => {};
  sandbox.QDR_PROF = { sigla: P1, ocultarDados: false };
  sandbox.qdrVoltaCodificar_ = () => 'sec-prof-prontuario||quadro';
  sandbox.qdrGradeExtrasNome_ = () => [];
  sandbox.prtMascararSeOculto_ = s => s;
  sandbox.qdrEhModoMapaCanvas_ = m => m === 'mapa_clinico';
  sandbox.qdrSeloAcessoHtml_ = () => '<span>Privado</span>';
  sandbox.gasOcultoProf_ = () => false;
  sandbox.gasSensivel_ = s => String(s || '');
  sandbox.gasRecorrenciaPaciente_ = () => '';
  sandbox.prtQuantas_ = (n, s1, s2) => n + ' ' + (n === 1 ? s1 : s2);
  sandbox.gasStatusRot_ = () => 'Ativo';
  sandbox.gasSeloFaixaCls_ = () => 'gas-selo';
  sandbox.gasDeltaTxt_ = () => '+5';
  sandbox.gasSvgMiniTScore_ = () => '<svg></svg>';
  sandbox.CAL_MESES_NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  vm.runInContext(
    blocoSessaoAtual + '\n' + blocoDiar + '\n' + blocoRemover + '\n' + blocoQdrCard + '\n' + blocoGasCard + '\n' + blocoFmtSem,
    sandbox
  );

  sandbox.PRT.id = sTransicao;
  const htmlDiarSoLeit = sandbox.prtDiarHtml_({ id: 'env-diar-1', enviado_em: '2026-12-28 14:00' });
  sandbox.PRT.envio.remover = '';
  sandbox.prtEnvioRemover_('env-diar-1');
  sandbox.prtDiarInverter_();
  sandbox.prtDiarTrocarFalante_(0);
  sandbox.prtDiarEditarTexto_(0, 'Alterado');
  ok('E1. VAC-027 (P1-A): prtDiarHtml_ em sessão preservada somente-leitura suprime #prtTrExcluir, #prtDiarSalvar, #prtDiarInverter e #prtEnvioConfirma, e bloqueia handlers de mutação',
    sandbox.prtSessaoEhSomenteLeitura_() === true &&
    !htmlDiarSoLeit.includes('id="prtTrExcluir"') &&
    !htmlDiarSoLeit.includes('id="prtDiarSalvar"') &&
    !htmlDiarSoLeit.includes('id="prtDiarInverter"') &&
    !htmlDiarSoLeit.includes('id="prtEnvioConfirma"') &&
    htmlDiarSoLeit.includes('id="prtDiarCopiar"') &&
    htmlDiarSoLeit.includes('id="prtDiarExportar"') &&
    sandbox.PRT.envio.remover === '' &&
    !sandbox.PRT.envio.diarSuja['env-diar-1'],
    { htmlDiarSoLeit: htmlDiarSoLeit.slice(0, 260) });

  const htmlQdrSoLeit = sandbox.qdrCardResumoProfHtml_(
    P1,
    { id: 'qdr-pres-1', titulo: 'Mapa pré-sessão', modelo: 'mapa_clinico', modelo_nome: 'Mapa clínico', escopo: 'sessao', sessao_id: sTransicao, revisao: 1 },
    { secao: 'sec-prof-prontuario', sessaoId: sTransicao, aba: 'quadro' },
    sTransicao,
    true
  );
  const htmlGasSoLeit = sandbox.gasCardResumoHtml_(
    P1,
    { id: 'gas-1', titulo: 'Plano ativo', status: 'ativo', metas_ativas_count: 2, t_inicial: 40, t_atual: 50, delta_t: 10, ultimos_t: [] },
    { secao: 'sec-prof-prontuario', sessaoId: sTransicao, aba: 'metas' },
    true,
    true
  );
  ok('E2. VAC-027 (P1-B): qdrCardResumoProfHtml_ e gasCardResumoHtml_ em sessão somente-leitura suprimem Abrir Studio, Registrar na Evolução, Avaliar em sessão e Duplicar',
    htmlQdrSoLeit.includes('Ver mapa') &&
    !htmlQdrSoLeit.includes('Abrir Studio') &&
    !htmlQdrSoLeit.includes('Registrar na Evolução') &&
    htmlGasSoLeit.includes('Abrir plano') &&
    !htmlGasSoLeit.includes('Avaliar em sessão') &&
    !htmlGasSoLeit.includes('Duplicar'),
    { htmlQdrSoLeit, htmlGasSoLeit });

  const cssPopFixed = /\.cal-leg-pop\{[^}]*position:\s*fixed;[^}]*inset:\s*auto;/.test(html);
  const temToggleListener = /function calLegendaPopInstalar_\([\s\S]*?pop\.addEventListener\('toggle'/.test(html);
  const temSyncLocLegenda = /function locLegenda_\([\s\S]*?calLegendaPopCorpo[\s\S]*?setAttribute\('aria-pressed'/.test(html);
  ok('E3. VAC-027 (P1-C + P2-A + P2-B): #calLegendaPop usa position:fixed + inset:auto, listener nativo toggle e sincronização aria-pressed em tempo real dentro de locLegenda_',
    cssPopFixed === true && temToggleListener === true && temSyncLocLegenda === true,
    { cssPopFixed, temToggleListener, temSyncLocLegenda });

  const perViradaAno = sandbox.calFormatarPeriodoSemana_(new DataFixa(2026, 11, 28), new DataFixa(2027, 0, 3));
  const perViradaMes = sandbox.calFormatarPeriodoSemana_(new DataFixa(2027, 0, 25), new DataFixa(2027, 0, 31));
  const perCruzouMes = sandbox.calFormatarPeriodoSemana_(new DataFixa(2027, 0, 25), new DataFixa(2027, 1, 1));
  ok('E4. VAC-027 (P2-C): calFormatarPeriodoSemana_ formata limpamente virada de ano ("28/12/2026 – 03/01/2027"), virada de mês ("25/01 – 01/02/2027") e mesmo mês ("25 – 31 de janeiro, 2027")',
    perViradaAno === '28/12/2026 – 03/01/2027' &&
    perCruzouMes === '25/01 – 01/02/2027' &&
    perViradaMes === '25 – 31 de janeiro, 2027',
    { perViradaAno, perCruzouMes, perViradaMes });

  // F. Pacote 21.20.0.2 — Hotfix UX/UI #ageModal (.age-pac-acoes + simetria 50%/50% e compensação de scrollbar em #ageAcoes)
  const blocoOnde = extrairBlocoEntre('function ageOndePartes_(', '/* 14.17 — bloco "Sessões de hoje"');
  const blocoGutter = extrairBlocoEntre('function ageSincronizarGutterRodape_(', 'function ageRenderInterno_(');
  const blocoSecao = extrairBlocoEntre('var AGE_SEC_FECHADAS = {};', '/* 14.25: o lápis abre');
  sandbox.locDe_ = () => null;
  sandbox.AGE_AVISOS = [];
  sandbox.ageAvisoMsg_ = () => null;
  sandbox.ageQuandoFaixa_ = () => '30/12 · 14:00';
  vm.runInContext(blocoOnde + '\n' + blocoGutter + '\n' + blocoSecao, sandbox);

  const ondeOnline = sandbox.ageOndePartes_({ estado: 'agendada', meet_link: 'https://meet.google.com/abc-defg-hij' }, true);
  const ondePres = sandbox.ageOndePartes_({ estado: 'agendada', endereco: 'Av. Paulista, 1000', mapa: 'https://maps.google.com/?q=1000' }, true);
  const ondeReal = sandbox.ageOndePartes_({ estado: 'realizada', meet_link: 'https://meet.google.com/abc-defg-hij' }, true);
  const htmlOndeLegado = sandbox.ageOndeHtml_({ estado: 'agendada', endereco: 'Av. Paulista, 1000', mapa: 'https://maps.google.com/?q=1000' }, false);

  const pacDivNoRender = /paciente\s*=\s*'<div class="age-pac">[\s\S]*?'<\/div>';/.exec(html);
  const pacSemBtnProntuario = !!(pacDivNoRender && !pacDivNoRender[0].includes('ageBtnAbrirProntuario') && pacDivNoRender[0].includes('ageBtnEditarPac'));
  const cssGridPacAcoes = /\.age-pac-acoes,\.age-onde\.age-pac-acoes\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/.test(html);
  const cssMobilePacAcoes = /@media\(max-width:440px\)\{\.age-pac-acoes,\.age-onde\.age-pac-acoes\{grid-template-columns:1fr;\}\}/.test(html);

  ok('F1. Pacote 21.20.0.2: #ageBtnAbrirProntuario desacoplado de .age-pac e agrupado em .age-pac-acoes (CSS Grid 2 colunas + colapso <= 440px + ageOndePartes_/ageOndeHtml_ retrocompatíveis)',
    pacSemBtnProntuario === true &&
    cssGridPacAcoes === true &&
    cssMobilePacAcoes === true &&
    ondeOnline.temOnde === true && ondeOnline.endereco === '' && ondeOnline.botoes.includes('id="ageBtnMeet"') && ondeOnline.botoes.includes('data-sala="copiar"') &&
    ondePres.temOnde === true && ondePres.endereco.includes('class="age-onde-end"') && ondePres.botoes.includes('id="ageBtnMapa"') &&
    ondeReal.temOnde === false && ondeReal.botoes === '' &&
    htmlOndeLegado.includes('<div class="age-onde"><span class="age-onde-end">Endereço: Av. Paulista, 1000</span><a class="prof-lem-btn" id="ageBtnMapa"'),
    { pacSemBtnProntuario, cssGridPacAcoes, cssMobilePacAcoes, ondeOnline, ondePres, ondeReal });

  const cssRodapeSimetrico =
    /\.age-card \.p5-modal-acoes\{[^}]*border-top:\s*1px solid var\(--c-line\);[^}]*padding:\s*14px 22px 18px;/.test(html) &&
    /\.age-card \.p5-modal-acoes \.p5-btn\{[^}]*flex:\s*1 1 0;[^}]*min-width:\s*0;/.test(html);

  let modalAberto = true;
  let qtdBotoesRodape = 2;
  const classesRodape = new Set();
  const mockModal = { classList: { contains: c => c === 'show' && modalAberto } };
  const mockCorpo = { offsetWidth: 480, clientWidth: 465 };
  const mockAcoes = {
    style: { paddingRight: '' },
    querySelectorAll: sel => (sel === '.p5-btn' ? new Array(qtdBotoesRodape).fill({}) : []),
    classList: {
      toggle: (c, v) => { if (v) classesRodape.add(c); else classesRodape.delete(c); },
      contains: c => classesRodape.has(c)
    }
  };
  const mockSecResPac = { textContent: '' };
  const getByIdOrig = sandbox.document.getElementById;
  sandbox.document.getElementById = id => {
    if (id === 'ageModal') return mockModal;
    if (id === 'ageCorpo') return mockCorpo;
    if (id === 'ageAcoes') return mockAcoes;
    if (id === 'ageSecRes_pac') return mockSecResPac;
    return getByIdOrig ? getByIdOrig(id) : null;
  };

  sandbox.ageSincronizarGutterRodape_();
  const padComScroll = mockAcoes.style.paddingRight;
  const tem3Com2 = mockAcoes.classList.contains('tem-3-acoes');

  qtdBotoesRodape = 3;
  mockCorpo.clientWidth = 480;
  sandbox.ageSincronizarGutterRodape_();
  const padSemScroll = mockAcoes.style.paddingRight;
  const tem3Com3 = mockAcoes.classList.contains('tem-3-acoes');

  mockCorpo.clientWidth = 465;
  modalAberto = false;
  sandbox.ageSincronizarGutterRodape_();
  const padModalFechado = mockAcoes.style.paddingRight;

  sandbox.AGE = { p: { nome: 'Paciente Demonstração Clínica', sessao: null } };
  sandbox.PRT.ocultarDados = true;
  sandbox.ageSecResumos_();
  const resumoPacMascarado = mockSecResPac.textContent;
  sandbox.PRT.ocultarDados = false;
  sandbox.ageSecResumos_();
  const resumoPacClaro = mockSecResPac.textContent;
  sandbox.document.getElementById = getByIdOrig;

  ok('F2. Pacote 21.20.0.2: #ageAcoes simétrico (flex: 1 1 0; min-width: 0; border-top), ageSincronizarGutterRodape_ compensa scrollbar (22 + sbW px), marca .tem-3-acoes e ageSecResumos_ mascara nome sob PRT.ocultarDados',
    cssRodapeSimetrico === true &&
    padComScroll === '37px' &&
    tem3Com2 === false &&
    padSemScroll === '' &&
    tem3Com3 === true &&
    padModalFechado === '' &&
    resumoPacMascarado === '****' &&
    resumoPacClaro === 'Paciente Demonstração Clínica',
    { cssRodapeSimetrico, padComScroll, tem3Com2, padSemScroll, tem3Com3, padModalFechado, resumoPacMascarado, resumoPacClaro });
});

console.log('\nTotal: ' + passo + ' provas · ' + falhas + ' falhas');
process.exit(falhas ? 1 : 0);
