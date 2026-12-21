/* Pacote 21.8.2 (OS-4B) — Contratos de backend:
   - A: Baseline 21.8.2, 146 ações no doPost e 12 abas em _loteProntuario_() preservadas;
   - B: Camada 2 aditiva nas Metas GAS:
        (a) subrelato_condicional em profSalvarPlanoGas (criar, editar, duplicar) e lerMinhasMetas (0 vazamento de -2..+2 ou T-Score);
        (b) detalhe_condicional em profRegistrarRespostaGas e salvarRespostaGas, limpeza automática quando nota === +2 (opção 4),
            invariância 100% de _gasTScore_ (w = 1, rho = 0.3), ausência de vazamento em carry-forward, e propagação para IA;
   - C: Motor matemático puro qdrGradeCalcularSemana_:
        distinção '?' vs '0', 7/7 = '?' -> nota = null ('–'), 4 dias 70 mg + 3 dias 140 mg -> Nota 5,7 e Nível GAS 0,
        mapeamento 0 | 1–2 | 3–4 | 5–6 | 7 -> -2 | -1 | 0 | +1 | +2 e picoRotulo;
   - D: Grade Semanal Reativa (Seg..Dom) em Quadros_Clinicos (modelo: 'grade_semanal'):
        profSalvarQuadro (criar, editar, duplicar), lerMeuQuadro (ocultando notas_terapeuta e vínculos internos GAS),
        salvarMeuQuadro (blindagem Trava 1 impedindo paciente de alterar config, preservando semana_atual e 210 mg / 3 cp
        ao editar historico_semanas, rejeitando ano inválido 20206-12-13 e cumprindo lembrete quadros).
   Uso: node scripts/testes/backend_21_8_2.js */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARNES = path.join(__dirname, 'backend_18_10a.js');
const MARCA = "console.log('C. controle_id');";
const Real = Date;
let AGORA = new Real(2026, 11, 20, 21, 30, 0).getTime(); // 20/12/2026 21:30 BRT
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
    console.log('  FALHA ' + nome + (det !== undefined ? ' — ' + JSON.stringify(det).slice(0, 500) : ''));
  }
}
function tenta(bloco, fn) {
  try { fn(); } catch (e) { falhas++; console.log('  FALHA ' + bloco + ' (exceção) — ' + ((e && e.stack) || e)); }
}

const fonteArnes = fs.readFileSync(ARNES, 'utf8');
const corte = fonteArnes.indexOf(MARCA);
if (corte === -1) throw new Error('Marca não encontrada em backend_18_10a.js');
const logServidor = [];
console.error = (...a) => logServidor.push(a.join(' '));
const S = new Function('require', '__dirname', 'Date', fonteArnes.slice(0, corte) + '\nreturn s => eval(s);')(require, __dirname, DataFixa);
const h = S('({ post, cracha, novoPaciente, celula, linhaDe, abaPac, cab, ctrl, sProf, hashProf, FILES })');

global.Utilities.computeDigest = (alg, txt) =>
  Array.from(crypto.createHash('sha256').update(String(txt), 'utf8').digest()).map(b => (b > 127 ? b - 256 : b));
global.Utilities.DigestAlgorithm = { SHA_256: 'SHA_256' };
S("PROPS.GEMINI_API_KEY = 'AIza-chave-teste-2182';");

let ultimoPayloadGemini = null;
global.UrlFetchApp = {
  fetch: (url, opts) => {
    try { ultimoPayloadGemini = JSON.parse((opts && opts.payload) || '{}'); } catch (e) { ultimoPayloadGemini = null; }
    const respostaIa = {
      sintese_geral: 'Evolução consistente do plano de metas com acompanhamento comportamental.',
      analise_por_meta: [{ ordem: 1, titulo: 'Adesão diária', analise: 'Avanço gradual com redução dos picos nos dias fora da meta.' }],
      tendencias_padroes: 'Melhora associada ao controle ambiental e encerramento laboral no horário.',
      recomendacoes_clinicas: [{ titulo: 'Controle de estímulos', intervencao: 'Manter rotina de guarda fora do quarto.', nivel_evidencia: 'A' }]
    };
    return {
      getResponseCode: () => 200,
      getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(respostaIa) }] } }] }),
      getHeaders: () => ({})
    };
  }
};

let seqId = 1;
const uid = p => (p || 'id') + '-2182-' + (seqId++);
const tokProf = h.cracha('profissional', 'NP', h.sProf.profissional_id, h.hashProf);
const P1 = h.novoPaciente('Camila Autorregulacao Teste', 'pac82a@exemplo.test');
const tokPac = h.cracha('paciente', P1, h.sProf.profissional_id, h.celula(h.abaPac, h.linhaDe(h.abaPac, 'sigla', P1), 'senha_hash'));

console.log('\nA. Baseline Pacote 21.8.2 (OS-4B)');
tenta('A', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'Código.js'), 'utf8').replace(/\r\n/g, '\n');
  const cat = S('QDR_CATALOGO_MODELOS');
  ok('A1 VERSAO_PACOTE >= 21.8.2, 146 ações no doPost e 12 abas em _loteProntuario_() preservadas',
    /^(21\.(8\.([2-9]|\d{2})|9\.\d+|\d{2}\.\d+)|2[2-9]\.\d+)(\.\d+)?$/.test(S('VERSAO_PACOTE')) &&
    (src.match(/\n      case '/g) || []).length === 146 &&
    S('_loteProntuario_()').length === 12);
  ok('A2 QDR_CATALOGO_MODELOS registra grade_semanal na categoria Monitoramento com referências primárias',
    !!cat.grade_semanal &&
    cat.grade_semanal.categoria === 'Monitoramento' &&
    cat.grade_semanal.ref.indexOf('Bard-Pondarré') !== -1);
});

console.log('\nB. Parte A — subrelato_condicional e detalhe_condicional nas Metas GAS (KEEP-10 + KEEP-11)');
let planoId = 'gas-2182-plano1';
tenta('B', () => {
  const metasCriar = [
    {
      id: planoId + '-m1',
      titulo: 'Adesão ao limite diário prescrito',
      nivel_inicial: -1,
      n_m2: 'Em 0 dias na semana mantenho o limite combinado (7 dias fora da meta).',
      n_m1: 'Em 1 ou 2 dias na semana mantenho o limite combinado (5 ou 6 dias fora da meta).',
      n_0: 'Em 3 ou 4 dias na semana mantenho o limite combinado (3 ou 4 dias fora da meta).',
      n_p1: 'Em 5 ou 6 dias na semana mantenho o limite combinado (1 ou 2 dias fora da meta).',
      n_p2: 'Em 7 dias na semana mantenho o limite combinado (0 dias fora da meta — controle total).',
      subrelato_condicional: {
        ativo: true,
        polaridade: 'direta',
        niveis_gatilho: [-2, -1, 0, 1],
        pergunta_intensidade: 'Nos dias fora da meta, qual foi a maior quantidade?',
        opcoes_intensidade: ['2 comprimidos (140 mg)', '3 comprimidos (210 mg)', '4 comprimidos (280 mg)', '5+ comprimidos (350 mg+)'],
        pergunta_contexto: 'Horário predominante da última dose',
        opcoes_contexto: ['Até 14h', '14h–16h', 'Após 16h']
      }
    },
    {
      id: planoId + '-m2',
      titulo: 'Controle noturno sem medicação de resgate',
      nivel_inicial: -1,
      n_m2: 'Em 7 noites na semana registro uso noturno fora do combinado (0 noites livres).',
      n_m1: 'Em 5 ou 6 noites na semana registro uso noturno fora do combinado (1 ou 2 noites livres).',
      n_0: 'Em 3 ou 4 noites na semana registro uso noturno fora do combinado (3 ou 4 noites livres).',
      n_p1: 'Em 1 ou 2 noites na semana registro uso noturno fora do combinado (5 ou 6 noites livres).',
      n_p2: 'Em 0 noites na semana registro uso noturno fora do combinado (7 noites livres — controle total).',
      subrelato_condicional: {
        ativo: true,
        polaridade: 'inversa',
        niveis_gatilho: [-2, -1, 0, 1],
        pergunta_intensidade: 'Nas noites com uso, qual foi a maior quantidade?',
        opcoes_intensidade: ['1 comprimido (5 mg)', '2 comprimidos (10 mg)', '3 comprimidos (15 mg)', '4+ comprimidos (20 mg+)'],
        pergunta_contexto: 'Onde ficou guardado',
        opcoes_contexto: ['Fora do quarto', 'No quarto', 'Não tinha em casa']
      }
    }
  ];

  const rCriar = h.post({
    acao: 'profSalvarPlanoGas',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      operacao: 'salvar',
      id: planoId,
      titulo: 'Plano de Autorregulação Semanal Ciclo 1',
      data_inicio: '2026-12-01',
      data_alvo: '2027-02-28',
      objetivos: 'Consolidar adesão comportamental diária e rotina protetora.',
      problemas: 'Oscilações em dias de sobrecarga.',
      metas: metasCriar
    }
  });
  ok('B1 profSalvarPlanoGas persiste e devolve subrelato_condicional nas metas',
    rCriar.ok === true &&
    rCriar.planos_gas[0].metas[0].subrelato_condicional &&
    rCriar.planos_gas[0].metas[0].subrelato_condicional.ativo === true &&
    rCriar.planos_gas[0].metas[1].subrelato_condicional.polaridade === 'inversa', rCriar);

  // Editar e Duplicar preservando subrelato_condicional
  metasCriar[0].subrelato_condicional.pergunta_contexto = 'Horário da última dose nos dias fora da meta';
  const rEditar = h.post({
    acao: 'profSalvarPlanoGas',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      operacao: 'salvar',
      id: planoId,
      titulo: 'Plano de Autorregulação Semanal Ciclo 1',
      data_inicio: '2026-12-01',
      data_alvo: '2027-02-28',
      objetivos: 'Consolidar adesão comportamental diária e rotina protetora.',
      problemas: 'Oscilações em dias de sobrecarga.',
      metas: metasCriar
    }
  });
  const dupId = 'gas-2182-dup1';
  const rDup = h.post({
    acao: 'profSalvarPlanoGas',
    token: tokProf,
    siglaPaciente: P1,
    dados: { operacao: 'duplicar', origem_id: planoId, id: dupId }
  });
  const plDup = (rDup.planos_gas || []).find(p => p.id === dupId);
  ok('B2 editar e duplicar preservam integralmente subrelato_condicional',
    rEditar.ok === true && rDup.ok === true && plDup &&
    plDup.metas[0].subrelato_condicional &&
    plDup.metas[0].subrelato_condicional.pergunta_contexto === 'Horário da última dose nos dias fora da meta' &&
    plDup.metas[1].subrelato_condicional.opcoes_intensidade.length === 4);
  // Arquivar cópia para deixar só 1 plano ativo no teste do paciente
  h.post({ acao: 'profSalvarPlanoGas', token: tokProf, siglaPaciente: P1, dados: { operacao: 'status', id: dupId, status: 'arquivado' } });

  // Blindagem KEEP-11 em lerMinhasMetas
  const rPacLer1 = h.post({ acao: 'lerMinhasMetas', token: tokPac });
  const jsonPac1 = JSON.stringify(rPacLer1);
  const subPacM1 = rPacLer1.planos[0].metas[0].subrelato;
  ok('B3 lerMinhasMetas converte niveis_gatilho (-2..+1) em opcoes_gatilho [0,1,2,3] sem expor -2..+2, T-Score, analise ou observacao_prof',
    rPacLer1.ok === true &&
    subPacM1 && JSON.stringify(subPacM1.opcoes_gatilho) === '[0,1,2,3]' &&
    !('niveis_gatilho' in subPacM1) &&
    jsonPac1.indexOf('t_score') === -1 &&
    jsonPac1.indexOf('t_inicial') === -1 &&
    jsonPac1.indexOf('observacao_prof') === -1 &&
    jsonPac1.indexOf('analise') === -1, subPacM1);

  // Avaliação 1 (Profissional em sessão): M1 = 0 com detalhe_condicional, M2 = +2 tentando enviar resíduo de detalhe_condicional
  const tEsperadoAv1 = S('_gasTScore_(0 + 2, 2)'); // soma = +2, n = 2 -> T = 62
  const rAv1 = h.post({
    acao: 'profRegistrarRespostaGas',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      id: uid('avprof1'),
      plano_id: planoId,
      data: '2026-12-08',
      observacao_prof: 'Nota privada do psicólogo em sessão.',
      respostas: [
        {
          meta_id: planoId + '-m1',
          nota: 0,
          detalhe_condicional: {
            intensidade: '2 comprimidos (140 mg)',
            contexto: 'Após 16h',
            nota_curta: 'Três dias de plantão estendido'
          }
        },
        {
          meta_id: planoId + '-m2',
          nota: 2,
          detalhe_condicional: {
            intensidade: '1 comprimido (5 mg)',
            contexto: 'No quarto',
            nota_curta: 'Resíduo que deve ser descartado em +2'
          }
        }
      ]
    }
  });
  const plPosAv1 = (rAv1.planos_gas || []).find(p => p.id === planoId);
  const av1 = plPosAv1.avaliacoes[0];
  ok('B4 profRegistrarRespostaGas grava detalhe_condicional em nota 0, descarta automaticamente em nota +2 e mantém _gasTScore_ 100% invariante',
    rAv1.ok === true &&
    av1.t_score === tEsperadoAv1 &&
    av1.metas[0].detalhe_condicional &&
    av1.metas[0].detalhe_condicional.intensidade === '2 comprimidos (140 mg)' &&
    av1.metas[0].detalhe_condicional.contexto === 'Após 16h' &&
    av1.metas[1].detalhe_condicional === null, av1);

  // Avaliação 2 (Paciente parcial — responde apenas M2 com opção 3 = +1, pulando M1 em carry-forward)
  AGORA = new Real(2026, 11, 15, 19, 0, 0).getTime();
  const rAv2Pac = h.post({
    acao: 'salvarRespostaGas',
    token: tokPac,
    dados: {
      id_envio: uid('avpac2'),
      plano_id: planoId,
      respostas: [
        {
          meta_id: planoId + '-m2',
          opcao: 3, // nota +1
          detalhe_condicional: {
            intensidade: '1 comprimido (5 mg)',
            contexto: 'No quarto',
            nota_curta: 'Uma noite isolada após viagem'
          }
        }
      ]
    }
  });
  const rProfPosAv2 = h.post({ acao: 'profLerDadosPaciente', token: tokProf, siglaPaciente: P1 });
  const plPosAv2 = (rProfPosAv2.planos_gas || []).find(p => p.id === planoId);
  const av2 = plPosAv2.avaliacoes[1];
  const m1Av2 = av2.metas.find(x => x.meta_id === planoId + '-m1');
  const m2Av2 = av2.metas.find(x => x.meta_id === planoId + '-m2');
  ok('B5 salvarRespostaGas persiste detalhe_condicional na meta respondida e NÃO carrega detalhe antigo em carry-forward (repetida_anterior: true)',
    rAv2Pac.ok === true &&
    m1Av2.repetida_anterior === true &&
    m1Av2.detalhe_condicional === null &&
    plPosAv2.estado_metas[0].ultimo_detalhe_condicional === null &&
    m2Av2.repetida_anterior === false &&
    m2Av2.detalhe_condicional &&
    m2Av2.detalhe_condicional.intensidade === '1 comprimido (5 mg)', { m1Av2, m2Av2 });

  // Avaliação 3 (Paciente marca opção 4 = +2 em M1 e M2 com resíduo de detalhe_condicional -> servidor limpa ambos)
  AGORA = new Real(2026, 11, 20, 20, 0, 0).getTime();
  const rAv3Pac = h.post({
    acao: 'salvarRespostaGas',
    token: tokPac,
    dados: {
      id_envio: uid('avpac3'),
      plano_id: planoId,
      respostas: [
        { meta_id: planoId + '-m1', opcao: 4, detalhe_condicional: { intensidade: '3 comprimidos (210 mg)', nota_curta: 'deve sumir' } },
        { meta_id: planoId + '-m2', opcao: 4, detalhe_condicional: { intensidade: '2 comprimidos (10 mg)', nota_curta: 'deve sumir' } }
      ]
    }
  });
  const rProfPosAv3 = h.post({ acao: 'profLerDadosPaciente', token: tokProf, siglaPaciente: P1 });
  const plPosAv3 = (rProfPosAv3.planos_gas || []).find(p => p.id === planoId);
  const av3 = plPosAv3.avaliacoes[2];
  ok('B6 salvarRespostaGas limpa automaticamente qualquer detalhe_condicional quando o paciente escolhe opção 4 (+2) e T-Score permanece exato',
    rAv3Pac.ok === true &&
    av3.t_score === S('_gasTScore_(4, 2)') &&
    av3.metas.every(x => x.detalhe_condicional === null), av3);

  // lerMinhasMetas traz resumo_detalhe legível sem -2..+2
  const m1EvoPac = rAv3Pac.planos[0].metas[0].evolucao;
  ok('B7 lerMinhasMetas inclui resumo_detalhe legível nos pontos com Camada 2 e zero números -2..+2',
    m1EvoPac[0].resumo_detalhe.indexOf('Pico: 2 comprimidos (140 mg)') !== -1 &&
    !m1EvoPac[1].resumo_detalhe &&
    JSON.stringify(rAv3Pac).indexOf('observacao_prof') === -1, m1EvoPac);

  // profAnalisarGasIa recebe detalhe_condicional no payload da IA
  const rIaGas = h.post({
    acao: 'profAnalisarGasIa',
    token: tokProf,
    siglaPaciente: P1,
    dados: { id_envio: uid('iagas'), plano_id: planoId, modo: 'agora' }
  });
  const txtPayloadIa = JSON.stringify(ultimoPayloadGemini || {});
  ok('B8 profAnalisarGasIa propaga detalhe_condicional na série temporal enviada ao modelo sem alterar T-Score',
    rIaGas.ok === true &&
    txtPayloadIa.indexOf('detalhe_condicional') !== -1 &&
    txtPayloadIa.indexOf('2 comprimidos (140 mg)') !== -1);

  // B9: meta_id duplicado com entrada final inválida (nota: null / opcao: null) preserva detalhe_condicional da entrada válida
  AGORA = new Real(2026, 11, 20, 20, 30, 0).getTime();
  const rDupProf = h.post({
    acao: 'profRegistrarRespostaGas',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      id_envio: uid('avdupprof'),
      plano_id: planoId,
      data: '2026-12-20',
      respostas: [
        { meta_id: planoId + '-m1', nota: 0, detalhe_condicional: { intensidade: '2 comprimidos (140 mg)', contexto: '14h–16h' } },
        { meta_id: planoId + '-m1', nota: null, detalhe_condicional: null }
      ]
    }
  });
  const plPosDup = (rDupProf.planos_gas || []).find(p => p.id === planoId);
  const ultAvDup = plPosDup.avaliacoes[plPosDup.avaliacoes.length - 1];
  const m1Dup = ultAvDup.metas.find(x => x.meta_id === planoId + '-m1');
  ok('B9 profRegistrarRespostaGas preserva detalhe_condicional quando array traz meta_id duplicado com nota nula ao final',
    rDupProf.ok === true &&
    m1Dup && m1Dup.nota === 0 &&
    m1Dup.detalhe_condicional &&
    m1Dup.detalhe_condicional.intensidade === '2 comprimidos (140 mg)' &&
    m1Dup.detalhe_condicional.contexto === '14h–16h', m1Dup);
});

console.log('\nC. Parte B — Motor Matemático Puro qdrGradeCalcularSemana_ (ERR-20 corrigido)');
tenta('C', () => {
  const cfg = S('_qdrGradePadraoConfig_()');

  // 1) 7/7 = '?' -> nota = null ('–'), sem dado
  const semVazia = { inicio_iso: '2026-12-14', fim_iso: '2026-12-20', dias: S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())') };
  const calcVazia = S('qdrGradeCalcularSemana_(' + JSON.stringify(cfg) + ', ' + JSON.stringify(semVazia) + ')');
  ok('C1 7/7 = "?" resulta em diasInformados = 0, nota = null ("–"), media = null, pico = null, nivelGasSugerido = null',
    calcVazia.itens[0].diasInformados === 0 &&
    calcVazia.itens[0].nota === null &&
    calcVazia.itens[0].notaTexto === '–' &&
    calcVazia.itens[0].media === null &&
    calcVazia.itens[0].pico === null &&
    calcVazia.itens[0].nivelGasSugerido === null &&
    calcVazia.itens[0].semDado === true, calcVazia.itens[0]);

  // 2) 7/7 = '0' vs '?' (distinção estrita)
  const diasZero = S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())');
  ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].forEach(d => { diasZero[d].item_2 = '0'; });
  const calcZero = S('qdrGradeCalcularSemana_(' + JSON.stringify(cfg) + ', ' + JSON.stringify({ inicio_iso: '2026-12-14', fim_iso: '2026-12-20', dias: diasZero }) + ')');
  ok('C2 7/7 = "0" distingue-se de "?": diasInformados = 7, nota = 10,0 e Nível GAS sugerido = +2',
    calcZero.itens[1].diasInformados === 7 &&
    calcZero.itens[1].nota === 10 &&
    calcZero.itens[1].notaTexto === '10,0' &&
    calcZero.itens[1].nivelGasSugerido === 2, calcZero.itens[1]);

  // 3) Vetor canônico ERR-20: 4 dias em 70 mg ('1') + 3 dias em 140 mg ('2') -> 4/7 em controle -> Nota 5,7 e Nível GAS 0
  const dias4x3 = S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())');
  ['seg', 'ter', 'qua', 'qui'].forEach(d => { dias4x3[d].item_1 = '1'; dias4x3[d].ant_hora = 'Até 14h'; });
  ['sex', 'sab', 'dom'].forEach(d => { dias4x3[d].item_1 = '2'; dias4x3[d].ant_hora = 'Após 16h'; });
  const calc4x3 = S('qdrGradeCalcularSemana_(' + JSON.stringify(cfg) + ', ' + JSON.stringify({ inicio_iso: '2026-12-14', fim_iso: '2026-12-20', dias: dias4x3 }) + ')');
  ok('C3 4 dias em 70 mg (1 cp) + 3 dias em 140 mg (2 cp) -> 4 dias em controle, Nota 5,7, Nível GAS 0 e pico "2 comprimidos (140 mg)"',
    calc4x3.itens[0].diasInformados === 7 &&
    calc4x3.itens[0].diasEmControle === 4 &&
    calc4x3.itens[0].diasFora === 3 &&
    calc4x3.itens[0].nota === 5.7 &&
    calc4x3.itens[0].notaTexto === '5,7' &&
    calc4x3.itens[0].nivelGasSugerido === 0 &&
    calc4x3.itens[0].picoExcessoRotulo === '2 comprimidos (140 mg)' &&
    calc4x3.antecedentes[0].predominanteDiasFora === 'Após 16h', calc4x3.itens[0]);

  // 4) Partição completa 0..7 dias em controle -> -2 | -1 | 0 | +1 | +2 e notas 0,0..10,0
  const esperados = [
    [0, 0.0, -2], [1, 1.4, -1], [2, 2.9, -1], [3, 4.3, 0],
    [4, 5.7, 0], [5, 7.1, 1], [6, 8.6, 1], [7, 10.0, 2]
  ];
  const todosBatem = esperados.every(([kCtrl, notaEsp, gasEsp]) => {
    const dm = S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())');
    ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].forEach((d, idx) => {
      dm[d].item_1 = idx < kCtrl ? '1' : '2';
    });
    const r = S('qdrGradeCalcularSemana_(' + JSON.stringify(cfg) + ', ' + JSON.stringify({ dias: dm }) + ')').itens[0];
    return r.nota === notaEsp && r.nivelGasSugerido === gasEsp;
  });
  ok('C4 tabela completa 0..7 dias em controle mapeia 1:1 para notas (0,0 | 1,4 | 2,9 | 4,3 | 5,7 | 7,1 | 8,6 | 10,0) e GAS (-2..+2)', todosBatem);

  // 5) Isolamento de antecedente por item: Item 1 em 7/7 controle (0 dias fora) e Item 2 com 2 noites fora ('No quarto')
  const diasIsoItem = S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())');
  ['seg', 'ter', 'qua', 'qui', 'sex'].forEach(d => {
    diasIsoItem[d].item_1 = '1';
    diasIsoItem[d].item_2 = '0';
    diasIsoItem[d].ant_hora = 'Até 14h';
    diasIsoItem[d].ant_guarda = 'Fora do quarto';
  });
  ['sab', 'dom'].forEach(d => {
    diasIsoItem[d].item_1 = '1';
    diasIsoItem[d].item_2 = '1';
    diasIsoItem[d].ant_hora = 'Até 14h';
    diasIsoItem[d].ant_guarda = 'No quarto';
  });
  const calcIso = S('qdrGradeCalcularSemana_(' + JSON.stringify(cfg) + ', ' + JSON.stringify({ dias: diasIsoItem }) + ')');
  const antHoraIso = calcIso.antecedentes.find(a => a.id === 'ant_hora');
  const antGuardaIso = calcIso.antecedentes.find(a => a.id === 'ant_guarda');
  ok('C5 predominantePorItemFora e predominanteRiscoPorItemFora isolam o antecedente específico dos dias fora de cada item (Item 2 -> "No quarto")',
    antGuardaIso &&
    antGuardaIso.predominantePorItemFora.item_2 === 'No quarto' &&
    antGuardaIso.predominanteRiscoPorItemFora.item_2 === 'No quarto' &&
    antHoraIso.predominanteRiscoPorItemFora.item_2 === null, { antHoraIso, antGuardaIso });
});

console.log('\nD. Parte B — Persistência Drive JSON, Blindagem Trava 1, Validação de Ano e Lembretes (grade_semanal)');
tenta('D', () => {
  // Criar lembrete tipo 'quadros' ativo para P1 para provar cumprimento automático
  const rLem = h.post({
    acao: 'profSalvarLembrete',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      id: 'lem-qdr-2182',
      tipo: 'quadros',
      recorrencia: 'recorrente',
      periodicidade: 'diaria',
      data_inicio: '2026-12-01',
      hora: '09:00'
    }
  });
  ok('D1 lembrete de quadros ativo preparado para o paciente', rLem.ok === true);

  const cfgProf = S('_qdrGradePadraoConfig_()');
  cfgProf.notas_terapeuta = 'Hipótese clínica privada do terapeuta — jamais enviar ao paciente.';
  cfgProf.itens_alvo[0].plano_gas_id = planoId;
  cfgProf.itens_alvo[0].meta_gas_id = planoId + '-m1';
  cfgProf.itens_alvo[1].plano_gas_id = planoId;
  cfgProf.itens_alvo[1].meta_gas_id = planoId + '-m2';

  const diasHist1 = S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())');
  diasHist1.seg.item_1 = '1'; diasHist1.ter.item_1 = '3'; // 3 comprimidos (210 mg)
  const diasAtuaisIni = S('_qdrGradeDiasVazios_(_qdrGradePadraoConfig_())');
  diasAtuaisIni.seg.item_1 = '1';

  const rCriarQdr = h.post({
    acao: 'profSalvarQuadro',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      operacao: 'criar',
      id_envio: uid('criarqdr'),
      escopo: 'paciente',
      modelo: 'grade_semanal',
      titulo: 'Registro Semanal de Autorregulação',
      acesso_paciente: 'preencher',
      doc: {
        foco_terapeutico: 'Monitoramento diário de adesão e antecedentes.',
        orientacao_paciente: 'Preencha cada dia de segunda a domingo (? = ainda não informado).',
        grade_semanal: {
          config: cfgProf,
          semana_atual: { id_semana: 'sem_20261214', inicio_iso: '2026-12-14', fim_iso: '2026-12-20', dias: diasAtuaisIni },
          historico_semanas: [
            { id_semana: 'sem_20261207', inicio_iso: '2026-12-07', fim_iso: '2026-12-13', dias: diasHist1, autoria: 'paciente' }
          ]
        }
      }
    }
  });
  ok('D2 profSalvarQuadro cria grade_semanal preservando 210 mg (3 cp), notas_terapeuta e vínculos GAS para o profissional',
    rCriarQdr.ok === true &&
    rCriarQdr.doc.modelo === 'grade_semanal' &&
    rCriarQdr.doc.grade_semanal.config.notas_terapeuta.indexOf('Hipótese clínica privada') !== -1 &&
    rCriarQdr.doc.grade_semanal.config.itens_alvo[0].meta_gas_id === planoId + '-m1' &&
    rCriarQdr.doc.grade_semanal.historico_semanas[0].dias.ter.item_1 === '3', rCriarQdr);

  const qdrId = rCriarQdr.quadro.id;

  // lerMeuQuadro oculta notas_terapeuta e vínculos internos GAS
  const rLerPac = h.post({ acao: 'lerMeuQuadro', token: tokPac, id: qdrId });
  const strLerPac = JSON.stringify(rLerPac);
  ok('D3 lerMeuQuadro oculta notas_terapeuta, plano_gas_id, meta_gas_id e snapshot_antes_paciente',
    rLerPac.ok === true &&
    strLerPac.indexOf('Hipótese clínica privada') === -1 &&
    strLerPac.indexOf('notas_terapeuta') === -1 &&
    strLerPac.indexOf('plano_gas_id') === -1 &&
    strLerPac.indexOf('meta_gas_id') === -1 &&
    strLerPac.indexOf('snapshot_antes_paciente') === -1);

  // salvarMeuQuadro rejeita ano inválido de 5 dígitos '20206-12-13' (ERR-20 [2])
  const rAnoInvalido = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('anoinv'),
      revisao_base: rLerPac.quadro.revisao,
      doc: {
        grade_semanal: {
          semana_atual: { id_semana: 'sem_20261214', inicio_iso: '20206-12-13', fim_iso: '20206-12-19', dias: diasAtuaisIni }
        }
      }
    }
  });
  ok('D4 salvarMeuQuadro rejeita estritamente ano inválido de 5 dígitos ("20206-12-13") com codigo: "data_invalida"',
    rAnoInvalido.ok === false && rAnoInvalido.codigo === 'data_invalida', rAnoInvalido);

  // profSalvarQuadro também rejeita data inválida
  const rAnoInvProf = h.post({
    acao: 'profSalvarQuadro',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      operacao: 'salvar',
      id: qdrId,
      id_envio: uid('anoinvprof'),
      revisao_base: rLerPac.quadro.revisao,
      doc: {
        grade_semanal: {
          semana_atual: { id_semana: 'sem_20261214', inicio_iso: '1995-01-01', dias: diasAtuaisIni }
        }
      }
    }
  });
  ok('D5 profSalvarQuadro também bloqueia datas fora de 2020..2099',
    rAnoInvProf.ok === false && rAnoInvProf.codigo === 'data_invalida', rAnoInvProf);

  // Paciente salva semana_atual tentando adulterar config (Trava 1)
  const diasPacSemanaAtual = JSON.parse(JSON.stringify(diasAtuaisIni));
  diasPacSemanaAtual.ter.item_1 = '1';
  diasPacSemanaAtual.qua.item_1 = '2';
  const rSalvarPac1 = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('salvapac1'),
      revisao_base: rLerPac.quadro.revisao,
      doc: {
        grade_semanal: {
          config: {
            notas_terapeuta: 'TENTATIVA DE HACK',
            itens_alvo: [{ id: 'item_1', titulo: 'TÍTULO HACKEADO', teto_meta_num: 99, opcoes_valor: [] }]
          },
          semana_atual: {
            id_semana: 'sem_20261214',
            inicio_iso: '2026-12-14',
            fim_iso: '2026-12-20',
            dias: diasPacSemanaAtual,
            observacao_pac: 'Semana com plantão na quarta.'
          }
        }
      }
    }
  });
  ok('D6 salvarMeuQuadro atualiza semana_atual e bloqueia adulteração de config pelo paciente (Trava 1)',
    rSalvarPac1.ok === true &&
    rSalvarPac1.doc.grade_semanal.config.itens_alvo[0].titulo === 'Adesão ao limite diário prescrito (Item 1)' &&
    rSalvarPac1.doc.grade_semanal.semana_atual.dias.qua.item_1 === '2');

  // Paciente edita semana histórica no Drawer isolado (com 210 mg / '3') -> preserva 100% semana_atual!
  const histEditada = JSON.parse(JSON.stringify(rSalvarPac1.doc.grade_semanal.historico_semanas[0]));
  histEditada.dias.qua.item_1 = '3'; // 3 comprimidos (210 mg)
  histEditada.dias.qui.item_1 = '2';
  const rEditarHistPac = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('edithist'),
      revisao_base: rSalvarPac1.quadro.revisao,
      operacao_grade: 'editar_historico',
      semana_historico_editada: histEditada
    }
  });
  const rLerProfFinal = h.post({ acao: 'profLerQuadro', token: tokProf, siglaPaciente: P1, id: qdrId });
  const gFinal = rLerProfFinal.doc.grade_semanal;
  const abaLem = h.ctrl.getSheetByName('Lembretes');
  const lemApos = (h.post({ acao: 'profLerDadosPaciente', token: tokProf, siglaPaciente: P1 }).lembretes || []).find(l => l.id === 'lem-qdr-2182');

  ok('D7 editar historico_semanas preserva 100% semana_atual, mantém 210 mg (código "3"), registra snapshot_antes_paciente, preserva notas_terapeuta e cumpre lembrete quadros',
    rEditarHistPac.ok === true &&
    gFinal.semana_atual.dias.seg.item_1 === '1' &&
    gFinal.semana_atual.dias.ter.item_1 === '1' &&
    gFinal.semana_atual.dias.qua.item_1 === '2' &&
    gFinal.semana_atual.observacao_pac === 'Semana com plantão na quarta.' &&
    gFinal.historico_semanas[0].dias.ter.item_1 === '3' &&
    gFinal.historico_semanas[0].dias.qua.item_1 === '3' &&
    gFinal.config.notas_terapeuta.indexOf('Hipótese clínica privada') !== -1 &&
    !!rLerProfFinal.doc.snapshot_antes_paciente &&
    h.celula(abaLem, 2, 'ultimo_cumprido_em') === '2026-12-20', { gFinal, cump: h.celula(abaLem, 2, 'ultimo_cumprido_em') });

  // D8: fechar_semana arquiva semana_atual em historico_semanas e abre nova semana (+7 dias) preenchida estritamente com '?'
  const rFecharPac = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('fecharsem'),
      revisao_base: rEditarHistPac.quadro.revisao,
      operacao_grade: 'fechar_semana',
      doc: { grade_semanal: { semana_atual: gFinal.semana_atual } }
    }
  });
  const gPosFechar = rFecharPac.doc && rFecharPac.doc.grade_semanal;
  ok('D8 fechar_semana arquiva a semana concluída no histórico e inicia a próxima semana (+7 dias) com 7/7 = "?"',
    rFecharPac.ok === true &&
    gPosFechar &&
    gPosFechar.historico_semanas.length === 2 &&
    gPosFechar.semana_atual.inicio_iso === '2026-12-21' &&
    gPosFechar.semana_atual.fim_iso === '2026-12-27' &&
    ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].every(d => gPosFechar.semana_atual.dias[d].item_1 === '?' && gPosFechar.semana_atual.dias[d].item_2 === '?'), gPosFechar);

  // D9: validação estrita de datas top-level (sem wrapper doc.grade_semanal) rejeita '20206-12-13' e '2026-02-30'
  const rTopAno5 = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('topano5'),
      revisao_base: rFecharPac.quadro.revisao,
      operacao_grade: 'editar_historico',
      semana_historico_editada: { id_semana: 'sem_20261207', inicio_iso: '20206-12-13', fim_iso: '20206-12-19', dias: diasHist1 }
    }
  });
  const rTopBissexto = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('topbis'),
      revisao_base: rFecharPac.quadro.revisao,
      semana_atual: { id_semana: 'sem_20261221', inicio_iso: '2026-02-30', dias: diasAtuaisIni }
    }
  });
  ok('D9 salvarMeuQuadro bloqueia datas inválidas ("20206-12-13" e "2026-02-30") mesmo em payload top-level sem wrapper doc.grade_semanal',
    rTopAno5.ok === false && rTopAno5.codigo === 'data_invalida' &&
    rTopBissexto.ok === false && rTopBissexto.codigo === 'data_invalida', { rTopAno5, rTopBissexto });

  // D10: Trava 1 — operacao_grade desconhecida é recusada e salvar_semana_atual com historico_semanas: [] não apaga histórico nem reescreve autoria 'profissional'
  const rAddHistProf = h.post({
    acao: 'profSalvarQuadro',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      operacao: 'salvar',
      id: qdrId,
      id_envio: uid('addhistprof'),
      revisao_base: rFecharPac.quadro.revisao,
      doc: {
        grade_semanal: {
          config: cfgProf,
          semana_atual: gPosFechar.semana_atual,
          historico_semanas: gPosFechar.historico_semanas.concat([
            { id_semana: 'sem_prof_base', inicio_iso: '2026-11-30', fim_iso: '2026-12-06', dias: diasHist1, autoria: 'profissional' }
          ])
        }
      }
    }
  });
  const rOpInvalida = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('opinv'),
      revisao_base: rAddHistProf.quadro.revisao,
      operacao_grade: 'apagar_historico',
      doc: { grade_semanal: { historico_semanas: [] } }
    }
  });
  const rTentativaWipe = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('nowipe'),
      revisao_base: rAddHistProf.quadro.revisao,
      operacao_grade: 'salvar_semana_atual',
      doc: {
        grade_semanal: {
          semana_atual: gPosFechar.semana_atual,
          historico_semanas: []
        }
      }
    }
  });
  const rProfPosWipe = h.post({ acao: 'profLerQuadro', token: tokProf, siglaPaciente: P1, id: qdrId });
  const histPosWipe = rProfPosWipe.doc.grade_semanal.historico_semanas;
  const semProfBase = histPosWipe.find(s => s.id_semana === 'sem_prof_base');
  ok('D10 Trava 1: operacao_grade desconhecida retorna operacao_invalida e salvar_semana_atual jamais apaga historico_semanas nem adultera autoria "profissional"',
    rOpInvalida.ok === false && rOpInvalida.codigo === 'operacao_invalida' &&
    rTentativaWipe.ok === true &&
    histPosWipe.length === 3 &&
    semProfBase && semProfBase.autoria === 'profissional', { rOpInvalida, len: histPosWipe.length, semProfBase });

  // D10b (VAC-020): editar_historico sobre semana com autoria: 'profissional' retorna autoria_profissional antes do Drive (zero JSON órfão, revisao e autoria intactas)
  const revAntesD10b = rProfPosWipe.quadro.revisao;
  const arqCountAntesD10b = Object.keys(h.FILES || {}).length;
  const diasHackProf = JSON.parse(JSON.stringify(diasHist1));
  diasHackProf.seg.item_1 = '3';
  const rEditarProfBloq = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('editprofbloq'),
      revisao_base: revAntesD10b,
      operacao_grade: 'editar_historico',
      semana_historico_editada: {
        id_semana: 'sem_prof_base',
        inicio_iso: '2026-11-30',
        fim_iso: '2026-12-06',
        dias: diasHackProf,
        observacao_pac: 'TENTATIVA SOBRESCRITA PROFISSIONAL'
      }
    }
  });
  const rProfPosD10b = h.post({ acao: 'profLerQuadro', token: tokProf, siglaPaciente: P1, id: qdrId });
  const semProfPosD10b = rProfPosD10b.doc.grade_semanal.historico_semanas.find(s => s.id_semana === 'sem_prof_base');
  ok('D10b VAC-020: editar_historico sobre sem_prof_base retorna autoria_profissional antes do Drive, sem incrementar revisao e mantendo autoria "profissional" 100% intacta',
    rEditarProfBloq.ok === false &&
    rEditarProfBloq.codigo === 'autoria_profissional' &&
    rProfPosD10b.quadro.revisao === revAntesD10b &&
    Object.keys(h.FILES || {}).length === arqCountAntesD10b &&
    semProfPosD10b &&
    semProfPosD10b.autoria === 'profissional' &&
    semProfPosD10b.dias.seg.item_1 === diasHist1.seg.item_1 &&
    semProfPosD10b.observacao_pac !== 'TENTATIVA SOBRESCRITA PROFISSIONAL',
    { rEditarProfBloq, rev: rProfPosD10b.quadro.revisao, semProfPosD10b });

  // D10c (VAC-020): editar_historico com id_semana inexistente retorna semana_nao_encontrada (sem .push()), e semana_historico_editada sem operacao_grade explícita retorna operacao_invalida
  const rEditFantasma = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('editfantasma'),
      revisao_base: revAntesD10b,
      operacao_grade: 'editar_historico',
      semana_historico_editada: {
        id_semana: 'sem_fantasma',
        inicio_iso: '2026-11-23',
        fim_iso: '2026-11-29',
        dias: diasHist1
      }
    }
  });
  const rEditSemId = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('editsemid'),
      revisao_base: revAntesD10b,
      operacao_grade: 'editar_historico',
      semana_historico_editada: {
        id_semana: '   ',
        inicio_iso: '2026-11-23',
        fim_iso: '2026-11-29',
        dias: diasHist1
      }
    }
  });
  const rHistImplicito = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('histimplicito'),
      revisao_base: revAntesD10b,
      doc: {
        grade_semanal: {
          semana_historico_editada: {
            id_semana: 'sem_20261207',
            inicio_iso: '2026-12-07',
            fim_iso: '2026-12-13',
            dias: diasHist1
          }
        }
      }
    }
  });
  const rProfPosD10c = h.post({ acao: 'profLerQuadro', token: tokProf, siglaPaciente: P1, id: qdrId });
  ok('D10c VAC-020: editar_historico com id_semana inexistente/vazio retorna semana_nao_encontrada (zero .push() e zero arquivo órfão) e semana_historico_editada sem operacao_grade explícita retorna operacao_invalida',
    rEditFantasma.ok === false && rEditFantasma.codigo === 'semana_nao_encontrada' &&
    rEditSemId.ok === false && rEditSemId.codigo === 'semana_nao_encontrada' &&
    rHistImplicito.ok === false && rHistImplicito.codigo === 'operacao_invalida' &&
    rProfPosD10c.quadro.revisao === revAntesD10b &&
    Object.keys(h.FILES || {}).length === arqCountAntesD10b &&
    rProfPosD10c.doc.grade_semanal.historico_semanas.length === 3,
    { rEditFantasma, rEditSemId, rHistImplicito });

  // D10d (VAC-020): fechar_semana colidindo id_semana com 'sem_prof_base' preserva sem_prof_base intacta, arquiva sob novo id_semana sufixado, e evicção de 52 semanas preserva semanas 'profissional' (bloqueando limite_historico quando todas as 52 são 'profissional')
  const diasColisaoPac = JSON.parse(JSON.stringify(diasAtuaisIni));
  diasColisaoPac.seg.item_1 = '2';
  const rColisaoFechar = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('colisaofechar'),
      revisao_base: revAntesD10b,
      operacao_grade: 'fechar_semana',
      doc: {
        grade_semanal: {
          semana_atual: {
            id_semana: 'sem_prof_base',
            inicio_iso: '2026-11-30',
            fim_iso: '2026-12-06',
            dias: diasColisaoPac,
            observacao_pac: 'Fechada pelo paciente com colisão de ID'
          }
        }
      }
    }
  });
  const histPosColisao = rColisaoFechar.ok ? rColisaoFechar.doc.grade_semanal.historico_semanas : [];
  const semProfAposCol = histPosColisao.find(s => s.id_semana === 'sem_prof_base');
  const semPacSufixada = histPosColisao.find(s => s.id_semana.indexOf('sem_prof_base_pac_') === 0);

  // Cenário capacidade 52 com 51 semanas 'profissional' + 1 semana 'paciente' -> fechar_semana evicta a única semana 'paciente' preservando todas as 51 'profissional'
  const hist52Misto = [];
  for (let w = 0; w < 52; w++) {
    const dtIni = S(`_qdrGradeSomarDiasIso_('2025-12-01', ${w * 7})`);
    const dtFim = S(`_qdrGradeSomarDiasIso_('${dtIni}', 6)`);
    hist52Misto.push({
      id_semana: 'sem_cap_' + (w + 1),
      inicio_iso: dtIni,
      fim_iso: dtFim,
      dias: diasHist1,
      autoria: w === 10 ? 'paciente' : 'profissional'
    });
  }
  const rSeed52Misto = h.post({
    acao: 'profSalvarQuadro',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      operacao: 'salvar',
      id: qdrId,
      id_envio: uid('seed52misto'),
      revisao_base: rColisaoFechar.quadro.revisao,
      doc: {
        grade_semanal: {
          config: cfgProf,
          semana_atual: { id_semana: 'sem_20261228', inicio_iso: '2026-12-28', fim_iso: '2027-01-03', dias: diasAtuaisIni },
          historico_semanas: hist52Misto
        }
      }
    }
  });
  const rFechar52Misto = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('fechar52misto'),
      revisao_base: rSeed52Misto.quadro.revisao,
      operacao_grade: 'fechar_semana',
      doc: {
        grade_semanal: {
          semana_atual: { id_semana: 'sem_20261228', inicio_iso: '2026-12-28', fim_iso: '2027-01-03', dias: diasColisaoPac }
        }
      }
    }
  });
  const histPos52Misto = rFechar52Misto.ok ? rFechar52Misto.doc.grade_semanal.historico_semanas : [];
  const qtdProfPos52Misto = histPos52Misto.filter(s => s.autoria === 'profissional').length;
  const evictouPac = !histPos52Misto.some(s => s.id_semana === 'sem_cap_11');

  // Cenário 52/52 semanas 'profissional' -> fechar_semana recusa antes do Drive com codigo: 'limite_historico'
  const hist52TodoProf = hist52Misto.map(s => Object.assign({}, s, { autoria: 'profissional' }));
  const rSeed52Prof = h.post({
    acao: 'profSalvarQuadro',
    token: tokProf,
    siglaPaciente: P1,
    dados: {
      operacao: 'salvar',
      id: qdrId,
      id_envio: uid('seed52prof'),
      revisao_base: rFechar52Misto.quadro.revisao,
      doc: {
        grade_semanal: {
          config: cfgProf,
          semana_atual: { id_semana: 'sem_20270104', inicio_iso: '2027-01-04', fim_iso: '2027-01-10', dias: diasAtuaisIni },
          historico_semanas: hist52TodoProf
        }
      }
    }
  });
  const arqAntesLim52 = Object.keys(h.FILES || {}).length;
  const rFechar52Bloq = h.post({
    acao: 'salvarMeuQuadro',
    token: tokPac,
    dados: {
      id: qdrId,
      id_envio: uid('fechar52bloq'),
      revisao_base: rSeed52Prof.quadro.revisao,
      operacao_grade: 'fechar_semana',
      doc: {
        grade_semanal: {
          semana_atual: { id_semana: 'sem_20270104', inicio_iso: '2027-01-04', fim_iso: '2027-01-10', dias: diasColisaoPac }
        }
      }
    }
  });

  ok('D10d VAC-020: fechar_semana não sobrescreve sem_prof_base em colisão de ID (gera id_semana sufixado), preserva 51/51 semanas "profissional" na evicção de 52 e recusa com limite_historico quando 52/52 são "profissional"',
    rColisaoFechar.ok === true &&
    histPosColisao.length === 4 &&
    !!semProfAposCol && semProfAposCol.autoria === 'profissional' && semProfAposCol.dias.seg.item_1 === diasHist1.seg.item_1 &&
    !!semPacSufixada && semPacSufixada.autoria === 'paciente' && semPacSufixada.dias.seg.item_1 === '2' &&
    rFechar52Misto.ok === true && histPos52Misto.length === 52 && qtdProfPos52Misto === 51 && evictouPac &&
    rFechar52Bloq.ok === false && rFechar52Bloq.codigo === 'limite_historico' &&
    Object.keys(h.FILES || {}).length === arqAntesLim52,
    { rColisaoFecharOk: rColisaoFechar.ok, semProfAposCol, semPacSufixada, qtdProfPos52Misto, evictouPac, rFechar52Bloq });

  ok('D11 zero erro inesperado no console.error do servidor', logServidor.length === 0, logServidor);
});

console.log('\nTotal: ' + passo + ' provas · Falhas: ' + falhas);
if (falhas > 0) process.exit(1);
