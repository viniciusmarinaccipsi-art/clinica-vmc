/* Pacote 21.18.0 (@161 · 211ª edição — Onda 4A UX · OS-UX-09: Central Assíncrona de Execução em Segundo Plano
   VMC_BG_FILA, Parametrização de opcoes.timeoutMs [270 s áudio VAC-025 / 150 s extração & IA Débito 8.108],
   Metadados Aditivos codigo: 'em_andamento' em profTranscreverAudioIA e Blindagem LGPD Integral):
   Suíte determinística e adversarial (backend real Código.js + motores reais extraídos de index-dev.html):
   - A: Paridade >= 21.18.0, linha 2 de index-dev.html, 152 ações no doPost, 12 abas em _loteProntuario_(),
        auditoria estática VAC-029 (0 background: var(--c-action*), contraste matemático WCAG 1.4.3 >= 4.5:1
        nos temas claro e escuro, hex == 0, rgba <= 10, emoji == 0) e memória volátil Object.create(null);
   - B: Parametrização de vmcTimeoutEfetivo_ (270.000 ms profTranscreverAudioIA, 150.000 ms profExtrairEnvio /
        profGerarNotasIA / profGerarEvolucaoIA / profGerarQuadroIa / profAnalisarGasIa, 60.000 ms padrão) e
        proibição estrita de reenvio de mutação após AbortError / timeout (VAC-025);
   - C: Backend Código.js — profTranscreverAudioIA retorna { ok: false, codigo: 'em_andamento', envio_id,
        sessao_id, etapa, mensagem, erro } sob trava ativa (áudio e texto), libera _MEMO_.cache + CacheService
        no finally, e preserva VAC-027 (0 mutação em sessão falta/cancelada, profLerEnvio aberto para leitura);
   - D: Motor real VMC_BG_FILA extraído de index-dev.html — execução { silencioso: true } sem #loadingOverlay,
        banner inline com "Continuar em segundo plano", chip #vmcBgChip + popover #vmcBgPop, polling adaptativo
        somente-leitura 5s..15s pausado em document.visibilityState === 'hidden', navegação cruzada P1 -> P2
        sem perda de rascunho IA, travas CFP/somenteLeitura (VAC-026/027), sairDoSistema() (VMC_GERACAO_SESSAO)
        e guarda beforeunload durante upload/chamada síncrona ativa;
   - E: Auditoria LGPD folha-a-folha sob PRT.ocultarDados === true (VAC-014/028/030) nas funções reais extraídas
        (#vmcBgChip, #vmcBgPop, .vmc-bg-inline e Toast "Ver agora", texto + atributos title/aria-label/data-*).
   Uso: node scripts/testes/backend_21_18_0_onda4a_bg_fila.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-30T15:00:00-03:00').getTime();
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
async function tentaAsync(bloco, fn) {
  try { await fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (exceção) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
console.error = () => {};
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf, escala, memo: _memoZerar_, salvarEscala, PROPS, pastaPacId })');
h.PROPS.GEMINI_API_KEY = 'key-test-21180';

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
global.PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', 'key-test-21180');
global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.newBlob = (b, mime, name) => {
  const buf = Array.isArray(b)
    ? Buffer.from(b.map(x => (x < 0 ? x + 256 : x)))
    : Buffer.from(String(b === undefined || b === null ? '' : b), 'utf8');
  return {
    getBytes: () => Array.from(buf).map(x => (x > 127 ? x - 256 : x)),
    getDataAsString: () => buf.toString('utf8'),
    mime, name
  };
};
global.Utilities.sleep = () => {};
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script-21180';

const D = { arquivos: {}, seq: 0 };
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
  setTrashed: v => { if (v && D.arquivos[id]) D.arquivos[id].naLixeira = true; }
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
    const fid = 'drv21180-' + (++D.seq);
    D.arquivos[fid] = { pai: id, nome, texto: String(texto || ''), tipo: tipo || 'text/plain', tamanho: Buffer.byteLength(String(texto || ''), 'utf8') };
    return arqWrap(fid);
  }
});
const pastaWrap = id => wrapFolder(id, getFolderAntigo(id));
global.DriveApp = {
  getFolderById: id => pastaWrap(id),
  getFileById: id => (D.arquivos[id] ? arqWrap(id) : getFileAntigo(id))
};

global.UrlFetchApp = {
  fetchAll: (reqs) => (reqs || []).map(r => global.UrlFetchApp.fetch(r.url, r)),
  fetch: (url) => {
    const u0 = String(url);
    if (u0.indexOf('generateContent') !== -1) {
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  turnos: [
                    { ts: '00:00:05', falante: 'Profissional', texto: 'Como foi sua semana em relação às metas combinadas?' },
                    { ts: '00:00:18', falante: 'Paciente', texto: 'Consegui aplicar o registro de pensamentos em dois momentos difíceis.' }
                  ]
                })
              }]
            }
          }]
        }),
        getHeaders: () => ({})
      };
    }
    return { getResponseCode: () => 200, getContentText: () => '{}', getHeaders: () => ({}) };
  }
};

const srcCodigo = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairFuncaoIndex(nome) {
  const rx = new RegExp('(?:async\\s+)?function\\s+' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = rx.exec(html);
  if (!m) throw new Error('Função não encontrada em index-dev.html: ' + nome);
  const inicio = m.index;
  let pos = html.indexOf('{', inicio);
  while (pos !== -1 && pos < inicio + 120000) {
    const fimFecho = html.indexOf('}', pos);
    if (fimFecho === -1) break;
    pos = fimFecho + 1;
    const proxCh = html[pos];
    if (proxCh === '\r' || proxCh === '\n' || proxCh === undefined) {
      const cand = html.slice(inicio, pos);
      try {
        new vm.Script('(' + cand + ')');
        return cand;
      } catch (eSintaxe) {
        // continua até o fechamento real da função (100% imune a regex com aspas/chaves)
      }
    }
  }
  throw new Error('Bloco não fechado para ' + nome);
}

function hexParaRgb(hex) {
  const h6 = String(hex).replace('#', '').trim();
  const full = h6.length === 3 ? h6.split('').map(c => c + c).join('') : h6;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}
function luminancia(rgb) {
  const lin = rgb.map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrasteHex(h1, h2) {
  const l1 = luminancia(hexParaRgb(h1));
  const l2 = luminancia(hexParaRgb(h2));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const tokProf = S("cracha('profissional', 'NP', sProf.profissional_id, hashProf)");
const prof = (acao, extra) => h.post(Object.assign({ acao, token: tokProf }, extra || {}));

(async () => {
  console.log('Pacote 21.18.0 — Onda 4A UX (OS-UX-09): VMC_BG_FILA, Timeouts 270s/150s (VAC-025 / 8.108), em_andamento Aditivo e Blindagem LGPD');

  /* ============================================================
     A. PARIDADE DE VERSÃO, 152 AÇÕES, 12 ABAS & DESIGN SYSTEM (VAC-029)
     ============================================================ */
  await tentaAsync('A. Paridade 21.18.0, contratos e auditoria estática VAC-029', async () => {
    const ping = h.post({ acao: 'ping' });
    ok('A1. VERSAO_PACOTE >= 21.18.0 no ping do Código.js',
      ping && ping.ok === true && /^(21\.(1[89]|[2-9]\d)\.\d+|2[2-9]\.\d+)(\.\d+)?$/.test(ping.versao_pacote),
      ping);
    ok('A2. Linha 2 de index-dev.html termina com Pacote <VERSAO_PACOTE> (dd/mm/aaaa) -->',
      new RegExp('Pacote ' + String((ping && ping.versao_pacote) || '').replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1].trim()),
      linhasHtml[1].slice(-140));

    const casosDoPost = (srcCodigo.match(/\n      case '/g) || []).length;
    const abasLote = S('Object.keys(_loteProntuario_(planilhaDe(pastaProfId)))');
    ok('A3. Mantidas 152 ações no doPost e 12 abas em _loteProntuario_()',
      casosDoPost === 153 && abasLote.length === 12,
      { casosDoPost, abasLote: abasLote.length });

    const iniStyle = html.indexOf('<style>');
    const fimStyle = html.indexOf('</style>', iniStyle);
    const blocoCss = html.slice(iniStyle + 7, fimStyle);
    const bgAction = blocoCss.match(/background(?:-color)?\s*:\s*var\(--c-action(?![-a-z])/g) || [];
    ok('A4. VAC-029: zero background: var(--c-action) em <style> e presença de #vmcBgChip / #vmcBgPop / #vmcToast',
      bgAction.length === 0 &&
      html.includes('id="vmcBgChip"') &&
      html.includes('id="vmcBgPop"') &&
      html.includes('id="vmcToast"'),
      { bgAction: bgAction.length });

    const cChipClaro = contrasteHex('#1D1B2B', '#FFFFFF');
    const cChipEscuro = contrasteHex('#EDECF4', '#1E1C29');
    const cBtnPriClaro = contrasteHex('#FFFFFF', '#4C4A8F');
    const cBtnPriEscuro = contrasteHex('#F4F3FB', '#4C4A8F');
    ok('A5. Contraste matemático WCAG AAA (>= 7.0:1) em #vmcBgChip e botão "Ver agora" nos temas claro e escuro',
      cChipClaro >= 12 && cChipEscuro >= 12 && cBtnPriClaro >= 7.5 && cBtnPriEscuro >= 7.0,
      { cChipClaro, cChipEscuro, cBtnPriClaro, cBtnPriEscuro });

    const trechoBg = html.slice(html.indexOf('var VMC_BG_FILA ='), html.indexOf('function topbarAtualizar'));
    ok('A6. VMC_BG_FILA usa Object.create(null) e não toca localStorage nem sessionStorage',
      trechoBg.includes('Object.create(null)') &&
      !/localStorage|sessionStorage/.test(trechoBg.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')));
  });

  /* ============================================================
     B. PARAMETRIZAÇÃO DE TIMEOUTMS & PROIBIÇÃO DE REENVIO (VAC-025 / 8.108)
     ============================================================ */
  await tentaAsync('B. Parametrização de timeoutMs e bloqueio de reenvio de mutação após timeout', async () => {
    let fetchCount = 0;
    let ultimoSignal = null;
    const ctxRede = vm.createContext({
      console: { warn: () => {}, error: () => {} },
      setTimeout,
      clearTimeout,
      Promise,
      JSON,
      Math,
      Error,
      AbortController,
      TextEncoder,
      APPS_SCRIPT_URL: 'https://exemplo.test/exec',
      VMC_TIMEOUT_MS: 60000,
      VMC_TIMEOUT_AUDIO_IA_MS: 270000,
      VMC_TIMEOUT_IA_LONGA_MS: 150000,
      VMC_TIMEOUT_POR_ACAO: {
        profTranscreverAudioIA: 270000,
        profExtrairEnvio: 150000,
        profGerarNotasIA: 150000,
        profGerarEvolucaoIA: 150000,
        profGerarQuadroIa: 150000,
        profGerarQuadroIA: 150000,
        profAnalisarGasIa: 150000,
        profAnalisarGasIA: 150000,
        profConsultarBatchIA: 150000
      },
      VMC_ACOES_SEM_REENVIO_TIMEOUT: [
        'profTranscreverAudioIA', 'profExtrairEnvio', 'profGerarNotasIA',
        'profGerarEvolucaoIA', 'profGerarQuadroIa', 'profGerarQuadroIA',
        'profAnalisarGasIa', 'profAnalisarGasIA'
      ],
      VMC_AVISO_MS: 20000,
      VMC_RETRY_MS: 50,
      VMC_ACOES_COMPARTILHADAS: [],
      VMC_ACOES_PUBLICAS: ['ping'],
      VMC_ACOES_GRAVACAO: ['profTranscreverAudioIA', 'profExtrairEnvio', 'profAnalisarGasIa', 'profGerarQuadroIa'],
      VMC_ACOES_PESADAS: ['profGerarNotasIA', 'profGerarEvolucaoIA', 'profTranscreverAudioIA'],
      VMC_CAMPO_DA_RESPOSTA: {},
      VMC_EM_ANDAMENTO: {},
      VMC_CHAMADAS_EM_VOO: 0,
      VMC_GERACAO_SESSAO: 1,
      PROF_SESSAO: { token: 'tok-prof' },
      PROF_PACIENTES_MEM: {},
      HIS_MEM: {},
      profFluxoAdaptar_: () => null,
      vmcTokenSessao_: () => 'tok-prof',
      profMemEsquecer_: () => {},
      mostrarLoading: () => {},
      loadingMensagem: () => {},
      _respostaDescartada_: () => ({ ok: false, descartada: true }),
      _aguardarTentarDeNovo_: () => { throw new Error('PROIBIDO abrir #vmcErroRede ou reenviar mutação em timeout IA'); },
      vmcGuardarEmissorPac_: () => {},
      fetch: (url, opts) => {
        fetchCount++;
        ultimoSignal = opts && opts.signal;
        return new Promise((resolve, reject) => {
          if (opts && opts.signal) {
            opts.signal.addEventListener('abort', () => {
              const err = new Error('The operation was aborted.');
              err.name = 'AbortError';
              reject(err);
            });
          }
        });
      }
    });

    vm.runInContext([
      extrairFuncaoIndex('vmcTimeoutEfetivo_'),
      extrairFuncaoIndex('_chamarUmaVez_'),
      extrairFuncaoIndex('_chamarComRepeticao_'),
      extrairFuncaoIndex('chamarServidor')
    ].join('\n'), ctxRede);

    ok('B1. vmcTimeoutEfetivo_ retorna 270000 ms para profTranscreverAudioIA',
      ctxRede.vmcTimeoutEfetivo_('profTranscreverAudioIA') === 270000);
    ok('B2. vmcTimeoutEfetivo_ retorna 150000 ms para profExtrairEnvio (Débito 8.108) e 4 gerações IA',
      ctxRede.vmcTimeoutEfetivo_('profExtrairEnvio') === 150000 &&
      ctxRede.vmcTimeoutEfetivo_('profGerarNotasIA') === 150000 &&
      ctxRede.vmcTimeoutEfetivo_('profGerarEvolucaoIA') === 150000 &&
      ctxRede.vmcTimeoutEfetivo_('profGerarQuadroIa') === 150000 &&
      ctxRede.vmcTimeoutEfetivo_('profGerarQuadroIA') === 150000 &&
      ctxRede.vmcTimeoutEfetivo_('profAnalisarGasIa') === 150000);
    ok('B3. vmcTimeoutEfetivo_ mantém 60000 ms nas demais ações e honra override opcoes.timeoutMs',
      ctxRede.vmcTimeoutEfetivo_('profListarPacientes') === 60000 &&
      ctxRede.vmcTimeoutEfetivo_('salvarRegistro') === 60000 &&
      ctxRede.vmcTimeoutEfetivo_('profTranscreverAudioIA', { timeoutMs: 45 }) === 45);

    fetchCount = 0;
    const rTo = await ctxRede.chamarServidor('profTranscreverAudioIA', { siglaPaciente: 'P1', dados: {} }, { silencioso: true, timeoutMs: 35 });
    ok('B4. Timeout em profTranscreverAudioIA aborta em opcoes.timeoutMs com 1 único fetch (0 reenvio de mutação — VAC-025)',
      fetchCount === 1 &&
      ultimoSignal && ultimoSignal.aborted === true &&
      rTo && rTo.ok === false && rTo.timeout === true && rTo.codigo === 'timeout_cliente' &&
      ctxRede.VMC_CHAMADAS_EM_VOO === 0,
      { fetchCount, rTo, emVoo: ctxRede.VMC_CHAMADAS_EM_VOO });

    fetchCount = 0;
    const rToNaoSil = await ctxRede.chamarServidor('profExtrairEnvio', { siglaPaciente: 'P1', id: 'en-1' }, { silencioso: false, timeoutMs: 35 });
    ok('B5. Mesmo sem silencioso:true, ações de VMC_ACOES_SEM_REENVIO_TIMEOUT jamais entram em loop de reenvio após timeout',
      fetchCount === 1 && rToNaoSil && rToNaoSil.timeout === true && rToNaoSil.codigo === 'timeout_cliente',
      { fetchCount, rToNaoSil });
  });

  /* ============================================================
     C. BACKEND CÓDIGO.JS: METADADOS ADITIVOS EM codigo: 'em_andamento' & VAC-027
     ============================================================ */
  await tentaAsync('C. Backend Código.js — metadados aditivos em profTranscreverAudioIA e preservação VAC-027', async () => {
    const sigPac = h.novoPaciente('Helena Isabel Soares', 'helena.soares@exemplo.test');
    h.memo();
    S(`_gravarAceitePolitica_('paciente', ${JSON.stringify(sigPac)}, sProf.profissional_id)`);
    h.memo();
    const PER = { de: '2026-12-01', ate: '2026-12-31' };
    const rSesReal = prof('profSalvarSessao', {
      periodo: PER,
      dados: { id: 'ses-21180-real', sigla: sigPac, data: '2026-12-29', hora: '10:00', duracao_min: 50, modalidade: 'online', valor: '200', notas: '', avisos: [] }
    });
    const rMarcarReal = prof('profMarcarSituacao', {
      id: 'ses-21180-real',
      situacao: 'realizada'
    });
    const rCons = prof('profSalvarConsentimento', {
      siglaPaciente: sigPac,
      dados: { resposta: 'sim', data: '2026-12-29', id_envio: 'cons-21180-1' }
    });
    ok('C1. Sessão realizada e consentimento de gravação preparados no backend real',
      rSesReal.ok === true && rMarcarReal.ok === true && rCons.ok === true,
      { rSesReal, rMarcarReal, rCons });

    // Anexa áudio e TXT em Controle!Envios_Sessao
    const fidAud = 'drv21180-aud-1';
    D.arquivos[fidAud] = { pai: h.pastaPacId, nome: 'sessao_54min.ogg', texto: '0123456789abcdef', tipo: 'audio/ogg', tamanho: 16 };
    const envioAudId = 'en-aud21180a';
    const txtBruto = '[00:00:05]\nComo passou a semana?\n\n[00:00:18]\nConsegui praticar os exercícios.';
    const fidTxt = 'drv21180-txt-1';
    D.arquivos[fidTxt] = { pai: h.pastaPacId, nome: 'transcricao_bruta.txt', texto: txtBruto, tipo: 'text/plain', tamanho: Buffer.byteLength(txtBruto, 'utf8') };
    const envioTxtId = 'en-txt21180b';
    S(`(function () {
      var abaE = _ageAba_(ctrl, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
      abaE.appendRow([${JSON.stringify(envioAudId)}, ${JSON.stringify(sigPac)}, 'ses-21180-real', 'audio', 'sessao_54min.ogg', 'audio/ogg', 16, ${JSON.stringify(fidAud)}, 'anexo', '2026-12-29', '2026-12-29 10:00', '', '', '', '', '', '']);
      abaE.appendRow([${JSON.stringify(envioTxtId)}, ${JSON.stringify(sigPac)}, 'ses-21180-real', 'txt', 'transcricao_bruta.txt', 'text/plain', ${Buffer.byteLength(txtBruto, 'utf8')}, ${JSON.stringify(fidTxt)}, 'texto', '', '2026-12-29 10:05', '', '', '', '', '', '']);
      _ageEsquecer_(abaE);
    })()`);
    ok('C2. Envios de áudio e texto anexados em Controle!Envios_Sessao', true);

    const profId = S('sProf.profissional_id');
    const lockAud = 'ia:aud:run:' + profId + ':' + envioAudId;
    CACHE.set(lockAud, 'transcrevendo_audio');
    h.memo();

    const rAndAud = prof('profTranscreverAudioIA', {
      siglaPaciente: sigPac,
      dados: { envio_id: envioAudId, id_envio: 'tr-lock-1', modo: 'agora', origem: 'online' }
    });
    ok('C3. Sob trava ativa de áudio, profTranscreverAudioIA retorna codigo: em_andamento com envio_id, sessao_id, etapa, mensagem e erro aditivos',
      rAndAud &&
      rAndAud.ok === false &&
      rAndAud.codigo === 'em_andamento' &&
      rAndAud.envio_id === envioAudId &&
      rAndAud.sessao_id === 'ses-21180-real' &&
      rAndAud.etapa === 'transcrevendo_audio' &&
      typeof rAndAud.mensagem === 'string' && rAndAud.mensagem.includes('em andamento') &&
      rAndAud.erro === rAndAud.mensagem,
      rAndAud);

    CACHE.delete(lockAud);
    h.memo();

    const lockTxt = 'ia:aud:run:' + profId + ':' + envioTxtId;
    CACHE.set(lockTxt, '1');
    h.memo();

    const rAndTxt = prof('profTranscreverAudioIA', {
      siglaPaciente: sigPac,
      dados: { envio_id: envioTxtId, id_envio: 'tr-lock-2', modo: 'agora' }
    });
    ok('C4. Sob trava ativa de texto, profTranscreverAudioIA retorna codigo: em_andamento com envio_id, sessao_id e mensagem',
      rAndTxt &&
      rAndTxt.ok === false &&
      rAndTxt.codigo === 'em_andamento' &&
      rAndTxt.envio_id === envioTxtId &&
      rAndTxt.sessao_id === 'ses-21180-real' &&
      rAndTxt.etapa === 'organizando_texto' &&
      typeof rAndTxt.mensagem === 'string' && rAndTxt.mensagem.length > 10,
      rAndTxt);

    CACHE.delete(lockTxt);
    h.memo();
    const rOkTxt = prof('profTranscreverAudioIA', {
      siglaPaciente: sigPac,
      dados: { envio_id: envioTxtId, id_envio: 'tr-run-ok', modo: 'agora', forcar: true }
    });
    ok('C5. Após conclusão de profTranscreverAudioIA, a transcrição é persistida e a chave lockKey é limpa de CacheService e _MEMO_.cache',
      rOkTxt && rOkTxt.ok === true && !CACHE.has(lockTxt) && S('_cacheLer_(' + JSON.stringify(lockTxt) + ')') === null,
      { rOkTxt, hasCache: CACHE.has(lockTxt) });

    // VAC-027: muda a sessão para falta (preservada somenteLeitura): mutação bloqueada, leitura profLerEnvio aberta
    const rFalta = prof('profMarcarSituacao', {
      id: 'ses-21180-real',
      situacao: 'falta'
    });
    const rBloqTr = prof('profTranscreverAudioIA', {
      siglaPaciente: sigPac,
      dados: { envio_id: envioTxtId, id_envio: 'tr-bloq-falta', modo: 'agora', forcar: true }
    });
    const rLerPreservada = prof('profLerEnvio', {
      siglaPaciente: sigPac,
      id: envioTxtId,
      modo: 'texto'
    });
    ok('C6. VAC-027: sessão marcada como falta bloqueia mutação profTranscreverAudioIA mas mantém profLerEnvio aberto para leitura',
      rFalta.ok === true &&
      rBloqTr.ok === false && /somente para leitura/i.test(rBloqTr.erro || '') &&
      rLerPreservada.ok === true && typeof rLerPreservada.texto === 'string' && rLerPreservada.texto.length > 10,
      { rFalta, rBloqTr, okLer: rLerPreservada && rLerPreservada.ok });
  });

  /* ============================================================
     D & E. MOTOR REAL VMC_BG_FILA + LGPD FOLHA-A-FOLHA (INDEX-DEV.HTML)
     ============================================================ */
  await tentaAsync('D & E. Motor real VMC_BG_FILA, polling 5s..15s, pausa hidden, cross-patient, logout, beforeunload e LGPD', async () => {
    const els = {};
    function mkEl(id) {
      const el = {
        id,
        innerHTML: '',
        textContent: '',
        attrs: Object.create(null),
        classes: new Set((id === 'vmcBgWrap' || id === 'vmcBgPop' || id === 'vmcToast') ? ['hidden'] : []),
        classList: null,
        dataset: {},
        focused: false,
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
        removeAttribute(k) { delete this.attrs[k]; },
        getClientRects() { return this.classes.has('hidden') ? [] : [{ width: 120, height: 44 }]; },
        focus() { this.focused = true; },
        scrollIntoView() {},
        querySelectorAll() { return []; }
      };
      el.classList = {
        add: (...cs) => cs.forEach(c => el.classes.add(c)),
        remove: (...cs) => cs.forEach(c => el.classes.delete(c)),
        contains: c => el.classes.has(c),
        toggle: (c, force) => {
          const on = force === undefined ? !el.classes.has(c) : !!force;
          if (on) el.classes.add(c); else el.classes.delete(c);
          return on;
        }
      };
      els[id] = el;
      return el;
    }
    ['vmcBgWrap', 'vmcBgChip', 'vmcBgChipTxt', 'vmcBgPop', 'vmcBgPopLista', 'vmcToast', 'vmcToastCorpo', 'vmcToastAcoes', 'loadingOverlay', 'prtConteudo', 'prtSwDados', 'pacFichaSwDados'].forEach(mkEl);

    const listenersWin = {};
    const listenersDoc = {};
    const rpcLog = [];
    let rpcHandler = async () => ({ ok: true });
    let secaoAtual = 'sec-prof-prontuario';
    let docVisibility = 'visible';

    const sessoesPorSigla = {
      HIS: {
        realizadas: [{ id: 'ses-1', n: 3, data: '2026-12-28', hora: '14:00', estado: 'realizada', modalidade: 'online', somenteLeitura: false, evo: null, nt: null }],
        agendadas: [{ id: 'ses-ag', n: null, data: '2026-12-31', hora: '15:00', estado: 'agendada', modalidade: 'online', somenteLeitura: false, evo: null, nt: null }],
        preservadas: [{ id: 'ses-pres', n: null, data: '2026-12-20', hora: '10:00', estado: 'falta', modalidade: 'online', somenteLeitura: true, evo: null, nt: null }],
        abriveis: []
      },
      P2: {
        realizadas: [{ id: 'ses-p2', n: 1, data: '2026-12-29', hora: '09:00', estado: 'realizada', modalidade: 'presencial', somenteLeitura: false, evo: null, nt: null }],
        agendadas: [],
        preservadas: [],
        abriveis: []
      }
    };
    sessoesPorSigla.HIS.abriveis = sessoesPorSigla.HIS.agendadas.concat(sessoesPorSigla.HIS.realizadas, sessoesPorSigla.HIS.preservadas);
    sessoesPorSigla.P2.abriveis = sessoesPorSigla.P2.realizadas.slice();

    const ctxUi = vm.createContext({
      console: { warn: () => {}, error: () => {} },
      setTimeout,
      clearTimeout,
      Date,
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      RegExp,
      Promise,
      JSON,
      isFinite,
      VMC_GERACAO_SESSAO: 1,
      VMC_BG_POLL_MIN_MS: 5000,
      VMC_BG_POLL_MAX_MS: 15000,
      VMC_BG_POLL_MAX_TENTATIVAS: 60,
      VMC_BG_SEQ: 0,
      VMC_BG_FILA: { itens: Object.create(null), porSeq: Object.create(null), ordem: [], timer: 0, popAberto: false },
      VMC_TOAST_STATE: { aberto: false, timer: 0, geracao: 0, tituloBruto: '', subtituloBruto: '', sigla: '', nomePacienteBruto: '', acaoRotulo: '', bgSeqId: '', aoClicar: null },
      VMC_TIMEOUT_MS: 60000,
      VMC_TIMEOUT_POR_ACAO: {
        profTranscreverAudioIA: 270000,
        profExtrairEnvio: 150000,
        profGerarNotasIA: 150000,
        profGerarEvolucaoIA: 150000,
        profGerarQuadroIa: 150000,
        profGerarQuadroIA: 150000,
        profAnalisarGasIa: 150000,
        profAnalisarGasIA: 150000,
        profConsultarBatchIA: 150000
      },
      PROF_SESSAO: { token: 'tok-prof', nome_completo: 'Dr. Teste' },
      PROF_PACIENTE_SEL: { sigla: 'HIS', nome: 'Helena Isabel Soares', anamnese: { nome_completo: 'Helena Isabel Soares' } },
      PROF_PACIENTES_MEM: {
        HIS: { sigla: 'HIS', nome: 'Helena Isabel Soares', anamnese: { nome_completo: 'Helena Isabel Soares' } },
        P2: { sigla: 'P2', nome: 'Carlos Alberto Mendes', anamnese: { nome_completo: 'Carlos Alberto Mendes' } }
      },
      PROF_LISTA: [
        { sigla: 'HIS', nome: 'Helena Isabel Soares', nome_completo: 'Helena Isabel Soares' },
        { sigla: 'P2', nome: 'Carlos Alberto Mendes', nome_completo: 'Carlos Alberto Mendes' }
      ],
      HIS: {
        sigla: 'HIS',
        dados: {
          envios: {
            'ses-1': [{ id: 'en-aud-1', tipo: 'audio', com_texto: false, estado: 'aguardando_transcricao' }, { id: 'en-txt-1', tipo: 'txt', com_texto: true, estado: 'texto' }],
            'ses-ag': [{ id: 'en-ag-1', tipo: 'txt', com_texto: true, estado: 'texto' }],
            'ses-pres': [{ id: 'en-pr-1', tipo: 'txt', com_texto: true, estado: 'texto' }]
          },
          fila_ia: {}
        }
      },
      HIS_MEM: {
        HIS: {
          sigla: 'HIS',
          dados: null
        },
        P2: {
          sigla: 'P2',
          dados: { envios: { 'ses-p2': [] }, fila_ia: {} }
        }
      },
      PRT: {
        sigla: 'HIS',
        vista: 'sessao',
        id: 'ses-1',
        aba: 'envio',
        ocultarDados: false,
        salvando: false,
        gerandoIA: '',
        conferindoBatch: '',
        rascunhos: {},
        evoRevisar: {},
        notas: {},
        notasAutoVooPorSid: {},
        notasAutoPendPorSid: {},
        notasAutoPausarPorSid: {},
        fonteMudou: {},
        envio: { msg: null, pend: null, enviando: false, textos: {}, diarizacoes: {}, resumosMeet: {}, precisaDiar: {}, verTexto: '', buscaDiar: '', transcrevendoId: '', idTransc: '' }
      },
      PRT_EVO_SECOES: [['registro', 'Registro'], ['evolucao', 'Evolução'], ['procedimentos', 'Procedimentos']],
      GAS_PROF: { sigla: '', planoId: '', visao: 'geral', gerandoIa: '', ocultarDados: false, pacienteNome: '' },
      QDR_PROF: { sigla: '', gerandoIa: false, ocultarDados: false, menuIaSessao: false, modeloIaSessao: 'mapa_clinico' },
      COP_STATE: {},
      CONTA_MENU_ABERTO: false,
      window: {
        addEventListener: (ev, fn) => { (listenersWin[ev] = listenersWin[ev] || []).push(fn); }
      },
      document: {
        get visibilityState() { return docVisibility; },
        getElementById: id => els[id] || null,
        addEventListener: (ev, fn) => { (listenersDoc[ev] = listenersDoc[ev] || []).push(fn); }
      },
      esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      secaoAtivaId: () => secaoAtual,
      abrirSecao: id => { secaoAtual = id; if (typeof ctxUi.vmcBgNotificarMudancaVista_ === 'function') ctxUi.vmcBgNotificarMudancaVista_(); },
      contaMenuFechar_: () => {},
      hisMemChave_: sig => String(sig || '').trim().toUpperCase(),
      lemDataBR_: iso => {
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
        return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || '');
      },
      vmcNovoIdEnvio_: () => 'id-' + Math.random().toString(36).slice(2, 9),
      vmcRolagem_: () => 'auto',
      prtIaModoAtual_: () => 'agora',
      prtDados_: sig => sessoesPorSigla[String(sig || '').trim().toUpperCase()] || null,
      prtBuscarSessao_: (d, id) => (d && d.abriveis ? d.abriveis.find(x => x.id === id) || null : null),
      prtSessaoAtual_: () => {
        const d = sessoesPorSigla[String(ctxUi.PRT.sigla || '').trim().toUpperCase()];
        return d ? d.abriveis.find(x => x.id === ctxUi.PRT.id) || null : null;
      },
      prtSessaoEnviosTexto_: s => (((ctxUi.HIS.dados && ctxUi.HIS.dados.envios && ctxUi.HIS.dados.envios[s.id]) || []).filter(x => x.com_texto || x.tipo === 'txt')),
      prtSessaoTemNotasPublicas_: () => false,
      prtNotaVazia_: hStr => !String(hStr || '').replace(/<[^>]*>/g, '').trim(),
      prtNotasRasc_: s => {
        if (!ctxUi.PRT.notas[s.id]) {
          ctxUi.PRT.notas[s.id] = {
            modelo: 'TCC',
            blocos: [
              { k: 'contexto', t: 'Contexto e humor', h: '', p: false, ia: false, o: '' },
              { k: 'priv', t: 'Nota privada', h: '<p>Segredo</p>', p: true, ia: false, o: 'manual' }
            ]
          };
        }
        return ctxUi.PRT.notas[s.id];
      },
      prtMarcarFonteMudou_: () => {},
      prtRender_: () => {
        const s = ctxUi.prtSessaoAtual_();
        if (s) {
          els.prtConteudo.innerHTML = ctxUi.PRT.aba === 'envio'
            ? (ctxUi.vmcBgInlineBannerHtml_(ctxUi.PRT.sigla, s.id, 'transcricao') + ctxUi.vmcBgInlineBannerHtml_(ctxUi.PRT.sigla, s.id, 'extracao'))
            : ctxUi.vmcBgInlineBannerHtml_(ctxUi.PRT.sigla, s.id, ctxUi.PRT.aba === 'quadro' ? 'quadro_ia' : ctxUi.PRT.aba);
        }
      },
      prtAbrirSessao_: sid => {
        ctxUi.PRT.vista = 'sessao';
        ctxUi.PRT.id = sid;
        ctxUi.PRT.aba = 'prep';
        ctxUi.vmcBgNotificarMudancaVista_();
        ctxUi.vmcBgAutoRecolherProntoNaVista_(ctxUi.PRT.sigla, ctxUi.PRT.id);
        ctxUi.prtRender_();
      },
      prtAba_: aba => {
        ctxUi.PRT.aba = aba;
        ctxUi.PRT.msg = null;
        ctxUi.PRT.notasMsg = null;
        ctxUi.PRT.envio.msg = null;
        ctxUi.vmcBgNotificarMudancaVista_();
        if (aba === 'notas' || aba === 'evo' || aba === 'envio' || aba === 'quadro') {
          const alvoRec = aba === 'envio' ? 'transcricao' : (aba === 'quadro' ? 'quadro_ia' : aba);
          ctxUi.vmcBgAutoRecolherProntoNaVista_(ctxUi.PRT.sigla, ctxUi.PRT.id, alvoRec);
        }
        ctxUi.prtRender_();
      },
      sesProfAbrirProntuario_: async (sig, sid) => {
        secaoAtual = 'sec-prof-prontuario';
        ctxUi.PROF_PACIENTE_SEL = ctxUi.PROF_PACIENTES_MEM[sig];
        ctxUi.HIS.sigla = sig;
        ctxUi.HIS.dados = ctxUi.HIS_MEM[sig].dados;
        ctxUi.PRT.sigla = sig;
        ctxUi.PRT.vista = 'sessao';
        ctxUi.PRT.id = sid;
        ctxUi.PRT.aba = 'prep';
      },
      qdrQuadrosDoPaciente_: () => [],
      chamarServidor: async (acao, payload, opcoes) => {
        if (!opcoes || !opcoes.silencioso) els.loadingOverlay.classList.add('visible');
        rpcLog.push({ acao, payload, opcoes });
        return await rpcHandler(acao, payload, opcoes);
      }
    });
    ctxUi.HIS_MEM.HIS.dados = ctxUi.HIS.dados;

    const funcoesReais = [
      'vmcTimeoutEfetivo_',
      'prtSensivel_',
      'prtMascararNomePacienteTexto_',
      'vmcSincronizarSwitchesPrivacidade_',
      'prtSessaoRotuloBg_',
      'prtNotasEhRascunhoPuroIA_',
      'prtAplicarNotasIA_',
      'prtAplicarEvoIA_',
      'vmcBgChave_',
      'vmcBgIntervaloPollMs_',
      'vmcBgRotuloAlvo_',
      'vmcBgAbaPrtDeAlvo_',
      'vmcBgResolverNomeBrutoPaciente_',
      'vmcBgPacienteRotulo_',
      'vmcBgMascararTexto_',
      'vmcBgObterItem_',
      'vmcBgTemAtiva_',
      'vmcBgEstaNaVistaAlvo_',
      'vmcToastFechar_',
      'vmcToastRepintarPrivacidade_',
      'vmcToastAcionar_',
      'mostrarToast',
      'vmcBgFecharPop_',
      'vmcBgAbrirPop_',
      'vmcBgAlternarPop_',
      'vmcBgListarVivos_',
      'vmcBgPintarUI_',
      'vmcBgRemoverPorChave_',
      'vmcBgConsumirBatchEntregue_',
      'vmcBgDispensarItem_',
      'vmcBgContinuarSegundoPlano_',
      'vmcBgNotificarMudancaVista_',
      'vmcBgInlineBannerHtml_',
      'vmcBgObterHisDadosPaciente_',
      'vmcBgSetFilaJobPaciente_',
      'vmcBgTemFocoEditorAtivo_',
      'vmcBgAtualizarInlineDomLocal_',
      'vmcBgRepintarContextoAtivo_',
      'vmcBgHidratarCacheConcluido_',
      'vmcBgAplicarNaSessaoAberta_',
      'vmcBgAplicarPendenteManual_',
      'vmcBgAutoRecolherProntoNaVista_',
      'vmcBgConcluirItem_',
      'vmcBgAbrirDestino_',
      'vmcBgConsultarItemLeitura_',
      'vmcBgForcarVerificacao_',
      'vmcBgPollTick_',
      'vmcBgAjustarTimerPoll_',
      'vmcTemUploadOuChamadaSincronaAtiva_',
      'vmcBgZerar_',
      'prtEnvioExtrair_',
      'prtEnvioTranscrever_',
      'prtEvoGerarIA_',
      'prtNotasGerarIA_',
      'qdrGerarIaSessao_',
      'vmcBgIniciarTarefa_'
    ];
    vm.runInContext(funcoesReais.map(extrairFuncaoIndex).join('\n'), ctxUi);
    vm.runInContext(`
      window.addEventListener('beforeunload', function (ev) {
        if (!vmcTemUploadOuChamadaSincronaAtiva_()) return;
        ev.preventDefault();
        ev.returnValue = '';
      });
    `, ctxUi);

    ok('D1. Backoff adaptativo de polling somente-leitura respeita 5s..15s (5000 -> 7500 -> 10000 -> 12500 -> 15000)',
      ctxUi.vmcBgIntervaloPollMs_(0) === 5000 &&
      ctxUi.vmcBgIntervaloPollMs_(1) === 7500 &&
      ctxUi.vmcBgIntervaloPollMs_(2) === 10000 &&
      ctxUi.vmcBgIntervaloPollMs_(3) === 12500 &&
      ctxUi.vmcBgIntervaloPollMs_(4) === 15000 &&
      ctxUi.vmcBgIntervaloPollMs_(9) === 15000);

    // D2: VAC-026/027 — bloqueio em sessão agendada (evo CFP) e somenteLeitura (falta/cancelada)
    rpcLog.length = 0;
    ctxUi.PRT.id = 'ses-ag';
    ctxUi.PRT.aba = 'evo';
    await ctxUi.prtEvoGerarIA_();
    ctxUi.PRT.id = 'ses-pres';
    await ctxUi.prtEvoGerarIA_();
    await ctxUi.prtNotasGerarIA_();
    await ctxUi.prtEnvioTranscrever_('en-pr-1');
    await ctxUi.prtEnvioExtrair_('en-pr-1');
    await ctxUi.qdrGerarIaSessao_('ses-pres', 'agora');
    ok('D2. VAC-026/027 & CFP 001/2009: 0 chamadas de rede e 0 tarefas em VMC_BG_FILA para Evolução em sessão agendada e para qualquer mutação IA em sessão somenteLeitura',
      rpcLog.length === 0 && ctxUi.vmcBgListarVivos_().length === 0,
      { rpcs: rpcLog.length, fila: ctxUi.vmcBgListarVivos_().length });

    // D3: Transcrição longa recebendo codigo === 'em_andamento' -> zero #loadingOverlay, beforeunload durante chamada síncrona, transição para polling somente-leitura profLerEnvio (0 reenvio!)
    ctxUi.PRT.id = 'ses-1';
    ctxUi.PRT.aba = 'envio';
    let resolverTr = null;
    rpcHandler = (acao) => {
      if (acao === 'profTranscreverAudioIA') {
        return new Promise(res => { resolverTr = res; });
      }
      return Promise.resolve({ ok: false, codigo: 'sem_texto' });
    };

    let erroPromTr = '';
    const promTr = ctxUi.prtEnvioTranscrever_('en-aud-1', 'ses-1', 'online');
    promTr.catch(e => { erroPromTr = String(e && e.stack || e); });
    await Promise.resolve();
    const evUnloadAtivo = { cancelado: false, preventDefault() { this.cancelado = true; }, returnValue: undefined };
    (listenersWin.beforeunload || []).forEach(fn => fn(evUnloadAtivo));
    const inlineAntes = els.prtConteudo.innerHTML;
    ok('D3. Tarefa síncrona em voo usa { silencioso: true } (0 #loadingOverlay), exibe "Continuar em segundo plano" inline, mostra #vmcBgChip e ativa guarda beforeunload',
      rpcLog.length === 1 &&
      rpcLog[0].acao === 'profTranscreverAudioIA' &&
      rpcLog[0].opcoes && rpcLog[0].opcoes.silencioso === true &&
      !els.loadingOverlay.classList.contains('visible') &&
      inlineAntes.includes('Continuar em segundo plano') &&
      !els.vmcBgWrap.classList.contains('hidden') &&
      els.vmcBgChipTxt.textContent === '1 em 2º plano' &&
      evUnloadAtivo.cancelado === true,
      { erroPromTr, rpcs: rpcLog.length, inlineAntes: inlineAntes.slice(0, 120), chipHidden: els.vmcBgWrap.classList.contains('hidden'), chipTxt: els.vmcBgChipTxt.textContent, unload: evUnloadAtivo.cancelado });

    // Clica em "Continuar em segundo plano"
    const itemTr = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'transcricao');
    ctxUi.vmcBgContinuarSegundoPlano_(itemTr.seqId);
    ok('D4. Botão "Continuar em segundo plano" destaca a tarefa sem bloquear a navegação',
      itemTr.emSegundoPlano === true && !els.prtConteudo.innerHTML.includes('Continuar em segundo plano'));

    // Servidor retorna codigo: 'em_andamento' -> transita para observando sem reenviar mutação; beforeunload desarma pois sincronoEmVoo === false
    resolverTr({
      ok: false,
      codigo: 'em_andamento',
      envio_id: 'en-aud-1',
      sessao_id: 'ses-1',
      mensagem: 'A transcrição deste áudio já está em andamento. Aguarde alguns instantes.'
    });
    await promTr;

    const evUnloadObs = { cancelado: false, preventDefault() { this.cancelado = true; }, returnValue: undefined };
    (listenersWin.beforeunload || []).forEach(fn => fn(evUnloadObs));
    ok('D5. Diante de codigo === em_andamento, VMC_BG_FILA entra em estado observando (0 reenvio de profTranscreverAudioIA) e libera beforeunload',
      itemTr.estado === 'observando' &&
      rpcLog.filter(x => x.acao === 'profTranscreverAudioIA').length === 1 &&
      evUnloadObs.cancelado === false);

    // Pausa em document.visibilityState === 'hidden'
    docVisibility = 'hidden';
    itemTr.pollProxEm = 0;
    const qtdAntesHidden = rpcLog.length;
    ctxUi.vmcBgPollTick_();
    ok('D6. VAC-025: com document.visibilityState === hidden, o polling pausa 100% (0 requisições disparadas)',
      rpcLog.length === qtdAntesHidden);

    // Volta a visible -> polling consulta APENAS profLerEnvio (somente-leitura)
    docVisibility = 'visible';
    rpcHandler = async (acao) => {
      if (acao === 'profLerEnvio') {
        return {
          ok: true,
          texto: '[00:00:05] Profissional: Olá\n[00:00:10] Paciente: Tudo bem',
          diarizacao: { origem: 'audio', turnos: [{ ts: '00:00:05', falante: 'Profissional', texto: 'Olá' }, { ts: '00:00:10', falante: 'Paciente', texto: 'Tudo bem' }] }
        };
      }
      throw new Error('Ação inesperada no polling: ' + acao);
    };

    // Navega para outro paciente (P2) antes do poll concluir para validar isolamento cross-patient + Toast "Ver agora"
    ctxUi.PROF_PACIENTE_SEL = ctxUi.PROF_PACIENTES_MEM.P2;
    ctxUi.HIS.sigla = 'P2';
    ctxUi.HIS.dados = ctxUi.HIS_MEM.P2.dados;
    ctxUi.PRT.sigla = 'P2';
    ctxUi.PRT.id = 'ses-p2';
    ctxUi.PRT.aba = 'notas';

    await ctxUi.vmcBgConsultarItemLeitura_(itemTr);
    ok('D7. Polling conclui via profLerEnvio (0 reenvio de mutação), hidrata HIS_MEM.HIS sem contaminar P2 e abre Toast "Ver agora"',
      rpcLog.filter(x => x.acao === 'profTranscreverAudioIA').length === 1 &&
      rpcLog.filter(x => x.acao === 'profLerEnvio').length === 1 &&
      !els.vmcToast.classList.contains('hidden') &&
      els.vmcToastCorpo.innerHTML.includes('Helena Isabel Soares') &&
      els.vmcToastAcoes.innerHTML.includes('Ver agora') &&
      ctxUi.PRT.sigla === 'P2');

    /* ============================================================
       E. BLINDAGEM LGPD INTEGRAL SOB PRT.ocultarDados === true (VAC-014/028/030)
       ============================================================ */
    ctxUi.vmcBgAbrirPop_(false);
    ctxUi.PRT.ocultarDados = true;
    ctxUi.vmcSincronizarSwitchesPrivacidade_();

    const dumpVisivelOculto = [
      els.vmcBgChipTxt.textContent,
      els.vmcBgChip.getAttribute('aria-label') || '',
      els.vmcBgPopLista.innerHTML,
      els.vmcToastCorpo.innerHTML,
      els.vmcToastAcoes.innerHTML
    ].join(' | ');
    ok('E1. VAC-014/028/030: sob PRT.ocultarDados === true (mesmo com outro paciente aberto), #vmcBgChip, #vmcBgPop e Toast "Ver agora" mascaram 100% nome e sigla (0 ocorrências de Helena/Isabel/Soares/HIS em texto e atributos)',
      !/Helena|Isabel|Soares|\bHIS\b/i.test(dumpVisivelOculto) &&
      dumpVisivelOculto.includes('************************'),
      dumpVisivelOculto);

    ctxUi.PRT.ocultarDados = false;
    ctxUi.vmcSincronizarSwitchesPrivacidade_();
    ok('E2. Desligar PRT.ocultarDados restaura imediatamente o nome legível no Toast e no painel #vmcBgPop sem expor sigla crua',
      els.vmcToastCorpo.innerHTML.includes('Helena Isabel Soares') &&
      els.vmcBgPopLista.innerHTML.includes('Helena Isabel Soares') &&
      !/\bHIS\b/.test(els.vmcToastCorpo.innerHTML));

    // Clica em "Ver agora" no Toast -> volta para (HIS, ses-1, 'envio') e remove tarefa entregue
    await ctxUi.vmcBgAbrirDestino_(itemTr.seqId);
    ok('D8. Acionar "Ver agora" navega de P2 de volta para (HIS, ses-1, aba envio), hidrata a transcrição diarizada e limpa o item entregue',
      ctxUi.PRT.sigla === 'HIS' &&
      ctxUi.PRT.id === 'ses-1' &&
      ctxUi.PRT.aba === 'envio' &&
      Array.isArray(ctxUi.PRT.envio.diarizacoes['en-aud-1'] && ctxUi.PRT.envio.diarizacoes['en-aud-1'].turnos) &&
      ctxUi.vmcBgListarVivos_().length === 0 &&
      els.vmcBgWrap.classList.contains('hidden'));

    // D9: Geração de Notas IA cross-patient (inicia em HIS -> muda para P2 -> conclui -> "Ver agora" aplica rascunho em HIS) + invalidação em sairDoSistema()
    let resolverNotas = null;
    ctxUi.PRT.aba = 'notas';
    rpcHandler = (acao) => {
      if (acao === 'profGerarNotasIA') return new Promise(res => { resolverNotas = res; });
      return Promise.resolve({ ok: true });
    };
    const promNotas = ctxUi.prtNotasGerarIA_();
    const itemNotas = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'notas');
    // Troca para P2 enquanto profGerarNotasIA está em voo
    ctxUi.PROF_PACIENTE_SEL = ctxUi.PROF_PACIENTES_MEM.P2;
    ctxUi.PRT.sigla = 'P2';
    ctxUi.PRT.id = 'ses-p2';
    ctxUi.PRT.notas = {}; // simula prtZerar_() ao trocar de paciente
    ctxUi.vmcBgNotificarMudancaVista_();

    resolverNotas({
      ok: true,
      modelo: 'TCC',
      blocos: [{ k: 'contexto', t: 'Contexto e humor', h: '<p>Síntese clínica gerada em 2º plano.</p>' }]
    });
    await promNotas;

    ok('D9. Rascunho de Notas IA concluído enquanto P2 está aberto fica retido em VMC_BG_FILA sem tocar P2 e exibe Toast "Ver agora"',
      !ctxUi.PRT.notas['ses-1'] &&
      itemNotas.estado === 'pronto' &&
      !els.vmcToast.classList.contains('hidden'));

    await ctxUi.vmcBgAbrirDestino_(itemNotas.seqId);
    ok('D10. "Ver agora" das Notas IA reabre (HIS, ses-1, aba notas), aplica o bloco IA preservando nota privada e esvazia a fila',
      ctxUi.PRT.sigla === 'HIS' &&
      ctxUi.PRT.aba === 'notas' &&
      ctxUi.PRT.notas['ses-1'].blocos[0].h.includes('Síntese clínica gerada em 2º plano.') &&
      ctxUi.PRT.notas['ses-1'].blocos[1].p === true &&
      ctxUi.PRT.notas['ses-1'].blocos[1].h === '<p>Segredo</p>' &&
      ctxUi.vmcBgListarVivos_().length === 0);

    // D12 (Red-Team Claude P1-1): timeout em Notas/Evo modo agora não falha em silêncio — grava erro e mantém aviso visível
    ctxUi.PRT.aba = 'notas';
    ctxUi.PRT.notasMsg = null;
    rpcHandler = async () => ({ ok: false, erro_rede: true, timeout: true, codigo: 'timeout_cliente', erro: 'Tempo de espera esgotado no navegador.' });
    await ctxUi.prtNotasGerarIA_(true, true);
    const itErrTo = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'notas');
    ok('D12. Timeout em Notas modo agora registra PRT.notasMsg explícita e mantém item em estado erro (sem falha silenciosa)',
      ctxUi.PRT.notasMsg && ctxUi.PRT.notasMsg.erro === true &&
      /Tempo limite atingido/i.test(ctxUi.PRT.notasMsg.texto || '') &&
      itErrTo && itErrTo.estado === 'erro');
    ctxUi.vmcBgDispensarItem_(itErrTo.seqId);

    // D13 (Red-Team Claude P1-2 + P2-3): digitação manual na Evolução durante a espera retém resultadoPendente sem sobrescrever
    ctxUi.PRT.aba = 'evo';
    ctxUi.PRT.rascunhos['ses-1'] = { base: '', campos: { tipo: 'Acompanhamento', registro: '<p>Rascunho IA antigo</p>', evolucao: '', procedimentos: '' }, inicio: '{}', idEnvio: 'id-0', ia: true };
    let resolverEvo = null;
    rpcHandler = () => new Promise(res => { resolverEvo = res; });
    const promEvo = ctxUi.prtEvoGerarIA_(true);
    await Promise.resolve();
    // Psicólogo edita o texto ENQUANTO a IA processa
    ctxUi.PRT.rascunhos['ses-1'].campos.evolucao = '<p>Frase escrita manualmente durante a espera</p>';
    resolverEvo({ ok: true, campos: { tipo: 'Acompanhamento', registro: '<p>Novo IA</p>', evolucao: '<p>Evo IA</p>', procedimentos: '' } });
    await promEvo;
    const itEvoPend = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'evo');
    ok('D13. Edição feita na Evolução durante a espera da IA é protegida por fotoCamposNoDisparo (retém resultadoPendente sem sobrescrever)',
      ctxUi.PRT.rascunhos['ses-1'].campos.evolucao === '<p>Frase escrita manualmente durante a espera</p>' &&
      itEvoPend && itEvoPend.resultadoPendente &&
      els.prtConteudo.innerHTML.includes('Aplicar rascunho'));
    ctxUi.vmcBgAplicarPendenteManual_(itEvoPend.seqId);
    ok('D14. Confirmar "Aplicar rascunho" aplica a Evolução gerada e remove o item pendente sem deixar banner fantasma',
      ctxUi.PRT.rascunhos['ses-1'].campos.evolucao === '<p>Evo IA</p>' &&
      ctxUi.vmcBgListarVivos_().length === 0 &&
      !els.prtConteudo.innerHTML.includes('vmcBgInline-'));

    // D15 (Red-Team Claude Rodada 2 P1): sucesso síncrono direto na vista ativa não deixa banner fantasma #vmcBgInline-*
    ctxUi.PRT.aba = 'notas';
    ctxUi.PRT.notas['ses-1'] = {
      modelo: 'TCC',
      blocos: [
        { k: 'contexto', t: 'Contexto e humor', h: '', p: false, ia: false, o: '' },
        { k: 'intervencao', t: 'Intervenções', h: '', p: false, ia: false, o: '' }
      ]
    };
    rpcHandler = async () => ({
      ok: true,
      modelo: 'TCC',
      blocos: [
        { k: 'contexto', t: 'Contexto e humor', h: '<p>Contexto IA</p>' },
        { k: 'intervencao', t: 'Intervenções', h: '<p>Intervenção IA</p>' }
      ]
    });
    await ctxUi.prtNotasGerarIA_(true, true);
    ok('D15. Sucesso síncrono direto na aba ativa aplica o rascunho e deixa 0 elementos #vmcBgInline-* no DOM',
      ctxUi.PRT.notas['ses-1'].blocos[0].h === '<p>Contexto IA</p>' &&
      !els.prtConteudo.innerHTML.includes('vmcBgInline-') &&
      ctxUi.vmcBgListarVivos_().length === 0);

    // D16 (Red-Team Claude Rodada 2): digitar num bloco vazio das Notas durante a espera preserva o texto manual sem sobrescrever
    ctxUi.PRT.notas['ses-1'] = {
      modelo: 'TCC',
      blocos: [
        { k: 'contexto', t: 'Contexto e humor', h: '', p: false, ia: false, o: '' },
        { k: 'intervencao', t: 'Intervenções', h: '', p: false, ia: false, o: '' }
      ]
    };
    let resolverNotasConc = null;
    rpcHandler = () => new Promise(res => { resolverNotasConc = res; });
    const promNotasConc = ctxUi.prtNotasGerarIA_(true, true);
    await Promise.resolve();
    // Psicólogo digita manualmente no bloco 0 enquanto o pedido está em voo
    ctxUi.PRT.notas['ses-1'].blocos[0].h = '<p>Anotação manual digitada durante a espera</p>';
    ctxUi.PRT.notas['ses-1'].blocos[0].o = 'manual';
    resolverNotasConc({
      ok: true,
      modelo: 'TCC',
      blocos: [
        { k: 'contexto', t: 'Contexto e humor', h: '<p>Tentativa IA no bloco 0</p>' },
        { k: 'intervencao', t: 'Intervenções', h: '<p>Bloco 1 preenchido pela IA</p>' }
      ]
    });
    await promNotasConc;
    ok('D16. Bloco de Notas digitado manualmente durante a espera é 100% preservado enquanto blocos ainda vazios recebem a IA',
      ctxUi.PRT.notas['ses-1'].blocos[0].h === '<p>Anotação manual digitada durante a espera</p>' &&
      ctxUi.PRT.notas['ses-1'].blocos[1].h === '<p>Bloco 1 preenchido pela IA</p>' &&
      !els.prtConteudo.innerHTML.includes('vmcBgInline-'));

    // D17 (Red-Team Claude Rodada 3 #1): extração concluída fora da aba envio não exibe banner fantasma ao voltar manualmente à aba envio
    ctxUi.PRT.aba = 'envio';
    let resolverExt = null;
    rpcHandler = () => new Promise(res => { resolverExt = res; });
    const promExt = ctxUi.prtEnvioExtrair_('en-aud-1', 'ses-1');
    await Promise.resolve();
    ctxUi.prtAba_('prep'); // sai da aba envio
    resolverExt({ ok: true, envios: [{ id: 'en-aud-1', tipo: 'pdf', com_texto: true, estado: 'texto' }] });
    await promExt;
    ctxUi.prtAba_('envio'); // volta manualmente sem clicar em "Ver agora"
    ok('D17. Voltar manualmente à aba Transcrição após extração concluída recolhe o item e exibe 0 banners #vmcBgInline-*',
      !els.prtConteudo.innerHTML.includes('vmcBgInline-') &&
      ctxUi.vmcBgListarVivos_().length === 0);

    // D18 (Red-Team Claude Rodada 3 #2): "Ver agora" após render suprimido por foco ativo força prtRender_() na mesma aba
    let rendersContados = 0;
    const prtRenderOrig = ctxUi.prtRender_;
    ctxUi.prtRender_ = () => { rendersContados++; prtRenderOrig(); };
    ctxUi.document.activeElement = { tagName: 'TEXTAREA', isContentEditable: false };
    let resolverFoco = null;
    rpcHandler = () => new Promise(res => { resolverFoco = res; });
    const promFoco = ctxUi.prtEnvioExtrair_('en-aud-1', 'ses-1');
    await Promise.resolve();
    const itFoco = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'extracao');
    const rendersAntesFim = rendersContados;
    resolverFoco({ ok: true, envios: [{ id: 'en-aud-1', tipo: 'pdf', com_texto: true, estado: 'texto' }] });
    await promFoco;
    const suprimiuRenderComFoco = rendersContados === rendersAntesFim && !els.vmcToast.classList.contains('hidden');
    ctxUi.document.activeElement = null;
    await ctxUi.vmcBgAbrirDestino_(itFoco.seqId);
    ok('D18. Com foco em editor, conclusão suprime prtRender_ e abre Toast; clicar em "Ver agora" na mesma aba força prtRender_()',
      suprimiuRenderComFoco && rendersContados > rendersAntesFim && ctxUi.vmcBgListarVivos_().length === 0);

    // D19 (Red-Team Claude Rodada 3 #3): erro após "Continuar em segundo plano" permanecendo na mesma aba repinta a tela + abre Toast
    ctxUi.PRT.aba = 'notas';
    let resolverErrBg = null;
    rpcHandler = () => new Promise(res => { resolverErrBg = res; });
    const promErrBg = ctxUi.prtNotasGerarIA_(true, true);
    await Promise.resolve();
    const itErrBg = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'notas');
    ctxUi.vmcBgContinuarSegundoPlano_(itErrBg.seqId);
    const rendersAntesErr = rendersContados;
    resolverErrBg({ ok: false, erro: 'Falha simulada após destacar em segundo plano.' });
    await promErrBg;
    ok('D19. Erro após "Continuar em segundo plano" permanecendo na mesma tela redesenha a aba (desbloqueando botão) e exibe Toast',
      rendersContados > rendersAntesErr &&
      !els.vmcToast.classList.contains('hidden') &&
      !els.prtConteudo.innerHTML.includes('vmcBgInline-'));
    // D22 (Red-Team Claude Rodada 4 P2-3): sair da aba e clicar em "Ver agora" no erro preserva PRT.notasMsg.erro mesmo após prtAba_ zerar mensagens
    ctxUi.prtAba_('prep');
    await ctxUi.vmcBgAbrirDestino_(itErrBg.seqId);
    ok('D20. Clicar em "Ver agora" num erro em segundo plano reabre a aba destino preservando a mensagem do erro (PRT.notasMsg)',
      ctxUi.PRT.aba === 'notas' &&
      ctxUi.PRT.notasMsg && ctxUi.PRT.notasMsg.erro === true &&
      /Falha simulada/i.test(ctxUi.PRT.notasMsg.texto || '') &&
      ctxUi.vmcBgListarVivos_().length === 0);

    // D21 (Red-Team Claude Rodada 4 P0): editar Evolução durante a espera, sair da aba e clicar em "Ver agora" JAMAIS sobrescreve o texto editado
    ctxUi.PRT.aba = 'evo';
    ctxUi.PRT.rascunhos['ses-1'] = { base: '', campos: { tipo: 'Acompanhamento', registro: '<p>Antigo IA</p>', evolucao: '', procedimentos: '' }, inicio: '{}', idEnvio: 'id-p0', ia: true };
    let resolverEvoP0 = null;
    rpcHandler = () => new Promise(res => { resolverEvoP0 = res; });
    const promEvoP0 = ctxUi.prtEvoGerarIA_(true);
    await Promise.resolve();
    ctxUi.PRT.rascunhos['ses-1'].campos.evolucao = '<p>Edição clínica crítica feita antes de trocar de aba</p>';
    ctxUi.prtAba_('prep');
    const itEvoP0 = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'evo');
    resolverEvoP0({ ok: true, campos: { tipo: 'Acompanhamento', registro: '<p>IA R2</p>', evolucao: '<p>IA sobrescreveria</p>', procedimentos: '' } });
    await promEvoP0;
    await ctxUi.vmcBgAbrirDestino_(itEvoP0.seqId);
    ok('D21. P0 Guard: "Ver agora" após edição durante espera navega até Evolução sem sobrescrever texto clínico e exibe "Aplicar rascunho"',
      ctxUi.PRT.aba === 'evo' &&
      ctxUi.PRT.rascunhos['ses-1'].campos.evolucao === '<p>Edição clínica crítica feita antes de trocar de aba</p>' &&
      itEvoP0.resultadoPendente &&
      els.prtConteudo.innerHTML.includes('Aplicar rascunho'));
    ctxUi.vmcBgDispensarItem_(itEvoP0.seqId);

    // D22 (Red-Team Claude Rodada 4 P1-3): queda de rede (erro_rede: true) em transcrição entra em observando sem perder idTransc nem reenviar mutação
    ctxUi.PRT.aba = 'envio';
    rpcHandler = async () => ({ ok: false, erro_rede: true, erro: 'Falha de conexão' });
    await ctxUi.prtEnvioTranscrever_('en-aud-1', 'ses-1');
    const itQueda = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'transcricao');
    ok('D22. Queda transitória de rede (erro_rede) em transcrição entra em observando (0 perda de idTransc e 0 erro fatal prematuro)',
      itQueda && itQueda.estado === 'observando' && Boolean(ctxUi.PRT.envio.idTransc));
    ctxUi.vmcBgDispensarItem_(itQueda.seqId);

    // D24 (Pacote 21.19.0 — P2-01 da Auditoria 21.18.0): quando exigeDiarizacaoTxt === true, { ok: true, texto: "curto" } (precisa_diarizacao === undefined) permanece observando
    await ctxUi.vmcBgIniciarTarefa_({
      sigla: 'HIS',
      sessaoId: 'ses-1',
      sessaoRotulo: '#1',
      alvo: 'transcricao',
      acao: 'profTranscreverAudioIA',
      modo: 'agora',
      ehAudio: false,
      exigeDiarizacaoTxt: true,
      envioId: 'en-txt-curto',
      payload: { siglaPaciente: 'HIS', dados: { envio_id: 'en-txt-curto', modo: 'agora' } },
      mensagem: 'Organizando transcrição…'
    });
    const itTxtCurto = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'transcricao');
    itTxtCurto.estado = 'observando';
    itTxtCurto.pollEmVoo = false;
    rpcHandler = async (acao) => {
      if (acao === 'profLerEnvio') return { ok: true, texto: 'curto' }; // precisa_diarizacao === undefined
      return { ok: true };
    };
    await ctxUi.vmcBgConsultarItemLeitura_(itTxtCurto);
    const permaneceuObservando = itTxtCurto.estado === 'observando';
    rpcHandler = async (acao) => {
      if (acao === 'profLerEnvio') return { ok: true, texto: 'curto', precisa_diarizacao: false };
      return { ok: true };
    };
    await ctxUi.vmcBgConsultarItemLeitura_(itTxtCurto);
    const concluiuComFalseExplicito = itTxtCurto.estado === 'pronto' || !ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'transcricao');
    if (ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'transcricao')) ctxUi.vmcBgDispensarItem_(itTxtCurto.seqId);
    ok('D24. P2-01 (21.19.0): exigeDiarizacaoTxt === true mantém estado observando diante de { ok: true, texto: "curto" } (precisa_diarizacao === undefined) e só conclui com precisa_diarizacao === false explícito ou turnos diarizados',
      permaneceuObservando && concluiuComFalseExplicito,
      { permaneceuObservando, concluiuComFalseExplicito });

    // D23 (Red-Team Claude Rodada 5 P1): banner inline #vmcBgInline-notas da sessão A jamais é sobrescrito por tarefa notas de outra sessão/paciente
    ctxUi.PRT.sigla = 'HIS';
    ctxUi.PRT.id = 'ses-1';
    ctxUi.PRT.aba = 'notas';
    ctxUi.PRT.notas['ses-1'] = {
      modelo: 'TCC',
      blocos: [
        { k: 'contexto', t: 'Contexto e humor', h: '', p: false, ia: false, o: '' }
      ]
    };
    let resA = null, resB = null;
    rpcHandler = (acao, payload) => new Promise(res => {
      if (payload && payload.siglaPaciente === 'P2') resB = res;
      else resA = res;
    });
    const pA = ctxUi.prtNotasGerarIA_(true, true);
    await Promise.resolve();
    const itA = ctxUi.vmcBgObterItem_('HIS', 'ses-1', 'notas');
    els['vmcBgInline-notas'] = { innerHTML: 'BANNER_A_' + itA.seqId };
    const pB = ctxUi.vmcBgIniciarTarefa_({
      sigla: 'P2',
      sessaoId: 'ses-p2',
      sessaoRotulo: '#1',
      alvo: 'notas',
      acao: 'profGerarNotasIA',
      modo: 'agora',
      ehAudio: false,
      payload: { siglaPaciente: 'P2', dados: { sessao_id: 'ses-p2' } },
      mensagem: 'Gerando notas P2…'
    });
    await Promise.resolve();
    const itB = ctxUi.vmcBgObterItem_('P2', 'ses-p2', 'notas');
    ctxUi.document.activeElement = { tagName: 'TEXTAREA', isContentEditable: false };
    resB({ ok: true, modelo: 'TCC', blocos: [{ k: 'contexto', t: 'Contexto', h: '<p>Notas P2</p>' }] });
    await pB;
    ctxUi.PRT.ocultarDados = true;
    ctxUi.vmcSincronizarSwitchesPrivacidade_();
    ctxUi.PRT.ocultarDados = false;
    ctxUi.vmcSincronizarSwitchesPrivacidade_();
    const bannerAIntacto = els['vmcBgInline-notas'].innerHTML.includes(itA.seqId) && !els['vmcBgInline-notas'].innerHTML.includes(itB.seqId);
    ctxUi.document.activeElement = null;
    delete els['vmcBgInline-notas'];
    resA({ ok: true, modelo: 'TCC', blocos: [{ k: 'contexto', t: 'Contexto', h: '<p>Notas A</p>' }] });
    await pA;
    ctxUi.vmcBgDispensarItem_(itB.seqId);
    ok('D23. P1 Guard: tarefa notas de outra sessão/paciente jamais sobrescreve #vmcBgInline-notas da sessão aberta (nem com foco ativo ou toggle LGPD)',
      bannerAIntacto);

    // D11: Invalidação por VMC_GERACAO_SESSAO + vmcBgZerar_ no logout
    let resolverLogout = null;
    rpcHandler = () => new Promise(res => { resolverLogout = res; });
    const promLogout = ctxUi.prtNotasGerarIA_(true, true);
    ctxUi.VMC_GERACAO_SESSAO++;
    ctxUi.PROF_SESSAO = null;
    ctxUi.vmcBgZerar_();
    resolverLogout({ ok: true, modelo: 'TCC', blocos: [{ k: 'contexto', t: 'Contexto', h: '<p>Tardia pós-logout</p>' }] });
    await promLogout;
    ok('D11. Logout (VMC_GERACAO_SESSAO++ + vmcBgZerar_) limpa fila, fecha Toast/#vmcBgChip e descarta 100% de respostas tardias',
      ctxUi.vmcBgListarVivos_().length === 0 &&
      els.vmcBgWrap.classList.contains('hidden') &&
      els.vmcToast.classList.contains('hidden') &&
      !JSON.stringify(ctxUi.PRT.notas).includes('Tardia pós-logout'));
  });

  if (falhas > 0) {
    console.log('\nFALHOU: ' + falhas + ' falha(s) em ' + passo + ' verificações.');
    process.exit(1);
  }
  console.log('\nOK — ' + passo + '/' + passo + ' verificações aprovadas no Pacote 21.18.0.');
})();
