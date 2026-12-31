/* Pacote 21.21.0 (@166 · 216ª edição — Onda UX-A: Hidratação t=0ms de caixa_vistos/eventos_vistos_ate no Login,
   Container 1160px + Switch LGPD no Dashboard + Rota Ativa em Configurações, Quadro Único #profHubModulos de 5 Cards
   Expansíveis Inline, Acoplamento #profKpiStrip + #profInboxWrap 1:1 e Triagem em Lote profLembrarAtrasadosLote):
   Uso: node scripts/testes/backend_21_21_0_hub_inbox_lote.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-31T14:00:00-03:00').getTime();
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
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf, escala, registro, semMemo, salvarEscala, salvarAutomonitoramento, EMAILS, PROPS })');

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
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'np@exemplo.test' }) };
global.ScriptApp.getOAuthToken = () => 'tok-script-21210';

const srcCodigo = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairFuncaoIndex(nome) {
  const rx = new RegExp('(?:async\\s+)?function\\s+' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = rx.exec(html);
  if (!m) throw new Error('Função não encontrada em index-dev.html: ' + nome);
  let i = html.indexOf('{', m.index);
  let prof = 0, aspas = '', escCh = false;
  for (; i < html.length; i++) {
    const c = html[i];
    if (aspas) {
      if (escCh) { escCh = false; continue; }
      if (c === '\\') { escCh = true; continue; }
      if (c === aspas) aspas = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { aspas = c; continue; }
    if (c === '/' && html[i + 1] === '/') {
      const nl = html.indexOf('\n', i + 2);
      i = nl === -1 ? html.length : nl;
      continue;
    }
    if (c === '/' && html[i + 1] === '*') {
      const fim = html.indexOf('*/', i + 2);
      i = fim === -1 ? html.length : fim + 1;
      continue;
    }
    if (c === '{') prof++;
    else if (c === '}') {
      prof--;
      if (prof === 0) return html.slice(m.index, i + 1);
    }
  }
  throw new Error('Bloco não fechado para ' + nome);
}

const tokProf = S("cracha('profissional', 'NP', sProf.profissional_id, hashProf)");
const prof = (acao, extra) => h.post(Object.assign({ acao, token: tokProf }, extra || {}));

(async () => {
  console.log('Pacote 21.21.0 — Onda UX-A: Hidratação t=0ms Login, Container 1160px, Hub 5 Cards Expansíveis, Inbox 1:1 e Lote Atrasados');

  /* ================================================================ A. Baseline, Contrato 153 Ações e Segurança */
  await tentaAsync('A', async () => {
    const ping = h.post({ acao: 'ping' });
    const vp = ping && ping.versao_pacote;
    ok('A1. VERSAO_PACOTE >= 21.21.0 no ping e linha 2 de index-dev.html pareada',
      ping && ping.ok === true && /^21\.(2[1-9]|[3-9]\d)\./.test(vp) &&
      new RegExp('Pacote ' + String(vp).replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linhasHtml[1] || ''),
      { ping, l2: (linhasHtml[1] || '').slice(-80) });

    const casosDoPost = (srcCodigo.match(/\n      case '/g) || []).length;
    const abasLote = S('_loteProntuario_()');
    const acTrava = S('ACOES_COM_TRAVA');
    const acAgenda = S('ACOES_DA_AGENDA');
    const acPub = S('ACOES_PUBLICAS');
    const acLeit = S('ACOES_SO_LEITURA');
    ok('A2. Exatamente 153 ações no doPost (+1 profLembrarAtrasadosLote em ACOES_COM_TRAVA/ACOES_DA_AGENDA/VMC_ACOES_GRAVACAO) e 12 abas em _loteProntuario_()',
      casosDoPost === 153 &&
      abasLote.length === 12 &&
      acTrava.indexOf('profLembrarAtrasadosLote') !== -1 &&
      acAgenda.indexOf('profLembrarAtrasadosLote') !== -1 &&
      acPub.indexOf('profLembrarAtrasadosLote') === -1 &&
      acLeit.indexOf('profLembrarAtrasadosLote') === -1 &&
      html.includes("'profLembrarAtrasadosLote'") &&
      html.includes("acao !== 'profLembrarAtrasadosLote'"),
      { casosDoPost, abasLote: abasLote.length });

    const semTok = h.post({ acao: 'profLembrarAtrasadosLote', modo: 'dispensar', itens: [{ sigla: 'P1', id: 'l1', atrasado: '2026-12-30' }] });
    ok('A3. profLembrarAtrasadosLote sem crachá é rejeitada com sessao_expirada',
      semTok && semTok.ok === false && semTok.codigo === 'sessao_expirada', semTok);

    const estiloMatch = html.match(/<style>([\s\S]*?)<\/style>/i);
    const css = estiloMatch ? estiloMatch[1] : '';
    const bgAction = css.match(/background(?:-color)?\s*:\s*var\(--c-action(?:-light|-hover)?\)/g) || [];
    ok('A4. VAC-029: 0 regras CSS com background: var(--c-action*), #profHeaderBtnConfig removido e container 1160px body.vmc-prof-ativo presente',
      bgAction.length === 0 &&
      !html.includes('id="profHeaderBtnConfig"') &&
      html.includes('id="profDashSwDados"') &&
      css.includes('body.vmc-prof-ativo .app{max-width:1160px;}'),
      { bgAction });
  });

  /* ================================================================ B. Frente A1 — Hidratação t=0ms e Campos Aditivos */
  let P1 = '', P2 = '', idAlertaP1 = '';
  await tentaAsync('B', async () => {
    P1 = h.novoPaciente('Paciente Um UXA', 'p1.uxa@exemplo.test', '11988880001');
    P2 = h.novoPaciente('Paciente Dois Sem Email', 'p2.temp@exemplo.test', '11988880002');
    const idxEmPac = h.cab(h.abaPac).indexOf('email') + 1;
    if (idxEmPac > 0) h.abaPac.getRange(h.linhaDe(h.abaPac, 'sigla', P2), idxEmPac).setValue('');

    // Gravar data_cadastro com apóstrofo ISO para testar _dataCadastroLimpa_
    const linP1 = h.linhaDe(h.abaPac, 'sigla', P1);
    const idxCad = h.cab(h.abaPac).indexOf('data_cadastro') + 1;
    h.abaPac.getRange(linP1, idxCad).setValue("'2026-12-15");

    // Registrar escala crítica PHQ-9 item 9 e arquivar na caixa + marcar eventos vistos
    const rEsc = h.semMemo(() => h.salvarEscala(P1, h.escala({
      instrumento: 'PHQ-9',
      data_aplicacao: '30/12/2026',
      alerta_risco_flag: 'Sim',
      alerta_risco_item: 'PHQ9_item9',
      alerta_risco_valor: 2
    })));
    ok('B1. Escala com alerta crítico registrada em P1', rEsc && rEsc.ok === true, rEsc);

    const listaPre = prof('profListarPacientes', { enxuta: true });
    const p1Pre = (listaPre.pacientes || []).find(p => p.sigla === P1);
    idAlertaP1 = p1Pre && p1Pre.ind_alertas && p1Pre.ind_alertas[0] ? p1Pre.ind_alertas[0].id_alerta : '';
    const rArq = prof('profArquivarAlertaCaixa', { operacao: 'arquivar', tipo: 'alerta', sigla: P1, id_item: idAlertaP1 });
    const rEv = prof('profMarcarEventosVistos', {});
    ok('B2. Alerta arquivado em Alertas_Caixa_Vistos e eventos_vistos_ate gravado na Config_Agenda',
      !!idAlertaP1 && rArq.ok === true && rEv.ok === true, { idAlertaP1, rArq, rEv });

    // Criar 2 sessões realizadas e 1 agendada + 1 falta para P1
    const PER_DEZ = { de: '2026-12-01', ate: '2027-01-10' };
    ['realizada', 'realizada', 'falta', 'agendada'].forEach((est, idx) => {
      const rS = prof('profSalvarSessao', {
        periodo: PER_DEZ,
        dados: {
          id: 'ses-uxa-' + idx,
          sigla: P1,
          data: est === 'agendada' ? '2027-01-05' : ('2026-12-2' + (idx + 1)),
          hora: '10:00',
          duracao_min: 50,
          modalidade: 'online',
          valor: '',
          notas: '',
          avisos: []
        }
      });
      if (rS.ok && est !== 'agendada') {
        prof('profMarcarStatusLote', { itens: [{ id: 'ses-uxa-' + idx, situacao: est === 'falta' ? 'falta' : 'realizada' }] });
      }
    });

    // Registrar Automonitoramento com hora_registro e tipo desagradavel
    const rAuto = h.semMemo(() => h.salvarAutomonitoramento(P1, h.registro({
      data_registro: '2026-12-30',
      hora_registro: '19:45',
      humor_nivel: 2,
      neg_preenchido: 'Sim',
      pos_preenchido: 'Nao'
    })));
    ok('B3. Automonitoramento salvo para validar ind_ultimo_auto enriquecido', rAuto && rAuto.ok === true, rAuto);

    // Testar profListarPacientes enxuta=true, enxuta=false e autenticar enxuta=true
    const lEnx = prof('profListarPacientes', { enxuta: true });
    const lCheia = prof('profListarPacientes', { enxuta: false });
    const p1Enx = (lEnx.pacientes || []).find(p => p.sigla === P1);
    const p2Enx = (lEnx.pacientes || []).find(p => p.sigla === P2);

    ok('B4. profListarPacientes (enxuta=true e false) hidrata caixa_vistos e eventos_vistos_ate em t=0ms + data_cadastro limpo + ind_sessoes_realizadas + ind_ultimo_auto {data,hora,humor,tipo}',
      lEnx.ok === true &&
      lEnx.caixa_vistos && lEnx.caixa_vistos[idAlertaP1] === true &&
      lCheia.caixa_vistos && lCheia.caixa_vistos[idAlertaP1] === true &&
      typeof lEnx.eventos_vistos_ate === 'string' && lEnx.eventos_vistos_ate.length >= 16 &&
      p1Enx.data_cadastro === '15/12/2026' &&
      p1Enx.ind_sessoes_realizadas === 2 &&
      p2Enx.ind_sessoes_realizadas === 0 &&
      p1Enx.ind_ultimo_auto &&
      p1Enx.ind_ultimo_auto.hora === '19:45' &&
      p1Enx.ind_ultimo_auto.humor === 2 &&
      p1Enx.ind_ultimo_auto.tipo === 'desagradavel',
      { caixa: lEnx.caixa_vistos, ev: lEnx.eventos_vistos_ate, p1Enx });

    const rLogin = h.post({ acao: 'autenticar', tipo: 'profissional', email: 'np@exemplo.test', senha: 'senha-do-prof-Aa1', enxuta: true });
    ok('B5. autenticar (enxuta=true) já devolve caixa_vistos e eventos_vistos_ate na própria resposta do login',
      rLogin && rLogin.ok === true &&
      rLogin.caixa_vistos && rLogin.caixa_vistos[idAlertaP1] === true &&
      typeof rLogin.eventos_vistos_ate === 'string' && rLogin.eventos_vistos_ate.length >= 16,
      { ok: rLogin && rLogin.ok, caixa: rLogin && rLogin.caixa_vistos, ev: rLogin && rLogin.eventos_vistos_ate });
  });

  /* ================================================================ C. Frente A5 Backend — profLembrarAtrasadosLote */
  await tentaAsync('C', async () => {
    // Criar 2 lembretes atrasados em P1 (1 escala URICA-A fechada por padrão / 1 auto) e 1 auto atrasado em P2 (sem e-mail)
    const rL1 = prof('profSalvarLembrete', {
      siglaPaciente: P1,
      dados: { id: 'lem-esc-p1', tipo: 'escala', instrumento: 'BSS', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-12-28', hora: '09:00' }
    });
    const rL2 = prof('profSalvarLembrete', {
      siglaPaciente: P1,
      dados: { id: 'lem-auto-p1', tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-30', hora: '08:00' }
    });
    const rL3 = prof('profSalvarLembrete', {
      siglaPaciente: P2,
      dados: { id: 'lem-auto-p2', tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-12-29', hora: '10:00' }
    });
    ok('C1. Três lembretes atrasados criados (P1 escala BSS + P1 auto semanal + P2 auto sem e-mail)',
      rL1.ok && rL2.ok && rL3.ok, [rL1.erro, rL2.erro, rL3.erro]);

    // Fechar BSS inicialmente para provar que o lote de e-mail libera a escala
    const idxEscLib = h.cab(h.abaPac).indexOf('escalas_liberadas') + 1;
    if (idxEscLib > 0) h.abaPac.getRange(h.linhaDe(h.abaPac, 'sigla', P1), idxEscLib).setValue('');

    // Validações adversariais: modo inválido, > 50 itens e sigla de outro tenant
    const rInvModo = prof('profLembrarAtrasadosLote', { modo: 'apagar_tudo', itens: [{ sigla: P1, id: 'lem-esc-p1', atrasado: '2026-12-30' }] });
    const muitos = Array.from({ length: 51 }, (_, i) => ({ sigla: P1, id: 'id-' + i, atrasado: '2026-12-30' }));
    const rMuitos = prof('profLembrarAtrasadosLote', { modo: 'dispensar', itens: muitos });
    const rTenant = prof('profLembrarAtrasadosLote', { modo: 'enviar_email', itens: [{ sigla: 'OUTRO_TENANT_ZZ', id: 'lem-esc-p1', atrasado: '2026-12-30' }] });
    ok('C2. profLembrarAtrasadosLote rejeita modo inválido, lote > 50 itens e sigla fora da Controle do profissional',
      !rInvModo.ok && !rMuitos.ok && !rTenant.ok && /pertence/i.test(rTenant.erro || ''),
      { rInvModo, rMuitos, rTenant });

    const emailsAntes = h.EMAILS.length;
    const rEnv = prof('profLembrarAtrasadosLote', {
      modo: 'enviar_email',
      itens: [
        { sigla: P1, id: 'lem-esc-p1', atrasado: '2026-12-30' },
        { sigla: P1, id: 'lem-auto-p1', atrasado: '2026-12-30' },
        { sigla: P2, id: 'lem-auto-p2', atrasado: '2026-12-30' }
      ]
    });
    const emailsEnviados = h.EMAILS.length - emailsAntes;
    const chave1 = P1 + '|lem_atraso|lem-esc-p1|2026-12-30';
    const chave2 = P1 + '|lem_atraso|lem-auto-p1|2026-12-30';
    const chave3 = P2 + '|lem_atraso|lem-auto-p2|2026-12-30';
    const idxEscLibPos = h.cab(h.abaPac).indexOf('escalas_liberadas') + 1;
    const libDepois = idxEscLibPos > 0 ? String(h.abaPac.getRange(h.linhaDe(h.abaPac, 'sigla', P1), idxEscLibPos).getValue() || '') : '';
    const lemP1Novo = (rEnv.lembretes_por_sigla && rEnv.lembretes_por_sigla[P1]) || [];
    const autoSemanalP1 = lemP1Novo.find(x => x.id === 'lem-auto-p1');

    ok('C3. modo="enviar_email" envia 2 e-mails, libera escala BSS (id bsi), marca ultimo_email_em (inclusive email_hoje em semanal s.hoje=false), grava vistos só dos enviados e reporta sem_email=1 sem marcar P2 como visto',
      rEnv.ok === true &&
      rEnv.enviados === 2 &&
      rEnv.sem_email === 1 &&
      rEnv.falhas === 0 &&
      rEnv.motivo_cota === false &&
      emailsEnviados === 2 &&
      libDepois.toLowerCase().includes(S("_idDaEscala_('BSS')")) &&
      rEnv.caixa_vistos[chave1] === true &&
      rEnv.caixa_vistos[chave2] === true &&
      !rEnv.caixa_vistos[chave3] &&
      autoSemanalP1 && autoSemanalP1.email_hoje === S('_lemAgora_().hora'),
      { rEnv, emailsEnviados, libDepois, autoSemanalP1 });

    // Idempotência no mesmo dia: reenviar os mesmos 2 itens de P1 não dispara novo e-mail
    const emailsAntesIdemp = h.EMAILS.length;
    const rIdemp = prof('profLembrarAtrasadosLote', {
      modo: 'enviar_email',
      itens: [
        { sigla: P1, id: 'lem-esc-p1', atrasado: '2026-12-30' },
        { sigla: P1, id: 'lem-auto-p1', atrasado: '2026-12-30' }
      ]
    });
    ok('C4. Reenvio no mesmo dia é idempotente (0 e-mails duplicados disparados)',
      rIdemp.ok === true && rIdemp.enviados === 0 && h.EMAILS.length === emailsAntesIdemp,
      { rIdemp, deltaEmails: h.EMAILS.length - emailsAntesIdemp });

    // modo="dispensar" em P2 (sem e-mail): grava chave3 em Alertas_Caixa_Vistos sem enviar e-mail
    const rDisp = prof('profLembrarAtrasadosLote', {
      modo: 'dispensar',
      itens: [{ sigla: P2, id: 'lem-auto-p2', atrasado: '2026-12-30' }]
    });
    ok('C5. modo="dispensar" marca item na Alertas_Caixa_Vistos em lote único sem disparar e-mail',
      rDisp.ok === true && rDisp.dispensados === 1 && rDisp.caixa_vistos[chave3] === true && h.EMAILS.length === emailsAntesIdemp,
      rDisp);

    // Testar cota esgotada (motivo_cota = true) em novo lembrete atrasado: não marca item em Alertas_Caixa_Vistos
    const rL4 = prof('profSalvarLembrete', {
      siglaPaciente: P1,
      dados: { id: 'lem-cota-p1', tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-12-29', hora: '07:00' }
    });
    const chaveCota = 'lembretes:' + S('_lemAgora_().data');
    const prevProp = h.PROPS[chaveCota];
    h.PROPS[chaveCota] = String(S('LEMBRETES_DIA_MAX'));
    const rCota = prof('profLembrarAtrasadosLote', {
      modo: 'enviar_email',
      itens: [{ sigla: P1, id: 'lem-cota-p1', atrasado: '2026-12-30' }]
    });
    if (prevProp === undefined) delete h.PROPS[chaveCota]; else h.PROPS[chaveCota] = prevProp;
    ok('C6. Quando cota de e-mails de lembretes se esgota, retorna motivo_cota=true e NÃO arquiva o item não enviado em Alertas_Caixa_Vistos',
      rL4.ok === true && rCota.ok === true && rCota.motivo_cota === true && rCota.enviados === 0 &&
      !rCota.caixa_vistos[P1 + '|lem_atraso|lem-cota-p1|2026-12-30'],
      rCota);

    // C7 (Hardening /claude-review P1-3): data atrasada obsoleta ou lembrete já respondido não envia cobrança indevida
    const emailsAntesObs = h.EMAILS.length;
    const rObs = prof('profLembrarAtrasadosLote', {
      modo: 'enviar_email',
      itens: [{ sigla: P1, id: 'lem-cota-p1', atrasado: '2026-12-01' }] // data divergente de sit.atrasado ('2026-12-30')
    });
    ok('C7. Hardening P1-3: item com data de atraso obsoleta/já cumprida é pulado (ja_tratados=1, 0 e-mails disparados)',
      rObs.ok === true && rObs.enviados === 0 && rObs.ja_tratados === 1 && h.EMAILS.length === emailsAntesObs,
      rObs);

    // C8 (Hardening /claude-review P1-2): falha parcial de envio no 2º item preserva marca do 1º e estorna cota + visto + ultimo_email_em do 2º
    const rL5 = prof('profSalvarLembrete', {
      siglaPaciente: P1,
      dados: { id: 'lem-parcial-ok', tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-12-29', hora: '06:30' }
    });
    const rL6 = prof('profSalvarLembrete', {
      siglaPaciente: P1,
      dados: { id: 'lem-parcial-falha', tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-12-29', hora: '06:45' }
    });
    const cotaAntesParcial = Number(h.PROPS[chaveCota] || 0);
    const origSend = global.MailApp.sendEmail;
    let contSend = 0;
    global.MailApp.sendEmail = function (...args) {
      contSend++;
      if (contSend === 2) throw new Error('Falha simulada SMTP no 2o item');
      return origSend.apply(this, args);
    };
    let rParc;
    try {
      rParc = prof('profLembrarAtrasadosLote', {
        modo: 'enviar_email',
        itens: [
          { sigla: P1, id: 'lem-parcial-ok', atrasado: '2026-12-30' },
          { sigla: P1, id: 'lem-parcial-falha', atrasado: '2026-12-30' }
        ]
      });
    } finally {
      global.MailApp.sendEmail = origSend;
    }
    const cotaDepoisParcial = Number(h.PROPS[chaveCota] || 0);
    ok('C8. Hardening P1-2: falha no 2º item preserva visto/marca do 1º enviado e estorna cota + restaura visto/marca do 2º',
      rL5.ok && rL6.ok &&
      rParc.ok === true && rParc.enviados === 1 && rParc.falhas === 1 &&
      (cotaDepoisParcial - cotaAntesParcial) === 1 &&
      rParc.caixa_vistos[P1 + '|lem_atraso|lem-parcial-ok|2026-12-30'] === true &&
      !rParc.caixa_vistos[P1 + '|lem_atraso|lem-parcial-falha|2026-12-30'],
      { rParc, deltaCota: cotaDepoisParcial - cotaAntesParcial });
  });

  /* ================================================================ D. Frentes A2, A3, A4 e A5 Frontend + Escape VAC-022 + LGPD VAC-030/VAC-032 */
  await tentaAsync('D', async () => {
    const els = {};
    function mkEl(id) {
      return {
        id,
        _h: '',
        hidden: false,
        disabled: false,
        checked: false,
        dataset: {},
        attrs: {},
        style: {},
        classList: {
          _s: new Set(),
          add(...c) { c.forEach(x => this._s.add(x)); },
          remove(...c) { c.forEach(x => this._s.delete(x)); },
          toggle(c, f) { const on = f === undefined ? !this._s.has(c) : !!f; if (on) this._s.add(c); else this._s.delete(c); return on; },
          contains(c) { return this._s.has(c); }
        },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
        removeAttribute(k) { delete this.attrs[k]; },
        hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
        focus() { docD.activeElement = this; }
      };
    }
    function syncDom(htmlStr) {
      const rx = /<([a-z0-9]+)\s+([^>]*?\bid="([^"]+)"[^>]*)>/gi;
      let m;
      while ((m = rx.exec(htmlStr))) {
        const attrs = m[2], id = m[3];
        if (!els[id]) els[id] = mkEl(id);
        els[id].hidden = /\bhidden\b/.test(attrs);
        els[id].disabled = /\bdisabled\b/.test(attrs);
        const ms = /aria-selected="([^"]+)"/.exec(attrs);
        if (ms) els[id].attrs['aria-selected'] = ms[1];
        const me = /aria-expanded="([^"]+)"/.exec(attrs);
        if (me) els[id].attrs['aria-expanded'] = me[1];
        const mp = /data-pasta="([^"]+)"/.exec(attrs);
        if (mp) els[id].dataset.pasta = mp[1];
      }
    }
    ['profDashboardConteudo', 'sec-prof-dashboard', 'profDashSwDados', 'contaMenuBtnConfig', 'contaMenuCfgBadge',
     'intProfConteudo', 'intProfSwDados', 'autoProfConteudo', 'autoProfSwDados', 'profPacientesConteudo', 'pacListaSwDados'].forEach(id => {
      const e = mkEl(id);
      Object.defineProperty(e, 'innerHTML', {
        get() { return this._h || ''; },
        set(v) { this._h = String(v || ''); syncDom(this._h); }
      });
      els[id] = e;
    });
    els.contaMenuCfgBadge.classList.add('hidden');

    const bodyEl = mkEl('body');
    let secAtiva = 'sec-prof-dashboard';
    let modalConfirmaAberto = null;
    const chamadas = [];
    const rotasAbertas = [];

    const docD = {
      body: bodyEl,
      activeElement: null,
      getElementById: id => els[id] || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {}
    };

    const ctxD = {
      Math, Number, String, Array, Object, Date: DataFixa, JSON, RegExp, Boolean, parseInt, isNaN,
      window: { innerWidth: 1280, scrollY: 0, scrollTo() {}, matchMedia: () => ({ addEventListener() {} }) },
      document: docD,
      VMC_GERACAO_SESSAO: 1,
      VMC_SITE_URL: 'https://viniciusmarinaccipsi-art.github.io/clinica-vmc/index-dev.html',
      VMC_ICO_WHATS: '<svg></svg>',
      VMC_ICO_MAIL: '<svg></svg>',
      VMC_MSG_EMAIL_CONECTE: 'Conecte o Google na Agenda.',
      ESC_ESCALAS: { 'PHQ-9': { nomeCompleto: 'PHQ-9' }, 'GAD-7': { nomeCompleto: 'GAD-7' } },
      PROF_LEM_INI: { sigla: '', id: '', texto: '' },
      PROF_ATUALIZACOES_DIAS: 7,
      STP_DIAS: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
      PROF_SESSAO: { sigla: 'VMC', nome_completo: 'Vinícius Marinacci Cardim' },
      PRT: { ocultarDados: false },
      AGE: { agenda: null },
      CAL_SESSOES: [],
      PROF_INBOX_PASTA: '',
      PROF_INBOX_MANUAL: false,
      PROF_INBOX_MQ_LIGADO: true,
      PROF_CAIXA_VER_ARQUIVADOS: false,
      PROF_CAIXA_VISTOS: Object.create(null),
      PROF_EVENTOS_VISTOS_ATE: '',
      PROF_CAIXA_VISTOS_REV: 0,
      PROF_CAIXA_VISTOS_LOCAL: {},
      PROF_HUB_ABERTO: '',
      ATR_LOTE_MAX: 50,
      ATR_LOTE_SEL: Object.create(null),
      ATR_LOTE_OCUPADO: false,
      ATR_LOTE_MSG: '',
      ATR_PENDENTES_CACHE: [],
      ATR_NOTIFICADOS_CACHE: [],
      PROF_LEM_INI_EM_VOO: Object.create(null),
      STP_FILA_LOTE: {},
      STP_FILTRO_PAC: '',
      STP_MAIS_ABERTO_ID: '',
      PROF_LISTA: [
        {
          sigla: 'P1',
          nome_completo: 'NOME_PII_TESTE_UXA',
          email_homonimo: 'homonimo.pii@exemplo.test',
          ativo: 'Sim',
          ind_total_auto: 3,
          ind_ultimo_auto_data: '30/12/2026',
          ind_ultimo_humor: 3,
          ind_total_escalas: 1,
          ind_ultima_escala_nome: 'PHQ-9',
          ind_ultima_escala_faixa: 'Moderado',
          ind_ultima_escala_data: '30/12/2026',
          ind_alertas: [{ id_alerta: 'P1|PHQ-9|item_09|2026-12-30 09:00:00|2', instrumento: 'PHQ-9', item: 'item_09', valor: '2', data: '30/12/2026' }],
          pedidos_agenda: [],
          eventos_agenda: [{ id: 'ev-1', sigla: 'P1', tipo: 'confirmou', data: '2026-12-31', hora: '16:00', em: '2026-12-30 12:00' }],
          lembretes: [
            { id: 'lh-1', tipo: 'auto', hora: '09:00', hoje: true, respondido_hoje: false },
            { id: 'la-pend-1', tipo: 'escala', instrumento: 'GAD-7', hora: '10:00', atrasado: '2026-12-28', email_hoje: '' },
            { id: 'la-pend-2', tipo: 'outro', texto: 'TEXTO_LIVRE_PII_UXA', hora: '11:00', atrasado: '2026-12-29', email_hoje: '' },
            { id: 'la-env-hoje', tipo: 'auto', hora: '08:00', atrasado: '2026-12-27', email_hoje: '08:05' }
          ],
          telefone: '11999997777',
          tem_email: true
        }
      ],
      FIN: {
        stpOcupado: false,
        stpMsg: '',
        inicioFalhou: false,
        inicioLido: 0,
        inicio: null, // Simula t = 0 ms logo após login antes de _finInicio_ responder!
        dados: { config: { fiscal: false } }
      },
      secaoAtivaId: () => secAtiva,
      abrirSecao: s => { secAtiva = s; rotasAbertas.push(s); },
      calAbrirTela: () => { rotasAbertas.push('agenda'); },
      profAbrirModalCadastro: () => { rotasAbertas.push('novo_paciente'); },
      profAbrirPacientes: () => { rotasAbertas.push('pacientes'); },
      sesProfAbrirVisaoGeral: () => { rotasAbertas.push('sessoes'); },
      gasProfAbrirVisaoGeral: () => { rotasAbertas.push('metas'); },
      profAbrirBiblioteca: () => { rotasAbertas.push('escalas'); },
      qdrProfAbrirVisaoGeral: () => { rotasAbertas.push('quadros'); },
      finAbrirTela: (aba, orig) => { rotasAbertas.push('fin:' + aba + ':' + orig); },
      vmcSincronizarSwitchesPrivacidade_: () => {},
      abrirModalConfirma: op => { modalConfirmaAberto = op; },
      fecharModalConfirma: () => { modalConfirmaAberto = null; },
      mostrarToast: () => {},
      esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      prtSensivel_: () => '************************',
      profHomonimo_: p => (p && p.email_homonimo) || '',
      iniPrimeiroNome: s => String(s || '').trim().split(/\s+/)[0] || '',
      ageModNome_: m => m === 'online' ? 'On-line' : 'Presencial',
      vmcNumeroDoItem_: s => String(s || '').replace(/\D+/g, ''),
      vmcHumorIcone: () => '<svg></svg>',
      iniDiasDesde: () => 2,
      iniTextoDias: () => 'há 2 dias',
      profEmailOk_: () => true,
      lemDataBR_: s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : s; },
      stpHora_: hStr => hStr,
      stpDia_: dStr => dStr,
      finBRL_: v => 'R$ ' + (v / 100).toFixed(2),
      finDia_: d => d,
      finInicioCarregar_: () => {},
      profIniChave_: s => String(s || '').trim().toUpperCase(),
      profLemAvisoEmail_: () => 'E-mail enviado.',
      chamarServidor: async (acao, payload, opcoes) => {
        chamadas.push({ acao, payload, opcoes });
        if (acao === 'profLembrarAtrasadosLote') {
          const cv = Object.assign({}, ctxD.PROF_CAIXA_VISTOS);
          (payload.itens || []).forEach(it => {
            cv[it.sigla + '|lem_atraso|' + it.id + '|' + it.atrasado] = true;
          });
          return {
            ok: true,
            modo: payload.modo,
            enviados: payload.modo === 'enviar_email' ? payload.itens.length : 0,
            dispensados: payload.modo === 'dispensar' ? payload.itens.length : 0,
            sem_email: 0,
            falhas: 0,
            motivo_cota: false,
            caixa_vistos: cv,
            lembretes_por_sigla: { P1: ctxD.PROF_LISTA[0].lembretes }
          };
        }
        return { ok: true, inicio: { lembretes: ctxD.PROF_LISTA[0].lembretes, telefone: '11999997777', tem_email: true } };
      }
    };

    const fnsD = [
      'vmcSincronizarClasseProfAtivo_', 'contaMenuAtualizarRotaAtiva_',
      'profDiasDesdeBR_', 'profEvHtml_', 'profOrdenarEv_', 'profBlocoHtml_', 'profIniEsperaHtml_',
      'profInboxZerar_', 'profHidratarVistosInicio_', 'profCaixaVistosMapa_', 'profChaveAtrasoDe_', 'profIdAlertaDe_', 'profIdRecenteDe_',
      'profInboxEhMobile_', 'profInboxGarantirMq_', 'profInboxSelecionarPasta_', 'profInboxAlternarAcordeao_',
      'profInboxKeydown_', 'profInboxContarResumo_', 'profKpiStripHtml_', 'profRenderKpiStrip_', 'profInboxBadgeHtml_',
      'profHubBotaoIdDe_', 'profHubSubitensHtml_', 'profHubModulosHtml_', 'profHubSincronizarDom_',
      'profHubAlternar_', 'profHubFechar_', 'profHubIrAgenda_', 'profHubAcionarSub_', 'profHubAbaFiscalAlvo_', 'profHubAcionarFin_',
      'intProfAbrirVisaoGeral', 'intProfRender_', 'autoProfAbrirVisaoGeral', 'autoProfRender_',
      'profInboxConteudoPastaHtml_', 'profRenderInicio_', 'profRenderAlertas_', 'profRenderAtualizacoes_',
      'lemOQue_', 'lemDetalhe_', 'lemLinkWhats_', 'lemBotaoWhats_', 'profLemLinhaHtml_', 'profIniLemEmail_',
      'profRenderLembretesHoje_', 'profAtrSincronizarBarraDom_', 'profAtrAlternarItem_', 'profAtrAlternarTodos_', 'profAtrItensSelecionados_',
      'profAtrPedirEnvioLote_', 'profAtrEnviarUnitario_', 'profAtrRestaurarNotificado_', 'profAtrExecutarLote_', 'profAtrLinhaHtml_', 'profRenderAtrasados_',
      'profSemPacientesHtml_', 'profEscHtml_', 'profRenderizarIndicadores_', 'profRenderPacientes_',
      'agePedidoTexto_', 'agePedidosHtml_', 'profRenderPedidos_',
      'ageHaQuanto_', 'ageEventoTexto_', 'ageEventosHtml_', 'profRenderEventosAgenda_',
      'ageSalaBotoes_', 'hojeInicioHtml_', 'finInicioHtml_', 'stpInicioHtml_'
    ];
    vm.createContext(ctxD);
    vm.runInContext(fnsD.map(extrairFuncaoIndex).join('\n\n'), ctxD);

    // D1: Hidratação t = 0 ms (FIN.inicio === null!) elimina 100% o flash vermelho de alerta já arquivado
    ctxD.profHidratarVistosInicio_({
      caixa_vistos: { 'P1|PHQ-9|item_09|2026-12-30 09:00:00|2': true },
      eventos_vistos_ate: '2026-12-30 15:00'
    });
    ctxD.profRenderInicio_();
    const resT0 = ctxD.profInboxContarResumo_(ctxD.PROF_LISTA);
    ok('D1. Hidratação t=0ms (com FIN.inicio === null) filtra imediatamente alertas já arquivados e eventos já vistos, abrindo em "hoje" sem flash vermelho',
      resT0.nAlertasAtivos === 0 &&
      resT0.nEventosNovos === 0 &&
      ctxD.PROF_INBOX_PASTA === 'hoje' &&
      !els.profDashboardConteudo.innerHTML.includes('prof-kpi-risco'),
      { resT0, pasta: ctxD.PROF_INBOX_PASTA });

    // D2: Classe vmc-prof-ativo e rota ativa aria-current="page" + badge "Aberta" em #contaMenuBtnConfig
    ctxD.vmcSincronizarClasseProfAtivo_();
    ctxD.contaMenuAtualizarRotaAtiva_('sec-prof-config');
    const emCfgOk = bodyEl.classList.contains('vmc-prof-ativo') &&
      els.contaMenuBtnConfig.getAttribute('aria-current') === 'page' &&
      !els.contaMenuCfgBadge.classList.contains('hidden');
    ctxD.PROF_SESSAO = null;
    ctxD.vmcSincronizarClasseProfAtivo_();
    ctxD.contaMenuAtualizarRotaAtiva_('sec-login');
    const saiuOk = !bodyEl.classList.contains('vmc-prof-ativo') &&
      els.contaMenuBtnConfig.getAttribute('aria-current') === null &&
      els.contaMenuCfgBadge.classList.contains('hidden');
    ctxD.PROF_SESSAO = { sigla: 'VMC', nome_completo: 'Vinícius Marinacci Cardim' };
    ctxD.vmcSincronizarClasseProfAtivo_();
    ok('D2. body.vmc-prof-ativo sincroniza com PROF_SESSAO e #contaMenuBtnConfig exibe aria-current="page" + badge "Aberta" em #sec-prof-config',
      emCfgOk && saiuOk, { emCfgOk, saiuOk });

    // D3: Hub de 5 cards expansíveis inline + exclusividade mútua + 13 sub-rotas + resolução fiscal recibos/config + simetria Escape VAC-022
    ctxD.profHubAlternar_('pacientes');
    const subPac = ctxD.profHubSubitensHtml_(ctxD.PROF_HUB_ABERTO);
    ctxD.profHubAlternar_('registros');
    const subReg = ctxD.profHubSubitensHtml_(ctxD.PROF_HUB_ABERTO);
    ctxD.profHubAlternar_('recursos');
    const subRec = ctxD.profHubSubitensHtml_(ctxD.PROF_HUB_ABERTO);
    ctxD.profHubAlternar_('financeiro');
    const subFin = ctxD.profHubSubitensHtml_(ctxD.PROF_HUB_ABERTO);
    ctxD.profHubAlternar_('financeiro'); // 2º clique fecha
    const fechou2Clique = ctxD.PROF_HUB_ABERTO === '';

    // Testar Recibos e Carnê-Leão com fiscal desligado -> 'config' e com fiscal ligado -> 'recibos'
    ctxD.FIN.dados = { config: { fiscal: false } };
    ctxD.profHubAcionarFin_('recibos_ou_config');
    ctxD.FIN.dados = { config: { fiscal: true } };
    ctxD.profHubAcionarFin_('recibos_ou_config');

    // Testar novas seções intProfAbrirVisaoGeral e autoProfAbrirVisaoGeral
    ctxD.intProfAbrirVisaoGeral();
    ctxD.autoProfAbrirVisaoGeral();
    secAtiva = 'sec-prof-dashboard';

    const srcQualEsc = extrairFuncaoIndex('vmcQualCamadaAbertaAcimaFoco_');
    const srcFechaEsc = extrairFuncaoIndex('vmcFecharCamadaInternaEscape_');

    ok('D3. #profHubModulos expande 2/3/3/5 sub-cards com exclusividade mútua, resolve recibos vs config fiscal, abre Intervenções e Automonitoramento sem clique quebrado e mantém simetria 1:1 de Escape (VAC-022)',
      (subPac.match(/class="prof-hub-subcard"/g) || []).length === 2 &&
      (subReg.match(/class="prof-hub-subcard"/g) || []).length === 3 &&
      (subRec.match(/class="prof-hub-subcard"/g) || []).length === 3 &&
      (subFin.match(/class="prof-hub-subcard"/g) || []).length === 5 &&
      fechou2Clique &&
      rotasAbertas.includes('fin:config:sec-prof-dashboard') &&
      rotasAbertas.includes('fin:recibos:sec-prof-dashboard') &&
      rotasAbertas.includes('sec-prof-intervencoes') &&
      rotasAbertas.includes('sec-prof-automonitoramento') &&
      els.intProfConteudo.innerHTML.includes('Biblioteca clínica') &&
      els.autoProfConteudo.innerHTML.includes('3 registros completos') &&
      srcQualEsc.includes("return 'prof_hub'") &&
      srcFechaEsc.includes('profHubFechar_(true)'),
      { rotasAbertas, fechou2Clique });

    // D4: Acoplamento IM4 + IM5 (#profKpiStrip dentro de #profInboxWrap) e matemática 1:1 dos 4 KPIs vs 9 pastas
    ctxD.FIN.inicio = {
      caixa_vistos: { 'P1|PHQ-9|item_09|2026-12-30 09:00:00|2': true },
      eventos_vistos_ate: '2026-12-30 15:00',
      sessoes_hoje: [{ id: 'sh-1', sigla: 'P1', nome: 'NOME_PII_TESTE_UXA', data: '2026-12-31', hora: '16:00', modalidade: 'online', estado: 'agendada' }],
      lembretes_hoje: [{ id: 'lag-1', hora: '08:30', nome: 'Lembrete Agenda', data: '2026-12-31' }],
      status_pendente: { total: 3, itens: [] },
      comprovantes: [{ id: 'cp-1', sigla: 'P1', nome: 'NOME_PII_TESTE_UXA', valor: 20000, data: '2026-12-30' }],
      recibos: [],
      contas: []
    };
    ctxD.profRenderInicio_();
    const htmlCoupled = els.profDashboardConteudo.innerHTML;
    const idxWrap = htmlCoupled.indexOf('id="profInboxWrap"');
    const idxKpi = htmlCoupled.indexOf('id="profKpiStrip"');
    const idxNav = htmlCoupled.indexOf('id="profInboxList"');
    const resC = ctxD.profInboxContarResumo_(ctxD.PROF_LISTA);
    const somaPastas9 = resC.nAlertasAtivos + resC.nHojeTotal + resC.nPend +
      resC.nPedidos + resC.nEventosNovos + resC.nLemHoje + resC.nAtrasados + resC.nFin + resC.nRecNaoVistos;
    const somaKpis4 = resC.nHojeTotal + resC.nPend + resC.nAlertasAtivos + resC.nFilaAtualizacoes;

    ok('D4. #profKpiStrip está acoplado no topo interno de #profInboxWrap e os 4 KPIs têm paridade matemática 1:1 com as 9 pastas (selecionando a 1ª não vazia da fila)',
      idxWrap !== -1 && idxKpi > idxWrap && idxNav > idxKpi &&
      resC.nHojeTotal === 2 &&
      resC.nAtrasados === 2 && // la-env-hoje (email_hoje='08:05') já descontado do badge!
      somaKpis4 === somaPastas9 &&
      els.profKpiAtualizacoes.dataset.pasta === 'lembretes_hoje', // pedidos=0, agenda=0, lembretes_hoje=1 -> 1ª não vazia!
      { idxWrap, idxKpi, idxNav, resC, somaKpis4, somaPastas9, pastaAlvoFila: els.profKpiAtualizacoes && els.profKpiAtualizacoes.dataset.pasta });

    // D5: Fila Atrasados sem WhatsApp, com <details> para já notificados, seleção em lote + confirmação + { silencioso: true } e saída real da fila
    ctxD.profInboxSelecionarPasta_('atrasados');
    const htmlAtr0 = els.profDashboardConteudo.innerHTML;
    const zeroWhats = !htmlAtr0.includes('WhatsApp') && !htmlAtr0.includes('wa.me') && !htmlAtr0.includes('data-lem-whats');
    const temDetailsNotif = htmlAtr0.includes('class="prof-atraso-notificados"') && htmlAtr0.includes('Já notificados ou tratados neste ciclo (1)');

    ctxD.profAtrAlternarTodos_(true);
    const htmlAtrSel = els.profDashboardConteudo.innerHTML;
    const btnTexto2 = htmlAtrSel.includes('Enviar lembretes por e-mail (2)');

    ctxD.profAtrPedirEnvioLote_();
    const pediuConfirma = !!(modalConfirmaAberto && /Confirmar envio de 2 lembrete\(s\) por e-mail\?/.test(modalConfirmaAberto.texto));
    await modalConfirmaAberto.aoConfirmar();
    await new Promise(r => setTimeout(r, 0));

    const ultChamada = chamadas[chamadas.length - 1];
    const resPosLote = ctxD.profInboxContarResumo_(ctxD.PROF_LISTA);
    const htmlAtrFim = els.profDashboardConteudo.innerHTML;

    // Unitário profIniLemEmail_ também deve usar { silencioso: true }
    const btnUnit = { dataset: { sigla: 'P1', id: 'lh-1' }, disabled: false, textContent: 'E-mail', setAttribute() {} };
    await ctxD.profIniLemEmail_(btnUnit);
    const chamadaUnit = chamadas[chamadas.length - 1];

    ok('D5. Atrasados tem 0 botões WhatsApp, recolhe já tratados em <details>, envia lote via #modalConfirma com { silencioso: true }, zera nAtrasados após envio e mantém profIniLemEmail_ silencioso',
      zeroWhats &&
      temDetailsNotif &&
      btnTexto2 &&
      pediuConfirma &&
      ultChamada && ultChamada.acao === 'profLembrarAtrasadosLote' &&
      ultChamada.opcoes && ultChamada.opcoes.silencioso === true &&
      resPosLote.nAtrasados === 0 &&
      htmlAtrFim.includes('Já notificados ou tratados neste ciclo (3)') &&
      chamadaUnit && chamadaUnit.acao === 'profLembrarAgora' &&
      chamadaUnit.opcoes && chamadaUnit.opcoes.silencioso === true,
      { zeroWhats, temDetailsNotif, btnTexto2, pediuConfirma, nAtrDepois: resPosLote.nAtrasados, ultChamada, chamadaUnit });

    // D6: Varredura LGPD (VAC-030 + VAC-032) sob PRT.ocultarDados === true em Atrasados (pendentes + notificados), Intervenções e Automonitoramento
    ctxD.PROF_LISTA[0].lembretes.push({ id: 'la-novo-pii', tipo: 'escala', instrumento: 'GAD-7', hora: '15:00', atrasado: '2026-12-26', email_hoje: '' });
    ctxD.PRT.ocultarDados = true;
    const htmlAtrMask = ctxD.profRenderAtrasados_(ctxD.PROF_LISTA);
    ctxD.intProfRender_();
    ctxD.autoProfRender_();
    const corpusMask = htmlAtrMask + '\n' + els.intProfConteudo.innerHTML + '\n' + els.autoProfConteudo.innerHTML;
    const vazou = ['NOME_PII_TESTE_UXA', 'homonimo.pii', 'TEXTO_LIVRE_PII_UXA', 'GAD-7', '2026-12-26', '26/12/2026', '28/12/2026', '30/12/2026']
      .filter(s => corpusMask.includes(s));
    ctxD.PRT.ocultarDados = false;
    ok('D6. VAC-030 + VAC-032: sob PRT.ocultarDados === true, Atrasados, Intervenções e Automonitoramento têm 0 vazamentos de PII, códigos de escala ou datas clínicas em texto e data-*',
      vazou.length === 0, vazou);

    // D7 (Hardening /claude-review P1-4, P1-5, P2-3, P2-5): profRenderPacientes_ e Lembretes de hoje mascarados + limpeza em sairDoSistema + teto 50 itens
    ctxD.PROF_LISTA[0].data_anamnese = '18/12/2026';
    ctxD.PROF_LISTA[0].lembretes.push({ id: 'lh-esc-hoje', tipo: 'escala', instrumento: 'PHQ-9', hora: '17:30', hoje: true, respondido_hoje: false });
    ctxD.PRT.ocultarDados = true;
    ctxD.profRenderPacientes_();
    const htmlPacMask = els.profPacientesConteudo.innerHTML;
    const htmlLemHojeMask = ctxD.profRenderLembretesHoje_(ctxD.PROF_LISTA);
    const vazouPacOuHoje = ['NOME_PII_TESTE_UXA', 'homonimo.pii', '18/12/2026', '30/12/2026', 'PHQ-9', 'Moderado', '17:30', 'Editar NOME_PII', 'Excluir NOME_PII']
      .filter(s => htmlPacMask.includes(s) || htmlLemHojeMask.includes(s));
    ctxD.PRT.ocultarDados = false;

    // Teto 50 em Selecionar todos
    for (let k = 0; k < 58; k++) {
      ctxD.PROF_LISTA[0].lembretes.push({ id: 'la-teto-' + k, tipo: 'auto', hora: '10:00', atrasado: '2026-12-20', email_hoje: '' });
    }
    ctxD.profRenderInicio_();
    ctxD.profAtrAlternarTodos_(true);
    const qtdSelTeto = ctxD.profAtrItensSelecionados_().length;

    const srcSair = extrairFuncaoIndex('sairDoSistema');
    ok('D7. Hardening P1-4/P1-5/P2-3/P2-5: tela Pacientes e Lembretes de hoje 100% mascarados sob PRT.ocultarDados, teto de 50 itens em Selecionar todos e limpeza de intProfConteudo/autoProfConteudo no logout',
      vazouPacOuHoje.length === 0 &&
      htmlPacMask.includes('****') &&
      !htmlPacMask.includes('prof-pac-avatar') &&
      qtdSelTeto === 50 &&
      srcSair.includes("'intProfConteudo'") &&
      srcSair.includes("'autoProfConteudo'"),
      { vazouPacOuHoje, qtdSelTeto });
  });

  console.log('\n' + passo + ' verificações · ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})();
