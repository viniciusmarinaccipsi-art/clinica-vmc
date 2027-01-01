/* Pacote 21.24.0 (@169 · 219a edicao — Simetria Geometrica #profHubModulos 48px 5/5 Expansiveis + #ageModal 44px/224px,
   Conferir Agenda da Semana + Correcao calRenderSemanaClinica_ com Google Calendar & Horas Passadas,
   Lembretes de Hoje por Excecao + Consolidacao Multi-Recurso enviarLembretes_/profLembrarAgora & Agregacao Zero-N+1 na Controle):
   Uso: node scripts/testes/backend_21_24_0_hub_semana_lembretes_geom.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ_REPO = path.join(__dirname, '..', '..');
const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
// 2027-01-01 = sexta-feira (14:00 BRT)
let AGORA = new Real(2027, 0, 1, 14, 0, 0).getTime();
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
  try { await fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (excecao) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca nao encontrada em backend_18_10a.js');
console.error = () => {};
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, linhaDe, abaPac, cab, ctrl, planilhaDe, sProf, hashProf, escala, registro, semMemo, salvarEscala, salvarAutomonitoramento, EMAILS, PROPS })');

const CACHE = new Map();
const cacheObj = {
  get: k => (CACHE.has(k) ? CACHE.get(k) : null),
  getAll: ks => { const r = {}; (ks || []).forEach(k => { if (CACHE.has(k)) r[k] = CACHE.get(k); }); return r; },
  put: (k, v) => { CACHE.set(k, String(v)); },
  putAll: o => { Object.keys(o || {}).forEach(k => { CACHE.set(k, String(o[k])); }); },
  remove: k => { CACHE.delete(k); },
  removeAll: ks => { (ks || []).forEach(k => { CACHE.delete(k); }); }
};
global.CacheService = { getScriptCache: () => cacheObj };
global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.Utilities.base64Decode = s => Array.from(Buffer.from(String(s), 'base64')).map(x => (x > 127 ? x - 256 : x));
global.Utilities.sleep = () => {};
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
global.ScriptApp.getOAuthToken = () => 'tok-script-21240';

const srcCodigo = fs.readFileSync(path.join(RAIZ_REPO, 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(RAIZ_REPO, 'index-dev.html'), 'utf8');
const linhasHtml = html.split(/\r?\n/);

function extrairFuncaoIndex(nome) {
  const rx = new RegExp('(?:async\\s+)?function\\s+' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = rx.exec(html);
  if (!m) throw new Error('Funcao nao encontrada em index-dev.html: ' + nome);
  let p = html.indexOf('(', m.index);
  let par = 0;
  for (; p < html.length; p++) {
    if (html[p] === '(') par++;
    else if (html[p] === ')') { par--; if (par === 0) break; }
  }
  let i = html.indexOf('{', p);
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
  throw new Error('Fechamento nao encontrado para: ' + nome);
}

function uuid() { return crypto.randomUUID(); }
function tokProf() { return h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf); }
function profPost(acao, extra) { return h.post(Object.assign({ acao, token: tokProf() }, extra || {})); }

(async () => {
  console.log('=== Pacote 21.24.0 — Simetria #profHubModulos 48px + #ageModal 44px, Agenda da Semana, Lembretes de Hoje IM1 & Agregacao Zero-N+1 ===');

  // ---- BLOCO A: Paridade de versao, invariantes de acoes/abas e higiene P2-02 ----
  await tentaAsync('A. Paridade 21.24.0, invariantes e higiene P2-02', async () => {
    const rPing = h.post({ acao: 'ping' });
    const linha2 = (linhasHtml[1] || '').trim();
    const fnDoPost = srcCodigo.slice(srcCodigo.indexOf('function doPost('), srcCodigo.indexOf('function _processarAcao_(') > 0 ? srcCodigo.indexOf('function _processarAcao_(') : undefined);
    const acoesDoPost = (fnDoPost.match(/case\s+'[A-Za-z0-9_]+'\s*:/g) || []).length;
    const abasPrt = S('_loteProntuario_()');
    const srcLerGuia = extrairFuncaoIndex('intProfLerGuia_');
    const vp = String((rPing && rPing.versao_pacote) || '');

    ok('A1. VERSAO_PACOTE >= 21.24.0 no ping, linha 2 de index-dev.html pareada, 153 acoes no doPost e 12 abas em _loteProntuario_()',
      rPing && rPing.ok === true &&
      /^21\.(2[4-9]|[3-9]\d)\./.test(vp) &&
      new RegExp('Pacote ' + vp.replace(/\./g, '\\.') + ' \\(\\d{2}/\\d{2}/\\d{4}\\) -->$').test(linha2) &&
      acoesDoPost === 153 &&
      Array.isArray(abasPrt) && abasPrt.length === 12,
      { ping: rPing, linha2Tail: linha2.slice(-90), acoesDoPost, abasLen: abasPrt && abasPrt.length });

    ok('A2. Higiene residual P2-02 (21.23.0): intProfLerGuia_ reinicializa INT_PROF_MODAL com idEnvio: "" e chaveEnvio: ""',
      /idEnvio:\s*''/.test(srcLerGuia) && /chaveEnvio:\s*''/.test(srcLerGuia),
      { srcLerGuia: srcLerGuia.slice(0, 260) });
  });

  // ---- BLOCO B: Consolidacao multi-recurso em enviarLembretes_ e profLembrarAgora (dados.enviar_ids) ----
  await tentaAsync('B. Consolidacao multi-recurso em enviarLembretes_ e profLembrarAgora', async () => {
    AGORA = new Real(2027, 0, 1, 10, 0, 0).getTime();
    S('_memoZerar_()');
    const sigHis = h.novoPaciente('Helena Isabel Souza', 'helena.his@exemplo.test');
    const linhaHis = h.linhaDe(h.abaPac, 'sigla', sigHis);
    const colEmail = h.cab(h.abaPac).indexOf('email') + 1;
    h.abaPac.getRange(linhaHis, colEmail).setValue("'helena.his@exemplo.test");
    // Limpa escalas_liberadas inicial para provar que o gatilho consolidador libera todas as 3 escalas
    const cabPac = S('_garantirColunas_')(h.abaPac, ['escalas_liberadas']);
    const colEscLib = cabPac.indexOf('escalas_liberadas') + 1;
    h.abaPac.getRange(linhaHis, colEscLib).setValue('');
    S('_memoZerar_()');

    const idBdi = uuid(), idBai = uuid(), idBhs = uuid(), idAuto = uuid(), idOutro = uuid();
    const textoCru = '=SOMA(1;2) & <b>respirar</b> "calma"';
    const rSal = profPost('profSalvarLembrete', {
      siglaPaciente: sigHis,
      dados: {
        recorrencia: 'recorrente',
        periodicidade: 'diaria',
        data_inicio: '2027-01-01',
        hora: '12:00',
        itens: [
          { id: idBdi, tipo: 'escala', instrumento: 'BDI-II' },
          { id: idBai, tipo: 'escala', instrumento: 'BAI' },
          { id: idBhs, tipo: 'escala', instrumento: 'BHS' },
          { id: idAuto, tipo: 'auto' },
          { id: idOutro, tipo: 'outro', texto: textoCru }
        ]
      }
    });
    // Pre-popula 1 escala ja liberada ('phq9') antes da falha para provar que o rollback atomico restaura 'phq9' (sem deixar bdi2/bai/bhs abertas!)
    h.abaPac.getRange(linhaHis, colEscLib).setValue("'phq9");
    S('_memoZerar_()');

    delete h.PROPS['lembretes:2027-01-01'];
    h.EMAILS.length = 0;

    // 1) Falha atomica simulada em _enviarEmail_: cota estornada, ultimo_email_em desfeito nas 5 linhas E escalas_liberadas restaurada para 'phq9'!
    const mailOriginal = global.MailApp;
    global.MailApp = { sendEmail: () => { throw new Error('falha smtp temporaria'); } };
    const rFalha = S('enviarLembretes_')(new DataFixa(2027, 0, 1, 12, 5, 0));
    global.MailApp = mailOriginal;

    const abaLem = h.ctrl.getSheetByName('Lembretes');
    const lerUltimoEmail = idAlvo => {
      const idxUlt = h.cab(abaLem).indexOf('ultimo_email_em') + 1;
      const ln = h.linhaDe(abaLem, 'id', idAlvo);
      return ln > 0 ? String(abaLem.getRange(ln, idxUlt).getDisplayValues()[0][0]).trim() : 'NAO_ACHOU';
    };
    const escAposFalhaGatilho = String(h.abaPac.getRange(linhaHis, colEscLib).getValue() || '').replace(/^'/, '').trim();
    const ids5 = [idBdi, idBai, idBhs, idAuto, idOutro];
    const rollbackLimpo = ids5.every(id => lerUltimoEmail(id) === '') &&
      Number(h.PROPS['lembretes:2027-01-01'] || '0') === 0 &&
      escAposFalhaGatilho === 'phq9';

    ok('B1. Falha de SMTP em grupo consolidado (5 recursos as 12:00): estorna a 1 unidade de cota, reverte ultimo_email_em nas 5 linhas e restaura escalas_liberadas ("phq9") atomicamente',
      rFalha.ok === true && rFalha.falhas >= 1 && rFalha.enviados === 0 && rollbackLimpo,
      { rFalha, cota: h.PROPS['lembretes:2027-01-01'], marcas: ids5.map(lerUltimoEmail), escAposFalhaGatilho });

    // 2) Disparo consolidado bem-sucedido as 12:10
    h.EMAILS.length = 0;
    const rOk = S('enviarLembretes_')(new DataFixa(2027, 0, 1, 12, 10, 0));
    const emailsHis = h.EMAILS.filter(m => m.to === 'helena.his@exemplo.test');
    const msgHis = emailsHis[0] || {};
    const cotaUsada = Number(h.PROPS['lembretes:2027-01-01'] || '0');
    const todasMarcadas = ids5.every(id => lerUltimoEmail(id) === '2027-01-01 12:10');
    const escLibDepois = String(h.abaPac.getRange(linhaHis, colEscLib).getValue() || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    const rRepetido = S('enviarLembretes_')(new DataFixa(2027, 0, 1, 12, 15, 0));

    ok('B2. enviarLembretes_ consolida 5 recursos do mesmo horario em 1 unico e-mail, 1 unidade de cota, 5 marcas ultimo_email_em, 3 escalas liberadas, assunto neutro LGPD e HTML escapado',
      rSal.ok === true &&
      rOk.ok === true &&
      emailsHis.length === 1 &&
      cotaUsada === 1 &&
      todasMarcadas &&
      ['bdi2', 'bai', 'bhs'].every(cod => escLibDepois.includes(cod)) &&
      msgHis.subject === 'Seus combinados de hoje no COGNIATIVO' &&
      !/BDI|BAI|BHS|SOMA|Helena/i.test(msgHis.subject) &&
      msgHis.body.includes('Olá, Helena.') &&
      msgHis.body.includes('• Escala BDI-II') &&
      msgHis.body.includes('• Escala BAI') &&
      msgHis.body.includes('• Escala BHS') &&
      !/Inventário de Depressão|Beck/i.test(msgHis.body) &&
      msgHis.body.includes('• Automonitoramento') &&
      msgHis.body.includes('• Combinado: ' + textoCru) &&
      msgHis.htmlBody.includes('&amp; &lt;b&gt;respirar&lt;/b&gt; &quot;calma&quot;') &&
      !msgHis.htmlBody.includes('<b>respirar</b>') &&
      rRepetido.enviados === 0 &&
      h.EMAILS.filter(m => m.to === 'helena.his@exemplo.test').length === 1,
      { emailsLen: emailsHis.length, cotaUsada, todasMarcadas, escLibDepois, subject: msgHis.subject });

    // 3) profLembrarAgora com dados.enviar_ids (sob demanda consolidado + recusas adversariais)
    AGORA = new Real(2027, 0, 2, 13, 30, 0).getTime();
    S('_memoZerar_()');
    h.EMAILS.length = 0;
    delete h.PROPS['lembretes:2027-01-02'];
    h.abaPac.getRange(linhaHis, colEscLib).setValue('');
    S('_memoZerar_()');

    const sigOutroPac = h.novoPaciente('Outro Paciente Isolado', 'outro.pac@exemplo.test');
    const idAlheio = uuid();
    profPost('profSalvarLembrete', {
      siglaPaciente: sigOutroPac,
      dados: { id: idAlheio, tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2027-01-01', hora: '09:00' }
    });

    const recVazio = profPost('profLembrarAgora', { siglaPaciente: sigHis, dados: { enviar_ids: [] } });
    const rec16 = profPost('profLembrarAgora', { siglaPaciente: sigHis, dados: { enviar_ids: Array.from({ length: 16 }, (_, k) => 'id-' + k) } });
    const recAlheio = profPost('profLembrarAgora', { siglaPaciente: sigHis, dados: { enviar_ids: [idBdi, idAlheio] } });

    // Falha SMTP em _lembreteEnviarAgoraLote_: reverte ultimo_email_em, estorna cota e restaura escalas_liberadas anterior ('gad7')
    h.abaPac.getRange(linhaHis, colEscLib).setValue("'gad7");
    S('_memoZerar_()');
    global.MailApp = { sendEmail: () => { throw new Error('falha smtp lote manual'); } };
    const rFalhaLote = profPost('profLembrarAgora', {
      siglaPaciente: sigHis,
      dados: { enviar_ids: [idBdi, idBai, idBhs, idAuto] }
    });
    global.MailApp = mailOriginal;
    const escAposFalhaLote = String(h.abaPac.getRange(linhaHis, colEscLib).getValue() || '').replace(/^'/, '').trim();
    const marcasAposFalhaLote = [idBdi, idBai, idBhs, idAuto].every(id => lerUltimoEmail(id) === '2027-01-01 12:10');
    const cotaAposFalhaLote = Number(h.PROPS['lembretes:2027-01-02'] || '0');

    const rSobDemanda = profPost('profLembrarAgora', {
      siglaPaciente: sigHis,
      dados: { enviar_ids: [idBdi, idBai, idBhs, idAuto] }
    });
    const emailsDia2 = h.EMAILS.filter(m => m.to === 'helena.his@exemplo.test');
    const cotaDia2 = Number(h.PROPS['lembretes:2027-01-02'] || '0');
    const marcados4 = [idBdi, idBai, idBhs, idAuto].every(id => lerUltimoEmail(id) === '2027-01-02 13:30');
    const naoMarcado5 = lerUltimoEmail(idOutro) === '2027-01-01 12:10';

    // P1-5: Idempotencia ja_enviado_hoje — segunda chamada com os mesmos enviar_ids no mesmo dia NAO envia 2o e-mail nem consome cota
    const rDuplicadoHoje = profPost('profLembrarAgora', {
      siglaPaciente: sigHis,
      dados: { enviar_ids: [idBdi, idBai, idBhs, idAuto] }
    });
    const emailsAposDup = h.EMAILS.filter(m => m.to === 'helena.his@exemplo.test').length;
    const cotaAposDup = Number(h.PROPS['lembretes:2027-01-02'] || '0');

    ok('B3. profLembrarAgora com enviar_ids valida titularidade/limites, faz rollback atomico completo (incluindo escalas_liberadas) em falha SMTP e envia 1 unico e-mail consolidado quando ok',
      recVazio.ok === false &&
      rec16.ok === false &&
      recAlheio.ok === false && recAlheio.erro === 'Lembrete não encontrado.' &&
      rFalhaLote.ok === true && rFalhaLote.email_enviado === false && rFalhaLote.motivo === 'falha' &&
      escAposFalhaLote === 'gad7' && marcasAposFalhaLote && cotaAposFalhaLote === 0 &&
      rSobDemanda.ok === true &&
      rSobDemanda.email_enviado === true &&
      rSobDemanda.enviados_count === 4 &&
      emailsDia2.length === 1 &&
      emailsDia2[0].subject === 'Seus combinados de hoje no COGNIATIVO' &&
      cotaDia2 === 1 &&
      marcados4 &&
      naoMarcado5,
      { recVazio, rec16, recAlheio, rFalhaLote, escAposFalhaLote, rSobDemanda, cotaDia2, marcados4, naoMarcado5 });

    ok('B4. P1-5: _lembreteEnviarAgoraLote_ protege contra e-mail duplicado no mesmo dia (motivo="ja_enviado_hoje", enviados_count=0, 0 e-mail extra e 0 cota extra)',
      rDuplicadoHoje.ok === true &&
      rDuplicadoHoje.email_enviado === false &&
      rDuplicadoHoje.motivo === 'ja_enviado_hoje' &&
      rDuplicadoHoje.enviados_count === 0 &&
      emailsAposDup === 1 &&
      cotaAposDup === 1,
      { rDuplicadoHoje, emailsAposDup, cotaAposDup });
  });

  // ---- BLOCO C: Agregacao Zero-N+1 na Controle em listarPacientesDoProfissional (enxuta e !enxuta) ----
  await tentaAsync('C. Agregacao Zero-N+1 em listarPacientesDoProfissional', async () => {
    AGORA = new Real(2027, 0, 1, 14, 0, 0).getTime();
    S('_memoZerar_()');

    const sigC1 = h.novoPaciente('Camila Agregacao Completa', 'camila.c1@exemplo.test');
    const sigC2 = h.novoPaciente('Bruno Sem Plano', 'bruno.c2@exemplo.test');

    // Grava telefone e escalas_liberadas em C1 (C2 fica sem telefone e sem lembretes -> I3!)
    const lnC1 = h.linhaDe(h.abaPac, 'sigla', sigC1);
    const cabP = S('_garantirColunas_')(h.abaPac, ['telefone', 'escalas_liberadas']);
    h.abaPac.getRange(lnC1, cabP.indexOf('telefone') + 1).setValue("'11988887777");
    h.abaPac.getRange(lnC1, cabP.indexOf('escalas_liberadas') + 1).setValue("'phq9,gad7");
    // Garante ind_atualizado_em preenchido em todos os pacientes da Controle para provar 0 aberturas de planilhas individuais
    const colIndAt = cabP.indexOf('ind_atualizado_em') + 1;
    for (let r = 2; r <= h.abaPac.getLastRow(); r++) {
      const cur = String(h.abaPac.getRange(r, colIndAt).getValue() || '').trim();
      if (!cur) h.abaPac.getRange(r, colIndAt).setValue("'2027-01-01 10:00:00");
    }
    S('_memoZerar_()');

    // Sessoes de C1:
    // 1) Realizada antiga (2026-11-10 09:00) COM evolucao ativa (substituindo v1) e COM notas
    // 2) Realizada recente (2026-12-20 10:00) SEM evolucao e COM notas -> ind_evo_pendentes === 1!
    // 3) Sessao apagada por engano (2026-10-01) -> DEVE SER IGNORADA (_ageSemRegistro_)!
    // 4) Sessao agendada passada (2027-01-01 09:00 < 14:00) -> NAO entra em ind_proxima_sessao!
    // 5) Proxima sessao futura mais proxima (2027-01-05 15:00, online, confirmada) + outra futura depois (2027-01-12 15:00)
    const idSes1 = 'ses-c1-1', idSes2 = 'ses-c1-2', idSesEng = 'ses-c1-eng', idSesPass = 'ses-c1-pass', idSesProx1 = 'ses-c1-prox1', idSesProx2 = 'ses-c1-prox2';
    const abaSes = S('_ageAba_')(h.ctrl, S('ABA_SESSOES'), S('COLUNAS_SESSOES'), true);
    const colSes = S('COLUNAS_SESSOES');
    S('_ageGravar_')(abaSes, colSes, 0, { id: idSes1, sigla: sigC1, data: '2026-11-10', hora_inicio: '09:00', duracao_min: '50', modalidade: 'presencial', estado: 'realizada' });
    S('_ageGravar_')(abaSes, colSes, 0, { id: idSes2, sigla: sigC1, data: '2026-12-20', hora_inicio: '10:00', duracao_min: '50', modalidade: 'online', estado: 'realizada' });
    S('_ageGravar_')(abaSes, colSes, 0, { id: idSesEng, sigla: sigC1, data: '2026-10-01', hora_inicio: '08:00', duracao_min: '50', modalidade: 'presencial', estado: 'realizada', cancelada_por: 'engano' });
    S('_ageGravar_')(abaSes, colSes, 0, { id: idSesPass, sigla: sigC1, data: '2027-01-01', hora_inicio: '09:00', duracao_min: '50', modalidade: 'online', estado: 'agendada' });
    S('_ageGravar_')(abaSes, colSes, 0, { id: idSesProx2, sigla: sigC1, data: '2027-01-12', hora_inicio: '15:00', duracao_min: '50', modalidade: 'presencial', estado: 'agendada', confirmada_em: '' });
    S('_ageGravar_')(abaSes, colSes, 0, { id: idSesProx1, sigla: sigC1, data: '2027-01-05', hora_inicio: '15:00', duracao_min: '55', modalidade: 'online', estado: 'agendada', confirmada_em: '2027-01-01 11:00' });

    // Evolucao ativa para idSes1 (v1 substituida por v2)
    const abaEvo = S('_ageAba_')(h.ctrl, S('ABA_EVOLUCOES'), S('COLUNAS_EVOLUCOES'), true);
    S('_ageGravar_')(abaEvo, S('COLUNAS_EVOLUCOES'), 0, { id: 'ev-v1', sigla: sigC1, sessao_id: idSes1, substitui: '', evolucao: 'Rascunho 1', salvo_em: '2026-11-10 10:00', salvo_por: 'profissional' });
    S('_ageGravar_')(abaEvo, S('COLUNAS_EVOLUCOES'), 0, { id: 'ev-v2', sigla: sigC1, sessao_id: idSes1, substitui: 'ev-v1', evolucao: 'Versao final CFP', salvo_em: '2026-11-10 10:15', salvo_por: 'profissional' });

    // Notas ativas para idSes1 e idSes2
    const abaNot = S('_ageAba_')(h.ctrl, S('ABA_NOTAS_SESSAO'), S('COLUNAS_NOTAS_SESSAO'), true);
    S('_ageGravar_')(abaNot, S('COLUNAS_NOTAS_SESSAO'), 0, { id: 'nt-1', sigla: sigC1, sessao_id: idSes1, substitui: '', modelo: 'TCC', blocos: '[{"k":"b1","t":"Tema","h":"Nota 1"}]', salvo_em: '2026-11-10 10:05', salvo_por: 'profissional' });
    S('_ageGravar_')(abaNot, S('COLUNAS_NOTAS_SESSAO'), 0, { id: 'nt-2', sigla: sigC1, sessao_id: idSes2, substitui: '', modelo: 'TCC', blocos: '[{"k":"b1","t":"Tema","h":"Nota 2"}]', salvo_em: '2026-12-20 11:05', salvo_por: 'profissional' });

    // Lembretes ativos de C1 (auto + 2 escalas + metas + quadros = 5 ativos) + 1 encerrado (NAO conta!)
    // Como metas e quadros exigem plano/quadro aberto na validacao de UI, gravamos direto na aba Lembretes para testar o agregador puro
    const abaLem = S('_lembretesAba_')(h.ctrl, true);
    S('_lembreteGravar_')(abaLem, 0, { id: uuid(), sigla: sigC1, tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-12-01', hora: '20:00', ativo: 'Sim' });
    S('_lembreteGravar_')(abaLem, 0, { id: uuid(), sigla: sigC1, tipo: 'escala', instrumento: 'PHQ-9', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-01', hora: '10:00', ativo: 'Sim' });
    S('_lembreteGravar_')(abaLem, 0, { id: uuid(), sigla: sigC1, tipo: 'escala', instrumento: 'GAD-7', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-01', hora: '10:00', ativo: 'Sim' });
    S('_lembreteGravar_')(abaLem, 0, { id: uuid(), sigla: sigC1, tipo: 'metas', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-01', hora: '18:00', ativo: 'Sim' });
    S('_lembreteGravar_')(abaLem, 0, { id: uuid(), sigla: sigC1, tipo: 'quadros', recorrencia: 'recorrente', periodicidade: 'semanal', data_inicio: '2026-12-01', hora: '19:00', ativo: 'Sim' });
    S('_lembreteGravar_')(abaLem, 0, { id: uuid(), sigla: sigC1, tipo: 'auto', recorrencia: 'recorrente', periodicidade: 'diaria', data_inicio: '2026-11-01', hora: '08:00', ativo: 'Nao', encerrado_em: '2026-11-15 10:00' });

    S('_memoZerar_()');
    // Espiona SpreadsheetApp.openById para provar 0 aberturas de planilhas individuais de pacientes!
    const idsIndividuais = new Set();
    for (let r = 2; r <= h.abaPac.getLastRow(); r++) {
      const idxLnk = h.cab(h.abaPac).indexOf('link_planilha_individual') + 1;
      const url = String(h.abaPac.getRange(r, idxLnk).getValue() || '');
      const idInd = S('extrairIdDaUrl')(url);
      if (idInd) idsIndividuais.add(idInd);
    }
    let aberturasIndividuais = 0;
    const openOrig = global.SpreadsheetApp.openById;
    global.SpreadsheetApp.openById = function (id) {
      if (idsIndividuais.has(String(id))) aberturasIndividuais++;
      return openOrig.apply(this, arguments);
    };

    let rEnxuta, rCheia;
    try {
      rEnxuta = profPost('profListarPacientes', { enxuta: true });
      S('_memoZerar_()');
      rCheia = profPost('profListarPacientes', { enxuta: false });
    } finally {
      global.SpreadsheetApp.openById = openOrig;
    }

    const p1Enx = (rEnxuta.pacientes || []).find(p => p.sigla === sigC1);
    const p1Che = (rCheia.pacientes || []).find(p => p.sigla === sigC1);
    const p2Che = (rCheia.pacientes || []).find(p => p.sigla === sigC2);

    ok('C1. listarPacientesDoProfissional executa 0 aberturas de planilhas individuais (Zero-N+1) e devolve os 7 novos campos identicos em enxuta e !enxuta',
      aberturasIndividuais === 0 &&
      !!p1Enx && !!p1Che &&
      p1Enx.ind_sessoes_realizadas === 2 &&
      p1Enx.ind_primeira_sessao_data === '2026-11-10' &&
      p1Enx.ind_ultima_sessao_data === '2026-12-20' &&
      p1Enx.ind_evo_pendentes === 1 &&
      JSON.stringify(p1Enx.ind_ultima_sessao) === JSON.stringify({
        id: idSes2, data: '2026-12-20', hora: '10:00', modalidade: 'online', tem_evo: false, tem_notas: true
      }) &&
      JSON.stringify(p1Enx.ind_proxima_sessao) === JSON.stringify({
        id: idSesProx1, data: '2027-01-05', hora: '15:00', duracao_min: 55, modalidade: 'online', confirmada: true
      }) &&
      JSON.stringify(p1Enx.escalas_liberadas) === JSON.stringify(['phq9', 'gad7']) &&
      JSON.stringify(p1Enx.ind_lembretes_ativos) === JSON.stringify({
        total: 5, auto: true, escalas: 2, metas: true, quadros: true
      }) &&
      p1Enx.tem_telefone === true &&
      JSON.stringify(p1Enx.ind_proxima_sessao) === JSON.stringify(p1Che.ind_proxima_sessao) &&
      JSON.stringify(p1Enx.ind_ultima_sessao) === JSON.stringify(p1Che.ind_ultima_sessao) &&
      JSON.stringify(p1Enx.ind_lembretes_ativos) === JSON.stringify(p1Che.ind_lembretes_ativos),
      { aberturasIndividuais, p1Enx });

    ok('C2. Paciente sem plano (C2) preserva contrato I3 (telefone === undefined && tem_email === undefined), tem_telefone === false e ind_lembretes_ativos zerado',
      !!p2Che &&
      p2Che.tem_telefone === false &&
      p2Che.telefone === undefined &&
      p2Che.tem_email === undefined &&
      p2Che.ind_primeira_sessao_data === '' &&
      p2Che.ind_proxima_sessao === null &&
      p2Che.ind_ultima_sessao === null &&
      p2Che.ind_evo_pendentes === 0 &&
      JSON.stringify(p2Che.ind_lembretes_ativos) === JSON.stringify({
        total: 0, auto: false, escalas: 0, metas: false, quadros: false
      }),
      { p2Che });

    // C3 (P2-7): Prova que sob Values.batchGet (_loteCom_), ABA_LEMBRETES faz ZERO chamadas a getDataRange()/getDisplayValues() tanto em enxuta quanto em !enxuta!
    const abaLemRef = h.ctrl.getSheetByName('Lembretes');
    const getDataRangeOrig = abaLemRef.getDataRange.bind(abaLemRef);
    const sheetsOrig = global.Sheets;
    const flushOrig = global.SpreadsheetApp.flush;
    global.SpreadsheetApp.flush = flushOrig || (() => {});
    let leiturasDiretasLem = 0;
    let chamadasBatchGet = 0;
    global.Sheets = {
      Spreadsheets: {
        Values: {
          batchGet: (idPlan, op) => {
            chamadasBatchGet++;
            const pl = h.ctrl;
            const vr = (op.ranges || []).map(faixa => {
              const nomeAba = String(faixa).replace(/^'|'$/g, '').replace(/''/g, "'");
              const ab = pl.getSheetByName(nomeAba);
              if (!ab) return { values: [] };
              const vals = ab === abaLemRef
                ? getDataRangeOrig().getDisplayValues()
                : ab.getDataRange().getDisplayValues();
              return { values: vals };
            });
            return { valueRanges: vr };
          }
        }
      }
    };
    abaLemRef.getDataRange = () => {
      leiturasDiretasLem++;
      return getDataRangeOrig();
    };
    try {
      S('_memoZerar_()');
      const rBatchEnx = profPost('profListarPacientes', { enxuta: true });
      S('_memoZerar_()');
      const rBatchChe = profPost('profListarPacientes', { enxuta: false });
      const pBatch = (rBatchChe.pacientes || []).find(p => p.sigla === sigC1);
      ok('C3. P2-7: listarPacientesDoProfissional consome ABA_LEMBRETES 100% via Values.batchGet (_loteCom_ + _ageLer_) com 0 chamadas redundantes a getDisplayValues()',
        chamadasBatchGet >= 2 &&
        leiturasDiretasLem === 0 &&
        rBatchEnx.ok === true &&
        rBatchChe.ok === true &&
        !!pBatch && pBatch.ind_lembretes_ativos.total === 5,
        { chamadasBatchGet, leiturasDiretasLem });
    } finally {
      abaLemRef.getDataRange = getDataRangeOrig;
      global.Sheets = sheetsOrig;
      global.SpreadsheetApp.flush = flushOrig;
    }
  });

  // ---- BLOCO D: Frontend Hub 5/5, ageResumoSemana_ (5 descontos), Lembretes de Hoje IM1 + LGPD + Geometria CSS ----
  await tentaAsync('D. Frontend Hub 5/5, ageResumoSemana_, Lembretes de Hoje IM1 e Geometria CSS', async () => {
    let horaMock = 10, minMock = 0;
    class DataLocalFixa extends Real {
      constructor(...a) {
        if (a.length === 0) super(2027, 0, 1, horaMock, minMock, 0);
        else super(...a);
      }
      getHours() { return this.__fixa ? horaMock : super.getHours(); }
      getMinutes() { return this.__fixa ? minMock : super.getMinutes(); }
    }
    function criarDataLocalMock() {
      const mkIsoBrt = () => '2027-01-01T' + String(horaMock).padStart(2, '0') + ':' + String(minMock).padStart(2, '0') + ':00-03:00';
      function D(...a) {
        if (a.length === 0) {
          const inst = new Real(mkIsoBrt());
          Object.defineProperty(inst, 'getHours', { value: () => horaMock });
          Object.defineProperty(inst, 'getMinutes', { value: () => minMock });
          return inst;
        }
        return new Real(...a);
      }
      D.now = () => new Real(mkIsoBrt()).getTime();
      D.UTC = Real.UTC.bind(Real);
      D.parse = Real.parse.bind(Real);
      D.prototype = Real.prototype;
      return D;
    }

    const els = {};
    const criarEl = id => ({
      id,
      innerHTML: '',
      textContent: '',
      hidden: false,
      dataset: {},
      style: {},
      attrs: {},
      classes: new Set(),
      classList: {
        add(c) { els[id].classes.add(c); },
        remove(c) { els[id].classes.delete(c); },
        toggle(c, f) {
          if (f === undefined) {
            if (els[id].classes.has(c)) { els[id].classes.delete(c); return false; }
            els[id].classes.add(c); return true;
          }
          if (f) els[id].classes.add(c); else els[id].classes.delete(c);
          return !!f;
        },
        contains(c) { return els[id].classes.has(c); }
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      focus() {}
    });
    [
      'profHubModulos', 'profHubBtnAgenda', 'profHubBtnPacientes', 'profHubBtnRegistros', 'profHubBtnRecursos', 'profHubBtnFinanceiro',
      'profHubSubitens', 'profSemanaModal', 'profSemanaCorpo', 'profSemanaAcoes', 'profSemSwDados', 'calSemanaClinicaBox'
    ].forEach(id => { els[id] = criarEl(id); });

    const chamadasFront = [];
    let copiadoTexto = '';
    const ctxF = {
      Math, Number, String, Array, Object, JSON, RegExp, Boolean, parseInt, isNaN,
      Date: criarDataLocalMock(),
      navigator: { clipboard: { writeText: async t => { copiadoTexto = t; } } },
      document: {
        getElementById: id => els[id] || null,
        querySelector: () => null,
        querySelectorAll: () => []
      },
      VMC_GERACAO_SESSAO: 1,
      VMC_ICO_MAIL: '<svg></svg>',
      PROF_SESSAO: { sigla: 'VMC', nome_completo: 'Vinícius Marinacci Cardim' },
      PROF_GRADE_MEM: { ok: true },
      PROF_HUB_ABERTO: '',
      PROF_ATUALIZACOES_DIAS: 7,
      PROF_CAIXA_VISTOS: Object.create(null),
      PROF_CAIXA_VISTOS_LOCAL: {},
      PROF_EVENTOS_VISTOS_ATE: '',
      PROF_LEM_INI: { sigla: '', id: '', hora: '', texto: '' },
      PROF_LEM_INI_EM_VOO: Object.create(null),
      PROF_SEMANA_STATE: { segIso: '', selecionados: Object.create(null), sessoesIdx: [], slotsTodos: [], carregandoChave: '', carregandoGrade: false, erroChave: '', erroTexto: '', msgCopia: '' },
      PROF_SEMANA_MEM: { periodos: Object.create(null), seqMutacao: 0 },
      AGE_SWR_MEM: { periodos: {}, ordem: [], timerPre: null, vooGrade: null, vooAgenda: null },
      calVisao: 'semana',
      PRT: { ocultarDados: false },
      FIN: { inicio: null },
      CAL_FILTRO: {},
      CAL_SESSOES: [],
      calDataRef: new Real(2027, 0, 1, 12, 0, 0),
      // Sexta (dow = 5): 09:00..16:00 (7 slots de 60 min: 09, 10, 11, 12, 13, 14, 15)
      CAL_GRADE_JANELAS: {
        5: [{ inicio: '09:00', fim: '16:00', modalidade: 'online' }]
      },
      AGE: {
        seqMutacao: 0,
        agenda: {
          de: '2026-12-28',
          ate: '2027-01-10',
          config: { duracao_slot_min: 60, agenda_ocupado: 'Sim' },
          sessoes: [
            { id: 's-ativa-11', sigla: 'P1', nome: 'Marina Paciente Real', data: '2027-01-01', hora: '11:00', duracao_min: 60, modalidade: 'online', estado: 'agendada', confirmada: true },
            { id: 's-canc-15', sigla: 'P1', nome: 'Marina Paciente Real', data: '2027-01-01', hora: '15:00', duracao_min: 60, modalidade: 'online', estado: 'cancelada' }
          ],
          pedidos: [
            { id: 'ped-12', sigla: 'P2', data: '2027-01-01', hora: '12:00', estado: 'pendente' }
          ],
          bloqueios: [
            { id: 'blq-13', data_inicio: '2027-01-01', data_fim: '2027-01-01', hora_inicio: '13:00', hora_fim: '14:00', dia_todo: false }
          ],
          ocupados: [
            { data: '2027-01-01', hora_inicio: '14:00', hora_fim: '15:00' }
          ]
        }
      },
      PROF_LISTA: [],
      esc: s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      prtSensivel_: () => '************************',
      profEmailOk_: () => true,
      profCaixaVistosMapa_: () => Object.create(null),
      profIdAlertaDe_: (p, a) => (p.sigla + '|' + a.instrumento),
      profChaveAtrasoDe_: (s, id, at) => (s + '|lem_atraso|' + id + '|' + at),
      profIdRecenteDe_: (p, t) => (p.sigla + '|rec|' + t),
      profDiasDesdeBR_: () => null,
      profHomonimo_: () => '',
      profIniChave_: s => String(s || '').trim().toUpperCase(),
      profLemAvisoEmail_: () => 'E-mail consolidado enviado.',
      profRenderInicio_: () => {},
      mostrarToast: () => {},
      lemHojeIso_: () => '2027-01-01',
      lemDataBR_: iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso || ''); },
      ageIso_: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
      ageMin_: hStr => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hStr || '')); return m ? (+m[1]) * 60 + (+m[2]) : NaN; },
      ageHora_: min => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'),
      ESC_ESCALAS: { 'BDI-II': { nomeCompleto: 'BDI-II' }, 'BAI': { nomeCompleto: 'BAI' }, 'BHS': { nomeCompleto: 'BHS' } },
      calAbrirTela: () => { chamadasFront.push('calAbrirTela'); },
      ageAbrirNovo_: (iso, hr) => { chamadasFront.push('ageAbrirNovo:' + iso + ':' + hr); },
      ageAbrirSessao_: id => { chamadasFront.push('ageAbrirSessao:' + id); },
      profAbrirModalCadastro: () => { chamadasFront.push('novo'); },
      profAbrirPacientes: () => { chamadasFront.push('pacientes'); },
      pacEdAbrir: sig => { chamadasFront.push('pacEdAbrir:' + sig); },
      vmcSincronizarSwitchesPrivacidade_: () => {},
      iniLerQuieto: async (acao, per) => { chamadasFront.push({ quieto: acao, per }); return { ok: true, de: per.de, ate: per.ate, sessoes: [] }; },
      chamarServidor: async (acao, payload, opcoes) => {
        chamadasFront.push({ acao, payload, opcoes });
        return { ok: true, email_enviado: true, motivo: '', enviados_count: (payload.dados.enviar_ids || []).length };
      }
    };

    const fnsF = [
      'calSegundaDaSemana_', 'profEvHtml_', 'profOrdenarEv_', 'profBlocoHtml_', 'lemOQue_',
      'profLemLinhaHtml_', 'profIniLemEmail_', 'profInboxContarResumo_', 'profRenderLembretesHoje_',
      'profHubBotaoIdDe_', 'profHubSubitensHtml_', 'profHubModulosHtml_', 'profHubSincronizarDom_',
      'profHubAlternar_', 'profHubFechar_', 'profHubIrAgenda_', 'profHubAcionarSub_',
      'profSemanaReset_', 'profHubAbrirNovaSessao_', 'profAbrirAgendaSemana_', 'profSemanaTentarNovamente_', 'profFecharAgendaSemana_',
      'profSemanaAlternarSlot_', 'profSemanaAgendarSlot_', 'profSemanaAbrirSessaoIdx_', 'profSemanaCopiarHorarios_',
      'profRenderAgendaSemana_', 'ageSwrGuardarPeriodo_', 'ageSwrBuscarPeriodo_',
      'profSemanaInvalidarMem_', 'profSemanaAgendaCobre_', 'profSemanaBuscarAgendaCoberta_',
      'ageDiaNumSem_', 'ageBloqPegaSem_', 'ageLocalAtivoSem_', 'ageLocalValeEmSem_', 'ageJanelaLocaisSem_',
      'calAplicarGradeResp_', 'ageGarantirSemanaQuieta_', 'ageResumoSemana_', 'calRenderSemanaClinica_'
    ];
    vm.createContext(ctxF);
    vm.runInContext(fnsF.map(extrairFuncaoIndex).join('\n\n'), ctxF);

    // D1: Simetria 5/5 de #profHubModulos e rotulos exatos de Agenda (3) e Pacientes (2, sem "+" duplicado)
    const hubHtml = ctxF.profHubModulosHtml_();
    const qtdCardsExp = (hubHtml.match(/class="prof-hub-card"[^>]*aria-expanded=/g) || []).length;
    const qtdChevs = (hubHtml.match(/prof-hub-chev/g) || []).length;
    const subAg = ctxF.profHubSubitensHtml_('agenda');
    const subPa = ctxF.profHubSubitensHtml_('pacientes');

    ok('D1. #profHubModulos possui 5/5 cards expansiveis com chevron e aria-expanded; Agenda abre 3 sub-cards e Pacientes abre "Cadastrar novo paciente" (sem + duplicado) e "Meus Pacientes"',
      qtdCardsExp === 5 &&
      qtdChevs === 5 &&
      (subAg.match(/class="prof-hub-subcard"/g) || []).length === 3 &&
      subAg.includes('Ir para agenda') &&
      subAg.includes('Agendar nova sessão') &&
      subAg.includes('Conferir agenda da semana') &&
      (subPa.match(/class="prof-hub-subcard"/g) || []).length === 2 &&
      subPa.includes('>Cadastrar novo paciente<') &&
      !subPa.includes('+ Cadastrar') &&
      !subPa.includes('+ Novo') &&
      subPa.includes('>Meus Pacientes<') &&
      subPa.includes('#i-users'),
      { qtdCardsExp, qtdChevs, subAg, subPa });

    // D2: ageResumoSemana_ + calRenderSemanaClinica_ descontando os 5 fatores!
    // Em 2027-01-01 as 10:00:
    // Slots da grade (09:00..15:00 = 7 slots):
    // - 09:00 (< 10:00 passado) -> descontado!
    // - 10:00 (<= 10:00 ja iniciado) -> descontado!
    // - 11:00 (sessao ativa s-ativa-11) -> descontado!
    // - 12:00 (pedido pendente ped-12) -> descontado!
    // - 13:00 (bloqueio blq-13) -> descontado!
    // - 14:00 (ocupado Google Calendar) -> descontado!
    // - 15:00 (sessao cancelada s-canc-15 nao ocupa) -> LIVRE! (1 unico slot livre: 15:00!)
    horaMock = 10; minMock = 0;
    const resSem = ctxF.ageResumoSemana_(new Real(2027, 0, 1, 10, 0, 0));
    ctxF.calRenderSemanaClinica_();
    const htmlCalSem = els.calSemanaClinicaBox.innerHTML;

    // Se desligar agenda_ocupado = 'Nao', 14:00 passa a ficar livre tambem (2 slots: 14:00 e 15:00)
    ctxF.AGE.agenda.config.agenda_ocupado = 'Nao';
    const resSemSemGcal = ctxF.ageResumoSemana_(new Real(2027, 0, 1, 10, 0, 0));
    ctxF.AGE.agenda.config.agenda_ocupado = 'Sim';

    // Modal Conferir agenda da semana: selecao, copia limpa sem emojis e blindagem LGPD 100%
    ctxF.profAbrirAgendaSemana_(new Real(2027, 0, 1, 10, 0, 0));
    ctxF.profSemanaAlternarSlot_('2027-01-01|15:00');
    await ctxF.profSemanaCopiarHorarios_(false);

    ctxF.PRT.ocultarDados = true;
    ctxF.profRenderAgendaSemana_();
    const htmlSemMask = els.profSemanaCorpo.innerHTML;
    ctxF.PRT.ocultarDados = false;

    ok('D2. ageResumoSemana_ e calRenderSemanaClinica_ descontam sessoes + pedidos reservados + bloqueios + Google Calendar + horas passadas, copiam horarios sem emojis e mascaram 100% sob LGPD',
      resSem.vagasLivres === 1 &&
      resSem.dias[4].livres.length === 1 &&
      resSem.dias[4].livres[0].hora === '15:00' &&
      htmlCalSem.includes('id="calSemKpiVagas">1<') &&
      resSemSemGcal.vagasLivres === 2 &&
      copiadoTexto.includes('Sex 01/01 às 15:00 (On-line)') &&
      !/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(copiadoTexto) &&
      !htmlSemMask.includes('Marina Paciente Real') &&
      !htmlSemMask.includes('s-ativa-11') &&
      htmlSemMask.includes('************************'),
      { vagas: resSem.vagasLivres, vagasSemGcal: resSemSemGcal.vagasLivres, copiadoTexto });

    // D2b (P1-3): Paridade 1:1 com _ageLivres_: bloqueio continuo multi-dia com hora + feriado + bloqueio por local e vigencia desde
    ctxF.CAL_GRADE_JANELAS = {
      1: [{ inicio: '10:00', fim: '15:00', modalidade: 'ambas', locais: [] }],
      2: [{ inicio: '10:00', fim: '15:00', modalidade: 'ambas', locais: [] }],
      3: [{ inicio: '10:00', fim: '15:00', modalidade: 'ambas', locais: [] }],
      4: [{ inicio: '10:00', fim: '15:00', modalidade: 'ambas', locais: [] }],
      5: [{ inicio: '10:00', fim: '15:00', modalidade: 'presencial', locais: ['L_FUT'] }]
    };
    const agMulti = {
      de: '2027-01-01',
      ate: '2027-01-15',
      config: {
        duracao_slot_min: 60,
        agenda_ocupado: 'Sim',
        locais: [
          { id: 'L_PRES', nome: 'Consultorio', tipo: 'presencial', ativo: true, desde: '2027-01-04' },
          { id: 'L_ON', nome: 'On-line', tipo: 'online', ativo: true, desde: '' },
          { id: 'L_FUT', nome: 'Unidade Nova', tipo: 'presencial', ativo: true, desde: '2027-02-01' }
        ]
      },
      feriados: { '2027-01-07': 'Feriado Local' },
      sessoes: [],
      pedidos: [],
      ocupados: [],
      bloqueios: [
        { id: 'b-multi', data_inicio: '2027-01-04', hora_inicio: '13:00', data_fim: '2027-01-06', hora_fim: '12:00', dia_todo: false, local: '' },
        { id: 'b-loc-qua', data_inicio: '2027-01-06', data_fim: '2027-01-06', dia_todo: true, local: 'L_PRES' }
      ]
    };
    const resMulti = ctxF.ageResumoSemana_('2027-01-04', { semFetchQuieto: true, agendaFonte: agMulti });
    const dSeg = resMulti.dias[0], dTer = resMulti.dias[1], dQua = resMulti.dias[2], dQui = resMulti.dias[3], dSex = resMulti.dias[4];

    ok('D2b. P1-3: ageResumoSemana_ mantem paridade 1:1 com _ageLivres_ em bloqueio multi-dia continuo com hora, feriados, bloqueio por local (b.local) e vigencia futura (desde)',
      dSeg.livres.map(x => x.hora).join(',') === '10:00,11:00,12:00' &&
      dSeg.livres.every(x => x.modRotulo === 'On-line / Presencial') &&
      dTer.livres.length === 0 &&
      dQua.livres.map(x => x.hora).join(',') === '12:00,13:00,14:00' &&
      dQua.livres.every(x => x.modRotulo === 'On-line') &&
      dQui.feriado === 'Feriado Local' &&
      dQui.livres.length === 0 &&
      dSex.livres.length === 0 &&
      resMulti.vagasLivres === 6,
      { seg: dSeg.livres, ter: dTer.livres, qua: dQua.livres, qui: dQui.livres, sex: dSex.livres });

    // D2c (P0-1 + P1-2 + P2-8): Rejeicao de cache SWR de outro mes, nao sobrescrita de AGE.agenda, estado "Carregando..." sem "Livre" e erro com "Tentar novamente"
    const agendaNovembroFixa = {
      de: '2026-11-01',
      ate: '2026-11-30',
      config: { duracao_slot_min: 60 },
      sessoes: [{ id: 's-nov', sigla: 'P1', data: '2026-11-10', hora: '10:00', estado: 'agendada' }],
      pedidos: [], bloqueios: [], ocupados: []
    };
    ctxF.profSemanaInvalidarMem_();
    ctxF.AGE.agenda = agendaNovembroFixa;
    ctxF.calDataRef = new Real(2026, 10, 10, 12, 0, 0);
    ctxF.AGE_SWR_MEM = { periodos: {}, ordem: [], timerPre: null, vooGrade: null, vooAgenda: null };
    ctxF.ageSwrGuardarPeriodo_(agendaNovembroFixa);

    let resolverFetchFev = null;
    ctxF.iniLerQuieto = () => new Promise(res => { resolverFetchFev = r => res(r); });
    ctxF.profAbrirAgendaSemana_(new Real(2027, 1, 1, 10, 0, 0));
    const htmlCarregando = els.profSemanaCorpo.innerHTML;
    const acoesCarregando = els.profSemanaAcoes.innerHTML;
    const swrOutroMesRejeitado = ctxF.profSemanaBuscarAgendaCoberta_('2027-02-01', '2027-02-07') === null;

    resolverFetchFev({ ok: false, erro: 'Falha temporária de rede.' });
    await new Promise(r => setImmediate(r));
    const htmlErroSem = els.profSemanaCorpo.innerHTML;

    ctxF.iniLerQuieto = async (acao, per) => ({
      ok: true,
      de: per.de,
      ate: per.ate,
      config: { duracao_slot_min: 60 },
      sessoes: [{ id: 's-fev', sigla: 'P1', nome: 'Helena Fev', data: '2027-02-01', hora: '10:00', duracao_min: 60, modalidade: 'online', estado: 'agendada' }],
      pedidos: [], bloqueios: [], ocupados: []
    });
    ctxF.profSemanaTentarNovamente_();
    await new Promise(r => setImmediate(r));
    const htmlProntoFev = els.profSemanaCorpo.innerHTML;
    const agePreservadaNovembro = ctxF.AGE.agenda === agendaNovembroFixa;

    ok('D2c. P0-1/P1-2/P2-8: #profSemanaModal rejeita cache SWR de outro mes, exibe "Carregando..." sem slots "Livre" enquanto !coberto, trata falha com "Tentar novamente" e nao sobrescreve AGE.agenda posicionada em outro periodo',
      swrOutroMesRejeitado &&
      htmlCarregando.includes('Carregando horários da semana…') &&
      !htmlCarregando.includes('prof-sem-slot-btn') &&
      !htmlCarregando.includes('Livre ·') &&
      acoesCarregando.includes('disabled') &&
      htmlErroSem.includes('Falha temporária de rede.') &&
      htmlErroSem.includes('Tentar novamente') &&
      !htmlErroSem.includes('prof-sem-slot-btn') &&
      htmlProntoFev.includes('Helena Fev') &&
      htmlProntoFev.includes('prof-sem-slot-btn') &&
      agePreservadaNovembro,
      { swrOutroMesRejeitado, agePreservadaNovembro, htmlCarregando, htmlErroSem });

    // D3: Triagem inteligente por excecao em Lembretes de hoje (IM 1)
    const pacHis = {
      sigla: 'HIS',
      nome_completo: 'Helena Caso Multi',
      ativo: 'Sim',
      tem_email: true,
      telefone: '11999991234',
      lembretes: [
        { id: 'l1', tipo: 'escala', instrumento: 'BDI-II', hora: '12:00', hoje: true, respondido_hoje: false, email_hoje: '' },
        { id: 'l2', tipo: 'escala', instrumento: 'BAI', hora: '12:00', hoje: true, respondido_hoje: false, email_hoje: '' },
        { id: 'l3', tipo: 'escala', instrumento: 'BHS', hora: '12:00', hoje: true, respondido_hoje: false, email_hoje: '' },
        { id: 'l4', tipo: 'auto', hora: '12:00', hoje: true, respondido_hoje: false, email_hoje: '' }
      ]
    };
    const pacEnviado = {
      sigla: 'FRM',
      nome_completo: 'Fabio Enviado Cedo',
      ativo: 'Sim',
      tem_email: true,
      lembretes: [
        { id: 'l5', tipo: 'auto', hora: '09:00', hoje: true, respondido_hoje: false, email_hoje: '09:02' }
      ]
    };

    // As 10:00 (antes das 12:00) e as 12:10 (dentro da janela de 15 min do gatilho): ZERO pendencias manuais!
    horaMock = 10; minMock = 0;
    const cnt10h = ctxF.profInboxContarResumo_([pacHis, pacEnviado]);
    horaMock = 12; minMock = 10;
    const cnt12h10 = ctxF.profInboxContarResumo_([pacHis, pacEnviado]);
    const htmlSaudavel = ctxF.profRenderLembretesHoje_([pacHis, pacEnviado]);

    // As 12:20 (> 15 min sem email_hoje): vira 1 excecao consolidada (nao 4!) com botao [Enviar e-mail agora]
    horaMock = 12; minMock = 20;
    const cnt12h20 = ctxF.profInboxContarResumo_([pacHis, pacEnviado]);
    const htmlExcecao = ctxF.profRenderLembretesHoje_([pacHis, pacEnviado]);

    // Clique em [Enviar e-mail agora] dispara profLembrarAgora com enviar_ids: ['l1','l2','l3','l4'] e { silencioso: true }
    chamadasFront.length = 0;
    await ctxF.profIniLemEmail_({
      dataset: { sigla: 'HIS', hora: '12:00', ids: 'l1,l2,l3,l4' },
      disabled: false,
      textContent: 'Enviar e-mail agora',
      setAttribute() {}
    });
    const chEnvio = chamadasFront[0];

    // Mascara LGPD em Lembretes de hoje
    ctxF.PRT.ocultarDados = true;
    const htmlMaskHoje = ctxF.profRenderLembretesHoje_([pacHis, pacEnviado]);
    ctxF.PRT.ocultarDados = false;

    ok('D3. Lembretes de hoje (IM 1) agrupa 4 itens em 1 linha, remove 100% WhatsApp, zera nLemHoje para programados/enviados saudaveis em <details>, alerta excecao >15min com enviar_ids silencioso e mascara 100% sob LGPD',
      cnt10h.nLemHoje === 0 &&
      cnt12h10.nLemHoje === 0 &&
      htmlSaudavel.includes('BDI-II + BAI + BHS + Automonitoramento · 12:00') &&
      htmlSaudavel.includes('<details class="prof-lem-hoje-auto">') &&
      !htmlSaudavel.includes('WhatsApp') &&
      !htmlSaudavel.includes('wa.me') &&
      cnt12h20.nLemHoje === 1 &&
      htmlExcecao.includes('Envio automático pendente') &&
      htmlExcecao.includes('Enviar e-mail agora') &&
      !htmlExcecao.includes('WhatsApp') &&
      !!chEnvio && chEnvio.acao === 'profLembrarAgora' &&
      JSON.stringify(chEnvio.payload.dados.enviar_ids) === JSON.stringify(['l1', 'l2', 'l3', 'l4']) &&
      chEnvio.opcoes && chEnvio.opcoes.silencioso === true &&
      ['Helena', 'Fabio', 'BDI-II', 'BAI', 'BHS', '12:00', '09:02'].every(t => !htmlMaskHoje.includes(t)),
      { cnt10h: cnt10h.nLemHoje, cnt12h10: cnt12h10.nLemHoje, cnt12h20: cnt12h20.nLemHoje, chEnvio });

    // D4: Regras CSS estaticas de geometria #profHubModulos 48px e #ageModal 44px/224px + registro em VMC_OVERLAY_IDS
    const cssHub48 = /\.prof-hub-card\{[^}]*min-height:48px/.test(html) &&
      /\.prof-hub-subcard\{[^}]*min-height:48px/.test(html) &&
      /\.prof-hub-grid\{grid-template-columns:repeat\(5,minmax\(0,1fr\)\);gap:8px;\}/.test(html);
    const cssAge44 = /\.age-card\{[^}]*border-radius:var\(--r-card\)/.test(html) &&
      /\.age-topo-rapido\.age-topo-n3\s*>\s*:first-child\{grid-column:1\s*\/\s*-1;\}/.test(html) &&
      !/\.age-topo-rapido\.age-topo-n3\{grid-template-columns:repeat\(3/.test(html) &&
      /\.age-topo-rapido\s*>\s*\.prof-lem-btn\{[^}]*height:44px;min-height:44px/.test(html) &&
      /\.age-sec\{[^}]*border:1px solid var\(--c-line-strong\)/.test(html) &&
      /\.age-sec\.age-sec-fechada\s*>\s*\.age-sec-cab\{height:42px;min-height:42px/.test(html) &&
      /#ageAcoes\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:8px/.test(html) &&
      /#ageAcoes\s*>\s*\.p5-btn\{[^}]*height:44px;min-height:44px/.test(html) &&
      /#ageAcoes\s*>\s*\.p5-btn\.p5-btn-secondary\{border:1px solid var\(--c-line-strong\);\}/.test(html);
    const regSemanaOverlay = /'profSemanaModal'/.test(html) && /profSemanaModal:\s*function/.test(html);

    ok('D4. Regras geometricas CSS (#profHubModulos 48px 5 colunas, #ageModal 44px/gap 8px/.age-topo-n3 full-row/.age-sec-fechada 42+2=44px/#ageAcoes grid 2 col) e #profSemanaModal registrado em VMC_OVERLAY_IDS',
      cssHub48 && cssAge44 && regSemanaOverlay,
      { cssHub48, cssAge44, regSemanaOverlay });
  });

  console.log('\n' + passo + ' verificacoes · ' + falhas + ' falha(s)');
  if (falhas > 0) process.exit(1);
})();
