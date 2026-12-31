/* Pacote 21.4.7 (1C.3) — Transcricao diarizada de audio via Files API 8 MiB + gemini-3.5-flash-lite
   (Agora e Em segundo plano -50% com reenvio antes de 48h), edicao/inversao de falantes, envio seguro sem binario
   de audio e expurgo automatico em 7 dias estritamente para colegas (nunca para o dono VMC).
   Uso: node scripts/testes/backend_21_4_7.js */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 16, 10, 0, 0).getTime();
class DataFixa extends Real {
  constructor(...a) { if (a.length) super(...a); else super(AGORA); }
  static now() { return AGORA; }
}
const irPara = (ano, mes, dia, hh, mm) => { AGORA = new Real(ano, mes - 1, dia, hh || 0, mm || 0, 0).getTime(); };
const fonte = fs.readFileSync(ARNES, 'utf8');
const fim = fonte.indexOf(MARCA);
if (fim === -1) { console.log('RESULTADO: FALHA — não achei o fim do arnês'); process.exit(1); }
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
const newBlobAntigo = global.Utilities.newBlob;
global.Utilities.newBlob = (b, mime, name) => {
  if (Array.isArray(b)) return newBlobAntigo(b);
  const buf = Buffer.from(String(b === undefined || b === null ? '' : b), 'utf8');
  return {
    getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)),
    getDataAsString: () => buf.toString('utf8'),
    mime, name
  };
};
global.HtmlService = { createHtmlOutput: html => ({ html, titulo: '', setTitle(t) { this.titulo = t; return this; } }) };
global.MimeType = { PLAIN_TEXT: 'text/plain' };

const D = { arquivos: {}, seq: 0, lixeira: [], apagadosV3: [] };
const getFolderAntigo = global.DriveApp.getFolderById;
const getFileAntigo = global.DriveApp.getFileById;
const arqWrap = id => ({
  getId: () => id,
  getName: () => (D.arquivos[id] && D.arquivos[id].nome) || 'arq',
  getSize: () => (D.arquivos[id] && D.arquivos[id].tamanho) || Buffer.byteLength((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8'),
  getBlob: () => ({
    getDataAsString: () => (D.arquivos[id] && D.arquivos[id].texto) || '',
    getBytes: () => Array.from(Buffer.from((D.arquivos[id] && D.arquivos[id].texto) || '', 'utf8'))
  }),
  getParents: () => { let d = false; return { hasNext: () => !d, next: () => { d = true; return pastaWrap(D.arquivos[id].pai); } }; },
  setTrashed: v => { if (v) { D.lixeira.push(id); if (D.arquivos[id]) D.arquivos[id].naLixeira = true; } }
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
    const fid = 'drv-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain', tamanho: Buffer.byteLength(String(texto || ''), 'utf8') };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

const resp = (codigo, dados, txt, cab) => ({
  getResponseCode: () => codigo,
  getContentText: () => (txt !== undefined ? txt : JSON.stringify(dados === undefined ? {} : dados)),
  getContent: () => (Buffer.isBuffer(dados) ? Array.from(dados).map(b => (b > 127 ? b - 256 : b)) : []),
  getHeaders: () => cab || {}
});

const G = {
  seq: 0,
  geminiUrlKey: false,
  uploads: {},
  files: {},
  batches: {},
  rangeCalls: [],
  deletedFilesApi: [],
  deletedBatches: [],
  processingTurns: 1,
  syncCalls: 0,
  batchCalls: 0,
  notesCalls: 0,
  lastNotesPrompt: '',
  forcarFalhaBatch: false,
  driveDeleteFail: false,
  transcriptText: 'Paciente relatou dificuldade com prazos na semana.'
};

global.Session = { getEffectiveUser: () => ({ getEmail: () => 'vmc@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script';
global.UrlFetchApp = {
  fetch: (url, o) => {
    const u0 = String(url), metodo = String((o && o.method) || 'get').toLowerCase(), headers = (o && o.headers) || {};
    if (/key=/.test(u0)) G.geminiUrlKey = true;

    // Drive v3 metadata/media/delete
    if (u0.indexOf('https://www.googleapis.com/drive/v3/files') === 0) {
      const m = u0.match(/\/drive\/v3\/files\/([^?]+)/);
      if (m) {
        const fid = decodeURIComponent(m[1]);
        if (metodo === 'delete') {
          if (G.driveDeleteFail) return resp(500, {});
          D.apagadosV3.push(fid);
          delete D.arquivos[fid];
          return resp(204, {}, '');
        }
        const arq = D.arquivos[fid];
        if (!arq) return resp(404, {});
        if (/alt=media/.test(u0)) {
          const range = headers.Range || '';
          G.rangeCalls.push({ fid, range });
          const mr = /^bytes=(\d+)-(\d+)$/.exec(range);
          const tot = arq.tamanho || 0;
          const ini = mr ? parseInt(mr[1], 10) : 0;
          const fimB = mr ? Math.min(parseInt(mr[2], 10), tot - 1) : (tot - 1);
          const len = Math.max(0, fimB - ini + 1);
          return resp(206, Buffer.alloc(len, 65));
        }
        return resp(200, { id: fid, name: arq.nome, size: String(arq.tamanho || 0), mimeType: arq.tipo });
      }
      return resp(404, {});
    }

    // Files API Resumable Upload
    if (u0 === 'https://generativelanguage.googleapis.com/upload/v1beta/files') {
      const uid = 'up-' + (++G.seq);
      G.uploads[uid] = { received: 0, mime: headers['X-Goog-Upload-Header-Content-Type'] || 'audio/webm', total: Number(headers['X-Goog-Upload-Header-Content-Length'] || 0), commands: [] };
      return resp(200, {}, '{}', { 'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload/session/' + uid });
    }
    const mu = u0.match(/^https:\/\/generativelanguage\.googleapis\.com\/upload\/session\/(up-\d+)$/);
    if (mu) {
      const u = G.uploads[mu[1]];
      if (!u) return resp(404, {});
      const cmd = headers['X-Goog-Upload-Command'] || '';
      const bytesLen = Array.isArray(o.payload) ? o.payload.length : 0;
      u.received += bytesLen;
      u.commands.push({ offset: Number(headers['X-Goog-Upload-Offset'] || 0), cmd, len: bytesLen });
      if (cmd.indexOf('finalize') !== -1) {
        const fname = 'files/aud' + (++G.seq);
        const fobj = { name: fname, uri: 'https://generativelanguage.googleapis.com/v1beta/' + fname, mimeType: u.mime, state: G.processingTurns > 0 ? 'PROCESSING' : 'ACTIVE', checks: 0 };
        G.files[fname] = fobj;
        return resp(200, { file: Object.assign({}, fobj) });
      }
      return resp(200, {}, '{}');
    }

    // Gemini v1beta
    if (u0.indexOf('https://generativelanguage.googleapis.com/v1beta/') === 0) {
      if (!headers['x-goog-api-key']) return resp(401, { error: { message: 'no key' } });
      const p = u0.replace('https://generativelanguage.googleapis.com/v1beta', '');
      const mf = p.match(/^\/(files\/[^/?]+)$/);
      if (mf) {
        const fn = mf[1];
        if (metodo === 'delete') {
          G.deletedFilesApi.push(fn);
          delete G.files[fn];
          return resp(200, {});
        }
        const f = G.files[fn];
        if (!f) return resp(404, {});
        f.checks++;
        if (f.checks >= G.processingTurns) f.state = 'ACTIVE';
        return resp(200, { file: Object.assign({}, f) });
      }
      if (metodo === 'post' && /:generateContent$/.test(p)) {
        const corpo = JSON.parse(o.payload || '{}');
        const schemaStr = JSON.stringify((corpo.generationConfig && corpo.generationConfig.responseJsonSchema) || {});
        if (/turnos/.test(schemaStr)) {
          G.syncCalls++;
          const out = {
            estatisticas: { paciente_pct: 62, profissional_pct: 30, silencio_pct: 8 },
            turnos: [
              { ts: '00:00:05', falante: 'Profissional', texto: 'Como foi sua semana em relação às entregas?' },
              { ts: '00:00:19', falante: 'Paciente', texto: G.transcriptText }
            ]
          };
          return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] });
        }
        G.notesCalls++;
        G.lastNotesPrompt = JSON.stringify(corpo);
        const notasOut = { blocos: [{ k: 'summary', texto: '**Tema:** Síntese baseada na transcrição diarizada.' }] };
        return resp(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(notasOut) }] } }] });
      }
      if (metodo === 'post' && /:batchGenerateContent$/.test(p)) {
        G.batchCalls++;
        const bid = 'batches/ba' + (++G.seq);
        G.batches[bid] = { done: false, failed: G.forcarFalhaBatch };
        return resp(200, { name: bid, metadata: { state: 'JOB_STATE_PENDING' } });
      }
      const mc = p.match(/^\/(batches\/[^/?]+):cancel$/);
      if (mc && metodo === 'post') {
        const b = G.batches[mc[1]];
        if (b) b.cancelled = true;
        return resp(200, {});
      }
      const mb = p.match(/^\/(batches\/[^/?]+)$/);
      if (mb) {
        const bid = mb[1], b = G.batches[bid];
        if (metodo === 'delete') { G.deletedBatches.push(bid); delete G.batches[bid]; return resp(200, {}); }
        if (!b) return resp(404, {});
        if (b.failed) return resp(200, { name: bid, done: true, metadata: { state: 'JOB_STATE_FAILED' } });
        if (!b.done) return resp(200, { name: bid, done: false, metadata: { state: 'JOB_STATE_RUNNING' } });
        const outB = {
          estatisticas: { paciente_pct: 68, profissional_pct: 27, silencio_pct: 5 },
          turnos: [
            { ts: '00:00:04', falante: 'Profissional', texto: 'Vamos retomar do último combinado.' },
            { ts: '00:00:16', falante: 'Paciente', texto: 'Consegui manter o registro diário esta semana.' }
          ]
        };
        return resp(200, {
          name: bid, done: true, metadata: { state: 'JOB_STATE_SUCCEEDED' },
          response: { inlinedResponses: [{ response: { candidates: [{ content: { parts: [{ text: JSON.stringify(outB) }] } }] } }] }
        });
      }
    }
    return resp(500, {});
  }
};

const h = av('({ post: post, cracha: cracha, novoPaciente: novoPaciente, ctrl: ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf: hashProf, PROPS: PROPS, pastaPacId: pastaPacId, abaProfs: abaProfs })');
const S = nome => av(nome);
let passo = 0, falhas = 0;
function ok(nome, cond, det) {
  passo++;
  if (cond) console.log('  ok   ' + nome);
  else { falhas++; console.log('  FALHA ' + nome + (det !== undefined ? '  → ' + JSON.stringify(det).slice(0, 320) : '')); }
}
function tenta(bloco, fn) { try { fn(); } catch (e) { ok(bloco + ' (exceção)', false, String(e && e.stack || e).slice(0, 400)); } }
const uuid = () => crypto.randomUUID();

h.PROPS.GEMINI_API_KEY = 'AIza-chave-teste-1c3';

// Criar dono PROF_VMC (sigla VMC) ao lado do colega PROF_NP (sigla NP, ctrl padrão do arnês)
av(`(function () {
  var pVmc = 'pasta-vmc', ppVmc = 'pasta-pac-vmc';
  FOLDERS[ppVmc] = { files: [], subfolders: {} };
  var cVmc = new Workbook('CTRL_VMC_TESTE', NOME_CONTROLE);
  cVmc.abas = [new Sheet(ABA_PACIENTES, [['sigla', 'senha_hash', 'link_planilha_individual', 'data_cadastro', 'data_anamnese', 'ativo', 'observacoes', 'email', 'telefone', 'nome']])];
  WORKBOOKS[cVmc.id] = cVmc;
  FOLDERS[pVmc] = { files: [{ nome: NOME_CONTROLE, getId: function () { return cVmc.id; } }], subfolders: { Pacientes: ppVmc } };
  abaProfs.appendRow(['PROF_VMC', 'VMC', 'Dr. Vinicius Marinacci', 'vmc@exemplo.test', '', '06/111111', '', 'Sim', hashProf, pVmc, '2026-10-03']);
  var abaPV = _ageAba_(cVmc, ABA_SESSOES, COLUNAS_SESSOES, true);
  var linhaVmc = COLUNAS_SESSOES.map(function () { return ''; });
  linhaVmc[COLUNAS_SESSOES.indexOf('id')] = 'ses-vmc-1';
  linhaVmc[COLUNAS_SESSOES.indexOf('sigla')] = 'VM1';
  linhaVmc[COLUNAS_SESSOES.indexOf('data')] = '2026-12-10';
  linhaVmc[COLUNAS_SESSOES.indexOf('hora_inicio')] = '09:00';
  linhaVmc[COLUNAS_SESSOES.indexOf('duracao_min')] = 50;
  linhaVmc[COLUNAS_SESSOES.indexOf('modalidade')] = 'online';
  linhaVmc[COLUNAS_SESSOES.indexOf('estado')] = 'realizada';
  abaPV.appendRow(linhaVmc);
  _ageEsquecer_(abaPV);
})()`);

const tokColega = () => h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const tokDono = () => h.cracha('profissional', 'VMC', 'PROF_VMC', h.hashProf);
const postCol = body => { h.memo(); return h.post(Object.assign({ token: tokColega() }, body)); };

// Criar paciente do colega NP e sessao realizada
const P_COL = h.novoPaciente('Ana Colega Teste', 'ana.col@pac.test');
h.memo(); h.aceite(P_COL, 'PROF_NP'); h.memo();
const SES_COL = uuid();
const rSessCol = postCol({ acao: 'profSalvarSessao', periodo: { de: '2026-12-01', ate: '2026-12-31' }, dados: { id: SES_COL, sigla: P_COL, data: '2026-12-10', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] } });
if (!rSessCol.ok) throw new Error('Falha criar sessao teste: ' + JSON.stringify(rSessCol));
av(`(function () { var a = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, true); _ageEsquecer_(a); var l = _ageLer_(a)[0]; _ageGravar_(a, COLUNAS_SESSOES, l.__linha, { estado: 'realizada' }); })()`);

function criaAudio(profId, sigPac, sessaoId, nomeArq, bytes, respCons) {
  const fid = 'drv-aud-' + (++D.seq);
  D.arquivos[fid] = { pai: h.pastaPacId, nome: nomeArq, texto: 'audio-bin', tipo: 'audio/webm', tamanho: bytes };
  const eid = 'en-' + uuid();
  av(`(function () {
    var ctrlP = abrirControleDoProfissional('${profId}');
    var abaC = _ageAba_(ctrlP, ABA_CONSENTIMENTO, COLUNAS_CONSENTIMENTO, true);
    abaC.appendRow(['cons-${sigPac}-${D.seq}', '${sigPac}', '${respCons}', '2026-12-01', '2026-12-01 09:00', '${profId}']);
    _ageEsquecer_(abaC);
    var abaE = _ageAba_(ctrlP, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    abaE.appendRow(['${eid}', '${sigPac}', '${sessaoId}', 'audio', '${nomeArq}', 'audio/webm', ${bytes}, '${fid}', 'anexo', '${respCons === 'sim' ? '2026-12-01' : ''}', '2026-12-16 10:00', '', '', '', '', '', '']);
    _ageEsquecer_(abaE);
  })()`);
  return { eid, fid };
}

console.log('C. Consentimento e upload 8 MiB streaming -> Files API -> Agora');
let audCol1 = null;
tenta('C', () => {
  const audNao = criaAudio('PROF_NP', P_COL, SES_COL, 'sem_cons.webm', 2048, 'nao');
  const rSem = postCol({ acao: 'profTranscreverAudioIA', siglaPaciente: P_COL, dados: { envio_id: audNao.eid, id_envio: uuid(), modo: 'agora' } });
  ok('C1 sem consentimento recusa com codigo sem_consentimento', rSem.ok === false && rSem.codigo === 'sem_consentimento', rSem);

  // Audio de 10 MiB (> ENVIO_PARTE 8 MiB -> exige 2 Range chunks)
  audCol1 = criaAudio('PROF_NP', P_COL, SES_COL, 'sessao_10m.webm', 10 * 1024 * 1024, 'sim');
  const rSync = postCol({ acao: 'profTranscreverAudioIA', siglaPaciente: P_COL, dados: { envio_id: audCol1.eid, id_envio: uuid(), modo: 'agora', origem: 'presencial' } });
  const rangeF1 = G.rangeCalls.filter(c => c.fid === audCol1.fid).map(c => c.range);
  ok('C2 upload 10 MiB leu o Drive em 2 fatias Range de 8 MiB + resto e apagou arquivo da Files API ao terminar',
    rSync.ok === true && rSync.modo === 'agora' && rangeF1.length === 2 && rangeF1[0] === 'bytes=0-8388607' && rangeF1[1] === 'bytes=8388608-10485759' &&
    G.deletedFilesApi.length === 1 && Object.keys(G.files).length === 0,
    { rSyncOk: rSync.ok, rangeF1, del: G.deletedFilesApi });

  const envLinha = (rSync.envios || []).filter(x => x.id === audCol1.eid)[0];
  ok('C3 estado virou "texto", tem_diarizacao = true, transcrito_em preenchido e stats preenchidos',
    envLinha && envLinha.estado === 'texto' && envLinha.com_texto === true && envLinha.tem_diarizacao === true && !!envLinha.transcrito_em &&
    rSync.diarizacao && rSync.diarizacao.estatisticas && rSync.diarizacao.estatisticas.paciente_pct === 62 && rSync.diarizacao.turnos.length === 2,
    { envLinha, diar: rSync.diarizacao });

  const syncAntes = G.syncCalls;
  const rReap = postCol({ acao: 'profTranscreverAudioIA', siglaPaciente: P_COL, dados: { envio_id: audCol1.eid, id_envio: uuid(), modo: 'agora' } });
  ok('C4 chamar de novo sem forcar reaproveita transcricao salva sem gastar Gemini', rReap.ok === true && rReap.reaproveitado === true && G.syncCalls === syncAntes, rReap);

  const rLerTxt = postCol({ acao: 'profLerEnvio', siglaPaciente: P_COL, id: audCol1.eid, modo: 'texto' });
  const rLerSemModo = postCol({ acao: 'profLerEnvio', siglaPaciente: P_COL, id: audCol1.eid });
  ok('C5 profLerEnvio(modo="texto") devolve texto + diarizacao; sem modo continua bloqueando binario do audio',
    rLerTxt.ok === true && typeof rLerTxt.texto === 'string' && rLerTxt.diarizacao && rLerTxt.diarizacao.turnos.length === 2 &&
    rLerSemModo.ok === false && /Google Drive/.test(rLerSemModo.erro || ''),
    { rLerTxtOk: rLerTxt.ok, rLerSemModo });
});

console.log('E. Edicao de turnos / Inverter falantes e alimentacao de Notas IA');
tenta('E', () => {
  const editDiar = {
    resumo_curto: 'Revisado manualmente.',
    turnos: [
      { i: 0, falante: 'paciente', inicio: '00:00:05', fim: '00:00:18', texto: 'Me senti pressionado pelos prazos da faculdade.' },
      { i: 1, falante: 'profissional', inicio: '00:00:19', fim: '00:01:02', texto: 'Como você reagiu diante dessa cobrança?' }
    ]
  };
  const rSal = postCol({ acao: 'profSalvarTranscricaoEnvio', siglaPaciente: P_COL, dados: { envio_id: audCol1.eid, id_envio: uuid(), diarizacao: editDiar } });
  ok('E1 profSalvarTranscricaoEnvio salva edicao, recalcula percentuais e envia arquivos antigos para lixeira',
    rSal.ok === true && rSal.diarizacao.turnos[0].falante === 'Paciente' &&
    rSal.diarizacao.estatisticas.paciente_pct + rSal.diarizacao.estatisticas.profissional_pct + rSal.diarizacao.estatisticas.silencio_pct === 100 && D.lixeira.length >= 2,
    { ok: rSal.ok, diar: rSal.diarizacao, lix: D.lixeira.length });

  const rNotas = postCol({ acao: 'profGerarNotasIA', siglaPaciente: P_COL, dados: { sessao_id: SES_COL, id_envio: uuid(), modo: 'agora', modelo: 'PADRAO', detalhe: 'DETALHADO', blocos: [{ k: 'summary', t: 'Síntese da sessão' }] } });
  ok('E2 profGerarNotasIA le automaticamente a transcricao editada do audio pelo _iaLerTextoSessao_',
    rNotas.ok === true && G.lastNotesPrompt.indexOf('prazos da faculdade') !== -1,
    rNotas);
});

console.log('B. Modo Segundo Plano (-50%), reenvio em 36h e falha reversivel');
tenta('B', () => {
  const audB = criaAudio('PROF_NP', P_COL, SES_COL, 'sessao_batch.webm', 4096, 'sim');
  const rSub = postCol({ acao: 'profTranscreverAudioIA', siglaPaciente: P_COL, dados: { envio_id: audB.eid, id_envio: uuid(), modo: 'segundo_plano', origem: 'online' } });
  const rowB = (rSub.envios || []).filter(x => x.id === audB.eid)[0];
  ok('B1 modo segundo_plano envia para Files API + Batch API e marca Envios_Sessao = transcrevendo_batch',
    rSub.ok === true && rSub.estado === 'processando' && rowB && rowB.estado === 'transcrevendo_batch' && Object.keys(G.batches).length === 1,
    { rSub, rowB });

  const rWait = postCol({ acao: 'profConsultarBatchIA', siglaPaciente: P_COL, dados: { sessao_id: SES_COL, alvo: 'transcricao', job_id: rSub.job_id } });
  ok('B2 batch em andamento devolve estado=processando sem reenviar antes das 36h', rWait.ok === true && rWait.estado === 'processando' && !rWait.reenviado);

  // Avancar +37h (antes de 48h da Files API expirar): cancela batch antigo, apaga File API antigo, reenvia
  const batchAntes = G.batchCalls;
  irPara(2026, 12, 17, 23, 30);
  const rRe = postCol({ acao: 'profConsultarBatchIA', siglaPaciente: P_COL, dados: { sessao_id: SES_COL, alvo: 'transcricao', job_id: rSub.job_id } });
  ok('B3 apos 37h ainda rodando: cancela job antigo, apaga File API velho, sobe audio de novo e cria novo batch (antes de 48h)',
    rRe.ok === true && rRe.estado === 'processando' && rRe.reenviado === true && G.batchCalls === batchAntes + 1 && G.deletedBatches.length === 1,
    rRe);

  const batchAtivo = Object.keys(G.batches)[0];
  G.batches[batchAtivo].done = true;
  h.memo();
  const rRec = av("_iaRecolherBatches_()");
  const rCheckDone = postCol({ acao: 'profLerEnvio', siglaPaciente: P_COL, id: audB.eid, modo: 'texto' });
  ok('B4 _iaRecolherBatches_() conclui transcricao batch, grava no Drive e apaga Files API + batch remoto',
    rRec.concluidos >= 1 && rCheckDone.ok === true && rCheckDone.diarizacao && rCheckDone.diarizacao.estatisticas.paciente_pct === 68 && Object.keys(G.batches).length === 0 && Object.keys(G.files).length === 0,
    { rRec, rCheckDoneOk: rCheckDone.ok, batches: G.batches, files: G.files });

  irPara(2026, 12, 16, 10, 0);
  const audFail = criaAudio('PROF_NP', P_COL, SES_COL, 'sessao_falha.webm', 2048, 'sim');
  const rSubF = postCol({ acao: 'profTranscreverAudioIA', siglaPaciente: P_COL, dados: { envio_id: audFail.eid, id_envio: uuid(), modo: 'segundo_plano' } });
  const bFailKey = Object.keys(G.batches)[0];
  G.batches[bFailKey].done = true; G.batches[bFailKey].failed = true;
  const rConsFail = postCol({ acao: 'profConsultarBatchIA', siglaPaciente: P_COL, dados: { sessao_id: SES_COL, alvo: 'transcricao', job_id: rSubF.job_id } });
  const stFail = av(`(function () { return _envioDoPaciente_(abrirControleDoProfissional('PROF_NP'), '${P_COL}', '${audFail.eid}').linha.estado; })()`);
  ok('B5 se o Batch falhar, Envios_Sessao volta de transcrevendo_batch para aguardando_transcricao e apaga arquivos remotos',
    rConsFail.ok === false && stFail === 'aguardando_transcricao' && Object.keys(G.batches).length === 0,
    { rConsFail, stFail });
});

console.log('L. Expurgo de audio bruto em 7 dias (so colegas, nunca o dono VMC)');
tenta('L', () => {
  // Dono VMC tem audio transcrito ha 15 dias -> NUNCA pode ser apagado
  const audVmc = criaAudio('PROF_VMC', 'VM1', 'ses-vmc-1', 'vmc_antigo.webm', 4096, 'sim');
  D.arquivos['txt-vmc-1'] = { pai: 'pasta-pac-vmc', nome: 'vmc_texto.txt', texto: '[00:00:05] Paciente: texto valido VMC', tipo: 'text/plain', tamanho: 40 };
  av(`(function () {
    var aba = _ageAba_(abrirControleDoProfissional('PROF_VMC'), ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageEsquecer_(aba);
    var l = _ageLer_(aba).filter(function (x) { return x.id === '${audVmc.eid}'; })[0];
    _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, l.__linha, { estado: 'texto', texto_id: 'txt-vmc-1', transcrito_em: '2026-12-01 10:00' });
  })()`);

  // Colega tem audio com texto vazio (corrompido) -> NAO deve apagar
  const audColSemTxt = criaAudio('PROF_NP', P_COL, SES_COL, 'col_sem_txt.webm', 4096, 'sim');
  D.arquivos['txt-vazio-inexistente'] = { pai: h.pastaPacId, nome: 'vazio.txt', texto: '   ', tipo: 'text/plain', tamanho: 3 };
  av(`(function () {
    var aba = _ageAba_(abrirControleDoProfissional('PROF_NP'), ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageEsquecer_(aba);
    var l = _ageLer_(aba).filter(function (x) { return x.id === '${audColSemTxt.eid}'; })[0];
    _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, l.__linha, { estado: 'texto', texto_id: 'txt-vazio-inexistente', transcrito_em: '2026-12-01 10:00' });
  })()`);

  // Dia +6 (2026-12-22): audCol1 (transcrito em 2026-12-16) NAO deve ser apagado ainda
  irPara(2026, 12, 22, 10, 0);
  h.memo();
  const l6 = av("_envioLimparAudiosColegas_()");
  ok('L1 com 6 dias corridos o audio do colega continua preservado e o do dono VMC e protegido',
    l6.apagados === 0 && l6.protegidos_dono === 1 && !!D.arquivos[audCol1.fid] && !!D.arquivos[audVmc.fid],
    l6);

  // Dia +7 (2026-12-23): apaga audCol1 (e audB transcrito no dia 17? Nao, dia 17 -> +6), mantem audColSemTxt (texto vazio) e mantem audVmc (15 dias!)
  irPara(2026, 12, 23, 10, 0);
  h.memo();
  const l7 = av("_envioLimparAudiosColegas_()");
  const lerDepoisExp = postCol({ acao: 'profLerEnvio', siglaPaciente: P_COL, id: audCol1.eid, modo: 'texto' });
  const trDepoisExp = postCol({ acao: 'profTranscreverAudioIA', siglaPaciente: P_COL, dados: { envio_id: audCol1.eid, id_envio: uuid(), forcar: true } });
  ok('L2 com 7 dias: move apenas audCol1 (texto valido) para a lixeira 30d, preserva audColSemTxt (texto vazio), preserva 100% os audios do dono VMC e mantem texto legivel',
    l7.apagados === 1 && l7.protegidos_dono === 1 && l7.sem_texto_valido === 1 &&
    (!D.arquivos[audCol1.fid] || D.arquivos[audCol1.fid].naLixeira === true) && D.apagadosV3.length === 0 &&
    !!D.arquivos[audColSemTxt.fid] && !D.arquivos[audColSemTxt.fid].naLixeira &&
    !!D.arquivos[audVmc.fid] && !D.arquivos[audVmc.fid].naLixeira &&
    lerDepoisExp.ok === true && trDepoisExp.ok === false && /descartado/.test(trDepoisExp.erro || ''),
    { l7, lerOk: lerDepoisExp.ok, trDepoisExp });
});

console.log('T. Estrutura, sigilo e versao');
tenta('T', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  ok('T1 VERSAO_PACOTE >= 21.4.7 e 131 casos no doPost',
    /^21\.(4\.[7-9]|[5-9]|\d{2})/.test(S('VERSAO_PACOTE')) && (src.match(/\n      case '/g) || []).length === 153, S('VERSAO_PACOTE'));
  ok('T2 chave Gemini nunca vai na URL e apenas um ScriptApp.getOAuthToken() no arquivo',
    G.geminiUrlKey === false && (src.match(/ScriptApp\.getOAuthToken\(/g) || []).length === 1);
  ok('T3 profTranscreverAudioIA e profSalvarTranscricaoEnvio fora de ACOES_COM_TRAVA e com cracha',
    ['profTranscreverAudioIA', 'profSalvarTranscricaoEnvio'].every(a => S('ACOES_COM_TRAVA').indexOf(a) === -1 && S('ACOES_PUBLICAS').indexOf(a) === -1));
  ok('T4 zero erro inesperado no servidor', logServidor.length === 0, logServidor);
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
