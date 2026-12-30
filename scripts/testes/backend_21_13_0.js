/* Pacote 21.13.0 (v2) — Suíte determinística offline (BRT e TZ=UTC):
   - A: Baseline 21.13.0, paridade Código.js x index-dev.html, 151 ações doPost, 12 abas _loteProntuario_, zero emojis e 3 símbolos literais do Motor 3 em docs/arquitetura.md;
   - B: Frente 1 — GAS Partida rápida com 0 avaliações e avaliação parcial com N/A omitido (carry-forward sem nota 0 artificial);
   - C: Frente 2 — profSalvarLembrete e profLembrarAgora multi-recurso (dados.itens 1..15 sob 1 único _comTrava_, abertura múltipla de escalas, reserva/estorno de cota e retrocompatibilidade unitária);
   - D: Frente 3 — temas_sessao grade 2x2 simétrica (paridade 1:1 servidor x cliente), prompt de rótulos concisos <= 20 chars e resolvedor determinístico anti-colisão de .qdr-edge-label;
   - E: Frente 4 & 5 — Correções editoriais PDF E1..E9 e desacoplamento Anotações Complementares x Arquivos Compartilhados;
   - F: Item E10 — Nomenclatura automática Zero-PII (vmcNomeArquivoPadrao_) nas 15 siglas + ANON sob máscara LGPD + <title>/document.title/__VMC_PDF_TEST_HOOK__;
   - G: Frente 7 (VAC-024 / CFP 001/2009) — Corte temporal estrito <= fimDaSessao(s) na Sessão #1 (12/06/2026) vs Sessão #19 (28/12/2026), selo "Recorte histórico até DD/MM/AAAA" e preservação de prtEscalasDa_;
   - H: Frente 8 — Cadeado SVG #i-lock 13x13px na aba Evolução, detector âmbar #prtEvoDesatualizada, escalas respondidas no dia da sessão (19:08) em Preparação e #rrSubmodalTitulo em 3ª pessoa no profissional.
   Uso: node scripts/testes/backend_21_13_0.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;

let AGORA_UTC_MS = Real.UTC(2026, 11, 29, 13, 0, 0); // 29/12/2026 10:00:00 BRT
class DataFixa extends Real {
  constructor(...a) {
    if (a.length) super(...a);
    else super(AGORA_UTC_MS);
  }
  static now() { return AGORA_UTC_MS; }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const fimArnes = fonteArnes.indexOf(MARCA);
if (fimArnes === -1) {
  console.log('RESULTADO: FALHA — marca do arnês não encontrada');
  process.exit(1);
}
console.error = () => {};

const av = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, fimArnes) + '\nreturn function (__src) { return eval(__src); };')(require, __dirname, DataFixa);
const S = expr => av(expr);
const h = av('({ post, cracha, novoPaciente, ctrl, sProf, memo: _memoZerar_, aceite: _gravarAceitePolitica_, hashProf, PROPS, WORKBOOKS, FOLDERS, FILES, Sheet, Workbook, abaProfs, EMAILS })');

global.Utilities.formatDate = (d, tz, fmt) => {
  const ms = (d && typeof d.getTime === 'function') ? d.getTime() : AGORA_UTC_MS;
  const deslocado = new Real(String(tz || '').indexOf('Sao_Paulo') !== -1 ? (ms - 3 * 3600 * 1000) : ms);
  const iso = deslocado.toISOString();
  if (fmt === 'yyyy-MM-dd') return iso.slice(0, 10);
  if (fmt === 'HH:mm') return iso.slice(11, 16);
  if (fmt === 'yyyy-MM-dd HH:mm:ss') return iso.slice(0, 10) + ' ' + iso.slice(11, 19);
  if (fmt === 'dd/MM/yyyy HH:mm:ss') return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) + ' ' + iso.slice(11, 19);
  if (fmt === "yyyy-MM-dd'T'HH:mm:ss") return iso.slice(0, 19);
  return iso;
};

global.PropertiesService = {
  getScriptProperties: () => ({
    getProperty: k => (Object.prototype.hasOwnProperty.call(h.PROPS, k) ? h.PROPS[k] : null),
    setProperty: (k, v) => { h.PROPS[k] = String(v); },
    deleteProperty: k => { delete h.PROPS[k]; },
    getKeys: () => Object.keys(h.PROPS),
    getProperties: () => Object.assign({}, h.PROPS)
  })
};

let waitLockCalls = 0;
const origGetScriptLock = global.LockService.getScriptLock;
global.LockService.getScriptLock = () => {
  const l = origGetScriptLock();
  const origWait = l.waitLock;
  l.waitLock = ms => { waitLockCalls++; return origWait ? origWait.call(l, ms) : true; };
  return l;
};

const FONTE_CODIGO = fs.readFileSync(path.join(RAIZ, 'Código.js'), 'utf8');
const FONTE_INDEX = fs.readFileSync(path.join(RAIZ, 'index-dev.html'), 'utf8');
const FONTE_ARQ = fs.readFileSync(path.join(RAIZ, 'docs', 'arquitetura.md'), 'utf8');
const RE_EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2702}-\u{27B0}]/u;

let passou = 0, falhou = 0;
function ok(nome, cond, det) {
  if (cond) {
    passou++;
    console.log('  OK  ' + nome);
  } else {
    falhou++;
    console.log('FALHA ' + nome + (det ? ' -> ' + det : ''));
  }
}

function extrairFuncaoIndex(nome) {
  const ini = FONTE_INDEX.indexOf('function ' + nome + '(');
  if (ini === -1) throw new Error('Função não encontrada em index-dev.html: ' + nome);
  let i = FONTE_INDEX.indexOf('{', ini);
  let prof = 0;
  for (; i < FONTE_INDEX.length; i++) {
    const ch = FONTE_INDEX[i];
    if (ch === '{') prof++;
    else if (ch === '}') {
      prof--;
      if (prof === 0) return FONTE_INDEX.slice(ini, i + 1);
    }
  }
  throw new Error('Chave não fechada em: ' + nome);
}

function extrairVarObjIndex(declPrefix) {
  const ini = FONTE_INDEX.indexOf(declPrefix);
  if (ini === -1) throw new Error('Declaração não encontrada: ' + declPrefix);
  const fim = FONTE_INDEX.indexOf('};', ini);
  return FONTE_INDEX.slice(ini, fim + 2);
}

// =========================================================================
// A. Baseline 21.13.0, Contratos & Frente 6 (docs/arquitetura.md)
// =========================================================================
console.log('\nA. Baseline Pacote 21.13.0, Contratos Intocados & Frente 6 (docs/arquitetura.md)');
{
  const l2 = (FONTE_INDEX.split(/\r?\n/)[1] || '');
  ok('A1 VERSAO_PACOTE >= 21.13.0, paridade linha 2 index-dev.html, 151 ações e 12 abas',
    /^(21\.(1[3-9]|[2-9]\d)\.\d+|2[2-9]\.\d+)(\.\d+)?$/.test(S('VERSAO_PACOTE')) &&
    /Pacote 21\.13\.0 \(\d{2}\/\d{2}\/\d{4}\)/.test(l2) &&
    (FONTE_CODIGO.match(/\n      case '/g) || []).length === 152 &&
    S('_loteProntuario_()').length === 12);

  const diff21130 = FONTE_ARQ.slice(FONTE_ARQ.indexOf('## Pacote 21.13.0'));
  ok('A2 Zero emojis Unicode em index-dev.html e em todas as seções novas do Pacote 21.13.0',
    !RE_EMOJI.test(FONTE_INDEX) && !RE_EMOJI.test(diff21130));

  ok('A3 docs/arquitetura.md cita literalmente MOTOR3_EXPURGO_COTAS_DIAS, _motor3HeartbeatLembretes_, ABA_SAUDE_ROBOS e Pacote 21.13.0',
    FONTE_ARQ.includes('MOTOR3_EXPURGO_COTAS_DIAS') &&
    FONTE_ARQ.includes('_motor3HeartbeatLembretes_') &&
    FONTE_ARQ.includes('ABA_SAUDE_ROBOS') &&
    FONTE_ARQ.includes('## Pacote 21.13.0'));
}

// =========================================================================
// B. Frente 1 — GAS Partida rápida (0 avaliações) & N/A carry-forward parcial
// =========================================================================
console.log('\nB. Frente 1 — GAS Partida rápida & N/A carry-forward parcial sem nota 0 artificial');
const tokProf = h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
let forcarErroMail = false;
global.MailApp = {
  sendEmail: (m) => {
    if (forcarErroMail) throw new Error('Falha transitória SMTP');
    h.EMAILS.push(m);
  }
};
const sigP = h.novoPaciente('Helena Costa', 'helena@exemplo.test');

{
  const metasBase = [1, 2, 3, 4].map(i => ({
    id: 'gas-p13a-m' + i,
    ordem: i,
    titulo: 'Meta observável ' + i,
    nivel_inicial: -2,
    n_m2: 'Nível -2 meta ' + i,
    n_m1: 'Nível -1 meta ' + i,
    n_0: 'Nível 0 meta ' + i,
    n_p1: 'Nível +1 meta ' + i,
    n_p2: 'Nível +2 meta ' + i
  }));
  const rCriar = h.post({
    acao: 'profSalvarPlanoGas',
    token: tokProf,
    siglaPaciente: sigP,
    dados: { operacao: 'salvar', id: 'gas-plano-21130', titulo: 'Plano Sono e Rotina', data_inicio: '2026-12-29', metas: metasBase }
  });
  const tIniAntes = rCriar.planos_gas[0].t_inicial;

  // Ajuste rápido de Partida na Meta 2 (-2 -> -1) com 0 avaliações
  const metasPartida = metasBase.map(m => Object.assign({}, m, { nivel_inicial: m.ordem === 2 ? -1 : -2 }));
  const rPartida = h.post({
    acao: 'profSalvarPlanoGas',
    token: tokProf,
    siglaPaciente: sigP,
    dados: { operacao: 'salvar', id: 'gas-plano-21130', titulo: 'Plano Sono e Rotina', data_inicio: '2026-12-29', metas: metasPartida }
  });
  ok('B1 Ajuste rápido de Partida (-2 -> -1) com 0 avaliações atualiza nivel_inicial e recalcula T inicial',
    rPartida.ok === true &&
    rPartida.planos_gas[0].metas[1].nivel_inicial === -1 &&
    rPartida.planos_gas[0].t_inicial > tIniAntes);

  // 1ª avaliação completa: [0, 0, -1, 0]
  const rAv1 = h.post({
    acao: 'profRegistrarRespostaGas',
    token: tokProf,
    siglaPaciente: sigP,
    dados: {
      id: 'av-21130-001',
      plano_id: 'gas-plano-21130',
      data: '2026-12-29',
      observacao_prof: 'Observação clínica reservada S19',
      respostas: [
        { meta_id: 'gas-p13a-m1', nota: 0 },
        { meta_id: 'gas-p13a-m2', nota: 0 },
        { meta_id: 'gas-p13a-m3', nota: -1 },
        { meta_id: 'gas-p13a-m4', nota: 0 }
      ]
    }
  });
  // 2ª avaliação com Meta 3 marcada como N/A (omitida de respostas)
  const rAv2 = h.post({
    acao: 'profRegistrarRespostaGas',
    token: tokProf,
    siglaPaciente: sigP,
    dados: {
      id: 'av-21130-002',
      plano_id: 'gas-plano-21130',
      data: '2026-12-30',
      respostas: [
        { meta_id: 'gas-p13a-m1', nota: 1 },
        { meta_id: 'gas-p13a-m2', nota: 0 },
        { meta_id: 'gas-p13a-m4', nota: 0 }
      ]
    }
  });
  const av2 = rAv2.planos_gas[0].avaliacoes[1];
  const m3Av2 = av2.metas.find(x => x.meta_id === 'gas-p13a-m3');
  ok('B2 Meta N/A omitida de listaNotas aciona carry-forward parcial (-1 mantida) sem nota 0 artificial',
    rAv1.ok === true && rAv2.ok === true &&
    av2.parcial === true &&
    av2.tem_carry_forward === true &&
    m3Av2 && m3Av2.nota === -1 && m3Av2.repetida_anterior === true);

  ok('B3 UI #gasAvalModal contém stepper, selos Partida/Última nota, botão N/A (#gasAvalBtnNa) e #gasBtnSalvarPlanoTopo',
    FONTE_INDEX.includes('id="gasAvalBtnNa"') &&
    FONTE_INDEX.includes('gasAvalAlternarNa_') &&
    FONTE_INDEX.includes('gasSalvarPartidaRapida_') &&
    FONTE_INDEX.includes('id="gasBtnSalvarPlanoTopo"'));
}

// =========================================================================
// C. Frente 2 — Plano de Lembretes Multi-Recurso (dados.itens) & Dia Semanal
// =========================================================================
console.log('\nC. Frente 2 — profSalvarLembrete & profLembrarAgora multi-recurso (dados.itens) + resumo semanal');
{
  const rVazio = h.post({
    acao: 'profSalvarLembrete',
    token: tokProf,
    siglaPaciente: sigP,
    dados: { itens: [], recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-29', hora: '09:00' }
  });
  const dezesseis = Array.from({ length: 16 }, (_, i) => ({ id: 'lem-excesso-' + (100 + i), tipo: 'outro', texto: 'Item ' + i }));
  const rExcesso = h.post({
    acao: 'profSalvarLembrete',
    token: tokProf,
    siglaPaciente: sigP,
    dados: { itens: dezesseis, recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-29', hora: '09:00' }
  });
  const rAtomicoInvalido = h.post({
    acao: 'profSalvarLembrete',
    token: tokProf,
    siglaPaciente: sigP,
    dados: {
      itens: [
        { id: 'lem-at-valid-01', tipo: 'auto' },
        { id: 'lem-at-inval-02', tipo: 'escala', instrumento: 'ESCALA-INEXISTENTE' }
      ],
      recorrencia: 'recorrente',
      periodicidade: 'semanal',
      data_inicio: '2026-12-29',
      hora: '09:00'
    }
  });
  const abaAntes = h.ctrl.getSheetByName('Lembretes');
  ok('C1 Pré-validação atômica rejeita itens vazios, >15 recursos e item inválido sem gravar linhas parciais',
    rVazio.ok === false && rExcesso.ok === false && rAtomicoInvalido.ok === false && !abaAntes);

  waitLockCalls = 0;
  const rLote = h.post({
    acao: 'profSalvarLembrete',
    token: tokProf,
    siglaPaciente: sigP,
    dados: {
      itens: [
        { id: 'lem-lote-21130-1', tipo: 'auto' },
        { id: 'lem-lote-21130-2', tipo: 'metas' },
        { id: 'lem-lote-21130-3', tipo: 'escala', instrumento: 'DASS-21' },
        { id: 'lem-lote-21130-4', tipo: 'escala', instrumento: 'PHQ-9' }
      ],
      recorrencia: 'recorrente',
      periodicidade: 'semanal',
      data_inicio: '2026-12-29',
      hora: '09:00'
    }
  });
  ok('C2 profSalvarLembrete com 4 recursos grava os 4 sob 1 único _comTrava_ e abre todas as escalas selecionadas',
    rLote.ok === true &&
    rLote.salvos === 4 &&
    waitLockCalls === 1 &&
    Array.isArray(rLote.lembretes) && rLote.lembretes.length === 4 &&
    rLote.escala_aberta === true &&
    rLote.escalas_abertas === 2 &&
    rLote.escalas_liberadas.includes('dass21') &&
    rLote.escalas_liberadas.includes('phq9'));

  // Contrato unitário preservado (edição individual + enviar_id)
  const rEditUnico = h.post({
    acao: 'profSalvarLembrete',
    token: tokProf,
    siglaPaciente: sigP,
    dados: { id: 'lem-lote-21130-2', tipo: 'metas', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-29', hora: '20:30' }
  });
  ok('C3 Contrato unitário de profSalvarLembrete permanece 100% retrocompatível na edição individual',
    rEditUnico.ok === true &&
    rEditUnico.lembretes.length === 4 &&
    rEditUnico.lembretes.find(x => x.id === 'lem-lote-21130-2').hora === '20:30');

  // profLembrarAgora multi-recurso respeitando cota de lembretes (LEMBRETES_DIA_MAX = 60/dia; simulamos 59 usados -> só 1 vaga)
  h.PROPS['lembretes:2026-12-29'] = '59';
  h.PROPS['emails:2026-12-29'] = '10';
  waitLockCalls = 0;
  const rAgoraLote = h.post({
    acao: 'profLembrarAgora',
    token: tokProf,
    siglaPaciente: sigP,
    dados: {
      itens: [
        { id: 'lem-agora-21130-1', tipo: 'quadros' },
        { id: 'lem-agora-21130-2', tipo: 'escala', instrumento: 'GAD-7' }
      ]
    }
  });
  const locksAgora1 = waitLockCalls;
  const rAgoraRetry = h.post({
    acao: 'profLembrarAgora',
    token: tokProf,
    siglaPaciente: sigP,
    dados: {
      itens: [
        { id: 'lem-agora-21130-1', tipo: 'quadros' },
        { id: 'lem-agora-21130-2', tipo: 'escala', instrumento: 'GAD-7' }
      ]
    }
  });
  ok('C4 profLembrarAgora multi-recurso respeita cota item a item sob 1 trava, abre GAD-7 e é idempotente no retry',
    rAgoraLote.ok === true &&
    locksAgora1 === 1 &&
    rAgoraLote.emails_enviados === 1 &&
    rAgoraLote.motivo === 'cota' &&
    h.PROPS['lembretes:2026-12-29'] === '60' &&
    rAgoraLote.escalas_liberadas.includes('gad7') &&
    rAgoraRetry.ok === true &&
    rAgoraRetry.duplicado === true);

  // Estorno de cota quando o envio falha
  h.PROPS['lembretes:2026-12-29'] = '20';
  forcarErroMail = true;
  const rEstorno = h.post({
    acao: 'profLembrarAgora',
    token: tokProf,
    siglaPaciente: sigP,
    dados: {
      itens: [
        { id: 'lem-estorno-21130-1', tipo: 'auto' },
        { id: 'lem-estorno-21130-2', tipo: 'metas' }
      ]
    }
  });
  forcarErroMail = false;
  ok('C4b profLembrarAgora multi-recurso estorna _reservarEmail_("lembretes") em falha de envio sem perder cota',
    rEstorno.ok === true &&
    rEstorno.emails_enviados === 0 &&
    rEstorno.motivo === 'falha' &&
    h.PROPS['lembretes:2026-12-29'] === '20');

  // Resumo explícito do dia da semana no cliente
  const fnResumo = new Function(
    "var LEM_NOMES_DIA_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];\n" +
    extrairFuncaoIndex('profLemResumoSemanalTexto_') +
    '\nreturn profLemResumoSemanalTexto_;'
  )();
  ok('C5 profLemResumoSemanalTexto_ explicita segunda (28/12/2026), terça (29/12/2026) e domingo (03/01/2027) sem shift UTC',
    fnResumo('2026-12-28', '09:00') === 'Repetirá toda segunda-feira, a partir de 28/12/2026 às 09:00' &&
    fnResumo('2026-12-29', '09:00') === 'Repetirá toda terça-feira, a partir de 29/12/2026 às 09:00' &&
    fnResumo('2027-01-03', '20:00') === 'Repetirá todo domingo, a partir de 03/01/2027 às 20:00');
}

// =========================================================================
// D. Frente 3 — Mapas temas_sessao Grade 2x2 & Anti-Colisão .qdr-edge-label
// =========================================================================
console.log('\nD. Frente 3 — Mapas temas_sessao grade 2x2 (1:1 servidor x cliente) & anti-colisão .qdr-edge-label');
{
  const ctxCli = { Math, Number, String, Array, Object, isFinite, parseInt, parseFloat, Infinity, NaN };
  vm.createContext(ctxCli);
  vm.runInContext([
    extrairVarObjIndex('var QDR_CAT_SELO_CURTO ='),
    extrairFuncaoIndex('qdrResolverColisoesBlocos_'),
    extrairFuncaoIndex('qdrCalcularLayoutDeterministico_'),
    extrairFuncaoIndex('qdrSeloNoMapa_'),
    extrairFuncaoIndex('qdrCortarEmPalavra_'),
    extrairFuncaoIndex('qdrSvgQuebrarLinhas_'),
    extrairFuncaoIndex('qdrBordaNo_'),
    extrairFuncaoIndex('qdrGeometriaArestas_'),
    extrairFuncaoIndex('vmcTituloGeneroPdf_'),
    extrairFuncaoIndex('gasNormalizarProsaAnalise_'),
    extrairFuncaoIndex('escTicksEixoYPdf_'),
    extrairFuncaoIndex('qdrTextosAcessoPdf_')
  ].join('\n\n'), ctxCli);

  const mkBlocos4Temas = () => [
    { id: 'b1', categoria: 'narrativa', titulo: 'Tema 1 — Higiene do sono', texto_prof: 'Evidencia-se dificuldade persistente para desligar telas antes de deitar na rotina semanal.', autoria: 'ia' },
    { id: 'b2', categoria: 'narrativa', titulo: 'Tema 2 — Manejo da ansiedade', texto_prof: 'Antecipação ansiosa noturna com hipervigilância cognitiva nos domingos.', autoria: 'ia' },
    { id: 'b3', categoria: 'narrativa', titulo: 'Tema 3 — Rotina de exercício', texto_prof: 'Retomada gradual de treino matinal como âncora circadiana.', autoria: 'ia' },
    { id: 'b4', categoria: 'narrativa', titulo: 'Tema 4 — Guarda ambiental', texto_prof: 'Acordo de proteção ambiental e redução de estímulos no quarto.', autoria: 'ia' },
    { id: 'b5', categoria: 'valor', titulo: 'Próximos passos', texto_prof: 'Plano prático combinado para a semana entre sessões.', autoria: 'ia' }
  ];
  const arestas4 = [
    { id: 'a1', de: 'b1', para: 'b5', rotulo: 'Protege a noite' },
    { id: 'a2', de: 'b2', para: 'b5', rotulo: 'Reduz alerta' },
    { id: 'a3', de: 'b3', para: 'b5', rotulo: 'Ancora manhã' },
    { id: 'a4', de: 'b4', para: 'b5', rotulo: 'Sustenta meta' }
  ];

  const bSrv = mkBlocos4Temas();
  const bCli = mkBlocos4Temas();
  S('_qdrCalcularLayoutDeterministico_')('temas_sessao', bSrv, arestas4);
  ctxCli.qdrCalcularLayoutDeterministico_('temas_sessao', bCli, arestas4);

  const colsUnicas = Array.from(new Set(bSrv.slice(0, 4).map(b => b.x)));
  const rowsUnicas = Array.from(new Set(bSrv.slice(0, 4).map(b => b.y)));
  const paridade1a1 = bSrv.every((b, i) => b.x === bCli[i].x && b.y === bCli[i].y && b.w === bCli[i].w && b.h === bCli[i].h);

  ok('D1 temas_sessao com 4 temas + síntese forma grade simétrica 2x2 com paridade 1:1 servidor x cliente',
    colsUnicas.length === 2 && rowsUnicas.length === 2 &&
    bSrv[4].y > Math.max(...rowsUnicas) && paridade1a1);

  const geo = ctxCli.qdrGeometriaArestas_(bCli, arestas4);
  const interseta = (ax, ay, aw, ah, bx, by, bw, bh) =>
    (Math.min(ax + aw, bx + bw) - Math.max(ax, bx) > 0) &&
    (Math.min(ay + ah, by + bh) - Math.max(ay, by) > 0);

  let colisaoNo = 0, colisaoPilula = 0;
  const pils = geo.arestas.map(it => ({ x: it.lx - it.lwEst / 2, y: it.ly - 12, w: it.lwEst, h: 24 }));
  pils.forEach((p, i) => {
    bCli.forEach(n => {
      if (interseta(p.x, p.y, p.w, p.h, n.x, n.y, n.w, n.h)) colisaoNo++;
    });
    for (let j = i + 1; j < pils.length; j++) {
      if (interseta(p.x, p.y, p.w, p.h, pils[j].x, pils[j].y, pils[j].w, pils[j].h)) colisaoPilula++;
    }
  });
  ok('D2 Resolvedor determinístico posiciona todas as pílulas .qdr-edge-label com 0 interseção contra nós e pílulas irmãs',
    pils.length === 4 && colisaoNo === 0 && colisaoPilula === 0);

  ok('D3 Prompt de profGerarQuadroIa instrui rótulos concisos de arestas (<= 20 caracteres)',
    FONTE_CODIGO.includes('máximo de 20 caracteres') && FONTE_CODIGO.includes('máximo 20 caracteres'));

  // =========================================================================
  // E. Frente 4 & 5 — Correções Editoriais PDF E1..E9 & Arquivos Compartilhados
  // =========================================================================
  console.log('\nE. Frente 4 & 5 — Correções Editoriais PDF E1..E9 & Arquivos Compartilhados');

  ok('E1+E2 CSS editorial usa @page { size: A4; margin: 0; } e .sheet { width: 210mm; height: 296.5mm; padding: 16mm 18mm; }',
    FONTE_INDEX.includes("'@page { size: A4; margin: 0; }'") &&
    FONTE_INDEX.includes("'.sheet { width: 210mm; height: 296.5mm; padding: 16mm 18mm; box-sizing: border-box;"));

  ok('E3 _generoEmissorPdf_ (servidor) e vmcTituloGeneroPdf_ (cliente/PDF) aceitam M/MASC/MASCULINO e F/FEM/FEMININO sem quebrar _generoDe_',
    S('_generoEmissorPdf_')('M') === 'M' &&
    S('_generoEmissorPdf_')('masculino') === 'M' &&
    S('_generoEmissorPdf_')('MASC') === 'M' &&
    S('_generoEmissorPdf_')('F') === 'F' &&
    S('_generoEmissorPdf_')('Feminino') === 'F' &&
    S('_generoEmissorPdf_')('FEM') === 'F' &&
    S('_generoEmissorPdf_')('') === '' &&
    S('_generoDe_')('Feminino') === '' &&
    ctxCli.vmcTituloGeneroPdf_('M') === 'Psicólogo Clínico' &&
    ctxCli.vmcTituloGeneroPdf_('masculino') === 'Psicólogo Clínico' &&
    ctxCli.vmcTituloGeneroPdf_('MASC') === 'Psicólogo Clínico' &&
    ctxCli.vmcTituloGeneroPdf_('F') === 'Psicóloga Clínica' &&
    ctxCli.vmcTituloGeneroPdf_('Feminino') === 'Psicóloga Clínica' &&
    ctxCli.vmcTituloGeneroPdf_('') === 'Psicólogo(a) Clínico(a)');

  const anNorm = S('_gasNormalizarAnaliseIa_')({
    sintese_geral: 'O plano evoluiu de `t_inicial` 35 para `t_score` 50 (delta_t +15 e t_atual 50).',
    tendencias_padroes: 'Comparando t_inicial e os t_scores seguintes, delta_t_inicial manteve ganho.',
    analise_por_meta: [{ ordem: 1, titulo: 'Meta t_score', analise: 'Saiu de t_inicial para t_score 50.' }],
    recomendacoes_clinicas: [{ titulo: 'Ajuste delta_t', intervencao: 'Sustentar t_score atual.', nivel_evidencia: 'A' }]
  }, 'env-1', { t_inicial: 35, t_atual: 50, delta_t: 15 }, '2026-12-29 10:00');
  const blobAn = JSON.stringify(anNorm);
  const cliNorm = ctxCli.gasNormalizarProsaAnalise_('De `t_inicial` 32 para t_score 51 (delta_t +19).');
  ok('E4 _gasNormalizarAnaliseIa_ (servidor) e gasNormalizarProsaAnalise_ (cliente/PDF) eliminam snake_case t_inicial/t_score/delta_t',
    !/t_inicial|t_score|delta_t/i.test(blobAn.replace(/"t_inicial_na_analise"|"t_atual_na_analise"|"delta_t_na_analise"/g, '')) &&
    anNorm.sintese_geral.includes('T inicial 35') &&
    anNorm.sintese_geral.includes('T-Score 50') &&
    anNorm.sintese_geral.includes('ΔT +15') &&
    cliNorm === 'De T inicial 32 para T-Score 51 (ΔT +19).');

  ok('E5 Interruptor #gasSwPdfObs nasce desmarcado por padrão (pdfIncluirObs: false) e filtra observacao_prof no PDF GAS',
    FONTE_INDEX.includes('pdfIncluirObs: false') &&
    FONTE_INDEX.includes('id="gasSwPdfObs"') &&
    FONTE_INDEX.includes('(GAS_PROF.pdfIncluirObs && av.observacao_prof)'));

  const tPhq9 = Array.from(ctxCli.escTicksEixoYPdf_(0, 27));
  const tBdi = Array.from(ctxCli.escTicksEixoYPdf_(0, 63));
  const tCurto = Array.from(ctxCli.escTicksEixoYPdf_(0, 4));
  ok('E6+E7 escTicksEixoYPdf_ gera marcas 100% inteiras ([0,7,14,21,27] no PHQ-9) e Seção 01 remove subtítulo inglês duplicado',
    JSON.stringify(tPhq9) === '[0,7,14,21,27]' &&
    tBdi.every(Number.isInteger) && tBdi[0] === 0 && tBdi[tBdi.length - 1] === 63 &&
    JSON.stringify(tCurto) === '[0,1,2,3,4]' &&
    !FONTE_INDEX.includes("(def.nomeCompleto && def.nomeTraducao ? '<p class=\"sec-sub\">' + esc(vmcSanitizarVocabPdf_(def.nomeCompleto)) + '</p>' : '')"));

  const linhasQuebra = Array.from(ctxCli.qdrSvgQuebrarLinhas_(
    'Na rotina noturna observa-se padrão persistente em que evidencia-se hipervigilância cognitiva prolongada antes de dormir.',
    30, 3
  ));
  const seloIaTema = ctxCli.qdrSeloNoMapa_({ autoria: 'ia', categoria: 'narrativa' });
  const seloIaValor = ctxCli.qdrSeloNoMapa_({ autoria: 'ia', categoria: 'valor' });
  const seloProf = ctxCli.qdrSeloNoMapa_({ autoria: 'profissional', categoria: 'narrativa' });
  const txtPriv = ctxCli.qdrTextosAcessoPdf_('privado');
  const txtComp = ctxCli.qdrTextosAcessoPdf_('consultar');
  ok('E8+E9 qdrSvgQuebrarLinhas_ corta apenas em fronteira de palavra, qdrSeloNoMapa_ usa categoria clínica em nós IA e aviso alinha com acesso_paciente',
    linhasQuebra.length === 3 &&
    !linhasQuebra[2].includes('evidencia-s…') &&
    linhasQuebra[2].endsWith('…') &&
    seloIaTema === 'Tema clínico' &&
    seloIaValor === 'Próximos passos' &&
    seloProf === 'Terapeuta' &&
    txtPriv.meta.includes('Privado') &&
    txtComp.meta.includes('Compartilhado'));

  ok('E10 Frente 5 separa #prtBtnAnotacoes (100% textual) de #prtBtnArquivosComp (#i-folder) e adiciona #qdrPacModArquivos',
    FONTE_INDEX.includes('id="prtBtnArquivosComp"') &&
    FONTE_INDEX.includes('<symbol id="i-folder"') &&
    FONTE_INDEX.includes("PRT.vista === 'arquivos'") &&
    FONTE_INDEX.includes('id="qdrPacModArquivos"'));
}

// =========================================================================
// F. Item E10 — Nomenclatura Automática Zero-PII (15 Siglas + ANON)
// =========================================================================
console.log('\nF. Item E10 — Nomenclatura automática Zero-PII (15 siglas + ANON + <title>/document.title)');
{
  const ctxV2 = {
    Math, Number, String, Array, Object, Date: DataFixa, Intl, JSON, RegExp, Boolean,
    isFinite, isNaN, parseInt, parseFloat, Infinity, NaN, encodeURIComponent, console,
    PROF_SESSAO: { sigla: '', nome_completo: 'Vinícius Marinacci Cardim', genero: 'M', crp: '06/165128' },
    PROF_PACIENTE_SEL: null,
    PROF_PACIENTES_MEM: {},
    GAS_PLANOS_CACHE: {},
    GAS_PROF: { sigla: 'P1', ocultarDados: false },
    QDR_PROF: { sigla: 'P1', ocultarDados: false, menuIaSessao: false, gerandoIa: false, mostrandoBib: false, bibSessaoId: '', msgSessao: null },
    PRT: { sigla: 'P1', aba: 'prep', vista: 'sessao', id: 'ses-1', ocultarDados: false, modoFocado: false, rascunhos: {}, evoRevisar: {}, fonteMudou: {}, salvando: false, gerandoIA: '', conferindoBatch: false, msg: null, sair: false, evoSubstituirIA: false, conflito: null, iaMenu: '' },
    HIS: { sigla: 'P1', dados: { hoje: '2026-12-29', hora: '10:00', envios: {}, notas: {}, evolucoes: {}, fila_ia: {} } },
    ESC_HIST_STATE: { visaoProfissional: true, sigla: 'P1', nome: 'Caso P1', registros: [] },
    ESC_ESCALAS: {
      'PHQ-9': { nome: 'PHQ-9', nomeCurto: 'Depressão', corPrefix: 'phq9', itens: [{ id: 1 }, { id: 2 }], itemFuncional: false },
      'GAD-7': { nome: 'GAD-7', nomeCurto: 'Ansiedade', corPrefix: 'gad7', itens: [{ id: 1 }], itemFuncional: false },
      'PSS-10': { nome: 'PSS-10', nomeCurto: 'Estresse Percebido', corPrefix: 'pss10', itens: [{ id: 1 }, { id: 2 }, { id: 3 }], itemFuncional: false },
      'BDI-II': { nome: 'BDI-II', nomeCurto: 'Depressão Beck', corPrefix: 'bdi2', itens: [{ id: 1 }], itemFuncional: false }
    },
    ESC_TEXTOS: {},
    PROF_FLUXO: null,
    PRT_NOTAS_MODELOS: [{ id: 'TCC' }],
    PRT_PREP_CHAVES: [['summary', 'Síntese da sessão anterior'], ['nextSteps', 'O que ficou para esta sessão'], ['nextSessionThemes', 'Temas para retomar']],
    PRT_PREP_TEXTOS: [],
    PRT_EVO_SECOES: [['registro', 'Registro técnico', false], ['evolucao', 'Evolução e procedimentos', false]],
    LEM_DIAS: { seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb', dom: 'Dom' },
    LEM_REPETIR: { diaria: 'Todo dia', semanal: 'Toda semana', quinzenal: 'A cada 15 dias', mensal: 'Todo mês' },
    HUMOR_NOMES: { 1: 'Muito difícil', 2: 'Difícil', 3: 'Neutro', 4: 'Bom', 5: 'Muito bom' },
    window: {},
    document: {
      title: 'COGNIATIVO — Tela Principal',
      _els: {},
      getElementById(id) { return this._els[id] || null; },
      addEventListener() {}
    },
    esc(v) {
      return String(v === undefined || v === null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    escapeHtmlAuto(v) { return ctxV2.esc(v); },
    lemDataBR_(iso) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
      return m ? (m[3] + '/' + m[2] + '/' + m[1]) : String(iso || '');
    },
    lemHojeIso_() { return '2026-12-29'; },
    prtSensivel_(t) { return ctxV2.PRT.ocultarDados ? '************************' : String(t || ''); },
    prtMascararSeOculto_(t, oc) { return oc ? '************************' : String(t || ''); },
    gasOcultoProf_() { return !!(ctxV2.PRT.ocultarDados || ctxV2.GAS_PROF.ocultarDados); },
    gasSensivel_(t) { return ctxV2.gasOcultoProf_() ? '************************' : String(t || ''); },
    gasRecorrenciaPaciente_() { return ''; },
    gasSvgMiniTScore_() { return '<svg class="gas-mini"></svg>'; },
    qdrCardResumoProfHtml_(sig, q) { return '<div class="qdr-card-test" data-qid="' + q.id + '">' + q.titulo + '</div>'; },
    qdrBibliotecaHtml_() { return ''; },
    qdrGradeExtrasNome_() { return []; },
    prtBatchBannerHtml_() { return ''; },
    prtMsgHtml_(m, id) { return m ? ('<p id="' + id + '">' + m.texto + '</p>') : ''; },
    prtNotaVazia_(h) { return !String(h || '').replace(/<[^>]*>/g, '').trim(); },
    prtQuandoBR_(s) { return String(s || ''); },
    escPainelDia_() { return 0; },
    escHistChaveTemporal() { return 0; },
    escResumoChipsHtml_(cod) { return '<span class="chip-esc">' + cod + '</span>'; },
    rrGarantirTextos_() { return { then(cb) { cb(); } }; },
    rrRenderRespostasItens(cod) { return '<div class="rr-itens">' + cod + '</div>'; },
    prtPrepAnamneseHtml_() { return '<p>Anamnese</p>'; },
    vmcHumorNivel_(v) { return Number(v) || 0; },
    vmcHumorIcone() { return '<svg></svg>'; }
  };
  ctxV2.window = ctxV2;
  vm.createContext(ctxV2);

  const fnsExtrair = [
    'vmcPartesBrtDeDate_', 'vmcHojeIsoBrt_', 'prtHojeSessaoIso_', 'prtDataIsoBrt_',
    'vmcSiglaArquivoLimpa_', 'vmcCodEscalaArquivo_', 'vmcSiglaProfissionalArquivo_',
    'vmcDataCurtaArquivoBrt_', 'vmcNomeArquivoPadrao_',
    'lemOQue_', 'lemRegra_', 'prtModalidade_', 'prtQuantas_', 'prtDiasAntes_', 'prtEscalasDa_',
    'prtSessaoEnviosTexto_', 'prtSessaoTemNotasPublicas_', 'prtEvoPendenciasCfp_',
    'prtFonteMudouBannerHtml_', 'prtBotaoMenuIAHtml_',
    'prtCarimboComparavelMs_', 'prtEvoEstaDesatualizada_', 'prtEvoDesatualizadaBannerHtml_',
    'prtEvoIdent_', 'prtEvoDocHtml_', 'prtEvoHtml_',
    'prtPrepBlocos_', 'prtDataHoraLocalMs_', 'prtDentroJanela_', 'prtEscalaNoDiaDuranteSessao_',
    'prtLembreteVigenteNaSessao_', 'prtPrepAutoInfo_', 'prtPrepBlocoEscalasHtml_', 'prtPrepBlocoAutoHtml_',
    'prtPrepHtml_',
    'gasResumoDetalheTexto_', 'gasDeltaTxt_', 'gasSeloFaixaCls_', 'gasStatusRot_', 'gasPlanosDoPaciente_',
    'gasFaixaContextualCli_', 'gasPlanoRecorteAteData_', 'gasCardResumoHtml_',
    'prtMetasHtml_', 'gasItensPreparacao_',
    'qdrQuadrosDoPaciente_', 'qdrItensPreparacao_', 'prtQuadroHtml_',
    'prtSessaoHtml_', 'escRrBotaoRespostas', 'rrAbrirSubmodalRespostas'
  ];
  vm.runInContext(fnsExtrair.map(extrairFuncaoIndex).join('\n\n'), ctxV2);

  // F1: Todas as 15 siglas + variações de escala + sem underscore final
  const siglas15 = [
    ['EVO', 'LMS', 'Cogniativoapp_29-12-26_EVO_LMS'],
    ['PRT', 'LMS', 'Cogniativoapp_29-12-26_PRT_LMS'],
    ['GAS', 'LMS', 'Cogniativoapp_29-12-26_GAS_LMS'],
    ['GASPAC', 'LMS', 'Cogniativoapp_29-12-26_GASPAC_LMS'],
    ['GRD', 'LMS', 'Cogniativoapp_29-12-26_GRD_LMS'],
    ['MAP', 'LMS', 'Cogniativoapp_29-12-26_MAP_LMS'],
    ['MAPPAC', 'LMS', 'Cogniativoapp_29-12-26_MAPPAC_LMS'],
    ['ESC-PHQ-9', 'CAM', 'Cogniativoapp_29-12-26_ESC-PHQ9_CAM'],
    ['ESC-BDI-II', 'CAM', 'Cogniativoapp_29-12-26_ESC-BDIII_CAM'],
    ['ESCPNL', 'CAM', 'Cogniativoapp_29-12-26_ESCPNL_CAM'],
    ['AUT', 'LMS', 'Cogniativoapp_29-12-26_AUT_LMS'],
    ['AUTPNL', 'LMS', 'Cogniativoapp_29-12-26_AUTPNL_LMS'],
    ['ANA', 'LMS', 'Cogniativoapp_29-12-26_ANA_LMS'],
    ['COP', 'LMS', 'Cogniativoapp_29-12-26_COP_LMS'],
    ['TRN', 'LMS', 'Cogniativoapp_29-12-26_TRN_LMS'],
    ['REC', 'LMS', 'Cogniativoapp_29-12-26_REC_LMS'],
    ['CXA', ctxV2.vmcSiglaProfissionalArquivo_(), 'Cogniativoapp_29-12-26_CXA_VMC']
  ];
  const todosBatem = siglas15.every(([proc, pac, esp]) => {
    const gerado = ctxV2.vmcNomeArquivoPadrao_(proc, pac);
    return gerado === esp && !gerado.endsWith('_');
  });
  ok('F1 vmcNomeArquivoPadrao_ gera exatamente Cogniativoapp_29-12-26_<SIGLA>_<PAC> nas 15 famílias (sem _ final e limpando ESC-<COD>)',
    todosBatem);

  // F2: Máscara LGPD (#prtSwDados / ocultarDados) troca sigla por ANON em 100% das chamadas
  ctxV2.PRT.ocultarDados = true;
  const todosAnon = siglas15.every(([proc, pac]) => {
    const gerado = ctxV2.vmcNomeArquivoPadrao_(proc, pac);
    return gerado.endsWith('_ANON') && !gerado.includes('_LMS') && !gerado.includes('_CAM') && !gerado.includes('_VMC');
  });
  const pacExcl = ctxV2.vmcNomeArquivoPadrao_('GASPAC', 'LMS', undefined, false);
  ctxV2.PRT.ocultarDados = false;
  ok('F2 Com PRT.ocultarDados === true, vmcNomeArquivoPadrao_ substitui a sigla por ANON (preservando visão paciente com ocultarOpt=false)',
    todosAnon && pacExcl === 'Cogniativoapp_29-12-26_GASPAC_LMS');

  // F3: Cobertura estática das 15 superfícies de PDF e download + <title> + window.document.title + __VMC_PDF_TEST_HOOK__
  const superficiesPresentes = [
    "siglaProcedimento: 'EVO'",
    "siglaProcedimento: 'PRT'",
    "siglaProcedimento: 'GAS'",
    "siglaProcedimento: 'GASPAC'",
    "siglaProcedimento: 'GRD'",
    "siglaProcedimento: ehPac ? 'MAPPAC' : 'MAP'",
    "codIndEsc ? ('ESC-' + vmcCodEscalaArquivo_(codIndEsc)) : 'ESCPNL'",
    "siglaProcedimento: ehIndividual ? 'AUT' : 'AUTPNL'",
    "siglaProcedimento: 'ANA'",
    "siglaProcedimento: 'REC'",
    "siglaProcedimento: 'CXA'",
    "siglaProcedimento: 'COP'",
    "vmcNomeArquivoPadrao_('TRN'",
    "vmcNomeArquivoPadrao_('CXA'",
    'window.document.title = nomePadrao;',
    'window.document.title = tituloJanelaOriginal;',
    'nomeArquivo: nomePadrao'
  ].every(s => FONTE_INDEX.includes(s));
  ok('F3 Todas as 15 superfícies (PDFs, .txt e .csv) alimentam vmcNomeArquivoPadrao_, sincronizam/restauram document.title e expõem nomeArquivo no hook',
    superficiesPresentes);

  // =========================================================================
  // G. Frente 7 (VAC-024 / CFP 001/2009) — Corte Temporal Estrito <= fimDaSessao(s)
  // =========================================================================
  console.log('\nG. Frente 7 (VAC-024 / CFP 001/2009) — Corte temporal estrito na Sessão #1 (12/06/2026) vs Sessão #19 (28/12/2026)');

  const s1 = { id: 'ses-1', n: 1, data: '2026-06-12', hora: '17:00', desde: '2026-06-05', modalidade: 'online', evo: null, nt: null };
  const s19 = { id: 'ses-19', n: 19, data: '2026-12-28', hora: '18:00', desde: '2026-12-21', modalidade: 'online', evo: null, nt: null };
  const sHoje = { id: 'ses-20', n: 20, data: '2026-12-29', hora: '09:00', desde: '2026-12-28', modalidade: 'presencial', evo: null, nt: null };
  const dadosSes = { realizadas: [s1, s19, sHoje], outras: [] };

  ctxV2.PROF_PACIENTE_SEL = {
    sigla: 'P1',
    nome: 'Caso P1',
    anamnese: { nome_completo: 'Caso Sintético P1', data_nascimento: '1992-04-15' },
    escalas: [
      { instrumento: 'PHQ-9', data_aplicacao: '2026-06-10', timestamp: '2026-06-10 14:00:00', escore_total: 12 },
      { instrumento: 'GAD-7', data_aplicacao: '2026-12-27', timestamp: '2026-12-27 11:00:00', escore_total: 8 }
    ],
    automonitoramento: [],
    lembretes: [
      { id: 'lem-fut', tipo: 'metas', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-28', criado_em: '2026-12-28 10:00', hora: '09:00', ativo: 'Sim' }
    ],
    planos_gas: [
      {
        id: 'gas-fut',
        titulo: 'Plano Dezembro',
        status: 'ativo',
        data_inicio: '2026-12-28',
        criado_em: '2026-12-28 11:00',
        t_inicial: 35,
        t_atual: 47,
        delta_t: 12,
        total_avaliacoes: 1,
        ultima_data: '2026-12-28',
        faixa_codigo: 'evolucao_inicial',
        faixa_rotulo: 'Em evolução (+12 pts desde a partida)',
        metas: [{ id: 'm1', titulo: 'Meta sono', ativa: true }],
        avaliacoes: [{ id: 'av-1', data: '2026-12-28', respondido_em: '2026-12-28 17:30', t_score: 47, delta_t_inicial: 12 }]
      }
    ],
    quadros_clinicos: [
      { id: 'q-1', titulo: 'Mapa Caso 1', escopo: 'paciente', status: 'ativo', criado_em: '2026-12-20 10:00', acesso_paciente: 'privado' },
      { id: 'q-2', titulo: 'Mapa Caso 2', escopo: 'paciente', status: 'ativo', criado_em: '2026-12-22 15:00', acesso_paciente: 'consultar' },
      { id: 'q-3', titulo: 'Mapa Caso 3', escopo: 'paciente', status: 'ativo', criado_em: '2026-12-24 19:00', acesso_paciente: 'preencher', paciente_preencheu_em: '2026-12-26 20:00' }
    ]
  };
  ctxV2.HIS.dados.planos_gas = ctxV2.PROF_PACIENTE_SEL.planos_gas;
  ctxV2.HIS.dados.quadros_clinicos = ctxV2.PROF_PACIENTE_SEL.quadros_clinicos;

  const prepS1 = ctxV2.prtPrepHtml_(dadosSes, s1);
  const metasS1 = ctxV2.prtMetasHtml_(s1);
  const quadroS1 = ctxV2.prtQuadroHtml_(s1);
  const cabS1 = ctxV2.prtSessaoHtml_(dadosSes, s1);
  const cabHoje = ctxV2.prtSessaoHtml_(dadosSes, sHoje);

  ok('G1 Sessão #1 (12/06/2026) exibe 0 lembretes futuros, 0 planos/avaliações GAS futuros e 0 mapas futuros de dezembro',
    !prepS1.includes('Metas Terapêuticas (GAS)') &&
    !prepS1.includes('Combinados ativos no Plano de lembretes') &&
    metasS1.includes('id="prtGasVazio"') &&
    metasS1.includes('Nenhum plano de metas vigente até 12/06/2026') &&
    !metasS1.includes('Plano Dezembro') &&
    !metasS1.includes('47') &&
    !quadroS1.includes('Mapas do caso'));

  ok('G2 Cabeçalho da Sessão #1 exibe selo discreto "Recorte histórico até 12/06/2026" (#i-clock 13px) e sessão de hoje não o exibe',
    cabS1.includes('id="prtSeloRecorteHist"') &&
    cabS1.includes('<use href="#i-clock"/>') &&
    cabS1.includes('Recorte histórico até 12/06/2026') &&
    !cabHoje.includes('id="prtSeloRecorteHist"'));

  const prepS19 = ctxV2.prtPrepHtml_(dadosSes, s19);
  const metasS19 = ctxV2.prtMetasHtml_(s19);
  const quadroS19 = ctxV2.prtQuadroHtml_(s19);
  ok('G3 Sessão #19 (28/12/2026) exibe normalmente o lembrete, o plano GAS (T = 47) e os 3 Mapas do caso criados até 28/12/2026',
    prepS19.includes('Combinados em andamento · Plano de lembretes') &&
    prepS19.includes('Metas Terapêuticas (GAS)') &&
    metasS19.includes('Plano Dezembro') &&
    metasS19.includes('>47<') &&
    quadroS19.includes('Mapas do caso (3)'));

  // G4: Recorte parcial de avaliações em plano já vigente + preservação de prtEscalasDa_
  const plMisto = {
    id: 'gas-jun',
    titulo: 'Plano Junho',
    status: 'ativo',
    data_inicio: '2026-06-01',
    t_inicial: 35,
    t_atual: 55,
    delta_t: 20,
    avaliacoes: [
      { id: 'av-jun', data: '2026-06-11', t_score: 43, delta_t_inicial: 8 },
      { id: 'av-dez', data: '2026-12-28', t_score: 55, delta_t_inicial: 20 }
    ]
  };
  const recJun = ctxV2.gasPlanoRecorteAteData_(plMisto, '2026-06-12');
  const escS1 = Array.from(ctxV2.prtEscalasDa_(s1));
  ok('G4 gasPlanoRecorteAteData_ recorta avaliações futuras (mantendo T=43 de 11/06 e ignorando T=55 de 28/12) e prtEscalasDa_ permanece intacta',
    recJun && recJun.total_avaliacoes === 1 && recJun.t_atual === 43 && recJun.delta_t === 8 &&
    plMisto.t_atual === 55 &&
    escS1.length === 1 && escS1[0].cod === 'PHQ-9');

  // =========================================================================
  // H. Frente 8 — Cadeado #i-lock 13px, Detector Âmbar, Escalas em Sessão e 3ª Pessoa
  // =========================================================================
  console.log('\nH. Frente 8 — Cadeado SVG #i-lock, detector âmbar na Evolução, escalas em sessão e #rrSubmodalTitulo 3ª pessoa');

  const matchAbaEvo = cabS19OuS1();
  function cabS19OuS1() {
    const m = /<button[^>]*id="prtAba-evo"[^>]*>([\s\S]*?)<\/button>/.exec(cabS1);
    return m ? m[1] : '';
  }
  ok('H1 Aba Evolução renderiza exatamente 1 SVG cadeado #i-lock 13x13px sem emojis Unicode',
    (matchAbaEvo.match(/<svg\b/g) || []).length === 1 &&
    matchAbaEvo.includes('width:13px;height:13px;') &&
    matchAbaEvo.includes('<use href="#i-lock"/>'));

  // H2: Detector âmbar de evolução desatualizada (notas públicas / transcrição > s.evo.salvo_em)
  const sesEvo = {
    id: 'ses-19', n: 19, data: '2026-12-28', hora: '18:00', desde: '2026-12-21', modalidade: 'online',
    evo: { id: 'ev-1', salvo_em: '2026-12-18 21:30:00', tipo: 'Acompanhamento', registro: 'Atendimento realizado.' },
    nt: { id: 'nt-1', salvo_em: '2026-12-29 08:25:00', modelo: 'TCC', blocos: [{ k: 'summary', t: 'Síntese', h: '<p>Nota atualizada</p>', p: false }] }
  };
  ctxV2.HIS.dados.notas['ses-19'] = sesEvo.nt;
  const htmlEvoDesat = ctxV2.prtEvoHtml_(sesEvo);

  // Nota apenas privada (b.p === true) não deve acionar falso positivo
  const sesSoPriv = Object.assign({}, sesEvo, {
    id: 'ses-priv',
    nt: { id: 'nt-p', salvo_em: '2026-12-29 08:25:00', modelo: 'TCC', blocos: [{ k: 'priv', t: 'Privado', h: '<p>Anotação privada</p>', p: true }] }
  });
  ctxV2.HIS.dados.notas['ses-priv'] = sesSoPriv.nt;
  const htmlEvoSoPriv = ctxV2.prtEvoHtml_(sesSoPriv);

  // Evolução re-salva oculta o banner
  const sesEvoResalva = Object.assign({}, sesEvo, {
    evo: { id: 'ev-2', salvo_em: '2026-12-29 09:10:00', tipo: 'Acompanhamento', registro: 'Atendimento atualizado.' }
  });
  const htmlEvoAtualizada = ctxV2.prtEvoHtml_(sesEvoResalva);

  ok('H2 Detector âmbar ativa quando nota pública/transcrição > s.evo.salvo_em (sem bloquear Copiar/Exportar CFP), ignora nota privada e some ao re-salvar',
    htmlEvoDesat.includes('id="prtEvoDesatualizada"') &&
    htmlEvoDesat.includes('As notas ou a transcrição mudaram após esta evolução — revise ou gere novamente') &&
    htmlEvoDesat.includes('id="prtEvoBtnRegerar"') &&
    htmlEvoDesat.includes('Gerar novamente') &&
    !htmlEvoDesat.includes('id="prtEvoExportar" onclick="prtEvoExportar_()" disabled') &&
    !htmlEvoSoPriv.includes('id="prtEvoDesatualizada"') &&
    !htmlEvoAtualizada.includes('id="prtEvoDesatualizada"'));

  // H3: Escalas respondidas durante a sessão (28/12 18:00 vs respostas 19:06, 19:08 UTC/BRT e 19:11)
  ctxV2.PROF_PACIENTE_SEL.escalas = [
    { instrumento: 'PHQ-9', data_aplicacao: '2026-12-28', timestamp: '2026-12-28 19:06:00', escore_total: 9 },
    { instrumento: 'GAD-7', data_aplicacao: '2026-12-28', timestamp: '2026-12-28T22:08:00.000Z', escore_total: 7 }, // 19:08 BRT em qualquer TZ!
    { instrumento: 'PSS-10', data_aplicacao: '2026-12-28', timestamp: '2026-12-28 19:11:00', escore_total: 16 }
  ];
  const prepEscDia = ctxV2.prtPrepHtml_(dadosSes, s19);
  ok('H3 Escalas respondidas às 19:06–19:11 em sessão de 28/12 18:00 exibem "Respondida no dia da sessão (19:08)" e link para aba Escalas (zero falso vazio)',
    !prepEscDia.includes('Nenhuma escala respondida no período') &&
    prepEscDia.includes('id="prtPrepEscDiaSessao"') &&
    prepEscDia.includes('3 escalas registradas durante esta sessão') &&
    prepEscDia.includes('Respondida no dia da sessão (19:06)') &&
    prepEscDia.includes('Respondida no dia da sessão (19:08)') &&
    prepEscDia.includes('Respondida no dia da sessão (19:11)') &&
    prepEscDia.includes('Ver aba Escalas'));

  // H4: #rrSubmodalTitulo em 3ª pessoa na visão do profissional e 1ª pessoa na área do paciente
  const mockTit = { innerHTML: '' };
  const mockBody = { innerHTML: '' };
  const mockOv = { classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } } };
  ctxV2.document._els = { rrSubmodalTitulo: mockTit, rrSubmodalBody: mockBody, rrSubmodalRespostas: mockOv };

  ctxV2.PROF_SESSAO = { sigla: 'VMC', nome_completo: 'Vinícius Marinacci Cardim' };
  ctxV2.ESC_HIST_STATE.visaoProfissional = true;
  const htmlBtnProf = ctxV2.escRrBotaoRespostas('PSS-10', ctxV2.ESC_ESCALAS['PSS-10'], { respostas: [1, 2, 3] }, 'historico');
  const chaveProf = /rrAbrirSubmodalRespostas\('([^']+)'\)/.exec(htmlBtnProf)[1];
  ctxV2.rrAbrirSubmodalRespostas(chaveProf);
  const titProf = mockTit.innerHTML;

  ctxV2.PROF_SESSAO = null;
  ctxV2.ESC_HIST_STATE.visaoProfissional = false;
  const htmlBtnPac = ctxV2.escRrBotaoRespostas('PSS-10', ctxV2.ESC_ESCALAS['PSS-10'], { respostas: [1, 2, 3] }, 'imediato');
  const chavePac = /rrAbrirSubmodalRespostas\('([^']+)'\)/.exec(htmlBtnPac)[1];
  ctxV2.rrAbrirSubmodalRespostas(chavePac);
  const titPac = mockTit.innerHTML;

  ok('H4 #rrSubmodalTitulo exibe "Respostas do instrumento · PSS-10" no profissional e mantém "Minhas respostas · PSS-10" no paciente',
    titProf.includes('Respostas do instrumento · PSS-10') &&
    !titProf.includes('Minhas respostas') &&
    titPac.includes('Minhas respostas · PSS-10'));
}

console.log('\n' + passou + ' passaram, ' + falhou + ' falharam.');
if (falhou > 0) process.exit(1);
