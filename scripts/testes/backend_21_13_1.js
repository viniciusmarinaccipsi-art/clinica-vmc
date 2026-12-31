/* Pacote 21.13.1 (v2 — Débitos 8.109/8.110 + Achados HT #10 e #11):
   Prova determinística e adversarial de backend e renderers puros de frontend:
   - A: Frente 3 (Achado #10 — n = 0 vs n = 1 Modo Transversal em profAnalisarEscalaIa):
        n = 0 recusa com codigo 'aplicacoes_insuficientes' e 0 chamadas Gemini;
        n = 1 aceita em modo_analise === 'transversal', cruza perfil dos itens respondidos
        (destacando Item 9 crítico de risco no PHQ-9 e impacto funcional) com notas públicas,
        evoluções CFP, metas GAS, sono (automonitoramento) e medicações (anamnese), exclui 100%
        de blocos Privada (b.p === true), Anotacoes_Comp e PII, proíbe inventar tendência longitudinal,
        persiste em ABA_ANALISES_ESCALAS e respeita input_hash;
   - B: Frente 3 (Achado #10 — n >= 2 Modo Longitudinal + Modalidade Autorrelato × Heteroavaliação):
        mistura criado_por ('paciente' vs 'profissional') invalida input_hash, sinaliza
        tem_mistura_modalidades: true, exige alerta explícito no prompt IA, suporta Batch -50% em n = 1
        e mantém sigilo 100% invisível ao paciente em lerEscalas e lerHistorico;
   - C: Frente 4 (Achado #11 — Redação em 3ª pessoa na visão profissional vs 2ª pessoa no paciente,
        ficha estruturada "Como interpretar?", botão "Baixar PDF" e séries/ticks inteiros nos gráficos SVG):
        prova em PHQ-9, GAD-7, PSS-10 e varredura nas 40 escalas de ESC_ESCALAS.
   Uso: node scripts/testes/backend_21_13_1.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real('2026-12-29T14:00:00-03:00').getTime();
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
const logServidor = [];
console.error = (...a) => logServidor.push(a.join(' '));
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, celula, linhaDe, abaPac, cab, ctrl, sProf, hashProf, planilhaDe, FILES, FOLDERS, pastaProfId })');

global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
global.MimeType = { PLAIN_TEXT: 'text/plain', PDF: 'application/pdf' };
S("PROPS.GEMINI_API_KEY = 'AIza-chave-teste-21131';");

const chamadasIa = [];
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
        getContentText: () => JSON.stringify({ name: 'batches/job_escala_21131' }),
        getHeaders: () => ({})
      };
    }

    if (u.indexOf('/batches/') !== -1) {
      if (metodo === 'delete') return { getResponseCode: () => 200, getContentText: () => '{}', getHeaders: () => ({}) };
      const respBatch = {
        sintese_trajetoria: 'Aplicação única (n = 1, linha de base) registrada em 28/12/2026 por Heteroavaliação / Em sessão (profissional), sem inferência de tendência longitudinal.',
        leitura_clinica_e_subescalas: 'Pontuação global 12/21 na faixa moderada do GAD-7, coerente com tensão relatada em sessão.',
        cautelas_psicometricas: 'Medida transversal única conduzida em sessão pelo profissional; requer novas coletas na mesma modalidade.',
        articulacao_terapeutica: [
          { titulo: 'Psicoeducação e manejo de preocupação', intervencao: 'Explorar gatilhos de ansiedade nas sessões.', nivel_evidencia: 'A' }
        ]
      };
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({
          name: 'batches/job_escala_21131',
          done: true,
          state: 'JOB_STATE_SUCCEEDED',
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

    const ehTransv = usr && usr.modo_analise === 'transversal';
    const respSync = ehTransv ? {
      sintese_trajetoria: 'Leitura transversal de aplicação única (n = 1, linha de base) em 20/12/2026 via Autorrelato (paciente), escore 18/27 (Depressão moderadamente grave), sem inferir tendência longitudinal.',
      leitura_clinica_e_subescalas: 'Destaque para pontuação positiva no Item 9 crítico de risco e fadiga associada à restrição de sono e ajuste medicamentoso recente.',
      cautelas_psicometricas: 'Medida pontual única (n = 1) em autorrelato; considerar sono irregular e medicação contínua antes de conclusões estáveis.',
      articulacao_terapeutica: [
        { titulo: 'Verificação direta de segurança e Ativação Comportamental', intervencao: 'Priorizar avaliação presencial/em sessão do Item 9 e rotina gradual.', nivel_evidencia: 'A' }
      ]
    } : {
      sintese_trajetoria: 'Entre 20/12/2026 (18 pontos, Autorrelato) e 28/12/2026 (11 pontos, Heteroavaliação em sessão), variação de -7 pontos com alerta explícito de mistura entre modalidades.',
      leitura_clinica_e_subescalas: 'Redução de intensidade global e ausência de pontuação no Item 9 na segunda medida.',
      cautelas_psicometricas: 'Série curta (N = 2) combinando Autorrelato (paciente) e Heteroavaliação / Em sessão (profissional); fontes distintas não são diretamente equivalentes sem ressalva clínica.',
      articulacao_terapeutica: [
        { titulo: 'Monitoramento padronizado na mesma modalidade', intervencao: 'Manter acompanhamento sistemático das metas nas próximas sessões.', nivel_evidencia: 'A' }
      ]
    };

    return {
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(respSync) }] } }]
      }),
      getHeaders: () => ({})
    };
  }
};

const tokProf = h.cracha('profissional', 'NP', 'PROF_NP', h.hashProf);
const P1 = h.novoPaciente('Helena Vasconcelos', 'helena.p1@exemplo.test');
const linP1 = h.linhaDe(h.abaPac, 'sigla', P1);
let idxGen = h.cab(h.abaPac).indexOf('genero');
if (idxGen === -1) { h.abaPac.getRange(1, h.cab(h.abaPac).length + 1).setValue('genero'); idxGen = h.cab(h.abaPac).indexOf('genero'); }
h.abaPac.getRange(linP1, idxGen + 1).setValue('F');
const hPac1 = S("gerarHashSenha('SenhaForte123!')");
h.abaPac.getRange(linP1, h.cab(h.abaPac).indexOf('senha_hash') + 1).setValue(hPac1);
S(`_gravarAceitePolitica_('${P1}', 'PROF_NP'); _memoZerar_();`);
const tokPac1 = h.cracha('paciente', P1, 'PROF_NP', hPac1);

console.log('\nA. Frente 3 (Achado #10): profAnalisarEscalaIa em n = 0 vs n = 1 (Modo Transversal, Item 9 PHQ-9, Prontuário & Sigilo)');
tenta('A', () => {
  const srcCod = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const srcIdx = fs.readFileSync(path.join(__dirname, '..', '..', 'index-dev.html'), 'utf8');
  const srcArq = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'arquitetura.md'), 'utf8');
  const l2Idx = (srcIdx.split(/\r?\n/)[1] || '');
  const secArq21131 = srcArq.indexOf('## Pacote 21.13.1') >= 0 ? srcArq.slice(srcArq.indexOf('## Pacote 21.13.1')) : '';
  const reEmoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  ok('A0 VERSAO_PACOTE >= 21.13.1, paridade linha 2 index-dev.html, docs/arquitetura.md sem emoji/termo vetado, 151 ações e 12 abas',
    /^(21\.(13\.([1-9]|\d{2})|1[4-9]\.\d+|[2-9]\d\.\d+)|2[2-9]\.\d+)(\.\d+)?$/.test(S('VERSAO_PACOTE')) &&
    /Pacote 21\.13\.1 \(\d{2}\/\d{2}\/\d{4}\)/.test(l2Idx) &&
    secArq21131.length > 200 &&
    !reEmoji.test(secArq21131) &&
    !/\bconsultas?\b/i.test(secArq21131) &&
    (srcCod.match(/\n      case '/g) || []).length === 153 &&
    S('_loteProntuario_()').length === 12,
    { vp: S('VERSAO_PACOTE') });

  chamadasIa.length = 0;

  // A1: n = 0 -> recusa controlada
  const rZero = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'PHQ-9', modo: 'agora', id_envio: 'esca-zero-01' }
  });
  ok('A1 n = 0 aplicações recusa com codigo: aplicacoes_insuficientes e 0 chamadas Gemini',
    rZero.ok === false && rZero.codigo === 'aplicacoes_insuficientes' && chamadasIa.length === 0, rZero);

  // Prepara contexto clínico no prontuário de P1: Anamnese (medicação), Automonitoramento (sono), Sessão (Nota pública + Privada + Evolução CFP), GAS
  h.post({
    acao: 'salvarAnamnese', token: tokPac1, sigla: P1,
    dados: {
      id_envio: 'anam-21131-1', versao_formulario: 'v1',
      nome_completo: 'Helena Vasconcelos', cpf: '111.222.333-44',
      medicacao_psico: 'Sim', medicacao_psico_atual: 'Sertralina 50mg iniciada há 10 dias',
      complicacoes_clinicas: 'Hipotireoidismo em acompanhamento'
    }
  });
  h.post({
    acao: 'salvarAutomonitoramento', token: tokPac1, sigla: P1,
    dados: {
      id_envio: 'auto-21131-1', versao_formulario: 'v1',
      data_registro: '2026-12-19', hora_registro: '22:15', humor_nivel: 2,
      situacao: 'Noite com insônia fragmentada (4h de sono) após prazo intenso no trabalho.',
      pensamentos: 'Receio de não dar conta das entregas.', emocao_principal: 'Exaustão', emocao_intensidade: 8
    }
  });
  h.post({
    acao: 'profSalvarSessao', token: tokProf,
    dados: { id: 'ses-21131-1', sigla: P1, data: '2026-12-19', hora: '15:00', duracao_min: 50, modalidade: 'online' }
  });
  h.post({ acao: 'profMarcarSituacao', token: tokProf, id: 'ses-21131-1', situacao: 'realizada' });
  h.post({
    acao: 'profSalvarNotas', token: tokProf, siglaPaciente: P1,
    dados: {
      sessao_id: 'ses-21131-1', base: '', id_envio: 'nt-21131-1', modelo: 'TCC',
      blocos: [
        { k: 'summary', t: 'Síntese', h: '<p>Relatou privação de sono importante nesta semana e adaptação inicial à medicação.</p>', p: false },
        { k: 'priv', t: 'Nota privada', h: '<p>SEGREDO_ESTRITAMENTE_PRIVADO_21131 jamais pode ir ao prompt</p>', p: true }
      ]
    }
  });
  h.post({
    acao: 'profSalvarEvolucao', token: tokProf, siglaPaciente: P1,
    dados: {
      sessao_id: 'ses-21131-1', base: '', id_envio: 'evo-21131-1', tipo: 'Acompanhamento',
      campos: {
        demanda: 'Sobrecarga ocupacional e irregularidade do ciclo sono-vigília.',
        evolucao: 'Discussão de higiene do sono e manejo cognitivo.',
        procedimentos: 'Psicoeducação e reestruturação cognitiva.'
      }
    }
  });
  const rGas = h.post({
    acao: 'profSalvarPlanoGas', token: tokProf, siglaPaciente: P1,
    dados: {
      id: 'pl-gas-21131-1', operacao: 'salvar', id_envio: 'gas-21131-1', titulo: 'Regularização de rotina e humor',
      data_inicio: '2026-12-19', data_alvo: '2027-02-19',
      metas: [{
        id: 'meta-21131-1', titulo: 'Rotina de desaceleração noturna', nivel_inicial: -1,
        n_m2: '0–1 noite/sem', n_m1: '2 noites/sem', n_0: '4 noites/sem', n_p1: '5–6 noites/sem', n_p2: '7 noites/sem'
      }]
    }
  });
  ok('A2 contexto clínico transversal preparado (Anamnese, Sono, Notas públicas + Privada, Evolução CFP e GAS)', rGas.ok === true, rGas);

  // Aplica 1 única PHQ-9 como Autorrelato do paciente (salvarEscala) com Item 9 = 2 (alerta de risco!)
  const rEsc1 = h.post({
    acao: 'salvarEscala', token: tokPac1, sigla: P1,
    dados: {
      id_envio: 'phq-pac-1', versao_formulario: 'v1', instrumento: 'PHQ-9', data_aplicacao: '2026-12-20',
      item_01: 2, item_02: 2, item_03: 3, item_04: 3, item_05: 1, item_06: 2, item_07: 2, item_08: 1, item_09: 2,
      item_funcional: 2, item_funcional_texto: 'Muito difícil'
    }
  });
  ok('A3 1ª aplicação PHQ-9 salva pelo paciente (Autorrelato, escore 18, Item 9 = 2 com alerta_risco_flag=SIM)',
    rEsc1.ok === true && rEsc1.escores && rEsc1.escores.escore_total === 18 && rEsc1.escores.alerta_risco_flag === 'SIM', rEsc1);

  // Chama profAnalisarEscalaIa com n = 1!
  const rN1 = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'PHQ-9', modo: 'agora', id_envio: 'esca-phq-n1' }
  });
  const callN1 = chamadasIa[chamadasIa.length - 1];
  ok('A4 profAnalisarEscalaIa aceita n = 1 em modo_analise="transversal" e persiste em Analises_Escalas',
    rN1.ok === true && rN1.reaproveitada === false &&
    rN1.analise && rN1.analise.modo_analise === 'transversal' &&
    rN1.analise.total_aplicacoes_na_analise === 1 &&
    rN1.analises_escalas && rN1.analises_escalas['PHQ-9'], rN1);

  ok('A5 prompt transversal (n = 1) exige declaração de aplicação única, proíbe tendência longitudinal e destaca Item 9 crítico + modalidade Autorrelato',
    callN1 && callN1.usr.modo_analise === 'transversal' &&
    /aplicação única \(`n = 1`/i.test(callN1.inst) &&
    /ESTRITAMENTE PROIBIDO inventar, sugerir ou inferir melhora, piora/i.test(callN1.inst) &&
    callN1.usr.serie_aplicacoes.length === 1 &&
    callN1.usr.serie_aplicacoes[0].modalidade_aplicacao === 'Autorrelato (paciente)' &&
    callN1.usr.serie_aplicacoes[0].alerta_risco_flag === true &&
    Array.isArray(callN1.usr.perfil_itens_aplicacao_unica.itens_criticos_risco_acionados) &&
    callN1.usr.perfil_itens_aplicacao_unica.itens_criticos_risco_acionados.some(x => x.item === 'Item 9' && x.valor_registrado === 2),
    callN1 && callN1.usr);

  ok('A6 contexto transversal cruza notas públicas, evolução CFP, GAS, sono e medicações, excluindo 100% de Privada e PII',
    callN1 &&
    callN1.usr.contexto_clinico_prontuario &&
    callN1.usr.contexto_clinico_prontuario.notas_publicas_sessoes_recentes.length === 1 &&
    callN1.usr.contexto_clinico_prontuario.evolucoes_cfp_recentes.length === 1 &&
    callN1.usr.contexto_clinico_prontuario.metas_gas_ativas.length === 1 &&
    callN1.usr.contexto_clinico_prontuario.confundidores_e_contexto_recente.automonitoramento_recente.length === 1 &&
    /Sertralina/i.test(JSON.stringify(callN1.usr.contexto_clinico_prontuario.confundidores_e_contexto_recente.anamnese_clinica_sono_medicacoes_contexto)) &&
    !/SEGREDO_ESTRITAMENTE_PRIVADO_21131/.test(callN1.rawPayload) &&
    !/Helena|Vasconcelos|111\.222\.333-44/i.test(callN1.rawPayload));

  // Trava input_hash em n = 1
  const nCallsAntes = chamadasIa.length;
  const rN1Reuso = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'PHQ-9', modo: 'agora', id_envio: 'esca-phq-n1-reuso' }
  });
  ok('A7 segunda chamada em n = 1 sem alterações devolve reaproveitada:true com 0 chamadas extras ao Gemini',
    rN1Reuso.ok === true && rN1Reuso.reaproveitada === true && chamadasIa.length === nCallsAntes);
});

console.log('\nB. Frente 3 (Achado #10): n >= 2 Longitudinal, Mistura Autorrelato × Heteroavaliação, input_hash por criado_por, Batch -50% e Sigilo');
tenta('B', () => {
  // 2ª aplicação de PHQ-9 registrada pelo PROFISSIONAL em sessão (profCriarEscala -> criado_por = 'profissional')
  const rEsc2 = h.post({
    acao: 'profCriarEscala', token: tokProf, siglaPaciente: P1,
    dados: {
      id_envio: 'phq-prof-2', instrumento: 'PHQ-9', data_aplicacao: '2026-12-28',
      item_01: 1, item_02: 1, item_03: 2, item_04: 2, item_05: 1, item_06: 1, item_07: 2, item_08: 1, item_09: 0,
      item_funcional: 1, item_funcional_texto: 'Um pouco difícil'
    }
  });
  ok('B1 2ª aplicação PHQ-9 criada pelo profissional em sessão (Heteroavaliação, escore 11)', rEsc2.ok === true, rEsc2);

  const nAntesN2 = chamadasIa.length;
  const rN2 = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'PHQ-9', modo: 'agora', id_envio: 'esca-phq-n2' }
  });
  const callN2 = chamadasIa[chamadasIa.length - 1];
  ok('B2 n = 2 migra automaticamente para modo_analise="longitudinal", sinaliza tem_mistura_modalidades=true e alerta no prompt',
    rN2.ok === true && rN2.reaproveitada === false && chamadasIa.length === nAntesN2 + 1 &&
    rN2.analise.modo_analise === 'longitudinal' &&
    rN2.analise.tem_mistura_modalidades === true &&
    callN2.usr.modalidades_na_serie.total_autorrelato_paciente === 1 &&
    callN2.usr.modalidades_na_serie.total_heteroavaliacao_profissional === 1 &&
    callN2.usr.modalidades_na_serie.tem_mistura_modalidades === true &&
    callN2.usr.serie_aplicacoes[0].modalidade_aplicacao === 'Autorrelato (paciente)' &&
    callN2.usr.serie_aplicacoes[1].modalidade_aplicacao === 'Heteroavaliação / Em sessão (profissional)' &&
    /ALERTE EXPLICITAMENTE/i.test(callN2.inst) &&
    /Autorrelato \(paciente\)/i.test(callN2.inst) &&
    /Heteroavaliação \/ Em sessão \(profissional\)/i.test(callN2.inst) &&
    /:AP;.*:HP$/.test(rN2.analise.serie_assinatura),
    { analise: rN2.analise, mod: callN2 && callN2.usr && callN2.usr.modalidades_na_serie });

  // B3: Prova de que criado_por faz parte do input_hash (mudar criado_por na planilha invalida o cache!)
  const hashAntesMod = rN2.registro_analise.input_hash;
  const abaEsc = h.planilhaDe(P1).getSheetByName('Escalas');
  const idxCriadoPor = h.cab(abaEsc).indexOf('criado_por');
  // Muda a 2ª linha de dados (linha 3 da planilha, 1-based) de 'profissional' para '' (autorrelato)
  abaEsc.getRange(3, idxCriadoPor + 1).setValue('');
  S('_memoZerar_();');
  const nAntesTrocaMod = chamadasIa.length;
  const rN2SemMistura = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'PHQ-9', modo: 'agora', id_envio: 'esca-phq-n2-mod' }
  });
  ok('B3 alterar criado_por invalida input_hash (zero cache obsoleto) e recalcula tem_mistura_modalidades=false',
    rN2SemMistura.ok === true && rN2SemMistura.reaproveitada === false &&
    chamadasIa.length === nAntesTrocaMod + 1 &&
    rN2SemMistura.registro_analise.input_hash !== hashAntesMod &&
    rN2SemMistura.analise.tem_mistura_modalidades === false);

  // B4: Batch -50% em n = 1 (GAD-7 aplicada em sessão pelo profissional)
  h.post({
    acao: 'profCriarEscala', token: tokProf, siglaPaciente: P1,
    dados: {
      id_envio: 'gad-prof-1', instrumento: 'GAD-7', data_aplicacao: '2026-12-28',
      item_01: 2, item_02: 2, item_03: 2, item_04: 2, item_05: 1, item_06: 2, item_07: 1,
      item_funcional: 1, item_funcional_texto: 'Um pouco difícil'
    }
  });
  const rBatch1 = h.post({
    acao: 'profAnalisarEscalaIa', token: tokProf, siglaPaciente: P1,
    dados: { instrumento: 'GAD-7', modo: 'segundo_plano', id_envio: 'esca-gad-batch-n1' }
  });
  const rPoll1 = h.post({
    acao: 'profConsultarBatchIA', token: tokProf, siglaPaciente: P1,
    dados: { sessao_id: rBatch1.sessao_id, alvo: 'escala_analise', job_id: rBatch1.job_id, consumir: true }
  });
  ok('B4 Batch -50% funciona em n = 1 (GAD-7 transversal) e grava modo_analise="transversal" em Analises_Escalas',
    rBatch1.ok === true && rBatch1.estado === 'processando' &&
    rPoll1.ok === true && rPoll1.estado === 'pronto' &&
    rPoll1.analise && rPoll1.analise.modo_analise === 'transversal' &&
    rPoll1.analises_escalas && rPoll1.analises_escalas['GAD-7'],
    { rBatch1, rPoll1 });

  // B5: Sigilo 100% invisível ao paciente
  const escPac = h.post({ acao: 'lerEscalas', token: tokPac1 });
  const histPac = h.post({ acao: 'lerHistorico', token: tokPac1 });
  ok('B5 lerEscalas e lerHistorico do paciente permanecem 100% sem acesso a Analises_Escalas',
    escPac.ok === true && escPac.analises_escalas === undefined &&
    JSON.stringify(escPac).indexOf('sintese_trajetoria') === -1 &&
    histPac.ok === true && histPac.analises_escalas === undefined &&
    JSON.stringify(histPac).indexOf('sintese_trajetoria') === -1);
});

console.log('\nC. Frente 4 (Achado #11): Redação em 3ª Pessoa no Modo Profissional vs 2ª Pessoa no Paciente + Como interpretar? + Gráficos SVG');
tenta('C', () => {
  const htmlPath = path.join(__dirname, '..', '..', 'index-dev.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = [];
  const rxScr = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = rxScr.exec(html)) !== null) scripts.push(m[1]);
  const fullJs = scripts.join('\n');

  // Carrega o frontend real em sandbox controlado para testar escRenderizarConteudoResultado, rrMontarHtmlComoInterpretar_ e escSvgGraficoEditorial_
  const domEls = {};
  const makeEl = () => ({
    innerHTML: '', textContent: '', value: '', style: {}, dataset: {},
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    setAttribute(){}, getAttribute(){ return null; }, addEventListener(){},
    querySelector(){ return null; }, querySelectorAll(){ return []; }, focus(){}
  });
  const ctx = {
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Error, parseInt, parseFloat, isNaN, isFinite,
    encodeURIComponent, decodeURIComponent,
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    requestAnimationFrame: () => 1,
    addEventListener(){},
    removeEventListener(){},
    location: { href: 'http://localhost/index-dev.html', search: '', hash: '', pathname: '/index-dev.html' },
    history: { replaceState(){}, pushState(){} },
    navigator: { userAgent: 'node-test', clipboard: { writeText: async () => {} } },
    localStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} },
    sessionStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} },
    matchMedia: () => ({ matches: false, addEventListener(){} }),
    getComputedStyle: () => ({ getPropertyValue: () => '#4C4A8F' }),
    CSS: { escape: s => String(s) },
    DOMParser: class {
      parseFromString(str) {
        return { body: { textContent: String(str || '').replace(/<[^>]*>/g, ''), childNodes: [] } };
      }
    },
    document: {
      body: makeEl(),
      documentElement: makeEl(),
      activeElement: null,
      contains: () => true,
      addEventListener(){},
      createElement: () => makeEl(),
      getElementById: id => { if (!domEls[id]) domEls[id] = makeEl(); return domEls[id]; },
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fullJs + '\n;globalThis.__ESC = ESC_ESCALAS; globalThis.__HIST = ESC_HIST_STATE;', ctx);

  const ESC = ctx.__ESC;
  const rxProibidoProf = /Traga este resultado|Você indicou|Você não|Seu terapeuta|seu terapeuta|seu psicólogo|sua próxima sessão|Ver minhas respostas|Seu escore:|Seu resultado nesta aplicação/i;

  const regPhq = {
    instrumento: 'PHQ-9', data_aplicacao: '2026-12-20', timestamp: '2026-12-20T14:30:00.000Z',
    escore_total: 18, faixa: 'Depressão moderadamente grave', criado_por: '',
    alerta_risco_flag: 'SIM', alerta_risco_item: 'PHQ9_item9', alerta_risco_valor: 2,
    item_01: 2, item_02: 2, item_03: 3, item_04: 3, item_05: 1, item_06: 2, item_07: 2, item_08: 1, item_09: 2,
    item_funcional: 2, item_funcional_texto: 'Muito difícil', tempo_preenchimento_seg: 95
  };
  const regGad = {
    instrumento: 'GAD-7', data_aplicacao: '2026-12-28', timestamp: '2026-12-28T16:10:00.000Z',
    escore_total: 12, faixa: 'Ansiedade moderada', criado_por: 'profissional',
    alerta_risco_flag: 'NAO',
    item_01: 2, item_02: 2, item_03: 2, item_04: 2, item_05: 1, item_06: 2, item_07: 1,
    item_funcional: 1, item_funcional_texto: 'Um pouco difícil'
  };
  const regPss = {
    instrumento: 'PSS-10', data_aplicacao: '2026-12-28', timestamp: '2026-12-28T17:00:00.000Z',
    escore_total: 22, faixa: 'Estresse moderado', criado_por: 'profissional',
    item_01: 2, item_02: 3, item_03: 3, item_04: 1, item_05: 1, item_06: 2, item_07: 2, item_08: 1, item_09: 2, item_10: 2
  };

  // Modo PROFISSIONAL
  ctx.PROF_SESSAO = { token: 'tok-prof', nome: 'Dr. Teste' };
  ctx.__HIST.visaoProfissional = true;
  const htmlProfPhq = ctx.escRenderizarConteudoResultado(regPhq, ESC['PHQ-9'], 'historico', { ordinalTexto: 'Esta foi sua <strong>2ª aplicação</strong> — a última dela foi <strong>há 8 dias</strong>.' });
  const htmlProfGad = ctx.escRenderizarConteudoResultado(regGad, ESC['GAD-7'], 'historico', null);
  const htmlProfPss = ctx.escRenderizarConteudoResultado(regPss, ESC['PSS-10'], 'historico', null);

  ok('C1 modo profissional em PHQ-9, GAD-7 e PSS-10 elimina 100% da redação de 2ª pessoa',
    !rxProibidoProf.test(htmlProfPhq) && !rxProibidoProf.test(htmlProfGad) && !rxProibidoProf.test(htmlProfPss),
    { phq: rxProibidoProf.exec(htmlProfPhq), gad: rxProibidoProf.exec(htmlProfGad), pss: rxProibidoProf.exec(htmlProfPss) });

  ok('C2 modo profissional exibe 3ª pessoa ("Impacto funcional relatado:", "Orientação clínica:", "Ver respostas do instrumento"), selos de modalidade e botões "Como interpretar?" + "Baixar PDF"',
    htmlProfPhq.indexOf('Impacto funcional relatado:') !== -1 &&
    htmlProfPhq.indexOf('Orientação clínica:') !== -1 &&
    htmlProfPhq.indexOf('Ver respostas do instrumento') !== -1 &&
    htmlProfPhq.indexOf('Autorrelato (paciente)') !== -1 &&
    htmlProfGad.indexOf('Heteroavaliação / Em sessão (profissional)') !== -1 &&
    htmlProfGad.indexOf('id="escResBtnInterpretar"') !== -1 &&
    htmlProfGad.indexOf('Como interpretar?') !== -1 &&
    htmlProfGad.indexOf('id="escResBtnPdf"') !== -1 &&
    htmlProfGad.indexOf('Baixar PDF') !== -1);

  // Varredura exaustiva sobre TODAS as 40 escalas no modo profissional!
  let falhas40 = [];
  for (const cod of Object.keys(ESC)) {
    const d = ESC[cod];
    const regSint = {
      instrumento: cod, data_aplicacao: '2026-12-28', timestamp: '2026-12-28T15:00:00.000Z',
      escore_total: d.escoreMax ? Math.round(d.escoreMax * 0.6) : 12,
      escore_depressao: 14, escore_ansiedade: 12, escore_estresse: 16,
      escore_precontemplacao: 12, escore_contemplacao: 24, escore_acao: 20, escore_manutencao: 18, escore_prontidao: 8.3,
      alerta_risco_flag: 'SIM', item_01: 2, item_02: 3,
      item_funcional_texto: d.itemFuncional ? 'Um pouco difícil' : '',
      criado_por: 'profissional'
    };
    const h40 = ctx.escRenderizarConteudoResultado(regSint, d, 'historico', null);
    if (rxProibidoProf.test(h40)) falhas40.push(cod + ': ' + rxProibidoProf.exec(h40)[0]);
  }
  ok('C3 varredura exaustiva nas 40 escalas do catálogo no modo profissional tem ZERO ocorrências de 2ª pessoa',
    falhas40.length === 0, falhas40);

  // Modo PACIENTE (100% preservado em 2ª pessoa!)
  ctx.PROF_SESSAO = null;
  ctx.__HIST.visaoProfissional = false;
  const htmlPacPhq = ctx.escRenderizarConteudoResultado(regPhq, ESC['PHQ-9'], 'historico', null);
  const htmlPacGad = ctx.escRenderizarConteudoResultado(regGad, ESC['GAD-7'], 'historico', null);
  const htmlPacPss = ctx.escRenderizarConteudoResultado(regPss, ESC['PSS-10'], 'historico', null);

  ok('C4 modo paciente preserva 100% a redação acolhedora em 2ª pessoa ("Traga este resultado" / "Você indicou" / "Ver minhas respostas" / "Você não está sozinho(a)")',
    /Você não está sozinho\(a\)/.test(htmlPacPhq) &&
    /Você indicou que os problemas/.test(htmlPacPhq) &&
    /Traga este resultado/.test(htmlPacGad) &&
    /Ver minhas respostas/.test(htmlPacGad) &&
    /Seu escore indica/.test(htmlPacPss) &&
    htmlPacGad.indexOf('escResBtnInterpretar') === -1);

  // Ficha estruturada "Como interpretar?"
  const fichaGad = ctx.rrMontarHtmlComoInterpretar_('GAD-7', ESC['GAD-7']);
  const fichaBis = ctx.rrMontarHtmlComoInterpretar_('BIS-11', ESC['BIS-11']);
  ok('C5 ficha "Como interpretar?" exibe as 3 seções numeradas obrigatórias e preserva DOIs SICI (<768::...> da BIS-11, VAC-023)',
    fichaGad.indexOf('1. Estrutura do instrumento') !== -1 &&
    fichaGad.indexOf('2. Dimensão avaliada') !== -1 &&
    fichaGad.indexOf('3. Pontuação, faixas de interpretação e referências publicadas') !== -1 &&
    fichaBis.indexOf('%3C768::AID-JCLP2270510607%3E') !== -1);

  // Gráfico SVG Editorial com série mista Autorrelato + Heteroavaliação e ticks inteiros limpos
  const regsMisto = [
    Object.assign({}, regPhq, { data_aplicacao: '2026-12-10', escore_total: 20, criado_por: '' }),
    Object.assign({}, regPhq, { data_aplicacao: '2026-12-20', escore_total: 18, criado_por: '' }),
    Object.assign({}, regPhq, { data_aplicacao: '2026-12-24', escore_total: 14, criado_por: 'profissional' }),
    Object.assign({}, regPhq, { data_aplicacao: '2026-12-28', escore_total: 11, criado_por: 'profissional' })
  ];
  const grafPhq = ctx.escPainelGraficos_(ESC['PHQ-9'], regsMisto)[0];
  const svgMisto = ctx.escSvgGraficoEditorial_('PHQ-9', ESC['PHQ-9'], grafPhq, regsMisto, true);
  const legMista = ctx.escLegendaGraficoPdfHtml_(grafPhq, regsMisto, true);
  const ticksEixoY = ctx.escTicksEixoYPdf_(0, 27, true);
  // Testa também 2 Autorrelato + 1 Heteroavaliação (sem linha horizontal espúria de ponto único!)
  const svgMisto2x1 = ctx.escSvgGraficoEditorial_('PHQ-9', ESC['PHQ-9'], grafPhq, regsMisto.slice(0, 3), true);
  ok('C6 gráfico SVG editorial separa séries Autorrelato (circle) × Heteroavaliação (polygon/losango tracejado), sem linha horizontal espúria em ponto isolado e com ticks Y 100% inteiros',
    svgMisto.indexOf('<circle ') !== -1 &&
    svgMisto.indexOf('<polygon ') !== -1 &&
    svgMisto.indexOf('stroke-dasharray="5 3"') !== -1 &&
    svgMisto2x1.indexOf('stroke-dasharray="4 3"') === -1 &&
    legMista.indexOf('Autorrelato (paciente)') !== -1 &&
    legMista.indexOf('Heteroavaliação (profissional)') !== -1 &&
    ticksEixoY.every(v => Number.isInteger(v)));

  // C7: Polimento P2-01 e P2-02 ("Perfil da Aplicação — " em n = 1 vs "Trajetória Longitudinal — " em n >= 2 e mensagens de erro coerentes)
  let seqSec = 0;
  const nSecFn = () => String(++seqSec).padStart(2, '0');
  const secPdfN1 = ctx.escSecoesInstrumentoEditorial_('GAD-7', ESC['GAD-7'], [regGad], nSecFn, true, false, P1, regGad, []).join('\n');
  seqSec = 0;
  const secPdfN4 = ctx.escSecoesInstrumentoEditorial_('PHQ-9', ESC['PHQ-9'], regsMisto, nSecFn, true, false, P1, regsMisto[3], []).join('\n');
  const srcCod = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8');
  ok('C7 PDF editorial usa "Perfil da Aplicação — " em n = 1 vs "Trajetória Longitudinal — " em n >= 2 e Código.js usa "A resposta da interpretação clínica..."',
    secPdfN1.indexOf('Perfil da Aplicação — GAD-7') !== -1 &&
    secPdfN1.indexOf('Trajetória Longitudinal — GAD-7') === -1 &&
    secPdfN4.indexOf('Trajetória Longitudinal — PHQ-9') !== -1 &&
    srcCod.indexOf('A resposta da interpretação clínica veio incompleta.') !== -1 &&
    srcCod.indexOf('A resposta da interpretação clínica da escala veio incompleta.') !== -1);
});

console.log('\nRESULTADO: ' + (falhas === 0 ? 'OK' : 'FALHOU (' + falhas + ')') + ' — ' + (passo - falhas) + '/' + passo + ' provas');
process.exit(falhas ? 1 : 0);
