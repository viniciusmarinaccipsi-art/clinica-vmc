/* Pacote 21.11.0.1 (Hotfix Pós-QA OS-7 / VAC-023 — Onda 3B, Fechamento 8/8 da Spec Mestre):
   Prova determinística e adversarial de backend:
   - A: Baseline (VERSAO_PACOTE === '21.11.0.1', 151 ações no doPost, 12 abas em _loteProntuario_(),
        0 ações públicas novas, ACOES_COM_TRAVA / ACOES_SO_LEITURA / ACOES_DA_AGENDA e bloqueio multi-tenant/paciente/admin);
   - B: Copiloto Cross-Prontuário "Pergunte ao Prontuário" (profPerguntarProntuarioIa):
        prova adversarial anti-vazamento de blocos Privada (b.p === true), ausência total de Anotacoes_Comp,
        remoção 100% de PII direta da Anamnese + anonimização NFC/NFD de nomes próprios em textos livres/transcrições,
        conversão UTC Z -> BRT dd/MM/yyyy (VAC-003 / VAC-016), grounding nas 9 fontes brutas, idempotência por id_envio,
        zero arquivo_json_id exposto ao cliente e fallback D3 HTTP 404 -> gemini-3.5-flash-lite;
   - C: Persistência híbrida e organização (profLerCopilotoChats + profGerenciarCopilotoChat: multi-turno,
        renomear com _celulaTexto_, favoritar, pasta e apagar com setTrashed no Drive);
   - D: Análise Longitudinal IA por Escala (profAnalisarEscalaIa + profLerAnalisesEscalas + profLerDadosPaciente):
        recusa n = 1 (aplicacoes_insuficientes), sucesso n >= 2 (com e sem corte oficial no catálogo),
        trava anti-recálculo input_hash (reaproveitada: true com 0 chamadas Gemini), invalidação após 3ª aplicação,
        Batch -50% (alvo: 'escala_analise' em profConsultarBatchIA e _iaRecolherBatches_) e invisibilidade 100% ao paciente;
   - E: Exclusão segura (_copilotoApagarDoPaciente_ via profExcluirPaciente): limpeza 100% das abas e pasta Drive do paciente,
        preservando dados de outros pacientes.
   Uso: node scripts/testes/backend_21_11_0.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-28T10:00:00-03:00').getTime();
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
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 600) : ''));
  }
}
function tenta(bloco, fn) {
  try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (exceção) — ' + (e && e.stack || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
const logServidor = [];
console.error = (...a) => logServidor.push(a.join(' '));
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, celula, linhaDe, abaPac, cab, ctrl, sProf, hashProf, planilhaDe, FILES, FOLDERS, pastaProfId })');

global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
S("PROPS.GEMINI_API_KEY = 'AIza-chave-teste-copiloto-21110';");

// Estende getFolderById do arnês oficial para rastrear setTrashed/isTrashed em pastas
const getFolderBase = global.DriveApp.getFolderById;
function wrapPastaArnes(id) {
  const base = getFolderBase(id);
  const f = h.FOLDERS[id];
  return Object.assign({}, base, {
    isTrashed: () => !!(f && f.naLixeira),
    setTrashed: v => { if (f) f.naLixeira = !!v; },
    getFoldersByName: n => {
      const sid = f && f.subfolders && f.subfolders[n];
      const okSub = sid && h.FOLDERS[sid] && !h.FOLDERS[sid].naLixeira;
      let lido = false;
      return { hasNext: () => !!(okSub && !lido), next: () => { lido = true; return wrapPastaArnes(sid); } };
    },
    createFolder: n => {
      const criada = base.createFolder(n);
      return wrapPastaArnes(criada.getId());
    }
  });
}
global.DriveApp.getFolderById = wrapPastaArnes;

const chamadasIa = [];
let forcarStatusHttp = null;
let mockBatchState = 'JOB_STATE_SUCCEEDED';
let mockBatchDados = null;

global.UrlFetchApp = {
  fetch: (url, opts) => {
    const u = String(url);
    const metodo = String((opts && opts.method) || 'get').toLowerCase();
    const corpo = opts && opts.payload ? JSON.parse(opts.payload) : {};

    if (u.indexOf(':batchGenerateContent') !== -1) {
      const req0 = corpo.batch && corpo.batch.input_config && corpo.batch.input_config.requests && corpo.batch.input_config.requests.requests[0].request;
      const instB = (req0 && req0.systemInstruction && req0.systemInstruction.parts[0].text) || '';
      const usrB = JSON.parse((req0 && req0.contents && req0.contents[0].parts[0].text) || '{}');
      chamadasIa.push({ tipo: 'batch_create', url: u, inst: instB, usr: usrB, rawPayload: JSON.stringify(usrB) });
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({ name: 'batches/job_escala_21110' }),
        getHeaders: () => ({})
      };
    }

    if (u.indexOf('/batches/') !== -1) {
      if (metodo === 'delete') return { getResponseCode: () => 200, getContentText: () => '{}', getHeaders: () => ({}) };
      const respBatch = mockBatchDados || {
        sintese_trajetoria: 'Redução consistente de 18 para 9 pontos entre 03/12/2026 e 17/12/2026 (-9 pontos), com cautela amostral (N = 2).',
        leitura_clinica_e_subescalas: 'Passagem da faixa moderadamente grave para leve na PHQ-9, acompanhando retomada de rotina.',
        cautelas_psicometricas: 'Série curta com N = 2 aplicações exige novas medidas para consolidar tendência estável.',
        articulacao_terapeutica: [
          { titulo: 'Ativação Comportamental estruturada', intervencao: 'Manter monitoramento de atividades prazerosas e de domínio entre as sessões.', nivel_evidencia: 'A' }
        ]
      };
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({
          name: 'batches/job_escala_21110',
          done: mockBatchState === 'JOB_STATE_SUCCEEDED',
          state: mockBatchState,
          response: {
            inlinedResponses: [{
              response: { candidates: [{ content: { parts: [{ text: JSON.stringify(respBatch) }] } }] }
            }]
          }
        }),
        getHeaders: () => ({})
      };
    }

    const inst = (corpo.systemInstruction && corpo.systemInstruction.parts && corpo.systemInstruction.parts[0] && corpo.systemInstruction.parts[0].text) || '';
    const rawTxt = (corpo.contents && corpo.contents[0] && corpo.contents[0].parts && corpo.contents[0].parts[0] && corpo.contents[0].parts[0].text) || '{}';
    let usr = {};
    try { usr = JSON.parse(rawTxt); } catch (e) {}
    chamadasIa.push({ tipo: 'sync', url: u, inst, usr, rawPayload: rawTxt });

    if (typeof forcarStatusHttp === 'function') {
      const st = forcarStatusHttp(u);
      if (st !== 200) return { getResponseCode: () => st, getContentText: () => '{}', getHeaders: () => ({}) };
    }

    const ehEscala = !!usr.serie_aplicacoes;
    const respSync = ehEscala
      ? {
          sintese_trajetoria: 'Variação observada entre ' + usr.resumo_longitudinal_autoritativo.primeira_data + ' e ' + usr.resumo_longitudinal_autoritativo.ultima_data + ' (delta ' + usr.resumo_longitudinal_autoritativo.delta_total_desde_primeira + ').',
          leitura_clinica_e_subescalas: 'Leitura intra-sujeito alinhada às aplicações registradas nas sessões.',
          cautelas_psicometricas: 'Com N = ' + usr.resumo_longitudinal_autoritativo.total_aplicacoes + ' aplicações, recomenda-se cautela metodológica antes de inferir estabilidade longitudinal.',
          articulacao_terapeutica: [
            { titulo: 'Monitoramento e revisão colaborativa em sessão', intervencao: 'Articular a evolução dos itens com situações registradas no automonitoramento.', nivel_evidencia: 'A' }
          ]
        }
      : {
          titulo_sugerido: 'Tendência cruzada de escalas, GAS e sessões',
          sintese_clinica: '- **Trajetória integrada:** A paciente apresentou redução nos escores da PHQ-9 entre 03/12/2026 e 17/12/2026, enquanto o plano GAS manteve T-Score 50 com perfis invertidos entre metas.\n- **Cautela metodológica:** Série curta (N = 2) requer acompanhamento nas próximas sessões.',
          fontes_citadas: [
            { modulo: 'PHQ-9', data: '03/12/2026', detalhe: '1ª aplicação (escore 18)' },
            { modulo: 'Sessão #1', data: '04/12/2026', detalhe: 'Notas públicas e transcrição da sessão' },
            { modulo: 'GAS', data: '17/12/2026', detalhe: 'Avaliação T = 50 com inversão entre metas' }
          ],
          chips_followup: [
            'Quais tarefas entre sessões ficaram em aberto na Sessão #2?',
            'Como os episódios de automonitoramento se relacionam à Meta 2 da GAS?',
            'Quais cautelas observar na próxima sessão?'
          ]
        };

    return {
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(respSync) }] } }] }),
      getHeaders: () => ({})
    };
  }
};

const tokProf = h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);

console.log('\nA. Baseline Pacote 21.11.0.1 (OS-7.1) & Segurança Multi-Tenant');
let P1 = '', P2 = '', tokPac1 = '';
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const trava = S('ACOES_COM_TRAVA');
  const leitura = S('ACOES_SO_LEITURA');
  const agenda = S('ACOES_DA_AGENDA');
  const pub = S('ACOES_PUBLICAS');

  ok('A1 VERSAO_PACOTE >= 21.11.0.1, 151 ações no doPost e 12 abas preservadas em _loteProntuario_()',
    /^(21\.11\.\d+(\.\d+)?|21\.1[2-9]\.\d+(\.\d+)?|2[2-9]\.\d+)/.test(S('VERSAO_PACOTE')) &&
    (src.match(/\n      case '/g) || []).length === 152 &&
    S('_loteProntuario_()').length === 12);

  ok('A2 colunas de ABA_COPILOTO_CHATS (10) e ABA_ANALISES_ESCALAS (9) idênticas à especificação',
    S('ABA_COPILOTO_CHATS') === 'Copiloto_Chats' &&
    S('COLUNAS_COPILOTO_CHATS').join(',') === 'id,sigla,titulo,pasta,favorito,arquivo_json_id,total_mensagens,criado_em,atualizado_em,apagado_em' &&
    S('ABA_ANALISES_ESCALAS') === 'Analises_Escalas' &&
    S('COLUNAS_ANALISES_ESCALAS').join(',') === 'id,sigla,instrumento,input_hash,total_aplicacoes,ultima_data,analise_json,modelo_ia,atualizado_em');

  const foraTrava = ['profLerCopilotoChats', 'profPerguntarProntuarioIa', 'profLerAnalisesEscalas', 'profAnalisarEscalaIa'];
  ok('A3 as 4 ações de leitura/IA ficam em ACOES_SO_LEITURA e FORA de ACOES_COM_TRAVA; profGerenciarCopilotoChat fica em ACOES_COM_TRAVA e ACOES_DA_AGENDA; 0 públicas novas',
    foraTrava.every(a => leitura.indexOf(a) !== -1 && trava.indexOf(a) === -1 && pub.indexOf(a) === -1) &&
    trava.indexOf('profGerenciarCopilotoChat') !== -1 &&
    agenda.indexOf('profGerenciarCopilotoChat') !== -1 &&
    leitura.indexOf('profGerenciarCopilotoChat') === -1 &&
    pub.indexOf('profGerenciarCopilotoChat') === -1);

  P1 = h.novoPaciente('Mariana Conceição Assunção', 'mariana.assuncao@exemplo.test');
  P2 = h.novoPaciente('Carlos Segundo Paciente', 'carlos.p2@exemplo.test');
  const linP1 = h.linhaDe(h.abaPac, 'sigla', P1);
  let idxGen = h.cab(h.abaPac).indexOf('genero');
  if (idxGen === -1) { h.abaPac.getRange(1, h.cab(h.abaPac).length + 1).setValue('genero'); idxGen = h.cab(h.abaPac).indexOf('genero'); }
  h.abaPac.getRange(linP1, idxGen + 1).setValue('F');
  const hPac1 = S("gerarHashSenha('SenhaForte123!')");
  h.abaPac.getRange(linP1, h.cab(h.abaPac).indexOf('senha_hash') + 1).setValue(hPac1);
  S(`_gravarAceitePolitica_('${P1}', 'PROF_NP'); _memoZerar_();`);
  tokPac1 = h.cracha('paciente', P1, 'PROF_NP', hPac1);

  const cincoAcoes = ['profLerCopilotoChats', 'profPerguntarProntuarioIa', 'profGerenciarCopilotoChat', 'profLerAnalisesEscalas', 'profAnalisarEscalaIa'];
  const recSemTok = cincoAcoes.every(a => h.post({ acao: a, siglaPaciente: P1 }).ok === false);
  const recPac = cincoAcoes.every(a => h.post({ acao: a, token: tokPac1, siglaPaciente: P1 }).ok === false);
  const tokOutroProf = h.cracha('profissional', 'OUT', 'PROF_OUTRO', h.hashProf);
  const recOutroProf = cincoAcoes.every(a => h.post({ acao: a, token: tokOutroProf, siglaPaciente: P1 }).ok === false);

  ok('A4 bloqueio 100% de chamadas anônimas, perfil paciente e outro profissional nas 5 novas ações',
    recSemTok && recPac && recOutroProf);
});

console.log('\nB. Prova Adversarial Anti-Vazamento Privada & PII + Grounding nas 9 Fontes');
let chat1Id = '';
tenta('B', () => {
  // 1. Anamnese com PII pesada + dados clínicos
  const rAnam = h.post({
    acao: 'salvarAnamnese', token: tokPac1,
    dados: {
      id_envio: 'env-anam-21110-001',
      nome_completo: 'Mariana Conceição Assunção',
      data_nascimento: '1991-05-14',
      cpf: '123.456.789-00',
      rg: '99.888.777-6',
      email: 'mariana.assuncao@exemplo.test',
      telefone: '11988887777',
      cep: '01310-100',
      endereco_logradouro: 'Rua Secreta das Acácias',
      endereco_numero: '999',
      pessoa_confianca_1_nome: 'Roberto Assunção',
      pessoa_confianca_1_telefone: '11977776666',
      pessoa_confianca_1_email: 'roberto.conf@exemplo.test',
      profissao: 'Arquiteta',
      psicoterapia_anterior: 'Fez acompanhamento cognitivo anterior; Mariana Conceicao relatou insônia e autocrítica.',
      transtornos_em_tratamento: 'Episódio depressivo moderado'
    }
  });
  ok('B1 anamnese preenchida para fixture adversarial', rAnam.ok === true, rAnam);

  // 2. Duas sessões realizadas + 1 falta
  h.post({ acao: 'profSalvarSessao', token: tokProf, dados: { id: 'ses-21110-001', sigla: P1, data: '2026-12-04', hora: '14:00', duracao_min: 50, modalidade: 'online' } });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-21110-001', situacao: 'realizada' });
  h.post({ acao: 'profSalvarSessao', token: tokProf, dados: { id: 'ses-21110-002', sigla: P1, data: '2026-12-11', hora: '14:00', duracao_min: 50, modalidade: 'presencial' } });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-21110-002', situacao: 'falta' });
  h.post({ acao: 'profSalvarSessao', token: tokProf, dados: { id: 'ses-21110-003', sigla: P1, data: '2026-12-18', hora: '14:00', duracao_min: 50, modalidade: 'online' } });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-21110-003', situacao: 'realizada' });

  // 3. Notas_Sessao com bloco Privada (b.p === true) + bloco público com <mark> e nome sem acento
  const rNotas = h.post({
    acao: 'profSalvarNotas', token: tokProf, siglaPaciente: P1,
    dados: {
      sessao_id: 'ses-21110-001', base: '', id_envio: 'env-nota-21110-01', modelo: 'TCC',
      blocos: [
        { k: 'summary', t: 'Síntese da sessão', h: '<p>Mariana Conceicao relatou sobrecarga e <mark class="prt-mark-risco">ideação passageira sem plano</mark> na terça-feira.</p>', p: false },
        { k: 'formulation', t: 'Hipótese privada', h: '<p>SEGREDO_PRIVADO_991 — rascunho íntimo do terapeuta que jamais sai para IA.</p>', p: true },
        { k: 'nextSteps', t: 'Combinados', h: '<ul><li>Retomar caminhada matinal 3x na semana.</li></ul>', p: false }
      ]
    }
  });
  ok('B2 Notas_Sessao salvas com 1 bloco Privada (p: true) e 2 blocos públicos', rNotas.ok === true, rNotas);

  // 4. Anotacoes_Comp (caderno complementar que JAMAIS deve ser lido pelo Copiloto)
  const rAnot = h.post({
    acao: 'profSalvarAnotacaoComp', token: tokProf, siglaPaciente: P1,
    dados: { id_envio: 'env-anot-21110-01', data_ref: '2026-12-05', titulo: 'Caderno', texto: '<p>CADERNO_PRIVADO_992 jamais deve entrar no prompt</p>', privada: false }
  });
  ok('B3 Anotacoes_Comp gravada para prova de não-leitura', rAnot.ok === true, rAnot);

  // 5. Evolução CFP + Transcrição .txt em Envios_Sessao
  h.post({
    acao: 'profSalvarEvolucao', token: tokProf, siglaPaciente: P1,
    dados: {
      sessao_id: 'ses-21110-001', base: '', id_envio: 'env-evo-21110-01',
      campos: { tipo: 'Acompanhamento', registro: 'Sessão realizada com Mariana Conceição sobre rotina e sono.', evolucao: 'Boa aliança terapêutica.', procedimentos: '- Reestruturação cognitiva' }
    }
  });
  const pastaEnv = global.DriveApp.getFolderById(h.pastaProfId);
  const arqTxt = pastaEnv.createFile('transc_s1.txt', '[00:01:12] Paciente: Eu, Mariana Conceição, esqueci de preencher a escala na semana passada, mas consegui caminhar duas manhãs.\n[00:02:05] Profissional: Vamos revisar como foi essa retomada, Mariana Conceicao.', 'text/plain');
  S(`(() => {
    const abaE = _ageAba_(abrirControleDoProfissional('PROF_NP'), ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
    _ageGravar_(abaE, COLUNAS_ENVIOS_SESSAO, 0, {
      id: 'envio-txt-21110-1', sigla: '${P1}', sessao_id: 'ses-21110-001', tipo: 'txt', nome: 'sessao1.txt',
      mime: 'text/plain', tamanho: '220', arquivo_id: '${arqTxt.getId()}', estado: 'texto', enviado_em: '2026-12-04 15:10:00'
    });
  })()`);

  // 6. Escalas com borda noturna UTC -> BRT (2026-12-04T01:30:00.000Z === 03/12/2026 22:30 BRT — VAC-003!)
  S(`(() => {
    const pl = _abrirPlanilha_(extrairIdDaUrl(buscarPaciente('${P1}').link_planilha_individual));
    let abaEsc = pl.getSheetByName(ABA_ESCALAS);
    const cols = ['timestamp', 'data_aplicacao', 'instrumento', 'escore_total', 'faixa', 'alerta_risco_flag', 'id_envio'];
    if (!abaEsc) { abaEsc = pl.insertSheet(ABA_ESCALAS); abaEsc.appendRow(cols); }
    else if (abaEsc.getLastRow() === 0) abaEsc.appendRow(cols);
    const cb = abaEsc.getRange(1, 1, 1, abaEsc.getLastColumn()).getValues()[0];
    const addEsc = obj => {
      const lin = cb.map(k => obj[k] !== undefined ? obj[k] : '');
      abaEsc.appendRow(lin);
    };
    addEsc({ timestamp: '2026-12-04T01:30:00.000Z', data_aplicacao: '', instrumento: 'PHQ-9', escore_total: 18, faixa: 'Depressão moderadamente grave', alerta_risco_flag: 'SIM', id_envio: 'esc-phq-1' });
    addEsc({ timestamp: '2026-12-17T15:00:00.000Z', data_aplicacao: '2026-12-17', instrumento: 'PHQ-9', escore_total: 9, faixa: 'Depressão leve', alerta_risco_flag: 'NAO', id_envio: 'esc-phq-2' });
    addEsc({ timestamp: '2026-12-17T15:10:00.000Z', data_aplicacao: '2026-12-17', instrumento: 'GAD-7', escore_total: 11, faixa: 'Ansiedade moderada', alerta_risco_flag: 'NAO', id_envio: 'esc-gad-1' });
    addEsc({ timestamp: '2026-12-05T14:00:00.000Z', data_aplicacao: '2026-12-05', instrumento: 'AAQ-II', escore_total: 34, faixa: '', alerta_risco_flag: 'NAO', id_envio: 'esc-aaq-1' });
    addEsc({ timestamp: '2026-12-18T12:00:00.000Z', data_aplicacao: '2026-12-18', instrumento: 'AAQ-II', escore_total: 26, faixa: '', alerta_risco_flag: 'NAO', id_envio: 'esc-aaq-2' });
    addEsc({ timestamp: '2026-12-18T12:05:00.000Z', data_aplicacao: '2026-12-18', instrumento: 'BSS', escore_total: 2, faixa: '', alerta_risco_flag: 'NAO', id_envio: 'esc-bss-1' });
    _memoZerar_();
  })()`);

  // 7. Automonitoramento (com episódio retroativo registrado em sessão — VAC-016)
  h.post({
    acao: 'profCriarAutomonitoramento', token: tokProf, siglaPaciente: P1,
    dados: {
      id_envio: 'auto-21110-01', data_registro: '2026-12-02', hora_registro: '21:15',
      humor_nivel: 2, humor_observacoes: 'Mariana Assuncao teve discussão no escritório.',
      neg_sit_o_que: 'Cobrança de prazo com cliente', neg_emo_ansiedade: '4', neg_comp_evitacao: 'Sim'
    }
  });

  // 8. Metas GAS com empate de T-Score e perfis invertidos + Camada 2 condicional (OBS-28 / OBS-37)
  const rPlano = h.post({
    acao: 'profSalvarPlanoGas', token: tokProf, siglaPaciente: P1,
    dados: {
      id: 'pl-gas-21110-1', operacao: 'salvar', id_envio: 'gas-pl-21110-01', titulo: 'Plano de Retomada Funcional',
      data_inicio: '2026-12-01', data_alvo: '2027-01-31',
      metas: [
        {
          id: 'meta-21110-1', titulo: 'Caminhada matinal', nivel_inicial: -1,
          n_m2: '0 dias', n_m1: '1 dia', n_0: '3 dias', n_p1: '4 dias', n_p2: '5+ dias',
          subrelato_condicional: { ativo: true, niveis_gatilho: [-2, -1, 0], rotulo_intensidade: 'Obstáculo', opcoes_intensidade: ['Chuva', 'Cansaço matinal'] }
        },
        {
          id: 'meta-21110-2', titulo: 'Higiene do sono sem telas', nivel_inicial: -1,
          n_m2: '0 noites', n_m1: '1-2 noites', n_0: '3-4 noites', n_p1: '5 noites', n_p2: '6-7 noites'
        }
      ]
    }
  });
  const planoId = rPlano.plano_id;
  const metasCriadas = (rPlano.planos_gas.find(p => p.id === planoId) || {}).metas || [];
  const idM1 = metasCriadas[0].id, idM2 = metasCriadas[1].id;
  h.post({
    acao: 'profRegistrarRespostaGas', token: tokProf, siglaPaciente: P1,
    dados: {
      id: 'avgas-21110-001', id_envio: 'gas-av-21110-01', plano_id: planoId, data: '2026-12-04',
      respostas: [
        { meta_id: idM1, nota: 1 },
        { meta_id: idM2, nota: -1 }
      ]
    }
  });
  h.post({
    acao: 'profRegistrarRespostaGas', token: tokProf, siglaPaciente: P1,
    dados: {
      id: 'avgas-21110-002', id_envio: 'gas-av-21110-02', plano_id: planoId, data: '2026-12-18',
      respostas: [
        { meta_id: idM1, nota: -1, detalhe_condicional: { intensidade: 'Cansaço matinal', nota_curta: 'Semana chuvosa' } },
        { meta_id: idM2, nota: 1 }
      ]
    }
  });

  // 9. Mapa Terapêutico (grade_semanal)
  const cfgGr = S('_qdrGradePadraoConfig_()');
  const diasGr = S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())');
  ['seg', 'ter', 'qua'].forEach(d => { diasGr[d].item_1 = '1'; });
  diasGr.qui.item_1 = '2';
  h.post({
    acao: 'profSalvarQuadro', token: tokProf, siglaPaciente: P1,
    dados: {
      operacao: 'criar', id_envio: 'qdr-21110-01', escopo: 'paciente', modelo: 'grade_semanal', titulo: 'Monitoramento Semanal do Sono',
      doc: {
        foco_terapeutico: 'Monitoramento diário.',
        grade_semanal: {
          config: cfgGr,
          semana_atual: { id_semana: 'sem_20261214', inicio_iso: '2026-12-14', fim_iso: '2026-12-20', dias: diasGr },
          historico_semanas: []
        }
      }
    }
  });

  chamadasIa.length = 0;
  const rAsk = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P1,
    dados: {
      id_envio: 'ask-21110-001',
      pasta: 'Revisão Longitudinal',
      pergunta: 'Há alguma tendência de melhora ou piora no quadro de Mariana Conceição cruzando escalas, GAS e caminhada?'
    }
  });

  ok('B4 profPerguntarProntuarioIa responde ok:true com síntese, fontes_citadas, chips_followup e ZERO arquivo_json_id exposto',
    rAsk.ok === true &&
    rAsk.chat && rAsk.chat.id &&
    rAsk.chat.arquivo_json_id === undefined &&
    rAsk.chats.every(c => c.arquivo_json_id === undefined) &&
    rAsk.mensagens.length === 2 &&
    rAsk.mensagens[1].fontes_citadas.length >= 2 &&
    rAsk.mensagens[1].chips_followup.length >= 3,
    rAsk);

  chat1Id = rAsk.chat.id;
  const chamada = chamadasIa[0];
  const raw = chamada ? chamada.rawPayload : '';

  ok('B5 BLINDAGEM ABSOLUTA DE PRIVADA E CADERNO: zero ocorrência de SEGREDO_PRIVADO_991 (b.p===true) e zero ocorrência de CADERNO_PRIVADO_992 (Anotacoes_Comp)',
    chamadasIa.length === 1 &&
    raw.indexOf('SEGREDO_PRIVADO_991') === -1 &&
    raw.indexOf('Hipótese privada') === -1 &&
    raw.indexOf('CADERNO_PRIVADO_992') === -1);

  const vazamentosPii = [
    'Mariana', 'mariana', 'Conceição', 'Conceicao', 'conceicao', 'Assunção', 'Assuncao', 'assuncao',
    'Roberto', '123.456.789-00', '12345678900', '99.888.777-6', '988887777', '977776666', 'Rua Secreta', '01310-100'
  ].filter(termo => raw.indexOf(termo) !== -1);
  ok('B6 BLINDAGEM ABSOLUTA DE PII (NFC/NFD/sem acento, CPF, RG, e-mail, telefone, endereço, pessoa_confianca): 0 vazamentos no payload Gemini',
    vazamentosPii.length === 0, vazamentosPii);

  const pb = chamada.usr.prontuario_bruto;
  ok('B7 GROUNDING NAS 9 FONTES + VAC-003 (UTC 04/12 01:30Z -> 03/12/2026 BRT) + OBS-28 (empate invertido GAS) + OBS-37 (Camada 2) + transcrição',
    chamada.url.indexOf('gemini-4-hydrogen:generateContent') !== -1 &&
    chamada.usr.tratamento_gramatical === 'a paciente' &&
    /PROIBIDO sugerir prescrição/i.test(chamada.inst) &&
    pb.sessoes.total_realizadas === 2 &&
    pb.sessoes.faltas_e_canceladas.length === 1 &&
    pb.notas_publicas_sessoes.length === 1 &&
    pb.notas_publicas_sessoes[0].blocos_publicos.length === 2 &&
    /\[Risco: ideação passageira sem plano\]/.test(pb.notas_publicas_sessoes[0].blocos_publicos[0].conteudo) &&
    pb.evolucoes_cfp.length === 1 &&
    pb.trechos_transcricoes_sessoes.length >= 1 &&
    /caminhar duas manhãs/.test(JSON.stringify(pb.trechos_transcricoes_sessoes)) &&
    pb.escalas_psicometricas.por_instrumento['PHQ-9'][0].data === '03/12/2026' &&
    pb.escalas_psicometricas.por_instrumento['PHQ-9'][1].delta_vs_primeira === '-9' &&
    pb.automonitoramento.total_registros_enviados === 1 &&
    pb.metas_gas[0].empates_t_score_com_perfis_invertidos.length === 1 &&
    pb.metas_gas[0].serie_temporal[1].notas[0].detalhe_condicional.intensidade === 'Cansaço matinal' &&
    pb.mapas_terapeuticos[0].grade_semanal.semana_atual.itens[0].dias_em_controle === 3 &&
    pb.anamnese_clinica && pb.anamnese_clinica.profissao === 'Arquiteta' &&
    pb.anamnese_clinica.cpf === undefined && pb.anamnese_clinica.nome_completo === undefined,
    pb);

  // Idempotência por id_envio
  const antesDup = chamadasIa.length;
  const rDup = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P1,
    dados: { id_envio: 'ask-21110-001', pergunta: 'Repetição idêntica' }
  });
  ok('B8 idempotência por id_envio devolve duplicado:true sem chamar UrlFetchApp novamente',
    rDup.ok === true && rDup.duplicado === true && chamadasIa.length === antesDup);

  // Fallback D3 HTTP 404 -> gemini-3.5-flash-lite
  forcarStatusHttp = u => (u.indexOf('gemini-4-hydrogen') !== -1 ? 404 : 200);
  const rFb = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P1,
    dados: { id_envio: 'ask-21110-002', chat_id: chat1Id, pergunta: 'Quais temas ficaram em aberto para a próxima sessão?' }
  });
  forcarStatusHttp = null;
  ok('B9 fallback D3 automático (HTTP 404 em gemini-4-hydrogen -> gemini-3.5-flash-lite) e continuidade multi-turno (4 mensagens)',
    rFb.ok === true && rFb.mensagens.length === 4 && rFb.mensagens[3].modelo_ia === 'gemini-3.5-flash-lite', rFb);
});

console.log('\nC. Persistência Híbrida & Organização de Conversas do Copiloto');
let chat2Id = '';
tenta('C', () => {
  const rNovo2 = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P1,
    dados: { id_envio: 'ask-21110-003', pergunta: 'Síntese rápida da anamnese e objetivos' }
  });
  chat2Id = rNovo2.chat.id;

  const rRen = h.post({
    acao: 'profGerenciarCopilotoChat', token: tokProf, siglaPaciente: P1,
    dados: { chat_id: chat1Id, operacao: 'renomear', titulo: '=1+1 Síntese Longitudinal Dezembro' }
  });
  const abaCop = h.ctrl.getSheetByName('Copiloto_Chats');
  const titCru = h.celula(abaCop, h.linhaDe(abaCop, 'id', chat1Id), 'titulo');
  ok('C1 renomear aplica sanitização anti-fórmula (_lemCelula_ texto literal sem virar FORMULA/#ERROR!) e atualiza listagem',
    rRen.ok === true && typeof titCru === 'string' && titCru === '=1+1 Síntese Longitudinal Dezembro');

  const rFav = h.post({
    acao: 'profGerenciarCopilotoChat', token: tokProf, siglaPaciente: P1,
    dados: { chat_id: chat1Id, operacao: 'favoritar', favorito: true }
  });
  const rPas = h.post({
    acao: 'profGerenciarCopilotoChat', token: tokProf, siglaPaciente: P1,
    dados: { chat_id: chat1Id, operacao: 'pasta', pasta: 'Supervisão TCC' }
  });
  const rLista = h.post({ acao: 'profLerCopilotoChats', token: tokProf, siglaPaciente: P1 });
  const rDet = h.post({ acao: 'profLerCopilotoChats', token: tokProf, siglaPaciente: P1, dados: { chat_id: chat1Id } });

  ok('C2 favoritar, mover pasta e ler conversa individual retornam metadados íntegros sem arquivo_json_id',
    rFav.ok === true && rPas.ok === true &&
    rLista.ok === true && rLista.chats.length === 2 && rLista.pastas.indexOf('Supervisão TCC') !== -1 &&
    rDet.ok === true && rDet.chat.favorito === true && rDet.chat.pasta === 'Supervisão TCC' &&
    rDet.chat.arquivo_json_id === undefined && rDet.mensagens.length === 4);

  const arqChat2 = h.celula(abaCop, h.linhaDe(abaCop, 'id', chat2Id), 'arquivo_json_id');
  const rDel = h.post({
    acao: 'profGerenciarCopilotoChat', token: tokProf, siglaPaciente: P1,
    dados: { chat_id: chat2Id, operacao: 'apagar' }
  });
  ok('C3 apagar conversa marca apagado_em, move JSON no Drive para a lixeira e oculta da leitura',
    rDel.ok === true && rDel.chats.length === 1 &&
    h.FILES[arqChat2] && h.FILES[arqChat2].naLixeira === true &&
    h.post({ acao: 'profLerCopilotoChats', token: tokProf, siglaPaciente: P1, dados: { chat_id: chat2Id } }).ok === false);
});

console.log('\nD. Análise Longitudinal IA por Escala, Trava Anti-Recálculo input_hash, Batch -50% e Blindagem do Paciente');
tenta('D', () => {
  chamadasIa.length = 0;
  // 1. Escala com n = 0 aplicações (BAI) -> aplicacoes_insuficientes; n = 1 (GAD-7, 21.13.1) -> aceita em modo transversal
  const rInsuf = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'BAI', modo: 'agora', id_envio: 'esca-bai-00' }
  });
  ok('D1 escala com 0 aplicações recusa com codigo: aplicacoes_insuficientes e 0 chamadas Gemini (21.13.1 libera n >= 1)',
    rInsuf.ok === false && rInsuf.codigo === 'aplicacoes_insuficientes' && chamadasIa.length === 0, rInsuf);

  // 2. Escala sem corte oficial no catálogo (AAQ-II, n = 2) -> modo agora
  const rAaq = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: {
      instrumento: 'AAQ-II', modo: 'agora', id_envio: 'esca-aaq-01',
      ficha_catalogo: {
        nome_completo: 'Acceptance and Action Questionnaire-II (AAQ-II)',
        direcao_escore: 'maior_pior',
        validacao_br: 'Barbosa et al. (2020) adaptaram para o Brasil.',
        referencias: ['Bond et al. (2011). https://doi.org/10.1016/j.beth.2011.03.007']
      }
    }
  });
  const chAaq = chamadasIa[0];
  ok('D2 escala sem ponto de corte no catálogo (AAQ-II, n=2) envia tem_ponto_corte_validado_no_catalogo=false e proibições de corte/percentil/medicação',
    rAaq.ok === true && rAaq.reaproveitada === false &&
    chAaq && chAaq.usr.instrumento.tem_ponto_corte_validado_no_catalogo === false &&
    /PROIBIDO INVENTAR PONTOS DE CORTE/.test(chAaq.inst) &&
    /PROIBIDO INVENTAR PERCENTIS OU COORTES NORMATIVAS ARTIFICIAIS/.test(chAaq.inst) &&
    /PROIBIDO sugerir prescrição/i.test(chAaq.inst),
    rAaq);

  // 3. Trava anti-recálculo (input_hash inalterado e forcar !== true -> 0 chamadas Gemini!)
  const nAntesReuso = chamadasIa.length;
  const rReuso = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'AAQ-II', modo: 'agora', id_envio: 'esca-aaq-02' }
  });
  ok('D3 trava anti-recálculo input_hash devolve reaproveitada:true com ZERO chamadas extras ao Gemini',
    rReuso.ok === true && rReuso.reaproveitada === true && chamadasIa.length === nAntesReuso);

  // 4. Invalidação automática de input_hash após nova aplicação (3ª aplicação AAQ-II)
  h.post({
    acao: 'profCriarEscala', token: tokProf, siglaPaciente: P1,
    dados: {
      id_envio: 'esc-aaq-3', instrumento: 'AAQ-II', data_aplicacao: '2026-12-26',
      item_01: 3, item_02: 3, item_03: 3, item_04: 3, item_05: 3, item_06: 3, item_07: 3
    }
  });
  const rPosNova = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'AAQ-II', modo: 'agora', id_envio: 'esca-aaq-03' }
  });
  ok('D4 após nova aplicação da escala, input_hash muda automaticamente e regera a análise (N = 3)',
    rPosNova.ok === true && rPosNova.reaproveitada === false &&
    rPosNova.analise.total_aplicacoes_na_analise === 3 &&
    chamadasIa.length === nAntesReuso + 1);

  // 5. Modo segundo_plano (Batch -50% em Fila_IA com alvo: 'escala_analise') para PHQ-9
  const rBatchIni = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'PHQ-9', modo: 'segundo_plano', id_envio: 'esca-phq-batch-1' }
  });
  const rBatchPoll = h.post({
    acao: 'profConsultarBatchIA', token: tokProf, siglaPaciente: P1,
    dados: { sessao_id: rBatchIni.sessao_id, alvo: 'escala_analise', job_id: rBatchIni.job_id, consumir: true }
  });
  ok('D5 Batch -50% (alvo: escala_analise) registra job válido para profConsultarBatchIA e persiste em Analises_Escalas',
    rBatchIni.ok === true && rBatchIni.estado === 'processando' &&
    rBatchPoll.ok === true && rBatchPoll.estado === 'pronto' &&
    rBatchPoll.instrumento === 'PHQ-9' &&
    !!(rBatchPoll.analises_escalas && rBatchPoll.analises_escalas['PHQ-9']),
    { rBatchIni, rBatchPoll });

  // 6. Hidratação 0ms em profLerDadosPaciente vs Invisibilidade 100% ao Paciente (KEEP-12 + BSS)
  const dadosProf = h.post({ acao: 'profLerDadosPaciente', token: tokProf, siglaPaciente: P1 });
  const escPac = h.post({ acao: 'lerEscalas', token: tokPac1 });
  const histPac = h.post({ acao: 'lerHistorico', token: tokPac1 });
  const strEscPac = JSON.stringify(escPac);
  const strHistPac = JSON.stringify(histPac);

  ok('D6 profLerDadosPaciente hidrata analises_escalas; lerEscalas e lerHistorico do paciente jamais retornam análises IA',
    dadosProf.ok === true &&
    dadosProf.analises_escalas && dadosProf.analises_escalas['AAQ-II'] && dadosProf.analises_escalas['PHQ-9'] &&
    escPac.ok === true && escPac.analises_escalas === undefined &&
    strEscPac.indexOf('sintese_trajetoria') === -1 && strEscPac.indexOf('Analises_Escalas') === -1 &&
    histPac.ok === true && histPac.analises_escalas === undefined && strHistPac.indexOf('sintese_trajetoria') === -1);
});

console.log('\nE. Exclusão Segura de Paciente (_copilotoApagarDoPaciente_ / Z143 sobras: 0)');
tenta('E', () => {
  // Cria sessão + nota pública em P2 (SEM Anamnese preenchida!) para provar anonimização via alvo.paciente.nome_completo da Controle
  h.post({ acao: 'profSalvarSessao', token: tokProf, dados: { id: 'ses-p2-21110-1', sigla: P2, data: '2026-12-20', hora: '10:00', duracao_min: 50, modalidade: 'online' } });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-p2-21110-1', situacao: 'realizada' });
  h.post({
    acao: 'profSalvarNotas', token: tokProf, siglaPaciente: P2,
    dados: {
      sessao_id: 'ses-p2-21110-1', base: '', id_envio: 'env-nt-p2-1', modelo: 'TCC',
      blocos: [{ k: 'summary', t: 'Síntese', h: '<p>Carlos Segundo relatou melhora na organização diária.</p>', p: false }]
    }
  });
  const rP2 = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P2,
    dados: { id_envio: 'ask-p2-21110-01', pergunta: 'Resumo inicial de P2' }
  });
  const ultCallP2 = chamadasIa[chamadasIa.length - 1] || {};
  ok('E1 conversa de P2 (sem Anamnese) criada e nome_completo da Controle 100% anonimizado no prompt',
    rP2.ok === true && !/Carlos|Segundo/i.test(String(ultCallP2.rawPayload || '')));

  const rExc = h.post({
    acao: 'profExcluirPaciente', token: tokProf, siglaPaciente: P1, confirmacaoSigla: true
  });
  ok('E2 profExcluirPaciente conclui com ok:true', rExc.ok === true, rExc);

  const abaCop = h.ctrl.getSheetByName('Copiloto_Chats');
  const abaAna = h.ctrl.getSheetByName('Analises_Escalas');
  const abaFila = h.ctrl.getSheetByName('Fila_IA');
  const sobrasCopP1 = S(`_lembretesLer_(abrirControleDoProfissional('PROF_NP').getSheetByName('Copiloto_Chats')).filter(r => _siglaChave_(r.sigla) === '${P1}').length`);
  const sobrasAnaP1 = S(`_lembretesLer_(abrirControleDoProfissional('PROF_NP').getSheetByName('Analises_Escalas')).filter(r => _siglaChave_(r.sigla) === '${P1}').length`);
  const sobrasFilaEscP1 = S(`_lembretesLer_(abrirControleDoProfissional('PROF_NP').getSheetByName('Fila_IA')).filter(r => _siglaChave_(r.sigla) === '${P1}' && r.alvo === 'escala_analise').length`);
  const pastaCopId = h.FOLDERS[h.pastaProfId].subfolders.Copiloto_Clinico;
  const pastaP1Id = pastaCopId && h.FOLDERS[pastaCopId] && h.FOLDERS[pastaCopId].subfolders[P1];
  const pastaP1NaLixeira = !!(pastaP1Id && h.FOLDERS[pastaP1Id] && h.FOLDERS[pastaP1Id].naLixeira === true);
  const chatsP2Vivos = h.post({ acao: 'profLerCopilotoChats', token: tokProf, siglaPaciente: P2 });

  ok('E3 zero sobras de P1 em Copiloto_Chats, Analises_Escalas, Fila_IA (escala_analise) e pasta Drive Copiloto_Clinico/<P1>, mantendo P2 intacto',
    !!abaCop && !!abaAna && !!abaFila &&
    sobrasCopP1 === 0 && sobrasAnaP1 === 0 && sobrasFilaEscP1 === 0 &&
    pastaP1NaLixeira === true &&
    chatsP2Vivos.ok === true && chatsP2Vivos.chats.length === 1,
    { sobrasCopP1, sobrasAnaP1, sobrasFilaEscP1, pastaP1NaLixeira });
});

console.log('\nF. Hotfix 21.11.0.1 (VAC-023) — Anonimização Case-Insensitive gi, Apóstrofos, Multi-Turno, Privada Legada e SICI BIS-11');
tenta('F', () => {
  // F1: Paciente Title Case + Contato com apóstrofo/Y; textos livres em CAIXA ALTA, minúsculas, NFD e historico_conversa multi-turno
  const P3 = h.novoPaciente("Mariana Conceição Sant'Anna", 'mariana.p3@exemplo.test');
  const linP3 = h.linhaDe(h.abaPac, 'sigla', P3);
  const hPac3 = S("gerarHashSenha('SenhaForte123!')");
  h.abaPac.getRange(linP3, h.cab(h.abaPac).indexOf('senha_hash') + 1).setValue(hPac3);
  S(`_gravarAceitePolitica_('${P3}', 'PROF_NP'); _memoZerar_();`);
  const tokPac3 = h.cracha('paciente', P3, 'PROF_NP', hPac3);

  h.post({
    acao: 'salvarAnamnese', token: tokPac3,
    dados: {
      id_envio: 'env-anam-211101-p3',
      nome_completo: "Mariana Conceição Sant'Anna",
      pessoa_confianca_1_nome: "Roberto D'Ávila Yasmin",
      psicoterapia_anterior: (
        "Relato em CAIXA ALTA: MARIANA CONCEIÇÃO SANT'ANNA e MARIANA SANT’ANNA com ROBERTO D'ÁVILA YASMIN. " +
        "Em minúsculas: mariana conceicao sant'anna, d’avila e yasmin. " +
        "Em NFD: " + "MARIANA CONCEIÇÃO D'ÁVILA".normalize('NFD')
      )
    }
  });

  h.post({ acao: 'profSalvarSessao', token: tokProf, dados: { id: 'ses-211101-p3', sigla: P3, data: '2026-12-21', hora: '11:00', duracao_min: 50, modalidade: 'online' } });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-211101-p3', situacao: 'realizada' });

  // Injeta diretamente em Notas_Sessao blocos com p legado numérico/textual (1, '1', 'Sim', 'TRUE') + bloco público com CAIXA ALTA/minúsculas
  S(`(() => {
    const abaN = _ageAba_(abrirControleDoProfissional('PROF_NP'), ABA_NOTAS_SESSAO, COLUNAS_NOTAS_SESSAO, true);
    _ageGravar_(abaN, COLUNAS_NOTAS_SESSAO, 0, {
      id: 'nt-leg-211101', sigla: '${P3}', sessao_id: 'ses-211101-p3', substitui: '',
      modelo: 'TCC',
      blocos_json: JSON.stringify([
        { k: 'summary', t: 'Síntese pública', h: '<p>MARIANA CONCEIÇÃO e mariana sant\\'anna conversaram com ROBERTO D\\'ÁVILA.</p>', p: false },
        { k: 'p_num', t: 'Priv1', h: '<p>SEGREDO_LEGADO_P_NUM_1</p>', p: 1 },
        { k: 'p_str1', t: 'PrivStr1', h: '<p>SEGREDO_LEGADO_P_STR_1</p>', p: '1' },
        { k: 'p_sim', t: 'PrivSim', h: '<p>SEGREDO_LEGADO_P_SIM</p>', p: 'Sim' },
        { k: 'p_true_up', t: 'PrivTrueUp', h: '<p>SEGREDO_LEGADO_P_TRUE_UP</p>', p: 'TRUE' }
      ]),
      criado_em: '2026-12-21 12:00:00', id_envio: 'env-nt-leg-211101'
    });
    _ageEsquecer_(abaN);
  })()`);

  chamadasIa.length = 0;
  const rT1 = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P3,
    dados: {
      id_envio: 'ask-211101-t1',
      pergunta: "Como MARIANA CONCEIÇÃO SANT'ANNA e roberto d'ávila yasmin apareceram na sessão?"
    }
  });
  // 2º turno na mesma conversa: o turno 1 (que tem pergunta original salva no JSON do Drive com MARIANA / roberto) entra em historico_conversa!
  const rT2 = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P3,
    dados: {
      id_envio: 'ask-211101-t2',
      chat_id: rT1.chat.id,
      pergunta: "E quanto a mariana sant’anna e D'AVILA em NFD " + "MARIANA CONCEIÇÃO".normalize('NFD') + "?"
    }
  });

  const rawT1 = (chamadasIa[0] && chamadasIa[0].rawPayload) || '';
  const rawT2 = (chamadasIa[1] && chamadasIa[1].rawPayload) || '';
  const rawAmbos = rawT1 + '\n' + rawT2;
  const termosProibidosF1 = [
    'Mariana', 'MARIANA', 'mariana',
    'Conceição', 'CONCEIÇÃO', 'Conceicao', 'CONCEICAO', 'conceicao',
    'Sant', 'SANT', 'sant', 'Anna', 'ANNA', 'anna',
    'Roberto', 'ROBERTO', 'roberto',
    'Ávila', 'ÁVILA', 'Avila', 'AVILA', 'avila', 'ávila',
    'Yasmin', 'YASMIN', 'yasmin'
  ];
  const vazouF1 = termosProibidosF1.filter(t => rawAmbos.normalize('NFC').indexOf(t) !== -1);

  ok('F1 anonimização case-insensitive gi cobre 100% CAIXA ALTA, minúsculas, NFC/NFD, apóstrofos (Sant\'Anna / D\'Ávila), y e historico_conversa multi-turno (0 vazamentos)',
    rT1.ok === true && rT2.ok === true && chamadasIa.length === 2 && vazouF1.length === 0,
    vazouF1);

  const segredosLegados = ['SEGREDO_LEGADO_P_NUM_1', 'SEGREDO_LEGADO_P_STR_1', 'SEGREDO_LEGADO_P_SIM', 'SEGREDO_LEGADO_P_TRUE_UP'];
  const vazouPrivLeg = segredosLegados.filter(s => rawAmbos.indexOf(s) !== -1);
  ok('F2 filtro Privada endurecido bloqueia 100% de coerções legadas (p: 1, "1", "Sim", "TRUE")',
    vazouPrivLeg.length === 0, vazouPrivLeg);

  // F3: Inverso — cadastro na Controle em CAIXA ALTA ("BEATRIZ SANT'ANNA D'ÁVILA") e textos em Title Case / minúsculas
  const P4 = h.novoPaciente("BEATRIZ SANT'ANNA D'ÁVILA", 'beatriz.p4@exemplo.test');
  h.post({ acao: 'profSalvarSessao', token: tokProf, dados: { id: 'ses-211101-p4', sigla: P4, data: '2026-12-22', hora: '09:00', duracao_min: 50, modalidade: 'online' } });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-211101-p4', situacao: 'realizada' });
  h.post({
    acao: 'profSalvarNotas', token: tokProf, siglaPaciente: P4,
    dados: {
      sessao_id: 'ses-211101-p4', base: '', id_envio: 'env-nt-211101-p4', modelo: 'TCC',
      blocos: [{ k: 'summary', t: 'Síntese', h: "<p>Beatriz Sant'Anna D'Ávila (beatriz d'avila) trouxe relato semanal.</p>", p: false }]
    }
  });
  chamadasIa.length = 0;
  const rP4 = h.post({
    acao: 'profPerguntarProntuarioIa', token: tokProf, siglaPaciente: P4,
    dados: { id_envio: 'ask-211101-p4', pergunta: "Resumo de Beatriz Sant'Anna e beatriz d'avila" }
  });
  const rawP4 = (chamadasIa[0] && chamadasIa[0].rawPayload) || '';
  ok('F3 cadastro em CAIXA ALTA na Controle anonimiza 100% menções em Title Case e minúsculas com apóstrofo',
    rP4.ok === true && !/Beatriz|Sant|Anna|[ÁA]vila/i.test(rawP4.normalize('NFC')), rawP4.slice(0, 300));

  // F4: Preservação do segmento SICI <768::AID-JCLP2270510607> da BIS-11 em _escHigienizarFichaCatalogo_ (removendo tags HTML reais)
  const fichaBis = S(`_escHigienizarFichaCatalogo_({
    nome_completo: 'Barratt Impulsiveness Scale (BIS-11) <b>teste</b>',
    direcao_escore: 'maior_pior',
    validacao_br: 'Malloy-Diniz et al. (2010) <em>Revista</em> <script>evil()</script>',
    referencias: [
      'Patton, J. H., Stanford, M. S., & Barratt, E. S. (1995). Factor structure of the Barratt Impulsiveness Scale. <em>Journal of Clinical Psychology</em>, 51(6), 768–774. https://doi.org/10.1002/1097-4679(199511)51:6<768::AID-JCLP2270510607>3.0.CO;2-1'
    ]
  })`);
  const refBis0 = (fichaBis && fichaBis.referencias_verificadas && fichaBis.referencias_verificadas[0]) || '';
  ok('F4 _escHigienizarFichaCatalogo_ remove tags HTML reais (<em>, <b>, <script>) preservando 100% o SICI <768::AID-JCLP2270510607> da BIS-11',
    !!fichaBis &&
    !/<em>|<b>|<script>/i.test(JSON.stringify(fichaBis)) &&
    refBis0.indexOf('10.1002/1097-4679(199511)51:6<768::AID-JCLP2270510607>3.0.CO;2-1') !== -1,
    fichaBis);
});

console.log('\n' + (falhas === 0 ? 'RESULTADO: OK — ' + passo + '/' + passo + ' provas' : 'RESULTADO: ' + falhas + ' FALHA(S) em ' + passo + ' provas'));
process.exit(falhas === 0 ? 0 : 1);
