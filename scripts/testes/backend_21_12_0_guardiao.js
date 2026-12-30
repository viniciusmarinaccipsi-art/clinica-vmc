/* Pacote 21.12.0 (OS Motor 3 — Guardião Interno COGNIATIVO):
   Suíte determinística offline sobre o Código.js REAL (compatível com BRT e TZ=UTC):
   - A: Baseline 21.12.0, contratos intocados (151 ações doPost, 12 abas _loteProntuario_, 1 getOAuthToken, 1 LockService, 3 MailApp) e paridade 1:1 de schema com Saúde_Robôs (Motor 4);
   - B: Faxina de áudios de colegas (E5): blindagem tripla do dono (PROF_VMC / VMC / _calDoDono_), Lixeira 30d (setTrashed(true) primário + fallback PATCH {trashed:true}, ZERO DELETE), bloqueio com transcrição vazia, simularFaxinaColegasEnsaio() 100% read-only e desacoplamento total de monitorarPing_();
   - C: Estorno de cota diária em falha/exceção de envio com clamp >= 0 (nunca negativo);
   - D: Trava de silêncio noturno 22h00–06h59 BRT nas retentativas pós-meia-noite de enviarAvisosSessao_ mantendo sincronizações silenciosas e fila explícita;
   - E: Expurgo seletivo > 7 dias civis em ScriptProperties após 00h05 BRT preservando 100% das chaves permanentes (GEMINI_API_KEY, GOOGLE_OAUTH_*, SEGREDO_SESSAO, PIMENTA_SENHA, E3_*, gcal:*, envio:*, TOKEN_*, IA_*);
   - F: Texto "O monitor diário", idempotência dos 4 gatilhos em instalarGatilhos(), throttle 15m + bypass imediato em falha/sem_cota, isolamento try/catch e Zero-PII estrito nos 4 heartbeats de Saúde_Robôs.
   Uso: node scripts/testes/backend_21_12_0_guardiao.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;

// Relógio em UTC real convertido para America/Sao_Paulo (UTC-03:00 fixo), imune a TZ=UTC ou TZ=America/Sao_Paulo
let AGORA_UTC_MS = Real.UTC(2026, 11, 29, 13, 0, 0); // 29/12/2026 10:00:00 BRT
class DataFixa extends Real {
  constructor(...a) {
    if (a.length) super(...a);
    else super(AGORA_UTC_MS);
  }
  static now() { return AGORA_UTC_MS; }
}
const irParaBrt = (ano, mes, dia, hh, mm, ss) => {
  AGORA_UTC_MS = Real.UTC(ano, mes - 1, dia, (hh || 0) + 3, mm || 0, ss || 0);
  return new DataFixa(AGORA_UTC_MS);
};

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const fimArnes = fonteArnes.indexOf(MARCA);
if (fimArnes === -1) {
  console.log('RESULTADO: FALHA — marca do arnês não encontrada');
  process.exit(1);
}
const logErros = [];
console.error = (...a) => { logErros.push(a.map(String).join(' ')); };

const av = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, fimArnes) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);
const S = expr => av(expr);
const h = av('({ post, cracha, novoPaciente, ctrl, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf, PROPS, WORKBOOKS, FOLDERS, FILES, Sheet, Workbook, abaProfs, EMAILS })');

// Utilities.formatDate fiel ao fuso America/Sao_Paulo (UTC-3) tanto em BRT quanto em TZ=UTC
global.Utilities.formatDate = (d, tz, fmt) => {
  const ms = (d && typeof d.getTime === 'function') ? d.getTime() : AGORA_UTC_MS;
  const deslocado = new Real(String(tz || '').indexOf('Sao_Paulo') !== -1 ? (ms - 3 * 3600 * 1000) : ms);
  const iso = deslocado.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  if (fmt === 'yyyy-MM-dd') return iso.slice(0, 10);
  if (fmt === 'HH:mm') return iso.slice(11, 16);
  if (fmt === 'yyyy-MM-dd HH:mm:ss') return iso.slice(0, 10) + ' ' + iso.slice(11, 19);
  if (fmt === 'dd/MM/yyyy HH:mm:ss') return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) + ' ' + iso.slice(11, 19);
  if (fmt === "yyyy-MM-dd'T'HH:mm:ss") return iso.slice(0, 19);
  return iso;
};

// PropertiesService completo com getKeys() e getProperties() como no Apps Script V8
let contGetKeysProps = 0;
global.PropertiesService = {
  getScriptProperties: () => ({
    getProperty: k => (Object.prototype.hasOwnProperty.call(h.PROPS, k) ? h.PROPS[k] : null),
    setProperty: (k, v) => { h.PROPS[k] = String(v); },
    deleteProperty: k => { delete h.PROPS[k]; },
    getKeys: () => { contGetKeysProps++; return Object.keys(h.PROPS); },
    getProperties: () => Object.assign({}, h.PROPS)
  })
};

const CACHE_MAP = new Map();
global.CacheService = {
  getScriptCache: () => ({
    get: k => (CACHE_MAP.has(k) ? CACHE_MAP.get(k) : null),
    getAll: ks => { const o = {}; (ks || []).forEach(k => { if (CACHE_MAP.has(k)) o[k] = CACHE_MAP.get(k); }); return o; },
    put: (k, v) => { CACHE_MAP.set(k, String(v)); },
    putAll: o => { Object.keys(o || {}).forEach(k => CACHE_MAP.set(k, String(o[k]))); },
    remove: k => { CACHE_MAP.delete(k); },
    removeAll: ks => { (ks || []).forEach(k => CACHE_MAP.delete(k)); }
  })
};

// ScriptApp com construtor completo de gatilhos para provar idempotência e parâmetros exatos
const GATILHOS_ATIVOS = [];
let seqTrig = 0;
global.ScriptApp.WeekDay = {
  SUNDAY: 'SUNDAY', MONDAY: 'MONDAY', TUESDAY: 'TUESDAY',
  WEDNESDAY: 'WEDNESDAY', THURSDAY: 'THURSDAY', FRIDAY: 'FRIDAY', SATURDAY: 'SATURDAY'
};
global.ScriptApp.getOAuthToken = () => 'tok-guardiao-teste';
global.ScriptApp.getProjectTriggers = () => GATILHOS_ATIVOS.slice();
global.ScriptApp.deleteTrigger = trig => {
  const idx = GATILHOS_ATIVOS.indexOf(trig);
  if (idx !== -1) GATILHOS_ATIVOS.splice(idx, 1);
};
global.ScriptApp.newTrigger = handler => {
  const cfg = { id: 'trg-' + (++seqTrig), handler, tipo: '', atHour: null, nearMinute: null, everyDays: null, everyMinutes: null, weekDay: null, tz: '' };
  const builder = {
    timeBased: () => { cfg.tipo = 'CLOCK'; return builder; },
    atHour: n => { cfg.atHour = n; return builder; },
    nearMinute: n => { cfg.nearMinute = n; return builder; },
    everyDays: n => { cfg.everyDays = n; return builder; },
    everyMinutes: n => { cfg.everyMinutes = n; return builder; },
    onWeekDay: d => { cfg.weekDay = d; return builder; },
    inTimezone: tz => { cfg.tz = tz; return builder; },
    create: () => {
      const t = { getUniqueId: () => cfg.id, getHandlerFunction: () => cfg.handler, _cfg: Object.assign({}, cfg) };
      GATILHOS_ATIVOS.push(t);
      return t;
    }
  };
  return builder;
};

// Planilha Painel_Sombra_Motores_VMC (Saúde_Robôs) + controle de falha simulada
const PAINEL_SAUDE_ID = '1LwiXrrtpt6jIy9YXEVGBvPZ2EL8ns1ZBgThCgsGcAqw';
const wbSaude = new h.Workbook(PAINEL_SAUDE_ID, 'Painel_Sombra_Motores_VMC');
h.WORKBOOKS[PAINEL_SAUDE_ID] = wbSaude;
let forcarErroSaudeRobos = false;
const openByIdBase = global.SpreadsheetApp.openById;
global.SpreadsheetApp.openById = id => {
  if (forcarErroSaudeRobos && String(id) === PAINEL_SAUDE_ID) {
    throw new Error('Saúde_Robôs temporariamente inacessível');
  }
  return openByIdBase(id);
};

// Controle de envio de e-mail e Drive / UrlFetchApp
let forcarFalhaMail = false;
let lancarExcecaoMail = false;
const ENVIOS_MAIL = [];
global.MailApp = {
  sendEmail: m => {
    if (lancarExcecaoMail) throw new Error('Limite temporário MailApp');
    if (forcarFalhaMail) throw new Error('Falha transitória SMTP');
    ENVIOS_MAIL.push(m);
    h.EMAILS.push(m);
  }
};

const DRIVE_CHAMADAS = { setTrashed: [], restDelete: [], restPatch: [], forcarErroDriveAppTrashIds: new Set() };
const getFileBase = global.DriveApp.getFileById;
const getFolderBase = global.DriveApp.getFolderById;
function wrapPasta(id, pastaOrig) {
  return {
    getId: () => pastaOrig.getId(),
    getName: () => id,
    getFilesByName: n => {
      const fObj = h.FOLDERS[id] || { files: [] };
      const achados = (fObj.files || []).filter(x => x.nome === n);
      let idx = 0;
      return {
        hasNext: () => idx < achados.length,
        next: () => global.DriveApp.getFileById(achados[idx++].getId())
      };
    },
    getFoldersByName: n => {
      const it = pastaOrig.getFoldersByName(n);
      return { hasNext: () => it.hasNext(), next: () => { const sub = it.next(); return wrapPasta(sub.getId(), sub); } };
    },
    getFolders: () => {
      const fObj = h.FOLDERS[id] || { subfolders: {} };
      const nomes = Object.keys(fObj.subfolders || {});
      let idx = 0;
      return {
        hasNext: () => idx < nomes.length,
        next: () => {
          const nm = nomes[idx++];
          const sid = fObj.subfolders[nm];
          const w = wrapPasta(sid, getFolderBase(sid));
          w.getName = () => nm;
          w.setTrashed = v => { if (h.FOLDERS[sid]) h.FOLDERS[sid].naLixeira = !!v; };
          return w;
        }
      };
    },
    getFiles: () => {
      const fObj = h.FOLDERS[id] || { files: [] };
      const arr = (fObj.files || []).slice();
      let idx = 0;
      return {
        hasNext: () => idx < arr.length,
        next: () => {
          const item = arr[idx++];
          const fid = item.getId();
          return global.DriveApp.getFileById(fid);
        }
      };
    },
    createFolder: n => { const sub = pastaOrig.createFolder(n); return wrapPasta(sub.getId(), sub); },
    createFile: (n, t, tp) => pastaOrig.createFile(n, t, tp)
  };
}
global.DriveApp.getFolderById = id => wrapPasta(id, getFolderBase(id));
global.DriveApp.getFileById = id => {
  const base = getFileBase(id);
  return Object.assign({}, base, {
    makeCopy: (nomeDestino, pastaDestino) => {
      const pid = pastaDestino.getId();
      const nid = 'copia-' + (++seqTrig);
      h.FILES[nid] = { pai: pid, nome: nomeDestino, texto: 'copia', tipo: 'application/vnd.google-apps.spreadsheet', naLixeira: false };
      h.FOLDERS[pid].files.push({ nome: nomeDestino, getId: () => nid });
      return global.DriveApp.getFileById(nid);
    },
    getParents: () => {
      let lido = false;
      const pai = (h.FILES[id] && h.FILES[id].pai) || 'pasta-raiz';
      return { hasNext: () => !lido, next: () => { lido = true; return wrapPasta(pai, getFolderBase(pai)); } };
    },
    setTrashed: v => {
      if (DRIVE_CHAMADAS.forcarErroDriveAppTrashIds.has(id)) {
        throw new Error('Arquivo em Shared Drive exige REST PATCH');
      }
      DRIVE_CHAMADAS.setTrashed.push({ id, trashed: !!v });
      if (h.FILES[id]) h.FILES[id].naLixeira = !!v;
    }
  });
};

let statusPingSimulado = 200;
let corpoPingSimulado = () => JSON.stringify({ ok: true, versao_pacote: S('VERSAO_PACOTE') });
const CHAMADAS_CALENDAR = [];
global.UrlFetchApp = {
  fetch: (url, op) => {
    const u = String(url);
    const metodo = String((op && op.method) || 'get').toLowerCase();
    if (u === S('E3_PING_URL')) {
      return { getResponseCode: () => statusPingSimulado, getContentText: () => corpoPingSimulado() };
    }
    if (u.indexOf('https://www.googleapis.com/drive/v3/files/') === 0) {
      const fid = decodeURIComponent(u.split('/drive/v3/files/')[1].split('?')[0]);
      if (metodo === 'delete') {
        DRIVE_CHAMADAS.restDelete.push(fid);
        return { getResponseCode: () => 204, getContentText: () => '' };
      }
      if (metodo === 'patch') {
        const body = JSON.parse((op && op.payload) || '{}');
        DRIVE_CHAMADAS.restPatch.push({ id: fid, body });
        if (h.FILES[fid] && body.trashed === true) h.FILES[fid].naLixeira = true;
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ id: fid, trashed: !!body.trashed }) };
      }
    }
    if (u.indexOf('calendar/v3') !== -1) {
      CHAMADAS_CALENDAR.push({ metodo, u });
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ id: 'ev-1', status: 'confirmed', items: [] }) };
    }
    return { getResponseCode: () => 200, getContentText: () => '{}' };
  }
};

let passo = 0;
let falhas = 0;
function ok(nome, cond, det) {
  passo++;
  if (cond) {
    console.log('  ok   ' + nome);
  } else {
    falhas++;
    console.log('  FALHA ' + nome + (det !== undefined ? ' -> ' + JSON.stringify(det).slice(0, 360) : ''));
  }
}
function tenta(bloco, fn) {
  try {
    fn();
  } catch (e) {
    ok(bloco + ' (exceção inesperada)', false, String((e && e.stack) || e).slice(0, 400));
  }
}

const FONTE_CODIGO = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');

function lerMapaSaudeRobos() {
  const aba = wbSaude.getSheetByName('Saúde_Robôs');
  if (!aba || aba.getLastRow() < 2) return { cab: [], linhas: {} };
  const cab = aba.getRange(1, 1, 1, 10).getValues()[0].map(String);
  const vals = aba.getRange(2, 1, aba.getLastRow() - 1, 10).getValues();
  const linhas = {};
  vals.forEach(r => {
    const id = String(r[0] || '').trim();
    if (!id) return;
    const obj = {};
    cab.forEach((c, idx) => { obj[c] = r[idx]; });
    linhas[id] = obj;
  });
  return { cab, linhas };
}

// =========================================================================
// BLOCO A — Baseline, Contratos Intocados & Paridade 1:1 com Saúde_Robôs
// =========================================================================
console.log('\nA. Baseline Pacote 21.12.0, Contratos Intocados & Schema Saúde_Robôs (Motor 4)');
tenta('A', () => {
  ok('A1 VERSAO_PACOTE >= 21.12.0, 151 ações no doPost e 12 abas em _loteProntuario_()',
    /^21\.(1[2-9]|[2-9]\d)\./.test(S('VERSAO_PACOTE')) &&
    (FONTE_CODIGO.match(/\n      case '/g) || []).length === 152 &&
    S('_loteProntuario_()').length === 12);

  ok('A2 Invariantes estáticas preservadas: 1 getOAuthToken, 1 LockService.getScriptLock e 3 MailApp.sendEmail',
    (FONTE_CODIGO.match(/ScriptApp\.getOAuthToken\(/g) || []).length === 1 &&
    (FONTE_CODIGO.match(/LockService\.getScriptLock\(/g) || []).length === 1 &&
    (FONTE_CODIGO.match(/MailApp\.sendEmail\(/g) || []).length === 3);

  const colsesperadas = [
    'componente_id', 'motor', 'nome_exibicao', 'frequencia_sla', 'tolerancia_max_horas',
    'ultimo_batimento_brt', 'ultimo_batimento_utc', 'status', 'contagens_json', 'acao_recomendada'
  ];
  ok('A3 Schema COLUNAS_SAUDE_ROBOS e ABA_SAUDE_ROBOS idênticos 1:1 ao NucleoSentinela.js (Motor 4)',
    S('ABA_SAUDE_ROBOS') === 'Saúde_Robôs' &&
    JSON.stringify(S('COLUNAS_SAUDE_ROBOS')) === JSON.stringify(colsesperadas) &&
    S('MOTOR3_SAUDE_PLANILHA_SOMBRA_ID') === PAINEL_SAUDE_ID);
});

// =========================================================================
// BLOCO B — Faxina de Áudios de Colegas (E5): Blindagem Tripla, Lixeira 30d, Ensaio & Desacoplamento
// =========================================================================
console.log('\nB. Faxina de Áudios de Colegas (E5 — Blindagem Tripla VMC, Lixeira 30d, Ensaio Read-Only & Desacoplamento)');
tenta('B', () => {
  // Configurar Session como dono vmc.titular@exemplo.test e criar:
  // 1) Dono por pid PROF_VMC; 2) Dono por sigla VMC; 3) Dono por _calDoDono_ (mesmo e-mail); 4) Colega real PROF_COL1 (sigla COL)
  global.Session = { getEffectiveUser: () => ({ getEmail: () => 'vmc.titular@exemplo.test' }) };

  function registrarProfissionalTeste(pid, sigla, email) {
    const pastaP = 'pasta-' + pid;
    const pastaPac = 'pasta-pac-' + pid;
    h.FOLDERS[pastaPac] = { files: [], subfolders: {} };
    const wbCtrl = new h.Workbook('CTRL_' + pid, S('NOME_CONTROLE'));
    wbCtrl.abas = [new h.Sheet('Pacientes', [['sigla', 'senha_hash', 'link_planilha_individual', 'data_cadastro', 'data_anamnese', 'ativo', 'observacoes', 'email', 'telefone', 'nome']])];
    h.WORKBOOKS[wbCtrl.id] = wbCtrl;
    h.FOLDERS[pastaP] = { files: [{ nome: S('NOME_CONTROLE'), getId: () => wbCtrl.id }], subfolders: { Pacientes: pastaPac } };
    h.abaProfs.appendRow([pid, sigla, 'Profissional ' + sigla, email, '', '06/99999', '', 'Sim', h.hashProf, pastaP, '2026-10-03']);
    return wbCtrl;
  }

  function adicionarEnvioAudio(wbCtrl, idEnvio, sigPac, diasAtras, textoTranscricao) {
    const fidAudio = 'aud-' + idEnvio;
    const fidTxt = 'txt-' + idEnvio;
    h.FILES[fidAudio] = { pai: 'pasta-raiz', nome: idEnvio + '.webm', texto: 'bytes-audio', tipo: 'audio/webm', naLixeira: false };
    if (textoTranscricao !== null) {
      h.FILES[fidTxt] = { pai: 'pasta-raiz', nome: idEnvio + '.txt', texto: textoTranscricao, tipo: 'text/plain', naLixeira: false };
    }
    const diaHoje = S('_lemDia_')('2026-12-29');
    const dataTr = S('_lemIso_')(diaHoje - diasAtras) + ' 10:00';
    av(`(function () {
      var c = WORKBOOKS['${wbCtrl.id}'];
      var aba = _ageAba_(c, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
      _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, 0, {
        id: '${idEnvio}', sigla: '${sigPac}', sessao_id: 'ses-${idEnvio}', tipo: 'audio',
        nome: '${idEnvio}.webm', mime: 'audio/webm', tamanho: '4096', arquivo_id: '${fidAudio}',
        estado: 'texto', texto_id: '${fidTxt}', transcrito_em: '${dataTr}'
      });
      _ageEsquecer_(aba);
    })()`);
    return { fidAudio, fidTxt };
  }

  const ctrlDonoPid = registrarProfissionalTeste('PROF_VMC', 'OUTRA', 'outro.email@exemplo.test');
  const ctrlDonoSig = registrarProfissionalTeste('PROF_EXTRA_1', 'VMC', 'outro2.email@exemplo.test');
  const ctrlDonoMail = registrarProfissionalTeste('PROF_EXTRA_2', 'EX2', 'vmc.titular+alias@exemplo.test');
  const ctrlColega = registrarProfissionalTeste('PROF_COL1', 'COL', 'colega.real@exemplo.test');

  // Áudios do dono com 20 dias -> NUNCA podem ser tocados sob nenhuma das 3 travas
  const d1 = adicionarEnvioAudio(ctrlDonoPid, 'dono-pid', 'P1', 20, 'Transcrição válida dono 1');
  const d2 = adicionarEnvioAudio(ctrlDonoSig, 'dono-sig', 'P1', 20, 'Transcrição válida dono 2');
  const d3 = adicionarEnvioAudio(ctrlDonoMail, 'dono-mail', 'P1', 20, 'Transcrição válida dono 3');

  // Áudios do colega:
  // cRecente: 6 dias (< 7d -> preservado)
  // cVazio: 10 dias mas transcrição vazia -> bloqueado
  // cErroTxt: 10 dias mas arquivo de texto inexistente -> bloqueado
  // cOk1: 8 dias com texto válido -> elegível para Lixeira 30d (DriveApp.setTrashed)
  // cShared: 9 dias com texto válido em Shared Drive -> fallback REST PATCH {trashed:true}
  const cRecente = adicionarEnvioAudio(ctrlColega, 'col-6d', 'PC1', 6, 'Texto recente');
  const cVazio = adicionarEnvioAudio(ctrlColega, 'col-vazio', 'PC1', 10, '   \n  ');
  const cErroTxt = adicionarEnvioAudio(ctrlColega, 'col-sem-arq', 'PC1', 10, null);
  const cOk1 = adicionarEnvioAudio(ctrlColega, 'col-ok1', 'PC1', 8, 'Paciente relatou melhora consistente.');
  const cShared = adicionarEnvioAudio(ctrlColega, 'col-shared', 'PC1', 9, 'Sessão com transcrição completa.');
  DRIVE_CHAMADAS.forcarErroDriveAppTrashIds.add(cShared.fidAudio);

  irParaBrt(2026, 12, 29, 4, 15, 0);

  // 1) monitorarPing_() desacoplado: rodar ping NÃO toca nenhum áudio nem chama _envioLimparAudiosColegas_
  const corpoPingFn = FONTE_CODIGO.slice(FONTE_CODIGO.indexOf('function monitorarPing_()'), FONTE_CODIGO.indexOf('function _e3AvisarFalhaPing_('));
  const resPing = S('monitorarPing_()');
  ok('B1 monitorarPing_() 100% desacoplado da faxina (zero chamada no código e zero áudio tocado ao rodar monitor)',
    resPing.ok === true &&
    corpoPingFn.indexOf('_envioLimparAudiosColegas_') === -1 &&
    DRIVE_CHAMADAS.setTrashed.length === 0 &&
    DRIVE_CHAMADAS.restPatch.length === 0 &&
    DRIVE_CHAMADAS.restDelete.length === 0);

  // 2) simularFaxinaColegasEnsaio() 100% somente-leitura
  const abasSaudeAntes = lerMapaSaudeRobos().linhas;
  const ens = S('simularFaxinaColegasEnsaio()');
  const abaEnvColEnsaio = av(`_ageLer_(_ageAba_(WORKBOOKS['${ctrlColega.id}'], ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false))`);
  ok('B2 simularFaxinaColegasEnsaio() é 100% read-only: identifica 2 elegíveis, protege os 3 perfis do dono, 0 setTrashed, 0 escrita em Envios_Sessao e 0 escrita em Saúde_Robôs',
    ens.ok === true &&
    ens.modo === 'ensaio_somente_leitura' &&
    ens.protegidos_dono === 3 &&
    ens.verificados === 4 &&
    ens.sem_texto_valido === 2 &&
    ens.elegiveis === 2 &&
    ens.apagados === 0 &&
    DRIVE_CHAMADAS.setTrashed.length === 0 &&
    DRIVE_CHAMADAS.restPatch.length === 0 &&
    abaEnvColEnsaio.every(x => !x.audio_expurgado_em) &&
    !lerMapaSaudeRobos().linhas.motor3_faxina_colegas,
    ens);

  // 3) executarFaxinaColegasDiaria_() usa setTrashed(true) primário + PATCH {trashed:true} fallback, ZERO DELETE, e protege 100% o dono
  const corpoFaxinaFn = FONTE_CODIGO.slice(FONTE_CODIGO.indexOf('function _envioLimparAudiosColegas_('), FONTE_CODIGO.indexOf('function _anotCompAtivas_('));
  const execFax = S('executarFaxinaColegasDiaria_()');
  ok('B3 Blindagem tripla do dono intacta: 0 áudios de PROF_VMC / VMC / _calDoDono_ tocados',
    execFax.protegidos_dono === 3 &&
    !h.FILES[d1.fidAudio].naLixeira &&
    !h.FILES[d2.fidAudio].naLixeira &&
    !h.FILES[d3.fidAudio].naLixeira);

  ok('B4 Lixeira 30d primária (setTrashed) + fallback PATCH {trashed:true} e ZERO DELETE irreversível no código e em runtime',
    execFax.apagados === 2 &&
    execFax.sem_texto_valido === 2 &&
    execFax.falhas === 0 &&
    DRIVE_CHAMADAS.restDelete.length === 0 &&
    !/['"]delete['"]/i.test(corpoFaxinaFn) &&
    DRIVE_CHAMADAS.setTrashed.length === 1 &&
    DRIVE_CHAMADAS.setTrashed[0].id === cOk1.fidAudio &&
    DRIVE_CHAMADAS.setTrashed[0].trashed === true &&
    DRIVE_CHAMADAS.restPatch.length === 1 &&
    DRIVE_CHAMADAS.restPatch[0].id === cShared.fidAudio &&
    DRIVE_CHAMADAS.restPatch[0].body.trashed === true &&
    !h.FILES[cRecente.fidAudio].naLixeira &&
    !h.FILES[cVazio.fidAudio].naLixeira &&
    !h.FILES[cErroTxt.fidAudio].naLixeira,
    { execFax, DRIVE_CHAMADAS });

  // Restaurar Session padrão do arnês (np@exemplo.test -> PROF_NP) para os próximos blocos
  global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
  h.memo(true);
});

// =========================================================================
// BLOCO C — Estorno de Cota Diária em Falha / Exceção & Clamp >= 0 (E14)
// =========================================================================
console.log('\nC. Estorno de Cota Diária em Falha/Exceção & Clamp >= 0 (Nunca Negativo)');
tenta('C', () => {
  irParaBrt(2026, 12, 29, 10, 0, 0);
  const dataHoje = '2026-12-29';
  const tokProf = h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
  const P1 = h.novoPaciente('Helena Cota Teste', 'helena.cota@pac.test');
  h.memo(); h.aceite(P1, 'PROF_NP'); h.memo();

  // 1) Clamp >= 0 direto em _estornarEmail_ / _reservarEmail_ (partindo de 0, vazio ou negativo corrompido)
  delete h.PROPS['lembretes:' + dataHoje];
  S("_estornarEmail_('lembretes', 1)");
  const aposZero = h.PROPS['lembretes:' + dataHoje];
  h.PROPS['lembretes:' + dataHoje] = '-5';
  S("_estornarEmail_('lembretes', 2)");
  const aposCorrompido = h.PROPS['lembretes:' + dataHoje];
  ok('C1 Clamp >= 0 garantido: estorno sobre contador zerado ou corrompido nunca fica negativo',
    aposZero === '0' && aposCorrompido === '0',
    { aposZero, aposCorrompido });

  // 2) Falha transitória em enviarLembretes_ estorna cota e desfaz marca na planilha
  delete h.PROPS['lembretes:' + dataHoje];
  const rLem = h.post({
    acao: 'profSalvarLembrete',
    token: tokProf,
    siglaPaciente: P1,
    dados: { id: 'lem-est-1', tipo: 'auto', recorrencia: 'diaria', periodicidade: 'diaria', data_inicio: '2026-12-29', hora: '09:30' }
  });
  forcarFalhaMail = true;
  h.memo(true);
  const gFalha = S('enviarLembretes_')(irParaBrt(2026, 12, 29, 10, 5, 0));
  const cotaAposFalhaLem = h.PROPS['lembretes:' + dataHoje];
  forcarFalhaMail = false;
  h.memo(true);
  const gSucesso = S('enviarLembretes_')(irParaBrt(2026, 12, 29, 10, 10, 0));
  const cotaAposSucessoLem = h.PROPS['lembretes:' + dataHoje];
  ok('C2 enviarLembretes_: falha MailApp estorna lembretes:AAAA-MM-DD para 0 e tentativa seguinte consome exatamente 1',
    rLem.ok === true &&
    gFalha.falhas >= 1 &&
    cotaAposFalhaLem === '0' &&
    gSucesso.enviados === 1 &&
    cotaAposSucessoLem === '1',
    { cotaAposFalhaLem, cotaAposSucessoLem, gFalha, gSucesso });

  // 3) Falha transitória em _ageAvisarPaciente_ (mesmo no limite MAX - 1 -> vai a MAX e estorna para MAX - 1!)
  h.PROPS['sessoes:' + dataHoje] = '59'; // SESSOES_EMAIL_DIA_MAX = 60
  const idSesC = 'ses-cota-1';
  h.post({
    acao: 'profSalvarSessao',
    token: tokProf,
    periodo: { de: '2026-12-01', ate: '2026-12-31' },
    dados: { id: idSesC, sigla: P1, data: '2026-12-30', hora: '15:00', duracao_min: 50, modalidade: 'online', avisos: ['confirmacao', 'lembrete'] }
  });
  lancarExcecaoMail = true;
  const avFalha = h.post({ acao: 'profAvisarSessao', token: tokProf, id: idSesC, dados: { tipo: 'confirmacao' } });
  const cotaSessoesAposFalha = h.PROPS['sessoes:' + dataHoje];
  lancarExcecaoMail = false;
  const avOk = h.post({ acao: 'profAvisarSessao', token: tokProf, id: idSesC, dados: { tipo: 'confirmacao' } });
  const cotaSessoesAposOk = h.PROPS['sessoes:' + dataHoje];
  ok('C3 _ageAvisarPaciente_: exceção na 60ª vaga estorna de 60 para 59 (não bloqueia a vaga!) e reenvio seguinte usa a 60ª vaga com sucesso',
    avFalha.ok === true && avFalha.enviado === false && avFalha.motivo === 'falha' &&
    cotaSessoesAposFalha === '59' &&
    avOk.ok === true && avOk.enviado === true && avOk.motivo === '' &&
    cotaSessoesAposOk === '60',
    { avFalha, cotaSessoesAposFalha, avOk, cotaSessoesAposOk });

  delete h.PROPS['sessoes:' + dataHoje];
  delete h.PROPS['lembretes:' + dataHoje];
});

// =========================================================================
// BLOCO D — Trava de Silêncio Noturno 22h00–06h59 BRT nas Retentativas (E14)
// =========================================================================
console.log('\nD. Silêncio Noturno 22h00–06h59 BRT nas Retentativas Pós-Meia-Noite de enviarAvisosSessao_');
tenta('D', () => {
  irParaBrt(2026, 12, 28, 18, 0, 0);
  const tokProf = h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
  const P2 = h.novoPaciente('Lucas Silencio Noturno', 'lucas.noite@pac.test');
  h.memo(); h.aceite(P2, 'PROF_NP'); h.memo();

  // Ligar avisos_sessao = Sim e google_calendar = Sim na Config_Agenda do profissional NP
  av(`(function () {
    _ageConfigGravar_(ctrl, 'avisos_sessao', 'Sim');
    _ageConfigGravar_(ctrl, 'google_calendar', 'Sim');
  })()`);

  // Sessão em 30/12 às 08:00 BRT -> lembrete de 36h cairia às 20:00 de 28/12 (_msgEnvia_ -> '2026-12-28 20:00')
  const idSesNoite = 'ses-noite-retry-1';
  h.post({
    acao: 'profSalvarSessao',
    token: tokProf,
    periodo: { de: '2026-12-01', ate: '2026-12-31' },
    dados: { id: idSesNoite, sigla: P2, data: '2026-12-30', hora: '08:00', duracao_min: 50, modalidade: 'presencial', avisos: ['lembrete'] }
  });
  // Dispensar lembrete48 e lembrete_dia para testar isoladamente a retentativa de `lembrete`
  av(`(function () {
    var aba = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, false);
    _ageEsquecer_(aba);
    var l = _ageLer_(aba).filter(function (x) { return x.id === '${idSesNoite}'; })[0];
    _ageGravar_(aba, COLUNAS_SESSOES, l.__linha, { lembrete48_em: 'dispensado', gcal_sinc: 'pendente' });
  })()`);

  // Às 20:05 BRT de 28/12 o envio falha transitoriamente -> marca volta para '' (pendente de retentativa!)
  ENVIOS_MAIL.length = 0;
  forcarFalhaMail = true;
  h.memo(true);
  const r2005 = S('enviarAvisosSessao_')(irParaBrt(2026, 12, 28, 20, 5, 0));
  forcarFalhaMail = false;
  ok('D1 Às 20h05 BRT o lembrete vence e falha transitoriamente, deixando a sessão elegível para retentativa',
    r2005.silencio_noturno === 0 && r2005.vencendo === 1 && r2005.falhas === 1 && ENVIOS_MAIL.length === 0,
    r2005);

  // Marcar gcal_sinc = pendente para provar que sincronizações silenciosas continuam funcionando de madrugada!
  av(`(function () {
    var aba = _ageAba_(ctrl, ABA_SESSOES, COLUNAS_SESSOES, false);
    _ageEsquecer_(aba);
    var l = _ageLer_(aba).filter(function (x) { return x.id === '${idSesNoite}'; })[0];
    _ageGravar_(aba, COLUNAS_SESSOES, l.__linha, { gcal_sinc: 'pendente' });
  })()`);
  CHAMADAS_CALENDAR.length = 0;

  // Testar bordas noturnas exatas: 22:00 BRT, 23:59 BRT, 00:05 BRT (pós-meia-noite!) e 06:59 BRT
  h.memo(true); const r2200 = S('enviarAvisosSessao_')(irParaBrt(2026, 12, 28, 22, 0, 0));
  const calRodouNaMadrugada = CHAMADAS_CALENDAR.length > 0;
  h.memo(true); const r0005 = S('enviarAvisosSessao_')(irParaBrt(2026, 12, 29, 0, 5, 0));
  h.memo(true); const r0659 = S('enviarAvisosSessao_')(irParaBrt(2026, 12, 29, 6, 59, 0));

  ok('D2 Entre 22h00 e 06h59 BRT (incluindo retentativa pós-meia-noite 00h05 e borda 06h59): ZERO e-mail enviado ao paciente, mantendo Calendar/sincronizações ativas',
    r2200.silencio_noturno === 1 && r2200.vencendo === 0 && r2200.enviados === 0 &&
    r0005.silencio_noturno === 1 && r0005.vencendo === 0 && r0005.enviados === 0 &&
    r0659.silencio_noturno === 1 && r0659.vencendo === 0 && r0659.enviados === 0 &&
    ENVIOS_MAIL.length === 0 &&
    calRodouNaMadrugada === true,
    { r2200, r0005, r0659, calRodouNaMadrugada });

  // Às 07:00 BRT exatas: janela abre e a retentativa sai normalmente!
  h.memo(true);
  const r0700 = S('enviarAvisosSessao_')(irParaBrt(2026, 12, 29, 7, 0, 0));
  ok('D3 Às 07h00 BRT exatas a janela reabre e o lembrete retido sai normalmente uma única vez',
    r0700.silencio_noturno === 0 &&
    r0700.vencendo === 1 &&
    r0700.enviados === 1 &&
    ENVIOS_MAIL.filter(m => m.to === 'lucas.noite@pac.test').length === 1,
    r0700);
});

// =========================================================================
// BLOCO E — Expurgo Seletivo > 7 Dias em ScriptProperties (E14)
// =========================================================================
console.log('\nE. Expurgo Seletivo > 7 Dias em ScriptProperties Após 00h05 BRT (Preservação 100% de Segredos/Config)');
tenta('E', () => {
  CACHE_MAP.clear();
  // Popular 18 propriedades permanentes/sensíveis (incluindo armadilhas com datas no sufixo!)
  const permanentes = {
    GEMINI_API_KEY: 'AIzaSy-segredo-intocavel',
    GOOGLE_OAUTH_CLIENT_ID: '374005-client.apps.googleusercontent.com',
    GOOGLE_OAUTH_CLIENT_SECRET: 'GOCSPX-segredo-oauth',
    SEGREDO_SESSAO: h.PROPS.SEGREDO_SESSAO,
    PIMENTA_SENHA: 'pimenta-intocavel-vmc',
    IA_MODELO_CLINICO_OVERRIDE: 'gemini-4-hydrogen',
    e3_ultimo_aviso_ping: '1766000000000',
    E3_CONFIG_FIXA: 'ativo',
    E3_TESTE_DATA: '2026-01-01',
    SENTINELA_PLANILHA_ID: PAINEL_SAUDE_ID,
    SENTINELA_ULTIMO_EMAIL_JSON: '{"assinatura":"ok"}',
    SISTEMA_VMC_ID: '1B6DbaQ8pq1oRudP_7tWikGAFpzL5ldqG_N0u6HHzGI0',
    'gcal:PROF_VMC': '{"refresh_token":"rt-1"}',
    'gcal:2026-01-01': '{"armadilha_prefixo_gcal":true}',
    'envio:PROF_VMC': '{"refresh_token":"rt-env"}',
    'envio:2026-01-01': '{"armadilha_prefixo_envio":true}',
    'TOKEN_API:2026-01-01': 'armadilha-token-com-data',
    'IA_CACHE:2026-01-01': 'armadilha-ia-com-data'
  };
  Object.assign(h.PROPS, permanentes);

  // Cotas recentes (<= 7 dias em relação a 2026-12-29: 2026-12-22 = 7d exatos, 2026-12-29 = 0d) -> DEVEM FICAR
  const cotasRecentes = {
    'emails:2026-12-29': '3',
    'lembretes:2026-12-25': '12',
    'sessoes:2026-12-22': '8', // 7 dias exatos -> NÃO é > 7 dias, deve ficar!
    'proprios:PROF_NP:2026-12-22': '2'
  };
  Object.assign(h.PROPS, cotasRecentes);

  // Cotas antigas (> 7 dias: 2026-12-21 = 8d, novembro/outubro) -> DEVEM SAIR
  const cotasAntigas = [
    'emails:2026-12-21',
    'redefinicoes:2026-12-20',
    'lembretes:2026-12-01',
    'sessoes:2026-11-15',
    'cobrancas:2026-10-30',
    'proprios:2026-12-10',
    'proprios:PROF_NP:2026-12-21',
    'proprios:PROF_VMC:2026-11-01'
  ];
  cotasAntigas.forEach(k => { h.PROPS[k] = '5'; });

  // 1) Antes das 00:05 BRT (00:04 BRT): não roda expurgo
  h.memo(true);
  const antes0005 = S('_motor3ExpurgarCotasAntigas_')({ data: '2026-12-29', hora: '00:04' });
  ok('E1 Antes das 00h05 BRT (00h04) o expurgo não roda e mantém todas as chaves intactas',
    antes0005.executou === false && cotasAntigas.every(k => h.PROPS[k] === '5'),
    antes0005);

  // 2) Às 00:06 BRT via enviarLembretes_: expurga exatamente as 8 chaves > 7d e preserva 100% das permanentes + <= 7d
  const leiturasAntes = contGetKeysProps;
  h.memo(true);
  const rod0006 = S('enviarLembretes_')(irParaBrt(2026, 12, 29, 0, 6, 0));
  const leiturasApos1 = contGetKeysProps;

  const todasPermanentesIntactas = Object.keys(permanentes).every(k => h.PROPS[k] === permanentes[k]);
  const todasRecentesIntactas = Object.keys(cotasRecentes).every(k => h.PROPS[k] === cotasRecentes[k]);
  const todasAntigasRemovidas = cotasAntigas.every(k => !Object.prototype.hasOwnProperty.call(h.PROPS, k));

  ok('E2 Após 00h05 BRT: remove 8/8 contadores > 7 dias e preserva 100% das 18 propriedades permanentes/armadilhas + 4 cotas <= 7 dias',
    rod0006.cotas_expurgadas === 8 &&
    todasPermanentesIntactas &&
    todasRecentesIntactas &&
    todasAntigasRemovidas,
    { expurgadas: rod0006.cotas_expurgadas, todasPermanentesIntactas, todasRecentesIntactas, todasAntigasRemovidas });

  // 3) Segunda rodada no mesmo dia civil (00:11 BRT): CacheService impede releitura de ScriptProperties
  h.memo(true);
  S('enviarLembretes_')(irParaBrt(2026, 12, 29, 0, 11, 0));
  ok('E3 Trava diária via CacheService evita releitura de ScriptProperties nas rodadas seguintes de 5 min',
    leiturasApos1 === leiturasAntes + 1 && contGetKeysProps === leiturasApos1);
});

// =========================================================================
// BLOCO F — Monitor Diário, 4 Gatilhos Idempotentes, Backup Semanal & 4 Heartbeats Zero-PII
// =========================================================================
console.log('\nF. Monitor Diário, 4 Gatilhos Idempotentes, Throttle 15m, Backup Dominical & Zero-PII em Saúde_Robôs');
tenta('F', () => {
  // 1) Texto corrigido "O monitor diário" em _e3AvisarFalhaPing_
  ENVIOS_MAIL.length = 0;
  delete h.PROPS.e3_ultimo_aviso_ping;
  statusPingSimulado = 503;
  corpoPingSimulado = () => 'Service Unavailable';
  const rPingFail = S('monitorarPing_()');
  statusPingSimulado = 200;
  corpoPingSimulado = () => JSON.stringify({ ok: true, versao_pacote: S('VERSAO_PACOTE') });
  ok('F1 _e3AvisarFalhaPing_ envia "O monitor diário" (zero "monitor horário" no Código.js) e grava FALHA em motor3_ping_interno',
    rPingFail.ok === false &&
    rPingFail.email_enviado === true &&
    ENVIOS_MAIL.length === 1 &&
    /O monitor diário não conseguiu confirmar que o servidor está no ar\./.test(ENVIOS_MAIL[0].body) &&
    FONTE_CODIGO.indexOf('monitor horário') === -1 &&
    lerMapaSaudeRobos().linhas.motor3_ping_interno.status === 'FALHA',
    ENVIOS_MAIL[0] && ENVIOS_MAIL[0].body);

  // Novo ping verde destrava motor3_ping_interno para VERDE (E8/E15)
  const rPingVerde = S('monitorarPing_()');
  ok('F2 Recuperação do ping atualiza motor3_ping_interno imediatamente para VERDE (E8/E15)',
    rPingVerde.ok === true && lerMapaSaudeRobos().linhas.motor3_ping_interno.status === 'VERDE');

  // 2) instalarGatilhos(): limpa legados + recria 4 gatilhos exatos com idempotência em múltiplas execuções
  GATILHOS_ATIVOS.length = 0;
  global.ScriptApp.newTrigger('backupDiario_').timeBased().everyDays(1).create();
  global.ScriptApp.newTrigger('backupSobDemanda_').timeBased().everyDays(1).create();
  global.ScriptApp.newTrigger('gatilhoExternoNaoGerenciado_').timeBased().everyDays(1).create();

  const msg1 = S('instalarGatilhos()');
  const msg2 = S('instalarGatilhos()'); // 2ª execução consecutiva -> deve remover os 4 e recriar os mesmos 4!
  const gerenciados = GATILHOS_ATIVOS.filter(t => t.getHandlerFunction() !== 'gatilhoExternoNaoGerenciado_');
  const porHandler = {};
  gerenciados.forEach(t => { porHandler[t.getHandlerFunction()] = t._cfg; });

  ok('F3 instalarGatilhos() é idempotente (remove 4 na 2ª chamada, mantém gatilhos não-gerenciados e registra os 4 gatilhos exatos em America/Sao_Paulo)',
    /2 gatilho\(s\) antigo\(s\) removido\(s\)/.test(msg1) &&
    /4 gatilho\(s\) antigo\(s\) removido\(s\)/.test(msg2) &&
    gerenciados.length === 4 &&
    GATILHOS_ATIVOS.length === 5 &&
    porHandler.monitorarPing_ && porHandler.monitorarPing_.atHour === 7 && porHandler.monitorarPing_.everyDays === 1 && porHandler.monitorarPing_.tz === 'America/Sao_Paulo' &&
    porHandler.enviarLembretes_ && porHandler.enviarLembretes_.everyMinutes === 5 &&
    porHandler.executarFaxinaColegasDiaria_ && porHandler.executarFaxinaColegasDiaria_.atHour === 4 && porHandler.executarFaxinaColegasDiaria_.nearMinute === 15 && porHandler.executarFaxinaColegasDiaria_.everyDays === 1 && porHandler.executarFaxinaColegasDiaria_.tz === 'America/Sao_Paulo' &&
    porHandler.executarBackupSemanal_ && porHandler.executarBackupSemanal_.weekDay === 'SUNDAY' && porHandler.executarBackupSemanal_.atHour === 3 && porHandler.executarBackupSemanal_.nearMinute === 30 && porHandler.executarBackupSemanal_.tz === 'America/Sao_Paulo',
    { msg1, msg2, porHandler });

  // 3) Throttle de 15 min em motor3_lembretes_5min + bypass imediato em falha/sem_cota + auto-recuperação
  CACHE_MAP.delete('m3:hb_lembretes_15m');
  const t1000 = irParaBrt(2026, 12, 29, 11, 0, 0).getTime();
  const hb1 = S('_motor3HeartbeatLembretes_')({ profissionais: 1, vencendo: 0, enviados: 0, sem_cota: 0, falhas: 0, cotas_expurgadas: 0 }, t1000);
  const hbSkip5m = S('_motor3HeartbeatLembretes_')({ profissionais: 1, vencendo: 0, enviados: 1, sem_cota: 0, falhas: 0, cotas_expurgadas: 0 }, t1000 + 5 * 60 * 1000);
  const hbUrgenteFalha = S('_motor3HeartbeatLembretes_')({ profissionais: 1, vencendo: 1, enviados: 0, sem_cota: 0, falhas: 1, cotas_expurgadas: 0 }, t1000 + 7 * 60 * 1000);
  const stDuranteFalha = lerMapaSaudeRobos().linhas.motor3_lembretes_5min.status;
  const hbRecuperaVerde = S('_motor3HeartbeatLembretes_')({ profissionais: 1, vencendo: 0, enviados: 1, sem_cota: 0, falhas: 0, cotas_expurgadas: 0 }, t1000 + 10 * 60 * 1000);
  const stAposRecuperar = lerMapaSaudeRobos().linhas.motor3_lembretes_5min.status;
  const hbApos15m = S('_motor3HeartbeatLembretes_')({ profissionais: 1, vencendo: 0, enviados: 2, sem_cota: 0, falhas: 0, cotas_expurgadas: 0 }, t1000 + 26 * 60 * 1000);

  ok('F4 Heartbeat motor3_lembretes_5min: poupa escrita dentro de 15m, fura throttle imediatamente em falha/sem_cota e na recuperação VERDE, e regrava após 15m',
    hb1.ok === true && !hb1.pulado_throttle_15m &&
    hbSkip5m.ok === true && hbSkip5m.pulado_throttle_15m === true &&
    hbUrgenteFalha.ok === true && !hbUrgenteFalha.pulado_throttle_15m && stDuranteFalha === 'FALHA' &&
    hbRecuperaVerde.ok === true && !hbRecuperaVerde.pulado_throttle_15m && stAposRecuperar === 'VERDE' &&
    hbApos15m.ok === true && !hbApos15m.pulado_throttle_15m,
    { hb1, hbSkip5m, hbUrgenteFalha, stDuranteFalha, hbRecuperaVerde, stAposRecuperar, hbApos15m });

  // 4) Backup semanal / rodarBackupAgora registra motor3_backup_planilhas em Saúde_Robôs
  // Garantir que SISTEMA_VMC_ID existe em FILES com pai 'pasta-raiz' para _e3PastaRaiz_()
  const sisId = S('SISTEMA_VMC_ID');
  h.FILES[sisId] = { pai: 'pasta-raiz', nome: 'Sistema_VMC', texto: 'planilha-global', tipo: 'application/vnd.google-apps.spreadsheet', naLixeira: false };
  irParaBrt(2026, 12, 29, 3, 30, 0);
  const resBk = S('executarBackupSemanal_()');
  const linhaBk = lerMapaSaudeRobos().linhas.motor3_backup_planilhas;
  const contBk = JSON.parse((linhaBk && linhaBk.contagens_json) || '{}');
  ok('F5 executarBackupSemanal_() executa backupSobDemanda_() limpo e grava motor3_backup_planilhas { presentes, esperados, erros, duracao_s } VERDE',
    resBk.ok === true &&
    resBk.erros === 0 &&
    resBk.presentes === resBk.esperados &&
    resBk.presentes > 0 &&
    linhaBk && linhaBk.status === 'VERDE' &&
    contBk.presentes === resBk.presentes &&
    contBk.esperados === resBk.esperados &&
    contBk.erros === 0 &&
    typeof contBk.duracao_s === 'number',
    { resBk, linhaBk });

  // 5) Auditoria adversarial Zero-PII nos 4 heartbeats + teste de injeção de PII em _motor3ContagensZeroPii_
  const injetado = S('_motor3ContagensZeroPii_')({
    enviados: 4,
    ok_flag: true,
    nome_paciente: 'Mariana Conceição Silva',
    sigla: 'MCS',
    email: 'mariana@paciente.com',
    cpf: '123.456.789-00',
    telefone: '11 99888-7766',
    'chave invalida!': 99,
    nan_val: NaN,
    inf_val: Infinity
  });
  const mapaFinal = lerMapaSaudeRobos();
  const ids4 = ['motor3_lembretes_5min', 'motor3_faxina_colegas', 'motor3_ping_interno', 'motor3_backup_planilhas'];
  const dumpSaude = JSON.stringify(mapaFinal.linhas);

  ok('F6 Zero-PII absoluto: os 4 heartbeats existem em Saúde_Robôs em BRT e _motor3ContagensZeroPii_ descarta 100% de strings/nomes/siglas/e-mails/CPFs/telefones',
    Object.keys(injetado).join(',') === 'enviados,ok_flag' &&
    ids4.every(id => !!mapaFinal.linhas[id] && / BRT$/.test(String(mapaFinal.linhas[id].ultimo_batimento_brt))) &&
    !/Mariana|Helena|Lucas|@|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/i.test(dumpSaude),
    { injetado, chavesSaude: Object.keys(mapaFinal.linhas) });

  // 6) Isolamento try/catch: queda total de Saúde_Robôs jamais derruba ping, faxina, lembretes ou backup
  forcarErroSaudeRobos = true;
  CACHE_MAP.delete('m3:hb_lembretes_15m');
  const errosAntes = logErros.length;
  const pIso = S('monitorarPing_()');
  const fIso = S('executarFaxinaColegasDiaria_()');
  const lIso = S('enviarLembretes_')(irParaBrt(2026, 12, 29, 12, 0, 0));
  const bIso = S('rodarBackupAgora()');
  forcarErroSaudeRobos = false;

  ok('F7 Isolamento try/catch: indisponibilidade de Saúde_Robôs não derruba monitorarPing_, executarFaxinaColegasDiaria_, enviarLembretes_ nem rodarBackupAgora e não polui console.error',
    pIso.ok === true && fIso.ok === true && lIso.ok === true && bIso.ok === true && logErros.length === errosAntes,
    { pIsoOk: pIso.ok, fIsoOk: fIso.ok, lIsoOk: lIso.ok, bIsoOk: bIso.ok, novosErros: logErros.slice(errosAntes) });
});

console.log('\nRESULTADO: ' + (falhas ? falhas + ' FALHA(S) em ' + passo + ' provas' : 'OK — ' + passo + '/' + passo + ' provas'));
process.exit(falhas ? 1 : 0);
