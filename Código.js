/**
 * ============================================================
 * SISTEMA CLINICO DIGITAL VMC - Google Apps Script (Servidor)
 * ============================================================
 *
 * A versao em producao e a constante VERSAO_PACOTE (devolvida pelo ping).
 *
 * Acesso (Pacote 18.1): login por perfil + e-mail + senha; toda acao,
 * menos ping/autenticar/pedirRedefinicao/definirSenha, exige o cracha de
 * sessao (payload.token), do qual o servidor deriva sigla e profissional.
 *
 * Infraestrutura multi-tenant (13.0.2):
 *   - Uma planilha global "Sistema_VMC" governa tudo
 *   - Cada profissional tem seu proprio territorio (pasta + Controle
 *     + Pacientes) isolado dos demais
 *
 * Estrutura no Drive:
 *
 *   clinica-vmc/
 *     Sistema_VMC                          <- planilha global (3 abas)
 *     Profissional_Vinicius/               <- "territorio" do profissional
 *       Clinica VMC - Controle             <- pacientes deste profissional
 *       Pacientes/
 *         VMC                              <- planilha individual do paciente VMC
 *
 * As 3 abas da planilha global Sistema_VMC:
 *   - Profissionais: lista de psicologos cadastrados
 *   - Admins: lista de admins (apenas Vinicius por enquanto)
 *   - Indice_Siglas: mapa global "sigla -> tipo -> profissional dono"
 *
 * ISOLAMENTO DE DADOS (regra de seguranca critica):
 *   - O profissional_id dono de uma sigla e SEMPRE derivado server-side
 *     consultando o Indice_Siglas. NUNCA aceitamos profissional_id do
 *     payload do cliente.
 *   - Isso garante que profissional A nao consegue acessar dados do
 *     profissional B, mesmo se manipular a requisicao.
 */


// ============================================================
// CONFIGURACAO
// ============================================================

// ID da planilha global Sistema_VMC.
// Criada pelo script Python migracao_13_0_1.py.
// Pacote 17.0 — Escalas de Beck: acao lerItensInstrumento (23/09/2026)
// Pacote E3 — backup (sob demanda desde 30/09) e monitor do ping (só clasp push, sem deploy)
// Pacote 18.1 — acesso por e-mail, cracha de sessao, convite e redefinicao (01/10/2026)
// Pacote 18.1.2 — correcoes de seguranca do acesso: links, cracha, acoes publicas, ativo (02/10/2026)
// Pacote 18.10 — desempenho e integridade (18.10a: indicadores na Controle, controle_id, trava de gravacao,
// id_envio, autoria; 18.10b: rascunho no servidor) (03/10/2026)
// Pacote 18.5 — registro e edicao pelo profissional: edicao por campo com carimbo (autoria_campos), criacao pelo
// profissional (criado_por), escore de escala no servidor, leituras do paciente paginadas e por colunas (03/10/2026)
// Pacote 18.8.1 — assinatura dos convites: genero do profissional (escolhido por ele em "Meus dados"), pedido de
// alteracao de dados aprovado pelo admin, linhas de formacao fora dos e-mails, carimbo com o nome lido do cadastro
// na hora de mostrar (05/10/2026)
// Rodada DOCS_2026-10-07 — index-dev.html e o index oficial: SITE_URL aponta para ele; texto do aviso de backup
// com falha alinhado ao backup sob demanda (07/10/2026)
// Pacote 19.2.1 — Plano de lembretes: aba Lembretes na Controle, acoes profSalvarLembrete, profEncerrarLembrete,
// profLembrarAgora e lerMeusLembretes, gatilho enviarLembretes_ (e-mail; a cada 5 minutos desde o 19.2.3), blocos do Inicio na lista
// do profissional; ind_total_auto sem as checagens sozinhas (22/11/2026)
// Pacote 14.7 — Agenda: o paciente PEDE o agendamento (pacienteAgendarSessao grava um pedido `agendar`); a sessao so nasce quando o
// profissional aprova (profDecidirPedido); o horario pedido fica reservado ate a resposta; saiu o limite de agendamentos do 14.6.
// Pacote 14.4 — Agenda: confirmacao de presenca por link (acao publica confirmarSessaoPorLink, token assinado, so confirma),
// eventos da agenda (sino e Inicio; profMarcarEventosVistos), lembretes de sessao 48 h e 24 h antes, e-mail na hora (profAvisarSessao).
// Pacote 14.3 — Agenda completa: abas Sessoes, Series, Bloqueios e Pedidos_Agenda na Controle; acoes do profissional
// (profLerAgenda, profSalvarSessao com simular, profEditarSerie, profCancelarSessao, profMarcarSituacao, profSalvarBloqueio,
// profApagarBloqueio, profDecidirPedido) e do paciente (lerMinhasSessoes, lerHorariosLivres, pacienteAgendarSessao,
// pacienteConfirmarSessao, pacienteCancelarSessao, pacientePedirAgenda); avisos de sessao por e-mail, desligados por padrao.
// Pacote 14.8 — Agenda: cada profissional conecta a propria conta do Google (profAgendaConectar, profAgendaDesconectar,
// profAgendaOpcao; a volta do Google chega pelo doGet); a permissao fica no cofre do script; o Google so recebe as sessoes e os
// compromissos pessoais so fecham horarios com a opcao `agenda_ocupado` ligada (decisoes do usuario de 23/11/2026).
// Pacote 14.8.1 — Agenda: a volta da tela de permissao do Google deixa o doGet (o Apps Script nao abre a pagina quando o
// profissional permite com uma conta que nao e a primeira do navegador: `authuser=1`) e passa a chegar por uma pagina do
// site (conectar.html), que entrega `state` + `code` a acao publica concluirConexaoAgenda (23/11/2026).
// Pacote 19.2.2 — Lembretes: a sigla da escala e o texto do "Outro" passam a aparecer no e-mail e no WhatsApp
// (decisao do usuario de 22/11/2026; assunto, titulo e previa do e-mail nao mudam)
// Pacote 21.4.3 (1C.1) — rascunhos de Notas da sessao (sempre detalhadas) e Evolucao Profissional com IA (gemini-3.5-flash-lite)
// a partir do texto da sessao ou de notas nao privadas (16/12/2026)
// Pacote 21.4.4 (1B) — barra Rich-Text sanitizada (11 controles em Notas, 8 em Evolucao CFP), privacidade e modo focado (16/12/2026)
// Pacote 21.4.5 (1C.2) — Google Meet REST API v2 (salas + autoSmartNotes/Transcription + 3 niveis de fallback +
// sincronizacao de consentimento + troca de conta com envio 1-toque + importacao de transcricao) +
// seletor Gerar agora vs Em segundo plano (-50%, Gemini Batch API) (16/12/2026)
// Pacote 21.4.7 (1C.3) — captura universal de audio Opus 24 kbps + IndexedDB, transcricao diarizada
// gemini-3.5-flash-lite via Files API (8 MiB Range, Agora e Batch -50%), visualizador diarizado e
// higiene automatica (7 dias) dos audios brutos de colegas (preservando os do dono) (16/12/2026)
// Pacote 21.5 — Anotacoes Complementares (texto rico + flag Privada, versionada em Controle;
// arquivos do paciente em Arquivos_Paciente/<sigla> ate 25 MB em 5 categorias) (16/12/2026)
// Pacote 21.6 (2A) — Metas Terapeuticas (GAS - Goal Attainment Scaling, Kiresuk & Sherman, 1968; Turner-Stokes, 2009):
// abas Planos_GAS e Respostas_GAS na Controle, motor deterministico T-Score (T inicial, T atual, ΔT, carry-forward e n dinamico),
// dupla via paciente/profissional, lembretes ?ir=metas e assistentes Gemini SMART/Longitudinal (17/12/2026)
var VERSAO_PACOTE = '21.6';

var SISTEMA_VMC_ID = '1B6DbaQ8pq1oRudP_7tWikGAFpzL5ldqG_N0u6HHzGI0';

// Nomes das abas da planilha global Sistema_VMC
var ABA_PROFISSIONAIS  = 'Profissionais';
var ABA_ADMINS         = 'Admins';
var ABA_INDICE_SIGLAS  = 'Indice_Siglas';
// Pacote 17.0: textos dos inventarios respondidos pelo paciente (BDI-II, BAI).
// Os enunciados NAO ficam no codigo - o repositorio e o site sao publicos.
// Uma linha por texto; colunas: instrumento, tipo, item, opcao, texto, ativo.
var ABA_ITENS_INSTRUMENTOS = 'Itens_Instrumentos';
// Pacote 18.1: links de convite e redefinicao (so o SHA-256 do token fica aqui).
var ABA_TOKENS = 'Tokens';

// Nome da aba dentro de cada Controle de profissional.
// Mantemos o nome "Pacientes" da versao anterior por compatibilidade
// (a Controle nao foi recriada, apenas movida de pasta).
var ABA_PACIENTES = 'Pacientes';

// Nome do arquivo Controle dentro de cada pasta de profissional.
var NOME_CONTROLE = 'Clinica VMC - Controle';

// Nomes das abas na planilha individual de cada paciente
var ABA_ANAMNESE          = 'Anamnese';
var ABA_AUTOMONITORAMENTO = 'Automonitoramento';
var ABA_ESCALAS           = 'Escalas';

// Versao de cada formulario (18.10, debito 8.46): gravada pelo SERVIDOR em toda linha
// nova ou regravada; o que o cliente mandar em `versao_formulario` e ignorado. Mudou o
// formulario (campos, itens, sentido de uma resposta) -> sobe a constante dele.
var VERSAO_FORM_ANAMNESE = 'v1';
var VERSAO_FORM_AUTO     = 'v1';
var VERSAO_FORM_ESCALAS  = 'v1';

// Pacote 13.4: Headers das 3 abas da planilha individual do paciente (Painel removida no 15.0).
// Usados por cadastrarPaciente() ao criar planilha nova.
var HEADERS_ANAMNESE = [
  'timestamp', 'versao_formulario', 'nome_completo', 'data_nascimento',
  'rg', 'cpf', 'telefone', 'email', 'escolaridade', 'profissao',
  'estado_civil', 'reside_fora_brasil', 'pais', 'zip_code', 'estado',
  'cidade', 'cep', 'endereco_logradouro', 'endereco_numero',
  'endereco_complemento', 'endereco_bairro', 'endereco_exterior',
  'psicoterapia_anterior', 'tratamentos_anteriores',
  'procedimento_medico_12m', 'procedimento_medico_detalhes',
  'medicacao_nao_psico_continua', 'medicacao_nao_psico_detalhes',
  'medicacao_psico', 'medicacao_psico_atual', 'medicacao_psico_passado',
  'medicacao_psico_detalhes', 'transtornos_em_tratamento',
  'transtornos_tratamento_passado', 'transtornos_sem_tratamento',
  'transtornos_suspeitados', 'transtornos_outros_texto',
  'familiar_transtorno', 'familiar_transtorno_detalhes',
  'sinais_risco_marcados', 'complicacoes_clinicas',
  'complicacoes_outros_texto', 'familiar_complicacao',
  'familiar_complicacao_detalhes', 'pessoa_confianca_1_nome',
  'pessoa_confianca_1_relacao', 'pessoa_confianca_1_telefone',
  'pessoa_confianca_1_email', 'pessoa_confianca_2_nome',
  'pessoa_confianca_2_relacao', 'pessoa_confianca_2_telefone',
  'pessoa_confianca_2_email', 'pessoa_confianca_3_nome',
  'pessoa_confianca_3_relacao', 'pessoa_confianca_3_telefone',
  'pessoa_confianca_3_email',
  'id_envio', // 18.10 (8.14): identificador do envio, gerado pelo cliente
  'editado_por', 'editado_em', 'autoria_campos' // 18.5: ultimo editor da linha e carimbo por campo
];

var HEADERS_AUTOMONITORAMENTO = [
  'timestamp', 'versao_formulario', 'data_registro', 'hora_registro',
  'humor_nivel', 'humor_observacoes', 'neg_preenchido', 'pos_preenchido',
  'neg_sit_o_que', 'neg_sit_tipo_interpessoais', 'neg_sit_tipo_desempenho',
  'neg_sit_tipo_solidao', 'neg_sit_tipo_perda', 'neg_sit_tipo_internas',
  'neg_emo_tristeza', 'neg_emo_ansiedade', 'neg_emo_raiva',
  'neg_emo_culpa', 'neg_emo_ciume', 'neg_fis_ativacao',
  'neg_fis_desativacao', 'neg_fis_tensao', 'neg_fis_digestivas',
  'neg_fis_sono', 'neg_pens_o_que', 'neg_pens_sobre_mim',
  'neg_pens_sobre_futuro', 'neg_pens_sobre_outros', 'neg_pens_cobranca',
  'neg_pens_culpa',
  'neg_comp_o_que', 'neg_comp_evitacao', 'neg_comp_isolamento',
  'neg_comp_reatividade', 'neg_comp_entorpecimento', 'neg_comp_controle',
  'pos_sit_o_que', 'pos_emo_felicidade', 'pos_emo_orgulho',
  'pos_emo_conexao', 'pos_emo_calma', 'pos_emo_esperanca',
  'pos_fis_calma', 'pos_fis_energia', 'pos_fis_relaxamento',
  'pos_fis_digestivo', 'pos_fis_atencao', 'pos_pens_o_que',
  'pos_pens_autocompaixao', 'pos_pens_esperanca', 'pos_pens_confianca',
  'pos_pens_flexibilidade', 'pos_pens_responsabilidade',
  'pos_comp_o_que', 'pos_comp_enfrentamento', 'pos_comp_conexao',
  'pos_comp_expressao', 'pos_comp_autocuidado', 'pos_comp_aceitacao',
  // Pacote 13.6: lock de edição + auditoria
  'editando_quem', 'editando_desde',
  'editado', 'editado_por', 'editado_em',
  'id_envio', // 18.10 (8.14)
  'criado_por', 'autoria_campos', // 18.5: quem criou a linha (so o profissional e marcado) e carimbo por campo
  'criado_por_nome' // 18.6.2: nome do profissional que criou a linha ("Registrado por <nome> em ...")
];

var HEADERS_ESCALAS = [
  'timestamp', 'versao_formulario', 'data_aplicacao',
  'instrumento', 'versao_instrumento',
  'item_01', 'item_02', 'item_03', 'item_04', 'item_05',
  'item_06', 'item_07', 'item_08', 'item_09', 'item_10',
  'item_11', 'item_12', 'item_13', 'item_14', 'item_15',
  'item_16', 'item_17', 'item_18', 'item_19', 'item_20', 'item_21',
  'item_22', 'item_23', 'item_24', // 17.2: URICA tem 24 itens
  'item_25', 'item_26', // 17.5: SCS tem 26 itens
  'item_27', 'item_28', 'item_29', 'item_30', 'item_31', 'item_32', 'item_33', 'item_34', 'item_35', 'item_36', // 21.4.6 (1A): BIS-11 (30), PTCI/SAS-LV (33), CORE-OM (34) e DERS (36)
  'item_funcional', 'item_funcional_texto',
  'escore_total', 'escore_depressao', 'escore_ansiedade', 'escore_estresse',
  // 17.2: subescalas da URICA (soma de 6 itens, 6-30) e prontidao (medias: C + A + M - PC)
  'escore_precontemplacao', 'escore_contemplacao', 'escore_acao', 'escore_manutencao', 'escore_prontidao',
  // 17.5: subescalas do lote B — PANAS (somas), OCI-R (somas), ASRS-18 (somas), SCS (medias) + autocompaixao (media das medias)
  'escore_afeto_positivo', 'escore_afeto_negativo', 'escore_verificacao', 'escore_lavagem', 'escore_ordenacao', 'escore_acumulacao',
  'escore_obsessoes', 'escore_neutralizacao', 'escore_desatencao', 'escore_hiperatividade', 'escore_bondade', 'escore_autocritica',
  'escore_humanidade', 'escore_isolamento', 'escore_mindfulness', 'escore_sobreidentificacao', 'escore_autocompaixao',
  // 17.6: lote E - FTND (somas: matinal, padrao), EAAD/ESTUD (medias das 4 subescalas + media geral dos 24 itens)
  'escore_matinal', 'escore_padrao', 'escore_emocoes_negativas', 'escore_social_positivo', 'escore_preocupacoes', 'escore_abstinencia_impulsos', 'escore_media_geral',
  // 17.7: lote F - EPM (somas: processos cognitivos e comportamentais; total dos 20 itens)
  'escore_cognitivos', 'escore_comportamentais', 'escore_total_processos',
  // 17.7 (fechamento): SAS-LV (medias dos cinco fatores + total dos 33 itens)
  'escore_perturbacao', 'escore_antecipacao', 'escore_abstinencia', 'escore_ciberespaco', 'escore_uso_excessivo', 'escore_total_sas',
  // 17.8: lote C - DERS (seis somas + total), PTCI (tres medias + total), CORE-OM (quatro medias + escore clinico), BIS-11 (duas somas)
  'escore_nao_aceitacao', 'escore_objetivos', 'escore_impulsos', 'escore_consciencia', 'escore_estrategias', 'escore_clareza', 'escore_total_ders',
  'escore_self', 'escore_mundo', 'escore_autoculpa', 'escore_total_ptci',
  'escore_bem_estar', 'escore_problemas', 'escore_funcionamento', 'escore_risco', 'escore_clinico',
  'escore_controle_inibitorio', 'escore_nao_planejamento',
  'faixa',
  'alerta_risco_flag', 'alerta_risco_item', 'alerta_risco_valor',
  'observacoes', 'tempo_preenchimento_seg',
  'id_envio', // 18.10 (8.14)
  'editado_por', 'editado_em', 'criado_por', 'autoria_campos', // 18.5
  'criado_por_nome' // 18.6.2
];


// ============================================================
// ROTEADOR PRINCIPAL
// ============================================================

function doPost(e) {
  try {
    _memoZerar_(true); // 18.10: Sistema_VMC, indice e Controle abertos uma vez por chamada
    var payload = JSON.parse(e.postData.contents);
    var acao = payload.acao;
    // 18.5 (8.87): nas duas leituras do paciente a linha dele na Controle e a do profissional dono
    // sao lidas uma vez (o portao do cracha e a acao pediam a mesma linha, cada um a sua leitura)
    // 18.11: o mesmo vale para as leituras do profissional e do admin (nenhuma delas muda conta)
    if (ACOES_SO_LEITURA.indexOf(acao) !== -1) _MEMO_.linhas = {};
    if (ACOES_DA_AGENDA.indexOf(acao) !== -1) _MEMO_.profs = {}; // 14.12

    // Pacote 18.1: toda acao fora de ACOES_PUBLICAS exige o cracha de sessao.
    // Sigla e profissional saem do cracha (payload.sigla e ignorado);
    // payload.siglaPaciente continua sendo o alvo das acoes do profissional,
    // conferido contra o dono em cada funcao.
    var s = null;
    if (ACOES_PUBLICAS.indexOf(acao) === -1) {
      s = _validarToken_(payload.token);
      if (!s) return _respostaJson_(_respostaSessaoExpirada_());
    }
    _AGE_ATOR_ = !s ? 'sistema' : (s.tipo === 'paciente' ? 'paciente' : 'profissional'); // 14.27: quem age nesta execucao

    // 18.10 (8.45): acao que grava roda inteira dentro da trava do script. Sem a trava em
    // 10 s nada e gravado: erro generico para o cliente, motivo no log.
    var resposta;
    if (ACOES_COM_TRAVA.indexOf(acao) !== -1) {
      try {
        resposta = _comTrava_(function () { var r = _despachar_(acao, payload, s); _ageLogGravar_(); return r; }); // 14.27
      } catch (erroTrava) {
        if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
        resposta = { ok: false, codigo: 'ocupado', erro: MSG_OCUPADO };
      }
    } else {
      resposta = _despachar_(acao, payload, s);
      if (_AGE_LOG_.length) _comTravaSeDer_(_ageLogGravar_); // 14.27
    }
    return _respostaJson_(resposta);

  } catch (erro) {
    return _respostaJson_({ ok: false, erro: String(erro) });
  }
}

/** Roteador das acoes (o doPost ja conferiu o cracha e, se a acao grava, pegou a trava). */
function _despachar_(acao, payload, s) {
    var resposta;
    switch (acao) {
      case 'ping':
        resposta = { ok: true, versao_pacote: VERSAO_PACOTE, versao_formulario: VERSAO_FORM_AUTO, versao: VERSAO_FORM_AUTO, url: _e3UrlDoServico_(), hora_servidor: _e3HoraServidor_(), mensagem: 'Servidor respondendo (Pacote ' + VERSAO_PACOTE + ')' };
        break;

      // Pacote 18.1 - acoes publicas (sem cracha)
      case 'autenticar':
        resposta = autenticar(payload.tipo, payload.email, payload.senha, payload.escolha, payload.enxuta === true);
        break;

      case 'pedirRedefinicao':
        resposta = pedirRedefinicao(payload.tipo, payload.email);
        break;

      case 'definirSenha':
        resposta = definirSenha(payload.ativar, payload.senha, payload.aceite, payload.versao_politica);
        break;

      // Acoes do paciente (sigla do cracha)
      // 18.1.6: aceite da Politica de Privacidade por quem ja tinha senha (cracha)
      case 'aceitarPolitica':
        resposta = aceitarPolitica(s);
        break;

      case 'salvarAnamnese':
        resposta = _exigir_(s, 'paciente') || salvarAnamnese(s.sigla, payload.dados);
        break;

      case 'salvarAutomonitoramento':
        resposta = _exigir_(s, 'paciente') || salvarAutomonitoramento(s.sigla, payload.dados);
        break;

      case 'lerHistorico':
        resposta = _exigir_(s, 'paciente') || lerHistorico(s.sigla, payload.antes, payload.limite);
        break;

      case 'salvarEscala':
        resposta = _exigir_(s, 'paciente') || salvarEscala(s.sigla, payload.dados);
        break;

      case 'lerEscalas':
        resposta = _exigir_(s, 'paciente') || lerEscalas(s.sigla, payload.antes, payload.limite);
        break;

      // Pacote 18.10b - rascunho no servidor (G2): so o proprio paciente, pelo cracha
      case 'salvarRascunho':
        resposta = _exigir_(s, 'paciente') || salvarRascunho(s.sigla, payload.tipo, payload.dados);
        break;

      case 'lerRascunhos':
        resposta = _exigir_(s, 'paciente') || lerRascunhos(s.sigla);
        break;

      case 'apagarRascunho':
        resposta = _exigir_(s, 'paciente') || apagarRascunho(s.sigla, payload.tipo);
        break;

      // Pacote 17.0 - textos dos inventarios (BDI-II, BAI). Paciente ou
      // profissional; sem 'instrumento' devolve so quais estao liberados.
      case 'lerItensInstrumento':
        resposta = lerItensInstrumento(payload, s);
        break;

      case 'alterarSenhaPaciente':
        resposta = _exigir_(s, 'paciente') || alterarSenhaPaciente(s.sigla, payload.senhaAtual, payload.novaSenha);
        break;

      case 'pacienteAtualizarAnamnese':
        resposta = _exigir_(s, 'paciente') || pacienteAtualizarAnamnese(s.sigla, payload.campos, payload.id_envio);
        break;

      case 'pacienteMarcarEditandoAuto':
        resposta = _exigir_(s, 'paciente') || pacienteMarcarEditandoAuto(s.sigla, payload.timestamp);
        break;

      case 'pacienteLimparEditandoAuto':
        resposta = _exigir_(s, 'paciente') || pacienteLimparEditandoAuto(s.sigla, payload.timestamp);
        break;

      case 'pacienteEditarAutomonitoramento':
        resposta = _exigir_(s, 'paciente') || pacienteEditarAutomonitoramento(s.sigla, payload.timestamp, payload.dados, payload.campos, payload.id_envio);
        break;

      // Lock de presenca (13.6.2): paciente le o proprio; profissional, o de um paciente seu.
      case 'lerEditandoAuto':
        resposta = lerEditandoAuto(_siglaAlvoLeitura_(s, payload.sigla), payload.timestamp);
        break;

      // Acoes do profissional (profissional do cracha; siglaPaciente = alvo)
      case 'profListarPacientes':
        resposta = listarPacientesDoProfissional(s, payload.enxuta === true);
        break;

      case 'profLerDadosPaciente':
        resposta = lerDadosPaciente(s, payload.siglaPaciente);
        break;

      case 'profCadastrarPaciente':
        resposta = cadastrarPaciente(s, payload.dados);
        break;

      case 'profSalvarAnamnese':
        resposta = profSalvarAnamnese(s, payload.siglaPaciente, payload.contato, payload.campos, payload.id_envio);
        break;

      case 'profEnviarConvite':
        resposta = profEnviarConvite(s, payload.siglaPaciente, payload.canal, payload.contato);
        break;

      case 'profMarcarEditandoAuto':
        resposta = profMarcarEditandoAuto(s, payload.siglaPaciente, payload.timestamp);
        break;

      case 'profLimparEditandoAuto':
        resposta = profLimparEditandoAuto(s, payload.siglaPaciente, payload.timestamp);
        break;

      case 'profEditarAutomonitoramento':
        resposta = profEditarAutomonitoramento(s, payload.siglaPaciente, payload.timestamp, payload.dados, payload.campos, payload.id_envio);
        break;

      // Pacote 18.5 - o profissional cria registro e escala em nome do paciente e edita escala
      case 'profCriarAutomonitoramento':
        resposta = profCriarAutomonitoramento(s, payload.siglaPaciente, payload.dados);
        break;

      case 'profCriarEscala':
        resposta = profCriarEscala(s, payload.siglaPaciente, payload.dados);
        break;

      case 'profEditarEscala':
        resposta = profEditarEscala(s, payload.siglaPaciente, payload.timestamp, payload.campos, payload.id_envio);
        break;

      // 17.1.2 - liberacao de instrumento 'so do profissional' (BSS) por paciente
      case 'profLiberarEscala':
        resposta = profLiberarEscala(s, payload.siglaPaciente, payload.instrumento, payload.liberar);
        break;

      case 'profDesativarPaciente':
        resposta = profDesativarPaciente(s, payload.siglaPaciente);
        break;

      case 'profReativarPaciente':
        resposta = profReativarPaciente(s, payload.siglaPaciente);
        break;

      case 'profExcluirPaciente':
        resposta = profExcluirPaciente(s, payload.siglaPaciente, payload.confirmacaoSigla, payload.simular);
        break;

      case 'profEditarPaciente': // 19.6
        resposta = profEditarPaciente(s, payload.siglaPaciente, payload.dados, payload.id_envio);
        break;

      case 'profAlterarSenhaPaciente':
        resposta = profAlterarSenhaPaciente(s, payload.sigla_paciente, payload.nova_senha);
        break;

      case 'profLerGrade':
        resposta = lerGradeAtendimento(s);
        break;

      case 'profSalvarGrade':
        resposta = salvarGradeAtendimento(s, payload.config, payload.grade);
        break;

      // Pacote 18.8.1 - "Meus dados" do profissional (genero na hora; nome, e-mail, telefone e CRP viram pedido)
      case 'profLerMeusDados':
        resposta = profLerMeusDados(s);
        break;

      case 'profSalvarMeusDados':
        resposta = profSalvarMeusDados(s, payload.dados);
        break;

      // Pacote 19.2.1 - plano de lembretes (profissional grava; o paciente so le o dele)
      case 'profSalvarLembrete':
        resposta = profSalvarLembrete(s, payload.siglaPaciente, payload.dados);
        break;

      case 'profEncerrarLembrete':
        resposta = profEncerrarLembrete(s, payload.siglaPaciente, payload.id);
        break;

      case 'profLembrarAgora':
        resposta = profLembrarAgora(s, payload.siglaPaciente, payload.dados);
        break;

      case 'lerMeusLembretes':
        resposta = _exigir_(s, 'paciente') || lerMeusLembretes(s.sigla);
        break;

      // Pacote 14.3 - Agenda completa (profissional)
      case 'profLerAgenda':
        resposta = profLerAgenda(s, payload.de, payload.ate, payload.siglaPaciente);
        break;

      case 'profSalvarSessao':
        resposta = profSalvarSessao(s, payload.dados, payload.periodo);
        break;

      case 'profEditarSerie':
        resposta = profEditarSerie(s, payload.dados, payload.periodo);
        break;

      case 'profCancelarSessao':
        resposta = profCancelarSessao(s, payload.id, payload.opcoes, payload.periodo);
        break;

      case 'profApagarSessao': // 14.24
        resposta = profApagarSessao(s, payload.id, payload.opcoes, payload.periodo);
        break;

      case 'profMarcarSituacao':
        resposta = profMarcarSituacao(s, payload.id, payload.situacao, payload.periodo);
        break;

      case 'profSalvarBloqueio':
        resposta = profSalvarBloqueio(s, payload.dados, payload.periodo);
        break;

      case 'profApagarBloqueio':
        resposta = profApagarBloqueio(s, payload.id, payload.periodo);
        break;

      case 'profSalvarLocal': // 14.38
        resposta = profSalvarLocal(s, payload.dados, payload.periodo);
        break;

      case 'profSalvarLembreteAgenda': // 14.26
        resposta = profSalvarLembreteAgenda(s, payload.dados, payload.periodo);
        break;

      case 'profLerMensagens': // 14.30
        resposta = profLerMensagens(s);
        break;
      case 'profSalvarMensagem': // 14.30
        resposta = profSalvarMensagem(s, payload.id, payload.dados);
        break;
      case 'profSalvarEmailProprio': // 14.36
        resposta = profSalvarEmailProprio(s, payload.dados);
        break;
      case 'profEnviarEmailProprio': // 14.36
        resposta = profEnviarEmailProprio(s, payload.dados);
        break;
      case 'profCancelarEnvioEmail': // 14.36
        resposta = profCancelarEnvioEmail(s, payload.id);
        break;
      case 'profLerHistoricoSessao': // 14.27
        resposta = profLerHistoricoSessao(s, payload.id);
        break;
      case 'profRegistrarWhatsApp': // 14.27
        resposta = profRegistrarWhatsApp(s, payload.id);
        break;
      case 'profApagarLembreteAgenda': // 14.26
        resposta = profApagarLembreteAgenda(s, payload.id, payload.periodo);
        break;
      case 'profSalvarEvolucao': // 21.1
        resposta = profSalvarEvolucao(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profSalvarNotas': // 21.2
        resposta = profSalvarNotas(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profSalvarModeloNotas': // 21.2.1
        resposta = profSalvarModeloNotas(s, payload.dados);
        break;
      case 'profApagarModeloNotas': // 21.2.1
        resposta = profApagarModeloNotas(s, payload.id);
        break;
      case 'profSalvarConsentimento': // 21.4
        resposta = profSalvarConsentimento(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profEnvioIniciar': // 21.4
        resposta = profEnvioIniciar(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profEnvioParte': // 21.4 (fora da trava: so a linha final entra nela, dentro da funcao)
        resposta = profEnvioParte(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profLerEnvio': // 21.4 (21.4.1: `modo: 'texto'` le o texto tirado do Word ou do PDF)
        resposta = profLerEnvio(s, payload.siglaPaciente, payload.id, payload.modo);
        break;
      case 'profExtrairEnvio': // 21.4.1 (fora da trava: a conversao no Drive demora; so a ligacao do texto entra nela, dentro da funcao)
        resposta = profExtrairEnvio(s, payload.siglaPaciente, payload.id);
        break;
      case 'profRemoverEnvio': // 21.4
        resposta = profRemoverEnvio(s, payload.siglaPaciente, payload.id);
        break;
      case 'profGerarNotasIA': // 21.4.3 (1C.1: fora da trava; devolve rascunho detalhado ou envia em segundo plano)
        resposta = profGerarNotasIA(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profGerarEvolucaoIA': // 21.4.3 (1C.1: fora da trava; devolve rascunho CFP ou envia em segundo plano)
        resposta = profGerarEvolucaoIA(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profBuscarMeetSessao': // 21.4.5 (1C.2: fora da trava; busca Smart Notes/transcricao do Meet e salva .txt no Drive)
        resposta = profBuscarMeetSessao(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profConsultarBatchIA': // 21.4.5 (1C.2: fora da trava; consulta job Batch e recolhe resultado para a tela)
        resposta = profConsultarBatchIA(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profTranscreverAudioIA': // 21.4.7 (1C.3: fora da trava; upload Drive -> Files API 8 MiB e transcricao Agora/Batch -50%)
        resposta = profTranscreverAudioIA(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profSalvarTranscricaoEnvio': // 21.4.7 (1C.3: fora da trava; salva revisao/diarizacao em .txt e .json no Drive)
        resposta = profSalvarTranscricaoEnvio(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profSalvarAnotacaoComp': // 21.5: Anotacoes Complementares (texto rico versionado + flag Privada)
        resposta = profSalvarAnotacaoComp(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profExcluirAnotacaoComp': // 21.5: marcacao logica de exclusao (apagado_em)
        resposta = profExcluirAnotacaoComp(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profArqCompIniciar': // 21.5: envio retomavel de arquivo do paciente (ate 25 MB, fora da trava)
        resposta = profArqCompIniciar(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profArqCompParte': // 21.5: fatia do upload retomavel (trava so ao gravar a linha final em Arquivos_Comp)
        resposta = profArqCompParte(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profLerArqComp': // 21.5: abrir/baixar arquivo complementar do paciente
        resposta = profLerArqComp(s, payload.siglaPaciente, payload.id);
        break;
      case 'profRemoverArqComp': // 21.5: remover da lista (mantem o arquivo no Drive)
        resposta = profRemoverArqComp(s, payload.siglaPaciente, payload.id);
        break;
      case 'profSalvarPlanoGas': // 21.6 (2A): criar/editar/duplicar/concluir/arquivar/excluir logicamente plano GAS
        resposta = profSalvarPlanoGas(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profRegistrarRespostaGas': // 21.6 (2A): avaliacao em sessao pelo profissional ou exclusao logica de resposta
        resposta = profRegistrarRespostaGas(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profSugerirMetasGas': // 21.6 (2A): rascunho IA SMART (3-5 metas ou 5 niveis de 1 meta, fora da trava)
        resposta = profSugerirMetasGas(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profAnalisarGasIa': // 21.6 (2A): analise longitudinal GAS (Agora ou Batch -50%, fora da trava, grava analise_json na trava)
        resposta = profAnalisarGasIa(s, payload.siglaPaciente, payload.dados);
        break;
      case 'lerMinhasMetas': // 21.6 (2A): leitura do paciente estritamente higienizada (sem objetivos, problemas ou analise_ia)
        resposta = _exigir_(s, 'paciente') || lerMinhasMetas(s.sigla);
        break;
      case 'salvarRespostaGas': // 21.6 (2A): autoavaliacao do paciente (trava plano != ativo e cumpre lembrete metas)
        resposta = _exigir_(s, 'paciente') || salvarRespostaGas(s.sigla, payload.dados);
        break;

      case 'profDecidirPedido':
        resposta = profDecidirPedido(s, payload.id, payload.aprovar, payload.periodo, payload.quando);
        break;

      // Pacote 14.3 - Agenda completa (paciente: so as proprias sessoes)
      case 'lerMinhasSessoes':
        resposta = _exigir_(s, 'paciente') || lerMinhasSessoes(s.sigla);
        break;

      case 'lerHorariosLivres':
        resposta = _exigir_(s, 'paciente') || lerHorariosLivres(s.sigla, payload.de, payload.sessao); // 14.29: a sessao que esta sendo trocada
        break;

      case 'profLerHorariosLivres': // 14.5
        resposta = profLerHorariosLivres(s, payload.de, payload.pedido);
        break;

      case 'pacienteAgendarSessao':
        resposta = _exigir_(s, 'paciente') || pacienteAgendarSessao(s.sigla, payload.dados);
        break;

      case 'pacienteConfirmarSessao':
        resposta = _exigir_(s, 'paciente') || pacienteConfirmarSessao(s.sigla, payload.id);
        break;

      case 'pacienteCancelarSessao':
        resposta = _exigir_(s, 'paciente') || pacienteCancelarSessao(s.sigla, payload.id);
        break;

      case 'pacientePedirAgenda':
        resposta = _exigir_(s, 'paciente') || pacientePedirAgenda(s.sigla, payload.dados);
        break;

      // Pacote 14.4 - confirmacao por link (publica), eventos vistos e e-mail na hora
      case 'confirmarSessaoPorLink':
        resposta = confirmarSessaoPorLink(payload.t);
        break;
      // Pacote 14.34 - cancelar e reagendar pelo link do e-mail (publicas; o token vale so para aquela sessao e aquela acao)
      case 'cancelarSessaoPorLink':
        resposta = cancelarSessaoPorLink(payload.t, payload.confirmar === true);
        break;
      case 'reagendarSessaoPorLink':
        resposta = reagendarSessaoPorLink(payload.t, payload.de, payload.dados);
        break;

      // Pacote 14.8 - conta conectada (Google Agenda por profissional)
      case 'profAgendaConectar':
        resposta = profAgendaConectar(s, payload.dados, payload.periodo);
        break;

      case 'profAgendaDesconectar':
        resposta = profAgendaDesconectar(s, payload.periodo);
        break;

      case 'profAgendaOpcao':
        resposta = profAgendaOpcao(s, payload.dados, payload.periodo);
        break;

      case 'profEnviarLinksNovos': // 21.4.5 (1C.2: fora da trava; 1 toque envia o novo link apos troca de conta)
        resposta = profEnviarLinksNovos(s, payload.dados, payload.periodo);
        break;

      // Pacote 14.8.1 - a volta do Google, entregue pela pagina conectar.html (publica: quem protege e o `state` assinado)
      case 'concluirConexaoAgenda':
        resposta = concluirConexaoAgenda(payload);
        break;

      case 'profMarcarEventosVistos':
        resposta = profMarcarEventosVistos(s, payload.periodo);
        break;

      case 'profAvisarSessao':
        resposta = profAvisarSessao(s, payload.id, payload.dados);
        break;

      // Fase 20 - Fluxo de caixa (profissional)
      case 'profLerFinanceiro':
        resposta = profLerFinanceiro(s, payload);
        break;
      case 'profSalvarCadastroFinanceiro':
        resposta = profSalvarCadastroFinanceiro(s, payload.siglaPaciente, payload.dados);
        break;
      case 'profSalvarConfigFinanceiro':
        resposta = profSalvarConfigFinanceiro(s, payload.dados, payload);
        break;
      case 'profSalvarPagamento':
        resposta = profSalvarPagamento(s, payload.siglaPaciente, payload.dados, payload.simular === true, payload);
        break;
      case 'profEstornarPagamento':
        resposta = profEstornarPagamento(s, payload.id);
        break;
      case 'profDecidirComprovante':
        resposta = profDecidirComprovante(s, payload.id, payload.aprovar === true, payload.dados, payload);
        break;
      case 'profGerarCobrancas':
        resposta = profGerarCobrancas(s, payload.siglas, payload);
        break;
      case 'profEnviarCobranca':
        resposta = profEnviarCobranca(s, payload.id, payload.dados, payload);
        break;
      case 'profDescartarCobranca':
        resposta = profDescartarCobranca(s, payload.id, payload);
        break;
      case 'profNaoCobrarSessao':
        resposta = profNaoCobrarSessao(s, payload.sessoes, payload);
        break;
      case 'profSalvarDespesa':
        resposta = profSalvarDespesa(s, payload.dados, payload);
        break;
      case 'profEncerrarDespesaFixa':
        resposta = profEncerrarDespesaFixa(s, payload.id, payload);
        break;
      case 'lerArquivoFinanceiro':
        resposta = lerArquivoFinanceiro(s, payload.id);
        break;
      case 'profSalvarRecibo': // 20.1
        resposta = profSalvarRecibo(s, payload.id, payload.dados, payload);
        break;
      case 'profGerarLote': // 20.1
        resposta = profGerarLote(s, payload.qual, payload.simular === true, payload);
        break;
      case 'profMarcarStatusLote': // 20.2: status das sessoes pelo bloco do Inicio
        resposta = profMarcarStatusLote(s, payload.ids, payload.situacao);
        break;
      // Fase 20 - Fluxo de caixa (paciente: so o proprio financeiro)
      case 'lerMeuFinanceiro':
        resposta = _exigir_(s, 'paciente') || lerMeuFinanceiro(s.sigla);
        break;
      case 'pacienteEnviarComprovante':
        resposta = _exigir_(s, 'paciente') || pacienteEnviarComprovante(s.sigla, payload.dados);
        break;
      case 'pacientePedirRecibo':
        resposta = _exigir_(s, 'paciente') || pacientePedirRecibo(s.sigla);
        break;

      // Acoes do admin (admin do cracha)
      case 'admListarProfissionais':
        resposta = listarProfissionais(s);
        break;

      case 'admCadastrarProfissional':
        resposta = cadastrarProfissional(s, payload.dados);
        break;

      case 'admAtualizarProfissional':
        resposta = atualizarProfissional(s, payload.profissionalId, payload.mudancas);
        break;

      case 'admTrocarSenhaProfissional':
        resposta = trocarSenhaProfissional(s, payload.profissionalId, payload.novaSenha);
        break;

      case 'admDesativarProfissional':
        resposta = desativarProfissional(s, payload.profissionalId);
        break;

      case 'admReativarProfissional':
        resposta = reativarProfissional(s, payload.profissionalId);
        break;

      case 'admEnviarConvite':
        resposta = admEnviarConvite(s, payload.profissionalId, payload.canal);
        break;

      // Pacote 18.8.1 - pedido de alteracao de dados do profissional
      case 'admAprovarPedido':
        resposta = admAprovarPedido(s, payload.profissionalId);
        break;

      case 'admRecusarPedido':
        resposta = admRecusarPedido(s, payload.profissionalId);
        break;

      default:
        resposta = { ok: false, erro: 'Acao desconhecida: ' + acao };
    }
    return resposta;
}

function doGet(e) {
  return _respostaJson_({ ok: false, erro: 'Use POST' });
}

function _respostaJson_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}


// ============================================================
// PACOTE 18.10 - MEMORIA POR REQUISICAO E TRAVA DE GRAVACAO
// ============================================================

/**
 * Memoria da chamada (8.34): cada planilha e aberta uma vez (Sistema_VMC, Controle,
 * planilha do paciente) e o Indice_Siglas e lido uma vez. 18.5: em lerHistorico e lerEscalas
 * (que nao gravam) _MEMO_.linhas guarda tambem a linha do paciente e a do profissional. Variavel do modulo, zerada
 * no inicio de cada doPost. O cache dos DADOS do indice so vale dentro do doPost
 * (`ativo`); funcao chamada direto (clasp run, testes) sempre le a planilha. Quem
 * grava no indice chama _memoEsquecerIndice_().
 */
var _MEMO_ = { ativo: false, planilhas: {}, controles: {}, indice: null, cache: {} };

function _memoZerar_(ativo) {
  _MEMO_ = { ativo: ativo === true, planilhas: {}, controles: {}, indice: null, cache: {} };
  // 14.12: dentro do doPost, cada aba da Agenda, a configuracao, a lista de pacientes e os cabecalhos sao lidos uma vez
  // por chamada. As chaves sao os proprios objetos da planilha e da aba (a mesma instancia durante a chamada).
  if (_MEMO_.ativo) _MEMO_.age = { abas: new Map(), cabs: new Map(), linhas: new Map(), cfg: new Map(), pacs: new Map() };
}

/** 14.12: a lista de pacientes da Agenda mudou nesta chamada (cadastro, valor da sessao, nome, ativo): a proxima leitura vai a planilha. */
function _memoEsquecerPacientes_() {
  if (_MEMO_.age) _MEMO_.age.pacs = new Map();
}

/** 14.12: as linhas de uma aba da Agenda mudaram por fora de _ageGravar_ (linha apagada): a proxima leitura vai a planilha. */
function _ageEsquecer_(aba) {
  if (_MEMO_.age && aba) _MEMO_.age.linhas.delete(aba);
  _loteLimpar_(); // 14.45
}

/**
 * 14.12: _lembretesLer_ com memoria da chamada, para as abas da Agenda (Sessoes, Series, Bloqueios, Pedidos_Agenda).
 * Quem chama recebe sempre copias: mexer num item lido nao muda o que a memoria guarda. _ageGravar_ mantem a memoria
 * igual a planilha; quem apaga linha chama _ageEsquecer_.
 */
function _ageLer_(aba) {
  if (!_MEMO_.age || !aba) return _lembretesLer_(aba);
  var guardado = _MEMO_.age.linhas.get(aba);
  if (!guardado) { guardado = _lembretesLer_(aba); _MEMO_.age.linhas.set(aba, guardado); }
  return guardado.map(function (o) { var c = {}; for (var k in o) c[k] = o[k]; return c; });
}

// ---------- 14.45: leitura em lote ----------
// Medido em 06/12/2026 na conta do dono: cada aba lida sozinha custa ~0,3 s (ultima linha + valores) e dez abas custam ~4 s;
// as mesmas dez num pedido so (Sheets API, batchGet) custam ~0,2 s. _loteCom_ pede de uma vez as abas que `fn` vai ler e as
// entrega a _lembretesLer_ e a _ageConfigLer_ (_loteTomar_). Regras: (1) so nos pedidos do site (doPost) — o gatilho liga a
// memoria da chamada mas marca `semLote`, e funcao chamada a mao nao tem memoria;
// (2) os valores pedidos so valem enquanto `fn` roda — o que sobrar e jogado fora na saida; (3) toda gravacao da Agenda
// (_ageGravar_, _ageEsquecer_, _ageConfigGravar_) joga o lote fora; (4) antes do pedido, o que esta por gravar e descarregado
// (a Sheets API nao ve o que o SpreadsheetApp ainda nao gravou); (5) qualquer falha = leitura de sempre, aba por aba.
// Os valores sao os mesmos de getDisplayValues (FORMATTED_VALUE); a Sheets API so corta as celulas vazias do fim da linha.
var LOTE_LIGADO = true;
function _loteCom_(controle, nomes, fn) {
  var m = _MEMO_.age;
  if (!LOTE_LIGADO || !m || m.semLote || !controle) return fn();
  if (!m.lote) m.lote = new Map();
  m.loteNivel = (m.loteNivel || 0) + 1;
  try { _lotePedir_(m, controle, nomes); } catch (e) { m.lote.clear(); }
  try { return fn(); }
  finally { m.loteNivel--; if (m.loteNivel <= 0) { m.loteNivel = 0; m.lote.clear(); } }
}
function _lotePedir_(m, controle, nomes) {
  var abas = [], faixas = [];
  nomes.forEach(function (n) {
    var aba = _ageAba_(controle, n, null, false);
    if (!aba || m.lote.has(aba) || m.linhas.has(aba)) return; // nao existe, ja pedida ou ja lida nesta chamada
    abas.push(aba); faixas.push("'" + String(n).replace(/'/g, "''") + "'");
  });
  if (abas.length < 2) return;
  SpreadsheetApp.flush();
  var resp = Sheets.Spreadsheets.Values.batchGet(controle.getId(), { ranges: faixas, valueRenderOption: 'FORMATTED_VALUE' });
  var vr = (resp && resp.valueRanges) || [];
  if (vr.length !== abas.length) return;
  abas.forEach(function (aba, i) { m.lote.set(aba, vr[i].values || []); });
}
/** Os valores da aba que vieram no lote (uma vez so); null = ler a aba como sempre. */
function _loteTomar_(aba) {
  var m = _MEMO_.age;
  if (!m || !m.lote || !aba || !m.lote.has(aba)) return null;
  var v = m.lote.get(aba);
  m.lote.delete(aba);
  return v;
}
function _loteLimpar_() { if (_MEMO_.age && _MEMO_.age.lote) _MEMO_.age.lote.clear(); }

// 18.11: leituras em que a linha do paciente e a do profissional sao lidas uma vez por chamada
var ACOES_SO_LEITURA = ['lerHistorico', 'lerEscalas', 'lerRascunhos', 'lerEditandoAuto',
  'profListarPacientes', 'profLerDadosPaciente', 'profLerGrade', 'admListarProfissionais', 'profLerMeusDados',
  'lerMeusLembretes', // 19.2.1
  'profLerAgenda', 'lerMinhasSessoes', 'lerHorariosLivres', // 14.3
  'profLerFinanceiro', 'lerMeuFinanceiro', 'lerArquivoFinanceiro', // Fase 20
  'profLerHorariosLivres', // 14.5
  'profLerHistoricoSessao', // 14.27
  'profLerMensagens', // 14.30
  'profLerArqComp', // 21.5
  'profGerarNotasIA', 'profGerarEvolucaoIA', // 21.4.3 (1C.1)
  'lerMinhasMetas', 'profSugerirMetasGas']; // 21.6 (2A)

// 14.12: gravacoes da Agenda — nenhuma delas muda a aba Profissionais, entao o cadastro do profissional e lido uma vez por chamada
var ACOES_DA_AGENDA = ['profSalvarSessao', 'profEditarSerie', 'profCancelarSessao', 'profApagarSessao', 'profMarcarSituacao', 'profSalvarBloqueio', 'profApagarBloqueio',
  'profSalvarLembreteAgenda', 'profApagarLembreteAgenda', // 14.26
  'profSalvarEvolucao', 'profSalvarNotas', 'profSalvarModeloNotas', 'profApagarModeloNotas', // 21.1, 21.2 e 21.2.1
  'profRemoverEnvio', // 21.4 (`profSalvarConsentimento` fica de fora desde 21.4.5: grava na trava por dentro e sincroniza Meet fora)
  'profSalvarAnotacaoComp', 'profExcluirAnotacaoComp', 'profRemoverArqComp', // 21.5
  'profSalvarPlanoGas', 'profRegistrarRespostaGas', // 21.6 (2A)
  'profSalvarLocal', // 14.38
  'profRegistrarWhatsApp', // 14.27
  'profSalvarMensagem', // 14.30
  'profSalvarEmailProprio', 'profEnviarEmailProprio', 'profCancelarEnvioEmail', // 14.36
  'profEnviarLinksNovos', // 21.4.5 (1C.2)
  'profDecidirPedido', 'profAvisarSessao', 'profMarcarEventosVistos', 'profMarcarStatusLote',
  'pacienteAgendarSessao', 'pacienteConfirmarSessao', 'pacienteCancelarSessao', 'pacientePedirAgenda', 'confirmarSessaoPorLink',
  'cancelarSessaoPorLink', 'reagendarSessaoPorLink']; // 14.34

// ---------- 18.11: cache do script (CacheService) ----------
// Tres coisas moram no cache do script, para a chamada comum nao abrir a Sistema_VMC:
//   portao:<perfil>:<SIGLA>:<dono>  conferencia de conta ativa do cracha (5 min) — ver _validarToken_
//   dono:<SIGLA>                    profissional dono do paciente, do Indice_Siglas (5 min)
//   controle:<profissional_id>      id da Controle do profissional (6 h; o id nao muda)
//   planilha:<SIGLA>                id da planilha do paciente (6 h; o id nao muda)
// O cache nunca e a fonte: sem a chave (ou com o cache fora do ar) a planilha e lida como antes.
var PORTAO_CACHE_SEG = 300;
var LOCAL_CACHE_SEG = 21600;

/** Le uma chave do cache do script (uma vez por chamada); null sem a chave ou com o cache fora do ar. */
function _cacheLer_(chave) {
  if (_MEMO_.cache[chave] !== undefined) return _MEMO_.cache[chave];
  var v = null;
  try { v = CacheService.getScriptCache().get(chave); } catch (e) { v = null; }
  _MEMO_.cache[chave] = v;
  return v;
}

/** Le varias chaves de uma vez (uma ida ao cache) e guarda na memoria da chamada. */
function _cacheLerVarias_(chaves) {
  var achadas = {};
  try { achadas = CacheService.getScriptCache().getAll(chaves) || {}; } catch (e) { achadas = {}; }
  for (var i = 0; i < chaves.length; i++) _MEMO_.cache[chaves[i]] = achadas[chaves[i]] !== undefined ? achadas[chaves[i]] : null;
}

function _cacheGuardar_(chave, valor, segundos) {
  _MEMO_.cache[chave] = String(valor);
  try { CacheService.getScriptCache().put(chave, String(valor), segundos); } catch (e) { /* sem cache: a planilha continua sendo lida */ }
}

/** Tira chaves do cache. Devolve false se o cache nao respondeu (quem chama decide o que fazer). */
function _cacheEsquecer_(chaves) {
  for (var i = 0; i < chaves.length; i++) _MEMO_.cache[chaves[i]] = null;
  try { CacheService.getScriptCache().removeAll(chaves); return true; }
  catch (e) { console.error('cache: nao consegui esquecer ' + chaves.length + ' chave(s): ' + String(e && e.message || e).slice(0, 120)); return false; }
}

function _siglaChave_(sigla) { return String(sigla === undefined || sigla === null ? '' : sigla).trim().toUpperCase(); }

/** Chave do portao: uma por conta (perfil, sigla, dono). Funcao pura. */
function _chavePortao_(tipo, sigla, profissionalId) {
  return 'portao:' + String(tipo) + ':' + _siglaChave_(sigla) + ':' + String(profissionalId === undefined || profissionalId === null ? '' : profissionalId).trim();
}

/** O que o portao guarda de uma conta conferida na planilha: a impressao da credencial, o nome e o e-mail. Funcao pura. */
function _valorPortao_(reg) {
  return JSON.stringify({ i: impressaoCracha(reg.senha_hash), n: String(reg.nome || ''), e: String(reg.email || '') });
}

/**
 * Valor guardado x cracha: devolve {nome, email} so quando a impressao guardada e a do cracha.
 * Cracha de credencial trocada nunca passa por aqui — cai na planilha, que o recusa. Funcao pura.
 */
function _portaoConfere_(texto, impressao) {
  if (!texto || !impressao) return null;
  var o = null;
  try { o = JSON.parse(String(texto)); } catch (e) { return null; }
  if (!o || typeof o.i !== 'string' || !o.i) return null;
  if (!_iguaisTempoConstante_(o.i, String(impressao))) return null;
  return { nome: String(o.n || ''), email: String(o.e || '') };
}

/**
 * Invalidacao imediata (18.11): toda acao do sistema que muda senha, e-mail, nome, `ativo`
 * ou exclui uma conta chama isto DEPOIS de gravar. O flush vem antes para a planilha ja
 * estar com o valor novo quando a proxima chamada for conferir. `contas` = [{tipo, sigla,
 * profissional_id}].
 */
function _portaoEsquecer_(contas) {
  var chaves = [];
  for (var i = 0; i < contas.length; i++) {
    chaves.push(_chavePortao_(contas[i].tipo, contas[i].sigla, contas[i].profissional_id));
    if (contas[i].excluida) { chaves.push('dono:' + _siglaChave_(contas[i].sigla)); chaves.push('planilha:' + _siglaChave_(contas[i].sigla)); }
  }
  if (!chaves.length) return true;
  try { SpreadsheetApp.flush(); } catch (e) { /* segue: o que importa e soltar o cache */ }
  return _cacheEsquecer_(chaves);
}

/** O portao de um profissional e o de todos os pacientes dele (o paciente so entra com o dono ativo). */
function _portaoEsquecerProfissional_(profissionalId, sigla) {
  var contas = [{ tipo: 'profissional', sigla: sigla, profissional_id: profissionalId }];
  var idx = _lerIndice_().linhas;
  for (var i = 0; i < idx.length; i++) {
    if (idx[i].tipo === 'paciente' && idx[i].profissional_id === String(profissionalId).trim()) contas.push(idx[i]);
  }
  return _portaoEsquecer_(contas);
}

function _memoEsquecerIndice_() { _MEMO_.indice = null; }

function _abrirPlanilha_(id) {
  var chave = String(id);
  if (!_MEMO_.planilhas[chave]) _MEMO_.planilhas[chave] = SpreadsheetApp.openById(chave);
  return _MEMO_.planilhas[chave];
}

/** Valores da aba Indice_Siglas (com o cabecalho na linha 0) ou null. */
function _indiceValores_() {
  if (_MEMO_.ativo && _MEMO_.indice) return _MEMO_.indice;
  var aba = _abrirPlanilha_(SISTEMA_VMC_ID).getSheetByName(ABA_INDICE_SIGLAS);
  var valores = aba ? aba.getDataRange().getValues() : null;
  if (_MEMO_.ativo) _MEMO_.indice = valores;
  return valores;
}

/**
 * Trava de gravacao (8.45): toda escrita em planilha roda dentro do lock do script,
 * com espera de 10 s. Reentrante na mesma execucao (a acao inteira ja esta na trava
 * e as funcoes internas a pedem de novo sem soltar a de fora). Sem a trava, lanca
 * ERRO_TRAVA antes de qualquer escrita — nunca ha gravacao pela metade por causa dela.
 */
var ERRO_TRAVA = 'TRAVA_OCUPADA';
var MSG_OCUPADO = 'Não foi possível gravar agora. Tente de novo.';
var _TRAVA_ATIVA_ = false;

function _comTrava_(fn) {
  if (_TRAVA_ATIVA_) return fn();
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    console.error('trava de gravacao: nao obtida em 10 s (' + String(e && e.message || e).slice(0, 120) + ')');
    throw new Error(ERRO_TRAVA);
  }
  _TRAVA_ATIVA_ = true;
  try {
    return fn();
  } finally {
    _TRAVA_ATIVA_ = false;
    lock.releaseLock();
  }
}

/** Gravacao acessoria dentro de uma leitura (controle_id, indicadores): sem a trava, so registra e segue. */
function _comTravaSeDer_(fn) {
  try { return _comTrava_(fn); }
  catch (e) { console.error('gravacao acessoria nao feita: ' + String(e && e.message || e).slice(0, 160)); return null; }
}

// Acoes do doPost que gravam em planilha (as de leitura ficam fora; autenticar e
// pedirRedefinicao pegam a trava so no trecho que grava, por causa do piso de tempo).
var ACOES_COM_TRAVA = [
  'definirSenha', 'aceitarPolitica',
  'salvarAnamnese', 'salvarAutomonitoramento', 'salvarEscala',
  'salvarRascunho', 'apagarRascunho', // 18.10b
  'alterarSenhaPaciente', 'pacienteAtualizarAnamnese',
  'pacienteMarcarEditandoAuto', 'pacienteLimparEditandoAuto', 'pacienteEditarAutomonitoramento',
  'profCadastrarPaciente', 'profSalvarAnamnese', 'profEnviarConvite',
  'profLiberarEscala', // 17.1.2
  'profMarcarEditandoAuto', 'profLimparEditandoAuto', 'profEditarAutomonitoramento',
  'profCriarAutomonitoramento', 'profCriarEscala', 'profEditarEscala', // 18.5
  'profDesativarPaciente', 'profReativarPaciente', 'profExcluirPaciente', 'profAlterarSenhaPaciente', 'profEditarPaciente', // 19.6
  'profSalvarGrade',
  'admCadastrarProfissional', 'admAtualizarProfissional', 'admTrocarSenhaProfissional',
  'admDesativarProfissional', 'admReativarProfissional', 'admEnviarConvite',
  'profSalvarMeusDados', 'admAprovarPedido', 'admRecusarPedido', // 18.8.1
  'profSalvarLembrete', 'profEncerrarLembrete', 'profLembrarAgora', // 19.2.1
  'profSalvarSessao', 'profEditarSerie', 'profCancelarSessao', 'profApagarSessao', 'profMarcarSituacao', 'profSalvarBloqueio', 'profApagarBloqueio', 'profDecidirPedido', // 14.3; profApagarSessao no 14.24
  'profSalvarLembreteAgenda', 'profApagarLembreteAgenda', // 14.26
  'profSalvarEvolucao', 'profSalvarNotas', 'profSalvarModeloNotas', 'profApagarModeloNotas', // 21.1, 21.2 e 21.2.1
  'profRemoverEnvio', // 21.4 (`profSalvarConsentimento` fica de fora desde 21.4.5: grava na trava por dentro e sincroniza Meet fora)
  'profSalvarAnotacaoComp', 'profExcluirAnotacaoComp', 'profRemoverArqComp', // 21.5 (`profArqCompIniciar`/`profArqCompParte` ficam de fora, gravam no fim por _comTrava_)
  'profSalvarPlanoGas', 'profRegistrarRespostaGas', 'salvarRespostaGas', // 21.6 (`profAnalisarGasIa` fica fora: chama Gemini fora e grava na trava)
  'profSalvarLocal', // 14.38
  'profRegistrarWhatsApp', // 14.27
  'profSalvarMensagem', // 14.30
  'profSalvarEmailProprio', 'profCancelarEnvioEmail', // 14.36 (`profEnviarEmailProprio` fica de fora: trava so as gravacoes e envia fora da trava, como o gatilho)
  'pacienteAgendarSessao', 'pacienteConfirmarSessao', 'pacienteCancelarSessao', 'pacientePedirAgenda', // 14.3
  'confirmarSessaoPorLink', 'profMarcarEventosVistos', 'profAvisarSessao', // 14.4
  'cancelarSessaoPorLink', 'reagendarSessaoPorLink', // 14.34
  'profAgendaConectar', 'profAgendaDesconectar', 'profAgendaOpcao', // 14.8
  'profSalvarCadastroFinanceiro', 'profSalvarConfigFinanceiro', 'profSalvarPagamento', 'profEstornarPagamento', 'profDecidirComprovante', // Fase 20
  'profGerarCobrancas', 'profEnviarCobranca', 'profDescartarCobranca', 'profNaoCobrarSessao', 'profSalvarDespesa', 'profEncerrarDespesaFixa', // Fase 20
  'pacienteEnviarComprovante', 'pacientePedirRecibo', // Fase 20
  'profSalvarRecibo', 'profGerarLote', // 20.1
  'profMarcarStatusLote' // 20.2
];


// ============================================================
// RESOLUCAO MULTI-TENANT
// ============================================================
// Estas funcoes sao o coracao do isolamento entre profissionais.
// Dada uma sigla, descobrem a quem ela pertence e abrem a planilha
// certa - SEMPRE consultando o Indice_Siglas, nunca confiando no
// payload do cliente.
// ============================================================

/**
 * Consulta o Indice_Siglas para descobrir a quem uma sigla pertence.
 *
 * Entrada:
 *   sigla - codigo do usuario (ex: 'VMC')
 *   tipo  - 'paciente', 'profissional' ou 'admin'
 *
 * Saida:
 *   profissional_id (string) ou null se nao encontrar
 *
 * Para tipo='admin', retorna o admin_id (a propria conta admin).
 * Para tipo='profissional', retorna o profissional_id (a propria conta).
 * Para tipo='paciente', retorna o profissional_id DONO daquele paciente.
 */
function resolverProfissionalIdPorSigla(sigla, tipo) {
  if (!sigla || !tipo) return null;

  // 18.11: o dono de um paciente nao muda (so some na exclusao, que solta a chave) — a resposta
  // do Indice fica 5 min no cache do script e a chamada comum nao abre a Sistema_VMC.
  var chaveDono = String(tipo).trim().toLowerCase() === 'paciente' ? 'dono:' + _siglaChave_(sigla) : '';
  if (chaveDono) {
    var donoGuardado = _cacheLer_(chaveDono);
    if (donoGuardado) return donoGuardado;
  }

  var dados = _indiceValores_(); // 18.10: lido uma vez por chamada
  if (!dados || dados.length < 2) return null;

  var cabecalhos = dados[0];
  var idxSigla = cabecalhos.indexOf('sigla');
  var idxTipo  = cabecalhos.indexOf('tipo');
  var idxProf  = cabecalhos.indexOf('profissional_id');

  if (idxSigla === -1 || idxTipo === -1 || idxProf === -1) return null;

  var siglaLimpa = String(sigla).trim().toUpperCase();
  var tipoLimpo  = String(tipo).trim().toLowerCase();

  for (var i = 1; i < dados.length; i++) {
    var s = String(dados[i][idxSigla]).trim().toUpperCase();
    var t = String(dados[i][idxTipo]).trim().toLowerCase();
    if (s === siglaLimpa && t === tipoLimpo) {
      var achado = String(dados[i][idxProf]).trim();
      if (chaveDono && achado) _cacheGuardar_(chaveDono, achado, PORTAO_CACHE_SEG);
      return achado;
    }
  }
  return null;
}

/**
 * Dado um profissional_id, retorna o objeto com seus dados (linha
 * da aba Profissionais).
 */
function buscarProfissional(profissionalId) {
  if (!profissionalId) return null;
  var chaveMemo = 'prof:' + String(profissionalId).trim();
  if (_MEMO_.linhas && _MEMO_.linhas[chaveMemo]) return _MEMO_.linhas[chaveMemo];
  if (_MEMO_.profs && _MEMO_.profs[chaveMemo]) return _MEMO_.profs[chaveMemo]; // 14.12

  var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
  var aba = planilha.getSheetByName(ABA_PROFISSIONAIS);
  if (!aba) return null;

  var dados = aba.getDataRange().getValues();
  if (dados.length < 2) return null;

  var cabecalhos = dados[0];
  var idxId = cabecalhos.indexOf('profissional_id');
  if (idxId === -1) return null;

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxId]).trim() === String(profissionalId).trim()) {
      var obj = {};
      for (var j = 0; j < cabecalhos.length; j++) {
        obj[cabecalhos[j]] = dados[i][j];
      }
      if (_MEMO_.linhas) _MEMO_.linhas[chaveMemo] = obj;
      if (_MEMO_.profs) _MEMO_.profs[chaveMemo] = obj; // 14.12
      return obj;
    }
  }
  return null;
}

/**
 * Dado um admin_id, retorna o objeto com seus dados.
 */
function buscarAdmin(adminId) {
  if (!adminId) return null;

  var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
  var aba = planilha.getSheetByName(ABA_ADMINS);
  if (!aba) return null;

  var dados = aba.getDataRange().getValues();
  if (dados.length < 2) return null;

  var cabecalhos = dados[0];
  var idxId = cabecalhos.indexOf('admin_id');
  if (idxId === -1) return null;

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxId]).trim() === String(adminId).trim()) {
      var obj = {};
      for (var j = 0; j < cabecalhos.length; j++) {
        obj[cabecalhos[j]] = dados[i][j];
      }
      return obj;
    }
  }
  return null;
}

/**
 * Abre a planilha Controle de um profissional dado seu profissional_id.
 *
 * Estrategia: buscamos o profissional na aba Profissionais para descobrir
 * sua pasta_drive_id, depois listamos arquivos dentro dessa pasta
 * procurando pelo arquivo de nome "Clinica VMC - Controle".
 *
 * Retorna o objeto Spreadsheet, ou null se nao encontrar.
 */
function abrirControleDoProfissional(profissionalId) {
  var chave = String(profissionalId || '').trim();
  if (_MEMO_.controles[chave]) return _MEMO_.controles[chave];
  if (!chave) return null;

  // 18.11: o id da Controle fica no cache do script — sem ele a chamada abria a Sistema_VMC so
  // para ler `controle_id`. Id que nao abre (ou sem a aba Pacientes) cai no caminho de sempre.
  var chaveCache = 'controle:' + chave;
  var idCache = _cacheLer_(chaveCache);
  if (idCache) {
    try {
      var doCache = _abrirPlanilha_(idCache);
      if (doCache.getSheetByName(ABA_PACIENTES)) { _MEMO_.controles[chave] = doCache; return doCache; }
    } catch (e) { /* cai no caminho de sempre */ }
  }

  var prof = buscarProfissional(profissionalId);
  if (!prof) return null;

  // 18.10 (8.34): `controle_id` na aba Profissionais -> abre direto pelo id. A busca
  // por nome na pasta do Drive so roda com a coluna vazia (ou id que nao abre), e o
  // id encontrado e gravado para as proximas chamadas.
  var controle = null;
  var idGuardado = String(prof.controle_id || '').trim();
  if (idGuardado) {
    try {
      var aberta = _abrirPlanilha_(idGuardado);
      if (aberta.getSheetByName(ABA_PACIENTES)) controle = aberta;
    } catch (e) {
      controle = null;
    }
  }
  if (!controle) {
    if (!prof.pasta_drive_id) return null;
    try {
      var arquivos = DriveApp.getFolderById(prof.pasta_drive_id).getFilesByName(NOME_CONTROLE);
      if (!arquivos.hasNext()) return null;
      var idAchado = arquivos.next().getId();
      controle = _abrirPlanilha_(idAchado);
      _gravarControleId_(prof.profissional_id, idAchado);
    } catch (e) {
      return null;
    }
  }
  _MEMO_.controles[chave] = controle;
  _cacheGuardar_(chaveCache, controle.getId(), LOCAL_CACHE_SEG);
  return controle;
}

/** Grava o id da Controle na linha do profissional (coluna criada pelo cabecalho). */
function _gravarControleId_(profissionalId, controleId) {
  _comTravaSeDer_(function () {
    _atualizarLinhaPorChave_(_abrirPlanilha_(SISTEMA_VMC_ID).getSheetByName(ABA_PROFISSIONAIS),
      'profissional_id', profissionalId, { controle_id: controleId });
  });
}

/**
 * Busca um paciente pela sigla, derivando o profissional dono via
 * Indice_Siglas. Retorna o objeto com as colunas da Controle, ou null.
 *
 * Esta funcao substitui a buscarPaciente(sigla) antiga. A diferenca
 * critica: o profissional dono e descoberto server-side, garantindo
 * isolamento.
 */
function buscarPaciente(sigla) {
  if (!sigla) return null;
  var chaveMemo = 'pac:' + String(sigla).trim().toUpperCase();
  if (_MEMO_.linhas && _MEMO_.linhas[chaveMemo]) return _MEMO_.linhas[chaveMemo];

  var profissionalId = resolverProfissionalIdPorSigla(sigla, 'paciente');
  if (!profissionalId) return null;

  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) return null;

  var aba = controle.getSheetByName(ABA_PACIENTES);
  if (!aba) return null;

  var dados = aba.getDataRange().getValues();
  if (dados.length < 2) return null;

  var cabecalhos = dados[0];
  var idxSigla = cabecalhos.indexOf('sigla');
  if (idxSigla === -1) return null;

  var siglaLimpa = String(sigla).trim().toUpperCase();

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxSigla]).trim().toUpperCase() === siglaLimpa) {
      var obj = {};
      for (var j = 0; j < cabecalhos.length; j++) {
        obj[cabecalhos[j]] = dados[i][j];
      }
      // Anexa o profissional_id para uso interno (nao volta pro cliente)
      obj.__profissional_id = profissionalId;
      if (_MEMO_.linhas) _MEMO_.linhas[chaveMemo] = obj;
      return obj;
    }
  }
  return null;
}


// ============================================================
// PACOTE 18.1 - ACESSO POR E-MAIL E CRACHA DE SESSAO
// ============================================================
// Desenho em docs/arquitetura.md, secao "Acesso por e-mail e cracha de
// sessao". Virada unica (decisao de 29/09/2026): sem hash v1, sem senha
// antiga; cada conta entra por convite ou redefinicao (link de uso unico).
//   - Conta = (perfil, e-mail normalizado). E-mail -> sigla pela coluna
//     `email` do Indice_Siglas; a sigla continua sendo a chave interna.
//   - Cracha: base64url("tipo|sigla|profissional_id|expira") + "." + HMAC
//     SHA-256 (hex) com o segredo SEGREDO_SESSAO das propriedades do script.
//     Validade 6 h; `ativo` conferido a cada chamada; sem estado no servidor.
//   - Senha: "v2$<sal_hex>$<iter>$<hash_hex>" (HMAC-SHA256 iterado, sal por
//     usuario). Senha, hash, cracha e segredo nunca vao para o Logger.
// ============================================================

// 07/10/2026: index-dev.html e o index oficial (decisao do usuario); o index.html so redireciona para ele.
var SITE_URL = 'https://viniciusmarinaccipsi-art.github.io/clinica-vmc/index-dev.html';
// 18.1.6: versao da Politica de Privacidade (a mesma exibida em privacidade.html).
// Mudou o texto da politica -> sobe a versao aqui e na pagina; paciente com aceite
// de versao anterior ve o aceite de novo no proximo login.
var POLITICA_VERSAO = '2026-11';
var ACOES_PUBLICAS = ['ping', 'autenticar', 'pedirRedefinicao', 'definirSenha',
  'confirmarSessaoPorLink', // 14.4: o link do e-mail e do WhatsApp so confirma a presenca daquela sessao (token assinado)
  'cancelarSessaoPorLink', 'reagendarSessaoPorLink', // 14.34: os botoes "Cancelar" e "Reagendar" do e-mail (um token por sessao e por acao)
  'concluirConexaoAgenda']; // 14.8.1: a volta do Google so conclui o pedido de conexao que o proprio servidor assinou (`state`)
var PERFIS = ['paciente', 'profissional', 'admin'];
var SESSAO_HORAS = 6;
var LINK_HORAS = 48;
// Iteracoes do hash v2. Calibracao: alvo de 200-400 ms por conferencia no
// Apps Script. Comecou em 5000 (18.1); medido com medirHashSenha() em 02/10/2026:
// 5000 iteracoes = 7398 / 5174 / 2631 ms (0,5-1,5 ms cada) -> 300 (18.1.2),
// conferido: 300 iteracoes = 96 / 175 / 297 ms (mediana das seis ~0,8 ms -> ~240 ms).
// Hashes antigos guardam o proprio iter. 18.2.1: o formato corrente e o v3 (pimenta);
// conta ainda em v2 (300 ou 5000 iteracoes) e regravada em v3 no proximo login.
var ITER_SENHA = 300;
var SENHA_MINIMA = 8;
var FALHAS_MAX = 5;            // 5 falhas por (perfil, e-mail) ...
var BLOQUEIO_SEG = 15 * 60;    // ... bloqueiam por 15 minutos
var EMAILS_DIA_MAX = 20;       // convites (profissional e admin) por dia
var REDEFINICOES_DIA_MAX = 10; // pedidos anonimos de "Esqueci a senha" por dia (cota separada, 18.1.2)
var SENHA_MAXIMA = 128;        // recusada antes de qualquer hash (18.1.2)
var LINKS_PENDENTES_MAX = 3;   // por conta; o 4o substitui o mais antigo (18.1.2)
var LINKS_GUARDA_DIAS = 7;     // linhas vencidas ha mais que isso saem da aba Tokens
var REDEF_INTERVALO_SEG = 15 * 60; // 1 "Esqueci a senha" por (perfil, e-mail) a cada 15 min
// Piso de tempo das acoes publicas (18.1.2): toda falha de login e toda resposta de
// pedirRedefinicao levam pelo menos isto, para o tempo nao revelar se o e-mail existe.
// Calibrados no 18.2.1 (03/10/2026), no servidor real, 20 execucoes por caminho com o
// piso zerado: piso = maior p95 medido, arredondado para cima em 250 ms.
//   autenticar: sucesso v3 2007 ms · falha de senha 3328 · conta inexistente 1015 ·
//               sucesso com regravacao v2->v3 3083 (uma vez por conta)        -> 3500
//   pedirRedefinicao: conta existente 3330 + envio do e-mail 219 = 3549 ·
//               conta inexistente 490 · pedido repetido 42                     -> 3750
// Remedidos no 18.10 (03/10/2026), mesmo metodo, depois da memoria por chamada e do
// controle_id (menos leituras por login):
//   autenticar: sucesso v3 1393 ms · falha de senha 1363 · conta inexistente 834 ·
//               sucesso com regravacao v2->v3 2749 (uma vez por conta)        -> 2750
//   pedirRedefinicao: conta existente 3000 + envio do e-mail 219 = 3219 ·
//               conta inexistente 350 · pedido repetido 40                     -> 3250
// Refazer a medicao se o numero de leituras por login mudar.
var PISO_LOGIN_MS = 2750;
var PISO_REDEF_MS = 3250;
var COLUNAS_TOKENS = ['token_hash', 'tipo', 'sigla', 'profissional_id', 'finalidade', 'expira', 'usado', 'criado_em', 'email_destino'];

// Textos aprovados pelo usuario (PROMPT_18_1.md, 30/09/2026)
var MSG_SESSAO = 'Sua sessão expirou. Entre de novo para continuar.';
var MSG_LOGIN = 'E-mail ou senha incorretos.';
var MSG_BLOQUEIO = 'Muitas tentativas. Aguarde 15 minutos e tente de novo.';
var MSG_LINK = 'Este link não é mais válido. Peça um novo em "Esqueci a senha" ou fale com seu terapeuta.';
var MSG_REDEFINICAO = 'Se o e-mail estiver cadastrado, o link chegará em alguns minutos. Confira também a caixa de spam.';
var MSG_COTA_EMAIL = 'Limite diário de e-mails atingido. Use o botão WhatsApp ou tente amanhã.'; // texto do 18.1 (8.66)
var EMAIL_DESTAQUE = 'COGNIATIVO — Psicoterapia para além das sessões, com intervenções cognitivo-comportamentais no dia a dia.';
// 16.11: textos do e-mail em HTML (layout aprovado no Design em 10/10/2026, entrega marca_email; textos novos
// aprovados pelo usuario no Design). O texto puro (body) continua o mesmo de antes.
var EMAIL_HTML = {
  convite: { titulo: 'Seu acesso está pronto', previa: 'Crie sua senha para começar. O link vale por 48 horas.', botao: 'Criar minha senha' },
  redefinicao: { titulo: 'Redefinir a sua senha', previa: 'Crie uma senha nova. O link vale por 48 horas.', botao: 'Criar senha nova' }
};
var EMAIL_LINK_RESERVA = 'Se o botão não abrir, copie este endereço no navegador:';
var EMAIL_RODAPE = 'E-mail automático do COGNIATIVO.'; // 14.10.1: saiu "Não é preciso responder." — a resposta do paciente agora chega ao profissional
// 18.10: a assinatura deixou de ser fixa — e o nome (e o CRP, se houver) de quem assina,
// lido da planilha (_assinaturaDe_). 18.8.1: as linhas de formacao fixas sairam de todos os
// e-mails (decisao do usuario, 05/10): a assinatura e so nome + "Psicologo/Psicologa — CRP".

// ---------- funcoes puras (testadas em Node: scratchpad check_18_1.js) ----------

function normalizarEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''));
}

/** Telefone so com digitos; '' se vazio. */
function normalizarTelefone(tel) {
  return String(tel || '').replace(/\D/g, '');
}

/** Contato normalizado do paciente: {email, telefone} ou {erro}. Vazio e permitido. */
function normalizarContato(contato) {
  contato = contato || {};
  var email = normalizarEmail(contato.email);
  var telefone = normalizarTelefone(contato.telefone);
  if (email && !emailValido(email)) return { erro: 'E-mail inválido.' };
  if (telefone && telefone.length !== 10 && telefone.length !== 11) {
    return { erro: 'Telefone inválido: use DDD + número (10 ou 11 dígitos).' };
  }
  return { email: email, telefone: telefone };
}

function _hex_(bytes) {
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var v = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    hex += (v < 16 ? '0' : '') + v.toString(16);
  }
  return hex;
}

function _bytesDeHex_(hex) {
  var out = [];
  for (var i = 0; i + 1 < hex.length; i += 2) {
    var v = parseInt(hex.substr(i, 2), 16);
    out.push(v > 127 ? v - 256 : v);
  }
  return out;
}

function _sha256Hex_(texto) {
  return _hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(texto), Utilities.Charset.UTF_8));
}

function _hmacHex_(mensagem, chave) {
  return _hex_(Utilities.computeHmacSha256Signature(String(mensagem), String(chave), Utilities.Charset.UTF_8));
}

/** Comparacao em tempo constante (mesmo custo qualquer que seja a primeira diferenca). */
function _iguaisTempoConstante_(a, b) {
  a = String(a || ''); b = String(b || '');
  var dif = a.length ^ b.length;
  var n = Math.max(a.length, b.length);
  for (var i = 0; i < n; i++) {
    dif |= (a.charCodeAt(i % (a.length || 1)) || 0) ^ (b.charCodeAt(i % (b.length || 1)) || 0);
  }
  return dif === 0;
}

function _aleatorioHex_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function _b64url_(dados) {
  var b64 = typeof dados === 'string'
    ? Utilities.base64EncodeWebSafe(dados, Utilities.Charset.UTF_8)
    : Utilities.base64EncodeWebSafe(dados);
  return b64.replace(/=+$/, '');
}

function _deB64url_(texto) {
  var s = String(texto);
  while (s.length % 4) s += '=';
  return Utilities.newBlob(Utilities.base64DecodeWebSafe(s)).getDataAsString('UTF-8');
}

/**
 * Hash v2 (18.1): HMAC-SHA256 iterado, com a senha como chave e o sal como semente.
 * Desde o 18.2.1 so serve para CONFERIR senha ainda guardada em v2; nada mais grava v2.
 */
function _hashSenha_(senha, salHex, iter) {
  var bloco = String(salHex);
  for (var i = 0; i < iter; i++) bloco = _hmacHex_(bloco, senha);
  return 'v2$' + salHex + '$' + iter + '$' + bloco;
}

/**
 * Pimenta do hash de senha (18.2.1): segredo que mora so nas propriedades do script,
 * nunca nas planilhas, nos backups, no codigo ou em log. Separada de SEGREDO_SESSAO
 * (trocar o segredo de sessao nao invalida senhas). Sem ela nenhuma senha e gravada
 * nem conferida — o servidor nunca cai para v2 em silencio.
 */
function _pimentaSenha_() {
  return PropertiesService.getScriptProperties().getProperty('PIMENTA_SENHA');
}

/**
 * Hash v3: o mesmo HMAC-SHA256 iterado do v2, mas a chave e HMAC-SHA256(pimenta, senha)
 * em vez da senha crua. Quem tiver so a copia da planilha nao consegue testar senhas.
 */
function _hashSenhaV3_(senha, salHex, iter, pimenta) {
  var chave = _hmacHex_(String(senha), pimenta);
  var bloco = String(salHex);
  for (var i = 0; i < iter; i++) bloco = _hmacHex_(bloco, chave);
  return 'v3$' + salHex + '$' + iter + '$' + bloco;
}

/** Hash v3 de uma senha nova; '' (e log no servidor) se a pimenta nao estiver configurada. */
function gerarHashSenha(senha) {
  var pimenta = _pimentaSenha_();
  if (!pimenta) { console.error('gerarHashSenha: PIMENTA_SENHA ausente nas propriedades do script; senha nao gravada.'); return ''; }
  return _hashSenhaV3_(senha, _aleatorioHex_(), ITER_SENHA, pimenta);
}

/** Custo de uma conferencia real, para conta inexistente, sem senha ou com hash invalido. */
function _hashDeDescarte_(senha, pimenta) {
  _hashSenhaV3_(String(senha || ''), '0', ITER_SENHA, pimenta || '0');
}

/**
 * Confere a senha contra o hash guardado. Aceita v3 e v2 (o v1 morreu na virada do 18.1).
 * Sem pimenta configurada recusa tudo, inclusive v2, e registra no log do servidor.
 */
function conferirSenha(senha, guardado) {
  var pimenta = _pimentaSenha_();
  if (!pimenta) { console.error('conferirSenha: PIMENTA_SENHA ausente nas propriedades do script; senha nao conferida.'); return false; }
  var partes = String(guardado || '').split('$');
  var iter = parseInt(partes[2], 10);
  if (partes.length !== 4 || (partes[0] !== 'v3' && partes[0] !== 'v2') || !(iter > 0) || !senha) {
    // conta sem senha (convidada) ou hash invalido: mesmo custo de uma conferencia real
    _hashDeDescarte_(senha, pimenta);
    return false;
  }
  var calculado = partes[0] === 'v3' ? _hashSenhaV3_(String(senha), partes[1], iter, pimenta) : _hashSenha_(String(senha), partes[1], iter);
  return _iguaisTempoConstante_(calculado, String(guardado));
}

/**
 * Impressao da credencial no cracha (18.1.2): muda quando a senha muda e e
 * diferente numa conta recriada com a mesma sigla, derrubando crachas antigos.
 */
function impressaoCracha(senhaHash) {
  return _sha256Hex_('cracha|' + String(senhaHash || '')).slice(0, 16);
}

/** Cracha de sessao: dados = {tipo, sigla, profissional_id, impressao}; agoraMs = Date.now(). */
function emitirToken(dados, segredo, agoraMs) {
  var expira = agoraMs + SESSAO_HORAS * 3600 * 1000;
  var corpo = _b64url_([dados.tipo, dados.sigla, dados.profissional_id, expira, dados.impressao].join('|'));
  return corpo + '.' + _hmacHex_(corpo, segredo);
}

/** Le e confere a assinatura e a validade; devolve {tipo, sigla, profissional_id, expira, impressao} ou null. */
function lerToken(token, segredo, agoraMs) {
  if (!token || !segredo) return null;
  var partes = String(token).split('.');
  if (partes.length !== 2 || !partes[0] || !partes[1]) return null;
  if (!_iguaisTempoConstante_(_hmacHex_(partes[0], segredo), partes[1])) return null;
  var campos;
  try { campos = _deB64url_(partes[0]).split('|'); } catch (e) { return null; }
  if (campos.length !== 5) return null;
  var expira = parseInt(campos[3], 10);
  if (!(expira > agoraMs)) return null;
  if (PERFIS.indexOf(campos[0]) === -1 || !campos[1] || !campos[2] || !campos[4]) return null;
  return { tipo: campos[0], sigla: campos[1], profissional_id: campos[2], expira: expira, impressao: campos[4] };
}

/** Link de uso unico: 32 bytes aleatorios em base64url (o servidor guarda so o SHA-256). */
function gerarTokenLink() {
  return _b64url_(_bytesDeHex_(_aleatorioHex_() + _aleatorioHex_()));
}

/**
 * Sigla gerada para paciente novo: iniciais do nome (2-3 letras, sem acento,
 * sem "de/da/do/das/dos/e"); se colidir com `existentes` (lista em caixa alta),
 * acrescenta 2 caracteres aleatorios. Sempre dentro de ^[A-Z0-9_]{2,10}$.
 */
function gerarSiglaPaciente(nome, existentes, aleatorio) {
  aleatorio = aleatorio || Math.random;
  var limpo = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ');
  var palavras = limpo.split(/\s+/).filter(function (p) { return p && ['DE', 'DA', 'DO', 'DAS', 'DOS', 'E'].indexOf(p) === -1; });
  var base;
  if (palavras.length === 0) base = 'PAC';
  else if (palavras.length === 1) base = palavras[0].slice(0, 2);
  else if (palavras.length === 2) base = palavras[0][0] + palavras[1][0];
  else base = palavras[0][0] + palavras[1][0] + palavras[palavras.length - 1][0];
  if (base.length < 2) base = (base + 'X').slice(0, 2);
  var usados = {};
  (existentes || []).forEach(function (x) { usados[String(x).toUpperCase()] = true; });
  if (!usados[base]) return base;
  var alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (var t = 0; t < 50; t++) {
    var cand = base + alfabeto[Math.floor(aleatorio() * alfabeto.length)] + alfabeto[Math.floor(aleatorio() * alfabeto.length)];
    if (!usados[cand]) return cand;
  }
  return null;
}

/** Escapador de HTML do backend (16.11; antes era local de montarEmail): & < > " ' */
function _escHtml_(t) {
  return String(t === undefined || t === null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Corpo dos e-mails (texto puro e HTML), com os textos aprovados.
 * 18.1.3: `profissionalNome` (opcional) acrescenta a linha "Acompanhamento com: <nome>"
 * — usada na redefinicao quando o mesmo e-mail tem conta com mais de um profissional.
 * 18.10: `assinatura` = linhas de quem assina (_assinaturaDe_): o profissional dono
 * do paciente; nos e-mails de profissional e de admin, o admin do sistema.
 * 16.11: o HTML segue o layout aprovado no Design (_layoutEmail_); o texto puro nao mudou.
 */
function montarEmail(tipoEmail, nome, link, profissionalNome, assinatura) {
  var linhasAssinatura = assinatura || [];
  var convite = tipoEmail === 'convite';
  var assunto = convite ? 'Seu acesso ao COGNIATIVO' : 'Redefinir a sua senha no COGNIATIVO';
  var ola = convite ? 'Olá, ' + nome + '.' : 'Olá.';
  var paragrafo = convite
    ? 'Seu acesso ao COGNIATIVO, o sistema de acompanhamento que usamos entre as sessões, está pronto. Para criar a sua senha, abra este link (ele vale por 48 horas e só funciona uma vez):'
    : 'Recebemos um pedido para redefinir a sua senha no COGNIATIVO. Para criar uma senha nova, abra este link (vale por 48 horas e só funciona uma vez):';
  var aviso = convite
    ? 'Se você não esperava este e-mail, ignore-o. Nada será alterado.'
    : 'Se você não pediu isso, ignore este e-mail. Sua senha atual continua a mesma.';
  var acompanhamento = profissionalNome ? 'Acompanhamento com: ' + profissionalNome : '';
  var texto = [EMAIL_DESTAQUE, '', ola, '', paragrafo]
    .concat(acompanhamento ? ['', acompanhamento] : [])
    .concat(['', link, '', aviso, ''])
    .concat(linhasAssinatura).join('\n');
  var h = EMAIL_HTML[convite ? 'convite' : 'redefinicao'];
  var html = _layoutEmail_({ previa: h.previa, titulo: h.titulo, acompanhamento: acompanhamento, ola: ola,
    paragrafo: paragrafo, botao: h.botao, link: link, aviso: aviso, assinatura: linhasAssinatura });
  return { assunto: assunto, texto: texto, html: html };
}

/**
 * 16.11: HTML do e-mail no layout do Design (entrega marca_email de 10/10/2026): tabelas com estilo
 * inline, 600 px no maximo, botao "a prova de balas", logo embutido como cid:logo (_enviarEmail_).
 * Todo texto passa por _escHtml_. Linhas opcionais: "Acompanhamento com:" e a segunda linha da assinatura.
 */
function _layoutEmail_(p) {
  var F = 'font-family:Figtree, Arial, Helvetica, sans-serif;';
  var esp = function (px) { return '<tr><td style="height:' + px + 'px;line-height:' + px + 'px;font-size:0">&nbsp;</td></tr>'; };
  var par = function (t, tam, alt, cor) { return '<tr><td><p style="margin:0;' + F + 'font-size:' + tam + 'px;line-height:' + alt + 'px;color:' + cor + ';">' + t + '</p></td></tr>'; };
  var link = _escHtml_(p.link);
  var ass = p.assinatura || [];
  var linhas = [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light only">',
    '<meta name="supported-color-schemes" content="light only">',
    '<title>COGNIATIVO</title>',
    '</head>',
    '<body style="margin:0;padding:0;background-color:#F3F3F8;">',
    '<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;color:#F3F3F8;">' + _escHtml_(p.previa) + '</div>',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3F3F8" style="background-color:#F3F3F8;">',
    '<tr><td align="center" style="padding:28px 12px;">',
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">',
    '<tr><td bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #E2E1EE;border-radius:14px;padding:28px 32px 30px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">',
    '<tr><td><img src="cid:logo" alt="COGNIATIVO" width="240" height="56" style="display:block;border:0;outline:none;width:240px;height:56px;"></td></tr>',
    esp(26),
    '<tr><td><h1 style="margin:0;' + F + 'font-size:22px;line-height:28px;font-weight:600;color:#1D1B2B;">' + _escHtml_(p.titulo) + '</h1></td></tr>'
  ];
  if (p.acompanhamento) {
    linhas.push(esp(12));
    linhas.push('<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#E7E6F5" style="background-color:#E7E6F5;border-radius:16px;padding:7px 12px;' + F + 'font-size:13px;line-height:18px;font-weight:600;color:#3D3A6B;">' + _escHtml_(p.acompanhamento) + '</td></tr></table></td></tr>');
  }
  linhas.push(esp(14), par(_escHtml_(p.ola), 15, 23, '#3F3C52'));
  if (p.paragrafo || !p.linhas) linhas.push(esp(10), par(_escHtml_(p.paragrafo), 15, 23, '#3F3C52'));
  // Fase 20: corpo em varias linhas (o demonstrativo da cobranca), cada uma escapada
  if (p.linhas && p.linhas.length) linhas.push(esp(10), par(p.linhas.map(function (l) { return _escHtml_(l); }).join('<br>'), 15, 23, '#3F3C52'));
  // 20.2: grade opcional (cabecalho + linhas), toda celula escapada — a agenda que vai ao profissional
  if (p.tabela && p.tabela.linhas && p.tabela.linhas.length) {
    var cel = 'padding:8px 8px;border-bottom:1px solid #E2E1EE;text-align:left;vertical-align:top;' + F + 'font-size:14px;line-height:20px;';
    // celula [principal, secundario]: a segunda linha vai menor e mais clara (cabe na largura de um telefone)
    var conteudo = function (c) { return Array.isArray(c) ? _escHtml_(c[0]) + '<br><span style="font-size:13px;line-height:18px;color:#5E5B73;">' + _escHtml_(c[1]) + '</span>' : _escHtml_(c); };
    linhas.push(esp(14), '<tr><td><table width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;border:1px solid #E2E1EE;">' +
      '<tr>' + p.tabela.cab.map(function (c) { return '<th bgcolor="#F3F3F8" style="' + cel + 'background-color:#F3F3F8;font-weight:600;color:#3D3A6B;">' + _escHtml_(c) + '</th>'; }).join('') + '</tr>' +
      p.tabela.linhas.map(function (l) { return '<tr>' + l.map(function (c) { return '<td style="' + cel + 'color:#1D1B2B;">' + conteudo(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</table></td></tr>');
  }
  // 14.5: segundo link do e-mail de sessao (endereco no mapa ou sala do Meet)
  if (p.linkExtra && p.linkExtra.url) linhas.push(esp(10), par('<a href="' + _escHtml_(p.linkExtra.url) + '" target="_blank" style="color:#4C4A8F;text-decoration:underline;font-weight:600;">' + _escHtml_(p.linkExtra.rotulo) + '</a>', 15, 23, '#3F3C52'));
  if (!p.semBotao) { // Fase 20: a cobranca vai sem botao (quem paga pode nao ter acesso)
  linhas.push(esp(22));
  linhas.push('<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#4C4A8F" style="background-color:#4C4A8F;border-radius:999px;"><a href="' + link + '" target="_blank" style="display:block;' + F + 'font-size:15px;line-height:16px;font-weight:600;color:#FFFFFF;text-decoration:none;padding:14px 26px;border-radius:999px;">' + _escHtml_(p.botao) + '</a></td></tr></table></td></tr>');
  if (p.sobBotao) linhas.push(esp(12), par(_escHtml_(p.sobBotao), 13, 20, '#5E5B73')); // 19.2.1: linha sob o botao (lembrete)
  // 14.34: botoes secundarios do e-mail de sessao ("Reagendar" e "Cancelar"), lado a lado, com contorno
  if (p.acoes && p.acoes.length) {
    linhas.push(esp(14), '<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' + p.acoes.map(function (a, i) {
      return (i ? '<td style="width:10px;font-size:0;line-height:0;">&nbsp;</td>' : '') +
        '<td bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #4C4A8F;border-radius:999px;"><a href="' + _escHtml_(a.url) + '" target="_blank" style="display:block;' + F +
        'font-size:15px;line-height:16px;font-weight:600;color:#4C4A8F;text-decoration:none;padding:12px 22px;border-radius:999px;">' + _escHtml_(a.rotulo) + '</a></td>';
    }).join('') + '</tr></table></td></tr>');
    if (p.sobAcoes) linhas.push(esp(12), par(_escHtml_(p.sobAcoes), 13, 20, '#5E5B73'));
  }
  linhas.push(esp(18), par(_escHtml_(EMAIL_LINK_RESERVA) + '<br><a href="' + link + '" target="_blank" style="color:#4C4A8F;text-decoration:underline;word-break:break-all;">' + link + '</a>', 13, 20, '#5E5B73'));
  }
  linhas.push(esp(24), '<tr><td><div style="height:1px;line-height:1px;font-size:0;background-color:#E2E1EE;">&nbsp;</div></td></tr>', esp(24));
  linhas.push(par(_escHtml_(p.aviso), 13, 20, '#5E5B73'));
  if (ass.length) {
    linhas.push(esp(18), par('<strong>' + _escHtml_(ass[0]) + '</strong>' +
      (ass[1] ? '<br><span style="font-size:13px;line-height:20px;color:#5E5B73;">' + _escHtml_(ass[1]) + '</span>' : ''), 15, 22, '#1D1B2B'));
  }
  linhas.push(
    '</table>',
    '</td></tr>',
    '<tr><td align="center" style="padding:18px 20px 0;">',
    '<p style="margin:0;' + F + 'font-size:12px;line-height:18px;color:#6E6B80;text-align:center;">' + _escHtml_(EMAIL_DESTAQUE) + '<br>' + _escHtml_(EMAIL_RODAPE) + '</p>',
    '</td></tr>',
    '</table>',
    '</td></tr>',
    '</table>',
    '</body>',
    '</html>');
  return linhas.join('\n');
}

/** Genero como o sistema o guarda: 'M', 'F' ou '' (sem escolha = textos no masculino, como sempre foi). */
function _generoDe_(v) {
  var g = String(v === undefined || v === null ? '' : v).trim().toUpperCase();
  return g === 'M' || g === 'F' ? g : '';
}

/**
 * Linhas da assinatura: nome e, se houver CRP, "Psicólogo — CRP <numero>" ou, com
 * genero 'F' (18.8.1), "Psicóloga — CRP <numero>".
 */
function _assinaturaDe_(nome, crp, genero) {
  var n = String(nome || '').trim();
  if (!n) return [];
  var c = String(crp || '').trim().replace(/^crp\s*/i, '');
  return c ? [n, (_generoDe_(genero) === 'F' ? 'Psicóloga' : 'Psicólogo') + ' — CRP ' + c] : [n];
}

/** Assinatura do profissional (aba Profissionais: nome_completo, crp e genero, se as colunas existirem). */
function _assinaturaDoProfissional_(profissionalId) {
  var prof = buscarProfissional(profissionalId);
  return prof ? _assinaturaDe_(prof.nome_completo, prof.crp, prof.genero) : [];
}

/**
 * Assinatura dos e-mails de profissional e de admin: o primeiro admin ativo (aba Admins).
 * 18.8.1: so o nome — o admin e o controlador do sistema, nao psicologo (sem CRP e sem genero).
 */
function _assinaturaDoSistema_() {
  var admins = lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_ADMINS);
  for (var i = 0; i < admins.length; i++) {
    if (_estaAtivo_(admins[i].ativo)) return _assinaturaDe_(admins[i].nome_completo);
  }
  return [];
}

function primeiroNome(nome) {
  return String(nome || '').trim().split(/\s+/)[0] || '';
}

// ---------- planilhas: celulas seguras, colunas, indice e tokens ----------

/**
 * 18.2 — trava unica de gravacao: todo valor vindo de quem digita passa por aqui
 * antes de setValue/setValues/appendRow. So age em string: se comeca com = + - @,
 * tab, retorno de carro ou apostrofo, ganha um apostrofo na frente — o Sheets guarda
 * o texto como digitado (o apostrofo some na leitura) e nunca o trata como formula.
 * Numero, booleano, Date, null e vazio passam intactos (notas e intensidades seguem
 * numeros). Valor que o SERVIDOR ja montou com apostrofo nao passa por aqui (ganharia
 * um segundo, que ficaria gravado): ver `camposServidor` em _atualizarLinhaPorChave_.
 */
function _celulaSegura_(v) {
  if (typeof v !== 'string') return v;
  return /^[=+\-@\t\r']/.test(v) ? "'" + v : v;
}

/**
 * 18.2 (decisao 1b) — colunas de TEXTO LIVRE, pelo nome do cabecalho: o que a pessoa
 * digita num campo aberto fica como digitado. Sem isto o Sheets retipa ("10/10" e
 * "1-2" viram data, "13:00" vira hora, "0123" vira 123 — medido em 03/10). Sao: todas
 * as colunas da Anamnese menos timestamp, versao_formulario e data_nascimento; os
 * campos abertos do registro (humor_observacoes e os *_o_que); os dois campos abertos
 * das escalas; nome, nome_completo, observacoes e crp dos cadastros. FORA (seguem so
 * com a regra dos caracteres perigosos): toda coluna que alguma leitura trata como
 * data, hora ou numero — data_*, hora_registro, humor_nivel, itens e escores das
 * escalas — e as colunas estruturadas (subgrupos do registro, *_preenchido, faixa,
 * instrumento, alertas, lock e auditoria).
 */
var COLUNAS_TEXTO_LIVRE_FORA_ANAMNESE = ['timestamp', 'versao_formulario', 'data_nascimento'];
var COLUNAS_TEXTO_LIVRE_AVULSAS = ['nome', 'observacoes', 'crp', 'humor_observacoes', 'item_funcional_texto', 'ind_nome',
  'valor_anterior', // 18.6: Anamnese_Historico
  'criado_por_nome']; // 18.6.2

function _colunaTextoLivre_(col) {
  var c = String(col);
  if (COLUNAS_TEXTO_LIVRE_AVULSAS.indexOf(c) !== -1 || /_o_que$/.test(c)) return true;
  return HEADERS_ANAMNESE.indexOf(c) !== -1 && COLUNAS_TEXTO_LIVRE_FORA_ANAMNESE.indexOf(c) === -1;
}

/**
 * Valor pronto para a celula da coluna `col`: em coluna de texto livre ou de
 * identificacao (_colunaTexto_), toda string nao vazia ganha o apostrofo (texto
 * literal); nas demais vale so a _celulaSegura_. Numero, booleano, Date, null e vazio
 * passam intactos. O apostrofo e a protecao de fato: appendRow IGNORA o formato @ da
 * coluna e ainda o desfaz na linha nova (medido em 03/10) — o formato sozinho so
 * segura setValue em linha que ja existia.
 */
function _celulaTexto_(col, v) {
  if (typeof v === 'string' && v !== '' && (_colunaTextoLivre_(col) || _colunaTexto_(col))) return "'" + v;
  return _celulaSegura_(v);
}

/**
 * 18.2 — colunas de identificacao gravadas como TEXTO (formato @): o Sheets retipa
 * texto literal (sigla "1E5" vira numero, CPF e CEP perdem o zero, "2026-10" vira
 * data — licao 105). Vale pelo NOME do cabecalho. Fora: coluna de data, hora ou
 * numero que alguma leitura trate como Date ou use em conta. O formato vale para as
 * linhas que ja existem e para setValue; linha nova (appendRow) depende do apostrofo
 * de _celulaTexto_, que cobre estas mesmas colunas.
 */
var COLUNAS_TEXTO = ['sigla', 'profissional_id', 'email', 'telefone', 'cep', 'zip_code', 'cpf', 'rg',
  'email_destino', 'aceite_politica_em', 'aceite_politica_versao',
  'controle_id', 'id_envio', 'ind_atualizado_em', 'atualizado_em']; // 18.10

function _colunaTexto_(col) {
  var c = String(col);
  return COLUNAS_TEXTO.indexOf(c) !== -1 || /_(email|telefone)$/.test(c);
}

/**
 * Aplica o formato @ nas colunas de identificacao da aba, pelo cabecalho. So nos
 * caminhos que CRIAM aba ou coluna — nenhuma gravacao paga por isso.
 */
function _formatarColunasTexto_(aba, header) {
  for (var i = 0; i < header.length; i++) {
    if (_colunaTexto_(header[i])) aba.getRange(1, i + 1, aba.getMaxRows(), 1).setNumberFormat('@');
  }
}

/** Garante as colunas em `lista` no cabecalho da aba (aditivo); devolve o cabecalho. */
function _garantirColunas_(aba, lista) {
  // 14.12: o cabecalho de cada aba e lido uma vez por chamada (a memoria so acerta com a mesma instancia da aba — ver _ageAba_)
  var guardado = _MEMO_.age ? _MEMO_.age.cabs.get(aba) : null;
  var header = guardado;
  if (!header) {
    var ultima = Math.max(aba.getLastColumn(), 1);
    header = aba.getRange(1, 1, 1, ultima).getValues()[0];
    if (header.length === 1 && header[0] === '') header = [];
    if (_MEMO_.age) _MEMO_.age.cabs.set(aba, header);
  }
  lista.forEach(function (col) {
    if (header.indexOf(col) === -1) {
      header.push(col);
      _loteLimpar_(); // 14.45: coluna nova = o cabecalho que veio no lote ja nao vale
      aba.getRange(1, header.length).setValue(col).setFontWeight('bold');
      // 18.2: coluna de identificacao ja nasce como texto
      if (_colunaTexto_(col)) aba.getRange(1, header.length, aba.getMaxRows(), 1).setNumberFormat('@');
    }
  });
  return header;
}

/** Grava uma linha nova pelo nome do cabecalho (campos ausentes ficam vazios). */
function _anexarPorCabecalho_(aba, header, valores) {
  _memoEsquecerPacientes_(); // 14.12: linha nova (pode ser um paciente)
  aba.appendRow(header.map(function (col) { return valores[col] !== undefined ? _celulaTexto_(col, valores[col]) : ''; }));
}

function _abaIndice_() {
  var aba = _abrirPlanilha_(SISTEMA_VMC_ID).getSheetByName(ABA_INDICE_SIGLAS);
  _garantirColunas_(aba, ['sigla_global', 'sigla', 'tipo', 'profissional_id', 'data_cadastro', 'email']);
  return aba;
}

function _anexarIndice_(sigla, tipo, profissionalId, email) {
  var aba = _abaIndice_();
  var header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  _anexarPorCabecalho_(aba, header, {
    sigla_global: sigla + '|' + tipo + '|' + profissionalId,
    sigla: sigla, tipo: tipo, profissional_id: profissionalId,
    data_cadastro: Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'),
    email: normalizarEmail(email)
  });
  _memoEsquecerIndice_();
  // 18.11: conta nova — nada de uma conta antiga com a mesma sigla (ou o mesmo id) fica no cache do script
  var chavesNovas = [_chavePortao_(tipo, sigla, profissionalId)];
  if (tipo === 'paciente') chavesNovas.push('dono:' + _siglaChave_(sigla), 'planilha:' + _siglaChave_(sigla));
  if (tipo === 'profissional') chavesNovas.push('controle:' + String(profissionalId).trim());
  _cacheEsquecer_(chavesNovas);
}

/** Linhas do Indice como objetos {linha, sigla, tipo, profissional_id, email}. */
function _lerIndice_() {
  var aba = _abaIndice_();
  var dados = aba.getDataRange().getValues();
  var h = dados[0];
  var iS = h.indexOf('sigla'), iT = h.indexOf('tipo'), iP = h.indexOf('profissional_id'), iE = h.indexOf('email');
  var out = [];
  for (var i = 1; i < dados.length; i++) {
    out.push({
      linha: i + 1,
      sigla: String(dados[i][iS] || '').trim().toUpperCase(),
      tipo: String(dados[i][iT] || '').trim().toLowerCase(),
      profissional_id: String(dados[i][iP] || '').trim(),
      email: normalizarEmail(dados[i][iE])
    });
  }
  return { aba: aba, header: h, linhas: out };
}

/** Todas as contas do perfil com aquele e-mail. 18.1.3: um e-mail de paciente pode ter uma conta por profissional. */
function _contasPorEmail_(tipo, email) {
  // 18.11: so leitura — o Indice vem de _indiceValores_ (lido uma vez por chamada, sem conferir colunas)
  var dados = _indiceValores_();
  var out = [];
  if (!dados || dados.length < 2) return out;
  var h = dados[0];
  var iS = h.indexOf('sigla'), iT = h.indexOf('tipo'), iP = h.indexOf('profissional_id'), iE = h.indexOf('email');
  if (iS === -1 || iT === -1 || iP === -1 || iE === -1) return out;
  for (var i = 1; i < dados.length; i++) {
    var mail = normalizarEmail(dados[i][iE]);
    if (String(dados[i][iT] || '').trim().toLowerCase() !== tipo || !mail || mail !== email) continue;
    out.push({ linha: i + 1, sigla: String(dados[i][iS] || '').trim().toUpperCase(), tipo: tipo,
      profissional_id: String(dados[i][iP] || '').trim(), email: mail });
  }
  return out;
}

/** Primeira conta do perfil com aquele e-mail (profissional e admin: no máximo uma). */
function _contaPorEmail_(tipo, email) {
  var contas = _contasPorEmail_(tipo, email);
  return contas.length ? contas[0] : null;
}

/**
 * Grava o e-mail de (sigla, tipo) no Indice. Recusa e-mail ja usado por outra conta
 * do mesmo perfil — para paciente (18.1.3), so entre os pacientes do MESMO
 * profissional (a recusa global revelava a um profissional que a pessoa ja era
 * paciente de outro); para profissional e admin a unicidade segue global.
 */
function _gravarEmailIndice_(sigla, tipo, email) {
  var idx = _lerIndice_();
  var siglaU = String(sigla).toUpperCase();
  var alvo = null;
  for (var i = 0; i < idx.linhas.length; i++) {
    if (idx.linhas[i].tipo === tipo && idx.linhas[i].sigla === siglaU) { alvo = idx.linhas[i]; break; }
  }
  if (!alvo) return { ok: false, erro: 'Conta não encontrada no índice.' };
  for (var j = 0; j < idx.linhas.length; j++) {
    var o = idx.linhas[j];
    if (o.tipo !== tipo || o.sigla === siglaU || !email || o.email !== email) continue;
    if (tipo === 'paciente' && o.profissional_id !== alvo.profissional_id) continue;
    return { ok: false, erro: 'Este e-mail já está em uso por outra conta.' };
  }
  idx.aba.getRange(alvo.linha, idx.header.indexOf('email') + 1).setValue(_celulaTexto_('email', email));
  _memoEsquecerIndice_();
  _portaoEsquecer_([alvo]); // 18.11: e-mail da conta mudou
  return { ok: true, mudou: alvo.email !== normalizarEmail(email) };
}

/**
 * Atualiza colunas de uma linha localizada por `chave` = valor (comparacao sem caixa).
 * `campos` passa pela trava (_celulaTexto_). `camposServidor` (opcional, 18.2) e
 * gravado como veio: so para valor montado pelo servidor que ja traz o proprio
 * apostrofo (aceite da politica) — a trava lhe daria um segundo.
 */
function _atualizarLinhaPorChave_(aba, colChave, valorChave, campos, camposServidor) {
  _memoEsquecerPacientes_(); // 14.12: a linha de um cadastro mudou
  var doServidor = camposServidor || {};
  var header = _garantirColunas_(aba, Object.keys(campos).concat(Object.keys(doServidor)));
  var dados = aba.getDataRange().getValues();
  var iChave = header.indexOf(colChave);
  if (iChave === -1) return false;
  var alvo = String(valorChave).trim().toUpperCase();
  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][iChave]).trim().toUpperCase() === alvo) {
      for (var col in campos) aba.getRange(i + 1, header.indexOf(col) + 1).setValue(_celulaTexto_(col, campos[col]));
      for (var colS in doServidor) aba.getRange(i + 1, header.indexOf(colS) + 1).setValue(doServidor[colS]);
      return true;
    }
  }
  return false;
}

function _abaTokens_() {
  var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
  var aba = planilha.getSheetByName(ABA_TOKENS);
  if (!aba) aba = planilha.insertSheet(ABA_TOKENS);
  _garantirColunas_(aba, COLUNAS_TOKENS);
  return aba;
}

function _expiraMs_(valor) {
  return valor instanceof Date ? valor.getTime() : Date.parse(String(valor));
}

/**
 * Gera um link de uso unico (48 h) para (tipo, sigla), preso ao e-mail de destino.
 * 18.1.2: os links pendentes da conta coexistem (e-mail e WhatsApp); o uso de um
 * invalida os outros (_invalidarLinks_). Teto de LINKS_PENDENTES_MAX: o mais antigo
 * vira 'substituido'. Linhas vencidas ha mais de LINKS_GUARDA_DIAS saem da aba.
 */
function _criarLinkAtivacao_(tipo, sigla, profissionalId, finalidade, emailDestino) {
  var aba = _abaTokens_();
  var dados = aba.getDataRange().getValues();
  var h = dados[0];
  var iT = h.indexOf('tipo'), iS = h.indexOf('sigla'), iU = h.indexOf('usado'), iE = h.indexOf('expira');
  var agora = new Date();
  var siglaU = String(sigla).toUpperCase();
  var limite = agora.getTime() - LINKS_GUARDA_DIAS * 24 * 3600 * 1000;
  var pendentes = [], velhas = [];
  for (var i = 1; i < dados.length; i++) {
    var expira = _expiraMs_(dados[i][iE]);
    if (expira < limite) velhas.push(i + 1);
    else if (String(dados[i][iT]) === tipo && String(dados[i][iS]).toUpperCase() === siglaU && !String(dados[i][iU]) && expira > agora.getTime()) {
      pendentes.push({ linha: i + 1, expira: expira });
    }
  }
  // Primeiro marca (linhas ainda nas posicoes lidas), depois apaga de baixo para cima.
  pendentes.sort(function (a, b) { return a.expira - b.expira; });
  var aDerrubar = pendentes.length - (LINKS_PENDENTES_MAX - 1);
  for (var k = 0; k < aDerrubar; k++) aba.getRange(pendentes[k].linha, iU + 1).setValue('substituido');
  for (var v = velhas.length - 1; v >= 0; v--) aba.deleteRow(velhas[v]);
  var bruto = gerarTokenLink();
  _anexarPorCabecalho_(aba, h, {
    token_hash: _sha256Hex_(bruto), tipo: tipo, sigla: siglaU,
    profissional_id: profissionalId, finalidade: finalidade,
    expira: new Date(agora.getTime() + LINK_HORAS * 3600 * 1000).toISOString(),
    usado: '', criado_em: agora.toISOString(), email_destino: normalizarEmail(emailDestino)
  });
  return SITE_URL + '?ativar=' + bruto;
}

/** Marca como 'substituido' todo link ainda nao usado de (tipo, sigla). */
function _invalidarLinks_(tipo, sigla) {
  var aba = _abaTokens_();
  var dados = aba.getDataRange().getValues();
  var h = dados[0];
  var iT = h.indexOf('tipo'), iS = h.indexOf('sigla'), iU = h.indexOf('usado');
  var siglaU = String(sigla || '').toUpperCase();
  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][iT]) === tipo && String(dados[i][iS]).toUpperCase() === siglaU && !String(dados[i][iU])) {
      aba.getRange(i + 1, iU + 1).setValue('substituido');
    }
  }
}

/** Anula um link recem-criado cujo e-mail nao saiu (nao fica pendente a toa). */
function _anularLink_(url) {
  var link = _linkValido_(_brutoDoLink_(url));
  if (link) link.aba.getRange(link.linha, link.colUsado).setValue('substituido');
}

function _brutoDoLink_(url) {
  var m = String(url || '').match(/[?&]ativar=([A-Za-z0-9_-]+)/);
  return m ? m[1] : '';
}

/** Localiza o link pelo token bruto; devolve {linha, tipo, sigla, profissional_id, email_destino} se valido. */
function _linkValido_(bruto) {
  if (!bruto) return null;
  var aba = _abaTokens_();
  var dados = aba.getDataRange().getValues();
  var h = dados[0];
  var alvo = _sha256Hex_(String(bruto));
  var iH = h.indexOf('token_hash'), iE = h.indexOf('expira'), iU = h.indexOf('usado');
  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][iH]) !== alvo) continue;
    var expira = _expiraMs_(dados[i][iE]);
    if (String(dados[i][iU]) || !(expira > Date.now())) return null;
    return {
      aba: aba, linha: i + 1, colUsado: iU + 1,
      tipo: String(dados[i][h.indexOf('tipo')]),
      sigla: String(dados[i][h.indexOf('sigla')]),
      profissional_id: String(dados[i][h.indexOf('profissional_id')]),
      email_destino: normalizarEmail(dados[i][h.indexOf('email_destino')])
    };
  }
  return null;
}

// ---------- contas: leitura do registro de cada perfil ----------

/**
 * Criterio unico de `ativo` (18.1.2): true, 'sim', 's', 'true' (sem caixa e sem
 * espacos) = ativo; todo o resto, inclusive vazio, false, 'nao', 'não' = inativo.
 */
function _estaAtivo_(v) {
  if (v === true) return true;
  return ['sim', 's', 'true'].indexOf(String(v === undefined || v === null ? '' : v).trim().toLowerCase()) !== -1;
}

/** `ativo` como o cliente sempre recebe: 'Sim' ou 'Nao'. */
function _ativoParaCliente_(v) {
  return _estaAtivo_(v) ? 'Sim' : 'Nao';
}

/** Registro da conta (tipo, sigla, profissional_id): {ativo, senha_hash, nome, email, extra} ou null. */
function _registroDaConta_(tipo, sigla, profissionalId) {
  if (tipo === 'paciente') {
    var pac = buscarPaciente(sigla);
    if (!pac || pac.__profissional_id !== profissionalId) return null;
    var dono = buscarProfissional(profissionalId);
    var ativoPac = _estaAtivo_(pac.ativo) && !!dono && _estaAtivo_(dono.ativo);
    return {
      ativo: ativoPac, senha_hash: pac.senha_hash, nome: pac.nome || '', email: normalizarEmail(pac.email),
      extra: {
        anamnese_preenchida: pac.data_anamnese !== '' && pac.data_anamnese !== null, data_anamnese: pac.data_anamnese,
        // 18.1.6: so o proprio paciente ve, e so como verdadeiro/falso
        aceite_pendente: String(pac.aceite_politica_versao || '') !== POLITICA_VERSAO
      }
    };
  }
  if (tipo === 'profissional') {
    var prof = buscarProfissional(profissionalId);
    if (!prof || String(prof.sigla).trim().toUpperCase() !== String(sigla).toUpperCase()) return null;
    return {
      ativo: _estaAtivo_(prof.ativo), senha_hash: prof.senha_hash,
      nome: prof.nome_completo || '', email: normalizarEmail(prof.email),
      extra: { profissional_id: prof.profissional_id, nome_completo: prof.nome_completo, genero: _generoDe_(prof.genero) } // 18.8.1
    };
  }
  if (tipo === 'admin') {
    var adm = buscarAdmin(profissionalId);
    if (!adm || String(adm.sigla).trim().toUpperCase() !== String(sigla).toUpperCase()) return null;
    return {
      ativo: _estaAtivo_(adm.ativo), senha_hash: adm.senha_hash,
      nome: adm.nome_completo || '', email: normalizarEmail(adm.email),
      extra: { admin_id: adm.admin_id, nome_completo: adm.nome_completo }
    };
  }
  return null;
}

/** Grava `hash` na linha da conta (so a celula senha_hash). Devolve true se gravou. */
function _gravarHashDaConta_(tipo, sigla, profissionalId, hash) {
  var gravou = false;
  if (tipo === 'paciente') {
    var controle = abrirControleDoProfissional(profissionalId);
    gravou = !!controle && _atualizarLinhaPorChave_(controle.getSheetByName(ABA_PACIENTES), 'sigla', sigla, { senha_hash: hash });
  } else {
    var global = _abrirPlanilha_(SISTEMA_VMC_ID);
    if (tipo === 'profissional') gravou = _atualizarLinhaPorChave_(global.getSheetByName(ABA_PROFISSIONAIS), 'profissional_id', profissionalId, { senha_hash: hash });
    if (tipo === 'admin') gravou = _atualizarLinhaPorChave_(global.getSheetByName(ABA_ADMINS), 'admin_id', profissionalId, { senha_hash: hash });
  }
  // 18.11: credencial nova — o portao em cache desta conta cai na hora (o cracha antigo e recusado na chamada seguinte)
  if (gravou) _portaoEsquecer_([{ tipo: tipo, sigla: sigla, profissional_id: profissionalId }]);
  return gravou;
}

/**
 * Troca de senha: grava o hash v3 da senha na linha da conta e invalida os links
 * pendentes dela. Devolve o hash gravado (para o cracha novo) ou false.
 */
function _gravarSenhaDaConta_(tipo, sigla, profissionalId, senha) {
  var hash = gerarHashSenha(senha);
  if (!hash || !_gravarHashDaConta_(tipo, sigla, profissionalId, hash)) return false;
  _invalidarLinks_(tipo, sigla);
  return hash;
}

// ---------- cracha ----------

function _segredoSessao_() {
  // 14.41: uma leitura por pedido (a leitura da Agenda assinava um link por sessao e relia a propriedade a cada um). So o valor existente e guardado.
  if (_MEMO_.segredo) return _MEMO_.segredo;
  var seg = PropertiesService.getScriptProperties().getProperty('SEGREDO_SESSAO');
  if (seg) _MEMO_.segredo = seg;
  return seg;
}

function _respostaSessaoExpirada_() {
  return { ok: false, codigo: 'sessao_expirada', erro: MSG_SESSAO };
}

/** Confere o cracha e o `ativo` da conta; devolve a sessao {tipo, sigla, profissional_id, ...} ou null. */
function _validarToken_(token) {
  // Assinatura e validade primeiro, sempre: cracha adulterado ou expirado nem chega ao cache.
  var dados = lerToken(token, _segredoSessao_(), Date.now());
  if (!dados) return null;
  // 18.11 (8.90): a conferencia de conta ativa feita na planilha vale por ate PORTAO_CACHE_SEG no
  // cache do script, por conta, junto com a impressao da credencial que conferiu. So entra no
  // cache o que a planilha aprovou; cracha de outra credencial nao bate com o guardado e vai a
  // planilha. Toda acao do sistema que muda senha, e-mail, `ativo` ou exclui a conta solta a
  // chave na hora (_portaoEsquecer_) — o atraso de ate 5 min so existe para edicao feita direto
  // na planilha. A mesma ida ao cache ja traz o que a acao vai pedir (Controle e dono).
  var chavePortao = _chavePortao_(dados.tipo, dados.sigla, dados.profissional_id);
  var chaves = [chavePortao];
  if (dados.tipo !== 'admin') chaves.push('controle:' + String(dados.profissional_id).trim());
  if (dados.tipo === 'paciente') chaves.push('dono:' + _siglaChave_(dados.sigla));
  _cacheLerVarias_(chaves);
  var guardado = _portaoConfere_(_cacheLer_(chavePortao), dados.impressao);
  if (guardado) {
    dados.nome = guardado.nome;
    dados.email = guardado.email;
    return dados;
  }
  var reg = _registroDaConta_(dados.tipo, dados.sigla, dados.profissional_id);
  if (!reg || !reg.ativo) return null;
  if (!_iguaisTempoConstante_(impressaoCracha(reg.senha_hash), dados.impressao)) return null;
  _cacheGuardar_(chavePortao, _valorPortao_(reg), PORTAO_CACHE_SEG);
  dados.nome = reg.nome;
  dados.email = reg.email;
  return dados;
}

/** null se a sessao for do perfil exigido; senao a resposta de sessao expirada. */
function _exigir_(s, tipo) {
  return (s && s.tipo === tipo) ? null : _respostaSessaoExpirada_();
}

/** Auth no formato antigo das funcoes prof* ({ok, profissional:{profissional_id, sigla, ...}}). */
function _authProfissional_(s) {
  if (!s || s.tipo !== 'profissional') return _respostaSessaoExpirada_();
  return { ok: true, profissional: { profissional_id: s.profissional_id, sigla: s.sigla, nome_completo: s.nome, email: s.email } };
}

/** Admin da sessao (objeto da aba Admins) ou null. */
function _admDaSessao_(s) {
  if (!s || s.tipo !== 'admin') return null;
  return buscarAdmin(s.profissional_id);
}

/** Sigla do paciente para leituras abertas a paciente e profissional (lerEditandoAuto). */
function _siglaAlvoLeitura_(s, siglaPayload) {
  if (!s) return null;
  if (s.tipo === 'paciente') return s.sigla;
  if (s.tipo === 'profissional' && siglaPayload && resolverProfissionalIdPorSigla(siglaPayload, 'paciente') === s.profissional_id) return siglaPayload;
  return null;
}

// ---------- acoes publicas ----------

/**
 * Login por perfil + e-mail + senha.
 * Saida: { ok:true, token, perfil:{tipo, sigla, nome, email, ...} } ou
 *        { ok:false, erro } (mensagem unica, tambem para conta inativa).
 */
/** Completa a resposta ate `pisoMs` desde t0 (o tempo nao revela qual caminho rodou). */
function _completarPiso_(t0, pisoMs, resposta) {
  var falta = pisoMs - (Date.now() - t0);
  if (falta > 0) Utilities.sleep(falta);
  return resposta;
}

/** Identificador opaco de uma conta na escolha do login (18.1.3): nao expoe sigla nem profissional_id. */
function _idEscolha_(tipo, email, conta, segredo) {
  return _hmacHex_(['escolha', tipo, email, conta.sigla, conta.profissional_id].join('|'), segredo).slice(0, 16);
}

function autenticar(tipo, email, senha, escolha, enxuta) {
  var t0 = Date.now();
  var falha = function (r) { return _completarPiso_(t0, PISO_LOGIN_MS, r || { ok: false, erro: MSG_LOGIN }); };
  var t = String(tipo || '').trim().toLowerCase();
  var e = normalizarEmail(email);
  if (PERFIS.indexOf(t) === -1 || !e || !senha) return falha();
  if (String(senha).length > SENHA_MAXIMA) return falha();

  // A tranca 5 falhas -> 15 min fica (decisao do usuario, 02/10: risco aceito de um
  // terceiro trancar a conta alheia). falhas + 1 e gravado ANTES de conferir a senha,
  // para tentativas em paralelo nao lerem todas o mesmo valor; o acerto remove a chave.
  // 18.2.1: sem a pimenta nenhuma senha e conferida (erro generico; o motivo vai para o log)
  var pimenta = _pimentaSenha_();
  if (!pimenta) { console.error('autenticar: PIMENTA_SENHA ausente nas propriedades do script.'); return falha(); }

  var cache = CacheService.getScriptCache();
  var chave = 'falha:' + t + ':' + e;
  var falhas = parseInt(cache.get(chave) || '0', 10);
  if (falhas >= FALHAS_MAX) return falha({ ok: false, codigo: 'bloqueado', erro: MSG_BLOQUEIO });
  cache.put(chave, String(falhas + 1), BLOQUEIO_SEG);

  // 18.1.3: o e-mail de paciente pode ter uma conta por profissional — a senha decide.
  // A senha e conferida em TODAS as contas ativas; a resposta de falha e a mesma de
  // sempre (mensagem e piso de tempo), sem revelar quantas contas existem.
  var contas = _contasPorEmail_(t, e);
  var acertos = [];
  for (var i = 0; i < contas.length; i++) {
    var r = _registroDaConta_(t, contas[i].sigla, contas[i].profissional_id);
    if (r && r.ativo && conferirSenha(senha, r.senha_hash)) acertos.push({ conta: contas[i], reg: r });
  }
  if (!contas.length) _hashDeDescarte_(senha, pimenta); // sem conta: custo de uma conferencia real (caminho v3)
  if (!acertos.length) return falha();

  var segredo = _segredoSessao_();
  if (!segredo) return { ok: false, erro: 'Servidor sem segredo de sessão.' };

  var alvo = null;
  if (escolha !== undefined && escolha !== null && escolha !== '') {
    // 2a chamada: a senha foi conferida de novo acima; a escolha aponta a conta.
    for (var j = 0; j < acertos.length; j++) {
      if (_iguaisTempoConstante_(_idEscolha_(t, e, acertos[j].conta, segredo), String(escolha))) { alvo = acertos[j]; break; }
    }
    if (!alvo) return falha(); // escolha invalida conta como falha (o falhas+1 la de cima fica)
  } else if (acertos.length === 1) {
    alvo = acertos[0];
  } else {
    // mais de uma conta confere: NENHUM cracha sai; o cliente pergunta o profissional.
    cache.remove(chave); // a senha esta certa — nao e falha
    var opcoes = [];
    for (var m = 0; m < acertos.length; m++) {
      var dono = buscarProfissional(acertos[m].conta.profissional_id);
      opcoes.push({
        id: _idEscolha_(t, e, acertos[m].conta, segredo),
        profissional: dono && dono.nome_completo ? String(dono.nome_completo) : 'Profissional'
      });
    }
    return { ok: false, codigo: 'escolher', opcoes: opcoes };
  }
  cache.remove(chave);

  var conta = alvo.conta, reg = alvo.reg;
  // 18.2.1: senha que conferiu em formato antigo (v2, com qualquer numero de iteracoes)
  // e regravada em v3 aqui, so nesta conta. Nao e troca de senha: nao invalida links.
  // O cracha sai DEPOIS, com a impressao do hash que ficou gravado (se a gravacao
  // falhar, o hash antigo segue valendo e o cracha e emitido sobre ele).
  var hashDaConta = reg.senha_hash;
  if (String(hashDaConta).indexOf('v3$') !== 0) {
    var hashNovo = gerarHashSenha(String(senha));
    // 18.10: a regravacao pega a trava; sem ela, fica para o proximo login
    if (hashNovo && _comTravaSeDer_(function () { return _gravarHashDaConta_(t, conta.sigla, conta.profissional_id, hashNovo); })) hashDaConta = hashNovo;
  }
  var perfil = { tipo: t, sigla: conta.sigla, nome: reg.nome, email: e };
  for (var k in reg.extra) perfil[k] = reg.extra[k];
  var entrada = {
    ok: true,
    token: emitirToken({ tipo: t, sigla: conta.sigla, profissional_id: conta.profissional_id, impressao: impressaoCracha(hashDaConta) }, segredo, Date.now()),
    perfil: perfil
  };
  // 18.11: a conta acabou de ser conferida na planilha (ativa, senha certa) — o portao ja nasce em
  // cache, com a impressao do hash que ficou gravado; a primeira chamada depois do login nao reabre a Sistema_VMC.
  _cacheGuardar_(_chavePortao_(t, conta.sigla, conta.profissional_id),
    _valorPortao_({ senha_hash: hashDaConta, nome: reg.nome, email: reg.email }), PORTAO_CACHE_SEG);
  // 18.11: o profissional entra direto na lista de pacientes — ela vai na resposta do login e a tela
  // nao faz a segunda chamada (cada ida ao Apps Script custa mais de 1 s so de caminho). Sem a
  // lista (erro aqui), o cliente pede profListarPacientes como antes.
  if (t === 'profissional') {
    try {
      var lista = listarPacientesDoProfissional({ tipo: t, sigla: conta.sigla, profissional_id: conta.profissional_id, nome: reg.nome, email: reg.email }, enxuta === true);
      if (lista && lista.ok === true) { entrada.pacientes = lista.pacientes; entrada.email_pacientes = lista.email_pacientes; } // 14.10
    } catch (erroLista) {
      console.error('autenticar: lista de pacientes nao foi junto: ' + String(erroLista && erroLista.message || erroLista).slice(0, 120));
    }
  }
  return entrada;
}

/**
 * Pede um link de redefinicao. Resposta identica (e com o mesmo piso de tempo)
 * exista ou nao o e-mail, com ou sem cota, com ou sem falha do envio.
 * 18.1.2: 1 pedido por (perfil, e-mail) a cada 15 min, conferido antes de qualquer
 * leitura de planilha; cota propria (REDEFINICOES_DIA_MAX) conferida antes de criar
 * o link; link anulado se o e-mail nao sair; links pendentes (convite) continuam.
 */
function pedirRedefinicao(tipo, email) {
  var t0 = Date.now();
  var resposta = { ok: true, mensagem: MSG_REDEFINICAO };
  try {
    var t = String(tipo || '').trim().toLowerCase();
    var e = normalizarEmail(email);
    if (PERFIS.indexOf(t) === -1 || !emailValido(e)) return _completarPiso_(t0, PISO_REDEF_MS, resposta);
    var cache = CacheService.getScriptCache();
    var chave = 'redef:' + t + ':' + e;
    if (cache.get(chave)) return _completarPiso_(t0, PISO_REDEF_MS, resposta);
    cache.put(chave, '1', REDEF_INTERVALO_SEG);
    // 18.1.3: um link e um e-mail por conta ativa (o e-mail de paciente pode ter uma
    // conta por profissional). A cota e reservada de uma vez: se nao couberem todos,
    // nenhum e-mail sai e nenhum link fica.
    var contas = _contasPorEmail_(t, e);
    var ativas = [];
    for (var i = 0; i < contas.length; i++) {
      var reg = _registroDaConta_(t, contas[i].sigla, contas[i].profissional_id);
      // 14.10: o e-mail do paciente sai da conta do profissional dele; sem a permissao, nao sai (o profissional reenvia o acesso pelo WhatsApp)
      if (reg && reg.ativo && (t !== 'paciente' || _emailPermitido_(contas[i].profissional_id))) ativas.push(contas[i]);
    }
    // 18.10: o trecho que grava (cota, links) roda na trava; o piso de tempo fica fora dela
    if (ativas.length) _comTrava_(function () {
      if (!_reservarEmail_('redefinicoes', ativas.length)) return;
      for (var j = 0; j < ativas.length; j++) {
        // Com mais de uma conta, cada e-mail diz o profissional ("Acompanhamento com: …")
        var profNome = '';
        if (ativas.length > 1) {
          var dono = buscarProfissional(ativas[j].profissional_id);
          profNome = dono ? String(dono.nome_completo || '') : '';
        }
        // 18.10: paciente -> assina o profissional dono; profissional e admin -> o admin do sistema
        var assina = t === 'paciente' ? _assinaturaDoProfissional_(ativas[j].profissional_id) : _assinaturaDoSistema_();
        var link = _criarLinkAtivacao_(t, ativas[j].sigla, ativas[j].profissional_id, 'redefinicao', e);
        if (!_enviarEmail_(e, montarEmail('redefinicao', '', link, profNome, assina), t === 'paciente' ? ativas[j].profissional_id : undefined)) _anularLink_(link);
      }
    });
  } catch (erro) {
    console.error('pedirRedefinicao: ' + String(erro && erro.message || erro).slice(0, 200));
  }
  return _completarPiso_(t0, PISO_REDEF_MS, resposta);
}

/**
 * Grava o aceite da Politica de Privacidade na linha do paciente (Controle do
 * profissional, aba Pacientes — e onde vive o registro do paciente: senha_hash e
 * ativo ja moram la). Colunas criadas pelo cabecalho (_atualizarLinhaPorChave_ ->
 * _garantirColunas_), nunca por posicao.
 */
function _gravarAceitePolitica_(sigla, profissionalId) {
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) return false;
  // Apostrofo: forca TEXTO na celula. Sem ele o Sheets retipa '2026-10' para data
  // e a leitura de volta nunca bate com POLITICA_VERSAO (achado da prova real, 03/10).
  // 18.2: valores do servidor, ja com apostrofo — vao como `camposServidor`, fora da trava.
  return _atualizarLinhaPorChave_(controle.getSheetByName(ABA_PACIENTES), 'sigla', sigla, {}, {
    aceite_politica_em: "'" + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss'),
    aceite_politica_versao: "'" + POLITICA_VERSAO
  });
}

/** O paciente (sigla do profissional dado) ja aceitou a versao atual da politica? */
function _aceitouPoliticaAtual_(sigla, profissionalId) {
  var pac = buscarPaciente(sigla);
  return !!pac && pac.__profissional_id === profissionalId && String(pac.aceite_politica_versao || '') === POLITICA_VERSAO;
}

/**
 * Cria a senha a partir do link (?ativar=<token>).
 * Sem `senha`: so confere o link e devolve {ok, tipo, email, exige_aceite, politica_versao}
 * (tela "Crie sua senha"; exige_aceite so para paciente sem aceite da versao atual).
 * Com `senha`: grava o hash v2, marca o link como usado e devolve {ok, tipo, email}.
 * 18.1.6: ativacao de paciente sem aceite da versao atual EXIGE aceite + versao;
 * redefinicao de conta que ja aceitou nao pede de novo. Profissional e admin: nada muda.
 */
function definirSenha(ativar, senha, aceite, versaoPolitica) {
  var link = _linkValido_(ativar);
  if (!link) return { ok: false, codigo: 'link_invalido', erro: MSG_LINK };
  var reg = _registroDaConta_(link.tipo, link.sigla, link.profissional_id);
  // 18.1.2: o link vale so para o e-mail a que foi enviado (troca de e-mail o derruba;
  // link sem email_destino, emitido antes do 18.1.2, nao vale)
  if (!reg || !reg.ativo || !reg.email || !link.email_destino || link.email_destino !== reg.email) {
    return { ok: false, codigo: 'link_invalido', erro: MSG_LINK };
  }
  var exigeAceite = link.tipo === 'paciente' && !_aceitouPoliticaAtual_(link.sigla, link.profissional_id);
  if (senha === undefined || senha === null || senha === '') {
    return { ok: true, tipo: link.tipo, email: reg.email, exige_aceite: exigeAceite, politica_versao: POLITICA_VERSAO };
  }
  if (exigeAceite && (aceite !== true || String(versaoPolitica || '') !== POLITICA_VERSAO)) {
    return { ok: false, codigo: 'aceite_obrigatorio', erro: 'Para criar a senha, marque o aceite da Política de Privacidade.' };
  }
  if (String(senha).length < SENHA_MINIMA) return { ok: false, erro: 'Escolha uma senha com pelo menos 8 caracteres.' };
  if (String(senha).length > SENHA_MAXIMA) return { ok: false, erro: 'Não foi possível gravar a senha. Tente de novo.' };
  // grava a senha e invalida os links pendentes da conta (inclusive os dos outros canais)
  if (!_gravarSenhaDaConta_(link.tipo, link.sigla, link.profissional_id, String(senha))) {
    return { ok: false, erro: 'Não foi possível gravar a senha. Tente de novo.' };
  }
  if (exigeAceite) _gravarAceitePolitica_(link.sigla, link.profissional_id); // 18.1.6: data/hora + versao na linha do paciente
  link.aba.getRange(link.linha, link.colUsado).setValue(new Date().toISOString());
  CacheService.getScriptCache().remove('falha:' + link.tipo + ':' + reg.email);
  return { ok: true, tipo: link.tipo, email: reg.email };
}

/**
 * 18.1.6: paciente que ja tinha senha e ainda nao aceitou a versao atual grava o
 * aceite aqui, autenticado pelo cracha (o login devolve `aceite_pendente` e o
 * cliente mostra a caixa antes de entrar). Resposta so com verdadeiro/falso.
 */
function aceitarPolitica(s) {
  var erro = _exigir_(s, 'paciente');
  if (erro) return erro;
  if (!_gravarAceitePolitica_(s.sigla, s.profissional_id)) {
    return { ok: false, erro: 'Não foi possível registrar o aceite. Tente de novo.' };
  }
  return { ok: true, aceite: true };
}

// ---------- convites ----------

/**
 * Reserva envios na cota do dia: 'convites' (EMAILS_DIA_MAX, profissional e admin)
 * ou 'redefinicoes' (REDEFINICOES_DIA_MAX, pedidos anonimos). O contador sobe antes do
 * envio e sob o lock do script, para rajadas em paralelo nao furarem o teto.
 * 18.1.3: `quantos` (opcional, 1) reserva varios de uma vez — ou todos, ou nenhum.
 */
function _reservarEmail_(cota, quantos, dono) {
  var n = quantos || 1; // 14.36: negativo devolve o que foi reservado e nao saiu; `dono` separa a cota por profissional
  // 19.2.1: terceira cota, 'lembretes' (LEMBRETES_DIA_MAX), separada das outras duas
  // 14.3: quarta cota, 'sessoes' (SESSOES_EMAIL_DIA_MAX), para os avisos de sessao
  // Fase 20: quinta cota, 'cobrancas' (FIN_COBRANCAS_EMAIL_DIA_MAX), para as cobrancas enviadas pelo profissional
  // 14.36: sexta cota, 'proprios' (PROPRIOS_EMAIL_DIA_MAX), para os e-mails que o profissional escreve
  var max = cota === 'redefinicoes' ? REDEFINICOES_DIA_MAX : (cota === 'lembretes' ? LEMBRETES_DIA_MAX : (cota === 'sessoes' ? SESSOES_EMAIL_DIA_MAX : (cota === 'cobrancas' ? FIN_COBRANCAS_EMAIL_DIA_MAX : (cota === 'proprios' ? PROPRIOS_EMAIL_DIA_MAX : EMAILS_DIA_MAX))));
  var prefixo = cota === 'redefinicoes' ? 'redefinicoes:' : (cota === 'lembretes' ? 'lembretes:' : (cota === 'sessoes' ? 'sessoes:' : (cota === 'cobrancas' ? 'cobrancas:' : (cota === 'proprios' ? 'proprios:' : 'emails:'))));
  // 18.10: a mesma trava das gravacoes (reentrante — nao solta a da acao que chamou)
  return _comTrava_(function () {
    var props = PropertiesService.getScriptProperties();
    var chave = prefixo + (dono ? String(dono) + ':' : '') + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
    var enviados = parseInt(props.getProperty(chave) || '0', 10);
    if (enviados + n > max) return false;
    props.setProperty(chave, String(Math.max(0, enviados + n)));
    return true;
  });
}

/** Envia um e-mail do COGNIATIVO (a cota ja reservada). Devolve true se enviou.
 *  16.11: o logo vai embutido (inlineImages, cid:logo); sem a imagem o e-mail sai assim mesmo (alt "COGNIATIVO"). */
function _enviarEmail_(para, email, profId) {
  try {
    // 14.10: com `profId`, o e-mail e do profissional (aos pacientes dele ou a ele mesmo) e sai da conta DELE —
    // pela conta do Google que ele conectou; para o dono do script, pelo proprio script. Sem a permissao, nao sai.
    var de = null;
    if (profId !== undefined && profId !== null) {
      de = _emailRemetente_(profId);
      if (!de) return false;
      if (de.modo === 'gmail') {
        if (_gmailEnviar_(profId, de, para, email)) return true;
        if (!email.convite) return false;
        // 14.35: se o Gmail recusar a mensagem no formato de convite, o mesmo e-mail vai de novo com o arquivo em anexo (pela mesma conta)
        email.anexo = { nome: 'sessao.ics', texto: email.convite.texto }; email.convite = null;
        return _gmailEnviar_(profId, de, para, email);
      }
      // 14.35: o dono com a conta conectada manda o convite por ela; se o Gmail recusar, o e-mail sai como sempre, com o arquivo em anexo
      if (email.convite && de.convite) {
        if (_gmailEnviar_(profId, { modo: 'gmail', nome: de.nome, conta: de.contaConvite, envio: de.envio }, para, email)) return true;
        email.anexo = { nome: 'sessao.ics', texto: email.convite.texto }; email.convite = null;
      }
    }
    var msg = { to: para, subject: email.assunto, body: email.texto, htmlBody: email.html, name: de ? de.nome : 'COGNIATIVO' };
    var logo = _logoEmailBlob_();
    if (logo) msg.inlineImages = { logo: logo };
    // 14.5: evento da sessao em anexo (.ics) — o paciente abre e guarda na agenda dele (Google, Outlook, Apple)
    if (email.anexo && email.anexo.texto) {
      try { msg.attachments = [Utilities.newBlob(email.anexo.texto, 'text/calendar', email.anexo.nome || 'sessao.ics')]; } catch (erroAnexo) { /* sem o anexo o e-mail sai assim mesmo */ }
    }
    MailApp.sendEmail(msg);
    return true;
  } catch (e) {
    console.error('_enviarEmail_: ' + String(e && e.message || e).slice(0, 200));
    return false;
  }
}

// ---------- 14.10: de onde sai o e-mail do profissional ----------
var GCAL_ESCOPO_EMAIL = 'https://www.googleapis.com/auth/gmail.send'; // so envia; nao le nem apaga nada da caixa
var MSG_EMAIL_CONECTE = 'Para enviar e-mails aos seus pacientes, conecte a sua conta do Google na Agenda.';

/**
 * Por onde sai o e-mail do profissional: { modo: 'dono' | 'gmail', nome, conta } ou null (nao sai).
 * 'dono' = a conta que roda o script e a dele (MailApp ja sai do Gmail dele); 'gmail' = a conta que ele conectou,
 * com a permissao de envio. O nome de quem envia e o do cadastro (decisao do usuario, 23/11/2026).
 */
function _emailRemetente_(profId) {
  if (!profId) return null;
  if (_MEMO_.emailDe === undefined) _MEMO_.emailDe = {};
  if (_MEMO_.emailDe[profId] !== undefined) return _MEMO_.emailDe[profId];
  var de = null;
  try {
    var prof = buscarProfissional(profId) || {};
    var nome = String(prof.nome_completo || '').replace(/[\r\n"<>]/g, ' ').trim() || 'COGNIATIVO';
    var g = _gcalGuardada_(profId);
    var comEnvio = !!(g && g.conta && String(g.escopos || '').indexOf(GCAL_ESCOPO_EMAIL) !== -1);
    // 14.35: `convite` = este remetente consegue mandar o e-mail no formato de convite de agenda (so pelo Gmail da conta conectada;
    // o MailApp do dono anexa arquivo, mas nao manda convite). O dono que conectou a conta com a permissao de enviar tambem manda.
    var ev = _envioGuardada_(profId); // 14.35: a permissao so de envio do dono
    if (_calDoDono_(profId)) de = { modo: 'dono', nome: nome, conta: normalizarEmail(prof.email), convite: !!ev || comEnvio, contaConvite: ev ? String(ev.conta) : (comEnvio ? String(g.conta) : ''), envio: !!ev };
    else if (comEnvio) de = { modo: 'gmail', nome: nome, conta: String(g.conta), convite: true, contaConvite: String(g.conta) };
  } catch (e) { de = null; }
  _MEMO_.emailDe[profId] = de;
  return de;
}
/** O profissional pode mandar e-mail aos pacientes dele (e receber os do sistema sobre a agenda dele)? */
function _emailPermitido_(profId) { return !!_emailRemetente_(profId); }

function _mimeB64_(texto) {
  return Utilities.base64Encode(String(texto), Utilities.Charset.UTF_8);
}
function _mimeLinhas_(b64) {
  return String(b64).replace(/(.{76})/g, '$1\r\n').replace(/\r\n$/, '');
}
function _mimePalavra_(texto) {
  return '=?UTF-8?B?' + _mimeB64_(texto) + '?=';
}
/** A mensagem inteira (RFC 2822) como o Gmail a recebe: texto + HTML, o logo embutido (cid:logo) e o anexo, tudo em base64. */
function _mimeMontar_(de, para, email) {
  var M = 'cgn-m-' + Utilities.getUuid(), R = 'cgn-r-' + Utilities.getUuid(), A = 'cgn-a-' + Utilities.getUuid(), nl = '\r\n';
  var limpo = function (x) { return String(x === undefined || x === null ? '' : x).replace(/[\r\n]/g, ' ').trim(); };
  var parte = function (tipo, b64, extras) {
    return ['Content-Type: ' + tipo, 'Content-Transfer-Encoding: base64'].concat(extras || []).join(nl) + nl + nl + _mimeLinhas_(b64) + nl;
  };
  // 14.35: convite de agenda — a estrutura que Gmail, Outlook e iPhone leem como convite (provada no Gmail em 24/11/2026):
  // mixed > alternative (texto, [related: html + logo], calendario com o metodo) + o arquivo invite.ics
  if (email.convite && email.convite.texto) {
    var met = email.convite.metodo === 'CANCEL' ? 'CANCEL' : 'REQUEST';
    var c = ['From: ' + _mimePalavra_(de.nome) + ' <' + limpo(de.conta) + '>', 'To: ' + limpo(para), 'Subject: ' + _mimePalavra_(limpo(email.assunto)),
      'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="' + M + '"', '',
      '--' + M, 'Content-Type: multipart/alternative; boundary="' + A + '"', '',
      '--' + A, parte('text/plain; charset=UTF-8', _mimeB64_(email.texto || '')),
      '--' + A, 'Content-Type: multipart/related; boundary="' + R + '"', '',
      '--' + R, parte('text/html; charset=UTF-8', _mimeB64_(email.html || ''))];
    if (EMAIL_LOGO_PNG_B64) c.push('--' + R, parte('image/png; name="cogniativo.png"', EMAIL_LOGO_PNG_B64, ['Content-ID: <logo>', 'Content-Disposition: inline; filename="cogniativo.png"']));
    c.push('--' + R + '--', '',
      '--' + A, parte('text/calendar; charset=UTF-8; method=' + met, _mimeB64_(email.convite.texto)),
      '--' + A + '--', '',
      '--' + M, parte('application/ics; name="invite.ics"', _mimeB64_(email.convite.texto), ['Content-Disposition: attachment; filename="invite.ics"']),
      '--' + M + '--', '');
    return c.join(nl);
  }
  var linhas = ['From: ' + _mimePalavra_(de.nome) + ' <' + limpo(de.conta) + '>', 'To: ' + limpo(para), 'Subject: ' + _mimePalavra_(limpo(email.assunto)),
    'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary="' + M + '"', '',
    '--' + M, 'Content-Type: multipart/related; boundary="' + R + '"', '',
    '--' + R, 'Content-Type: multipart/alternative; boundary="' + A + '"', '',
    '--' + A, parte('text/plain; charset=UTF-8', _mimeB64_(email.texto || '')),
    '--' + A, parte('text/html; charset=UTF-8', _mimeB64_(email.html || '')),
    '--' + A + '--', ''];
  if (EMAIL_LOGO_PNG_B64) linhas.push('--' + R, parte('image/png; name="cogniativo.png"', EMAIL_LOGO_PNG_B64, ['Content-ID: <logo>', 'Content-Disposition: inline; filename="cogniativo.png"']));
  linhas.push('--' + R + '--', '');
  if (email.anexo && email.anexo.texto) {
    var nome = limpo(email.anexo.nome || 'sessao.ics').replace(/"/g, '');
    linhas.push('--' + M, parte('text/calendar; charset=UTF-8; name="' + nome + '"', _mimeB64_(email.anexo.texto), ['Content-Disposition: attachment; filename="' + nome + '"']));
  }
  linhas.push('--' + M + '--', '');
  return linhas.join(nl);
}
/** Envia pela conta do Google que o profissional conectou (fica nos Enviados dele; a resposta volta para ele). Nunca lanca. */
function _gmailEnviar_(profId, de, para, email) {
  try {
    var token = de.envio ? _envioToken_(profId) : _gcalToken_(profId); // 14.35: o dono envia pela permissao so de envio
    if (!token) return false;
    var r = UrlFetchApp.fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'post', muteHttpExceptions: true,
      contentType: 'application/json', headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({ raw: Utilities.base64EncodeWebSafe(_mimeMontar_(de, para, email), Utilities.Charset.UTF_8) }) });
    if (r.getResponseCode() === 200) return true;
    console.error('e-mail pela conta conectada: o Google respondeu ' + r.getResponseCode());
    return false;
  } catch (e) {
    console.error('e-mail pela conta conectada: ' + String(e && e.message || e).slice(0, 160));
    return false;
  }
}

/** 16.11: PNG do logo do e-mail (docs/design/marca/logo-email.png, 480 x 112) a partir de EMAIL_LOGO_PNG_B64. */
function _logoEmailBlob_() {
  try {
    return Utilities.newBlob(Utilities.base64Decode(EMAIL_LOGO_PNG_B64), 'image/png', 'cogniativo.png');
  } catch (e) {
    console.error('_logoEmailBlob_: ' + String(e && e.message || e).slice(0, 200));
    return null;
  }
}

/**
 * 16.11: manda ao dono do script (so a ele) um convite e uma redefinicao de exemplo, com dados
 * ficticios e link sem valor, para conferir o layout no Gmail. Uso: clasp --user run run-function enviarEmailsDeExemplo.
 * Fora do doPost; nao toca planilha nem a cota do sistema.
 */
function enviarEmailsDeExemplo() {
  var dono = Session.getEffectiveUser().getEmail();
  var link = SITE_URL + '?ativar=EXEMPLO-SEM-VALOR';
  var ass = _assinaturaDe_('Nome do Profissional', '00/000000');
  var exemplos = [montarEmail('convite', 'Ana', link, '', ass), montarEmail('redefinicao', '', link, 'Nome do Profissional', ass)];
  var enviados = 0;
  exemplos.forEach(function (e) {
    e.assunto = '[Exemplo] ' + e.assunto;
    if (_enviarEmail_(dono, e)) enviados++;
  });
  return { ok: enviados === exemplos.length, enviados: enviados, para: dono };
}

/** Grava e-mail e telefone do paciente na Controle (e o e-mail no Indice), normalizados. */
function _atualizarContatoPaciente_(sigla, contato) {
  var c = normalizarContato(contato);
  if (c.erro) return { ok: false, erro: c.erro };
  var dono = resolverProfissionalIdPorSigla(sigla, 'paciente');
  var controle = dono ? abrirControleDoProfissional(dono) : null;
  if (!controle) return { ok: false, erro: 'Controle do profissional não encontrada.' };
  var idx = _gravarEmailIndice_(sigla, 'paciente', c.email);
  if (!idx.ok) return idx;
  if (!_atualizarLinhaPorChave_(controle.getSheetByName(ABA_PACIENTES), 'sigla', sigla, { email: c.email, telefone: c.telefone })) {
    return { ok: false, erro: 'Paciente não encontrado na Controle.' };
  }
  _portaoEsquecer_([{ tipo: 'paciente', sigla: sigla, profissional_id: dono }]); // 18.11: e-mail gravado na linha da conta
  if (idx.mudou) _invalidarLinks_('paciente', sigla); // 18.1.2: link antigo nao vale para o e-mail novo
  return { ok: true, email: c.email, telefone: c.telefone };
}

/** Nome do paciente para o convite: anamnese, senao o nome do cadastro. */
function _nomeDoPaciente_(paciente) {
  try {
    var anam = lerAbaComoObjetos(_abrirPlanilha_(extrairIdDaUrl(paciente.link_planilha_individual)), ABA_ANAMNESE);
    if (anam.length && anam[0].nome_completo) return String(anam[0].nome_completo);
  } catch (e) { /* sem anamnese: usa o cadastro */ }
  return String(paciente.nome || '');
}

/**
 * Convite do paciente. canal = 'email' (envia) ou 'link' (so gera, para o WhatsApp).
 * contato (opcional) = {email, telefone}: grava na Controle antes de gerar o link.
 * Saida: { ok:true, link, email, telefone, enviado }.
 */
function profEnviarConvite(s, siglaPaciente, canal, contato) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  if (!siglaPaciente || resolverProfissionalIdPorSigla(siglaPaciente, 'paciente') !== s.profissional_id) {
    return { ok: false, erro: 'Este paciente nao pertence a voce' };
  }
  if (contato) {
    var c = _atualizarContatoPaciente_(siglaPaciente, contato);
    if (!c.ok) return c;
  }
  var pac = buscarPaciente(siglaPaciente);
  if (!pac) return { ok: false, erro: 'Paciente nao encontrado' };
  if (!_estaAtivo_(pac.ativo)) return { ok: false, erro: 'Paciente desativado.' };
  var email = normalizarEmail(pac.email);
  if (!email) return { ok: false, erro: 'Cadastre o e-mail do paciente antes do convite.' };
  // 18.1.2: cota conferida antes de criar o link; e-mail que nao sai anula o proprio link
  if (canal === 'email' && !_emailPermitido_(s.profissional_id)) return { ok: false, codigo: 'sem_conexao', erro: MSG_EMAIL_CONECTE }; // 14.10
  if (canal === 'email' && !_reservarEmail_('convites')) return { ok: false, erro: MSG_COTA_EMAIL };
  var link = _criarLinkAtivacao_('paciente', pac.sigla, s.profissional_id, 'convite', email);
  var enviado = false;
  if (canal === 'email') {
    // 18.10: o convite e assinado pelo profissional dono (nome e CRP da aba Profissionais)
    enviado = _enviarEmail_(email, montarEmail('convite', primeiroNome(_nomeDoPaciente_(pac)), link, '', _assinaturaDoProfissional_(s.profissional_id)), s.profissional_id);
    if (!enviado) { _anularLink_(link); return { ok: false, erro: MSG_COTA_EMAIL }; }
  }
  return { ok: true, link: link, email: email, telefone: normalizarTelefone(pac.telefone), enviado: enviado };
}

/** Convite do profissional pelo admin. canal = 'email' | 'link'. Saida: { ok, link, enviado }. */
function admEnviarConvite(s, profissionalId, canal) {
  var adm = _admDaSessao_(s);
  if (!adm) return _respostaSessaoExpirada_();
  var prof = buscarProfissional(profissionalId);
  if (!prof) return { ok: false, erro: 'Profissional nao encontrado: ' + profissionalId };
  if (!_estaAtivo_(prof.ativo)) return { ok: false, erro: 'Profissional desativado.' };
  var email = normalizarEmail(prof.email);
  if (!emailValido(email)) return { ok: false, erro: 'Cadastre o e-mail do profissional antes do convite.' };
  var idx = _gravarEmailIndice_(prof.sigla, 'profissional', email);
  if (!idx.ok) return idx;
  if (canal === 'email' && !_reservarEmail_('convites')) return { ok: false, erro: MSG_COTA_EMAIL };
  var link = _criarLinkAtivacao_('profissional', String(prof.sigla).toUpperCase(), prof.profissional_id, 'convite', email);
  var enviado = false;
  if (canal === 'email') {
    // 18.10: convite de profissional assinado pelo admin que o enviou
    enviado = _enviarEmail_(email, montarEmail('convite', primeiroNome(prof.nome_completo), link, '', _assinaturaDe_(adm.nome_completo)));
    if (!enviado) { _anularLink_(link); return { ok: false, erro: MSG_COTA_EMAIL }; }
  }
  return { ok: true, link: link, enviado: enviado };
}

// ---------- editor do Apps Script (uso do usuario) ----------

/**
 * Calibracao do ITER_SENHA (alvo 200-400 ms) pelo caminho v3:
 * clasp --user run run-function medirHashSenha. So devolve numeros.
 */
function medirHashSenha() {
  var pimenta = _pimentaSenha_();
  if (!pimenta) return { ok: false, erro: 'PIMENTA_SENHA ausente' };
  var t0 = Date.now();
  _hashSenhaV3_('medicao-sem-uso', _aleatorioHex_(), ITER_SENHA, pimenta);
  var ms = Date.now() - t0;
  Logger.log('ITER_SENHA=' + ITER_SENHA + ' (v3): ' + ms + ' ms');
  return { ok: true, formato: 'v3', iter: ITER_SENHA, ms: ms };
}


// ============================================================
// PACOTE 13.2 - AREA DO PROFISSIONAL
// ============================================================

/**
 * Lista todos os pacientes de um profissional.
 *
 * Profissional vem do cracha de sessao (s), conferido no doPost.
 * Le a Controle do profissional e retorna dados basicos.
 * Para cada paciente com anamnese preenchida, tenta ler o nome
 * completo da aba Anamnese da planilha individual (senao, o nome do cadastro).
 *
 * Retorna:
 *   { ok: true, pacientes: [ { sigla, nome_completo, data_cadastro,
 *     data_anamnese, ativo } ] }
 */
/** 19.7: `enxuta` = a tela nova pede a lista sem os blocos do Inicio (lembretes, pedidos e eventos da Agenda),
 *  que passam a vir depois, em `profLerFinanceiro { so: 'inicio', por_paciente: true }`. Sem o parametro, tudo como antes. */
function listarPacientesDoProfissional(s, enxuta) {
  // 1. Revalidar credenciais do profissional
  var authResult = _authProfissional_(s);
  if (!authResult.ok) {
    return authResult; // { ok: false, erro: '...' }
  }

  var profissionalId = authResult.profissional.profissional_id;

  // 2. Abrir a Controle deste profissional
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) {
    return { ok: true, pacientes: [] }; // Sem controle = sem pacientes
  }

  var aba = controle.getSheetByName(ABA_PACIENTES);
  if (!aba) {
    return { ok: true, pacientes: [] };
  }

  var dados = aba.getDataRange().getValues();
  if (dados.length < 2) {
    return { ok: true, pacientes: [] }; // So cabecalho, sem pacientes
  }

  // 18.10 (8.62): a lista sai SO da Controle — os indicadores de cada paciente moram na
  // linha dele (colunas ind_*), atualizados em toda gravacao. A planilha do paciente so
  // e aberta quando `ind_atualizado_em` esta vazio (recalculo preguicoso, uma vez).
  var cabecalhos = dados[0];
  var col = function (nome) { return cabecalhos.indexOf(nome); };
  var idxSigla = col('sigla');
  var idxLink = col('link_planilha_individual');
  var idxDataCad = col('data_cadastro');
  var idxDataAnam = col('data_anamnese');
  var idxAtivo = col('ativo');
  var idxNomeCad = col('nome'); // Pacote 18.1: nome do cadastro
  var idxAceite = col('aceite_politica_em'); // 18.5: data do aceite da Politica (18.1.6), so para exibir

  var lista = [];

  // 19.2.1: lembretes de hoje e atrasados de cada paciente ativo vao junto (blocos do Inicio) —
  // uma leitura a mais na Controle que ja esta aberta, nenhuma chamada nova. Erro aqui nao derruba a lista.
  var lembretesPorSigla = {};
  try {
    if (!enxuta) lembretesPorSigla = _lembretesDoInicio_(controle, _lemAgora_().data);
  } catch (erroLem) {
    console.error('listarPacientes: lembretes nao foram junto: ' + String(erroLem && erroLem.message || erroLem).slice(0, 120));
  }
  // 14.3: pedidos pendentes de remarcacao e de reposicao vao junto (bloco do Inicio), como os lembretes
  var pedidosPorSigla = {}, eventosPorSigla = {}, gasPorSigla = {};
  try {
    var agendaDoInicio = enxuta ? { pedidos: {}, eventos: {} } : _ageInicio_(controle);
    pedidosPorSigla = agendaDoInicio.pedidos; eventosPorSigla = agendaDoInicio.eventos; // 14.4: os eventos da agenda tambem
  } catch (erroPed) {
    console.error('listarPacientes: pedidos da agenda nao foram junto: ' + String(erroPed && erroPed.message || erroPed).slice(0, 120));
  }
  try {
    if (!enxuta) gasPorSigla = _gasDoInicio_(controle, _lemAgora_().data);
  } catch (erroGas) {
    console.error('listarPacientes: metas GAS nao foram junto: ' + String(erroGas && erroGas.message || erroGas).slice(0, 120));
  }
  var idxEmailCad = col('email'), idxTelCad = col('telefone');
  var idxValorSessao = col('valor_sessao'); // 14.6

  for (var i = 1; i < dados.length; i++) {
    var row = dados[i];
    var siglaPac = String(row[idxSigla] || '').trim();
    if (!siglaPac) continue; // Linha vazia

    var ind = {};
    for (var c = 0; c < COLUNAS_INDICADORES.length; c++) {
      var ic = col(COLUNAS_INDICADORES[c]);
      ind[COLUNAS_INDICADORES[c]] = ic >= 0 ? row[ic] : '';
    }
    if (!String(ind.ind_atualizado_em || '').trim() && idxLink >= 0 && row[idxLink]) {
      try {
        var calculado = _atualizarIndicadores_(profissionalId, siglaPac, _abrirPlanilha_(extrairIdDaUrl(String(row[idxLink]))), true);
        if (calculado) ind = calculado;
      } catch (e) {
        // Se nao conseguir abrir a planilha individual, segue sem indicadores
        Logger.log('listarPacientes: erro ao ler dados de ' + siglaPac + ': ' + e.message);
      }
    }

    var ultimoAuto = _jsonOuVazio_(ind.ind_ultimo_auto);
    var ultimaEscala = _jsonOuVazio_(ind.ind_ultima_escala);
    var alerta = _jsonOuVazio_(ind.ind_alertas_json);
    var nomeAnamnese = String(ind.ind_nome || '').trim();

    lista.push({
      sigla: siglaPac,
      nome_completo: nomeAnamnese || (idxNomeCad >= 0 ? String(row[idxNomeCad] || '').trim() : ''),
      data_cadastro: idxDataCad >= 0 ? formatarDataParaExibicao_(row[idxDataCad]) : '',
      data_anamnese: idxDataAnam >= 0 ? formatarDataParaExibicao_(row[idxDataAnam]) : '',
      ativo: idxAtivo >= 0 ? _ativoParaCliente_(row[idxAtivo]) : 'Sim',
      aceite_em: idxAceite >= 0 ? _dataDoAceite_(row[idxAceite]) : '', // 18.5: 'DD/MM/AAAA' ou ''
      // Pacote 13.2.3: indicadores clinicos (mesmo contrato; a fonte passou a ser a Controle)
      ind_total_auto: parseInt(ind.ind_total_auto, 10) || 0,
      ind_ultimo_auto_data: String(ultimoAuto.data || ''),
      ind_dias_desde_auto: _diasDesdeDataBR_(ultimoAuto.data),
      ind_ultimo_humor: parseInt(ultimoAuto.humor, 10) || null,
      ind_total_escalas: parseInt(ind.ind_total_escalas, 10) || 0,
      ind_ultima_escala_nome: String(ultimaEscala.nome || ''),
      ind_ultima_escala_faixa: String(ultimaEscala.faixa || ''),
      ind_ultima_escala_data: String(ultimaEscala.data || ''),
      ind_alertas: alerta.instrumento !== undefined ? [alerta] : [],
      lembretes: [], // 19.2.1
      valor_sessao: idxValorSessao >= 0 ? String(row[idxValorSessao] === undefined || row[idxValorSessao] === null ? '' : row[idxValorSessao]).trim() : '', // 14.6
      email: idxEmailCad >= 0 ? normalizarEmail(row[idxEmailCad]) : '' // 19.6: sem a sigla na tela, o e-mail distingue dois pacientes de mesmo nome
    });
    // 19.2.1: so paciente ativo e com lembrete de hoje ou atrasado leva os itens e o contato do botao WhatsApp
    if (pedidosPorSigla[_siglaChave_(siglaPac)]) lista[lista.length - 1].pedidos_agenda = pedidosPorSigla[_siglaChave_(siglaPac)]; // 14.3
    if (eventosPorSigla[_siglaChave_(siglaPac)]) lista[lista.length - 1].eventos_agenda = eventosPorSigla[_siglaChave_(siglaPac)]; // 14.4
    if (gasPorSigla[_siglaChave_(siglaPac)]) lista[lista.length - 1].metas_gas = gasPorSigla[_siglaChave_(siglaPac)]; // 21.6 (2A)
    var lemDoPac = lembretesPorSigla[_siglaChave_(siglaPac)];
    if (lemDoPac && lista[lista.length - 1].ativo === 'Sim') {
      lista[lista.length - 1].lembretes = lemDoPac;
      lista[lista.length - 1].telefone = idxTelCad >= 0 ? normalizarTelefone(row[idxTelCad]) : '';
      lista[lista.length - 1].tem_email = idxEmailCad >= 0 ? !!normalizarEmail(row[idxEmailCad]) : false;
    }
  }

  return { ok: true, pacientes: lista, email_pacientes: _emailPermitido_(s.profissional_id) }; // 14.10: a tela avisa onde o e-mail sairia
}

/** 18.5: data do aceite ('aaaa-MM-dd HH:mm:ss' em texto, ou Date em linha antiga) como 'DD/MM/AAAA'; vazio quando nao ha. */
function _dataDoAceite_(valor) {
  if (valor instanceof Date) return formatarDataParaExibicao_(valor);
  var m = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}

// ---------- 18.10: indicadores do paciente na Controle ----------

// Colunas da aba Pacientes da Controle, criadas pelo cabecalho (_garantirColunas_):
//   ind_total_auto / ind_total_escalas  numero de linhas de cada aba
//   ind_ultimo_auto     JSON {data: 'DD/MM/AAAA', humor: 1..5 | null} da ultima linha
//   ind_ultima_escala   JSON {nome, faixa, data} da ultima linha
//   ind_alertas_json    JSON {instrumento, item, valor, data} do alerta critico mais recente ('' = nenhum)
//   ind_nome            nome_completo da Anamnese (a lista mostrava este nome; '' = usa o do cadastro)
//   ind_atualizado_em   'aaaa-MM-dd HH:mm:ss' do ultimo calculo; vazio = recalcular na proxima lista
var COLUNAS_INDICADORES = ['ind_total_auto', 'ind_ultimo_auto', 'ind_total_escalas', 'ind_ultima_escala',
  'ind_alertas_json', 'ind_nome', 'ind_atualizado_em'];

function _jsonOuVazio_(texto) {
  try {
    var o = JSON.parse(String(texto || ''));
    return (o && typeof o === 'object') ? o : {};
  } catch (e) {
    return {};
  }
}

/** Dias civis entre hoje e uma data 'DD/MM/AAAA' (null se nao for data). */
function _diasDesdeDataBR_(texto) {
  var m = String(texto || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  var hoje = new Date();
  var hojeCivil = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  var dia = new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
  return Math.round((hojeCivil - dia) / 86400000);
}

/**
 * Calcula os indicadores a partir da planilha do paciente, com as mesmas regras que a
 * lista usava (13.2.3): total = linhas da aba; "ultimo" = ultima linha; alerta = a
 * linha mais recente das Escalas com alerta_risco_flag ligado.
 */
function _calcularIndicadores_(planilha) {
  var ind = { ind_total_auto: 0, ind_ultimo_auto: '', ind_total_escalas: 0, ind_ultima_escala: '', ind_alertas_json: '', ind_nome: '' };

  var abaAnam = planilha.getSheetByName(ABA_ANAMNESE);
  if (abaAnam && abaAnam.getLastRow() >= 2) {
    var cabAnam = abaAnam.getRange(1, 1, 1, abaAnam.getLastColumn()).getValues()[0];
    var idxNome = cabAnam.indexOf('nome_completo');
    if (idxNome >= 0) ind.ind_nome = String(abaAnam.getRange(abaAnam.getLastRow(), idxNome + 1).getValue() || '').trim();
  }

  var abaAuto = planilha.getSheetByName(ABA_AUTOMONITORAMENTO);
  if (abaAuto && abaAuto.getLastRow() >= 2) {
    var cabAuto = abaAuto.getRange(1, 1, 1, abaAuto.getLastColumn()).getValues()[0];
    // 19.2.1 (8.23): o total conta so registro completo (Negativo ou Positivo). A checagem de humor
    // sozinha fica fora — a mesma regra do chip "Checagem de humor" de Meus Registros. O "ultimo"
    // continua sendo a ultima linha, checagem ou nao.
    var linhasAuto = abaAuto.getLastRow() - 1; // descontar cabecalho
    var idxNegP = cabAuto.indexOf('neg_preenchido'), idxPosP = cabAuto.indexOf('pos_preenchido');
    if (idxNegP === -1 && idxPosP === -1) {
      ind.ind_total_auto = linhasAuto;
    } else {
      var colNegP = idxNegP >= 0 ? abaAuto.getRange(2, idxNegP + 1, linhasAuto, 1).getValues() : null;
      var colPosP = idxPosP >= 0 ? abaAuto.getRange(2, idxPosP + 1, linhasAuto, 1).getValues() : null;
      for (var la = 0; la < linhasAuto; la++) {
        if (_registroCompleto_({ neg_preenchido: colNegP ? colNegP[la][0] : '', pos_preenchido: colPosP ? colPosP[la][0] : '' })) ind.ind_total_auto++;
      }
    }
    var ultLinha = abaAuto.getRange(abaAuto.getLastRow(), 1, 1, abaAuto.getLastColumn()).getValues()[0];
    var idxDataReg = cabAuto.indexOf('data_registro');
    var idxHumor = cabAuto.indexOf('humor_nivel');
    ind.ind_ultimo_auto = JSON.stringify({
      data: (idxDataReg >= 0 && ultLinha[idxDataReg]) ? formatarDataParaExibicao_(ultLinha[idxDataReg]) : '',
      humor: (idxHumor >= 0 && ultLinha[idxHumor]) ? (parseInt(ultLinha[idxHumor], 10) || null) : null
    });
  }

  var abaEsc = planilha.getSheetByName(ABA_ESCALAS);
  if (abaEsc && abaEsc.getLastRow() >= 2) {
    var dadosEsc = abaEsc.getDataRange().getValues();
    var cabEsc = dadosEsc[0];
    var idxInstr = cabEsc.indexOf('instrumento');
    var idxFaixa = cabEsc.indexOf('faixa');
    var idxDataApl = cabEsc.indexOf('data_aplicacao');
    var idxAlertaFlag = cabEsc.indexOf('alerta_risco_flag');
    var idxAlertaItem = cabEsc.indexOf('alerta_risco_item');
    var idxAlertaValor = cabEsc.indexOf('alerta_risco_valor');
    ind.ind_total_escalas = dadosEsc.length - 1;
    var ultEsc = dadosEsc[dadosEsc.length - 1];
    ind.ind_ultima_escala = JSON.stringify({
      nome: idxInstr >= 0 ? String(ultEsc[idxInstr] || '') : '',
      faixa: idxFaixa >= 0 ? String(ultEsc[idxFaixa] || '') : '',
      data: idxDataApl >= 0 ? formatarDataParaExibicao_(ultEsc[idxDataApl]) : ''
    });
    if (idxAlertaFlag >= 0) {
      for (var e = dadosEsc.length - 1; e >= 1; e--) {
        var flagVal = String(dadosEsc[e][idxAlertaFlag] || '').trim().toLowerCase();
        if (flagVal === 'sim' || flagVal === 'true' || flagVal === '1') {
          ind.ind_alertas_json = JSON.stringify({
            instrumento: idxInstr >= 0 ? String(dadosEsc[e][idxInstr] || '') : '',
            item: idxAlertaItem >= 0 ? String(dadosEsc[e][idxAlertaItem] || '') : '',
            valor: idxAlertaValor >= 0 ? String(dadosEsc[e][idxAlertaValor] || '') : '',
            data: idxDataApl >= 0 ? formatarDataParaExibicao_(dadosEsc[e][idxDataApl]) : ''
          });
          break; // Apenas o alerta mais recente
        }
      }
    }
  }
  return ind;
}

/**
 * Recalcula os indicadores do paciente e grava na linha dele na Controle (uma escrita
 * em lote quando as colunas sao vizinhas). Chamada por toda gravacao do paciente e
 * toda edicao pelo profissional, na mesma chamada e dentro da mesma trava.
 * `tolerante` (lista do profissional): sem a trava, devolve o calculo sem gravar.
 * Devolve os indicadores calculados, ou null se a linha do paciente nao foi achada.
 */
function _atualizarIndicadores_(profissionalId, sigla, planilha, tolerante) {
  _memoEsquecerPacientes_(); // 14.12: o nome da anamnese (ind_nome) pode mudar aqui
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) return null;
  var aba = controle.getSheetByName(ABA_PACIENTES);
  if (!aba) return null;
  var ind = _calcularIndicadores_(planilha);
  ind.ind_atualizado_em = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss');
  var gravar = function () {
    var header = _garantirColunas_(aba, COLUNAS_INDICADORES);
    var iSigla = header.indexOf('sigla');
    if (iSigla === -1 || aba.getLastRow() < 2) return false;
    var siglas = aba.getRange(2, iSigla + 1, aba.getLastRow() - 1, 1).getValues();
    var alvo = String(sigla).trim().toUpperCase();
    for (var i = 0; i < siglas.length; i++) {
      if (String(siglas[i][0]).trim().toUpperCase() !== alvo) continue;
      var primeira = header.indexOf(COLUNAS_INDICADORES[0]);
      var vizinhas = COLUNAS_INDICADORES.every(function (c, k) { return header.indexOf(c) === primeira + k; });
      var valores = COLUNAS_INDICADORES.map(function (c) { return _celulaTexto_(c, ind[c]); });
      if (vizinhas) {
        aba.getRange(i + 2, primeira + 1, 1, valores.length).setValues([valores]);
      } else {
        for (var k = 0; k < valores.length; k++) aba.getRange(i + 2, header.indexOf(COLUNAS_INDICADORES[k]) + 1).setValue(valores[k]);
      }
      return true;
    }
    return false;
  };
  var gravou = tolerante ? _comTravaSeDer_(gravar) : _comTrava_(gravar);
  return (gravou || tolerante) ? ind : null;
}

/**
 * Indicadores depois de uma gravacao: o registro do paciente ja esta na planilha dele;
 * se a atualizacao da Controle falhar, `ind_atualizado_em` e esvaziado para a proxima
 * lista recalcular (a lista nunca fica com numero velho sem saber).
 */
function _indicadoresAposGravar_(profissionalId, sigla, planilha) {
  try {
    if (_atualizarIndicadores_(profissionalId, sigla, planilha)) return;
  } catch (e) {
    console.error('indicadores: ' + String(e && e.message || e).slice(0, 160));
  }
  try {
    var controle = abrirControleDoProfissional(profissionalId);
    if (controle) _atualizarLinhaPorChave_(controle.getSheetByName(ABA_PACIENTES), 'sigla', sigla, { ind_atualizado_em: '' });
  } catch (e2) {
    console.error('indicadores: nao consegui marcar para recalculo: ' + String(e2 && e2.message || e2).slice(0, 160));
  }
}

/**
 * Pacote 13.3.1: Le dados de um paciente para visualizacao pelo profissional.
 *
 * Seguranca:
 *   1. Profissional do cracha de sessao (s)
 *   2. Verifica que o paciente pertence a este profissional (isolamento multi-tenant)
 *   3. Retorna dados read-only
 *
 * Retorna:
 *   { ok: true, anamnese: { ... } | null, anamnese_preenchida: bool,
 *     contato: { email, telefone } (cadastro, Pacote 18.1), ... }
 */
function lerDadosPaciente(s, siglaPaciente) {
  // 1. Revalidar credenciais do profissional
  var authResult = _authProfissional_(s);
  if (!authResult.ok) {
    return authResult;
  }
  var profissionalId = authResult.profissional.profissional_id;

  // 2. Validar que o paciente existe e pertence a este profissional
  if (!siglaPaciente) {
    return { ok: false, erro: 'Sigla do paciente e obrigatoria' };
  }

  var profIdDono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!profIdDono) {
    return { ok: false, erro: 'Paciente nao encontrado' };
  }

  if (profIdDono !== profissionalId) {
    return { ok: false, erro: 'Este paciente nao pertence a voce' };
  }

  // 3. Abrir planilha individual do paciente (via Controle do profissional)
  var paciente = buscarPaciente(siglaPaciente);
  if (!paciente || !paciente.link_planilha_individual) {
    return { ok: false, erro: 'Planilha do paciente nao encontrada' };
  }

  var planilhaId = extrairIdDaUrl(paciente.link_planilha_individual);
  if (!planilhaId) {
    return { ok: false, erro: 'Link da planilha invalido' };
  }

  var planilha = _abrirPlanilha_(planilhaId);

  // 4. Ler anamnese (reuso de lerAbaComoObjetos)
  var anamnese = lerAbaComoObjetos(planilha, ABA_ANAMNESE);

  // 5. Pacote 13.3.2: Ler automonitoramento
  var automonitoramento = lerAbaComoObjetos(planilha, ABA_AUTOMONITORAMENTO);

  // 6. Pacote 13.3.3: Ler escalas
  var escalas = lerAbaComoObjetos(planilha, ABA_ESCALAS);

  // 18.8.1: carimbos com o nome atual do cadastro
  var nomesCarimbo = _nomesDoCarimbo_(siglaPaciente, profissionalId);
  _carimbosDoCadastro_(anamnese, nomesCarimbo);
  _carimbosDoCadastro_(automonitoramento, nomesCarimbo);
  _carimbosDoCadastro_(escalas, nomesCarimbo);

  return {
    ok: true,
    ativo: _ativoParaCliente_(paciente.ativo), // Pacote 13.5; 18.1.2: sempre 'Sim' ou 'Nao'
    anamnese_preenchida: anamnese.length > 0,
    anamnese: anamnese.length > 0 ? anamnese[0] : null,
    automonitoramento: automonitoramento,
    total_auto: automonitoramento.length,
    escalas: escalas,
    total_escalas: escalas.length,
    // Pacote 18.1: contato do cadastro (Controle), unica fonte de e-mail e telefone
    contato: { email: normalizarEmail(paciente.email), telefone: normalizarTelefone(paciente.telefone) },
    nome_cadastro: String(paciente.nome || ''),
    cpf_cadastro: String(paciente.cpf === undefined || paciente.cpf === null ? '' : paciente.cpf).replace(/\D/g, ''), // 19.6: Dados Cadastrais nascem com o cadastro
    escalas_liberadas: _escalasLiberadasLista_(paciente.escalas_liberadas), // 17.1.2: BSS liberada por paciente
    lembretes: _lembretesDoPaciente_(abrirControleDoProfissional(profissionalId), siglaPaciente, _lemAgora_().data), // 19.2.1: plano de lembretes
    planos_gas: _gasDoPaciente_(abrirControleDoProfissional(profissionalId), siglaPaciente, _lemAgora_().data) // 21.6 (2A): metas terapeuticas GAS
  };
}

/**
 * Formata uma data para exibicao (DD/MM/AAAA).
 * Aceita Date, string ISO ou vazio.
 */
function formatarDataParaExibicao_(valor) {
  if (!valor) return '';
  try {
    var d = (valor instanceof Date) ? valor : new Date(valor);
    if (isNaN(d.getTime())) return String(valor);
    var dia = ('0' + d.getDate()).slice(-2);
    var mes = ('0' + (d.getMonth() + 1)).slice(-2);
    var ano = d.getFullYear();
    return dia + '/' + mes + '/' + ano;
  } catch (e) {
    return String(valor);
  }
}


// ============================================================
// GRAVACAO DE DADOS
// ============================================================

/**
 * Pacote 18.1: `email` e `telefone` da aba Anamnese espelham o cadastro
 * (Controle), ignorando o que o cliente mandar nessas chaves. Se o cadastro
 * ainda estiver vazio (paciente antigo antes da conferencia do usuario), o
 * valor que ja esta na linha 2 da Anamnese e mantido - nada se perde.
 */
function _espelharContatoAnamnese_(aba, dados, paciente) {
  var copia = {};
  for (var k in (dados || {})) copia[k] = dados[k];
  var atual = {};
  if (aba.getLastRow() >= 2) {
    var cab = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
    var lin = aba.getRange(2, 1, 1, cab.length).getValues()[0];
    atual.email = cab.indexOf('email') >= 0 ? lin[cab.indexOf('email')] : '';
    atual.telefone = cab.indexOf('telefone') >= 0 ? lin[cab.indexOf('telefone')] : '';
  }
  copia.email = normalizarEmail(paciente.email) || atual.email || '';
  copia.telefone = normalizarTelefone(paciente.telefone) || atual.telefone || '';
  return copia;
}

/**
 * Primeiro envio da anamnese. E o UNICO ponto que monta a linha da ficha (18.6, 8.44):
 * com a ficha ja existente (linha 2), o envio vira edicao por campo — nunca uma segunda
 * linha, nunca a linha inteira regravada.
 */
function salvarAnamnese(sigla, dados) {
  if (!dados || typeof dados !== 'object') return { ok: false, erro: 'Dados da anamnese ausentes' };
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };

  var planilhaIndividualId = extrairIdDaUrl(paciente.link_planilha_individual);
  var planilha = _abrirPlanilha_(planilhaIndividualId);
  var aba = planilha.getSheetByName(ABA_ANAMNESE);

  dados = _dadosDoCliente_(dados);
  var repetido = _linhaDoEnvio_(aba, dados.id_envio);
  if (repetido) {
    _rascunhoEnviado_(planilha, ['anamnese']);
    return _respostaDuplicado_(planilha, ABA_ANAMNESE, repetido, 'Anamnese salva com sucesso');
  }

  if (aba.getLastRow() >= 2) {
    var edicao = _editarAnamnesePorCampos_(planilha, aba, dados, 'paciente', dados.id_envio, paciente.__profissional_id, sigla, 'Anamnese salva com sucesso');
    if (edicao.ok) _rascunhoEnviado_(planilha, ['anamnese']);
    return edicao;
  }

  dados = _espelharContatoAnamnese_(aba, dados, paciente);
  var linha = montarLinha(aba, dados);
  aba.appendRow(linha);

  // Registra data de anamnese na Controle do profissional dono
  registrarDataAnamnese(sigla, paciente.__profissional_id);
  _indicadoresAposGravar_(paciente.__profissional_id, sigla, planilha);
  _rascunhoEnviado_(planilha, ['anamnese']); // 18.10b: enviado, o rascunho do tipo sai

  return { ok: true, mensagem: 'Anamnese salva com sucesso' };
}

// ---------- 18.10: autoria pelo servidor e identificador unico do envio ----------

// Campos que so o SERVIDOR escreve (8.46): o que vier do cliente com estes nomes e
// descartado em todo caminho que grava. `id_envio` vem do cliente, mas so vale se
// tiver cara de identificador (letras, numeros e hifen, 8 a 64).
var CAMPOS_DO_SERVIDOR = ['timestamp', 'versao_formulario', 'sigla', 'profissional_id',
  'editado', 'editado_por', 'editado_em', 'editando_quem', 'editando_desde',
  'criado_por', 'autoria_campos', // 18.5
  'criado_por_nome']; // 18.6.2

function _dadosDoCliente_(dados) {
  var limpo = {};
  for (var k in (dados || {})) {
    if (CAMPOS_DO_SERVIDOR.indexOf(k) === -1) limpo[k] = dados[k];
  }
  var id = String(limpo.id_envio === undefined || limpo.id_envio === null ? '' : limpo.id_envio).trim();
  if (/^[A-Za-z0-9-]{8,64}$/.test(id)) limpo.id_envio = id; else delete limpo.id_envio;
  return limpo;
}

/**
 * Linha (numero da planilha) que ja guarda este id_envio na aba, ou 0 (8.14). Garante
 * a coluna `id_envio` pelo cabecalho. Le so a coluna, nao a aba inteira.
 */
function _linhaDoEnvio_(aba, idEnvio) {
  var header = _garantirColunas_(aba, ['id_envio']);
  if (!idEnvio || aba.getLastRow() < 2) return 0;
  var coluna = aba.getRange(2, header.indexOf('id_envio') + 1, aba.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < coluna.length; i++) {
    if (String(coluna[i][0]).trim() === idEnvio) return i + 2;
  }
  return 0;
}

/** Resposta do reenvio: nada e gravado; volta o registro que ja estava na linha. */
function _respostaDuplicado_(planilha, nomeAba, linha, mensagem) {
  var registros = lerAbaComoObjetos(planilha, nomeAba);
  return { ok: true, duplicado: true, mensagem: mensagem, registro: registros[linha - 2] || null };
}

// ---------- 18.10b: rascunho no servidor (G2) ----------

// Aba `Rascunho` na planilha do paciente: uma linha por tipo (auto_negativo,
// auto_positivo, escala_<codigo> — o codigo da escala como o cliente o usa, ex. PHQ-9 —,
// anamnese), com o que o cliente guardava so no
// aparelho. Nasce no primeiro "Salvar e sair". Fica FORA de indicadores, historico,
// varreduras e comparacao de restauracao: nenhum deles le esta aba.
var ABA_RASCUNHO = 'Rascunho';
var HEADERS_RASCUNHO = ['tipo', 'atualizado_em', 'dados_json'];
var RASCUNHO_MAX = 45000; // caracteres do JSON (a celula do Sheets guarda 50 mil)

function _tipoDeRascunho_(tipo) {
  var t = String(tipo === undefined || tipo === null ? '' : tipo);
  return /^(auto_negativo|auto_positivo|anamnese|escala_[A-Za-z0-9_-]{1,30})$/.test(t) ? t : '';
}

/** Planilha do paciente (pela Controle do dono) ou null. */
function _planilhaDoPaciente_(sigla) {
  var id = _obterPlanilhaIdPaciente_(sigla);
  return id ? _abrirPlanilha_(id) : null;
}

/** Linhas da aba Rascunho como [{linha, tipo, atualizado_em, dados_json}] (aba ausente = lista vazia). */
function _linhasDeRascunho_(planilha) {
  var aba = planilha.getSheetByName(ABA_RASCUNHO);
  if (!aba || aba.getLastRow() < 2) return [];
  var valores = aba.getDataRange().getValues();
  var h = valores[0], iT = h.indexOf('tipo'), iA = h.indexOf('atualizado_em'), iD = h.indexOf('dados_json');
  var out = [];
  for (var i = 1; i < valores.length; i++) {
    var em = valores[i][iA];
    out.push({
      linha: i + 1, tipo: String(valores[i][iT] || ''),
      atualizado_em: em instanceof Date ? Utilities.formatDate(em, 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss') : String(em || ''),
      dados_json: String(valores[i][iD] || '')
    });
  }
  return out;
}

/** Apaga o rascunho do tipo (todas as linhas dele). Devolve quantas apagou. */
function _apagarRascunhoDoTipo_(planilha, tipo) {
  var linhas = _linhasDeRascunho_(planilha), apagadas = 0;
  for (var i = linhas.length - 1; i >= 0; i--) {
    if (linhas[i].tipo === tipo) { planilha.getSheetByName(ABA_RASCUNHO).deleteRow(linhas[i].linha); apagadas++; }
  }
  return apagadas;
}

/** "Enviar" apaga o rascunho do tipo: chamado por cada gravacao definitiva, na mesma chamada. */
function _rascunhoEnviado_(planilha, tipos) {
  try {
    for (var i = 0; i < tipos.length; i++) {
      if (_tipoDeRascunho_(tipos[i])) _apagarRascunhoDoTipo_(planilha, tipos[i]);
    }
  } catch (e) {
    console.error('rascunho: nao apagado depois do envio: ' + String(e && e.message || e).slice(0, 160));
  }
}

/** Grava (ou regrava) o rascunho do tipo. Saida: { ok, tipo, atualizado_em }. */
function salvarRascunho(sigla, tipo, dados) {
  var t = _tipoDeRascunho_(tipo);
  if (!t || !dados || typeof dados !== 'object' || Array.isArray(dados)) return { ok: false, erro: MSG_OCUPADO };
  var json = JSON.stringify(dados);
  if (json.length > RASCUNHO_MAX) {
    console.error('salvarRascunho: rascunho com ' + json.length + ' caracteres recusado (tipo ' + t + ')');
    return { ok: false, erro: MSG_OCUPADO };
  }
  var planilha = _planilhaDoPaciente_(sigla);
  if (!planilha) return { ok: false, erro: 'Paciente nao encontrado' };
  var aba = planilha.getSheetByName(ABA_RASCUNHO);
  if (!aba) aba = planilha.insertSheet(ABA_RASCUNHO);
  var header = _garantirColunas_(aba, HEADERS_RASCUNHO);
  var agora = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss');
  var valores = { tipo: t, atualizado_em: agora, dados_json: json };
  var existentes = _linhasDeRascunho_(planilha), alvo = 0;
  for (var i = 0; i < existentes.length; i++) if (existentes[i].tipo === t) { alvo = existentes[i].linha; break; }
  if (alvo) {
    for (var col in valores) aba.getRange(alvo, header.indexOf(col) + 1).setValue(_celulaTexto_(col, valores[col]));
  } else {
    _anexarPorCabecalho_(aba, header, valores);
  }
  return { ok: true, tipo: t, atualizado_em: agora };
}

/** Rascunhos do paciente: { ok, rascunhos: [{tipo, atualizado_em, dados}] } (linha ilegivel e pulada). */
function lerRascunhos(sigla) {
  var planilha = _planilhaDoPaciente_(sigla);
  if (!planilha) return { ok: false, erro: 'Paciente nao encontrado' };
  var linhas = _linhasDeRascunho_(planilha), out = [];
  for (var i = 0; i < linhas.length; i++) {
    if (!_tipoDeRascunho_(linhas[i].tipo)) continue;
    try {
      var dados = JSON.parse(linhas[i].dados_json);
      if (dados && typeof dados === 'object') out.push({ tipo: linhas[i].tipo, atualizado_em: linhas[i].atualizado_em, dados: dados });
    } catch (e) { /* linha ilegivel: fica de fora */ }
  }
  return { ok: true, rascunhos: out };
}

function apagarRascunho(sigla, tipo) {
  var t = _tipoDeRascunho_(tipo);
  if (!t) return { ok: false, erro: MSG_OCUPADO };
  var planilha = _planilhaDoPaciente_(sigla);
  if (!planilha) return { ok: false, erro: 'Paciente nao encontrado' };
  return { ok: true, tipo: t, apagados: _apagarRascunhoDoTipo_(planilha, t) };
}

/** Tipos de rascunho que um registro enviado encerra (negativo, positivo ou os dois). */
function _tiposDoRegistro_(dados) {
  var tipos = [];
  if (dados && dados.neg_preenchido === 'sim') tipos.push('auto_negativo');
  if (dados && dados.pos_preenchido === 'sim') tipos.push('auto_positivo');
  return tipos;
}

/** Versao do formulario pela aba em que a linha e gravada. */
function _versaoDoFormulario_(nomeAba) {
  if (nomeAba === ABA_ANAMNESE) return VERSAO_FORM_ANAMNESE;
  if (nomeAba === ABA_ESCALAS) return VERSAO_FORM_ESCALAS;
  return VERSAO_FORM_AUTO;
}

function salvarAutomonitoramento(sigla, dados) {
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };

  var planilhaIndividualId = extrairIdDaUrl(paciente.link_planilha_individual);
  var planilha = _abrirPlanilha_(planilhaIndividualId);
  var aba = planilha.getSheetByName(ABA_AUTOMONITORAMENTO);

  dados = _dadosDoCliente_(dados);
  var repetido = _linhaDoEnvio_(aba, dados.id_envio);
  if (repetido) {
    _rascunhoEnviado_(planilha, _tiposDoRegistro_(dados));
    return _respostaDuplicado_(planilha, ABA_AUTOMONITORAMENTO, repetido, 'Registro salvo com sucesso');
  }

  var linha = montarLinha(aba, dados);
  aba.appendRow(linha);
  _indicadoresAposGravar_(paciente.__profissional_id, sigla, planilha);
  if (_registroCompleto_(dados)) _lembretesCumprir_(paciente.__profissional_id, sigla, 'auto'); // 19.2.1: checagem sozinha nao conta
  _rascunhoEnviado_(planilha, _tiposDoRegistro_(dados)); // 18.10b

  return { ok: true, mensagem: 'Registro salvo com sucesso' };
}

/**
 * Monta uma linha para insercao seguindo a ordem dos cabecalhos
 * da aba. Continua aditiva: campos ausentes viram vazios, novos
 * cabecalhos sao preenchidos automaticamente.
 */
function montarLinha(aba, dados, doServidor) {
  var cabecalhos = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var agora = new Date();
  var linha = [];
  var versao = _versaoDoFormulario_(aba.getName());

  for (var i = 0; i < cabecalhos.length; i++) {
    var col = cabecalhos[i];
    if (col === 'timestamp') {
      linha.push(Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss'));
    } else if (col === 'versao_formulario') {
      linha.push(versao);
    } else if (CAMPOS_DO_SERVIDOR.indexOf(col) !== -1) {
      // 18.10 (8.46): auditoria e trava de presenca nunca vem do cliente; 18.5: doServidor traz o que
      // o proprio servidor decide gravar na linha nova (criado_por, editado_por, editado_em)
      linha.push(doServidor && doServidor[col] !== undefined ? _celulaTexto_(col, doServidor[col]) : '');
    } else if (dados && dados[col] !== undefined && dados[col] !== null) {
      linha.push(_celulaTexto_(col, dados[col])); // 18.2: texto digitado nunca vira formula nem e retipado
    } else {
      linha.push('');
    }
  }
  return linha;
}

/**
 * Registra a data de anamnese do paciente na Controle do profissional
 * dono. Recebe profissional_id ja resolvido (de buscarPaciente).
 */
function registrarDataAnamnese(sigla, profissionalId) {
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) return;

  var aba = controle.getSheetByName(ABA_PACIENTES);
  if (!aba) return;

  var dados = aba.getDataRange().getValues();
  var cabecalhos = dados[0];
  var idxSigla = cabecalhos.indexOf('sigla');
  var idxDataAnamnese = cabecalhos.indexOf('data_anamnese');

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxSigla]).trim().toUpperCase() === String(sigla).trim().toUpperCase()) {
      var hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
      aba.getRange(i + 1, idxDataAnamnese + 1).setValue(hoje);
      return;
    }
  }
}


// ============================================================
// LEITURA DE DADOS
// ============================================================

/**
 * Pacote 13.6.2: Retorna o editando_quem atual de um registro pelo timestamp.
 * Leitura pública do lock de presença — sem auth, campo não-sensível.
 */
function lerEditandoAuto(sigla, timestamp) {
  if (!sigla || !timestamp) return { ok: false, erro: 'Parametros ausentes' };
  var planilhaId = _obterPlanilhaIdPaciente_(sigla);
  if (!planilhaId) return { ok: false, erro: 'Paciente nao encontrado' };
  // 18.11: leitura de verdade — uma ida a aba (so leitura; sem criar coluna) e a resposta sai dela
  var aba = _abrirPlanilha_(planilhaId).getSheetByName(ABA_AUTOMONITORAMENTO);
  if (!aba || aba.getLastRow() < 2) return { ok: true, editando_quem: '' };
  var dados = aba.getDataRange().getValues();
  var idxTs = dados[0].indexOf('timestamp'), idx = dados[0].indexOf('editando_quem');
  if (idxTs === -1 || idx === -1) return { ok: true, editando_quem: '' };
  var tsLimpo = String(timestamp).trim();
  for (var i = 1; i < dados.length; i++) {
    if (_tsNormalizar_(dados[i][idxTs]) === tsLimpo) return { ok: true, editando_quem: String(dados[i][idx] || '').trim() };
  }
  return { ok: true, editando_quem: '' }; // registro nao encontrado = sem lock
}

// ---------- 18.5 (8.87): leituras do paciente por colunas e paginadas ----------

// Colunas que as telas do paciente leem de cada registro e de cada escala (cartao, lupa, edicao e
// Painel), pelo nome do cabecalho. Ficam de fora as que so o servidor usa (versao_formulario,
// id_envio, editando_desde). Coluna que a aba ainda nao tem simplesmente nao vem.
var COLUNAS_LEITURA_AUTO = [
  'timestamp', 'data_registro', 'hora_registro', 'humor_nivel', 'humor_observacoes', 'neg_preenchido', 'pos_preenchido',
  'neg_sit_o_que', 'neg_sit_tipo_interpessoais', 'neg_sit_tipo_desempenho', 'neg_sit_tipo_solidao', 'neg_sit_tipo_perda',
  'neg_sit_tipo_internas', 'neg_emo_tristeza', 'neg_emo_ansiedade', 'neg_emo_raiva', 'neg_emo_culpa', 'neg_emo_ciume',
  'neg_fis_ativacao', 'neg_fis_desativacao', 'neg_fis_tensao', 'neg_fis_digestivas', 'neg_fis_sono', 'neg_pens_o_que',
  'neg_pens_sobre_mim', 'neg_pens_sobre_futuro', 'neg_pens_sobre_outros', 'neg_pens_cobranca', 'neg_pens_culpa',
  'neg_comp_o_que', 'neg_comp_evitacao', 'neg_comp_isolamento', 'neg_comp_reatividade', 'neg_comp_entorpecimento',
  'neg_comp_controle', 'pos_sit_o_que', 'pos_emo_felicidade', 'pos_emo_orgulho', 'pos_emo_conexao',
  'pos_emo_calma', 'pos_emo_esperanca', 'pos_fis_calma', 'pos_fis_energia', 'pos_fis_relaxamento', 'pos_fis_digestivo',
  'pos_fis_atencao', 'pos_pens_o_que', 'pos_pens_autocompaixao', 'pos_pens_esperanca', 'pos_pens_confianca',
  'pos_pens_flexibilidade', 'pos_pens_responsabilidade', 'pos_comp_o_que', 'pos_comp_enfrentamento', 'pos_comp_conexao',
  'pos_comp_expressao', 'pos_comp_autocuidado', 'pos_comp_aceitacao',
  'editando_quem', 'editado', 'editado_por', 'editado_em', 'criado_por', 'autoria_campos', 'criado_por_nome'
];
var COLUNAS_LEITURA_ESCALAS = [
  'timestamp', 'data_aplicacao', 'instrumento', 'versao_instrumento',
  'item_01', 'item_02', 'item_03', 'item_04', 'item_05', 'item_06', 'item_07', 'item_08', 'item_09', 'item_10',
  'item_11', 'item_12', 'item_13', 'item_14', 'item_15', 'item_16', 'item_17', 'item_18', 'item_19', 'item_20', 'item_21',
  'item_22', 'item_23', 'item_24', // 17.2
  'item_25', 'item_26', // 17.5
  'item_27', 'item_28', 'item_29', 'item_30', 'item_31', 'item_32', 'item_33', 'item_34', 'item_35', 'item_36', // 21.4.6 (1A)
  'item_funcional', 'item_funcional_texto', 'escore_total', 'escore_depressao', 'escore_ansiedade', 'escore_estresse',
  'escore_precontemplacao', 'escore_contemplacao', 'escore_acao', 'escore_manutencao', 'escore_prontidao', // 17.2
  'escore_afeto_positivo', 'escore_afeto_negativo', 'escore_verificacao', 'escore_lavagem', 'escore_ordenacao', 'escore_acumulacao', // 17.5
  'escore_obsessoes', 'escore_neutralizacao', 'escore_desatencao', 'escore_hiperatividade', 'escore_bondade', 'escore_autocritica',
  'escore_humanidade', 'escore_isolamento', 'escore_mindfulness', 'escore_sobreidentificacao', 'escore_autocompaixao',
  // 17.6: lote E - FTND (somas: matinal, padrao), EAAD/ESTUD (medias das 4 subescalas + media geral dos 24 itens)
  'escore_matinal', 'escore_padrao', 'escore_emocoes_negativas', 'escore_social_positivo', 'escore_preocupacoes', 'escore_abstinencia_impulsos', 'escore_media_geral',
  // 17.7: lote F - EPM (somas: processos cognitivos e comportamentais; total dos 20 itens)
  'escore_cognitivos', 'escore_comportamentais', 'escore_total_processos',
  // 17.7 (fechamento): SAS-LV (medias dos cinco fatores + total dos 33 itens)
  'escore_perturbacao', 'escore_antecipacao', 'escore_abstinencia', 'escore_ciberespaco', 'escore_uso_excessivo', 'escore_total_sas',
  // 17.8: lote C - DERS (seis somas + total), PTCI (tres medias + total), CORE-OM (quatro medias + escore clinico), BIS-11 (duas somas)
  'escore_nao_aceitacao', 'escore_objetivos', 'escore_impulsos', 'escore_consciencia', 'escore_estrategias', 'escore_clareza', 'escore_total_ders',
  'escore_self', 'escore_mundo', 'escore_autoculpa', 'escore_total_ptci',
  'escore_bem_estar', 'escore_problemas', 'escore_funcionamento', 'escore_risco', 'escore_clinico',
  'escore_controle_inibitorio', 'escore_nao_planejamento',
  'faixa', 'alerta_risco_flag', 'alerta_risco_item', 'alerta_risco_valor', 'observacoes', 'tempo_preenchimento_seg',
  'editado_por', 'editado_em', 'criado_por', 'autoria_campos', 'criado_por_nome'
];
var PAGINA_LEITURA = 60;      // registros por pagina (os mais recentes primeiro)
var PAGINA_LEITURA_MAX = 200;

/**
 * Uma pagina da aba, do fim para o comeco: pula os antes registros mais recentes e devolve
 * ate limite (em ordem cronologica, como sempre), so com as colunas pedidas. Uma leitura
 * do cabecalho e uma do bloco de linhas — nunca a aba inteira.
 * Saida: { registros, total, tem_mais }.
 */
function _lerPagina_(aba, colunas, antes, limite) {
  var vazio = { registros: [], total: 0, tem_mais: false };
  if (!aba) return vazio;
  var total = aba.getLastRow() - 1;
  if (total < 1) return vazio;
  var pular = Math.max(0, parseInt(antes, 10) || 0);
  var n = parseInt(limite, 10);
  n = Math.min(PAGINA_LEITURA_MAX, n > 0 ? n : PAGINA_LEITURA);
  var fim = total - pular;            // ultimo registro da pagina (1 = o mais antigo)
  if (fim < 1) return { registros: [], total: total, tem_mais: false };
  var inicio = Math.max(1, fim - n + 1);
  var largura = aba.getLastColumn();
  var cabecalhos = aba.getRange(1, 1, 1, largura).getValues()[0];
  var linhas = aba.getRange(inicio + 1, 1, fim - inicio + 1, largura).getValues();
  var indices = [];
  for (var c = 0; c < colunas.length; c++) {
    var ic = cabecalhos.indexOf(colunas[c]);
    if (ic !== -1) indices.push(ic);
  }
  var registros = [];
  for (var i = 0; i < linhas.length; i++) {
    var obj = {};
    for (var k = 0; k < indices.length; k++) obj[cabecalhos[indices[k]]] = _valorDeLeitura_(cabecalhos[indices[k]], linhas[i][indices[k]]);
    registros.push(obj);
  }
  return { registros: registros, total: total, tem_mais: inicio > 1 };
}

/** Existe algum registro com a coluna = valor fora da pagina? (le so a coluna) */
function _colunaTemValor_(aba, coluna, valor) {
  if (!aba || aba.getLastRow() < 2) return false;
  var cabecalhos = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var idx = cabecalhos.indexOf(coluna);
  if (idx === -1) return false;
  var valores = aba.getRange(2, idx + 1, aba.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < valores.length; i++) if (String(valores[i][0]).trim() === valor) return true;
  return false;
}

/**
 * Historico do paciente (18.5, 8.87): os PAGINA_LEITURA registros mais recentes, so com as
 * colunas de COLUNAS_LEITURA_AUTO; antes = quantos o cliente ja tem ("carregar mais" pede
 * os anteriores). A anamnese vem so na primeira pagina. total_registros e o total da aba
 * e tem_negativo diz se ha Registro Negativo em qualquer pagina (a primeira vez do
 * paciente nao pode depender do que coube na pagina).
 */
function lerHistorico(sigla, antes, limite) {
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };

  var planilhaIndividualId = extrairIdDaUrl(paciente.link_planilha_individual);
  var planilha = _abrirPlanilha_(planilhaIndividualId);

  var abaAuto = planilha.getSheetByName(ABA_AUTOMONITORAMENTO);
  var pagina = _lerPagina_(abaAuto, COLUNAS_LEITURA_AUTO, antes, limite);
  var temNegativo = pagina.registros.some(function (r) { return r.neg_preenchido === 'sim'; });
  if (!temNegativo && pagina.registros.length < pagina.total) temNegativo = _colunaTemValor_(abaAuto, 'neg_preenchido', 'sim');

  var nomesCarimbo = _nomesDoCarimbo_(sigla, paciente.__profissional_id); // 18.8.1
  var resposta = {
    ok: true,
    automonitoramento: _carimbosDoCadastro_(pagina.registros, nomesCarimbo),
    total_registros: pagina.total,
    tem_mais: pagina.tem_mais,
    tem_negativo: temNegativo
  };
  if (!(parseInt(antes, 10) > 0)) {
    var anamnese = lerAbaComoObjetos(planilha, ABA_ANAMNESE);
    resposta.anamnese_preenchida = anamnese.length > 0;
    resposta.anamnese = anamnese.length > 0 ? _carimboDoCadastro_(anamnese[0], nomesCarimbo) : null;
  }
  return resposta;
}

/**
 * Valor de uma celula como as leituras o devolvem ao cliente.
 * Pacote 13.7.6 — lição 22/62: Google Sheets serializa células TIME/DATE como Date
 * objects. Para hora_registro, o Sheets converte "20:35" (local) para UTC internamente;
 * Utilities.formatDate reconverte ao fuso correto. Para campos de data, toISOString
 * dá o formato consistente YYYY-MM-DD.
 */
function _valorDeLeitura_(col, val) {
  if (!(val instanceof Date)) return val;
  if (col === 'hora_registro') {
    // TIME: o Sheets armazena "20:35" como UTC 23:35 (offset São Paulo).
    return Utilities.formatDate(val, 'America/Sao_Paulo', 'HH:mm');
  }
  if (col === 'data_registro' || col === 'data_aplicacao' || col === 'data_anamnese') {
    // DATE: manter em YYYY-MM-DD usando UTC para evitar off-by-one
    return val.toISOString().slice(0, 10);
  }
  if (col === 'timestamp' || col === 'editando_desde' || col === 'editado_em') {
    // DATETIME: manter como ISO string completo
    return val.toISOString();
  }
  return val; // outros campos Date: deixar o JSON.stringify serializar normalmente
}

function lerAbaComoObjetos(planilha, nomeAba) {
  var aba = planilha.getSheetByName(nomeAba);
  if (!aba) return [];
  var dados = aba.getDataRange().getValues();
  if (dados.length < 2) return [];

  var cabecalhos = dados[0];
  var resultado = [];
  for (var i = 1; i < dados.length; i++) {
    var obj = {};
    for (var j = 0; j < cabecalhos.length; j++) obj[cabecalhos[j]] = _valorDeLeitura_(cabecalhos[j], dados[i][j]);
    resultado.push(obj);
  }
  return resultado;
}


// ============================================================
// UTILITARIOS
// ============================================================

function extrairIdDaUrl(url) {
  if (!url) return '';
  var match = String(url).match(/\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : String(url);
}


// ============================================================
// ESCALAS E INVENTARIOS (Modulo 4)
// ============================================================

function salvarEscala(sigla, dados) {
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };

  var planilhaIndividualId = extrairIdDaUrl(paciente.link_planilha_individual);
  var planilha = _abrirPlanilha_(planilhaIndividualId);
  var aba = planilha.getSheetByName(ABA_ESCALAS);

  if (!aba) {
    return {
      ok: false,
      erro: 'Aba "Escalas" nao encontrada na planilha individual.'
    };
  }

  dados = _dadosDoCliente_(dados);
  var repetido = _linhaDoEnvio_(aba, dados.id_envio);
  // 18.10b: o rascunho da escala e `escala_<codigo>`; o codigo e o `instrumento` gravado
  var tipoRascunho = 'escala_' + String(dados.instrumento || '');
  if (repetido) {
    _rascunhoEnviado_(planilha, [tipoRascunho]);
    return _respostaDuplicado_(planilha, ABA_ESCALAS, repetido, 'Escala salva com sucesso');
  }

  // 18.10b + 21.4.6 (8.89): recalcular escore, subescalas, composto, faixa e alerta no servidor (fonte unica)
  var calc = _escoresDaEscala_(dados.instrumento, function (col) { return dados[col]; });
  if (!calc.ok) return calc;
  for (var k in calc.campos) dados[k] = calc.campos[k];

  // 17.2: planilhas antigas nao tem item_22..item_36 nem as colunas das subescalas da URICA -
  // montarLinha grava pelo nome do cabecalho e descartaria o que nao existe (aditivo: so acrescenta).
  _garantirColunas_(aba, HEADERS_ESCALAS);
  var linha = montarLinha(aba, dados);
  aba.appendRow(linha);
  _indicadoresAposGravar_(paciente.__profissional_id, sigla, planilha);
  _lembretesCumprir_(paciente.__profissional_id, sigla, 'escala', dados.instrumento); // 19.2.1
  _rascunhoEnviado_(planilha, [tipoRascunho]);

  return { ok: true, mensagem: 'Escala salva com sucesso', escores: calc.campos };
}

/** Escalas do paciente (18.5, 8.87): paginadas e por colunas, como lerHistorico. */
function lerEscalas(sigla, antes, limite) {
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };

  var planilhaIndividualId = extrairIdDaUrl(paciente.link_planilha_individual);
  var planilha = _abrirPlanilha_(planilhaIndividualId);

  var pagina = _lerPagina_(planilha.getSheetByName(ABA_ESCALAS), COLUNAS_LEITURA_ESCALAS, antes, limite);
  return {
    ok: true,
    total: pagina.total,
    tem_mais: pagina.tem_mais,
    escalas: _carimbosDoCadastro_(pagina.registros, _nomesDoCarimbo_(sigla, paciente.__profissional_id)) // 18.8.1
  };
}

// ============================================================
// PACOTE 17.0 - ITENS DOS INVENTARIOS (BDI-II, BAI)
// ============================================================
// Regras (docs/escalas/ESPEC_escalas_beck.md, secoes 0.1 e 5):
//   1. Nenhum texto de item vive no codigo: o repositorio e o site sao publicos.
//      Enunciados, afirmacoes e instrucoes ficam na aba Itens_Instrumentos da
//      Sistema_VMC e so saem daqui para quem tem sessao valida.
//   2. Um instrumento so e entregue quando a linha de controle (tipo='controle')
//      tem ativo='SIM' E o hash gravado nela bate com o conteudo atual da aba.
//      Qualquer edicao posterior derruba o hash: o instrumento sai do menu do
//      paciente ate nova conferencia e nova liberacao pelo script de carga.
//   3. Default seguro: aba ausente, instrumento desconhecido, sem liberacao ou
//      com hash divergente => nao entrega texto nenhum e nao aparece no menu.
//   4. A acao nao grava nada (fica FORA de VMC_ACOES_GRAVACAO no frontend).

var INSTRUMENTOS_VALIDOS = ['bdi2', 'bai', 'bhs', 'bsi', 'urica_alcool', 'urica_drogas', 'urica_tabaco', 'urica_alimentar', // 17.1: + BHS e BSS (id tecnico 'bsi'); 17.2: + as quatro URICA
  'pcl5', 'pswq', 'ear', 'aaq2', 'swls', 'maas', 'wbsi', // 17.3: lote A da HumanTrack (PCL-5, PSWQ, EAR, AAQ-II, SWLS, MAAS, WBSI)
  'panas', 'spin', 'ocir', 'asrs', 'scs', // 17.5: lote B (PANAS, SPIN, OCI-R, ASRS-18, SCS)
  'audit', 'ftnd', 'gsas', 'eaad', 'estud', // 17.6: lote E, dependencias (AUDIT, FTND, G-SAS, EAAD, ESTUD)
  'dudit', 'sast', 'epm', 'piuq', 'saslv', // 17.7: lote F (DUDIT, SAST, EPM, PIUQ-SF-9, SAS-LV)
  'cfq7', 'ders', 'ptci', 'coreom', 'bis11']; // 17.8: lote C (CFQ-7, DERS, PTCI, CORE-OM, BIS-11)

// 17.1.2 (decisao do usuario, 19/11/2026): instrumentos que o paciente so ve quando o profissional
// libera para ele - lista em 'escalas_liberadas' na linha do paciente na Controle (coluna criada no
// primeiro uso). O profissional sempre pode aplicar pelo "Nova escala".
// 17.2 (decisao do usuario, 20/11/2026): as quatro URICA tambem - o profissional libera a versao certa para
// cada paciente; sem isso, quatro cartoes de dependencia apareceriam no menu de quem nao usa.
// 17.3 (decisao do usuario, 20/11/2026): as sete do lote A tambem - o profissional libera o que cada paciente responde.
// 17.3.1 (decisao do usuario, 20/11/2026): TODA escala e por liberacao, inclusive as cinco do 12.x e as tres Beck.
// ESCALAS_MENU mapeia o codigo gravado em 'instrumento' (aba Escalas) para o id usado em 'escalas_liberadas'.
var ESCALAS_MENU = { 'PHQ-9': 'phq9', 'GAD-7': 'gad7', 'PSS-10': 'pss10', 'DASS-21': 'dass21', 'SRQ-20': 'srq20',
  'BDI-II': 'bdi2', 'BAI': 'bai', 'BHS': 'bhs', 'BSS': 'bsi',
  'URICA-A': 'urica_alcool', 'URICA-D': 'urica_drogas', 'URICA-T': 'urica_tabaco', 'URICA-HA': 'urica_alimentar',
  'PCL-5': 'pcl5', 'PSWQ': 'pswq', 'EAR': 'ear', 'AAQ-II': 'aaq2', 'SWLS': 'swls', 'MAAS': 'maas', 'WBSI': 'wbsi',
  'PANAS': 'panas', 'SPIN': 'spin', 'OCI-R': 'ocir', 'ASRS-18': 'asrs', 'SCS': 'scs', // 17.5: lote B
  'AUDIT': 'audit', 'FTND': 'ftnd', 'G-SAS': 'gsas', 'EAAD': 'eaad', 'ESTUD': 'estud', // 17.6: lote E
  'DUDIT': 'dudit', 'SAST': 'sast', 'EPM': 'epm', 'PIUQ-SF-9': 'piuq', 'SAS-LV': 'saslv', // 17.7: lote F
  'CFQ-7': 'cfq7', 'DERS': 'ders', 'PTCI': 'ptci', 'CORE-OM': 'coreom', 'BIS-11': 'bis11' }; // 17.8: lote C
var INSTRUMENTOS_SO_PROFISSIONAL = Object.keys(ESCALAS_MENU).map(function (c) { return ESCALAS_MENU[c]; });

/** Id de liberacao de uma escala pelo codigo do catalogo ('' se desconhecido). */
function _idDaEscala_(codigo) { return ESCALAS_MENU[String(codigo || '').trim()] || ''; }

/** 17.3.1: escala aplicada pelo profissional fica aberta para o paciente; grava so se ainda nao estava. Devolve a lista. */
function _abrirEscalaParaPaciente_(profissionalId, sigla, codigoEscala) {
  var id = _idDaEscala_(codigoEscala);
  var lista = _escalasLiberadasDoPaciente_(sigla);
  if (!id || lista.indexOf(id) !== -1) return lista;
  lista.push(id);
  var controle = abrirControleDoProfissional(profissionalId);
  if (controle) _atualizarLinhaPorChave_(controle.getSheetByName(ABA_PACIENTES), 'sigla', sigla, { escalas_liberadas: lista.join(',') });
  return lista;
}

function _escalasLiberadasLista_(valor) {
  return String(valor === undefined || valor === null ? '' : valor).toLowerCase().split(',')
    .map(function (x) { return x.trim(); }).filter(Boolean);
}
function _escalasLiberadasDoPaciente_(sigla) {
  var pac = buscarPaciente(sigla);
  return pac ? _escalasLiberadasLista_(pac.escalas_liberadas) : [];
}
function _instrumentoVisivelAoPaciente_(instrumento, liberadasDoPaciente) {
  return INSTRUMENTOS_SO_PROFISSIONAL.indexOf(instrumento) === -1 || liberadasDoPaciente.indexOf(instrumento) !== -1;
}

/**
 * Normalizacao canonica de uma celula para o hash.
 * O mesmo algoritmo roda no script Python de carga - qualquer divergencia aqui
 * derruba a liberacao (que e exatamente o comportamento seguro desejado).
 *   vazio           -> ''
 *   numero inteiro  -> sem casa decimal ('1', nao '1.0')
 *   resto           -> texto com espacos das pontas removidos
 */
function _itensNormalizar_(valor) {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number') {
    return (valor === Math.floor(valor)) ? String(Math.floor(valor)) : String(valor);
  }
  return String(valor).trim();
}

/**
 * Hash SHA-256 (hex minusculo) do conteudo de um instrumento.
 * Serializacao canonica: uma linha "tipo|item|opcao|texto" por registro de
 * conteudo (a linha de controle fica de fora), ordenadas alfabeticamente e
 * unidas por \n. A ordenacao torna o hash independente da ordem das linhas na
 * aba, entao reordenar a planilha nao derruba a liberacao - so mudar texto.
 */
function _itensHashConteudo_(linhas) {
  var partes = [];
  for (var i = 0; i < linhas.length; i++) {
    var l = linhas[i];
    if (_itensNormalizar_(l.tipo).toLowerCase() === 'controle') continue;
    partes.push(
      _itensNormalizar_(l.tipo) + '|' +
      _itensNormalizar_(l.item) + '|' +
      _itensNormalizar_(l.opcao) + '|' +
      _itensNormalizar_(l.texto)
    );
  }
  partes.sort();
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, partes.join('\n'), Utilities.Charset.UTF_8);
  var hex = '';
  for (var b = 0; b < bytes.length; b++) {
    var v = (bytes[b] < 0) ? bytes[b] + 256 : bytes[b];
    hex += (v < 16 ? '0' : '') + v.toString(16);
  }
  return hex;
}

/**
 * Confere a sessao de quem pediu os textos: cracha de paciente ou de
 * profissional (assinatura, validade e `ativo` ja conferidos no doPost).
 * Admin ou sem cracha: recusa.
 */
function _itensSessaoValida_(s) {
  if (s && (s.tipo === 'paciente' || s.tipo === 'profissional')) return { ok: true, quem: s.tipo };
  return { ok: false, erro: 'Sessao invalida' };
}

/**
 * Le a aba Itens_Instrumentos e devolve so as linhas de um instrumento.
 * Aba ausente ou vazia => lista vazia (e o instrumento fica indisponivel).
 */
function _itensLinhasDoInstrumento_(todas, instrumento) {
  var alvo = String(instrumento).trim().toLowerCase();
  var saida = [];
  for (var i = 0; i < todas.length; i++) {
    if (_itensNormalizar_(todas[i].instrumento).toLowerCase() === alvo) saida.push(todas[i]);
  }
  return saida;
}

/**
 * Estado de liberacao de um instrumento: liberado apenas se houver linha de
 * controle com ativo='SIM' e hash igual ao conteudo atual.
 */
function _itensEstado_(linhas) {
  var controle = null;
  for (var i = 0; i < linhas.length; i++) {
    if (_itensNormalizar_(linhas[i].tipo).toLowerCase() === 'controle') { controle = linhas[i]; break; }
  }
  if (!controle) return { liberado: false, motivo: 'sem_controle' };
  if (_itensNormalizar_(controle.ativo).toUpperCase() !== 'SIM') {
    return { liberado: false, motivo: 'nao_liberado' };
  }
  var hashGravado = _itensNormalizar_(controle.texto).toLowerCase();
  var hashAtual = _itensHashConteudo_(linhas);
  if (!hashGravado || hashGravado !== hashAtual) {
    return { liberado: false, motivo: 'hash_divergente' };
  }
  return { liberado: true, hash: hashAtual };
}

/**
 * Monta os textos de um instrumento no formato que o frontend consome.
 * Nenhuma transformacao alem do agrupamento: o texto vai como esta na aba
 * (secao 0.1 item 3 da especificacao - o escape de HTML e feito na tela).
 */
function _itensMontarTextos_(linhas) {
  var out = { instrucao: '', titulos: {}, itens: {}, opcoes: {}, ancoras: {} };
  for (var i = 0; i < linhas.length; i++) {
    var l = linhas[i];
    var tipo = _itensNormalizar_(l.tipo).toLowerCase();
    var item = _itensNormalizar_(l.item);
    var opcao = _itensNormalizar_(l.opcao);
    var texto = _itensNormalizar_(l.texto);
    if (tipo === 'instrucao') {
      out.instrucao = texto;
    } else if (tipo === 'titulo') {
      out.titulos[item] = texto;
    } else if (tipo === 'item') {
      out.itens[item] = texto;
    } else if (tipo === 'opcao') {
      if (!out.opcoes[item]) out.opcoes[item] = [];
      out.opcoes[item].push({ codigo: opcao, texto: texto });
    } else if (tipo === 'ancora_rotulo' || tipo === 'ancora_descricao') {
      if (!out.ancoras[opcao]) out.ancoras[opcao] = { codigo: opcao, rotulo: '', descricao: '' };
      if (tipo === 'ancora_rotulo') out.ancoras[opcao].rotulo = texto;
      else out.ancoras[opcao].descricao = texto;
    }
  }
  // Ordem das opcoes: 0, 1, 2, 3 e, nos itens de 7 opcoes, 0, 1a, 1b, 2a, 2b,
  // 3a, 3b - digito primeiro, letra depois, como na folha impressa.
  Object.keys(out.opcoes).forEach(function (k) {
    out.opcoes[k].sort(function (a, b) {
      var na = parseInt(a.codigo, 10), nb = parseInt(b.codigo, 10);
      if (na !== nb) return na - nb;
      return String(a.codigo).localeCompare(String(b.codigo));
    });
  });
  return out;
}

/**
 * Acao lerItensInstrumento.
 *
 * Entrada: payload [+ instrumento]; s = sessao do cracha (paciente ou profissional).
 *
 * Sem 'instrumento': { ok: true, liberados: ['bdi2'] } - so a lista, sem texto,
 *   para o menu decidir quais cartoes mostrar.
 * Com 'instrumento' liberado: { ok: true, instrumento, hash, textos: {...} }.
 * Com 'instrumento' nao liberado: { ok: false, erro, motivo } - sem texto.
 */
function lerItensInstrumento(payload, s) {
  payload = payload || {};
  var sessao = _itensSessaoValida_(s);
  if (!sessao.ok) return { ok: false, erro: sessao.erro };

  var sistema;
  try {
    sistema = _abrirPlanilha_(SISTEMA_VMC_ID);
  } catch (e) {
    return { ok: false, erro: 'Planilha do sistema indisponivel' };
  }
  var todas = lerAbaComoObjetos(sistema, ABA_ITENS_INSTRUMENTOS);

  var pedido = _itensNormalizar_(payload.instrumento).toLowerCase();
  // 17.1.2: para o paciente, os instrumentos 'so do profissional' dependem da liberacao por paciente
  var doPaciente = (sessao.quem === 'paciente') ? _escalasLiberadasDoPaciente_(s.sigla) : null;

  // Sem instrumento: devolve so quais estao liberados (nenhum texto).
  if (!pedido) {
    var liberados = [];
    if (doPaciente) {
      // 17.3.1: para o paciente, toda escala depende da liberacao (escalas_liberadas). As cinco do 12.x nao
      // tem texto na aba e entram direto; as da aba so quando a aba as libera (ativo=SIM e hash conferido).
      for (var p = 0; p < doPaciente.length; p++) {
        var idp = doPaciente[p];
        if (INSTRUMENTOS_SO_PROFISSIONAL.indexOf(idp) === -1 || liberados.indexOf(idp) !== -1) continue;
        if (INSTRUMENTOS_VALIDOS.indexOf(idp) === -1) { liberados.push(idp); continue; }
        if (_itensEstado_(_itensLinhasDoInstrumento_(todas, idp)).liberado) liberados.push(idp);
      }
      return { ok: true, liberados: liberados };
    }
    for (var i = 0; i < INSTRUMENTOS_VALIDOS.length; i++) {
      var cod = INSTRUMENTOS_VALIDOS[i];
      var est = _itensEstado_(_itensLinhasDoInstrumento_(todas, cod));
      if (est.liberado && (!doPaciente || _instrumentoVisivelAoPaciente_(cod, doPaciente))) liberados.push(cod);
    }
    return { ok: true, liberados: liberados };
  }

  if (INSTRUMENTOS_VALIDOS.indexOf(pedido) === -1) {
    return { ok: false, erro: 'Instrumento desconhecido' };
  }
  if (doPaciente && !_instrumentoVisivelAoPaciente_(pedido, doPaciente)) {
    return { ok: false, erro: 'Instrumento nao liberado', motivo: 'nao_liberado_paciente' };
  }

  var linhas = _itensLinhasDoInstrumento_(todas, pedido);
  var estado = _itensEstado_(linhas);
  if (!estado.liberado) {
    return { ok: false, erro: 'Instrumento nao liberado', motivo: estado.motivo };
  }

  return {
    ok: true,
    instrumento: pedido,
    hash: estado.hash,
    textos: _itensMontarTextos_(linhas)
  };
}


// ============================================================
// PACOTE 13.4.1 - FUNCOES DO PACIENTE
// ============================================================

/**
 * Paciente altera sua propria senha.
 *
 * Sigla do cracha; confere a senha atual (hash v2) e grava o novo hash v2
 * na Controle do profissional dono.
 */
function alterarSenhaPaciente(sigla, senhaAtual, novaSenha) {
  if (!sigla) return { ok: false, erro: 'Sigla obrigatoria' };
  if (!senhaAtual) return { ok: false, erro: 'Senha atual obrigatoria' };
  if (!novaSenha || String(novaSenha).length < SENHA_MINIMA) {
    return { ok: false, erro: 'Escolha uma senha com pelo menos 8 caracteres.' };
  }
  if (String(novaSenha).length > SENHA_MAXIMA) return { ok: false, erro: 'Não foi possível gravar a senha. Tente de novo.' };
  if (String(senhaAtual).length > SENHA_MAXIMA) return { ok: false, erro: 'Senha atual incorreta' };
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };
  if (!conferirSenha(senhaAtual, paciente.senha_hash)) return { ok: false, erro: 'Senha atual incorreta' };
  var hash = _gravarSenhaDaConta_('paciente', paciente.sigla, paciente.__profissional_id, String(novaSenha));
  if (!hash) return { ok: false, erro: 'Paciente nao encontrado na Controle' };
  // 18.1.2: a senha nova derruba os crachas antigos; esta sessao segue com um cracha novo
  var token = emitirToken({ tipo: 'paciente', sigla: String(paciente.sigla).toUpperCase(), profissional_id: paciente.__profissional_id, impressao: impressaoCracha(hash) }, _segredoSessao_(), Date.now());
  return { ok: true, mensagem: 'Senha alterada com sucesso', token: token };
}


/**
 * Paciente atualiza sua propria anamnese (linha 2), sempre por campo: so as colunas
 * de `campos` que mudaram sao gravadas, com carimbo e historico. Sem `campos`, recusa
 * (18.6: o caminho que regravava a linha inteira saiu).
 */
function pacienteAtualizarAnamnese(sigla, campos, idEnvio) {
  if (!sigla) return { ok: false, erro: 'Sigla obrigatoria' };
  if (!campos || typeof campos !== 'object') return { ok: false, erro: 'Dados da anamnese ausentes' };

  // 1. Abrir planilha individual
  var paciente = buscarPaciente(sigla);
  if (!paciente || !paciente.link_planilha_individual) {
    return { ok: false, erro: 'Planilha do paciente nao encontrada' };
  }
  var planilhaId = extrairIdDaUrl(paciente.link_planilha_individual);
  if (!planilhaId) return { ok: false, erro: 'Link da planilha invalido' };

  var planilha = _abrirPlanilha_(planilhaId);
  var aba = planilha.getSheetByName(ABA_ANAMNESE);
  if (!aba) return { ok: false, erro: 'Aba Anamnese nao encontrada' };

  // 2. Edicao por campo (18.5)
  return _editarAnamnesePorCampos_(planilha, aba, campos, 'paciente', idEnvio, paciente.__profissional_id, sigla, 'Anamnese atualizada com sucesso');
}


// ============================================================
// PACOTE 13.4 - CADASTRO DE PACIENTE PELO PROFISSIONAL
// ============================================================

/**
 * Cadastra um novo paciente para o profissional autenticado.
 *
 * Cria automaticamente:
 *   - Planilha individual com 3 abas (Anamnese, Automonitoramento,
 *     Escalas) usando headers padrao
 *   - Move planilha para pasta Pacientes/ do profissional
 *   - Linha na Controle do profissional (sem senha: o acesso nasce no convite)
 *   - Linha no Indice_Siglas (com o e-mail)
 *   - Link de convite (canal 'link'), devolvido para o WhatsApp
 *
 * Seguranca:
 *   - Profissional do cracha de sessao
 *   - profissional_id derivado server-side (nunca do payload)
 *   - Sigla gerada pelo servidor (gerarSiglaPaciente), unica no Indice_Siglas
 *   - E-mail unico entre os pacientes do mesmo profissional (18.1.3)
 *
 * Entrada: dados = { nomeCompleto, email, telefone }
 * Saida:   { ok, sigla, link, email, telefone }
 */
function cadastrarPaciente(s, dados) {
  // 1. Profissional do cracha
  var authResult = _authProfissional_(s);
  if (!authResult.ok) {
    return authResult;
  }
  var profissionalId = authResult.profissional.profissional_id;

  // 2. Validar dados de entrada
  if (!dados) return { ok: false, erro: 'Dados do paciente ausentes' };

  var nome  = String(dados.nomeCompleto || '').trim();
  if (!nome) return { ok: false, erro: 'Nome completo obrigatorio' };
  var contato = normalizarContato({ email: dados.email, telefone: dados.telefone });
  if (contato.erro) return { ok: false, erro: contato.erro };
  if (!contato.email) return { ok: false, erro: 'E-mail do paciente obrigatório.' };

  // 3. Unicidade do e-mail (18.1.3: so entre os pacientes DESTE profissional —
  //    a recusa global revelava vinculo com outro consultorio) e sigla gerada
  //    (unica global, Indice_Siglas)
  var indice = _lerIndice_().linhas;
  var siglasPac = [];
  for (var n = 0; n < indice.length; n++) {
    if (indice[n].tipo !== 'paciente') continue;
    if (indice[n].email === contato.email && indice[n].profissional_id === profissionalId) {
      return { ok: false, erro: 'Este e-mail já está em uso por outra conta.' };
    }
    siglasPac.push(indice[n].sigla);
  }
  Object.keys(_excluidosLer_(abrirControleDoProfissional(profissionalId))).forEach(function (sx) { siglasPac.push(sx); }); // 19.6
  var sigla = gerarSiglaPaciente(nome, siglasPac);
  if (!sigla || !/^[A-Z0-9_]{2,10}$/.test(sigla)) return { ok: false, erro: 'Nao foi possivel gerar a sigla do paciente.' };

  // 4. Localizar pasta Pacientes/ do profissional
  var prof = buscarProfissional(profissionalId);
  if (!prof || !prof.pasta_drive_id) {
    return { ok: false, erro: 'Pasta do profissional nao encontrada' };
  }

  var pastaPacientes;
  try {
    var pastaProf = DriveApp.getFolderById(prof.pasta_drive_id);
    var subpastas = pastaProf.getFoldersByName('Pacientes');
    if (!subpastas.hasNext()) {
      return { ok: false, erro: 'Subpasta Pacientes nao encontrada na pasta do profissional' };
    }
    pastaPacientes = subpastas.next();
  } catch (e) {
    return { ok: false, erro: 'Erro ao acessar pasta do profissional: ' + String(e) };
  }

  // 5. Criar planilha individual do paciente
  try {
    var planilha = SpreadsheetApp.create(sigla);

    // 5a. Renomear aba default para Anamnese e popular headers
    var abaDefault = planilha.getSheets()[0];
    abaDefault.setName(ABA_ANAMNESE);
    abaDefault.getRange(1, 1, 1, HEADERS_ANAMNESE.length).setValues([HEADERS_ANAMNESE]);
    abaDefault.setFrozenRows(1);
    abaDefault.getRange(1, 1, 1, HEADERS_ANAMNESE.length).setFontWeight('bold');
    _formatarColunasTexto_(abaDefault, HEADERS_ANAMNESE); // 18.2: identificacao nasce como texto

    // 5b. Automonitoramento
    var abaAuto = planilha.insertSheet(ABA_AUTOMONITORAMENTO);
    abaAuto.getRange(1, 1, 1, HEADERS_AUTOMONITORAMENTO.length).setValues([HEADERS_AUTOMONITORAMENTO]);
    abaAuto.setFrozenRows(1);
    abaAuto.getRange(1, 1, 1, HEADERS_AUTOMONITORAMENTO.length).setFontWeight('bold');

    // 5c. Escalas
    var abaEsc = planilha.insertSheet(ABA_ESCALAS);
    abaEsc.getRange(1, 1, 1, HEADERS_ESCALAS.length).setValues([HEADERS_ESCALAS]);
    abaEsc.setFrozenRows(1);
    abaEsc.getRange(1, 1, 1, HEADERS_ESCALAS.length).setFontWeight('bold');

    // 6. Mover planilha para pasta Pacientes/
    var arquivoPlanilha = DriveApp.getFileById(planilha.getId());
    arquivoPlanilha.moveTo(pastaPacientes);

    var linkPlanilha = planilha.getUrl();
    var hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');

    // 7. Adicionar linha na Controle do profissional
    var controle = abrirControleDoProfissional(profissionalId);
    if (!controle) {
      return { ok: false, erro: 'Nao foi possivel abrir a Controle do profissional. Planilha criada em: ' + linkPlanilha };
    }

    var abaCtrl = controle.getSheetByName(ABA_PACIENTES);
    if (!abaCtrl) {
      return { ok: false, erro: 'Aba Pacientes nao encontrada na Controle. Planilha criada em: ' + linkPlanilha };
    }

    // Linha gravada pelo nome do cabecalho; senha_hash vazio ate o convite
    // 18.10: paciente novo ja nasce com os indicadores zerados (a lista nao abre a planilha dele)
    var cabCtrl = _garantirColunas_(abaCtrl, ['email', 'telefone', 'nome'].concat(COLUNAS_INDICADORES));
    _anexarPorCabecalho_(abaCtrl, cabCtrl, {
      sigla: sigla, senha_hash: '', link_planilha_individual: linkPlanilha,
      data_cadastro: hoje, data_anamnese: '', ativo: 'Sim', observacoes: '',
      email: contato.email, telefone: contato.telefone, nome: nome,
      ind_total_auto: 0, ind_total_escalas: 0,
      ind_atualizado_em: Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss')
    });

    // 8. Adicionar linha no Indice_Siglas (por nome de cabecalho, com o e-mail)
    _anexarIndice_(sigla, 'paciente', profissionalId, contato.email);

    // 9. Link de convite (canal 'link'): o profissional envia por e-mail ou WhatsApp
    var link = _criarLinkAtivacao_('paciente', sigla, profissionalId, 'convite', contato.email);

    return {
      ok: true,
      mensagem: 'Paciente cadastrado com sucesso',
      sigla: sigla,
      link: link,
      email: contato.email,
      telefone: contato.telefone
    };

  } catch (e) {
    return {
      ok: false,
      erro: 'Erro ao criar planilha do paciente: ' + String(e) +
            '. Pode ter ficado lixo no Drive - verificar manualmente.'
    };
  }
}


/**
 * Profissional edita a anamnese de um paciente (linha 2), sempre por campo: so as
 * colunas de `campos` que mudaram sao gravadas, com carimbo e historico. Sem `campos`,
 * recusa (18.6: o caminho que regravava a linha inteira saiu).
 *
 * Seguranca: profissional do cracha + verifica ownership multi-tenant.
 * Pacote 18.1: contato (opcional) = {email, telefone} grava o cadastro
 * (Controle) antes; sem ele, a Controle nao muda. E-mail e telefone da
 * Anamnese espelham o cadastro.
 */
function profSalvarAnamnese(s, siglaPaciente, contato, campos, idEnvio) {
  // 1. Revalidar credenciais
  var authResult = _authProfissional_(s);
  if (!authResult.ok) return authResult;
  var profissionalId = authResult.profissional.profissional_id;

  // 2. Validar ownership
  if (!siglaPaciente) return { ok: false, erro: 'Sigla do paciente e obrigatoria' };
  var profIdDono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!profIdDono) return { ok: false, erro: 'Paciente nao encontrado' };
  if (profIdDono !== profissionalId) return { ok: false, erro: 'Este paciente nao pertence a voce' };

  if (!campos || typeof campos !== 'object') return { ok: false, erro: 'Dados da anamnese ausentes' };

  if (contato) {
    var rc = _atualizarContatoPaciente_(siglaPaciente, contato);
    if (!rc.ok) return rc;
  }

  // 3. Abrir planilha individual
  var paciente = buscarPaciente(siglaPaciente);
  if (!paciente || !paciente.link_planilha_individual) {
    return { ok: false, erro: 'Planilha do paciente nao encontrada' };
  }
  var planilhaId = extrairIdDaUrl(paciente.link_planilha_individual);
  if (!planilhaId) return { ok: false, erro: 'Link da planilha invalido' };

  var planilha = _abrirPlanilha_(planilhaId);
  var aba = planilha.getSheetByName(ABA_ANAMNESE);
  if (!aba) return { ok: false, erro: 'Aba Anamnese nao encontrada' };

  // 4. Edicao por campo (18.5); e-mail e telefone continuam espelhando o cadastro
  // (sem carimbo: nao sao campos da anamnese)
  if (contato && aba.getLastRow() >= 2) {
    var espelho = _espelharContatoAnamnese_(aba, {}, paciente);
    _atualizarCamposLinha_(aba, 2, aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0], { email: espelho.email, telefone: espelho.telefone });
  }
  return _editarAnamnesePorCampos_(planilha, aba, campos, 'profissional', idEnvio, profissionalId, siglaPaciente, 'Anamnese salva com sucesso');
}


// ============================================================
// PACOTE 13.1 - FUNCOES ADMIN
// ============================================================
// Todas as funcoes admin recebem a sessao (s) do cracha, conferido no
// doPost (assinatura, validade e `ativo` a cada chamada).
// ============================================================


// ============================================================
// PACOTE 13.6 — EDIÇÃO DE AUTOMONITORAMENTO
// ============================================================

/**
 * Garante que as 5 colunas de lock/auditoria existem no header da aba.
 * Aditivo: só adiciona, nunca remove. Retorna o array de cabeçalhos atualizado.
 */
function _garantirColunasAutomonitoramento_(aba) {
  var novas = ['editando_quem', 'editando_desde', 'editado', 'editado_por', 'editado_em'];
  var ultima = aba.getLastColumn();
  var header = aba.getRange(1, 1, 1, ultima).getValues()[0];
  novas.forEach(function(col) {
    if (header.indexOf(col) === -1) {
      ultima++;
      aba.getRange(1, ultima).setValue(col).setFontWeight('bold');
      header.push(col);
    }
  });
  return header;
}

/**
 * Normaliza um valor de célula timestamp para string comparável.
 * Google Sheets pode retornar Date object ou string dependendo do formato da célula.
 * JSON.stringify de Date usa .toISOString() — usamos o mesmo para garantir match.
 */
function _tsNormalizar_(val) {
  if (val instanceof Date) return val.toISOString();
  return String(val).trim();
}

/**
 * Encontra a linha de um registro pelo timestamp.
 * Retorna { aba, rowIndex, cabecalhos } ou null.
 */
function _encontrarLinhaAuto_(planilhaId, timestamp) {
  var planilha = _abrirPlanilha_(planilhaId);
  var aba = planilha.getSheetByName(ABA_AUTOMONITORAMENTO);
  if (!aba) return null;
  var cabecalhos = _garantirColunasAutomonitoramento_(aba);
  var dados = aba.getDataRange().getValues();
  var idxTs = cabecalhos.indexOf('timestamp');
  if (idxTs === -1) return null;
  var tsLimpo = String(timestamp).trim();
  for (var i = 1; i < dados.length; i++) {
    if (_tsNormalizar_(dados[i][idxTs]) === tsLimpo) {
      return { aba: aba, rowIndex: i + 1, cabecalhos: cabecalhos };
    }
  }
  return null;
}

/**
 * Atualiza campos específicos numa linha da aba.
 */
function _atualizarCamposLinha_(aba, rowIndex, cabecalhos, campos) {
  for (var col in campos) {
    var idx = cabecalhos.indexOf(col);
    if (idx >= 0) {
      aba.getRange(rowIndex, idx + 1).setValue(_celulaTexto_(col, campos[col])); // 18.2
    }
  }
}

/**
 * Abre planilha do paciente dado o profissionalId e a sigla (via Controle).
 * Retorna o planilhaId ou null.
 */
function _obterPlanilhaIdPaciente_(sigla) {
  // 18.11: o id da planilha do paciente nao muda (desativar so troca a pasta); fica no cache do
  // script e a chamada nao abre a Controle so para achar o link. A exclusao solta a chave.
  var chave = 'planilha:' + _siglaChave_(sigla);
  var guardado = _cacheLer_(chave);
  if (guardado) return guardado;
  var pac = buscarPaciente(sigla);
  if (!pac || !pac.link_planilha_individual) return null;
  var id = extrairIdDaUrl(String(pac.link_planilha_individual));
  if (id) _cacheGuardar_(chave, id, LOCAL_CACHE_SEG);
  return id;
}

// --- Paciente: marcar / limpar / salvar ---

function pacienteMarcarEditandoAuto(sigla, timestamp) {
  var pac = buscarPaciente(sigla);
  if (!pac) return { ok: false, erro: 'Paciente nao encontrado' };
  var planilhaId = extrairIdDaUrl(String(pac.link_planilha_individual || ''));
  if (!planilhaId) return { ok: false, erro: 'Planilha nao encontrada' };
  var linha = _encontrarLinhaAuto_(planilhaId, timestamp);
  if (!linha) return { ok: false, erro: 'Registro nao encontrado' };
  var agora = Utilities.formatDate(new Date(), 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
  _atualizarCamposLinha_(linha.aba, linha.rowIndex, linha.cabecalhos, {
    editando_quem:   'paciente:' + sigla,
    editando_desde:  agora
  });
  // Retorna o editando_quem atual para o frontend exibir o banner
  return { ok: true, editando_quem: 'paciente:' + sigla };
}

function pacienteLimparEditandoAuto(sigla, timestamp) {
  var pac = buscarPaciente(sigla);
  if (!pac) return { ok: false, erro: 'Paciente nao encontrado' };
  var planilhaId = extrairIdDaUrl(String(pac.link_planilha_individual || ''));
  if (!planilhaId) return { ok: false, erro: 'Planilha nao encontrada' };
  var linha = _encontrarLinhaAuto_(planilhaId, timestamp);
  if (!linha) return { ok: false, erro: 'Registro nao encontrado' };
  _atualizarCamposLinha_(linha.aba, linha.rowIndex, linha.cabecalhos, {
    editando_quem:  '',
    editando_desde: ''
  });
  return { ok: true };
}

// 18.5: a edicao manda so os campos alterados em 'campos' (cliente antigo ainda manda 'dados'
// com a linha toda: o servidor compara com a planilha e grava so o que mudou de fato).
function pacienteEditarAutomonitoramento(sigla, timestamp, dados, campos, idEnvio) {
  var mudancas = (campos && typeof campos === 'object') ? campos : dados;
  if (!sigla || !timestamp || !mudancas) return { ok: false, erro: 'Parametros incompletos' };
  var pac = buscarPaciente(sigla);
  if (!pac) return { ok: false, erro: 'Paciente nao encontrado' };
  var planilhaId = extrairIdDaUrl(String(pac.link_planilha_individual || ''));
  if (!planilhaId) return { ok: false, erro: 'Planilha nao encontrada' };
  // 18.10 (8.46): autoria sempre do servidor (cracha de paciente)
  return _editarRegistroAuto_(planilhaId, timestamp, mudancas, 'paciente', idEnvio, pac.__profissional_id, sigla);
}

// --- Profissional: marcar / limpar / salvar ---

function profMarcarEditandoAuto(s, siglaPaciente, timestamp) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  var profId = auth.profissional.profissional_id;
  var dono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!dono) return { ok: false, erro: 'Paciente nao encontrado' };
  if (dono !== profId) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var planilhaId = _obterPlanilhaIdPaciente_(siglaPaciente);
  if (!planilhaId) return { ok: false, erro: 'Planilha nao encontrada' };
  var linha = _encontrarLinhaAuto_(planilhaId, timestamp);
  if (!linha) return { ok: false, erro: 'Registro nao encontrado' };
  var agora = Utilities.formatDate(new Date(), 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
  var quem = 'profissional:' + s.sigla;
  _atualizarCamposLinha_(linha.aba, linha.rowIndex, linha.cabecalhos, {
    editando_quem:  quem,
    editando_desde: agora
  });
  return { ok: true, editando_quem: quem };
}

function profLimparEditandoAuto(s, siglaPaciente, timestamp) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  var profId = auth.profissional.profissional_id;
  var dono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!dono || dono !== profId) return { ok: false, erro: 'Acesso negado' };
  var planilhaId = _obterPlanilhaIdPaciente_(siglaPaciente);
  if (!planilhaId) return { ok: false, erro: 'Planilha nao encontrada' };
  var linha = _encontrarLinhaAuto_(planilhaId, timestamp);
  if (!linha) return { ok: false, erro: 'Registro nao encontrado' };
  _atualizarCamposLinha_(linha.aba, linha.rowIndex, linha.cabecalhos, {
    editando_quem:  '',
    editando_desde: ''
  });
  return { ok: true };
}

function profEditarAutomonitoramento(s, siglaPaciente, timestamp, dados, campos, idEnvio) {
  var mudancas = (campos && typeof campos === 'object') ? campos : dados;
  if (!siglaPaciente || !timestamp || !mudancas) return { ok: false, erro: 'Parametros incompletos' };
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  var profId = auth.profissional.profissional_id;
  var dono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!dono) return { ok: false, erro: 'Paciente nao encontrado' };
  if (dono !== profId) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var planilhaId = _obterPlanilhaIdPaciente_(siglaPaciente);
  if (!planilhaId) return { ok: false, erro: 'Planilha nao encontrada' };
  // 18.10 (8.46): autoria sempre do servidor (cracha de profissional)
  return _editarRegistroAuto_(planilhaId, timestamp, mudancas, 'profissional', idEnvio, profId, siglaPaciente);
}


// ============================================================
// PACOTE 18.5 — EDICAO CONJUNTA POR CAMPO, CARIMBO E CRIACAO PELO PROFISSIONAL
// ============================================================
// Toda edicao (paciente ou profissional; registro, escala, anamnese) grava SO as colunas
// que mudaram — nunca a linha inteira. Dois editores ao mesmo tempo nao se bloqueiam: em
// campos diferentes os dois valores ficam; no mesmo campo vale a ultima gravacao. A coluna
// autoria_campos guarda, por campo alterado, quem alterou e quando:
//   { "<coluna>": { "por": "paciente|profissional", "em": "aaaa-MM-dd HH:mm:ss" } }
// "por" sai do cracha, nunca do cliente. editado_por/editado_em continuam dizendo quem foi
// o ultimo a mexer na linha. A trava de presenca (editando_quem) virou so um aviso na tela.

var AUTORIA_MAX = 40000;       // caracteres do JSON de autoria_campos
var AUTORIA_MANTER = 200;      // acima do limite ficam so os campos alterados mais recentemente
var EDICAO_GUARDA_SEG = 21600; // 6 h: o reenvio da mesma edicao (mesmo id_envio) nao grava de novo

function _idEnvioValido_(id) {
  var t = String(id === undefined || id === null ? '' : id).trim();
  return /^[A-Za-z0-9-]{8,64}$/.test(t) ? t : '';
}

function _edicaoJaFeita_(idEnvio) {
  return !!idEnvio && CacheService.getScriptCache().get('edicao:' + idEnvio) === '1';
}

function _edicaoFeita_(idEnvio) {
  if (idEnvio) CacheService.getScriptCache().put('edicao:' + idEnvio, '1', EDICAO_GUARDA_SEG);
}

/** O valor que chegou e o que ja esta na celula? (a celula pode ter sido retipada pelo Sheets) */
function _mesmoValor_(col, atual, novo) {
  var n = String(novo === undefined || novo === null ? '' : novo).trim();
  if (atual instanceof Date) {
    var iso = atual.toISOString();
    return n === String(_valorDeLeitura_(col, atual)) || n === iso || n === iso.slice(0, 10) ||
      n === Utilities.formatDate(atual, 'America/Sao_Paulo', 'yyyy-MM-dd') ||
      n === Utilities.formatDate(atual, 'America/Sao_Paulo', 'HH:mm');
  }
  return String(atual === undefined || atual === null ? '' : atual).trim() === n;
}

/**
 * Carimba as colunas no JSON de autoria (so as chaves alteradas mudam). Devolve { json, mapa }.
 * 18.6.1: o carimbo leva tambem o NOME de quem alterou (`nome`), como estava no cadastro na hora
 * da alteracao — a tela mostra "Alterado por <nome> em <data> as <hora>".
 */
function _carimbar_(textoAtual, colunas, por, em, nome) {
  var mapa = _jsonOuVazio_(textoAtual);
  for (var i = 0; i < colunas.length; i++) {
    mapa[colunas[i]] = { por: por, em: em };
    if (nome) mapa[colunas[i]].nome = nome;
  }
  var json = JSON.stringify(mapa);
  if (json.length > AUTORIA_MAX) {
    var recentes = Object.keys(mapa).sort(function (a, b) {
      return String((mapa[b] || {}).em).localeCompare(String((mapa[a] || {}).em));
    }).slice(0, AUTORIA_MANTER);
    var menor = {};
    recentes.forEach(function (k) { menor[k] = mapa[k]; });
    console.error('autoria_campos: ' + json.length + ' caracteres; mantidos os ' + recentes.length + ' campos mais recentes');
    mapa = menor;
    json = JSON.stringify(mapa);
  }
  return { json: json, mapa: mapa };
}

/**
 * Grava na linha so os campos de 'campos' que existem no cabecalho, nao sao do servidor e
 * tem valor diferente do que esta na celula; carimba cada um em autoria_campos e atualiza
 * editado_por/editado_em. opcoes: { fora: [colunas ignoradas], so: funcao(coluna) que diz se
 * a coluna pode ser editada, nome: nome de quem altera (vai no carimbo), derivados: funcao(cabecalho, linhaAtual, mudancas) que devolve
 * colunas calculadas pelo servidor (gravadas sem carimbo) ou { __erro } para nao gravar }.
 * Saida: { alterados, autoria_campos, editado_em, anteriores, em } ou { erro } — `anteriores`
 * e o valor de cada celula alterada, lido antes de gravar; `em` e a hora do carimbo.
 */
function _editarCampos_(aba, linha, campos, por, opcoes) {
  var o = opcoes || {};
  var header = _garantirColunas_(aba, ['editado_por', 'editado_em', 'autoria_campos']);
  var atual = aba.getRange(linha, 1, 1, header.length).getValues()[0];
  var limpos = _dadosDoCliente_(campos);
  delete limpos.id_envio;
  var mudar = {}, alterados = [], anteriores = {};
  for (var k in limpos) {
    var idx = header.indexOf(k);
    if (idx === -1 || (o.fora && o.fora.indexOf(k) !== -1) || (o.so && !o.so(k))) continue;
    if (_mesmoValor_(k, atual[idx], limpos[k])) continue;
    mudar[k] = limpos[k];
    anteriores[k] = atual[idx];
    alterados.push(k);
  }
  var textoAutoria = atual[header.indexOf('autoria_campos')];
  if (!alterados.length) return { alterados: [], autoria_campos: _jsonOuVazio_(textoAutoria), editado_em: '' };
  if (o.derivados) {
    var derivados = o.derivados(header, atual, mudar);
    if (derivados && derivados.__erro) return { erro: derivados.__erro, alterados: [] };
    for (var kd in derivados) mudar[kd] = derivados[kd];
  }
  var agora = new Date();
  var em = Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss');
  var carimbo = _carimbar_(textoAutoria, alterados, por, em, o.nome || '');
  var editadoEm = Utilities.formatDate(agora, 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
  mudar.editado_por = por;
  mudar.editado_em = editadoEm;
  mudar.autoria_campos = carimbo.json;
  if (header.indexOf('editado') !== -1) mudar.editado = 'Sim';
  _atualizarCamposLinha_(aba, linha, header, mudar);
  return { alterados: alterados, autoria_campos: carimbo.mapa, editado_em: editadoEm, anteriores: anteriores, em: em };
}

/**
 * 18.6.1 — nome que vai no carimbo: do profissional, o `nome_completo` do cadastro; do paciente,
 * o nome da anamnese (`ind_nome` da Controle) ou, sem ficha, o nome do cadastro. Sai do servidor,
 * pela conta do cracha — nunca do cliente. Falha de leitura nao impede a gravacao (carimbo sem nome).
 */
function _nomeDeQuemAltera_(por, sigla, profissionalId) {
  try {
    if (por === 'profissional') {
      var prof = buscarProfissional(profissionalId);
      return String((prof && prof.nome_completo) || '').trim();
    }
    var pac = buscarPaciente(sigla);
    return String((pac && (pac.ind_nome || pac.nome)) || '').trim();
  } catch (e) {
    console.error('carimbo sem nome: ' + String(e && e.message || e).slice(0, 120));
    return '';
  }
}

// ---------- 18.8.1: o nome do carimbo e o do cadastro NA HORA DE MOSTRAR ----------
// Regra do usuario (04/10): carimbo e assinatura seguem sempre o nome do cadastro; mudou o nome,
// mudam. O nome gravado em autoria_campos e em criado_por_nome continua sendo escrito, mas so
// vale como reserva: toda leitura que devolve carimbo troca-o pelo nome atual — "profissional"
// e o dono do paciente (cada paciente tem um so), "paciente" e o proprio. Nada e regravado.

/** Nomes atuais de quem pode ter carimbado os registros deste paciente: { profissional, paciente }. */
function _nomesDoCarimbo_(sigla, profissionalId) {
  return { profissional: _nomeDeQuemAltera_('profissional', sigla, profissionalId),
    paciente: _nomeDeQuemAltera_('paciente', sigla, profissionalId) };
}

/** autoria_campos (texto JSON da celula ou mapa) com o nome atual; devolve no mesmo formato em que veio. */
function _autoriaComNomeAtual_(autoria, nomes) {
  var texto = typeof autoria === 'string';
  if (texto && !autoria) return autoria;
  var mapa = texto ? _jsonOuVazio_(autoria) : autoria;
  if (!mapa || typeof mapa !== 'object') return autoria;
  var mudou = false;
  for (var col in mapa) {
    var c = mapa[col];
    if (!c || typeof c !== 'object') continue;
    var atual = nomes[c.por];
    if (atual && c.nome !== atual) { c.nome = atual; mudou = true; }
  }
  return texto ? (mudou ? JSON.stringify(mapa) : autoria) : mapa;
}

/** Aplica o nome atual aos carimbos de um registro lido (autoria_campos e criado_por_nome). Devolve o registro. */
function _carimboDoCadastro_(registro, nomes) {
  if (!registro) return registro;
  if (registro.autoria_campos) registro.autoria_campos = _autoriaComNomeAtual_(registro.autoria_campos, nomes);
  if (registro.criado_por === 'profissional' && nomes.profissional) registro.criado_por_nome = nomes.profissional;
  return registro;
}

function _carimbosDoCadastro_(registros, nomes) {
  for (var i = 0; registros && i < registros.length; i++) _carimboDoCadastro_(registros[i], nomes);
  return registros;
}

/** Edicao de um registro de automonitoramento (paciente ou profissional), por campo. */
function _editarRegistroAuto_(planilhaId, timestamp, campos, por, idEnvio, profissionalId, sigla) {
  var id = _idEnvioValido_(idEnvio);
  if (_edicaoJaFeita_(id)) return { ok: true, duplicado: true, mensagem: 'Registro atualizado com sucesso' };
  var linha = _encontrarLinhaAuto_(planilhaId, timestamp);
  if (!linha) return { ok: false, erro: 'Registro nao encontrado' };
  var r = _editarCampos_(linha.aba, linha.rowIndex, campos, por, { nome: _nomeDeQuemAltera_(por, sigla, profissionalId) });
  // quem salvou deixou de editar: o aviso de presenca sai junto
  _atualizarCamposLinha_(linha.aba, linha.rowIndex, linha.cabecalhos, { editando_quem: '', editando_desde: '' });
  if (r.alterados.length) _indicadoresAposGravar_(profissionalId, sigla, _abrirPlanilha_(planilhaId));
  _edicaoFeita_(id);
  return { ok: true, mensagem: 'Registro atualizado com sucesso', editado_em: r.editado_em,
    campos_alterados: r.alterados, autoria_campos: _autoriaComNomeAtual_(r.autoria_campos, _nomesDoCarimbo_(sigla, profissionalId)) };
}

/** Edicao da anamnese (linha 2) por campo. E-mail e telefone espelham o cadastro e ficam de fora. */
function _editarAnamnesePorCampos_(planilha, aba, campos, por, idEnvio, profissionalId, sigla, mensagem) {
  var id = _idEnvioValido_(idEnvio);
  if (_edicaoJaFeita_(id)) return { ok: true, duplicado: true, mensagem: mensagem };
  if (aba.getLastRow() < 2) return { ok: false, erro: 'Dados da anamnese ausentes' };
  var r = _editarCampos_(aba, 2, campos, por, { fora: ['email', 'telefone'], nome: _nomeDeQuemAltera_(por, sigla, profissionalId) });
  if (r.alterados.length) {
    _historicoDaAnamnese_(planilha, r.alterados, r.anteriores, por, r.em);
    registrarDataAnamnese(sigla, profissionalId);
    _indicadoresAposGravar_(profissionalId, sigla, planilha);
  }
  _edicaoFeita_(id);
  return { ok: true, mensagem: mensagem, editado_em: r.editado_em, campos_alterados: r.alterados,
    autoria_campos: _autoriaComNomeAtual_(r.autoria_campos, _nomesDoCarimbo_(sigla, profissionalId)) };
}

// 18.6 — historico da anamnese: aba `Anamnese_Historico` na planilha do paciente, criada no
// primeiro uso. Uma linha por campo efetivamente alterado, com o valor que estava na celula
// antes da gravacao, quem alterou (do cracha) e quando. So o servidor escreve aqui, dentro da
// trava da acao; nenhuma acao le esta aba (sem tela). Entra no backup por ser aba da planilha.
var ABA_ANAMNESE_HISTORICO = 'Anamnese_Historico';
var HEADERS_ANAMNESE_HISTORICO = ['campo', 'valor_anterior', 'por', 'em'];

function _historicoDaAnamnese_(planilha, alterados, anteriores, por, em) {
  var aba = planilha.getSheetByName(ABA_ANAMNESE_HISTORICO);
  if (!aba) aba = planilha.insertSheet(ABA_ANAMNESE_HISTORICO);
  var header = _garantirColunas_(aba, HEADERS_ANAMNESE_HISTORICO);
  var linhas = alterados.map(function (campo) {
    var antes = anteriores[campo];
    if (antes instanceof Date) { // celula retipada pelo Sheets: guarda o que a leitura mostra (data em aaaa-mm-dd)
      var lido = _valorDeLeitura_(campo, antes);
      antes = lido instanceof Date ? antes.toISOString().slice(0, 10) : lido;
    }
    var v = { campo: campo, valor_anterior: String(antes === undefined || antes === null ? '' : antes), por: por, em: em };
    return header.map(function (col) {
      if (col === 'em') return "'" + em; // texto literal, igual ao `em` de autoria_campos (o Sheets retiparia para data — licao 105)
      return v[col] !== undefined ? _celulaTexto_(col, v[col]) : '';
    });
  });
  aba.getRange(aba.getLastRow() + 1, 1, linhas.length, header.length).setValues(linhas);
}

/** Profissional do cracha + paciente dele: { ok, profissionalId, planilha } ou a recusa. */
function _pacienteDoProfissional_(s, siglaPaciente) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  var profId = auth.profissional.profissional_id;
  if (!siglaPaciente) return { ok: false, erro: 'Sigla do paciente e obrigatoria' };
  var dono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!dono) return { ok: false, erro: 'Paciente nao encontrado' };
  if (dono !== profId) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var planilha = _planilhaDoPaciente_(siglaPaciente);
  if (!planilha) return { ok: false, erro: 'Planilha do paciente nao encontrada' };
  return { ok: true, profissionalId: profId, planilha: planilha };
}

/**
 * 17.1.2: o profissional libera (liberar = true) ou retira (false) um instrumento 'so do profissional'
 * para um paciente seu. A lista fica em 'escalas_liberadas' na linha do paciente na Controle.
 * Saida: { ok: true, escalas_liberadas: [...] }.
 */
function profLiberarEscala(s, siglaPaciente, instrumento, liberar) {
  var alvo = _pacienteDoProfissional_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var instr = String(instrumento || '').trim().toLowerCase();
  if (INSTRUMENTOS_SO_PROFISSIONAL.indexOf(instr) === -1) return { ok: false, erro: 'Instrumento desconhecido' };
  var lista = _escalasLiberadasDoPaciente_(siglaPaciente).filter(function (x) { return x !== instr; });
  if (liberar === true || liberar === 'true' || liberar === 'SIM') lista.push(instr);
  var controle = abrirControleDoProfissional(alvo.profissionalId);
  if (!controle || !_atualizarLinhaPorChave_(controle.getSheetByName(ABA_PACIENTES), 'sigla', siglaPaciente, { escalas_liberadas: lista.join(',') })) {
    return { ok: false, erro: 'Paciente nao encontrado na Controle' };
  }
  return { ok: true, escalas_liberadas: lista };
}

/** O que o servidor grava na linha criada pelo profissional. */
function _autoriaDeCriacao_(profissionalId) {
  return { criado_por: 'profissional', editado_por: 'profissional',
    criado_por_nome: _nomeDeQuemAltera_('profissional', '', profissionalId), // 18.6.2
    editado_em: Utilities.formatDate(new Date(), 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss") };
}

/**
 * O profissional cria um registro de automonitoramento em nome do paciente: o mesmo
 * payload do paciente (id_envio obrigatorio), gravado com criado_por = profissional.
 * O rascunho do paciente nao e tocado.
 */
function profCriarAutomonitoramento(s, siglaPaciente, dados) {
  var alvo = _pacienteDoProfissional_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  dados = _dadosDoCliente_(dados);
  if (!dados.id_envio) return { ok: false, erro: 'Parametros incompletos' };
  var aba = alvo.planilha.getSheetByName(ABA_AUTOMONITORAMENTO);
  if (!aba) return { ok: false, erro: 'Registro nao encontrado' };
  var repetido = _linhaDoEnvio_(aba, dados.id_envio);
  if (repetido) return _respostaDuplicado_(alvo.planilha, ABA_AUTOMONITORAMENTO, repetido, 'Registro salvo com sucesso');
  _garantirColunasAutomonitoramento_(aba);
  _garantirColunas_(aba, ['criado_por', 'autoria_campos', 'criado_por_nome']);
  aba.appendRow(montarLinha(aba, dados, _autoriaDeCriacao_(alvo.profissionalId)));
  _indicadoresAposGravar_(alvo.profissionalId, siglaPaciente, alvo.planilha);
  if (_registroCompleto_(dados)) _lembretesCumprir_(alvo.profissionalId, siglaPaciente, 'auto'); // 19.2.1
  return { ok: true, mensagem: 'Registro salvo com sucesso' };
}

// Regras de calculo de cada escala, geradas do catalogo do frontend (ESC_ESCALAS) e conferidas
// contra ele em Node (mesmo escore, faixa e alerta para qualquer resposta): n = itens;
// max = maior valor da resposta; rev = itens invertidos; crit = [item, limiar, chave do alerta];
// sub = itens de cada subescala; faixas = [min, max, rotulo]; func = opcoes do item funcional.
// 17.1: naoPontua = itens fora do total (BSS 20 e 21); cond = lista de blocos condicionais (BSS: os itens
// de 'itens' valem 0 quando nenhum item de 'se' chega a 1). Referencias no catalogo do frontend (ESC_ESCALAS).
// 17.2 (URICA): min = menor valor da resposta (default 0); multi = grava escore_<sub> para cada chave de 'sub',
// na ordem declarada, vezes multSub (DASS-21: 2, de 21 para 42 itens; default 1); siglaSub = rotulo curto de
// cada subescala no resumo gravado em 'faixa'; faixasSub = faixas por subescala (opcional - a URICA nao tem);
// composto = { chave, sigla, mais, menos, casas }: escore derivado das MEDIAS das subescalas
// (prontidao = C + A + M - PC, DiClemente & Hughes, 1990), gravado em escore_<chave>.
var ESCALAS_CALCULO = {
  'PHQ-9':{n:9,max:3,crit:[[9,1,'PHQ9_item9']],faixas:[[20,27,'Depressão grave'],[15,19,'Depressão moderadamente grave'],[10,14,'Depressão moderada'],[5,9,'Depressão leve'],[0,4,'Sintomas mínimos ou ausentes']],func:4},
  'GAD-7':{n:7,max:3,faixas:[[15,21,'Ansiedade grave'],[10,14,'Ansiedade moderada'],[5,9,'Ansiedade leve'],[0,4,'Ansiedade mínima']],func:4},
  'PSS-10':{n:10,max:4,rev:[4,5,7,8],faixas:[[27,40,'Estresse alto'],[14,26,'Estresse moderado'],[0,13,'Estresse baixo']]},
  'DASS-21':{n:21,max:3,crit:[[21,2,'DASS21_item21']],sub:{depressao:[3,5,10,13,16,17,21],ansiedade:[2,4,7,9,15,19,20],estresse:[1,6,8,11,12,14,18]},multi:true,multSub:2,siglaSub:{depressao:'Dep',ansiedade:'Ans',estresse:'Est'},faixasSub:{depressao:[[28,99,'Extremamente severo'],[21,27,'Severo'],[14,20,'Moderado'],[10,13,'Leve'],[0,9,'Normal']],ansiedade:[[20,99,'Extremamente severo'],[15,19,'Severo'],[10,14,'Moderado'],[8,9,'Leve'],[0,7,'Normal']],estresse:[[34,99,'Extremamente severo'],[26,33,'Severo'],[19,25,'Moderado'],[15,18,'Leve'],[0,14,'Normal']]}},
  'SRQ-20':{n:20,max:1,crit:[[17,1,'SRQ20_item17']],faixas:[[7,20,'Suspeita de transtorno mental comum'],[0,6,'Baixa probabilidade de TMC']]},
  'BDI-II':{n:21,max:3,crit:[[9,1,'BDI2_item9']],faixas:[[29,63,'Grave'],[20,28,'Moderado'],[14,19,'Leve'],[0,13,'Mínimo']],letra:[16,18]},
  'BAI':{n:21,max:3,faixas:[[31,63,'Grave'],[20,30,'Moderado'],[11,19,'Leve'],[0,10,'Mínimo']]},
  'BHS':{n:20,max:1,rev:[1,3,5,6,8,10,13,15,19],faixas:[[14,20,'Grave'],[9,13,'Moderado'],[5,8,'Leve'],[0,4,'Mínimo']]},
  'BSS':{n:21,max:2,crit:[[4,1,'BSS_item4'],[5,1,'BSS_item5']],naoPontua:[20,21],cond:[{itens:[6,7,8,9,10,11,12,13,14,15,16,17,18,19],se:[4,5]},{itens:[21],se:[20]}]},
  'URICA-A':{n:24,min:1,max:5,sub:{precontemplacao:[1,5,7,16,19,22],contemplacao:[3,6,9,13,14,17],acao:[2,4,8,11,18,23],manutencao:[10,12,15,20,21,24]},multi:true,siglaSub:{precontemplacao:'PC',contemplacao:'C',acao:'A',manutencao:'M'},composto:{chave:'prontidao',sigla:'Prontidão',mais:['contemplacao','acao','manutencao'],menos:['precontemplacao'],casas:1}},
  'URICA-D':{n:24,min:1,max:5,sub:{precontemplacao:[1,5,7,16,19,22],contemplacao:[3,6,9,13,14,17],acao:[2,4,8,11,18,23],manutencao:[10,12,15,20,21,24]},multi:true,siglaSub:{precontemplacao:'PC',contemplacao:'C',acao:'A',manutencao:'M'},composto:{chave:'prontidao',sigla:'Prontidão',mais:['contemplacao','acao','manutencao'],menos:['precontemplacao'],casas:1}},
  'URICA-T':{n:24,min:1,max:5,sub:{precontemplacao:[1,5,7,16,19,22],contemplacao:[3,6,9,13,14,17],acao:[2,4,8,11,18,23],manutencao:[10,12,15,20,21,24]},multi:true,siglaSub:{precontemplacao:'PC',contemplacao:'C',acao:'A',manutencao:'M'},composto:{chave:'prontidao',sigla:'Prontidão',mais:['contemplacao','acao','manutencao'],menos:['precontemplacao'],casas:1}},
  'URICA-HA':{n:24,min:1,max:5,sub:{precontemplacao:[1,5,7,16,19,22],contemplacao:[3,6,9,13,14,17],acao:[2,4,8,11,18,23],manutencao:[10,12,15,20,21,24]},multi:true,siglaSub:{precontemplacao:'PC',contemplacao:'C',acao:'A',manutencao:'M'},composto:{chave:'prontidao',sigla:'Prontidão',mais:['contemplacao','acao','manutencao'],menos:['precontemplacao'],casas:1}},
  // 17.3 - lote A da HumanTrack (escore unico). Faixas so onde ha fonte: PCL-5 >= 36 (Pereira-Lima et al., 2019);
  // PSWQ 45 e 62 (Behar et al., 2003); SWLS (Diener, 2006; Pavot & Diener, 2008). EAR, AAQ-II, MAAS e WBSI sem corte validado.
  'PCL-5':{n:20,max:4,faixas:[[36,80,'Sugestivo de TEPT'],[0,35,'Abaixo do ponto de corte']]},
  'PSWQ':{n:16,min:1,max:5,rev:[1,3,8,10,11],faixas:[[62,80,'Preocupação muito elevada'],[45,61,'Preocupação elevada'],[16,44,'Abaixo do corte clínico']]},
  'EAR':{n:10,min:1,max:4,rev:[3,5,8,9,10]},
  'AAQ-II':{n:7,min:1,max:7},
  'SWLS':{n:5,min:1,max:7,faixas:[[30,35,'Satisfação muito alta'],[25,29,'Satisfação alta'],[20,24,'Satisfação média'],[15,19,'Um pouco abaixo da média'],[10,14,'Insatisfeito'],[5,9,'Extremamente insatisfeito']]},
  'MAAS':{n:15,min:1,max:6},
  'WBSI':{n:15,min:1,max:5},
  // 17.5 - lote B da HumanTrack. PANAS: 19 itens da versao brasileira (Carvalho et al., 2013), somas por subescala
  // (AP 9-45, AN 10-50); SPIN: corte 19 (Connor et al., 2000); OCI-R: 6 subescalas x 3 itens e corte 21 no total
  // (Foa et al., 2002); ASRS-18: somas por dominio (0-36; Mattos et al., 2006; corte clinico 21 no maior dominio apenas na ficha do profissional, Leite, 2011); SCS: itens negativos invertidos, media
  // por subescala (subMedia: casas) e total = media das seis medias (composto com dividir: 6) (Neff, 2003).
  'PANAS':{n:19,min:1,max:5,sub:{afeto_positivo:[1,2,3,4,5,6,7,8,9],afeto_negativo:[10,11,12,13,14,15,16,17,18,19]},multi:true,siglaSub:{afeto_positivo:'AP',afeto_negativo:'AN'}},
  'SPIN':{n:17,max:4,faixas:[[19,68,'Sugestivo de ansiedade social'],[0,18,'Abaixo do ponto de corte']]},
  'OCI-R':{n:18,max:4,sub:{verificacao:[2,8,14],lavagem:[5,11,17],ordenacao:[3,9,15],acumulacao:[1,7,13],obsessoes:[6,12,18],neutralizacao:[4,10,16]},multi:true,siglaSub:{verificacao:'Ver',lavagem:'Lav',ordenacao:'Ord',acumulacao:'Acu',obsessoes:'Obs',neutralizacao:'Neu'},faixas:[[21,72,'Sugestivo de TOC'],[0,20,'Abaixo do ponto de corte']]},
  'ASRS-18':{n:18,max:4,sub:{desatencao:[1,2,3,4,5,6,7,8,9],hiperatividade:[10,11,12,13,14,15,16,17,18]},multi:true,siglaSub:{desatencao:'Des',hiperatividade:'Hip'}},
  'SCS':{n:26,min:1,max:5,rev:[1,2,4,6,8,11,13,16,18,20,21,24,25],sub:{bondade:[5,12,19,23,26],autocritica:[1,8,11,16,21],humanidade:[3,7,10,15],isolamento:[4,13,18,25],mindfulness:[9,14,17,22],sobreidentificacao:[2,6,20,24]},multi:true,subMedia:2,siglaSub:{bondade:'Bon',autocritica:'Auc',humanidade:'Hum',isolamento:'Iso',mindfulness:'Min',sobreidentificacao:'Sob'},composto:{chave:'autocompaixao',sigla:'Total',mais:['bondade','autocritica','humanidade','isolamento','mindfulness','sobreidentificacao'],menos:[],dividir:6,casas:2}},
  // 17.6 - lote E (dependencias). AUDIT: soma 0-40, zonas da OMS (Babor et al., 2001; corte brasileiro 7/8, Lima et al., 2005);
  // itens 9 e 10 valem 0, 2 ou 4 (opcoes por item). FTND: soma 0-10, niveis da chave de correcao de Fagerstrom (Wilcox et al.,
  // 2014; versao brasileira Meneses-Gaya et al., 2009); dois fatores: tabagismo matinal (3, 5) e padrao (1, 2, 4, 6). G-SAS: soma
  // 0-48, faixas de Kim et al. (2009). EAAD e ESTUD: media por subescala (subMedia) e media geral dos 24 itens (composto.mediaItens);
  // sem corte (Freire, 2009). Lote E e por liberacao do profissional, como todas.
  'AUDIT':{n:10,max:4,faixas:[[20,40,'Provável dependência'],[16,19,'Uso nocivo'],[8,15,'Uso de risco'],[0,7,'Uso de baixo risco']]},
  'FTND':{n:6,max:3,sub:{matinal:[3,5],padrao:[1,2,4,6]},multi:true,siglaSub:{matinal:'Mat',padrao:'Pad'},faixas:[[8,10,'Dependência muito elevada'],[6,7,'Dependência elevada'],[5,5,'Dependência média'],[3,4,'Dependência baixa'],[0,2,'Dependência muito baixa']]},
  'G-SAS':{n:12,max:4,faixas:[[41,48,'Extremo'],[31,40,'Severo'],[21,30,'Moderado'],[8,20,'Leve'],[0,7,'Abaixo da faixa leve']]},
  'EAAD':{n:24,min:1,max:5,sub:{emocoes_negativas:[3,6,14,16,18,23,24],social_positivo:[4,8,15,17,20,21,22],preocupacoes:[2,5,9,12,13],abstinencia_impulsos:[1,7,10,11,19]},multi:true,subMedia:2,siglaSub:{emocoes_negativas:'Emo',social_positivo:'Soc',preocupacoes:'Pre',abstinencia_impulsos:'Abs'},composto:{chave:'media_geral',sigla:'Média',mais:[],menos:[],mediaItens:true,casas:2}},
  'ESTUD':{n:24,min:1,max:5,sub:{emocoes_negativas:[3,6,14,16,18,23,24],social_positivo:[4,8,15,17,20,21,22],preocupacoes:[2,5,9,12,13],abstinencia_impulsos:[1,7,10,11,19]},multi:true,subMedia:2,siglaSub:{emocoes_negativas:'Emo',social_positivo:'Soc',preocupacoes:'Pre',abstinencia_impulsos:'Abs'},composto:{chave:'media_geral',sigla:'Média',mais:[],menos:[],mediaItens:true,casas:2}},
  // 17.7 - lote F. DUDIT: soma 0-44, opcoes por item (10 e 11 valem 0/2/4); cortes do manual (Berman et al., 2005) como
  // publicados: 6 = triagem positiva, 25 = provavel dependencia (Pape et al., 2022). SAST: soma 0-25, corte brasileiro 6
  // (Silveira et al., 2000: sens. 0,83, esp. 0,75). EPM: 20 itens 1-5, dois fatores por soma (cognitivos, comportamentais) e
  // total dos 20 (composto.somaItens); sem corte. PIUQ-SF-9: soma 9-45, sem corte (Spritzer et al., 2021). SAS-LV: soma 33-198,
  // sem corte (Kwon et al., 2013; Andrade et al., 2020). Lote F e por liberacao do profissional, como todas.
  'DUDIT':{n:11,max:4,faixas:[[25,44,'Provável dependência'],[6,24,'Provável problema com drogas'],[0,5,'Abaixo do ponto de corte']]},
  'SAST':{n:25,max:1,faixas:[[6,25,'Triagem positiva'],[0,5,'Abaixo do ponto de corte']]},
  'EPM':{n:20,min:1,max:5,sub:{cognitivos:[3,4,5,7,8,9,12,14,15,20],comportamentais:[1,2,6,10,11,13,16,17,18,19]},multi:true,siglaSub:{cognitivos:'Cog',comportamentais:'Com'},composto:{chave:'total_processos',sigla:'Total',mais:[],menos:[],somaItens:true,casas:0}},
  'PIUQ-SF-9':{n:9,min:1,max:5},
  'SAS-LV':{n:33,min:1,max:6,sub:{perturbacao:[3,4,5],antecipacao:[6,7,8,9],abstinencia:[10,11,12,13,14,15,17,18],ciberespaco:[20,21,22,23,26],uso_excessivo:[1,2,16,19,24,25,27,28,29,30,31,32,33]},multi:true,subMedia:2,siglaSub:{perturbacao:'Per',antecipacao:'Ant',abstinencia:'Abs',ciberespaco:'Cib',uso_excessivo:'Uso'},composto:{chave:'total_sas',sigla:'Total',mais:[],menos:[],somaItens:true,casas:0}}, // 17.7 (fechamento): cinco fatores da versao brasileira (Andrade et al., 2020, Tabela 3; item 18 em abstinencia) + total pela soma
  // 17.8 - lote C (fontes com pagina em docs/escalas/fontes.json). CFQ-7: soma 7-49, sem corte (Gillanders et al., 2014;
  // Peixoto et al., 2019). DERS: 36 itens 1-5, 11 invertidos, seis fatores e total por SOMA como no estudo brasileiro
  // (Cancian et al., 2019, Tabela 6); sem corte. PTCI: 33 itens 1-7 (os 33 pontuados do original de 36), tres fatores por
  // MEDIA e total = soma das tres medias (Foa et al., 1999, Apendice B); sem corte. CORE-OM: 34 itens 0-4, 8 positivos
  // invertidos (formulario do CORE System Trust; Evans et al., 2002, Tabela 9), quatro dominios por media, escore clinico =
  // media geral x 10 (composto.multiplicar); itens de risco 9, 16, 24 e 34 disparam o alerta; sem corte brasileiro
  // (Santana et al., 2015). BIS-11: 30 itens 1-4, 11 invertidos (Malloy-Diniz et al., 2010), dois fatores brasileiros por
  // soma (Vasconcelos et al., 2015, Tabela 1; itens 15 e 29 so no total) e faixas por percentil da tabela corrigida de
  // normas (Malloy-Diniz et al., 2015; corrigendum 2019): P5 = 47, P25 = 55, P75 = 68, P95 = 80.
  'CFQ-7':{n:7,min:1,max:7},
  'DERS':{n:36,min:1,max:5,rev:[1,2,6,7,8,10,17,20,22,24,34],sub:{nao_aceitacao:[11,12,21,23,25,29],objetivos:[13,18,20,26,33],impulsos:[3,14,19,24,27,32],consciencia:[2,6,8,10,17,34],estrategias:[15,16,22,28,30,31,35,36],clareza:[1,4,5,7,9]},multi:true,siglaSub:{nao_aceitacao:'NAc',objetivos:'Obj',impulsos:'Imp',consciencia:'Con',estrategias:'Est',clareza:'Cla'},composto:{chave:'total_ders',sigla:'Total',mais:[],menos:[],somaItens:true,casas:0}},
  'PTCI':{n:33,min:1,max:7,sub:{self:[2,3,4,5,6,9,12,13,15,16,19,20,23,24,25,27,28,29,31,32,33],mundo:[7,8,10,11,17,22,26],autoculpa:[1,14,18,21,30]},multi:true,subMedia:2,siglaSub:{self:'Self',mundo:'Mun',autoculpa:'Cul'},composto:{chave:'total_ptci',sigla:'Total',mais:['self','mundo','autoculpa'],menos:[],casas:2}},
  'CORE-OM':{n:34,max:4,rev:[3,4,7,12,19,21,31,32],crit:[[9,1,'COREOM_item9'],[16,1,'COREOM_item16'],[24,1,'COREOM_item24'],[34,1,'COREOM_item34']],sub:{bem_estar:[4,14,17,31],problemas:[2,5,8,11,13,15,18,20,23,27,28,30],funcionamento:[1,3,7,10,12,19,21,25,26,29,32,33],risco:[6,9,16,22,24,34]},multi:true,subMedia:2,siglaSub:{bem_estar:'Bem',problemas:'Pro',funcionamento:'Fun',risco:'Ris'},composto:{chave:'clinico',sigla:'Clínico',mais:[],menos:[],mediaItens:true,multiplicar:10,casas:1}},
  'BIS-11':{n:30,min:1,max:4,rev:[1,7,8,9,10,12,13,15,20,29,30],sub:{controle_inibitorio:[2,3,5,6,8,9,11,14,16,17,18,19,20,21,22,23,24,25,26,28],nao_planejamento:[1,4,7,10,12,13,27,30]},multi:true,siglaSub:{controle_inibitorio:'CI',nao_planejamento:'NP'},faixas:[[80,120,'Acima do percentil 95'],[68,79,'Percentil 75 a 94'],[55,67,'Percentil 25 a 74'],[47,54,'Percentil 5 a 24'],[30,46,'Abaixo do percentil 5']]}
};

/**
 * Escore, faixa e alerta de uma escala a partir das respostas (as mesmas contas do cliente,
 * escCalcularEscoreEAlerta). 'lerColuna(coluna)' devolve o valor de item_NN. Todos os itens
 * precisam estar respondidos e dentro da faixa. Saida: { ok, campos } ou { ok: false, erro }.
 */
function _escoresDaEscala_(instrumento, lerColuna) {
  var codigo = String(instrumento || '').trim();
  var t = ESCALAS_CALCULO[codigo];
  if (!t) return { ok: false, erro: 'Escala não encontrada: ' + codigo };
  var total = 0, somas = {}, flag = 'NAO', alertaItem = '', alertaValor = '';
  // 17.1 (BSS): bloco condicional fechado quando nenhum item de 'se' chega a 1 - os itens do bloco valem 0.
  var fechados = [];
  (t.cond || []).forEach(function (c) {
    var aberto = false;
    for (var s = 0; s < c.se.length; s++) {
      var vs = parseInt(String(lerColuna('item_' + (c.se[s] < 10 ? '0' : '') + c.se[s]) || ''), 10);
      if (!isNaN(vs) && vs >= 1) aberto = true;
    }
    if (!aberto) fechados = fechados.concat(c.itens);
  });
  for (var id = 1; id <= t.n; id++) {
    var bruto;
    if (fechados.indexOf(id) !== -1) {
      bruto = 0;
    } else {
      var cru = lerColuna('item_' + (id < 10 ? '0' : '') + id);
      bruto = parseInt(String(cru === undefined || cru === null ? '' : cru), 10);
      if (isNaN(bruto) || bruto < (t.min || 0) || bruto > t.max) return { ok: false, erro: 'Responda todas as questões' }; // 17.2: min
    }
    var v = (t.rev && t.rev.indexOf(id) !== -1) ? ((t.min || 0) + t.max - bruto) : bruto;
    if (!t.naoPontua || t.naoPontua.indexOf(id) === -1) total += v; // 17.1: BSS 20 e 21 fora do total
    if (t.sub) {
      for (var sub in t.sub) if (t.sub[sub].indexOf(id) !== -1) somas[sub] = (somas[sub] || 0) + v;
    }
    for (var c = 0; t.crit && c < t.crit.length; c++) {
      if (t.crit[c][0] === id && bruto >= t.crit[c][1]) { flag = 'SIM'; alertaItem = t.crit[c][2]; alertaValor = String(bruto); }
    }
  }
  var achar = function (faixas, escore, padrao) {
    for (var i = 0; i < faixas.length; i++) if (escore >= faixas[i][0] && escore <= faixas[i][1]) return faixas[i][2];
    return faixas[padrao === 'ultima' ? faixas.length - 1 : 0][2];
  };
  var campos = { escore_total: total, escore_depressao: '', escore_ansiedade: '', escore_estresse: '', faixa: '',
    alerta_risco_flag: flag, alerta_risco_item: alertaItem, alerta_risco_valor: alertaValor };
  if (t.multi) {
    // 17.2: generico - uma parte do resumo por subescala, na ordem de 'sub'; faixa quando houver, senao o escore.
    var partes = [];
    if (t.faixas) partes.push('Total:' + achar(t.faixas, total, 'primeira')); // 17.5: OCI-R tem corte no total alem das subescalas
    Object.keys(t.sub).forEach(function (sub) {
      // 17.5: subMedia = casas decimais da MEDIA dos itens da subescala (SCS); senao a soma vezes multSub (DASS-21: x2)
      var escore = t.subMedia ? Math.round((somas[sub] || 0) / t.sub[sub].length * Math.pow(10, t.subMedia)) / Math.pow(10, t.subMedia)
                              : (somas[sub] || 0) * (t.multSub || 1);
      campos['escore_' + sub] = escore;
      var rotulo = (t.faixasSub && t.faixasSub[sub]) ? achar(t.faixasSub[sub], escore, 'ultima') : String(escore).replace('.', ',');
      partes.push((t.siglaSub && t.siglaSub[sub] ? t.siglaSub[sub] : sub) + ':' + rotulo);
    });
    if (t.composto) {
      // Escore composto pelas MEDIAS das subescalas (URICA: prontidao = C + A + M - PC); mesma ordem de contas no cliente.
      var comp = 0;
      t.composto.mais.forEach(function (k) { comp += (somas[k] || 0) / t.sub[k].length; });
      t.composto.menos.forEach(function (k) { comp -= (somas[k] || 0) / t.sub[k].length; });
      if (t.composto.mediaItens) comp = total / t.n; // 17.6: EAAD/ESTUD = media dos itens (escala global da folha)
      if (t.composto.somaItens) comp = total; // 17.7: EPM = soma dos 20 itens (20-100)
      if (t.composto.multiplicar) comp = comp * t.composto.multiplicar; // 17.8: CORE-OM = media geral x 10 (escore clinico)
      if (t.composto.dividir) comp = comp / t.composto.dividir; // 17.5: SCS = media das seis medias
      var fator = Math.pow(10, t.composto.casas || 0);
      comp = Math.round(comp * fator) / fator;
      campos['escore_' + t.composto.chave] = comp;
      partes.push(t.composto.sigla + ': ' + String(comp).replace('.', ','));
    }
    campos.faixa = partes.join(' | ');
  } else if (t.faixas) {
    campos.faixa = achar(t.faixas, total, 'primeira');
  }
  return { ok: true, campos: campos };
}

/**
 * O profissional aplica uma escala em nome do paciente: o payload do paciente (id_envio
 * obrigatorio); escore, faixa e alerta sao RECALCULADOS aqui, o que vier do cliente nessas
 * colunas e descartado.
 */
function profCriarEscala(s, siglaPaciente, dados) {
  var alvo = _pacienteDoProfissional_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  dados = _dadosDoCliente_(dados);
  if (!dados.id_envio) return { ok: false, erro: 'Parametros incompletos' };
  var aba = alvo.planilha.getSheetByName(ABA_ESCALAS);
  if (!aba) return { ok: false, erro: 'Aba "Escalas" nao encontrada na planilha individual.' };
  var repetido = _linhaDoEnvio_(aba, dados.id_envio);
  if (repetido) return _respostaDuplicado_(alvo.planilha, ABA_ESCALAS, repetido, 'Escala salva com sucesso');
  var calc = _escoresDaEscala_(dados.instrumento, function (col) { return dados[col]; });
  if (!calc.ok) return calc;
  for (var k in calc.campos) dados[k] = calc.campos[k];
  _garantirColunas_(aba, HEADERS_ESCALAS);
  aba.appendRow(montarLinha(aba, dados, _autoriaDeCriacao_(alvo.profissionalId)));
  _indicadoresAposGravar_(alvo.profissionalId, siglaPaciente, alvo.planilha);
  _lembretesCumprir_(alvo.profissionalId, siglaPaciente, 'escala', dados.instrumento); // 19.2.1
  // 17.3.1: a escala que o profissional aplicou fica aberta no menu do paciente
  var liberadas = _abrirEscalaParaPaciente_(alvo.profissionalId, siglaPaciente, dados.instrumento);
  return { ok: true, mensagem: 'Escala salva com sucesso', escalas_liberadas: liberadas };
}

/** Linha (numero da planilha) da escala com este timestamp, ou 0. Le so a coluna. */
function _encontrarLinhaEscala_(aba, timestamp) {
  if (!aba || aba.getLastRow() < 2) return 0;
  var header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var idx = header.indexOf('timestamp');
  if (idx === -1) return 0;
  var coluna = aba.getRange(2, idx + 1, aba.getLastRow() - 1, 1).getValues();
  var alvo = String(timestamp).trim();
  for (var i = 0; i < coluna.length; i++) if (_tsNormalizar_(coluna[i][0]) === alvo) return i + 2;
  return 0;
}

/**
 * O profissional edita as respostas de uma escala ja aplicada: so os itens alterados sao
 * gravados (com carimbo) e escore, faixa e alerta sao recalculados pelo servidor a partir
 * da linha resultante. Devolve o registro como ficou.
 */
function profEditarEscala(s, siglaPaciente, timestamp, campos, idEnvio) {
  if (!siglaPaciente || !timestamp || !campos || typeof campos !== 'object') return { ok: false, erro: 'Parametros incompletos' };
  var alvo = _pacienteDoProfissional_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var id = _idEnvioValido_(idEnvio);
  if (_edicaoJaFeita_(id)) return { ok: true, duplicado: true, mensagem: 'Escala salva com sucesso' };
  var aba = alvo.planilha.getSheetByName(ABA_ESCALAS);
  var linha = _encontrarLinhaEscala_(aba, timestamp);
  if (!linha) return { ok: false, erro: 'Registro nao encontrado' };
  var cab = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var instrumento = String(aba.getRange(linha, cab.indexOf('instrumento') + 1).getValue() || '').trim();
  var t = ESCALAS_CALCULO[instrumento];
  if (!t) return { ok: false, erro: 'Escala não encontrada: ' + instrumento };
  var r = _editarCampos_(aba, linha, campos, 'profissional', {
    nome: _nomeDeQuemAltera_('profissional', siglaPaciente, alvo.profissionalId),
    so: function (k) {
      if (/^item_\d{2}$/.test(k)) return parseInt(k.slice(5), 10) >= 1 && parseInt(k.slice(5), 10) <= t.n;
      return k === 'item_funcional' || k === 'item_funcional_texto' || k === 'observacoes';
    },
    derivados: function (header, atual, mudar) {
      var calc = _escoresDaEscala_(instrumento, function (col) {
        return mudar[col] !== undefined ? mudar[col] : atual[header.indexOf(col)];
      });
      return calc.ok ? calc.campos : { __erro: calc.erro };
    }
  });
  if (r.erro) return { ok: false, erro: r.erro };
  if (r.alterados.length) _indicadoresAposGravar_(alvo.profissionalId, siglaPaciente, alvo.planilha);
  _edicaoFeita_(id);
  var header = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var valores = aba.getRange(linha, 1, 1, header.length).getValues()[0];
  var registro = {};
  for (var i = 0; i < header.length; i++) registro[header[i]] = _valorDeLeitura_(header[i], valores[i]);
  var nomesEscala = _nomesDoCarimbo_(siglaPaciente, alvo.profissionalId); // 18.8.1
  return { ok: true, mensagem: 'Escala salva com sucesso', editado_em: r.editado_em,
    campos_alterados: r.alterados, autoria_campos: _autoriaComNomeAtual_(r.autoria_campos, nomesEscala),
    registro: _carimboDoCadastro_(registro, nomesEscala) };
}


// ============================================================
// PACOTE 13.5 — DESATIVAR / REATIVAR / EXCLUIR PACIENTE
// ============================================================

/**
 * Desativa um paciente.
 * Marca ativo = Nao na Controle e move planilha para Pacientes_Desativados/.
 */
function profDesativarPaciente(s, siglaPaciente) {
  var authResult = _authProfissional_(s);
  if (!authResult.ok) return authResult;
  var profissionalId = authResult.profissional.profissional_id;

  if (!siglaPaciente) return { ok: false, erro: 'Sigla do paciente obrigatoria' };

  var profIdDono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!profIdDono) return { ok: false, erro: 'Paciente nao encontrado' };
  if (profIdDono !== profissionalId) return { ok: false, erro: 'Este paciente nao pertence a voce' };

  var paciente = buscarPaciente(siglaPaciente);
  if (!paciente) return { ok: false, erro: 'Dados do paciente nao encontrados' };
  if (!_estaAtivo_(paciente.ativo)) {
    return { ok: false, erro: 'Paciente ja esta desativado' };
  }

  var planilhaId = extrairIdDaUrl(String(paciente.link_planilha_individual || ''));
  if (!planilhaId) return { ok: false, erro: 'Link da planilha invalido' };

  var prof = buscarProfissional(profissionalId);
  if (!prof || !prof.pasta_drive_id) return { ok: false, erro: 'Pasta do profissional nao encontrada' };

  try {
    var pastaProf = DriveApp.getFolderById(prof.pasta_drive_id);

    // Encontrar ou criar Pacientes_Desativados/
    var pastaDesativados;
    var iterDesativ = pastaProf.getFoldersByName('Pacientes_Desativados');
    if (iterDesativ.hasNext()) {
      pastaDesativados = iterDesativ.next();
    } else {
      pastaDesativados = pastaProf.createFolder('Pacientes_Desativados');
    }

    // Mover planilha
    DriveApp.getFileById(planilhaId).moveTo(pastaDesativados);

    // Marcar ativo = Nao na Controle
    _alterarStatusPacienteControle_(profissionalId, siglaPaciente, 'Nao');
    _invalidarLinks_('paciente', siglaPaciente);

    return { ok: true, mensagem: 'Paciente desativado com sucesso' };
  } catch (e) {
    return { ok: false, erro: 'Erro ao desativar paciente: ' + String(e) };
  }
}

/**
 * Reativa um paciente.
 * Marca ativo = Sim na Controle e move planilha de volta para Pacientes/.
 */
function profReativarPaciente(s, siglaPaciente) {
  var authResult = _authProfissional_(s);
  if (!authResult.ok) return authResult;
  var profissionalId = authResult.profissional.profissional_id;

  if (!siglaPaciente) return { ok: false, erro: 'Sigla do paciente obrigatoria' };

  var profIdDono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!profIdDono) return { ok: false, erro: 'Paciente nao encontrado' };
  if (profIdDono !== profissionalId) return { ok: false, erro: 'Este paciente nao pertence a voce' };

  var paciente = buscarPaciente(siglaPaciente);
  if (!paciente) return { ok: false, erro: 'Dados do paciente nao encontrados' };
  if (_estaAtivo_(paciente.ativo)) {
    return { ok: false, erro: 'Paciente ja esta ativo' };
  }

  var planilhaId = extrairIdDaUrl(String(paciente.link_planilha_individual || ''));
  if (!planilhaId) return { ok: false, erro: 'Link da planilha invalido' };

  var prof = buscarProfissional(profissionalId);
  if (!prof || !prof.pasta_drive_id) return { ok: false, erro: 'Pasta do profissional nao encontrada' };

  try {
    var pastaProf = DriveApp.getFolderById(prof.pasta_drive_id);

    // Localizar pasta Pacientes/
    var iterPac = pastaProf.getFoldersByName('Pacientes');
    if (!iterPac.hasNext()) return { ok: false, erro: 'Pasta Pacientes nao encontrada' };
    var pastaPacientes = iterPac.next();

    // Mover planilha de volta
    DriveApp.getFileById(planilhaId).moveTo(pastaPacientes);

    // Marcar ativo = Sim na Controle
    _alterarStatusPacienteControle_(profissionalId, siglaPaciente, 'Sim');

    return { ok: true, mensagem: 'Paciente reativado com sucesso' };
  } catch (e) {
    return { ok: false, erro: 'Erro ao reativar paciente: ' + String(e) };
  }
}

/**
 * Exclui permanentemente um paciente DESATIVADO.
 * Confirmacao dupla: confirmacaoSigla deve ser igual a siglaPaciente.
 * Move planilha para lixeira, remove da Controle e do Indice_Siglas.
 */
function profExcluirPaciente(s, siglaPaciente, confirmacaoSigla, simular) {
  var authResult = _authProfissional_(s);
  if (!authResult.ok) return authResult;
  var profissionalId = authResult.profissional.profissional_id;

  if (!siglaPaciente) return { ok: false, erro: 'Sigla do paciente obrigatoria' };

  // 19.6 (decisao do usuario, 25/11/2026): a lixeira vale para qualquer paciente, direto — sem desativar antes e sem digitar a sigla.
  // A confirmacao sao as duas janelas da tela; `confirmacaoSigla` = true (tela nova) ou a propria sigla (chamadas antigas).
  // `simular` devolve so o que sai e o que fica, sem apagar nada (e o que a segunda janela mostra).
  if (simular !== true && confirmacaoSigla !== true && String(confirmacaoSigla || '').trim().toUpperCase() !== String(siglaPaciente).trim().toUpperCase()) {
    return { ok: false, erro: 'Confirme a exclusão do paciente.' };
  }

  var profIdDono = resolverProfissionalIdPorSigla(siglaPaciente, 'paciente');
  if (!profIdDono) return { ok: false, erro: 'Paciente nao encontrado' };
  if (profIdDono !== profissionalId) return { ok: false, erro: 'Este paciente nao pertence a voce' };

  var paciente = buscarPaciente(siglaPaciente);
  if (!paciente) return { ok: false, erro: 'Dados do paciente nao encontrados' };

  var planilhaId = extrairIdDaUrl(String(paciente.link_planilha_individual || ''));
  var controlePlano = abrirControleDoProfissional(profissionalId);
  if (!controlePlano) return { ok: false, erro: 'Controle do profissional não encontrada.' };
  var pl = _excluirPlano_(controlePlano, paciente);
  if (simular === true) return { ok: true, simulacao: pl.plano };

  try {
    // 1. Mover planilha para lixeira do Drive
    if (planilhaId) {
      DriveApp.getFileById(planilhaId).setTrashed(true);
    }

    // 2. Remover linha da Controle
    var controle = abrirControleDoProfissional(profissionalId);
    if (controle) {
      var aba = controle.getSheetByName(ABA_PACIENTES);
      if (aba) {
        var dados = aba.getDataRange().getValues();
        var idxSigla = dados[0].indexOf('sigla');
        var siglaLimpa = String(siglaPaciente).trim().toUpperCase();
        for (var i = dados.length - 1; i >= 1; i--) {
          if (String(dados[i][idxSigla] || '').trim().toUpperCase() === siglaLimpa) {
            aba.deleteRow(i + 1);
            break;
          }
        }
      }
      _lembretesApagarDoPaciente_(controle, siglaPaciente); // 19.2.1: o plano de lembretes sai com o paciente
      // 19.6: a sessao que fica e nao tinha valor proprio guarda o valor do cadastro que esta saindo (senao passaria a valer o valor padrao)
      var valorDoCadastro = String(paciente.valor_sessao === undefined || paciente.valor_sessao === null ? '' : paciente.valor_sessao).replace(/[^0-9.,]/g, '').slice(0, 12);
      if (valorDoCadastro && pl.semValor.length) { var abaSes = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false); pl.semValor.forEach(function (x) { _ageGravar_(abaSes, COLUNAS_SESSOES, x.__linha, { valor: valorDoCadastro }); }); }
      _agendaApagarDoPaciente_(controle, siglaPaciente, pl.guardar); // 14.3: sessoes, series e pedidos tambem; 19.6: a sessao cobrada ou paga fica
      // 19.6: o que ja virou dinheiro continua no Fluxo de caixa com o nome marcado, e a sigla nao volta a ser usada neste consultorio
      if (pl.plano.fica_algo) _ageGravar_(_ageAba_(controle, ABA_EXCLUIDOS, COLUNAS_EXCLUIDOS, true), COLUNAS_EXCLUIDOS, 0, { id: String(siglaPaciente).trim().toUpperCase(), nome: pl.plano.nome, excluido_em: _lemAgora_().carimbo });
      _finApagarDoPaciente_(controle, siglaPaciente, pl.plano.fica_algo); // Fase 20: cadastro financeiro, quem paga e cobrancas
    }

    // 3. Remover linha do Indice_Siglas
    var planilhaGlobal = _abrirPlanilha_(SISTEMA_VMC_ID);
    var abaIdx = planilhaGlobal.getSheetByName(ABA_INDICE_SIGLAS);
    if (abaIdx) {
      var dadosIdx = abaIdx.getDataRange().getValues();
      var iSig = dadosIdx[0].indexOf('sigla'), iTip = dadosIdx[0].indexOf('tipo');
      for (var k = dadosIdx.length - 1; k >= 1; k--) {
        var siglaCel = String(dadosIdx[k][iSig] || '').trim().toUpperCase();
        var tipoCel  = String(dadosIdx[k][iTip] || '').trim().toLowerCase();
        if (siglaCel === String(siglaPaciente).trim().toUpperCase() && tipoCel === 'paciente') {
          abaIdx.deleteRow(k + 1);
          _memoEsquecerIndice_();
          break;
        }
      }
    }

    // 18.11: conta excluida — portao, dono e planilha saem do cache na hora
    _portaoEsquecer_([{ tipo: 'paciente', sigla: siglaPaciente, profissional_id: profissionalId, excluida: true }]);
    _invalidarLinks_('paciente', siglaPaciente);
    return { ok: true, mensagem: 'Paciente excluido permanentemente', ficou: pl.plano.fica_algo, nome: pl.plano.nome };
  } catch (e) {
    return { ok: false, erro: 'Erro ao excluir paciente: ' + String(e) };
  }
}

/* ============================================================
   PACOTE 19.6 — Editar e excluir paciente (etapa 7 do plano de correcoes de 24/11/2026)
   ============================================================ */
var ABA_EXCLUIDOS = 'Excluidos';
var COLUNAS_EXCLUIDOS = ['id', 'nome', 'excluido_em']; // id = a sigla do paciente (a leitura das abas em texto literal exige a coluna id); // so de quem deixou sessao cobrada, pagamento ou recibo no Fluxo de caixa
var MARCA_EXCLUIDO = ' (excluído)';

/** Quem foi excluido e deixou dinheiro registrado: { SIGLA: nome }. A aba so nasce na primeira exclusao desse tipo. */
function _excluidosLer_(controle) {
  var mapa = {}, aba = controle ? controle.getSheetByName(ABA_EXCLUIDOS) : null;
  if (!aba || aba.getLastRow() < 2) return mapa;
  _lembretesLer_(aba).forEach(function (l) { var sig = _siglaChave_(l.id); if (sig) mapa[sig] = String(l.nome || '').trim() || sig; });
  return mapa;
}

/** Os dados de cadastro que o lapis edita: nome, e-mail, telefone e CPF. O CPF e o nome da anamnese valem quando ela existe. */
function _cadastroDoPaciente_(paciente, abaAnam) {
  var o = { nome: String(paciente.nome || '').trim(), email: normalizarEmail(paciente.email), telefone: normalizarTelefone(paciente.telefone),
    cpf: String(paciente.cpf === undefined || paciente.cpf === null ? '' : paciente.cpf).replace(/\D/g, ''), tem_anamnese: false };
  if (abaAnam && abaAnam.getLastRow() >= 2) {
    var cab = abaAnam.getRange(1, 1, 1, abaAnam.getLastColumn()).getValues()[0], lin = abaAnam.getRange(2, 1, 1, cab.length).getDisplayValues()[0];
    var de = function (col) { return cab.indexOf(col) >= 0 ? String(lin[cab.indexOf(col)] || '').trim() : ''; };
    o.tem_anamnese = true;
    o.nome_anamnese = de('nome_completo'); o.cpf_anamnese = de('cpf').replace(/\D/g, '');
    if (o.nome_anamnese) o.nome = o.nome_anamnese;
    if (o.cpf_anamnese) o.cpf = o.cpf_anamnese;
  }
  return o;
}

/**
 * Lapis "Editar" do paciente: nome, e-mail, telefone e CPF num lugar so.
 *  - sem `dados`: so le o cadastro (a janela abre preenchida, tambem pelo cartao da lista);
 *  - com `dados`: grava no cadastro (Controle) e, se a anamnese ja existe, nos mesmos campos dela — e um dado so;
 *    o e-mail e o login: trocar invalida os links antigos e o portao (_atualizarContatoPaciente_);
 *    `dados.enviar_convite` manda o convite para o e-mail novo (so quando o e-mail mudou).
 * O CPF nunca vai para log; volta so nesta leitura, para o profissional dono.
 */
function profEditarPaciente(s, siglaPaciente, dados, idEnvio) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  if (!siglaPaciente || resolverProfissionalIdPorSigla(siglaPaciente, 'paciente') !== s.profissional_id) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var pac = buscarPaciente(siglaPaciente);
  if (!pac) return { ok: false, erro: 'Paciente nao encontrado' };
  var abaAnam = null;
  try { abaAnam = _abrirPlanilha_(extrairIdDaUrl(pac.link_planilha_individual)).getSheetByName(ABA_ANAMNESE); } catch (e) { abaAnam = null; }
  var atual = _cadastroDoPaciente_(pac, abaAnam);
  // 14.29: a frequencia das sessoes (cadastro) e, enquanto o profissional nao escolhe, a que as sessoes recorrentes do paciente sugerem
  var freqAtual = String(pac.frequencia || '').trim().toLowerCase();
  if (!AGE_FREQUENCIAS.hasOwnProperty(freqAtual)) freqAtual = '';
  var freqSugerida = (function () {
    var ctl = abrirControleDoProfissional(s.profissional_id), abaR = ctl ? _ageAba_(ctl, ABA_SERIES, COLUNAS_SERIES, false) : null;
    var minhas = abaR ? _lembretesLer_(abaR).filter(function (r) { return _siglaChave_(r.sigla) === _siglaChave_(siglaPaciente) && !r.encerrada_em; }) : [];
    return minhas.length ? _ageFrequenciaDaSerie_(minhas[minhas.length - 1]) : '';
  })();
  var saida = function (c) { return { nome: c.nome, email: c.email, telefone: c.telefone, cpf: c.cpf, tem_anamnese: c.tem_anamnese, frequencia: freqAtual, frequencia_sugerida: freqSugerida }; };
  if (!dados || typeof dados !== 'object') return { ok: true, cadastro: saida(atual) };

  var nome = String(dados.nome || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!nome) return { ok: false, erro: 'Informe o nome do paciente.' };
  var contato = normalizarContato({ email: dados.email, telefone: dados.telefone });
  if (contato.erro) return { ok: false, erro: contato.erro };
  if (!contato.email) return { ok: false, erro: 'E-mail do paciente obrigatório.' };
  var cpf = String(dados.cpf || '').replace(/\D/g, '');
  if (String(dados.cpf || '').trim() && (cpf.length !== 11 || _finDocumento_(cpf) === null)) return { ok: false, erro: 'O CPF não confere. Revise os números.' };

  var emailMudou = contato.email !== atual.email;
  if (emailMudou || contato.telefone !== atual.telefone) {
    var rc = _atualizarContatoPaciente_(siglaPaciente, contato);
    if (!rc.ok) return rc;
  }
  var controle = abrirControleDoProfissional(s.profissional_id);
  var camposCad = { nome: nome, cpf: cpf };
  if (dados.frequencia !== undefined && AGE_FREQUENCIAS.hasOwnProperty(String(dados.frequencia))) { camposCad.frequencia = String(dados.frequencia); freqAtual = camposCad.frequencia; } // 14.29
  if (!controle || !_atualizarLinhaPorChave_(controle.getSheetByName(ABA_PACIENTES), 'sigla', siglaPaciente, camposCad)) return { ok: false, erro: 'Paciente não encontrado na Controle.' };
  if (atual.tem_anamnese) {
    var campos = {};
    if (nome !== atual.nome_anamnese) campos.nome_completo = nome;
    if (cpf !== atual.cpf_anamnese) campos.cpf = cpf;
    if (Object.keys(campos).length) {
      var ra = profSalvarAnamnese(s, siglaPaciente, null, campos, idEnvio);
      if (!ra || !ra.ok) return { ok: false, erro: (ra && ra.erro) || 'Não foi possível gravar na anamnese.' };
    }
    if (emailMudou || contato.telefone !== atual.telefone) { // o e-mail e o telefone da anamnese espelham o cadastro
      _atualizarCamposLinha_(abaAnam, 2, abaAnam.getRange(1, 1, 1, abaAnam.getLastColumn()).getValues()[0], { email: contato.email, telefone: contato.telefone });
    }
  }
  var resp = { ok: true, cadastro: { nome: nome, email: contato.email, telefone: contato.telefone, cpf: cpf, tem_anamnese: atual.tem_anamnese, frequencia: freqAtual, frequencia_sugerida: freqSugerida }, email_mudou: emailMudou };
  if (emailMudou && dados.enviar_convite === true) {
    var rv = profEnviarConvite(s, siglaPaciente, 'email');
    resp.convite = (rv && rv.ok && rv.enviado) ? { enviado: true } : { enviado: false, codigo: (rv && rv.codigo) || '', erro: (rv && rv.erro) || 'Não foi possível enviar o convite agora.' };
  }
  return resp;
}

/**
 * O que a exclusao de um paciente apaga e o que fica (a segunda confirmacao mostra isto, e a exclusao segue isto).
 * Fica o que ja virou dinheiro: sessao cobrada ou com pagamento alocado, os pagamentos e os recibos. O resto sai.
 */
function _excluirPlano_(controle, paciente) {
  var sig = _siglaChave_(paciente.sigla), doPac = function (l) { return _siglaChave_(l.sigla) === sig; };
  var ler = function (nome) { var aba = controle.getSheetByName(nome); return aba ? _lembretesLer_(aba).filter(doPac) : []; };
  var alocado = {};
  ler(ABA_FIN_ALOCACOES).forEach(function (a) { alocado[a.sessao_id] = (alocado[a.sessao_id] || 0) + (parseInt(a.valor, 10) || 0); });
  var sessoes = ler(ABA_SESSOES), guardar = {}, ficam = 0;
  sessoes.forEach(function (x) { if (x.cobrada === 'Sim' || alocado[x.id] > 0) { guardar[x.id] = true; ficam++; } });
  var p = { nome: String(paciente.ind_nome || paciente.nome || '').trim() || String(paciente.sigla),
    anamnese: !!String(paciente.data_anamnese || '').trim() || !!String(paciente.ind_nome || '').trim(),
    registros: parseInt(paciente.ind_total_auto, 10) || 0, escalas: parseInt(paciente.ind_total_escalas, 10) || 0,
    sessoes_saem: sessoes.length - ficam, lembretes: ler(ABA_LEMBRETES).length,
    ficam: { sessoes: ficam, pagamentos: ler(ABA_FIN_PAGAMENTOS).length, recibos: ler(ABA_FIN_RECIBOS).length,
      evolucoes: Object.keys(ler(ABA_EVOLUCOES).reduce(function (m, e) { if (e.sessao_id) m[e.sessao_id] = 1; return m; }, {})).length, // 21.1: sessoes com evolucao (ficam guardadas)
      notas: Object.keys(ler(ABA_NOTAS_SESSAO).reduce(function (m, e) { if (e.sessao_id) m[e.sessao_id] = 1; return m; }, {})).length, // 21.2: sessoes com notas (ficam, como as evolucoes)
      envios: Object.keys(ler(ABA_ENVIOS_SESSAO).reduce(function (m, e) { if (e.sessao_id) m[e.sessao_id] = 1; return m; }, {})).length, // 21.4: sessoes com arquivo enviado (ficam no Drive)
      consentimento: ler(ABA_CONSENTIMENTO).length ? 1 : 0, // 21.4: o registro do consentimento de gravacao fica
      anotacoes_comp: _anotCompAtivas_(controle, sig).length, // 21.5: anotacoes complementares ativas ficam preservadas
      arquivos_comp: _arqCompLista_(controle, sig).length, // 21.5: arquivos complementares do paciente ficam no Drive
      metas_gas: _gasContarRetencao_(controle, sig) } }; // 21.6 (2A): planos de metas GAS ficam preservados na Controle (CFP)
  p.fica_algo = p.ficam.sessoes + p.ficam.pagamentos + p.ficam.recibos + p.ficam.evolucoes + p.ficam.notas + p.ficam.envios + p.ficam.consentimento + p.ficam.anotacoes_comp + p.ficam.arquivos_comp + p.ficam.metas_gas > 0; // com algo guardado, a sigla nao volta a ser usada (ninguem herda as evolucoes)
  return { plano: p, guardar: guardar, semValor: sessoes.filter(function (x) { return guardar[x.id] && !_finCent_(x.valor); }) };
}

/**
 * Pacote 13.7 — Altera a senha de um paciente pelo profissional responsável.
 * Não exige senha atual do paciente — o profissional tem autoridade.
 */
function profAlterarSenhaPaciente(s, siglaPaciente, novaSenha) {
  // 1. Autenticar profissional
  var authResult = _authProfissional_(s);
  if (!authResult.ok) return authResult;
  var profissionalId = authResult.profissional.profissional_id;

  // 2. Validar nova senha
  if (!novaSenha || String(novaSenha).length < SENHA_MINIMA) {
    return { ok: false, erro: 'Escolha uma senha com pelo menos 8 caracteres.' };
  }
  if (String(novaSenha).length > SENHA_MAXIMA) return { ok: false, erro: 'Não foi possível gravar a senha. Tente de novo.' };

  // 3. Abrir Controle do profissional e atualizar hash
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) return { ok: false, erro: 'Controle do profissional nao encontrada.' };

  var aba = controle.getSheetByName(ABA_PACIENTES);
  if (!aba) return { ok: false, erro: 'Aba Pacientes nao encontrada.' };

  var dados = aba.getDataRange().getValues();
  var cabecalhos = dados[0];
  var idxSigla = cabecalhos.indexOf('sigla');
  var idxHash  = cabecalhos.indexOf('senha_hash');

  if (idxSigla === -1 || idxHash === -1) {
    return { ok: false, erro: 'Estrutura da Controle invalida.' };
  }

  var novoHash = gerarHashSenha(String(novaSenha));
  if (!novoHash) return { ok: false, erro: 'Não foi possível gravar a senha. Tente de novo.' };

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxSigla]).trim().toUpperCase() === String(siglaPaciente).trim().toUpperCase()) {
      aba.getRange(i + 1, idxHash + 1).setValue(novoHash);
      _portaoEsquecer_([{ tipo: 'paciente', sigla: siglaPaciente, profissional_id: profissionalId }]); // 18.11: senha trocada
      _invalidarLinks_('paciente', siglaPaciente);
      return { ok: true };
    }
  }

  return { ok: false, erro: 'Paciente nao encontrado na Controle.' };
}

/**
 * Helper interno: atualiza o campo ativo na Controle do profissional.
 */
function _alterarStatusPacienteControle_(profissionalId, siglaPaciente, novoStatus) {
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) return false;
  var aba = controle.getSheetByName(ABA_PACIENTES);
  if (!aba) return false;
  var dados = aba.getDataRange().getValues();
  var cabecalhos = dados[0];
  var idxSigla = cabecalhos.indexOf('sigla');
  var idxAtivo = cabecalhos.indexOf('ativo');
  if (idxSigla === -1 || idxAtivo === -1) return false;
  var siglaLimpa = String(siglaPaciente).trim().toUpperCase();
  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxSigla] || '').trim().toUpperCase() === siglaLimpa) {
      aba.getRange(i + 1, idxAtivo + 1).setValue(novoStatus);
      _portaoEsquecer_([{ tipo: 'paciente', sigla: siglaPaciente, profissional_id: profissionalId }]); // 18.11: `ativo` mudou
      return true;
    }
  }
  return false;
}


/**
 * Lista todos os profissionais cadastrados no sistema.
 *
 * Retorna: { ok: true, total: N, profissionais: [...] }
 * Cada profissional inclui todos os campos EXCETO senha_hash.
 */
function listarProfissionais(s) {
  var adm = _admDaSessao_(s);
  if (!adm) return { ok: false, erro: 'Credenciais de admin invalidas' };

  var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
  var aba = planilha.getSheetByName(ABA_PROFISSIONAIS);
  if (!aba) return { ok: false, erro: 'Aba Profissionais nao encontrada' };

  var dados = aba.getDataRange().getValues();
  if (dados.length < 2) return { ok: true, total: 0, profissionais: [] };

  var cabecalhos = dados[0];
  var lista = [];
  for (var i = 1; i < dados.length; i++) {
    var obj = {};
    for (var j = 0; j < cabecalhos.length; j++) {
      if (cabecalhos[j] === 'senha_hash') continue;  // nunca volta pro cliente
      if (cabecalhos[j] === 'pedido_alteracao') { obj.pedido = _pedidoDe_(dados[i][j]); continue; } // 18.8.1
      obj[cabecalhos[j]] = cabecalhos[j] === 'ativo' ? _ativoParaCliente_(dados[i][j]) : dados[i][j];
    }
    lista.push(obj);
  }
  return { ok: true, total: lista.length, profissionais: lista };
}


// ============================================================
// PACOTE 18.8.1 — "MEUS DADOS" DO PROFISSIONAL E PEDIDO DE ALTERACAO
// ============================================================
// O profissional abre "Meus dados" na area dele: o genero e dele e grava na hora (coluna
// `genero`: 'M', 'F' ou vazio). Nome, e-mail, telefone e CRP ele edita, mas o cadastro so
// muda quando o admin aprova: o que ele pediu fica na coluna `pedido_alteracao` da propria
// linha (JSON { campos: {nomeCompleto, email, telefone, crp}, em }), um pedido por vez —
// salvar de novo substitui; salvar igual ao cadastro retira o pedido. Aprovar aplica por
// atualizarProfissional (o mesmo caminho da edicao do admin: e-mail unico, links, portao).

var PEDIDO_CAMPOS = { nomeCompleto: 'nome_completo', email: 'email', telefone: 'telefone', crp: 'crp' };
var PEDIDO_TAMANHO_MAX = 120;

/** Pedido guardado na celula: { campos, em } so com as chaves conhecidas, ou null. */
function _pedidoDe_(texto) {
  var bruto = _jsonOuVazio_(texto);
  var campos = {}, tem = false;
  for (var k in PEDIDO_CAMPOS) {
    if (bruto && bruto.campos && typeof bruto.campos[k] === 'string') { campos[k] = bruto.campos[k]; tem = true; }
  }
  return tem ? { campos: campos, em: String(bruto.em || '') } : null;
}

/** Os dados do cadastro como "Meus dados" os mostra. */
function _meusDadosDe_(prof) {
  return { sigla: String(prof.sigla || ''), nomeCompleto: String(prof.nome_completo || '').trim(), email: normalizarEmail(prof.email),
    telefone: normalizarTelefone(prof.telefone), crp: String(prof.crp || '').trim(), genero: _generoDe_(prof.genero) };
}

function profLerMeusDados(s) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  var prof = buscarProfissional(auth.profissional.profissional_id);
  if (!prof) return { ok: false, erro: 'Profissional nao encontrado' };
  return { ok: true, dados: _meusDadosDe_(prof), pedido: _pedidoDe_(prof.pedido_alteracao) };
}

/**
 * Grava o genero e registra (ou retira) o pedido de alteracao. `dados` = { genero, nomeCompleto,
 * email, telefone, crp }; chave ausente = campo intocado. Saida: { ok, dados, pedido }.
 */
function profSalvarMeusDados(s, dados) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  if (!dados || typeof dados !== 'object') return { ok: false, erro: 'Dados ausentes' };
  var profId = auth.profissional.profissional_id;
  var prof = buscarProfissional(profId);
  if (!prof) return { ok: false, erro: 'Profissional nao encontrado' };
  var atual = _meusDadosDe_(prof);

  var generoCru = String(dados.genero === undefined || dados.genero === null ? atual.genero : dados.genero).trim().toUpperCase();
  if (generoCru !== '' && generoCru !== 'M' && generoCru !== 'F') return { ok: false, erro: 'Gênero inválido.' };

  var pedidos = {};
  for (var k in PEDIDO_CAMPOS) {
    if (dados[k] === undefined || dados[k] === null) continue;
    var v = String(dados[k]).trim();
    if (v.length > PEDIDO_TAMANHO_MAX) return { ok: false, erro: 'Texto longo demais.' };
    if (k === 'email') v = normalizarEmail(v);
    if (k === 'telefone') v = normalizarTelefone(v);
    if (v !== atual[k]) pedidos[k] = v;
  }
  if (pedidos.nomeCompleto === '') return { ok: false, erro: 'Nome completo não pode ficar vazio.' };
  if (pedidos.email !== undefined) {
    if (!emailValido(pedidos.email)) return { ok: false, erro: 'E-mail inválido.' };
    var outra = _contaPorEmail_('profissional', pedidos.email);
    if (outra && outra.profissional_id !== String(profId).trim()) return { ok: false, erro: 'Este e-mail já está em uso por outra conta.' };
  }

  var tem = Object.keys(pedidos).length > 0;
  var pedido = tem ? { campos: pedidos, em: Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss') } : null;
  var aba = _abrirPlanilha_(SISTEMA_VMC_ID).getSheetByName(ABA_PROFISSIONAIS);
  if (!_atualizarLinhaPorChave_(aba, 'profissional_id', profId, { genero: generoCru, pedido_alteracao: pedido ? JSON.stringify(pedido) : '' })) {
    return { ok: false, erro: 'Profissional nao encontrado' };
  }
  if (_MEMO_.linhas) delete _MEMO_.linhas['prof:' + String(profId).trim()];
  atual.genero = generoCru;
  return { ok: true, dados: atual, pedido: pedido };
}

/** Limpa o pedido da linha do profissional. */
function _pedidoApagar_(profissionalId) {
  var aba = _abrirPlanilha_(SISTEMA_VMC_ID).getSheetByName(ABA_PROFISSIONAIS);
  var ok = _atualizarLinhaPorChave_(aba, 'profissional_id', profissionalId, { pedido_alteracao: '' });
  if (_MEMO_.linhas) delete _MEMO_.linhas['prof:' + String(profissionalId).trim()];
  return ok;
}

/** O admin aprova o pedido: os campos pedidos entram no cadastro pelo caminho da edicao do admin. */
function admAprovarPedido(s, profissionalId) {
  var adm = _admDaSessao_(s);
  if (!adm) return { ok: false, erro: 'Credenciais de admin invalidas' };
  var prof = buscarProfissional(profissionalId);
  if (!prof) return { ok: false, erro: 'Profissional nao encontrado: ' + profissionalId };
  var pedido = _pedidoDe_(prof.pedido_alteracao);
  if (!pedido) return { ok: false, erro: 'Não há pedido de alteração para este profissional.' };
  if (pedido.campos.nomeCompleto === '') return { ok: false, erro: 'Nome completo não pode ficar vazio.' };
  var r = atualizarProfissional(s, profissionalId, pedido.campos);
  if (!r || !r.ok) return r || { ok: false, erro: 'Erro ao aplicar o pedido.' };
  _pedidoApagar_(profissionalId);
  return { ok: true, campos_alterados: r.campos_alterados };
}

/** O admin recusa o pedido: o cadastro fica como esta e o pedido sai. */
function admRecusarPedido(s, profissionalId) {
  var adm = _admDaSessao_(s);
  if (!adm) return { ok: false, erro: 'Credenciais de admin invalidas' };
  var prof = buscarProfissional(profissionalId);
  if (!prof) return { ok: false, erro: 'Profissional nao encontrado: ' + profissionalId };
  if (!_pedidoDe_(prof.pedido_alteracao)) return { ok: false, erro: 'Não há pedido de alteração para este profissional.' };
  _pedidoApagar_(profissionalId);
  return { ok: true };
}


/**
 * Cadastra um novo profissional. Cria automaticamente:
 *   - Pasta "Profissional_<SIGLA>" dentro de clinica-vmc/
 *   - Subpasta "Pacientes" dentro da pasta do profissional
 *   - Planilha "Clinica VMC - Controle" vazia com aba "Pacientes"
 *   - Linha em Sistema_VMC -> aba Profissionais
 *   - Linha em Sistema_VMC -> aba Indice_Siglas
 *
 * Pacote 18.1: sem senha inicial - o acesso nasce no convite (admEnviarConvite).
 *
 * Entrada: dados = {
 *   sigla, nomeCompleto, email, telefone, crp, dataInicio
 * }
 */
function cadastrarProfissional(s, dados) {
  var adm = _admDaSessao_(s);
  if (!adm) return { ok: false, erro: 'Credenciais de admin invalidas' };

  if (!dados) return { ok: false, erro: 'Dados do profissional ausentes' };

  var sigla = String(dados.sigla || '').trim().toUpperCase();
  var nome  = String(dados.nomeCompleto || '').trim();
  var email = normalizarEmail(dados.email);
  var tel   = normalizarTelefone(dados.telefone);
  var crp   = String(dados.crp || '').trim();
  var dataInicio = String(dados.dataInicio || '').trim();

  if (!sigla) return { ok: false, erro: 'Sigla obrigatoria' };
  if (!/^[A-Z0-9_]{2,15}$/.test(sigla)) {
    return { ok: false, erro: 'Sigla deve ter 2-15 caracteres (letras maiusculas, numeros, underline)' };
  }
  if (!nome) return { ok: false, erro: 'Nome completo obrigatorio' };
  if (!emailValido(email)) return { ok: false, erro: 'E-mail inválido.' };
  if (_contaPorEmail_('profissional', email)) return { ok: false, erro: 'Este e-mail já está em uso por outra conta.' };

  var profExistente = resolverProfissionalIdPorSigla(sigla, 'profissional');
  if (profExistente) {
    return { ok: false, erro: 'Ja existe um profissional com a sigla "' + sigla + '"' };
  }

  var profissionalId = 'PROF_' + sigla;

  // Localiza pasta clinica-vmc (pai do Sistema_VMC)
  var arquivoGlobal = DriveApp.getFileById(SISTEMA_VMC_ID);
  var pastasPai = arquivoGlobal.getParents();
  if (!pastasPai.hasNext()) {
    return { ok: false, erro: 'Nao consegui localizar a pasta raiz clinica-vmc' };
  }
  var pastaRaiz = pastasPai.next();

  var nomePastaProf = 'Profissional_' + sigla;
  if (pastaRaiz.getFoldersByName(nomePastaProf).hasNext()) {
    return { ok: false, erro: 'Ja existe uma pasta "' + nomePastaProf + '". Remova manualmente ou escolha outra sigla.' };
  }

  try {
    var pastaProf = pastaRaiz.createFolder(nomePastaProf);
    var pastaProfId = pastaProf.getId();
    pastaProf.createFolder('Pacientes');

    var shControle = SpreadsheetApp.create(NOME_CONTROLE);
    var arquivoControle = DriveApp.getFileById(shControle.getId());
    arquivoControle.moveTo(pastaProf);

    var abaControle = shControle.getSheets()[0];
    abaControle.setName(ABA_PACIENTES);
    var cabecalhosControle = [
      'sigla', 'senha_hash', 'link_planilha_individual',
      'data_cadastro', 'data_anamnese', 'ativo', 'observacoes',
      'email', 'telefone', 'nome'
    ];
    abaControle.getRange(1, 1, 1, cabecalhosControle.length).setValues([cabecalhosControle]);
    abaControle.setFrozenRows(1);
    abaControle.getRange(1, 1, 1, cabecalhosControle.length).setFontWeight('bold');
    _formatarColunasTexto_(abaControle, cabecalhosControle); // 18.2: identificacao nasce como texto

    var hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');

    var planilhaGlobal = _abrirPlanilha_(SISTEMA_VMC_ID);
    var abaProf = planilhaGlobal.getSheetByName(ABA_PROFISSIONAIS);
    var cabProf = abaProf.getRange(1, 1, 1, abaProf.getLastColumn()).getValues()[0];

    var linhaProf = [];
    for (var i = 0; i < cabProf.length; i++) {
      var col = cabProf[i];
      if      (col === 'profissional_id') linhaProf.push(profissionalId);
      else if (col === 'sigla')           linhaProf.push(sigla);
      else if (col === 'senha_hash')      linhaProf.push('');
      else if (col === 'nome_completo')   linhaProf.push(nome);
      else if (col === 'email')           linhaProf.push(email);
      else if (col === 'pasta_drive_id')  linhaProf.push(pastaProfId);
      else if (col === 'data_cadastro')   linhaProf.push(hoje);
      else if (col === 'ativo')           linhaProf.push('sim');
      else if (col === 'telefone')        linhaProf.push(tel);
      else if (col === 'crp')             linhaProf.push(crp);
      else if (col === 'data_inicio')     linhaProf.push(dataInicio);
      else if (col === 'controle_id')     linhaProf.push(shControle.getId()); // 18.10
      else                                linhaProf.push('');
    }
    abaProf.appendRow(linhaProf.map(function (v, k) { return _celulaTexto_(cabProf[k], v); })); // 18.2

    _anexarIndice_(sigla, 'profissional', profissionalId, email);

    return {
      ok: true,
      mensagem: 'Profissional cadastrado com sucesso',
      profissional_id: profissionalId,
      sigla: sigla,
      pasta_drive_id: pastaProfId
    };

  } catch (e) {
    return {
      ok: false,
      erro: 'Erro ao criar estrutura no Drive: ' + String(e) +
            '. Pode ter ficado lixo no Drive - verificar manualmente.'
    };
  }
}


/**
 * Atualiza campos do profissional. Aceita qualquer subconjunto de:
 *   nomeCompleto, email, telefone, crp, dataInicio
 *
 * NAO permite alterar: profissional_id, sigla, senha_hash, ativo,
 * pasta_drive_id, data_cadastro. Use funcoes especificas (troca senha,
 * desativar) para esses.
 */
function atualizarProfissional(s, profissionalId, mudancas) {
  var adm = _admDaSessao_(s);
  if (!adm) return { ok: false, erro: 'Credenciais de admin invalidas' };

  if (!profissionalId) return { ok: false, erro: 'profissionalId obrigatorio' };
  if (!mudancas) return { ok: false, erro: 'mudancas obrigatorias' };

  var mapaCampos = {
    nomeCompleto: 'nome_completo',
    email:        'email',
    telefone:     'telefone',
    crp:          'crp',
    dataInicio:   'data_inicio'
  };

  var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
  var aba = planilha.getSheetByName(ABA_PROFISSIONAIS);
  if (!aba) return { ok: false, erro: 'Aba Profissionais nao encontrada' };

  var dados = aba.getDataRange().getValues();
  var cabecalhos = dados[0];
  var idxId = cabecalhos.indexOf('profissional_id');

  // Pacote 18.1: e-mail e o login do profissional - normalizado, unico e
  // copiado para o Indice_Siglas; telefone so com digitos.
  if (mudancas.telefone !== undefined) mudancas.telefone = normalizarTelefone(mudancas.telefone);
  if (mudancas.email !== undefined) {
    mudancas.email = normalizarEmail(mudancas.email);
    if (mudancas.email && !emailValido(mudancas.email)) return { ok: false, erro: 'E-mail inválido.' };
    var profAtual = buscarProfissional(profissionalId);
    if (profAtual) {
      var ri = _gravarEmailIndice_(profAtual.sigla, 'profissional', mudancas.email);
      if (!ri.ok) return ri;
      if (ri.mudou || normalizarEmail(profAtual.email) !== mudancas.email) _invalidarLinks_('profissional', profAtual.sigla);
    }
  }

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxId]).trim() === String(profissionalId).trim()) {
      var alteracoes = [];
      for (var chaveCli in mapaCampos) {
        if (mudancas[chaveCli] === undefined) continue;
        var nomeColuna = mapaCampos[chaveCli];
        var idxCol = cabecalhos.indexOf(nomeColuna);
        if (idxCol === -1) continue;
        aba.getRange(i + 1, idxCol + 1).setValue(_celulaTexto_(nomeColuna, String(mudancas[chaveCli]).trim())); // 18.2
        alteracoes.push(nomeColuna);
      }
      // 18.11: nome e e-mail da sessao vem da linha da conta
      _portaoEsquecer_([{ tipo: 'profissional', sigla: dados[i][cabecalhos.indexOf('sigla')], profissional_id: profissionalId }]);
      return {
        ok: true,
        mensagem: 'Profissional atualizado',
        campos_alterados: alteracoes
      };
    }
  }
  return { ok: false, erro: 'Profissional nao encontrado: ' + profissionalId };
}


/**
 * Troca a senha do profissional (hash v2). Senha nova com no minimo 8
 * caracteres.
 */
function trocarSenhaProfissional(s, profissionalId, novaSenha) {
  var adm = _admDaSessao_(s);
  if (!adm) return { ok: false, erro: 'Credenciais de admin invalidas' };

  if (!profissionalId) return { ok: false, erro: 'profissionalId obrigatorio' };
  if (!novaSenha || String(novaSenha).length < SENHA_MINIMA) {
    return { ok: false, erro: 'Escolha uma senha com pelo menos 8 caracteres.' };
  }
  if (String(novaSenha).length > SENHA_MAXIMA) return { ok: false, erro: 'Não foi possível gravar a senha. Tente de novo.' };

  var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
  var aba = planilha.getSheetByName(ABA_PROFISSIONAIS);
  var dados = aba.getDataRange().getValues();
  var cabecalhos = dados[0];
  var idxId = cabecalhos.indexOf('profissional_id');
  var idxSenha = cabecalhos.indexOf('senha_hash');

  var hashProf = gerarHashSenha(String(novaSenha));
  if (!hashProf) return { ok: false, erro: 'Não foi possível gravar a senha. Tente de novo.' };

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxId]).trim() === String(profissionalId).trim()) {
      aba.getRange(i + 1, idxSenha + 1).setValue(hashProf);
      _portaoEsquecer_([{ tipo: 'profissional', sigla: dados[i][cabecalhos.indexOf('sigla')], profissional_id: profissionalId }]); // 18.11: senha trocada
      _invalidarLinks_('profissional', dados[i][cabecalhos.indexOf('sigla')]);
      return { ok: true, mensagem: 'Senha trocada com sucesso' };
    }
  }
  return { ok: false, erro: 'Profissional nao encontrado: ' + profissionalId };
}


/**
 * Marca o profissional como inativo. Nao apaga dados nem remove do
 * Indice_Siglas (mantemos historico). Profissional inativo nao
 * consegue mais logar.
 */
function desativarProfissional(s, profissionalId) {
  var r = _alterarStatusProfissional(s, profissionalId, 'nao');
  if (r && r.ok) { _gcalDesligar_(profissionalId); _envioDesligar_(profissionalId); } // 14.8: a permissao da agenda dele sai junto; 14.35: a de envio tambem
  return r;
}

function reativarProfissional(s, profissionalId) {
  return _alterarStatusProfissional(s, profissionalId, 'sim');
}

function _alterarStatusProfissional(s, profissionalId, novoStatus) {
  var adm = _admDaSessao_(s);
  if (!adm) return { ok: false, erro: 'Credenciais de admin invalidas' };

  if (!profissionalId) return { ok: false, erro: 'profissionalId obrigatorio' };

  var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
  var aba = planilha.getSheetByName(ABA_PROFISSIONAIS);
  var dados = aba.getDataRange().getValues();
  var cabecalhos = dados[0];
  var idxId = cabecalhos.indexOf('profissional_id');
  var idxAtivo = cabecalhos.indexOf('ativo');

  for (var i = 1; i < dados.length; i++) {
    if (String(dados[i][idxId]).trim() === String(profissionalId).trim()) {
      aba.getRange(i + 1, idxAtivo + 1).setValue(novoStatus);
      // 18.11: `ativo` do profissional mudou — cai o portao dele e o de todos os pacientes dele
      _portaoEsquecerProfissional_(profissionalId, dados[i][cabecalhos.indexOf('sigla')]);
      if (!_estaAtivo_(novoStatus)) _invalidarLinks_('profissional', dados[i][cabecalhos.indexOf('sigla')]);
      return {
        ok: true,
        mensagem: novoStatus === 'sim' ? 'Profissional reativado' : 'Profissional desativado'
      };
    }
  }
  return { ok: false, erro: 'Profissional nao encontrado: ' + profissionalId };
}


// ============================================================
// PACOTE 14.1 - GRADE DE ATENDIMENTO (Modulo Consultorio Digital)
// Abas na planilha Controle do profissional:
//   Config_Agenda   -> chave | valor          (configuracoes gerais)
//   Grade_Horarios  -> dia_semana | hora_inicio | hora_fim | modalidade | ativo
// Horarios gravados como TEXTO PURO (formato @) para o bug 1899
// nem existir nesta estrutura. Leitura via getDisplayValues().
// ============================================================

var GRADE_ABA_CONFIG = 'Config_Agenda';
var GRADE_ABA_HORARIOS = 'Grade_Horarios';
var GRADE_CONFIG_PADRAO = {
  duracao_slot_min: 60,
  antecedencia_min_horas: 24
};

/**
 * Garante que a aba exista na Controle, criando com cabecalho e
 * formato de texto puro se necessario. Retorna a aba.
 */
function _gradeObterOuCriarAba_(controle, nomeAba, cabecalhos) {
  var aba = controle.getSheetByName(nomeAba);
  if (!aba) {
    aba = controle.insertSheet(nomeAba);
    aba.getRange(1, 1, 1, cabecalhos.length).setValues([cabecalhos]);
    // Formato texto puro em toda a area util: Sheets nunca converte
    // "13:00" em celula TIME (raiz do bug 1899)
    aba.getRange(1, 1, aba.getMaxRows(), cabecalhos.length).setNumberFormat('@');
  }
  return aba;
}

/**
 * Le a grade de atendimento do profissional.
 * Entrada: s (sessao do profissional, do cracha)
 * Saida: { ok:true, config:{...}, grade:[{dia_semana,hora_inicio,hora_fim,modalidade,ativo}] }
 * Se as abas ainda nao existem, retorna config padrao e grade vazia
 * (primeiro acesso) sem criar nada.
 */
function lerGradeAtendimento(s) {
  // 1. Revalidar credenciais (padrao consolidado do Pacote 13.2)
  var authResult = _authProfissional_(s);
  if (!authResult.ok) return authResult;

  var profissionalId = authResult.profissional.profissional_id;
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) {
    return { ok: false, erro: 'Planilha de Controle nao encontrada.' };
  }

  // 2. Config (merge sobre os padroes)
  var config = {
    duracao_slot_min: GRADE_CONFIG_PADRAO.duracao_slot_min,
    antecedencia_min_horas: GRADE_CONFIG_PADRAO.antecedencia_min_horas,
    ia_modo_padrao: 'agora'
  };
  var abaCfg = controle.getSheetByName(GRADE_ABA_CONFIG);
  if (abaCfg) {
    var valsCfg = abaCfg.getDataRange().getDisplayValues();
    for (var i = 1; i < valsCfg.length; i++) {
      var chave = String(valsCfg[i][0] || '').trim();
      if (!chave) continue;
      var valor = String(valsCfg[i][1] || '').trim();
      if (chave === 'ia_modo_padrao') { config.ia_modo_padrao = valor === 'segundo_plano' ? 'segundo_plano' : 'agora'; continue; }
      var num = Number(valor);
      config[chave] = isNaN(num) || valor === '' ? valor : num;
    }
  }

  // 3. Grade
  var grade = [];
  var cfgLocais = { locais: _locaisLer_(controle, config) }, hojeGrade = _lemAgora_().data; // 14.39
  var abaGrade = controle.getSheetByName(GRADE_ABA_HORARIOS);
  if (abaGrade) {
    var vals = abaGrade.getDataRange().getDisplayValues();
    if (vals.length > 1) {
      var cab = vals[0];
      var iDia = cab.indexOf('dia_semana');
      var iIni = cab.indexOf('hora_inicio');
      var iFim = cab.indexOf('hora_fim');
      var iMod = cab.indexOf('modalidade');
      var iAtv = cab.indexOf('ativo');
      var iLoc = cab.indexOf('locais'); // 14.39
      for (var r = 1; r < vals.length; r++) {
        var linha = vals[r];
        if (String(linha[iDia] || '').trim() === '') continue;
        var idsL = _gradeLocaisIds_(iLoc >= 0 ? linha[iLoc] : '');
        grade.push({
          dia_semana: Number(linha[iDia]),
          hora_inicio: String(linha[iIni] || '').trim(),
          hora_fim: String(linha[iFim] || '').trim(),
          modalidade: String(linha[iMod] || '').trim(),
          ativo: String(linha[iAtv] || 'sim').trim(),
          locais: idsL, // 14.39: os locais marcados no periodo ([] = Grade de antes: vale o padrao da modalidade em cada data)
          locais_hoje: _ageJanelaLocais_(cfgLocais, { modalidade: String(linha[iMod] || '').trim(), locais: idsL }, hojeGrade).map(function (l) { return l.id; })
        });
      }
    }
  }

  return { ok: true, config: config, grade: grade, locais: cfgLocais.locais, // 14.39: os locais para o campo "Onde" · 14.8: a conta conectada vem na leitura da Agenda (agenda_externa)
    emails_prof_disponivel: _stpDisponivel_(profissionalId) }; // 20.2
}

/**
 * Salva a grade de atendimento do profissional.
 * Entrada:
 *   s      - sessao do profissional (cracha)
 *   config - { duracao_slot_min, antecedencia_min_horas }
 *   grade  - [{dia_semana, hora_inicio, hora_fim, modalidade, ativo}]
 * Cria as abas Config_Agenda e Grade_Horarios automaticamente no
 * primeiro salvamento. A grade representa o estado ATUAL da
 * configuracao: as linhas de dados sao substituidas a cada save
 * (config nao e historico clinico; o principio aditivo se aplica
 * ao schema das colunas, que nunca muda).
 */
function salvarGradeAtendimento(s, config, grade) {
  // 1. Revalidar credenciais
  var authResult = _authProfissional_(s);
  if (!authResult.ok) return authResult;

  var profissionalId = authResult.profissional.profissional_id;
  var controle = abrirControleDoProfissional(profissionalId);
  if (!controle) {
    return { ok: false, erro: 'Planilha de Controle nao encontrada.' };
  }

  // 2. Validacao server-side dos dados recebidos
  config = config || {};
  grade = grade || [];
  var reHora = /^([01]\d|2[0-3]):[0-5]\d$/;
  var modsValidas = { presencial: true, online: true, ambas: true };
  var locaisGrade = _ageConfig_(controle).locais || []; // 14.39
  for (var i = 0; i < grade.length; i++) {
    var j = grade[i] || {};
    var dia = Number(j.dia_semana);
    if (!(dia >= 1 && dia <= 7)) {
      return { ok: false, erro: 'Linha ' + (i + 1) + ': dia_semana invalido.' };
    }
    if (!reHora.test(String(j.hora_inicio)) || !reHora.test(String(j.hora_fim))) {
      return { ok: false, erro: 'Linha ' + (i + 1) + ': horario invalido (use HH:MM).' };
    }
    if (String(j.hora_fim) <= String(j.hora_inicio)) {
      return { ok: false, erro: 'Linha ' + (i + 1) + ': hora final deve ser maior que a inicial.' };
    }
    // 14.39: com locais marcados, a modalidade do periodo vem deles (so on-line, so presencial ou os dois)
    if (Array.isArray(j.locais) && j.locais.length) {
      var tiposJ = {}, idsJ = [];
      for (var q = 0; q < j.locais.length; q++) {
        var locJ = locaisGrade.filter(function (l) { return l.id === String(j.locais[q]); })[0];
        if (!locJ || !locJ.ativo) return { ok: false, codigo: 'sem_local', erro: 'Linha ' + (i + 1) + ': local invalido.' };
        if (idsJ.indexOf(locJ.id) === -1) { idsJ.push(locJ.id); tiposJ[locJ.tipo] = true; }
      }
      j.locais = idsJ;
      j.modalidade = tiposJ.online && tiposJ.presencial ? 'ambas' : (tiposJ.online ? 'online' : 'presencial');
    } else {
      j.locais = [];
    }
    if (!modsValidas[String(j.modalidade)]) {
      return { ok: false, erro: 'Linha ' + (i + 1) + ': modalidade invalida.' };
    }
  }

  // 3. Gravar Config_Agenda (upsert chave -> valor)
  if (_MEMO_.age) _MEMO_.age.cfg = new Map(); // 14.12: a Grade vai gravar a configuracao
  var abaCfg = _gradeObterOuCriarAba_(controle, GRADE_ABA_CONFIG, ['chave', 'valor']);
  var cfgGravar = {
    duracao_slot_min: Number(config.duracao_slot_min) || GRADE_CONFIG_PADRAO.duracao_slot_min,
    antecedencia_min_horas: Number(config.antecedencia_min_horas) || GRADE_CONFIG_PADRAO.antecedencia_min_horas
  };
  var valsCfg = abaCfg.getDataRange().getDisplayValues();
  var chavesExistentes = {};
  for (var c = 1; c < valsCfg.length; c++) {
    chavesExistentes[String(valsCfg[c][0]).trim()] = c + 1; // numero da linha na planilha
  }
  // 14.3: chave geral dos avisos de sessao (so muda quando a tela a manda; nasce 'Nao')
  if (config.avisos_sessao !== undefined) cfgGravar.avisos_sessao = String(config.avisos_sessao).toLowerCase() === 'sim' ? 'Sim' : 'Nao';
  // 14.5: endereco do consultorio e espelho no Google Calendar (so mudam quando a tela os manda)
  var txtEnd = function (v) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, AGENDA_ENDERECO_MAX); };
  if (config.endereco !== undefined) cfgGravar.endereco = txtEnd(config.endereco);
  if (config.endereco_novo !== undefined) cfgGravar.endereco_novo = txtEnd(config.endereco_novo);
  if (config.endereco_novo_desde !== undefined) cfgGravar.endereco_novo_desde = _lemDia_(config.endereco_novo_desde) === null ? '' : String(config.endereco_novo_desde).trim();
  // 20.2: os dois e-mails ao profissional (so mudam quando a tela os manda; ligar exige a conta que pode recebe-los)
  if (config.email_status_pendente !== undefined || config.email_agenda_amanha !== undefined) {
    var podeEmailProf = _stpDisponivel_(profissionalId);
    if (config.email_status_pendente !== undefined) cfgGravar.email_status_pendente = (String(config.email_status_pendente).toLowerCase() === 'sim' && podeEmailProf) ? 'Sim' : 'Nao';
    if (config.email_agenda_amanha !== undefined) cfgGravar.email_agenda_amanha = (String(config.email_agenda_amanha).toLowerCase() === 'sim' && podeEmailProf) ? 'Sim' : 'Nao';
  }
  if (config.email_agenda_hora !== undefined && _stpHoraValida_(config.email_agenda_hora)) cfgGravar.email_agenda_hora = String(config.email_agenda_hora);
  // 14.20: politica de cobranca (so muda quando a tela a manda)
  if (config.prazo_cancelar_horas !== undefined && parseInt(config.prazo_cancelar_horas, 10) >= 1 && parseInt(config.prazo_cancelar_horas, 10) <= 168) cfgGravar.prazo_cancelar_horas = parseInt(config.prazo_cancelar_horas, 10);
  if (config.confirmar_abre_horas !== undefined && parseInt(config.confirmar_abre_horas, 10) >= 1 && parseInt(config.confirmar_abre_horas, 10) <= 168) cfgGravar.confirmar_abre_horas = parseInt(config.confirmar_abre_horas, 10); // 14.26.1
  if (config.agendar_primeiro !== undefined && AGENDAR_PRIMEIRO_RE.test(String(config.agendar_primeiro))) cfgGravar.agendar_primeiro = String(config.agendar_primeiro);
  if (config.agendar_ultimo !== undefined && AGENDAR_ULTIMO_RE.test(String(config.agendar_ultimo))) cfgGravar.agendar_ultimo = String(config.agendar_ultimo);
  ['cobrar_falta', 'cobrar_cancel_fora', 'cobrar_cancel_dentro'].forEach(function (k) {
    if (config[k] !== undefined) cfgGravar[k] = String(config[k]).toLowerCase() === 'sim' ? 'Sim' : 'Nao';
  });
  if (config.ia_modo_padrao !== undefined) cfgGravar.ia_modo_padrao = config.ia_modo_padrao === 'segundo_plano' ? 'segundo_plano' : 'agora'; // 21.4.5
  for (var chave in cfgGravar) {
    var valorTxt = (chave === 'endereco' || chave === 'endereco_novo' || chave === 'endereco_novo_desde' || chave === 'email_agenda_hora' || chave === 'ia_modo_padrao') ? _lemCelula_(cfgGravar[chave]) : _celulaSegura_(String(cfgGravar[chave])); // 18.2; 14.5: endereco e texto literal
    if (chavesExistentes[chave]) {
      abaCfg.getRange(chavesExistentes[chave], 2).setValue(valorTxt);
    } else {
      abaCfg.appendRow([chave, valorTxt]);
    }
  }


  // 4. Gravar Grade_Horarios (substitui linhas de dados pelo estado atual)
  var abaGrade = _gradeObterOuCriarAba_(controle, GRADE_ABA_HORARIOS,
    ['dia_semana', 'hora_inicio', 'hora_fim', 'modalidade', 'ativo', 'locais']);
  // 14.39: a coluna `locais` (a sexta) nasce nas abas antigas no primeiro Salvar
  if (String(abaGrade.getRange(1, 1, 1, 6).getDisplayValues()[0][5] || '').trim() !== 'locais') { abaGrade.getRange(1, 6).setNumberFormat('@'); abaGrade.getRange(1, 6).setValue('locais'); }
  var ultimaLinha = abaGrade.getLastRow();
  if (ultimaLinha > 1) {
    abaGrade.getRange(2, 1, ultimaLinha - 1, 6).clearContent();
  }
  if (grade.length > 0) {
    var linhas = grade.map(function (g) {
      return [
        String(g.dia_semana),
        String(g.hora_inicio),
        String(g.hora_fim),
        String(g.modalidade),
        _celulaSegura_(String(g.ativo || 'sim')), // 18.2: unico campo da grade sem validacao de formato
        (g.locais || []).join(' ') // 14.39: ids ja conferidos contra a lista de locais
      ];
    });
    var destino = abaGrade.getRange(2, 1, linhas.length, 6);
    destino.setNumberFormat('@'); // garante texto puro mesmo em abas antigas
    destino.setValues(linhas);
  }

  return { ok: true, mensagem: 'Grade de atendimento salva.', total_janelas: grade.length };
}


// ============================================================
// BACKUP E MONITORAMENTO (Pacote E3)
// ============================================================
//
// Nada aqui passa pelo doPost. O backup roda SOB DEMANDA (rodarBackupAgora,
// indicado pelo Code antes de mudanca com risco de perda — decisao do
// usuario de 30/09); so o monitor roda por gatilho de tempo, 1x ao dia.
// Gatilhos executam o codigo HEAD do projeto, por isso o E3 faz so
// `clasp push`, sem deploy do web app. Nenhuma acao do doPost muda de
// contrato (o ping so ganha campos).
//
// Erros usam console.error (severidade ERROR no Cloud Logging, coerente
// com exceptionLogging: STACKDRIVER) e nunca carregam conteudo clinico —
// so nome de planilha e mensagem da excecao. Mensagens informativas usam
// Logger.log, o padrao do resto do arquivo.
//
// REGRA DE OURO, decidida em 30/09 depois de duas revisoes adversariais:
// backup que falha NAO pode parecer saudavel. Em ordem de importancia:
//   1. toda fonte que DEVIA existir e conferida contra uma expectativa
//      independente (a lista de pacientes da Controle), nao contra o que o
//      proprio backup conseguiu enumerar;
//   2. subpasta obrigatoria ausente e ERRO, nao "nada a copiar";
//   3. nome de destino repetido na mesma execucao e ERRO, nunca "ja estava
//      copiado" — senao um arquivo que nunca foi copiado entra na conta;
//   4. a retencao SO roda quando o backup do dia fechou limpo, e o texto do
//      log e o e-mail sao montados DEPOIS dela, para nao mentirem;
//   5. falha total lanca excecao; falha parcial manda e-mail, e se o e-mail
//      nao sair, lanca tambem.
// Na duvida o pacote guarda dados a mais e grita, nunca apaga em silencio.

var ABA_BACKUPS = 'Backups';
var HEADERS_BACKUPS = ['data_hora', 'arquivos', 'erros', 'duracao_s', 'detalhe'];

// Quantas copias de backup ficam guardadas (as mais recentes). A limpeza
// so roda quando o backup do dia fechou limpo. Decisao do usuario (30/09).
var E3_RETENCAO_COPIAS = 5;

// URL da implantacao de PRODUCAO (@26). E a mesma constante APPS_SCRIPT_URL
// de index-dev.html e admin.html: se a implantacao mudar, os tres pontos
// mudam juntos (o index.html so redireciona desde 07/10/2026). Publica por decisao do usuario (28/09).
var E3_PING_URL = 'https://script.google.com/macros/s/AKfycbx7kHrVq7KizCWCVeEhTpsBFcU36Vc1zUBWF1AuJxdPD3iO5K4LIPuZs2vXXr1OK94eAg/exec';

// Propriedade do script que guarda a hora do ultimo aviso por e-mail
// (limite de 1 e-mail por hora). Nenhum segredo vive aqui.
var E3_PROP_ULTIMO_AVISO = 'e3_ultimo_aviso_ping';

// Subpastas de paciente na pasta do profissional. `Pacientes` e OBRIGATORIA
// (cadastrarProfissional sempre cria, e cadastrarPaciente devolve erro sem
// ela); `Pacientes_Desativados` so nasce na primeira desativacao.
var E3_SUBPASTAS_PACIENTE = [
  { nome: 'Pacientes', obrigatoria: true },
  { nome: 'Pacientes_Desativados', obrigatoria: false }
];

// Separador entre o prefixo e o nome original no arquivo de backup. NAO
// pertence ao alfabeto das siglas (/^[A-Z0-9_]+$/), logo a primeira
// ocorrencia delimita o prefixo sem ambiguidade — ao contrario de '_'.
var E3_SEPARADOR = ' - ';


// ------------------------------------------------------------
// Funcoes puras (testadas em Node antes do clasp push)
// ------------------------------------------------------------

/**
 * Nome da pasta do dia, AAAA-MM-DD.
 *
 * Nao usa Utilities.formatDate de proposito: precisa ser pura para rodar
 * em Node no teste. O appsscript.json fixa timeZone America/Sao_Paulo, e
 * os metodos de Date no Apps Script respeitam o fuso do projeto — logo
 * getFullYear/getMonth/getDate ja devolvem a data civil de Sao Paulo.
 */
function nomeDaPastaDoDia(data) {
  var a = data.getFullYear();
  var m = data.getMonth() + 1;
  var d = data.getDate();
  return a + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);
}

/**
 * Dada a lista de nomes de subpasta de Backups/, devolve as que EXCEDEM as
 * `manter` DATAS mais recentes. Vale `AAAA-MM-DD` e, desde o 18.2.1,
 * `AAAA-MM-DD_<sufixo>` (copia extra daquele dia, feita antes de um pacote):
 * a ordem e pela data, e as pastas com sufixo saem junto com a do mesmo dia.
 *
 * Nome que nao comece exatamente por AAAA-MM-DD (sozinho ou seguido de `_`)
 * e ignorado: pasta que nao foi criada pelo backup nunca vai para a lixeira.
 * Uma pasta com nome de data criada a mao pelo usuario conta como copia — nao
 * ha como distinguir pelo nome, e isso esta registrado no relatorio do pacote.
 */
function pastasExcedentes(lista, manter) {
  var n = Number(manter);
  if (!isFinite(n) || n < 1) return [];
  var porData = {};
  for (var i = 0; i < lista.length; i++) {
    var nome = String(lista[i]);
    var m = /^([0-9]{4}-[0-9]{2}-[0-9]{2})(_.+)?$/.exec(nome);
    if (!m) continue;
    (porData[m[1]] = porData[m[1]] || []).push(nome);
  }
  var datas = Object.keys(porData).sort(); // crescente: mais antigas primeiro
  if (datas.length <= n) return [];
  var saem = [];
  datas.slice(0, datas.length - n).forEach(function (d) { saem = saem.concat(porData[d].sort()); });
  return saem;
}

/**
 * Nome do arquivo dentro da pasta do dia: `<prefixo> - <nome original>`.
 *
 * A pasta do dia e plana e toda Controle se chama "Clinica VMC - Controle"
 * (NOME_CONTROLE): sem prefixo a restauracao com mais de um profissional
 * fica ambigua, e duas Controles colidiriam. O prefixo tambem torna o nome
 * de destino previsivel, que e o que permite a idempotencia.
 *
 * O prefixo vazio (so a planilha global) mantem o nome original. Quem
 * chama no caminho do profissional passa a sigla ou, se ela faltar, o
 * profissional_id — nunca vazio.
 */
function nomeDoBackup(prefixo, nomeOriginal) {
  var p = String(prefixo == null ? '' : prefixo).trim();
  var nome = String(nomeOriginal == null ? '' : nomeOriginal);
  return p ? p + ' - ' + nome : nome;
}

/**
 * Corta um texto em `max` caracteres.
 */
function e3Truncar(texto, max) {
  var t = String(texto == null ? '' : texto);
  return t.length <= max ? t : t.slice(0, max);
}

/**
 * Monta o texto da coluna `detalhe`: o resumo da falta na frente, depois a
 * lista de erros. Chamada DEPOIS da retencao, para nao congelar um texto
 * que a retencao ainda pode contradizer.
 */
function detalheDoBackup(faltam, esperados, detalhes) {
  var texto = detalhes.join(' | ');
  if (faltam > 0) {
    var resumo = 'faltam ' + faltam + ' de ' + esperados + ' arquivo(s) na pasta do dia';
    texto = texto ? resumo + ' | ' + texto : resumo;
  }
  return texto;
}


// ------------------------------------------------------------
// Auxiliares de Drive, de log e de aviso
// ------------------------------------------------------------

/**
 * Pasta raiz clinica-vmc = pai da planilha global Sistema_VMC.
 * Mesmo caminho usado em cadastrarProfissional: nenhum ID de pasta
 * hardcoded no backend.
 */
function _e3PastaRaiz_() {
  var pastasPai = DriveApp.getFileById(SISTEMA_VMC_ID).getParents();
  if (!pastasPai.hasNext()) {
    throw new Error('Nao consegui localizar a pasta raiz clinica-vmc');
  }
  return pastasPai.next();
}

/**
 * Subpasta de nome dado, criando se faltar.
 */
function _e3ObterOuCriarPasta_(pastaPai, nome) {
  var iter = pastaPai.getFoldersByName(nome);
  return iter.hasNext() ? iter.next() : pastaPai.createFolder(nome);
}

/**
 * E-mail do dono do script. Nunca vem de codigo.
 */
function _e3EmailDoDono_() {
  try {
    return Session.getEffectiveUser().getEmail() || '';
  } catch (e) {
    return '';
  }
}

/**
 * Aba Backups garantida, no padrao _garantirColunasX_(): cria a aba se
 * faltar e garante CADA coluna de HEADERS_BACKUPS pelo NOME, inclusive em
 * aba que ja existia sem cabecalho ou com cabecalho incompleto.
 *
 * Devolve { aba, cabecalhos } — a gravacao e sempre por nome, nunca por
 * posicao (regra dura do projeto).
 */
function _e3GarantirAbaBackups_(planilha) {
  var aba = planilha.getSheetByName(ABA_BACKUPS);
  if (!aba) {
    aba = planilha.insertSheet(ABA_BACKUPS);
    aba.getRange(1, 1, 1, HEADERS_BACKUPS.length).setValues([HEADERS_BACKUPS]);
    aba.setFrozenRows(1);
    aba.getRange(1, 1, 1, HEADERS_BACKUPS.length).setFontWeight('bold');
    return { aba: aba, cabecalhos: HEADERS_BACKUPS.slice() };
  }

  var ultima = aba.getLastColumn();
  var header = ultima > 0 ? aba.getRange(1, 1, 1, ultima).getValues()[0] : [];
  for (var i = 0; i < header.length; i++) header[i] = String(header[i]).trim();

  HEADERS_BACKUPS.forEach(function (col) {
    if (header.indexOf(col) === -1) {
      ultima++;
      aba.getRange(1, ultima).setValue(col).setFontWeight('bold');
      header.push(col);
    }
  });
  if (aba.getFrozenRows() < 1) aba.setFrozenRows(1);
  return { aba: aba, cabecalhos: header };
}

/**
 * Grava uma linha por execucao na aba Backups, montando a linha pelo NOME
 * do cabecalho (padrao das linhas de cadastro deste arquivo).
 */
function _e3RegistrarBackup_(inicio, arquivos, erros, detalhe) {
  try {
    var planilha = _abrirPlanilha_(SISTEMA_VMC_ID);
    var g = _e3GarantirAbaBackups_(planilha);
    var duracao = Math.round((new Date().getTime() - inicio.getTime()) / 1000);

    var valores = {
      data_hora: Utilities.formatDate(inicio, 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm:ss'),
      arquivos: arquivos,
      erros: erros,
      duracao_s: duracao,
      detalhe: _celulaSegura_(e3Truncar(detalhe, 2000)) // trava unica do 18.2 (o E3 tinha uma versao local)
    };

    var linha = [];
    for (var i = 0; i < g.cabecalhos.length; i++) {
      var col = g.cabecalhos[i];
      linha.push(Object.prototype.hasOwnProperty.call(valores, col) ? valores[col] : '');
    }
    _comTrava_(function () { g.aba.appendRow(linha); }); // 18.10: escrita em planilha na trava
  } catch (e) {
    console.error('E3 backup: nao consegui registrar na aba Backups: ' + String(e));
  }
}

/**
 * E-mail ao dono quando o backup nao fechou limpo.
 * Sem limite por hora: o backup e sob demanda (sem gatilho), e cada falha
 * deve avisar.
 *
 * `retencaoRodou` e passado de fora: o texto nao pode afirmar que nada foi
 * apagado quando a retencao rodou e falhou no meio.
 */
function _e3AvisarBackup_(inicio, esperados, presentes, detalhes, retencaoRodou) {
  var dono = _e3EmailDoDono_();
  if (!dono) {
    console.error('E3 backup: sem e-mail do dono; aviso de falha nao enviado.');
    return false;
  }
  var quando = Utilities.formatDate(inicio, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss');
  var sobreRetencao = retencaoRodou
    ? 'A retenção (5 cópias mais recentes) JÁ havia rodado nesta execução quando o erro apareceu: confira na ' +
      'lixeira do Drive se alguma pasta de backup foi apagada e restaure se precisar.'
    : 'A retenção (5 cópias mais recentes) NÃO rodou nesta execução: nenhuma cópia antiga foi apagada.';

  var texto =
    'O backup não fechou limpo.\n\n' +
    'Hora (America/Sao_Paulo): ' + quando + '\n' +
    'Arquivos esperados: ' + esperados + '\n' +
    'Arquivos presentes na pasta do dia: ' + presentes + '\n' +
    'Erros: ' + detalhes.length + '\n\n' +
    'Detalhe (nomes de planilha e mensagens de erro, sem conteúdo de paciente):\n' +
    e3Truncar(detalhes.join('\n'), 3000) + '\n\n' +
    sobreRetencao + '\n' +
    'Confira a aba Backups da Sistema_VMC e a página Execuções do projeto.';
  try {
    MailApp.sendEmail({
      to: dono,
      subject: 'COGNIATIVO - backup com falha',
      body: texto,
      name: 'COGNIATIVO'
    });
    return true;
  } catch (e) {
    console.error('E3 backup: falha ao enviar o e-mail de aviso: ' + String(e));
    return false;
  }
}

/**
 * Copia um File para a pasta do dia com o nome de destino dado, SE ele
 * ainda nao estiver la. Idempotente entre execucoes do mesmo dia.
 *
 * `usados` acumula os nomes de destino JA tratados NESTA execucao: nome
 * repetido e colisao (dois arquivos diferentes disputando o mesmo destino)
 * e vira ERRO, nunca "ja estava copiado" — sem isso, um arquivo que nunca
 * foi copiado entraria na contagem de presentes.
 *
 * Devolve { ok, novo } — `novo:false` com `ok:true` significa "copiado por
 * uma execucao anterior de hoje".
 */
function _e3CopiarSeFaltar_(arquivo, pastaDia, nomeDestino, usados) {
  try {
    if (Object.prototype.hasOwnProperty.call(usados, nomeDestino)) {
      console.error('E3 backup: nome de destino repetido nesta execucao: "' + nomeDestino + '".');
      return { ok: false, novo: false,
               erro: 'nome de destino repetido nesta execucao: ' + nomeDestino };
    }
    usados[nomeDestino] = true;

    if (pastaDia.getFilesByName(nomeDestino).hasNext()) {
      return { ok: true, novo: false, nome: nomeDestino };
    }
    arquivo.makeCopy(nomeDestino, pastaDia);
    return { ok: true, novo: true, nome: nomeDestino };
  } catch (e) {
    console.error('E3 backup: falha ao copiar "' + nomeDestino + '": ' + String(e));
    return { ok: false, novo: false, erro: nomeDestino + ': ' + String(e) };
  }
}

/**
 * Idem, para um arquivo identificado por ID.
 */
function _e3CopiarPorIdSeFaltar_(id, pastaDia, prefixo, usados) {
  try {
    var arquivo = DriveApp.getFileById(id);
    return _e3CopiarSeFaltar_(arquivo, pastaDia,
                              nomeDoBackup(prefixo, arquivo.getName()), usados);
  } catch (e) {
    console.error('E3 backup: falha ao abrir o arquivo ' + id + ': ' + String(e));
    return { ok: false, novo: false, erro: 'id ' + id + ': ' + String(e) };
  }
}

/**
 * Quantos pacientes a Controle do profissional declara (linhas com sigla).
 * E a expectativa INDEPENDENTE contra a qual o numero de planilhas
 * encontradas no Drive e conferido: sem ela, `esperados` seria apenas o que
 * o backup conseguiu enumerar, e arquivo-fonte ausente passaria batido.
 *
 * Devolve -1 quando nao foi possivel apurar (a conferencia e omitida e o
 * motivo vai para o detalhe).
 */
function _e3PacientesDeclarados_(controle) {
  try {
    var linhas = lerAbaComoObjetos(controle, ABA_PACIENTES);
    var n = 0;
    for (var i = 0; i < linhas.length; i++) {
      if (String(linhas[i].sigla || '').trim()) n++;
    }
    return n;
  } catch (e) {
    console.error('E3 backup: nao consegui contar os pacientes da Controle: ' + String(e));
    return -1;
  }
}


// ------------------------------------------------------------
// backupSobDemanda_ — copia sob demanda, guardando as ultimas 5
// ------------------------------------------------------------

/**
 * Copia a Sistema_VMC, a Controle de CADA profissional (ativo ou nao) e
 * cada planilha de paciente (ativa e desativada) para
 * Backups/AAAA-MM-DD/ dentro da pasta clinica-vmc.
 *
 * Escopo sem filtro por decisao do usuario de 30/09: desativar um
 * profissional preserva os dados de proposito (ver desativarProfissional,
 * "mantemos historico"), e o status e o docs/arquitetura.md mandam copiar
 * "cada Controle e cada planilha de paciente", sem qualificador.
 *
 * Roda SOB DEMANDA, pelo involucro rodarBackupAgora, quando o Code
 * indica (mudanca com risco de perda). Nao ha gatilho de backup.
 * Lanca excecao em falha TOTAL e em falha parcial sem e-mail, para o Apps
 * Script avisar o dono.
 */
function backupSobDemanda_() {
  var inicio = new Date();
  var hoje = nomeDaPastaDoDia(inicio);
  var esperados = 0;   // arquivos que este backup DEVIA ter na pasta do dia
  var novos = 0;       // copiados agora
  var jaTinha = 0;     // copiados por execucao anterior de hoje
  var detalhes = [];
  var usados = {};     // nomes de destino tratados nesta execucao

  function contar(res) {
    esperados++;
    if (!res.ok) { detalhes.push(res.erro); return; }
    if (res.novo) novos++; else jaTinha++;
  }

  function falhar(msg) {
    detalhes.push(msg);
    console.error('E3 backup: ' + msg);
  }

  var pastaBackups, pastaDia;
  try {
    pastaBackups = _e3ObterOuCriarPasta_(_e3PastaRaiz_(), 'Backups');
    pastaDia = _e3ObterOuCriarPasta_(pastaBackups, hoje);
  } catch (e) {
    console.error('E3 backup: pasta de destino indisponivel: ' + String(e));
    _e3RegistrarBackup_(inicio, 0, 1, 'pasta de destino: ' + String(e));
    _e3AvisarBackup_(inicio, 0, 0, ['pasta de destino: ' + String(e)], false);
    throw new Error('E3 backup: pasta de destino indisponivel.');
  }

  // 1. Planilha global (sem prefixo: nao pertence a nenhum profissional)
  contar(_e3CopiarPorIdSeFaltar_(SISTEMA_VMC_ID, pastaDia, '', usados));

  // 2. Cada profissional: Controle + planilhas de pacientes
  var profs = [];
  try {
    profs = lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_PROFISSIONAIS);
  } catch (e) {
    falhar('aba ' + ABA_PROFISSIONAIS + ': ' + String(e));
  }

  // Lista vazia e ERRO, nao "nada a fazer": lerAbaComoObjetos devolve []
  // sem excecao quando a aba nao existe ou foi renomeada.
  if (profs.length === 0) {
    falhar('aba ' + ABA_PROFISSIONAIS + ' vazia ou inacessivel: nenhum profissional lido');
  }

  for (var i = 0; i < profs.length; i++) {
    var prof = profs[i];
    var idProf = String(prof.profissional_id || '(sem id)');
    var siglaProf = String(prof.sigla || '').trim();

    // O prefixo nunca fica vazio: sem sigla, cai no profissional_id, senao
    // duas Controles colidiriam no mesmo nome de destino.
    var prefixo = siglaProf || idProf;
    if (!siglaProf) {
      falhar(idProf + ': sem sigla na aba ' + ABA_PROFISSIONAIS +
             ' (prefixo do backup caiu no profissional_id)');
    }

    if (!prof.pasta_drive_id) {
      falhar(idProf + ': sem pasta_drive_id — Controle e pacientes NAO entraram no backup');
      continue;
    }

    var pastaProf;
    try {
      pastaProf = DriveApp.getFolderById(prof.pasta_drive_id);
    } catch (e) {
      falhar(idProf + ' pasta inacessivel (Controle e pacientes NAO entraram): ' + String(e));
      continue;
    }

    // 2a. Controle do profissional
    var controle = null;
    try {
      var iterCtrl = pastaProf.getFilesByName(NOME_CONTROLE);
      if (iterCtrl.hasNext()) {
        var arqCtrl = iterCtrl.next();
        contar(_e3CopiarSeFaltar_(arqCtrl, pastaDia,
                                  nomeDoBackup(prefixo, NOME_CONTROLE), usados));
        try {
          controle = _abrirPlanilha_(arqCtrl.getId());
        } catch (e) {
          falhar(idProf + ': Controle copiada mas ilegivel para conferencia: ' + String(e));
        }
      } else {
        esperados++;
        falhar(idProf + ': Controle nao encontrada na pasta do profissional');
      }
    } catch (e) {
      esperados++;
      falhar(idProf + ' Controle: ' + String(e));
    }

    // 2b. Pacientes/ (obrigatoria) e Pacientes_Desativados/ (opcional)
    var encontradas = 0;
    for (var s = 0; s < E3_SUBPASTAS_PACIENTE.length; s++) {
      var sub = E3_SUBPASTAS_PACIENTE[s];
      try {
        var iterSub = pastaProf.getFoldersByName(sub.nome);
        var achouPasta = false;
        // Pode existir mais de uma pasta com o mesmo nome: varre TODAS.
        while (iterSub.hasNext()) {
          achouPasta = true;
          var arquivos = iterSub.next().getFiles();
          while (arquivos.hasNext()) {
            var arq = arquivos.next();
            contar(_e3CopiarSeFaltar_(arq, pastaDia,
                                      nomeDoBackup(prefixo, arq.getName()), usados));
            encontradas++;
          }
        }
        if (!achouPasta && sub.obrigatoria) {
          falhar(idProf + ': subpasta ' + sub.nome + ' nao encontrada — nenhuma planilha de ' +
                 'paciente deste profissional entrou no backup');
        }
      } catch (e) {
        falhar(idProf + ' ' + sub.nome + ' (enumeracao interrompida): ' + String(e));
      }
    }

    // 2c. Conferencia contra a expectativa INDEPENDENTE da Controle
    if (controle) {
      var declarados = _e3PacientesDeclarados_(controle);
      if (declarados < 0) {
        falhar(idProf + ': nao foi possivel conferir o numero de pacientes da Controle');
      } else if (encontradas < declarados) {
        esperados += (declarados - encontradas);
        falhar(idProf + ': a Controle declara ' + declarados + ' paciente(s) e o Drive tem ' +
               encontradas + ' planilha(s) — ' + (declarados - encontradas) + ' fonte(s) ausente(s)');
      }
    }
  }

  var presentes = novos + jaTinha;
  var faltam = esperados - presentes;
  // Toda falta deveria nascer de um erro ja registrado. Falta sem erro e bug
  // de contagem deste proprio bloco: essa sim e erro novo.
  if (faltam > 0 && detalhes.length === 0) {
    falhar('contagem inconsistente: faltam ' + faltam + ' de ' + esperados +
           ' arquivo(s) sem erro registrado');
  }

  // 3. Retencao: SO com o backup do dia fechado limpo. Na duvida guarda.
  var limpoAntes = detalhes.length === 0 && presentes > 0 && faltam === 0;
  var retencaoRodou = false;
  if (limpoAntes) {
    retencaoRodou = true;
    try {
      var nomes = [];
      var iterTodas = pastaBackups.getFolders();
      while (iterTodas.hasNext()) nomes.push(iterTodas.next().getName());
      var velhas = pastasExcedentes(nomes, E3_RETENCAO_COPIAS);
      for (var v = 0; v < velhas.length; v++) {
        try {
          var iterVelha = pastaBackups.getFoldersByName(velhas[v]);
          while (iterVelha.hasNext()) iterVelha.next().setTrashed(true);
        } catch (e) {
          falhar('retencao ' + velhas[v] + ': ' + String(e));
        }
      }
      if (velhas.length) Logger.log('E3 backup: ' + velhas.length + ' pasta(s) antiga(s) na lixeira.');
    } catch (e) {
      falhar('retencao: ' + String(e));
    }
  } else {
    Logger.log('E3 backup: retencao NAO rodou (backup do dia com pendencia). Nada foi apagado.');
  }

  // 4. Texto e veredito montados DEPOIS da retencao, para nao mentirem
  var detalheTexto = detalheDoBackup(faltam, esperados, detalhes);
  var limpo = detalhes.length === 0 && presentes > 0 && faltam === 0;

  _e3RegistrarBackup_(inicio, presentes, detalhes.length, detalheTexto);
  Logger.log('E3 backup: ' + presentes + '/' + esperados + ' arquivo(s) em Backups/' + hoje +
             '/ (' + novos + ' novo(s), ' + jaTinha + ' de execucao anterior de hoje), ' +
             detalhes.length + ' erro(s); retencao ' + (retencaoRodou ? 'rodou' : 'NAO rodou') + '.');

  // 5. Avisar o dono: e-mail em qualquer falha, excecao quando o aviso nao
  //    basta (falha total) ou quando o proprio aviso nao saiu
  var emailEnviado = false;
  if (detalhes.length > 0) {
    emailEnviado = _e3AvisarBackup_(inicio, esperados, presentes, detalhes, retencaoRodou);
  }
  if (presentes === 0) {
    throw new Error('E3 backup: nenhum arquivo copiado (0 de ' + esperados + '). ' +
                    'Veja a aba Backups e o Cloud Logging.');
  }
  if (detalhes.length > 0 && !emailEnviado) {
    throw new Error('E3 backup: ' + detalhes.length + ' erro(s) e o aviso por e-mail nao saiu. ' +
                    'Veja a aba Backups e o Cloud Logging.');
  }

  return {
    ok: limpo,
    esperados: esperados,
    presentes: presentes,
    novos: novos,
    ja_existiam: jaTinha,
    erros: detalhes.length,
    retencao_rodou: retencaoRodou,
    pasta: hoje
  };
}


// ============================================================
// Pacote 19.2.1 — PLANO DE LEMBRETES (22/11/2026)
// ============================================================
// Aba `Lembretes` na Controle do profissional: uma linha por item do plano de um paciente
// (o que lembrar, recorrencia, periodo, hora). Nasce no primeiro item gravado, so pelo
// cabecalho. Toda celula e TEXTO LITERAL (apostrofo) e a leitura e por getDisplayValues:
// o Sheets nao retipa data nem hora (licao 105), e a regra de datas trabalha so com
// 'AAAA-MM-DD' e 'HH:mm' — nenhum Date de celula, nenhum fuso no caminho.
//   id                  identificador do item (vem do cliente; salvar de novo o mesmo id = editar)
//   sigla               paciente
//   tipo                auto | escala | outro
//   instrumento         codigo da escala (chave de ESCALAS_MENU), so em `escala`
//   texto               texto livre, so em `outro` (19.2.2: aparece no Inicio do paciente, no e-mail e no WhatsApp)
//   recorrencia         agora | uma_vez | recorrente
//   periodicidade       diaria | semanal | quinzenal | mensal | dias_semana (so em `recorrente`)
//   dias_semana         '1,3,5' (0 = domingo), so em `dias_semana`
//   data_inicio / data_termino / hora   'AAAA-MM-DD' / 'AAAA-MM-DD' ou vazio / 'HH:mm'
//   ativo / encerrado_em                'Sim' | 'Nao' / 'AAAA-MM-DD HH:mm'
//   criado_em / criado_por / atualizado_em
//   ultimo_email_em     'AAAA-MM-DD HH:mm' do ultimo e-mail (um por item por dia)
//   ultimo_cumprido_em  'AAAA-MM-DD' do ultimo dia em que o paciente respondeu
// WhatsApp e e-mail valem sempre (decisao do usuario): nao ha coluna de canal.

var ABA_LEMBRETES = 'Lembretes';
var COLUNAS_LEMBRETES = ['id', 'sigla', 'tipo', 'instrumento', 'texto', 'recorrencia', 'periodicidade', 'dias_semana',
  'data_inicio', 'data_termino', 'hora', 'ativo', 'encerrado_em', 'criado_em', 'criado_por', 'atualizado_em',
  'ultimo_email_em', 'ultimo_cumprido_em'];
var LEMBRETES_DIA_MAX = 60;      // e-mails de lembrete por dia (cota propria; convites 20 e redefinicoes 10 ficam a parte)
var LEMBRETE_ATRASO_DIAS = 7;    // item de data unica ou ja terminado sai de "Atrasados" depois disto
var LEMBRETE_TEXTO_MAX = 200;

// Textos do e-mail de lembrete, aprovados pelo usuario em 22/11/2026.
// 19.2.2 (decisao do usuario, 22/11/2026): a SIGLA da escala (a chave do catalogo: PHQ-9, URICA-A...) e o texto do
// "Outro" entram no paragrafo do e-mail (EMAIL_LEMBRETE_COM_DETALHE). Assunto, titulo e previa continuam genericos
// (o assunto aparece na tela bloqueada). Sem sigla conhecida ou sem texto, vale o paragrafo generico de EMAIL_LEMBRETE.
var EMAIL_LEMBRETE = {
  auto: { assunto: 'Hora do seu registro no COGNIATIVO', titulo: 'Hora do seu registro', previa: 'Quando puder, registre como foi o seu dia.',
    paragrafo: 'Este é o lembrete que combinamos para hoje. Quando puder, registre como foi o seu dia: leva poucos minutos e ajuda a próxima sessão.',
    botao: 'Fazer o registro de hoje' },
  escala: { assunto: 'Há uma escala para você no COGNIATIVO', titulo: 'Uma escala para responder', previa: 'Quando puder, responda à escala combinada.',
    paragrafo: 'Este é o lembrete que combinamos para hoje. Há uma escala aberta para você em Escalas e Inventários; quando puder, responda.',
    botao: 'Abrir o COGNIATIVO' },
  metas: { assunto: 'Suas metas no COGNIATIVO', titulo: 'Atualizar suas metas', previa: 'Quando puder, registre como você está nas metas combinadas.',
    paragrafo: 'Este é o lembrete que combinamos para hoje. Quando puder, atualize como você está em relação às metas combinadas nas sessões.',
    botao: 'Atualizar metas' },
  outro: { assunto: 'Lembrete do COGNIATIVO', titulo: 'Lembrete de hoje', previa: 'Há um combinado para hoje.',
    paragrafo: 'Este é o lembrete que combinamos para hoje. O que foi combinado está no Início do COGNIATIVO.',
    botao: 'Abrir o COGNIATIVO' }
};
// [antes do detalhe, depois do detalhe]
var EMAIL_LEMBRETE_COM_DETALHE = {
  escala: ['Este é o lembrete que combinamos para hoje. Há uma escala aberta para você: ', '. Quando puder, responda.'],
  outro: ['Este é o lembrete que combinamos. Combinado de hoje: ', '']
};
var EMAIL_LEMBRETE_SOB_BOTAO = 'Abre o COGNIATIVO; se a sessão tiver expirado, é só entrar de novo.';
var EMAIL_LEMBRETE_AVISO = 'Este lembrete faz parte do plano combinado nas sessões. Para mudar o horário ou parar de receber, é só avisar.';

// ---------- regra de datas (funcoes puras: recebem a data, nunca leem o relogio) ----------

/** 'AAAA-MM-DD' -> numero do dia (dias desde 01/01/1970); null se nao for uma data que existe. */
function _lemDia_(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso === undefined || iso === null ? '' : iso).trim());
  if (!m) return null;
  var ano = +m[1], mes = +m[2], dia = +m[3];
  var n = Math.round(Date.UTC(ano, mes - 1, dia) / 86400000);
  var d = new Date(n * 86400000);
  return (d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia) ? n : null;
}

/** Numero do dia -> 'AAAA-MM-DD'. */
function _lemIso_(n) {
  var d = new Date(n * 86400000);
  var p = function (x) { return ('0' + x).slice(-2); };
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

/** Dia da semana do numero do dia: 0 = domingo (01/01/1970 foi quinta-feira). */
function _lemDiaDaSemana_(n) { return (((n + 4) % 7) + 7) % 7; }

/** '1, 3,5' -> [1, 3, 5] (so 0..6, sem repeticao, em ordem). */
function _lemDiasSemana_(v) {
  var visto = {}, lista = [];
  String(v === undefined || v === null ? '' : v).split(',').forEach(function (x) {
    var t = String(x).trim();
    if (!/^[0-6]$/.test(t) || visto[t]) return;
    visto[t] = true; lista.push(parseInt(t, 10));
  });
  return lista.sort();
}

/** 'H:mm' ou 'HH:mm' -> 'HH:mm'; '' se nao for hora. */
function _lemHora_(v) {
  var m = /^(\d{1,2}):(\d{2})/.exec(String(v === undefined || v === null ? '' : v).trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return '';
  return ('0' + m[1]).slice(-2) + ':' + m[2];
}

function _lemAtivo_(item) { return String(item.ativo === undefined || item.ativo === null ? '' : item.ativo).trim().toLowerCase() !== 'nao'; }

/**
 * O item esta previsto para o dia `iso`? Olha so inicio, termino (inclusive) e periodicidade;
 * quem chama decide o que fazer com item encerrado.
 *   agora / uma_vez  so na data de inicio
 *   diaria           todo dia
 *   semanal          a cada 7 dias a partir do inicio (mesmo dia da semana)
 *   quinzenal        a cada 14 dias a partir do inicio
 *   mensal           mesmo dia do mes do inicio; em mes mais curto, o ultimo dia do mes
 *   dias_semana      nos dias da semana escolhidos
 */
function _lembreteOcorre_(item, iso) {
  var d = _lemDia_(iso), ini = _lemDia_(item.data_inicio);
  if (d === null || ini === null || d < ini) return false;
  if (item.recorrencia !== 'recorrente') return d === ini;
  var fim = _lemDia_(item.data_termino);
  if (fim !== null && d > fim) return false;
  if (item.periodicidade === 'diaria') return true;
  if (item.periodicidade === 'semanal') return (d - ini) % 7 === 0;
  if (item.periodicidade === 'quinzenal') return (d - ini) % 14 === 0;
  if (item.periodicidade === 'mensal') {
    var alvo = new Date(ini * 86400000).getUTCDate();
    var dia = new Date(d * 86400000);
    var ultimoDoMes = new Date(Date.UTC(dia.getUTCFullYear(), dia.getUTCMonth() + 1, 0)).getUTCDate();
    return dia.getUTCDate() === Math.min(alvo, ultimoDoMes);
  }
  if (item.periodicidade === 'dias_semana') return _lemDiasSemana_(item.dias_semana).indexOf(_lemDiaDaSemana_(d)) !== -1;
  return false;
}

/** Ultima data prevista ANTES de `hojeIso` ('' se nao houve nos ultimos 31 dias — o maior intervalo e o mensal). */
function _lembreteUltimaAntes_(item, hojeIso) {
  var h = _lemDia_(hojeIso);
  if (h === null) return '';
  for (var k = 1; k <= 31; k++) {
    var iso = _lemIso_(h - k);
    if (_lembreteOcorre_(item, iso)) return iso;
  }
  return '';
}

/**
 * Situacao do item no dia `hojeIso`:
 *   hoje             previsto para hoje
 *   atrasado         '' ou a ultima data prevista antes de hoje que ficou sem resposta
 *   respondido_hoje  o paciente ja respondeu hoje
 *   email_hoje       '' ou 'HH:mm' do e-mail de hoje
 * "Outro" nunca fica atrasado (o sistema nao sabe se foi feito). Item de data unica ou ja
 * terminado sai dos atrasados depois de LEMBRETE_ATRASO_DIAS. Item encerrado nao aparece.
 */
function _lembreteSituacao_(item, hojeIso) {
  var s = { hoje: false, atrasado: '', respondido_hoje: false, email_hoje: '' };
  var h = _lemDia_(hojeIso);
  if (h === null || !_lemAtivo_(item)) return s;
  var cumprido = _lemDia_(String(item.ultimo_cumprido_em || '').slice(0, 10));
  s.hoje = _lembreteOcorre_(item, hojeIso);
  s.respondido_hoje = s.hoje && cumprido !== null && cumprido >= h;
  var enviado = String(item.ultimo_email_em || '');
  if (s.hoje && enviado.slice(0, 10) === hojeIso) s.email_hoje = _lemHora_(enviado.slice(11));
  if (item.tipo === 'outro') return s;
  var ultima = _lembreteUltimaAntes_(item, hojeIso);
  if (!ultima) return s;
  var u = _lemDia_(ultima);
  if (cumprido !== null && cumprido >= u) return s;
  var fim = _lemDia_(item.data_termino);
  var semProxima = item.recorrencia !== 'recorrente' || (fim !== null && fim < h);
  if (semProxima && h - u > LEMBRETE_ATRASO_DIAS) return s;
  s.atrasado = ultima;
  return s;
}

/** O e-mail do item vence agora? Previsto para hoje, hora ja passou, nao enviado hoje, paciente ainda nao respondeu hoje. */
function _lembreteEmailVence_(item, hojeIso, horaAgora) {
  if (!_lemAtivo_(item) || !_lembreteOcorre_(item, hojeIso)) return false;
  var hora = _lemHora_(item.hora);
  if (!hora || hora > horaAgora) return false;
  if (String(item.ultimo_email_em || '').slice(0, 10) === hojeIso) return false;
  if (String(item.ultimo_cumprido_em || '').slice(0, 10) === hojeIso) return false;
  return true;
}

/** O item ainda interessa a tela do plano? Ativo com data por vir (ou ha ate 7 dias); encerrado ha ate 7 dias. */
function _lembreteVigente_(item, hojeIso) {
  var h = _lemDia_(hojeIso);
  if (h === null) return true;
  var ref;
  if (!_lemAtivo_(item)) ref = _lemDia_(String(item.encerrado_em || '').slice(0, 10));
  else if (item.recorrencia !== 'recorrente') ref = _lemDia_(item.data_inicio);
  else { ref = _lemDia_(item.data_termino); if (ref === null) return true; }
  return ref !== null && h - ref <= LEMBRETE_ATRASO_DIAS;
}

/**
 * Confere o item que veio da tela e devolve so as colunas do plano. `comPlano` = false no
 * "lembrar agora" (so o que lembrar). As mensagens sao as aprovadas para a tela.
 */
function _lembreteValidar_(dados, comPlano) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var id = String(d.id === undefined || d.id === null ? '' : d.id).trim();
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, erro: 'Parametros incompletos' };
  var tipo = String(d.tipo || '').trim();
  var campos = { tipo: tipo, instrumento: '', texto: '', recorrencia: '', periodicidade: '', dias_semana: '', data_inicio: '', data_termino: '', hora: '' };
  if (tipo === 'escala') {
    campos.instrumento = String(d.instrumento || '').trim();
    if (!_idDaEscala_(campos.instrumento)) return { ok: false, erro: 'Escolha o que lembrar.' };
  } else if (tipo === 'outro') {
    campos.texto = String(d.texto === undefined || d.texto === null ? '' : d.texto).replace(/\s+/g, ' ').trim().slice(0, LEMBRETE_TEXTO_MAX);
    if (!campos.texto) return { ok: false, erro: 'Escreva o que foi combinado.' };
  } else if (tipo !== 'auto' && tipo !== 'metas') {
    return { ok: false, erro: 'Escolha o que lembrar.' };
  }
  if (!comPlano) return { ok: true, id: id, campos: campos };

  campos.recorrencia = d.recorrencia === 'recorrente' ? 'recorrente' : 'uma_vez';
  campos.data_inicio = String(d.data_inicio || '').trim();
  if (_lemDia_(campos.data_inicio) === null) return { ok: false, erro: 'Escolha a data.' };
  campos.hora = _lemHora_(d.hora);
  if (!campos.hora) return { ok: false, erro: 'Escolha o horário.' };
  if (campos.recorrencia === 'recorrente') {
    campos.periodicidade = String(d.periodicidade || '').trim();
    if (['diaria', 'semanal', 'quinzenal', 'mensal', 'dias_semana'].indexOf(campos.periodicidade) === -1) return { ok: false, erro: 'Parametros incompletos' };
    if (campos.periodicidade === 'dias_semana') {
      campos.dias_semana = _lemDiasSemana_(Array.isArray(d.dias_semana) ? d.dias_semana.join(',') : d.dias_semana).join(',');
      if (!campos.dias_semana) return { ok: false, erro: 'Escolha pelo menos um dia da semana.' };
    }
    campos.data_termino = String(d.data_termino || '').trim();
    if (campos.data_termino) {
      var fim = _lemDia_(campos.data_termino);
      if (fim === null || fim < _lemDia_(campos.data_inicio)) return { ok: false, erro: 'A data de término não pode ser antes do início.' };
    }
  }
  return { ok: true, id: id, campos: campos };
}

// ---------- aba, leitura e gravacao ----------

/** Data e hora de agora no fuso do consultorio: { data: 'AAAA-MM-DD', hora: 'HH:mm', carimbo: 'AAAA-MM-DD HH:mm' }. */
function _lemAgora_(quando) {
  var d = quando instanceof Date ? quando : new Date();
  var data = Utilities.formatDate(d, 'America/Sao_Paulo', 'yyyy-MM-dd');
  var hora = Utilities.formatDate(d, 'America/Sao_Paulo', 'HH:mm');
  return { data: data, hora: hora, carimbo: data + ' ' + hora };
}

/** Aba Lembretes da Controle; com `criar`, nasce (e ganha as colunas) no primeiro uso. Leitura nunca cria. */
function _lembretesAba_(controle, criar) {
  if (!controle) return null;
  var aba = controle.getSheetByName(ABA_LEMBRETES);
  if (!aba && criar) aba = controle.insertSheet(ABA_LEMBRETES);
  if (aba && criar) _garantirColunas_(aba, COLUNAS_LEMBRETES);
  return aba;
}

/** Itens da aba como objetos de texto (o que a celula mostra), com `__linha`. */
function _lembretesLer_(aba) {
  if (!aba) return [];
  var dados = _loteTomar_(aba); // 14.45
  if (!dados) { if (aba.getLastRow() < 2) return []; dados = aba.getDataRange().getDisplayValues(); }
  if (dados.length < 2) return [];
  var cab = dados[0], itens = [];
  for (var i = 1; i < dados.length; i++) {
    var o = { __linha: i + 1 };
    for (var j = 0; j < cab.length; j++) o[cab[j]] = String(dados[i][j] === undefined || dados[i][j] === null ? '' : dados[i][j]).trim();
    if (o.id) itens.push(o);
  }
  return itens;
}

/** Texto literal: toda celula nao vazia vai com apostrofo (nem data, nem hora, nem formula). */
function _lemCelula_(v) {
  var t = String(v === undefined || v === null ? '' : v);
  return t === '' ? '' : "'" + t;
}

/** Grava `campos` pelo nome do cabecalho: linha nova (`linha` = 0) ou so as colunas dadas de uma linha que existe. */
function _lembreteGravar_(aba, linha, campos) {
  var header = _garantirColunas_(aba, COLUNAS_LEMBRETES);
  if (!linha) {
    aba.appendRow(header.map(function (col) { return campos[col] !== undefined ? _lemCelula_(campos[col]) : ''; }));
    return;
  }
  for (var col in campos) {
    var i = header.indexOf(col);
    if (i >= 0) aba.getRange(linha, i + 1).setValue(_lemCelula_(campos[col]));
  }
}

/** Item como a tela do profissional o recebe. */
function _lembreteParaCliente_(item) {
  return { id: item.id, tipo: item.tipo, instrumento: item.instrumento, texto: item.texto,
    recorrencia: item.recorrencia, periodicidade: item.periodicidade, dias_semana: _lemDiasSemana_(item.dias_semana),
    data_inicio: item.data_inicio, data_termino: item.data_termino, hora: _lemHora_(item.hora),
    ativo: _lemAtivo_(item) ? 'Sim' : 'Nao', encerrado_em: item.encerrado_em, ultimo_email_em: item.ultimo_email_em };
}

/** Plano de um paciente para a tela do profissional: os itens vigentes, ativos primeiro, por hora. */
function _lembretesDoPaciente_(controle, sigla, hojeIso) {
  var alvo = _siglaChave_(sigla);
  return _lembretesLer_(_lembretesAba_(controle, false))
    .filter(function (i) { return _siglaChave_(i.sigla) === alvo && _lembreteVigente_(i, hojeIso); })
    .map(_lembreteParaCliente_)
    .sort(function (a, b) {
      if (a.ativo !== b.ativo) return a.ativo === 'Sim' ? -1 : 1;
      return a.hora < b.hora ? -1 : (a.hora > b.hora ? 1 : 0);
    });
}

/** Lembretes de hoje e atrasados de todos os pacientes da Controle, por sigla: { SIGLA: [ {...} ] }. */
function _lembretesDoInicio_(controle, hojeIso) {
  var mapa = {};
  _lembretesLer_(_lembretesAba_(controle, false)).forEach(function (item) {
    var s = _lembreteSituacao_(item, hojeIso);
    if (!s.hoje && !s.atrasado) return;
    var chave = _siglaChave_(item.sigla);
    (mapa[chave] = mapa[chave] || []).push({ id: item.id, tipo: item.tipo, instrumento: item.instrumento, texto: item.texto,
      hora: _lemHora_(item.hora), hoje: s.hoje, atrasado: s.atrasado, respondido_hoje: s.respondido_hoje, email_hoje: s.email_hoje });
  });
  return mapa;
}

/** Profissional do cracha + paciente dele + a Controle (sem abrir a planilha do paciente). */
function _lembreteAlvo_(s, siglaPaciente) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  var profId = auth.profissional.profissional_id;
  if (!siglaPaciente) return { ok: false, erro: 'Sigla do paciente e obrigatoria' };
  var paciente = buscarPaciente(siglaPaciente);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };
  if (paciente.__profissional_id !== profId) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var controle = abrirControleDoProfissional(profId);
  if (!controle) return { ok: false, erro: 'Controle do profissional não encontrada.' };
  return { ok: true, profissionalId: profId, paciente: paciente, controle: controle, sigla: String(paciente.sigla).trim(), nome: auth.profissional.nome_completo };
}

/**
 * Fecha a resposta de uma acao que gravou: `lembretes` = o plano do paciente (tela do paciente aberto) e
 * `inicio` = os itens de hoje e atrasados dele + o contato, como vao na lista do profissional — a tela
 * atualiza os blocos do Inicio sem nova chamada.
 */
function _lembreteResposta_(alvo, resp, hojeIso) {
  resp.lembretes = _lembretesDoPaciente_(alvo.controle, alvo.sigla, hojeIso);
  var itens = _estaAtivo_(alvo.paciente.ativo) ? (_lembretesDoInicio_(alvo.controle, hojeIso)[_siglaChave_(alvo.sigla)] || []) : [];
  resp.inicio = { lembretes: itens, telefone: normalizarTelefone(alvo.paciente.telefone), tem_email: !!normalizarEmail(alvo.paciente.email) };
  return resp;
}

/** Lembrete de escala abre a escala para o paciente (o lembrete nao pode apontar para um cadeado). Acrescenta o resultado em `resp`. */
function _lembreteAbrirEscala_(alvo, campos, resp) {
  if (campos.tipo !== 'escala') return;
  var estava = _escalasLiberadasLista_(alvo.paciente.escalas_liberadas).indexOf(_idDaEscala_(campos.instrumento)) !== -1;
  resp.escalas_liberadas = _abrirEscalaParaPaciente_(alvo.profissionalId, alvo.sigla, campos.instrumento);
  resp.escala_aberta = !estava;
}

// ---------- acoes do profissional ----------

/** Cria ou edita um item do plano (o `id` vem da tela: salvar de novo o mesmo id regrava as colunas do plano, nunca duplica). */
function profSalvarLembrete(s, siglaPaciente, dados) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var v = _lembreteValidar_(dados, true);
  if (!v.ok) return v;
  var aba = _lembretesAba_(alvo.controle, true);
  var agora = _lemAgora_();
  var existente = _lembretesLer_(aba).filter(function (i) { return i.id === v.id; })[0];
  var campos = {};
  for (var k in v.campos) campos[k] = v.campos[k];
  campos.atualizado_em = agora.carimbo;
  if (existente) {
    if (_siglaChave_(existente.sigla) !== _siglaChave_(alvo.sigla) || !_lemAtivo_(existente)) return { ok: false, erro: 'Lembrete não encontrado.' };
    _lembreteGravar_(aba, existente.__linha, campos);
  } else {
    campos.id = v.id; campos.sigla = alvo.sigla; campos.ativo = 'Sim';
    campos.criado_em = agora.carimbo; campos.criado_por = String(alvo.nome || '');
    _lembreteGravar_(aba, 0, campos);
  }
  var resp = { ok: true };
  _lembreteAbrirEscala_(alvo, v.campos, resp);
  return _lembreteResposta_(alvo, resp, agora.data);
}

/** Encerra um item: o paciente deixa de receber; a linha fica (o que ja foi enviado continua registrado). */
function profEncerrarLembrete(s, siglaPaciente, id) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var aba = _lembretesAba_(alvo.controle, false);
  var agora = _lemAgora_();
  var item = _lembretesLer_(aba).filter(function (i) { return i.id === String(id || '').trim(); })[0];
  if (!item || _siglaChave_(item.sigla) !== _siglaChave_(alvo.sigla)) return { ok: false, erro: 'Lembrete não encontrado.' };
  if (_lemAtivo_(item)) _lembreteGravar_(aba, item.__linha, { ativo: 'Nao', encerrado_em: agora.carimbo, atualizado_em: agora.carimbo });
  return _lembreteResposta_(alvo, { ok: true }, agora.data);
}

/**
 * "Lembrar agora": grava o item (data de hoje, hora de agora) e manda o e-mail na hora.
 * Saida: { ok, email_enviado, motivo ('' | sem_email | inativo | cota | falha), lembretes, inicio }.
 * Repetir o mesmo id nao manda o e-mail de novo.
 */
function profLembrarAgora(s, siglaPaciente, dados) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  if (dados && dados.enviar_id) return _lembreteEnviarAgora_(alvo, dados.enviar_id);
  var v = _lembreteValidar_(dados, false);
  if (!v.ok) return v;
  var aba = _lembretesAba_(alvo.controle, true);
  var agora = _lemAgora_();
  var existente = _lembretesLer_(aba).filter(function (i) { return i.id === v.id; })[0];
  if (existente) {
    if (_siglaChave_(existente.sigla) !== _siglaChave_(alvo.sigla)) return { ok: false, erro: 'Lembrete não encontrado.' };
    return _lembreteResposta_(alvo, { ok: true, duplicado: true, email_enviado: !!existente.ultimo_email_em, motivo: existente.ultimo_email_em ? '' : 'falha' }, agora.data);
  }
  var campos = {};
  for (var k in v.campos) campos[k] = v.campos[k];
  campos.id = v.id; campos.sigla = alvo.sigla; campos.ativo = 'Sim';
  campos.recorrencia = 'agora'; campos.data_inicio = agora.data; campos.hora = agora.hora;
  campos.criado_em = agora.carimbo; campos.criado_por = String(alvo.nome || ''); campos.atualizado_em = agora.carimbo;

  var motivo = _lembreteMandarEmail_(alvo, campos);
  if (!motivo) campos.ultimo_email_em = agora.carimbo;
  _lembreteGravar_(aba, 0, campos);

  var resp = { ok: true, email_enviado: !motivo, motivo: motivo };
  _lembreteAbrirEscala_(alvo, v.campos, resp);
  return _lembreteResposta_(alvo, resp, agora.data);
}

/** Manda o e-mail de um item ao paciente do `alvo`. Devolve o motivo de nao ter ido ('' = enviado | inativo | sem_email | sem_conexao | cota | falha). */
function _lembreteMandarEmail_(alvo, item) {
  var email = normalizarEmail(alvo.paciente.email);
  if (!_estaAtivo_(alvo.paciente.ativo)) return 'inativo';
  if (!email) return 'sem_email';
  if (!_emailPermitido_(alvo.profissionalId)) return 'sem_conexao'; // 14.10
  if (!_reservarEmail_('lembretes')) return 'cota';
  if (!_enviarEmail_(email, montarEmailLembrete(item.tipo, _lemPrimeiroNome_(alvo.paciente), _assinaturaDoProfissional_(alvo.profissionalId), _lembreteDetalhe_(item), _lembreteDestino_(item)), alvo.profissionalId)) return 'falha';
  return '';
}

/**
 * 19.2.3 — botao "E-mail" de um item do plano (`dados.enviar_id` em profLembrarAgora): manda agora o e-mail de um
 * item ativo que ja existe; nenhuma linha nova. A marca `ultimo_email_em` fica com a hora deste envio, entao o
 * gatilho nao manda o mesmo item de novo no mesmo dia. Saida igual a do "Lembrar agora".
 */
function _lembreteEnviarAgora_(alvo, id) {
  var aba = _lembretesAba_(alvo.controle, false);
  var agora = _lemAgora_();
  var item = _lembretesLer_(aba).filter(function (i) { return i.id === String(id || '').trim(); })[0];
  if (!item || _siglaChave_(item.sigla) !== _siglaChave_(alvo.sigla) || !_lemAtivo_(item)) return { ok: false, erro: 'Lembrete não encontrado.' };
  var motivo = _lembreteMandarEmail_(alvo, item);
  if (!motivo) _lembreteGravar_(aba, item.__linha, { ultimo_email_em: agora.carimbo });
  return _lembreteResposta_(alvo, { ok: true, email_enviado: !motivo, motivo: motivo }, agora.data);
}

// ---------- acao do paciente (so leitura) ----------

/**
 * O que esta combinado para os proximos 7 dias (hoje + 6): uma linha por item ativo, com a
 * proxima data prevista. Item ja respondido hoje passa para a data seguinte.
 * Saida: { ok, hoje, lembretes: [ { data, hora, tipo, instrumento, texto, recorrencia, periodicidade, dias_semana } ] }.
 */
function lerMeusLembretes(sigla) {
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };
  var controle = abrirControleDoProfissional(paciente.__profissional_id);
  var hoje = _lemAgora_().data, h = _lemDia_(hoje), alvo = _siglaChave_(sigla);
  var lista = [];
  _lembretesLer_(_lembretesAba_(controle, false)).forEach(function (item) {
    if (_siglaChave_(item.sigla) !== alvo || !_lemAtivo_(item)) return;
    var feitoHoje = String(item.ultimo_cumprido_em || '').slice(0, 10) === hoje && item.tipo !== 'outro';
    for (var k = feitoHoje ? 1 : 0; k < 7; k++) {
      var iso = _lemIso_(h + k);
      if (!_lembreteOcorre_(item, iso)) continue;
      lista.push({ data: iso, hora: _lemHora_(item.hora), tipo: item.tipo, instrumento: item.instrumento, texto: item.texto,
        recorrencia: item.recorrencia, periodicidade: item.periodicidade, dias_semana: _lemDiasSemana_(item.dias_semana) });
      break;
    }
  });
  lista.sort(function (a, b) {
    var x = a.data + ' ' + a.hora, y = b.data + ' ' + b.hora;
    return x < y ? -1 : (x > y ? 1 : 0);
  });
  // 14.3: a proxima sessao agendada vai junto (faixa do Inicio do paciente, sem chamada nova)
  var proxima = null, metasResumo = null;
  try { proxima = _ageProxima_(controle, sigla, _lemAgora_()); } catch (erroSes) { console.error('lerMeusLembretes: proxima sessao nao foi junto: ' + String(erroSes && erroSes.message || erroSes).slice(0, 120)); }
  try { metasResumo = _gasResumoInicioPaciente_(controle, sigla, hoje); } catch (erroGasP) { console.error('lerMeusLembretes: metas nao foram junto: ' + String(erroGasP && erroGasP.message || erroGasP).slice(0, 120)); }
  var saidaLem = { ok: true, hoje: hoje, lembretes: lista, proxima_sessao: proxima };
  if (metasResumo) saidaLem.metas_gas = metasResumo;
  return saidaLem;
}

// ---------- o paciente respondeu ----------

/**
 * Marca como respondidos hoje os itens ativos do paciente para aquele instrumento
 * (`tipo` = 'auto' ou 'escala'; em escala, `instrumento` = codigo). Chamada pela gravacao
 * do registro completo e da escala, na mesma trava. Nunca derruba a gravacao que a chamou.
 */
function _lembretesCumprir_(profissionalId, sigla, tipo, instrumento) {
  try {
    var aba = _lembretesAba_(abrirControleDoProfissional(profissionalId), false);
    if (!aba) return;
    var hoje = _lemAgora_().data, alvo = _siglaChave_(sigla), instr = String(instrumento || '').trim();
    _lembretesLer_(aba).forEach(function (item) {
      if (_siglaChave_(item.sigla) !== alvo || item.tipo !== tipo || !_lemAtivo_(item)) return;
      if (tipo === 'escala' && item.instrumento !== instr) return;
      if (item.ultimo_cumprido_em === hoje) return;
      _lembreteGravar_(aba, item.__linha, { ultimo_cumprido_em: hoje });
    });
  } catch (e) {
    console.error('lembretes: nao marquei como respondido: ' + String(e && e.message || e).slice(0, 160));
  }
}

/** Registro completo (Negativo ou Positivo)? A checagem de humor sozinha nao conta (a regra do chip de Meus Registros). */
function _registroCompleto_(dados) {
  var sim = function (v) { return String(v === undefined || v === null ? '' : v).trim().toLowerCase() === 'sim'; };
  return !!dados && (sim(dados.neg_preenchido) || sim(dados.pos_preenchido));
}

/** Paciente excluido: os itens dele saem da aba (a sigla pode voltar a ser usada por outro paciente). */
function _lembretesApagarDoPaciente_(controle, sigla) {
  var aba = _lembretesAba_(controle, false);
  if (!aba) return;
  var alvo = _siglaChave_(sigla);
  _lembretesLer_(aba).reverse().forEach(function (item) {
    if (_siglaChave_(item.sigla) === alvo) aba.deleteRow(item.__linha);
  });
}

// ---------- e-mail ----------

/** Primeiro nome do paciente: o da anamnese (ind_nome) ou, sem ela, o do cadastro. */
function _lemPrimeiroNome_(paciente) {
  var nome = String((paciente && (paciente.ind_nome || paciente.nome)) || '').trim();
  return nome ? nome.split(/\s+/)[0] : '';
}

/** 19.2.2: o que o lembrete nomeia na mensagem — a sigla da escala (so se for do catalogo) ou o texto do "Outro"; '' = frase generica. */
function _lembreteDetalhe_(item) {
  if (!item) return '';
  if (item.tipo === 'escala') return _idDaEscala_(item.instrumento) ? String(item.instrumento).trim() : '';
  if (item.tipo === 'outro') return String(item.texto === undefined || item.texto === null ? '' : item.texto).trim();
  return '';
}

/**
 * 19.2.4: para onde o link do lembrete leva — 'auto' (abre o registro), 'escala.<SIGLA>' (abre aquela escala, so se
 * for do catalogo) ou '' (o "Outro": Inicio). So o destino vai no link; nenhum dado do paciente.
 */
function _lembreteDestino_(item) {
  if (!item) return '';
  if (item.tipo === 'auto') return 'auto';
  if (item.tipo === 'metas') return 'metas';
  if (item.tipo === 'escala' && _idDaEscala_(item.instrumento)) return 'escala.' + encodeURIComponent(String(item.instrumento).trim());
  return '';
}
/** Link do site com o destino (so aceita o formato de _lembreteDestino_; qualquer outra coisa vira o link simples). */
function _lembreteLink_(destino) {
  var d = String(destino === undefined || destino === null ? '' : destino);
  return /^(auto|metas|escala\.[A-Za-z0-9%._~-]{1,60})$/.test(d) ? SITE_URL + '?ir=' + d : SITE_URL;
}

/**
 * E-mail de lembrete (texto puro e HTML no layout dos convites), com os textos aprovados; o link e o do site
 * e, desde o 19.2.4, leva o `destino` (opcional, _lembreteDestino_): abre direto o registro ou a escala.
 * 19.2.2: `detalhe` (opcional, _lembreteDetalhe_) entra no paragrafo da escala e do "Outro". No HTML ele passa
 * pelo escapador unico (_layoutEmail_ escapa o paragrafo inteiro); na versao em texto vai como foi digitado.
 */
function montarEmailLembrete(tipo, nome, assinatura, detalhe, destino) {
  var link = _lembreteLink_(destino);
  var t = EMAIL_LEMBRETE[tipo] || EMAIL_LEMBRETE.outro;
  var linhasAssinatura = assinatura || [];
  var ola = nome ? 'Olá, ' + nome + '.' : 'Olá.';
  var d = String(detalhe === undefined || detalhe === null ? '' : detalhe).trim();
  var molde = EMAIL_LEMBRETE_COM_DETALHE[tipo];
  var paragrafo = (d && molde) ? molde[0] + d + molde[1] : t.paragrafo;
  var texto = [EMAIL_DESTAQUE, '', ola, '', paragrafo, '', link, '', EMAIL_LEMBRETE_AVISO, ''].concat(linhasAssinatura).join('\n');
  var html = _layoutEmail_({ previa: t.previa, titulo: t.titulo, acompanhamento: '', ola: ola, paragrafo: paragrafo,
    botao: t.botao, sobBotao: EMAIL_LEMBRETE_SOB_BOTAO, link: link, aviso: EMAIL_LEMBRETE_AVISO, assinatura: linhasAssinatura });
  return { assunto: t.assunto, texto: texto, html: html };
}

// ---------- gatilho (a cada 5 minutos desde o 19.2.3; de hora em hora antes) ----------

/**
 * Percorre a aba Lembretes de cada profissional ativo e manda o e-mail dos itens que vencem
 * agora (_lembreteEmailVence_). `quando` (Date) so nos testes; o gatilho passa o evento dele,
 * que e ignorado. A marca `ultimo_email_em` e gravada ANTES do envio, dentro da trava e relendo
 * a celula: rodar duas vezes no mesmo dia nunca manda o mesmo item duas vezes. Se o envio
 * falhar, a marca volta ao que era e a rodada seguinte tenta de novo.
 * Devolve so contagens (nenhuma sigla, nenhum e-mail).
 */
function enviarLembretes_(quando) {
  _memoZerar_(true); _MEMO_.age.semLote = true; // 14.45: o gatilho le aba por aba, como sempre
  var agora = _lemAgora_(quando);
  var r = { ok: true, data: agora.data, hora: agora.hora, profissionais: 0, itens: 0, vencendo: 0, enviados: 0,
    ja_enviados: 0, sem_email: 0, sem_conexao: 0, inativos: 0, sem_cota: 0, falhas: 0 };
  lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_PROFISSIONAIS).forEach(function (prof) {
    try {
      if (!prof.profissional_id || !_estaAtivo_(prof.ativo)) return;
      var controle = abrirControleDoProfissional(prof.profissional_id);
      var aba = _lembretesAba_(controle, false);
      var itens = _lembretesLer_(aba);
      if (!itens.length) return;
      r.profissionais++;
      r.itens += itens.length;
      var devidos = itens.filter(function (i) { return _lembreteEmailVence_(i, agora.data, agora.hora); });
      if (!devidos.length) return;
      if (!_emailPermitido_(prof.profissional_id)) { r.sem_conexao += devidos.length; return; } // 14.10: sem a conta conectada, nenhum e-mail aos pacientes dele
      var pacientes = {};
      lerAbaComoObjetos(controle, ABA_PACIENTES).forEach(function (p) { pacientes[_siglaChave_(p.sigla)] = p; });
      var assinatura = _assinaturaDe_(prof.nome_completo, prof.crp, prof.genero);
      var colEnvio = _garantirColunas_(aba, COLUNAS_LEMBRETES).indexOf('ultimo_email_em') + 1;
      var colId = _garantirColunas_(aba, COLUNAS_LEMBRETES).indexOf('id') + 1;
      devidos.forEach(function (item) {
        r.vencendo++;
        var pac = pacientes[_siglaChave_(item.sigla)];
        if (!pac || !_estaAtivo_(pac.ativo)) { r.inativos++; return; }
        var email = normalizarEmail(pac.email);
        if (!email) { r.sem_email++; return; }
        var anterior = '';
        var reserva;
        try {
          reserva = _comTrava_(function () {
            if (String(aba.getRange(item.__linha, colId).getDisplayValues()[0][0]).trim() !== item.id) return 'mudou';
            anterior = String(aba.getRange(item.__linha, colEnvio).getDisplayValues()[0][0]).trim();
            if (anterior.slice(0, 10) === agora.data) return 'ja';
            if (!_reservarEmail_('lembretes')) return 'cota';
            aba.getRange(item.__linha, colEnvio).setValue(_lemCelula_(agora.carimbo));
            return 'ok';
          });
        } catch (erroTrava) {
          reserva = 'falha';
        }
        if (reserva === 'ja' || reserva === 'mudou') { r.ja_enviados++; return; }
        if (reserva === 'cota') { r.sem_cota++; return; }
        if (reserva !== 'ok') { r.falhas++; return; }
        if (_enviarEmail_(email, montarEmailLembrete(item.tipo, _lemPrimeiroNome_(pac), assinatura, _lembreteDetalhe_(item), _lembreteDestino_(item)), prof.profissional_id)) { r.enviados++; return; }
        r.falhas++;
        _comTravaSeDer_(function () { aba.getRange(item.__linha, colEnvio).setValue(_lemCelula_(anterior)); });
      });
    } catch (e) {
      r.falhas++;
      console.error('lembretes: ' + String(e && e.message || e).slice(0, 160));
    }
  });
  // 14.3: o lembrete das sessoes vai no mesmo gatilho (nunca derruba a rodada dos lembretes)
  try {
    r.sessoes = enviarAvisosSessao_(quando);
  } catch (erroSessoes) {
    r.sessoes = { falhas: 1 };
    console.error('agenda: ' + String(erroSessoes && erroSessoes.message || erroSessoes).slice(0, 160));
  }
  // 20.2: os dois e-mails ao profissional (status pendente e agenda de amanha), no mesmo gatilho e sem derrubar a rodada
  try {
    r.agenda_prof = enviarEmailsProfissional_(quando);
  } catch (erroProf) {
    r.agenda_prof = { falhas: 1 };
    console.error('agenda (e-mails ao profissional): ' + String(erroProf && erroProf.message || erroProf).slice(0, 160));
  }
  // 14.36: os e-mails que o profissional marcou para um dia e hora (nunca derruba a rodada)
  try {
    r.marcados = enviarEmailsMarcados_(quando);
  } catch (erroMarcados) {
    r.marcados = { falhas: 1 };
    console.error('e-mails marcados: ' + String(erroMarcados && erroMarcados.message || erroMarcados).slice(0, 160));
  }
  // 21.4.5 (1C.2): recolhe jobs Batch em segundo plano da IA (so abre se Fila_IA existir)
  try {
    r.ia_batches = _iaRecolherBatches_(quando);
  } catch (erroIa) {
    r.ia_batches = { falhas: 1 };
    console.error('ia batch: ' + String(erroIa && erroIa.message || erroIa).slice(0, 160));
  }
  Logger.log('Lembretes: ' + JSON.stringify(r));
  return r;
}


// ============================================================
// Pacote 14.3 — AGENDA COMPLETA (22/11/2026)
// ============================================================
// Quatro abas na Controle do profissional, criadas no primeiro uso, so pelo cabecalho. Como nos
// lembretes (19.2.1): toda celula e TEXTO LITERAL (_lemCelula_), a leitura e por getDisplayValues
// (_lembretesLer_) e a regra de datas trabalha so com 'AAAA-MM-DD' e 'HH:mm', recebendo o "agora"
// por parametro.
//   Sessoes         uma linha por sessao. estado: agendada | realizada | falta | cancelada.
//                   cobrada: Sim | Nao | vazio. reposicao_de: id da sessao cobrada que esta repoe
//                   (a reposicao nunca gera cobranca). avisos: 'confirmacao,lembrete,cancelamento'.
//                   cancelada_por: paciente | profissional | edicao_serie (esta ultima nao e
//                   cancelamento de ninguem: a repeticao foi refeita, e a linha nao aparece em historico).
//   Series          a regra de cada repeticao (dias_semana no padrao da Grade: 1 = segunda ... 7 = domingo).
//   Bloqueios       periodo fechado (dia inteiro ou com hora).
//   Pedidos_Agenda  pedidos do paciente: agendar (14.7; sem sessao ate ser aprovado) | remarcar | repor; pendente | aprovado | recusado.
//                   Pedido pendente com data e hora RESERVA o horario: ele sai da lista de livres ate o profissional decidir.
// Decisoes do usuario (22/11/2026): horario ocupado ou bloqueado NUNCA recebe sessao (na serie a
// data e pulada e listada); paciente so cancela e pede remarcacao com `antecedencia_min_horas` ou
// mais; reposicao e sempre decisao do profissional. Avisos por e-mail so saem com a chave
// `avisos_sessao` = Sim na Config_Agenda (nasce desligada) E a caixa da sessao marcada.

var ABA_SESSOES = 'Sessoes';
var ABA_SERIES = 'Series';
var ABA_BLOQUEIOS = 'Bloqueios';
var ABA_PEDIDOS_AGENDA = 'Pedidos_Agenda';
// 14.26: lembrete do profissional na Agenda (anotacao dele para ele mesmo; a aba `Lembretes`, da Fase 19, e outra coisa: tarefas do paciente)
var ABA_LEMBRETES_AGENDA = 'Lembretes_Agenda';
var COLUNAS_LEMBRETES_AGENDA = ['id', 'data', 'hora', 'nome', 'comentario', 'sigla', 'feito_em', 'criado_em', 'atualizado_em', 'gcal_evento', 'gcal_sinc']; // 14.31: o lembrete vai tambem a Google Agenda do profissional (gcal_sinc: '' nunca foi, 'pendente', 'ok')
var COLUNAS_SESSOES = ['id', 'sigla', 'data', 'hora_inicio', 'duracao_min', 'modalidade', 'valor', 'notas', 'serie_id',
  'estado', 'cobrada', 'reposicao_de', 'origem', 'confirmada_em', 'cancelada_em', 'cancelada_por', 'avisos',
  'ultimo_aviso_em', 'criado_em', 'criado_por', 'atualizado_em',
  'lembrete48_em', // 14.4: marca do lembrete de 48 h (ultimo_aviso_em e a do de 24 h); 'dispensado' = a sessao nasceu ja dentro do prazo
  'gcal_evento', 'gcal_sinc', 'meet_link', // 14.5: id do evento no Google Calendar, 'pendente' enquanto o espelho nao foi feito, link do Meet da sessao on-line
  'cancel_motivo', 'cancel_avisou_em', // 14.19: motivo do cancelamento (so para o profissional) e quando o paciente avisou ('AAAA-MM-DD HH:mm')
  'cancel_no_prazo', // 14.20: 'Sim' = o paciente avisou dentro do prazo; 'Nao' = fora do prazo; vazio = nao foi o paciente
  'reagendada_para', // 14.22: id da sessao nova. A original continua `estado = cancelada`; com esta coluna preenchida a tela a mostra como "Reagendada"
  'aviso_ultimo', // 14.27: o ultimo e-mail enviado ao paciente sobre a sessao, 'tipo|AAAA-MM-DD HH:mm' (o balao da grade mostra)
  'lembrete_dia_em', 'local', // 14.38: `local` = id do local de atendimento (vazio = o padrao da modalidade naquela data) · 14.33: marca do lembrete do dia (terceiro automatico); 'dispensado' = a sessao nasceu ja dentro do prazo dele
  'meet_space', 'meet_auto', 'meet_sinc', 'meet_troca']; // 21.4.5 (1C.2): recurso Meet v2 (spaces/...), estado auto artifacts (Sim|Nao), pendencia de sync (pendente_sim|pendente_nao) e envio 1-toque apos troca de conta (pendente|fila)
// 14.27: historico de eventos da sessao. Uma linha por evento, texto literal; a aba nasce no primeiro evento.
// tipo: mudou | status | cancelada | apagada | reagendada | confirmou | email | whatsapp. quem: profissional | paciente | sistema.
var ABA_EVENTOS_SESSOES = 'Eventos_Sessoes';
var COLUNAS_EVENTOS_SESSOES = ['id', 'sessao_id', 'em', 'tipo', 'quem', 'detalhe'];
// 21.1: Evolucao Profissional da sessao (registro de atendimento da Resolucao CFP 001/2009). Na Controle, que o paciente nunca le;
// texto literal; cada salvamento e uma linha nova que aponta para a versao que substitui (`substitui`) — nada e regravado por cima.
// A ativa de uma sessao e a que nenhuma outra substitui. A aba nasce na primeira evolucao.
var ABA_EVOLUCOES = 'Evolucoes';
var COLUNAS_EVOLUCOES = ['id', 'sigla', 'sessao_id', 'substitui', 'tipo', 'registro', 'demanda', 'evolucao', 'procedimentos', 'encaminhamentos', 'salvo_em', 'salvo_por'];
var EVO_CAMPOS = ['tipo', 'registro', 'demanda', 'evolucao', 'procedimentos', 'encaminhamentos'];
var EVO_MAX = 10000; // caracteres por campo (a celula do Sheets aceita 50 mil)
// 21.2: Notas da sessao — o registro de trabalho do profissional, por modelo (palavra dele: "EVOLUCAO E UMA COISA / NOTAS DE
// SESSAO E OUTRA"). Mesma aba-molde das evolucoes: na Controle, texto literal, uma linha por salvamento que aponta para a anterior.
// `blocos` = JSON [{k: chave, t: titulo, h: texto com negrito, lista e risco (so b, ul, li, p, br, mark), p: privada}].
var ABA_NOTAS_SESSAO = 'Notas_Sessao';
var COLUNAS_NOTAS_SESSAO = ['id', 'sigla', 'sessao_id', 'substitui', 'modelo', 'blocos', 'salvo_em', 'salvo_por'];
var NOTAS_MODELOS = ['PADRAO', 'SOAP', 'TCC', 'ANALISE_COMPORTAMENTO', 'ACT', 'DBT', 'ESQUEMAS'];
var NOTAS_MODELOS_NOMES = { PADRAO: 'Padrão', SOAP: 'SOAP', TCC: 'TCC', ANALISE_COMPORTAMENTO: 'Análise do Comportamento', ACT: 'ACT', DBT: 'DBT', ESQUEMAS: 'Terapia de Esquemas' };
var NOTAS_MODELOS_BLOCOS = {
  PADRAO: [['summary', 'Síntese da sessão'], ['patientReport', 'Relato do paciente'], ['sessionWork', 'Intervenções e respostas'], ['nextSteps', 'Próximos passos'], ['nextSessionThemes', 'Temas para a próxima sessão']],
  SOAP: [['summary', 'Síntese da sessão'], ['subjective', 'S — Subjetivo'], ['objective', 'O — Objetivo'], ['assessment', 'A — Avaliação'], ['nextSteps', 'P — Plano'], ['nextSessionThemes', 'Temas para a próxima sessão']],
  TCC: [['summary', 'Síntese da sessão'], ['agendaAndHomeworkReview', 'Pauta e revisão da tarefa'], ['situationsAndThoughts', 'Situações, pensamentos, emoções e comportamentos'], ['interventions', 'Intervenções e técnicas'], ['nextSteps', 'Tarefa de casa e combinados'], ['nextSessionThemes', 'Temas para a próxima sessão']],
  ANALISE_COMPORTAMENTO: [['summary', 'Síntese da sessão'], ['reportedSituations', 'Situações relatadas'], ['contingencyAnalysis', 'Análise de contingências'], ['interventionsAndSessionBehavior', 'Intervenções e comportamentos na sessão'], ['nextSteps', 'Tarefas, registros e combinados'], ['nextSessionThemes', 'Temas para a próxima sessão']],
  ACT: [['summary', 'Síntese da sessão'], ['reportedExperiences', 'Experiências relatadas'], ['valuesAndObstacles', 'Valores, direções e obstáculos'], ['processesAndInterventions', 'Processos trabalhados e intervenções'], ['nextSteps', 'Ações com compromisso e combinados'], ['nextSessionThemes', 'Temas para a próxima sessão']],
  DBT: [['summary', 'Síntese da sessão'], ['diaryCardReview', 'Revisão do cartão-diário'], ['targetsAndChainAnalysis', 'Alvos e análise em cadeia'], ['solutionsAndSkills', 'Soluções, habilidades e estratégias'], ['nextSteps', 'Tarefas e compromissos'], ['nextSessionThemes', 'Temas para a próxima sessão']],
  ESQUEMAS: [['summary', 'Síntese da sessão'], ['triggeringSituations', 'Situações e gatilhos relatados'], ['schemasAndModes', 'Esquemas, modos e conexões com a história'], ['interventions', 'Intervenções realizadas'], ['nextSteps', 'Tarefas entre sessões e combinados'], ['nextSessionThemes', 'Temas para a próxima sessão']]
};
var NOTAS_BLOCO_MAX = 10000, NOTAS_TOTAL_MAX = 45000, NOTAS_BLOCOS_MAX = 30;
var IA_MODELO_PADRAO = 'gemini-3.5-flash-lite';
var IA_VERSAO_PROMPT = '1c1-v1';
var IA_CACHE_SEG = 1800;
var IA_TEXTO_MAX = 180000;
var ABA_FILA_IA = 'Fila_IA';
var COLUNAS_FILA_IA = ['id', 'sigla', 'sessao_id', 'alvo', 'modelo', 'blocos_json', 'tipo_sessao', 'input_hash', 'batch_name', 'estado', 'arquivo_id', 'erro', 'criado_em', 'concluido_em', 'envio_id', 'gemini_file_name'];
// 21.2.1: "Montar o meu modelo" (palavra dele: "vou deixar também a possibilidade do profissional poder montar o próprio modelo de sessão").
// Um modelo por linha, na Controle, texto literal; `blocos` = JSON [{k, t}]; apagar so marca `apagado_em` (as notas que usaram o modelo continuam legiveis).
var ABA_MODELOS_NOTAS = 'Modelos_Notas';
var COLUNAS_MODELOS_NOTAS = ['id', 'nome', 'blocos', 'criado_em', 'atualizado_em', 'apagado_em'];
var MODELOS_NOTAS_MAX = 20, MODELO_BLOCOS_MAX = 15;
// 21.4: consentimento de gravacao, por paciente (decisao dele, 08/12/2026: "Marco uma unica vez e já fica registrado para todas
// sessões"). Uma linha por resposta salva, nada se regrava: a atual e a ultima linha do paciente; Sim -> Nao e a retirada.
var ABA_CONSENTIMENTO = 'Consentimento_Gravacao';
var COLUNAS_CONSENTIMENTO = ['id', 'sigla', 'resposta', 'data', 'salvo_em', 'salvo_por'];
// 21.4: Envio da sessao — arquivo (audio, txt, Word, PDF) guardado no Drive do profissional, pasta Envios_Sessao/<sigla>, ligado
// a sessao por uma linha aqui; o paciente nunca le. Remover so marca `removido_em`: o arquivo fica no Drive (guarda, CFP 001/2009).
var ABA_ENVIOS_SESSAO = 'Envios_Sessao';
// 21.4.1: `texto_id` = o .txt com o texto tirado do Word ou do PDF (ao lado do original, no Drive); `texto_paginas` = paginas do PDF contadas.
// 21.4.7: `diarizacao_id` = JSON com estatisticas e turnos diarizados; `transcrito_em` / `audio_expurgado_em` para limpeza de 7d em colegas.
var COLUNAS_ENVIOS_SESSAO = ['id', 'sigla', 'sessao_id', 'tipo', 'nome', 'mime', 'tamanho', 'arquivo_id', 'estado', 'consentimento_de', 'enviado_em', 'removido_em', 'texto_id', 'texto_paginas', 'diarizacao_id', 'transcrito_em', 'audio_expurgado_em'];
var ENVIO_EXPURGO_DIAS = 7;
var IA_BATCH_REENVIO_HORAS = 36;
var ENVIO_PDF_PAGINAS_TEXTO = 80;          // 21.4.1, medido em 09/12/2026: no PDF o Google tira o texto so ate a pagina 80 (Word sem corte)
var ENVIO_PASTA = 'Envios_Sessao';
var ENVIO_AUDIO_MAX = 120 * 1024 * 1024;  // decisao dele (08/12/2026), medido com os audios reais: 128 kbps, ~115 MB em 2 h
var ENVIO_TEXTO_MAX = 10 * 1024 * 1024;   // txt, Word e PDF (o padrao do mercado: HumanTrack, 10 MB)
var ENVIO_PARTE = 8 * 1024 * 1024;        // cada pedido leva ate 8 MiB (o teto medido de um pedido ao doPost e ~50 MiB em base64)
var ENVIO_TIPOS = { mp3: ['audio', 'audio/mpeg'], m4a: ['audio', 'audio/mp4'], wav: ['audio', 'audio/wav'], ogg: ['audio', 'audio/ogg'], webm: ['audio', 'audio/webm'],
  txt: ['txt', 'text/plain'], doc: ['word', 'application/msword'], docx: ['word', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], pdf: ['pdf', 'application/pdf'] };
// 21.5: Anotacoes Complementares (livres por paciente, fora de sessao; texto rico + Privada) e Arquivos do paciente
var ABA_ANOTACOES_COMP = 'Anotacoes_Comp';
var COLUNAS_ANOTACOES_COMP = ['id', 'sigla', 'substitui', 'data_ref', 'titulo', 'texto', 'privada', 'criado_em', 'salvo_em', 'salvo_por', 'apagado_em'];
var ANOT_TITULO_MAX = 200;
var ANOT_MAX = 10000;
var ABA_ARQUIVOS_COMP = 'Arquivos_Comp';
var COLUNAS_ARQUIVOS_COMP = ['id', 'sigla', 'categoria', 'data_ref', 'descricao', 'tipo', 'nome', 'mime', 'tamanho', 'arquivo_id', 'enviado_em', 'removido_em'];
var ARQ_COMP_PASTA = 'Arquivos_Paciente';
var ARQ_COMP_MAX = 25 * 1024 * 1024;
var ARQ_COMP_DESCRICAO_MAX = 200;
var ARQ_COMP_CATEGORIAS = ['receita', 'teste', 'escala', 'informativo', 'outro'];
var ARQ_COMP_TIPOS = {
  pdf: ['pdf', 'application/pdf'],
  doc: ['word', 'application/msword'],
  docx: ['word', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  txt: ['txt', 'text/plain'],
  jpg: ['imagem', 'image/jpeg'],
  jpeg: ['imagem', 'image/jpeg'],
  png: ['imagem', 'image/png'],
  webp: ['imagem', 'image/webp']
};
var _AGE_LOG_ = [];          // eventos desta execucao, gravados de uma vez no fim (`_ageLogGravar_`)
var _AGE_DONO_ = new Map();  // aba -> a Controle dela (quem registra precisa saber em que Controle esta)
var _AGE_LOG_N_ = 0;
var _AGE_ATOR_ = 'sistema';  // quem esta agindo nesta execucao (o cracha decide; o gatilho e 'sistema')
var COLUNAS_SERIES = ['id', 'sigla', 'cada', 'unidade', 'dias_semana', 'modo_mes', 'fim_tipo', 'fim_n', 'fim_data',
  'ocupado', 'criada_em', 'encerrada_em'];
var COLUNAS_BLOQUEIOS = ['id', 'data_inicio', 'hora_inicio', 'data_fim', 'hora_fim', 'dia_todo', 'nome',
  'local']; // 14.40: id do local que o bloqueio fecha (vazio = todos os locais, como sempre foi)
var COLUNAS_PEDIDOS_AGENDA = ['id', 'sigla', 'tipo', 'sessao_id', 'data', 'hora', 'estado', 'criado_em', 'decidido_em',
  'sugestao',  // 14.5: "horario ideal" escrito pelo paciente quando nenhum horario livre serve (data e hora ficam vazias)
  'modalidade', // 14.7: modalidade que o paciente escolheu no pedido de agendamento
  'local'];     // 14.39: id do local que o paciente escolheu (vazio = o padrao da modalidade naquela data)
var AGENDA_SERIE_MAX = 60;        // sessoes por repeticao
var AGENDA_SERIE_DIAS = 366;      // 12 meses a partir da primeira data
var AGENDA_LEITURA_DIAS = 100;    // periodo maximo de uma leitura da agenda
var AGENDA_NOTAS_MAX = 500;
var AGENDA_AVISOS = ['confirmacao', 'lembrete48', 'lembrete', 'lembrete_dia', 'cancelamento']; // lembrete48, lembrete e lembrete_dia = os tres automaticos (14.33); cancelamento = mudanca ou cancelamento
// 14.33: sessao gravada antes deste pacote nao tinha a caixa do lembrete do dia: para ela vale a caixa do segundo lembrete.
// Quem desmarca o lembrete do dia grava `sem_dia` junto das caixas, e ai a sessao deixa de ser "antiga".
var AVISO_SEM_DIA = 'sem_dia';
/** As caixas da sessao como a tela as mostra e como o gatilho as usa: a sessao antiga (sem `lembrete_dia` e sem `sem_dia`) ganha o lembrete do dia se tem o segundo lembrete. */
function _ageAvisosDaSessao_(bruto) {
  var lista = _ageAvisosLista_(bruto);
  if (lista.indexOf('lembrete_dia') === -1 && lista.indexOf('lembrete') !== -1 && String(bruto === undefined || bruto === null ? '' : bruto).indexOf(AVISO_SEM_DIA) === -1) lista.push('lembrete_dia');
  return lista;
}
var AGENDA_EVENTOS_DIAS = 30;    // janela dos eventos da agenda (sino)
var SESSOES_EMAIL_DIA_MAX = 60;   // e-mails de sessao por dia (cota propria)
var AGENDA_ENDERECO_MAX = 200;
var AGENDA_SUGESTAO_MAX = 200;
var CAL_NOME_PADRAO = 'Cogniativo: Agenda Consultório'; // 14.5: agenda do Google que recebe o espelho (decisao do usuario de 22/11/2026)
var CAL_COR = { presencial: '1', online: '2' };         // cores do Google Calendar: 1 = lavanda (lilas), 2 = salvia (verde)
var CAL_SINC_RODADA = 20;         // eventos espelhados por rodada do gatilho, por profissional
// 14.13 (decisao do usuario, 24/11/2026): o e-mail de criar, mudar, cancelar e responder pedido SO sai com o clique do
// profissional (profAvisarSessao). As gravacoes devolvem aviso = 'clique' e nao enviam nada. A chave abaixo existe so
// para as suites antigas, que conferem o conteudo dos e-mails pelo caminho de antes; em producao ela e sempre false.
var AGE_EMAIL_AUTOMATICO = false;
var CAL_LISTA_PAGINAS = 4;        // 14.11: paginas (2500 eventos cada) lidas para saber que eventos existem no Google
var CAL_LIVRES_DIAS_PROF = 14;    // dias da lista de horarios livres do profissional

// Mensagens de tela (aprovadas pelo usuario em 22/11/2026)
var MSG_AGE_OCUPADO = 'Este horário já está ocupado. Escolha outro.';
var MSG_AGE_BLOQUEADO = 'Este horário está bloqueado. Escolha outro.';
var MSG_AGE_BLOQUEADO_LOCAL = 'Este local está bloqueado neste horário. Escolha outro local ou outro horário.'; // 14.40
var MSG_AGE_TETO = 'A repetição vai até 12 meses ou 60 sessões. Diminua o período.';
var MSG_AGE_ACABOU = 'Este horário acabou de ser ocupado. Escolha outro.';
var MSG_AGE_PEDIDO_OCUPADO = 'O horário pedido já foi ocupado. Recuse o pedido ou marque outro horário.';
var MSG_AGE_PEDIDO_PASSOU = 'O horário pedido já passou. Recuse o pedido ou escolha outro horário.'; // 14.7
var MSG_AGE_BLOQ_SESSOES = 'Há sessões neste período. Reagende ou cancele antes de bloquear.';
var MSG_AGE_NAO_ACHEI = 'Sessão não encontrada.';

// ---------- regra de datas e de horario (funcoes puras) ----------

/** 'HH:mm' -> minutos desde 00:00; null se nao for hora. */
function _ageMin_(hora) {
  var h = _lemHora_(hora);
  return h ? (+h.slice(0, 2)) * 60 + (+h.slice(3)) : null;
}

/** Duracao em minutos (10 a 480); fora disso, o padrao. */
function _ageDur_(v, padrao) {
  var n = parseInt(v, 10);
  return (n >= 10 && n <= 480) ? n : (padrao || 60);
}

/** Dia da semana no padrao da Grade: 1 = segunda ... 7 = domingo. */
function _ageDow_(n) { var d = _lemDiaDaSemana_(n); return d === 0 ? 7 : d; }

/** Dois intervalos [inicio, inicio + duracao) em minutos se sobrepoem? Encostar nao e conflito. */
function _ageSobrepoe_(iniA, durA, iniB, durB) { return iniA < iniB + durB && iniB < iniA + durA; }

/** Numero do dia do domingo de Pascoa (algoritmo de Meeus/Jones/Butcher, calendario gregoriano). */
function _agePascoa_(ano) {
  var a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  var mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return Math.round(Date.UTC(ano, mes - 1, dia) / 86400000);
}

/** Feriados nacionais do ano e, pelo nome, Carnaval e Corpus Christi: { 'AAAA-MM-DD': nome }. */
function _ageFeriados_(ano) {
  var f = {}, p = _agePascoa_(ano);
  var fixo = function (md, nome) { f[ano + '-' + md] = nome; };
  fixo('01-01', 'Confraternização Universal'); fixo('04-21', 'Tiradentes'); fixo('05-01', 'Dia do Trabalho');
  fixo('09-07', 'Independência do Brasil'); fixo('10-12', 'Nossa Senhora Aparecida'); fixo('11-02', 'Finados');
  fixo('11-15', 'Proclamação da República'); fixo('11-20', 'Dia da Consciência Negra'); fixo('12-25', 'Natal');
  f[_lemIso_(p - 48)] = 'Carnaval'; f[_lemIso_(p - 47)] = 'Carnaval';
  f[_lemIso_(p - 2)] = 'Sexta-feira Santa'; f[_lemIso_(p + 60)] = 'Corpus Christi';
  return f;
}

/** Nome do feriado em `iso` ('' se nao for). */
function _ageFeriadoEm_(iso) {
  var ano = parseInt(String(iso).slice(0, 4), 10);
  return ano ? (_ageFeriados_(ano)[iso] || '') : '';
}

/** Feriados entre dois dias (inclusive): { iso: nome }. */
function _ageFeriadosEntre_(deIso, ateIso) {
  var r = {}, a = parseInt(String(deIso).slice(0, 4), 10), b = parseInt(String(ateIso).slice(0, 4), 10);
  for (var ano = a; ano && b && ano <= b; ano++) {
    var f = _ageFeriados_(ano);
    for (var iso in f) if (iso >= deIso && iso <= ateIso) r[iso] = f[iso];
  }
  return r;
}

/**
 * Confere a regra de repeticao que veio da tela.
 *   cada 1..12 · unidade semana | mes · dias_semana [1..7] (so em semana) ·
 *   modo_mes dia_mes | dia_semana (so em mes) · fim_tipo n | data · fim_n · fim_data · pular_feriado
 */
function _ageRegra_(r) {
  var o = r && typeof r === 'object' ? r : {};
  var regra = { cada: parseInt(o.cada, 10), unidade: o.unidade === 'mes' ? 'mes' : 'semana', dias_semana: [],
    modo_mes: o.modo_mes === 'dia_semana' ? 'dia_semana' : 'dia_mes', fim_tipo: o.fim_tipo === 'data' ? 'data' : 'n',
    fim_n: parseInt(o.fim_n, 10), fim_data: String(o.fim_data || '').trim(), pular_feriado: o.pular_feriado === true };
  if (!(regra.cada >= 1 && regra.cada <= 12)) return { ok: false, erro: 'Parametros incompletos' };
  var visto = {};
  (Array.isArray(o.dias_semana) ? o.dias_semana : String(o.dias_semana || '').split(',')).forEach(function (x) {
    var n = parseInt(x, 10);
    if (n >= 1 && n <= 7 && !visto[n]) { visto[n] = true; regra.dias_semana.push(n); }
  });
  regra.dias_semana.sort();
  if (regra.fim_tipo === 'n') {
    if (!(regra.fim_n >= 1)) return { ok: false, erro: 'Parametros incompletos' };
    regra.fim_data = '';
  } else {
    if (_lemDia_(regra.fim_data) === null) return { ok: false, erro: 'Escolha a data.' };
    regra.fim_n = 0;
  }
  return { ok: true, regra: regra };
}

/** Dias (numero do dia) em que a regra cai, do `ini` ate `limite`, em ordem. */
function _ageCandidatas_(regra, ini, limite) {
  var lista = [], n, k;
  if (regra.unidade === 'semana') {
    var dias = regra.dias_semana.slice();
    if (dias.indexOf(_ageDow_(ini)) === -1) { dias.push(_ageDow_(ini)); dias.sort(); }
    var segunda = ini - (_ageDow_(ini) - 1);
    for (var w = 0; ; w += regra.cada) {
      for (k = 0; k < dias.length; k++) {
        n = segunda + w * 7 + (dias[k] - 1);
        if (n < ini) continue;
        if (n > limite) return lista;
        lista.push(n);
      }
      if (segunda + w * 7 > limite) return lista;
    }
  }
  var d0 = new Date(ini * 86400000), ano = d0.getUTCFullYear(), mes = d0.getUTCMonth(), dia = d0.getUTCDate();
  var dow = d0.getUTCDay(), ordem = Math.ceil(dia / 7);
  for (k = 0; ; k += regra.cada) {
    var ultimo = new Date(Date.UTC(ano, mes + k + 1, 0)).getUTCDate(), alvo;
    if (regra.modo_mes === 'dia_semana') {
      var primeiroDow = new Date(Date.UTC(ano, mes + k, 1)).getUTCDay();
      alvo = 1 + ((dow - primeiroDow + 7) % 7) + (ordem - 1) * 7;
      if (alvo > ultimo) alvo -= 7;
    } else {
      alvo = Math.min(dia, ultimo);
    }
    n = Math.round(Date.UTC(ano, mes + k, alvo) / 86400000);
    if (n > limite) return lista;
    if (n >= ini) lista.push(n);
  }
}

/**
 * Datas de uma repeticao a partir de `inicioIso`. `ocupada(iso)` diz se o horario daquele dia ja
 * tem sessao ou bloqueio: a data e PULADA e a serie segue ("apos N consultas" = N sessoes criadas).
 * Saida: { ok, datas, puladas, feriados (criadas em feriado), pulados_feriado } ou { ok:false, codigo:'teto' }.
 */
function _ageSerie_(regra, inicioIso, ocupada) {
  var ini = _lemDia_(inicioIso);
  if (ini === null) return { ok: false, erro: 'Escolha a data.' };
  var limite = ini + AGENDA_SERIE_DIAS;
  var teto = { ok: false, codigo: 'teto', erro: MSG_AGE_TETO };
  if (regra.fim_tipo === 'n' && regra.fim_n > AGENDA_SERIE_MAX) return teto;
  var fim = limite;
  if (regra.fim_tipo === 'data') {
    fim = _lemDia_(regra.fim_data);
    if (fim === null || fim < ini) return { ok: false, erro: 'A data de término não pode ser antes do início.' };
    if (fim > limite) return teto;
  }
  var r = { ok: true, datas: [], puladas: [], feriados: [], pulados_feriado: [] };
  var cand = _ageCandidatas_(regra, ini, fim);
  for (var i = 0; i < cand.length; i++) {
    var iso = _lemIso_(cand[i]);
    if (ocupada(iso)) { r.puladas.push(iso); continue; }
    if (_ageFeriadoEm_(iso)) {
      if (regra.pular_feriado) { r.pulados_feriado.push(iso); continue; }
      r.feriados.push(iso);
    }
    r.datas.push(iso);
    if (r.datas.length > AGENDA_SERIE_MAX) return teto;
    if (regra.fim_tipo === 'n' && r.datas.length === regra.fim_n) return r;
  }
  if (regra.fim_tipo === 'n') return teto; // os 12 meses acabaram antes de completar N
  return r;
}

/** Minutos de `agora` ({ data, hora }) ate o inicio da sessao (negativo = ja passou). */
function _ageMinutosAte_(dataIso, hora, agora) {
  var d = _lemDia_(dataIso), h = _lemDia_(agora.data), m = _ageMin_(hora), a = _ageMin_(agora.hora);
  if (d === null || h === null || m === null || a === null) return null;
  return (d - h) * 1440 + m - a;
}
/**
 * 14.43: em que ponto a sessao esta em relacao a `agora` — 'antes' (nao comecou), 'durante' (comecou e nao terminou,
 * pela duracao) ou 'depois'. '' quando a data ou a hora nao se leem. Pura: o "agora" vem por parametro.
 */
function _ageFase_(dataIso, hora, dur, agora) {
  var m = _ageMinutosAte_(dataIso, hora, agora), d = parseInt(dur, 10);
  if (m === null) return '';
  if (m > 0) return 'antes';
  return m > -(d > 0 ? d : 0) ? 'durante' : 'depois';
}

/**
 * 14.26.1 (decisao do usuario, 26/11/2026): o paciente so confirma a presenca perto da sessao — a partir de
 * `confirmar_abre_horas` antes dela (padrao 48), ate a hora da sessao. Vale para o perfil, para o link e para o botao dos e-mails.
 */
var CONFIRMAR_ABRE_PADRAO = 48;
function _ageConfirmaAberta_(dataIso, hora, agora, cfg) {
  var m = _ageMinutosAte_(dataIso, hora, agora);
  return m !== null && m > 0 && m <= ((cfg && cfg.confirmar_abre_horas) || CONFIRMAR_ABRE_PADRAO) * 60;
}
/** O dia e a hora em que a confirmacao abre: { data: 'AAAA-MM-DD', hora: 'HH:mm' }. */
function _ageConfirmaAbreEm_(dataIso, hora, cfg) {
  var d = _lemDia_(dataIso), m = _ageMin_(hora);
  if (d === null || m === null) return null;
  var t = d * 1440 + m - ((cfg && cfg.confirmar_abre_horas) || CONFIRMAR_ABRE_PADRAO) * 60, dia = Math.floor(t / 1440), min = t - dia * 1440;
  return { data: _lemIso_(dia), hora: _age2_(Math.floor(min / 60)) + ':' + _age2_(min % 60) };
}
function _ageConfirmaAbreFrase_(dataIso, hora, cfg) {
  var q = _ageConfirmaAbreEm_(dataIso, hora, cfg);
  return q ? 'A confirmação abre em ' + _ageDataBR_(q.data) + ', às ' + q.hora + '.' : MSG_AGE_NAO_ACHEI;
}

/** A antecedencia combinada foi respeitada? (faltam `horas` ou mais para a sessao) */
function _ageNoPrazo_(dataIso, hora, agora, horas) {
  var m = _ageMinutosAte_(dataIso, hora, agora);
  return m !== null && m >= horas * 60;
}

/**
 * Tabela de cobranca (decisao 12 do usuario). evento: realizada | falta | cancel_paciente | cancel_profissional.
 * Reposicao nunca e cobrada: a cobranca e uma so e fica na sessao original.
 */
function _ageCobrada_(evento, noPrazo, ehReposicao, cfg) {
  // 14.20: a politica de cobranca e configuravel (Config_Agenda). Sem configuracao, vale a tabela de sempre:
  // falta cobrada, cancelamento do paciente fora do prazo cobrado, dentro do prazo nao. Realizada e sempre cobrada;
  // reposicao e cancelamento pelo profissional, nunca.
  var c = cfg || {};
  if (ehReposicao) return 'Nao';
  if (evento === 'realizada') return 'Sim';
  if (evento === 'falta') return c.cobrar_falta === 'Nao' ? 'Nao' : 'Sim';
  if (evento === 'cancel_paciente') return noPrazo ? (c.cobrar_cancel_dentro === 'Sim' ? 'Sim' : 'Nao') : (c.cobrar_cancel_fora === 'Nao' ? 'Nao' : 'Sim');
  return 'Nao';
}

// ---------- abas, leitura e gravacao ----------

function _ageAba_(controle, nome, colunas, criar) {
  if (!controle) return null;
  var mapa = null, aba = null;
  if (_MEMO_.age) { mapa = _MEMO_.age.abas.get(controle); if (!mapa) { mapa = {}; _MEMO_.age.abas.set(controle, mapa); } aba = mapa[nome] || null; } // 14.12
  if (!aba) aba = controle.getSheetByName(nome);
  if (!aba && criar) aba = controle.insertSheet(nome);
  if (aba && mapa) mapa[nome] = aba;
  if (aba) _AGE_DONO_.set(aba, controle); // 14.27
  if (aba && criar) _garantirColunas_(aba, colunas);
  return aba;
}

/** 14.27: anota um evento da sessao. Nada vai a planilha aqui: `_ageLogGravar_` grava tudo de uma vez no fim da execucao. */
function _ageLog_(controle, sessaoId, tipo, detalhe) {
  if (!controle || !sessaoId) return;
  var agora = _lemAgora_();
  _AGE_LOG_.push({ controle: controle, linha: ['e' + agora.carimbo.replace(/[^0-9]/g, '') + '-' + (++_AGE_LOG_N_) + '-' + String(sessaoId).slice(-6), String(sessaoId), agora.carimbo, tipo, _AGE_ATOR_, String(detalhe || '')] });
}
/** Grava os eventos anotados (uma escrita por Controle). Quem chama garante a trava. Nunca derruba a acao. */
function _ageLogGravar_() {
  var fila = _AGE_LOG_; _AGE_LOG_ = [];
  if (!fila.length) return;
  try {
    var grupos = [];
    fila.forEach(function (e) { var g = grupos.filter(function (y) { return y.controle === e.controle; })[0]; if (!g) { g = { controle: e.controle, linhas: [] }; grupos.push(g); } g.linhas.push(e.linha); });
    grupos.forEach(function (g) {
      var aba = _ageAba_(g.controle, ABA_EVENTOS_SESSOES, COLUNAS_EVENTOS_SESSOES, true);
      aba.getRange(aba.getLastRow() + 1, 1, g.linhas.length, COLUNAS_EVENTOS_SESSOES.length).setValues(g.linhas.map(function (l) { return l.map(_lemCelula_); }));
      _ageEsquecer_(aba);
    });
  } catch (e) { console.error('agenda: historico nao gravado: ' + String(e && e.message || e).slice(0, 120)); }
}
/** O que mudou numa sessao que ja existia vira evento (comparando com o que a memoria da chamada tinha). */
function _ageLogMudanca_(aba, antes, campos) {
  var id = (antes && antes.id) || campos.id, controle = _AGE_DONO_.get(aba) || (aba.getParent ? aba.getParent() : null);
  if (!id) return;
  var hAntes = antes ? _lemHora_(antes.hora_inicio) : '', hNova = campos.hora_inicio !== undefined ? _lemHora_(campos.hora_inicio) : hAntes;
  var dAntes = antes ? antes.data : '', dNova = campos.data !== undefined ? String(campos.data) : dAntes;
  if (antes && (dNova !== dAntes || hNova !== hAntes)) _ageLog_(controle, id, 'mudou', dAntes + ' ' + hAntes + '>' + dNova + ' ' + hNova);
  if (campos.estado !== undefined && (!antes || String(campos.estado) !== String(antes.estado || ''))) {
    if (campos.estado === 'cancelada') {
      var por = String(campos.cancelada_por || '');
      if (por === 'engano') _ageLog_(controle, id, 'apagada', '');
      else if (por !== 'edicao_serie') _ageLog_(controle, id, 'cancelada', por + '|' + String(campos.cobrada || '') + '|' + String(campos.cancel_no_prazo || ''));
    } else _ageLog_(controle, id, 'status', String(campos.estado || 'agendada'));
  }
  if (campos.confirmada_em && (!antes || !antes.confirmada_em)) _ageLog_(controle, id, 'confirmou', '');
  if (campos.reagendada_para && (!antes || !antes.reagendada_para)) _ageLog_(controle, id, 'reagendada', String(campos.reagendada_para));
}

/** Grava `campos` pelo nome do cabecalho: linha nova (`linha` = 0) ou so as colunas dadas. */
function _ageGravar_(aba, colunas, linha, campos) {
  if (colunas === COLUNAS_SESSOES && campos.gcal_sinc === undefined && (!linha || campos.data !== undefined || campos.hora_inicio !== undefined ||
      campos.duracao_min !== undefined || campos.modalidade !== undefined || campos.estado === 'cancelada')) campos.gcal_sinc = 'pendente'; // 14.5
  var header = _garantirColunas_(aba, colunas);
  _loteLimpar_(); // 14.45: depois de gravar, nada do que veio no lote vale
  var guardado = _MEMO_.age ? _MEMO_.age.linhas.get(aba) : null; // 14.12: a memoria da chamada acompanha a gravacao
  var texto = function (v) { return String(v === undefined || v === null ? '' : v).trim(); };
  if (!linha) {
    aba.appendRow(header.map(function (col) { return campos[col] !== undefined ? _lemCelula_(campos[col]) : ''; }));
    if (guardado) {
      var novo = { __linha: aba.getLastRow() };
      header.forEach(function (col) { if (col !== '') novo[col] = texto(campos[col]); });
      if (novo.id) guardado.push(novo); else _ageEsquecer_(aba);
    }
    return;
  }
  var item = null;
  if (guardado) { item = guardado.filter(function (o) { return o.__linha === linha; })[0] || null; if (!item) _ageEsquecer_(aba); }
  if (colunas === COLUNAS_SESSOES) _ageLogMudanca_(aba, item, campos); // 14.27
  for (var col in campos) {
    var i = header.indexOf(col);
    if (i >= 0) { aba.getRange(linha, i + 1).setValue(_lemCelula_(campos[col])); if (item) item[col] = texto(campos[col]); }
  }
  if (item && !item.id) _ageEsquecer_(aba);
}

/** Config_Agenda como a agenda a usa (padroes da Grade + a chave dos avisos, que nasce 'Nao'). */
function _ageConfig_(controle) {
  // 14.12: uma leitura por chamada; quem recebe leva uma copia, e _ageConfigGravar_ e a Grade esquecem a guardada
  if (_MEMO_.age && controle) {
    var pronta = _MEMO_.age.cfg.get(controle);
    if (!pronta) { pronta = _ageConfigLer_(controle); pronta.locais = _locaisLer_(controle, pronta); _MEMO_.age.cfg.set(controle, pronta); } // 14.38: os locais vao junto com a configuracao
    var copia = {};
    for (var k in pronta) copia[k] = pronta[k];
    return copia;
  }
  var semMemo = _ageConfigLer_(controle);
  semMemo.locais = _locaisLer_(controle, semMemo); // 14.38
  return semMemo;
}

function _ageConfigLer_(controle) {
  var cfg = { duracao_slot_min: GRADE_CONFIG_PADRAO.duracao_slot_min, antecedencia_min_horas: GRADE_CONFIG_PADRAO.antecedencia_min_horas, avisos_sessao: 'Nao',
    cobrar_falta: 'Sim', cobrar_cancel_fora: 'Sim', cobrar_cancel_dentro: 'Nao', ia_modo_padrao: 'agora' }; // 14.20 + 21.4.5
  var aba = controle ? _ageAba_(controle, GRADE_ABA_CONFIG, null, false) : null;
  if (!aba) return cfg;
  var v = _loteTomar_(aba) || aba.getDataRange().getDisplayValues(); // 14.45
  for (var i = 1; i < v.length; i++) {
    var chave = String(v[i][0] || '').trim(), valor = String(v[i][1] || '').trim();
    if (chave === 'duracao_slot_min' && parseInt(valor, 10) > 0) cfg.duracao_slot_min = parseInt(valor, 10);
    if (chave === 'antecedencia_min_horas' && parseInt(valor, 10) >= 0 && valor !== '') cfg.antecedencia_min_horas = parseInt(valor, 10);
    if (chave === 'avisos_sessao') cfg.avisos_sessao = valor.toLowerCase() === 'sim' ? 'Sim' : 'Nao';
    if (chave === 'agenda_vistos_ate') cfg.agenda_vistos_ate = valor; // 14.4: 'AAAA-MM-DD HH:mm' do ultimo "Marcar como vistos"
    // 14.5: endereco do consultorio (o atual e o que passa a valer numa data) e o espelho no Google Calendar (nasce 'Nao')
    if (chave === 'endereco' || chave === 'endereco_novo' || chave === 'endereco_novo_desde' || chave === 'gcal_id' || chave === 'gcal_nome') cfg[chave] = valor;
    if (chave === 'google_calendar') cfg.google_calendar = valor.toLowerCase() === 'sim' ? 'Sim' : 'Nao';
    // 14.8: conta conectada (so o e-mail), opcao dos compromissos pessoais (nasce 'Nao') e o aviso de conexao caida
    if (chave === 'agenda_conta' || chave === 'agenda_aviso') cfg[chave] = valor;
    if (chave === 'agenda_ocupado') cfg.agenda_ocupado = valor.toLowerCase() === 'sim' ? 'Sim' : 'Nao';
    // 14.20: politica de cobranca — o prazo para cancelar ou reagendar sem cobranca e o que e cobrado
    if (chave === 'prazo_cancelar_horas' && valor !== '' && parseInt(valor, 10) >= 0) cfg.prazo_cancelar_horas = parseInt(valor, 10);
    if (chave === 'cobrar_falta' || chave === 'cobrar_cancel_fora' || chave === 'cobrar_cancel_dentro') cfg[chave] = valor.toLowerCase() === 'sim' ? 'Sim' : 'Nao';
    if (chave === 'confirmar_abre_horas' && parseInt(valor, 10) >= 1) cfg.confirmar_abre_horas = parseInt(valor, 10); // 14.26.1
    // 14.20: de quando ate quando o paciente pode agendar (codigos de _ageAgendarLimites_)
    if (chave === 'agendar_primeiro' && AGENDAR_PRIMEIRO_RE.test(valor)) cfg.agendar_primeiro = valor;
    if (chave === 'agendar_ultimo' && AGENDAR_ULTIMO_RE.test(valor)) cfg.agendar_ultimo = valor;
    if (chave === 'ia_modo_padrao') cfg.ia_modo_padrao = valor === 'segundo_plano' ? 'segundo_plano' : 'agora'; // 21.4.5
  }
  if (cfg.prazo_cancelar_horas === undefined) cfg.prazo_cancelar_horas = cfg.antecedencia_min_horas; // quem nunca abriu a politica continua com o numero de antes
  if (cfg.confirmar_abre_horas === undefined) cfg.confirmar_abre_horas = CONFIRMAR_ABRE_PADRAO; // 14.26.1
  return cfg;
}

// ---------- 14.4: link de confirmacao, eventos e marcas dos lembretes ----------

/** Token do link de confirmacao: corpo (conf|profissional|sessao) + assinatura com o segredo da sessao. Nao expira sozinho: quem o invalida e o estado da sessao. */
function _ageTokenConfirmar_(profId, sessaoId) { return _ageTokenLink_('conf', profId, sessaoId); }
/** 14.34: o mesmo token para as tres acoes do e-mail; a acao (conf | canc | reag) vai assinada junto — o link de confirmar nao cancela. */
function _ageTokenLink_(acao, profId, sessaoId) {
  var corpo = _b64url_([acao, String(profId), String(sessaoId)].join('|'));
  return corpo + '.' + _hmacHex_(corpo, _segredoSessao_()).slice(0, 32);
}
function _ageLinkConfirmar_(profId, sessaoId) {
  return (profId && sessaoId) ? SITE_URL + '?confirmar=' + _ageTokenConfirmar_(profId, sessaoId) : '';
}
function _ageLinkCancelar_(profId, sessaoId) { return (profId && sessaoId) ? SITE_URL + '?cancelar=' + _ageTokenLink_('canc', profId, sessaoId) : ''; }
function _ageLinkReagendar_(profId, sessaoId) { return (profId && sessaoId) ? SITE_URL + '?reagendar=' + _ageTokenLink_('reag', profId, sessaoId) : ''; }
/** Confere a assinatura; devolve { profId, sessaoId } ou null. */
function _ageLerTokenConfirmar_(token) { return _ageLerTokenLink_(token, 'conf'); }
/**
 * 14.34: limite de tentativas dos links sem senha, em janelas de LINK_TENTATIVAS_MIN minutos. (1) Token com assinatura errada
 * conta num contador unico; passando de LINK_TENTATIVAS_MAX, o token errado recebe "muitas tentativas" (quem tem o link certo
 * nunca e barrado pela tentativa de outro). (2) Cada link certo de cancelar ou reagendar tem um limite proprio de usos
 * (LINK_USOS_MAX), para que um link que vazou nao sirva para vigiar a agenda. O contador mora no cache do script; sem cache, nao limita.
 */
var LINK_TENTATIVAS_MAX = 20, LINK_TENTATIVAS_MIN = 10, LINK_USOS_MAX = 40;
var MSG_LINK_MUITAS = 'Muitas tentativas. Aguarde alguns minutos e abra o link de novo.';
var _LINK_ERRADAS_ = 0; // quantas erradas a janela ja tinha quando este pedido errou
function _linkContar_(chave) {
  try {
    var c = CacheService.getScriptCache(), n = (parseInt(c.get(chave), 10) || 0) + 1;
    c.put(chave, String(n), LINK_TENTATIVAS_MIN * 60);
    return n;
  } catch (e) { return 0; }
}
function _linkTentativaErrada_() { _LINK_ERRADAS_ = _linkContar_('link:erradas'); return _LINK_ERRADAS_; }
function _ageLerTokenLink_(token, acao) {
  var partes = String(token === undefined || token === null ? '' : token).split('.');
  if (partes.length !== 2 || !partes[0] || partes[1].length !== 32 || partes[0].length > 300) { _linkTentativaErrada_(); return null; }
  if (!_iguaisTempoConstante_(_hmacHex_(partes[0], _segredoSessao_()).slice(0, 32), partes[1])) { _linkTentativaErrada_(); return null; }
  var campos;
  try { campos = _deB64url_(partes[0]).split('|'); } catch (e) { return null; }
  if (campos.length !== 3 || campos[0] !== acao || !campos[1] || !campos[2]) return null;
  return { profId: campos[1], sessaoId: campos[2] };
}
var MSG_LINK_VENCIDO = 'Este link não vale mais. Entre no COGNIATIVO para ver suas sessões.';
/**
 * 14.34: o alvo de um link de cancelar ou reagendar — a sessao do token, se ainda esta agendada e nao comecou, e o paciente dela.
 * Devolve { ok, alvo (o mesmo de _agePaciente_), ctx, x, agora } ou a resposta "vencido". Nenhum dado sai daqui para a resposta.
 */
function _ageLinkAlvo_(token, acao) {
  var vencido = { ok: false, codigo: 'vencido', erro: MSG_LINK_VENCIDO };
  _LINK_ERRADAS_ = 0;
  var t = _ageLerTokenLink_(token, acao);
  if (!t) return _LINK_ERRADAS_ > LINK_TENTATIVAS_MAX ? { ok: false, codigo: 'muitas', erro: MSG_LINK_MUITAS } : vencido;
  if (_linkContar_('link:uso:' + String(token).slice(-32)) > LINK_USOS_MAX) return { ok: false, codigo: 'muitas', erro: MSG_LINK_MUITAS };
  var prof = buscarProfissional(t.profId);
  if (!prof || !_estaAtivo_(prof.ativo)) return vencido;
  var controle = abrirControleDoProfissional(t.profId);
  if (!controle) return vencido;
  var agora = _lemAgora_(), ctx = _ageCtx_(controle, false);
  var x = ctx.sessoes.filter(function (y) { return y.id === t.sessaoId; })[0];
  if (!x || _ageSemRegistro_(x)) return vencido;
  var alvo = _agePaciente_(x.sigla);
  if (!alvo.ok || String(alvo.profissionalId) !== String(t.profId)) return vencido;
  if (!_estaAtivo_(alvo.paciente.ativo)) return vencido; // paciente desativado nao age pelo link (com cracha, o portao ja barra)
  return { ok: true, alvo: alvo, ctx: ctx, x: x, agora: agora, profId: t.profId };
}
/** O que a pagina do link pode mostrar da sessao: dia, hora, modalidade e o prazo — so o que a tela usa. Nenhum nome, e-mail, telefone ou endereco. */
function _ageLinkSessao_(a) {
  var x = a.x, cfg = a.ctx.cfg, noPrazo = _ageNoPrazo_(x.data, x.hora_inicio, a.agora, cfg.prazo_cancelar_horas);
  return { id: x.id, data: x.data, hora: _lemHora_(x.hora_inicio), modalidade: x.modalidade === 'online' ? 'online' : 'presencial',
    no_prazo: noPrazo, cobra_fora: !noPrazo && !x.reposicao_de && cfg.cobrar_cancel_fora === 'Sim' };
}
/**
 * Acao PUBLICA (14.34): o botao "Cancelar" do e-mail, em dois toques. Sem `confirmar`, so MOSTRA a sessao e o que acontece
 * (nada e gravado). Com `confirmar: true`, cancela pelo mesmo caminho do paciente dentro do aplicativo (pacienteCancelarSessao:
 * prazo, politica de cobranca, pedido fechado, aviso ao profissional). Devolve so dia, hora, modalidade e o resultado.
 */
function cancelarSessaoPorLink(token, confirmar) {
  var a = _ageLinkAlvo_(token, 'canc');
  if (!a.ok) return a;
  var x = a.x, quando = { data: x.data, hora: _lemHora_(x.hora_inicio) };
  if (x.estado === 'cancelada') return { ok: true, ja_cancelada: true, data: quando.data, hora: quando.hora };
  if ((x.estado !== 'agendada' && x.estado !== '') || !(_ageMinutosAte_(x.data, x.hora_inicio, a.agora) > 0)) return { ok: false, codigo: 'vencido', erro: MSG_LINK_VENCIDO };
  var s = _ageLinkSessao_(a);
  if (!confirmar) return { ok: true, passo: 'ver', sessao: s, antecedencia_horas: a.ctx.cfg.prazo_cancelar_horas, hoje: a.agora.data };
  _AGE_ATOR_ = 'paciente';
  var r = pacienteCancelarSessao(a.alvo.sigla, x.id);
  if (!r || !r.ok) return { ok: false, erro: (r && r.erro) || MSG_LINK_VENCIDO };
  return { ok: true, cancelada: true, data: quando.data, hora: quando.hora, no_prazo: s.no_prazo, cobrada: s.cobra_fora };
}
/**
 * Acao PUBLICA (14.34): o botao "Reagendar" do e-mail. Sem `dados`, devolve a sessao e os horarios livres da semana de `de`
 * (com as sugestoes do 14.29) — a mesma leitura de lerHorariosLivres. Com `dados` ({ id, data, hora, preferido, sugestao }),
 * faz o pedido pelo mesmo caminho do aplicativo (pacientePedirAgenda, tipo `remarcar`: a sessao e cancelada na hora e o
 * horario novo depende do profissional). Nada sobre cobranca volta daqui.
 */
function reagendarSessaoPorLink(token, de, dados) {
  var a = _ageLinkAlvo_(token, 'reag');
  if (!a.ok) return a;
  var x = a.x, d = dados && typeof dados === 'object' ? dados : null;
  var quando = { data: x.data, hora: _lemHora_(x.hora_inicio) };
  var pend = a.ctx.pedidos.filter(function (p) { return p.sessao_id === x.id && p.estado === 'pendente'; })[0];
  if (d && pend && pend.id === String(d.id || '').trim()) return { ok: true, pedido: true, duplicado: true, data: quando.data, hora: quando.hora }; // o mesmo envio de novo
  if (pend) return { ok: true, ja_pedido: true, data: quando.data, hora: quando.hora };
  if ((x.estado !== 'agendada' && x.estado !== '') || !(_ageMinutosAte_(x.data, x.hora_inicio, a.agora) > 0)) return { ok: false, codigo: 'vencido', erro: MSG_LINK_VENCIDO };
  if (!d) {
    var l = lerHorariosLivres(a.alvo.sigla, de, x.id);
    if (!l || !l.ok) return { ok: false, erro: 'Não foi possível ler os horários agora.' };
    var s = _ageLinkSessao_(a);
    s.cobra_fora = false; // palavra do usuario: no reagendamento o paciente nao le nada sobre cobranca
    // 14.39: o link sem senha continua devolvendo so dia, hora e modalidades — a lista de locais (nome e endereco) fica para quem entra com senha;
    // o pedido feito pelo link mantem o local da sessao original, se o horario o oferece (pacientePedirAgenda)
    var semLocais = function (lista) { return (lista || []).map(function (h) { return { data: h.data, hora: h.hora, modalidades: h.modalidades }; }); };
    return { ok: true, passo: 'ver', sessao: s, hoje: l.hoje, de: l.de, agenda_ate: l.agenda_ate, livres: semLocais(l.livres), sugeridos: semLocais(l.sugeridos), janela_dias: l.janela_dias || 0 };
  }
  _AGE_ATOR_ = 'paciente';
  var r = pacientePedirAgenda(a.alvo.sigla, { id: d.id, tipo: 'remarcar', sessao_id: x.id, data: d.data, hora: d.hora, preferido: d.preferido === true, sugestao: d.sugestao });
  if (!r || !r.ok) return { ok: false, codigo: (r && r.codigo) || '', erro: (r && r.erro) || MSG_LINK_VENCIDO };
  return { ok: true, pedido: true, data: quando.data, hora: quando.hora };
}

/**
 * Acao PUBLICA (sem cracha): o link do e-mail e do WhatsApp. So faz uma coisa — marcar a presenca
 * como confirmada na sessao do token — e so devolve dia, hora, modalidade e ONDE e a sessao (nenhum nome).
 * 14.5.1: o "onde" e o endereco do consultorio que vale na data, com o link do mapa (presencial), ou a sala
 * do Meet daquela sessao (on-line) — o WhatsApp deixou de levar o endereco por extenso.
 * Token invalido nem abre planilha. Sessao cancelada, com situacao marcada ou ja terminada: link vencido.
 * 14.43: com a sessao em andamento (comecou e nao terminou) o link nao confirma nem grava — so devolve dia, hora e onde e (codigo 'andamento').
 */
function confirmarSessaoPorLink(token) {
  var t = _ageLerTokenConfirmar_(token);
  var vencido = { ok: false, codigo: 'vencido', erro: MSG_LINK_VENCIDO };
  if (!t) return vencido;
  var prof = buscarProfissional(t.profId);
  if (!prof || !_estaAtivo_(prof.ativo)) return vencido;
  var controle = abrirControleDoProfissional(t.profId);
  var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
  var agora = _lemAgora_();
  var x = _lembretesLer_(aba).filter(function (y) { return y.id === t.sessaoId; })[0];
  if (!x || (x.estado !== 'agendada' && x.estado !== '')) return vencido;
  var ja = !!x.confirmada_em, cfgL = _ageConfig_(controle);
  // 14.43: com a sessao em andamento o link nao vence — mostra dia, hora e onde e (sala ou endereco) e NAO grava nada
  var faseL = _ageFase_(x.data, x.hora_inicio, _ageDur_(x.duracao_min, cfgL.duracao_slot_min), agora);
  if (faseL === 'durante') {
    var onL = x.modalidade === 'online', endL = onL ? '' : _ageEndereco_(cfgL, x.data, x.local);
    return { ok: false, codigo: 'andamento', erro: '', data: x.data, hora: _lemHora_(x.hora_inicio), hoje: agora.data,
      modalidade: onL ? 'online' : 'presencial', estado: 'agendada', endereco: endL, mapa: onL ? '' : _ageMapaDe_(cfgL, x.data, x.local), meet_link: onL ? String(x.meet_link || '') : '' };
  }
  if (faseL !== 'antes') return vencido;
  _AGE_ATOR_ = 'paciente'; // 14.27
  var cedo = !ja && !_ageConfirmaAberta_(x.data, x.hora_inicio, agora, cfgL); // 14.26.1
  if (!ja && !cedo) _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, { confirmada_em: agora.carimbo, atualizado_em: agora.carimbo, gcal_sinc: 'pendente' }); // 14.11: a confirmacao vai ao evento do Google na rodada seguinte
  var online = x.modalidade === 'online';
  var ender = online ? '' : _ageEndereco_(cfgL, x.data, x.local);
  if (cedo) return { ok: false, codigo: 'cedo', erro: _ageConfirmaAbreFrase_(x.data, x.hora_inicio, cfgL), abre: _ageConfirmaAbreEm_(x.data, x.hora_inicio, cfgL), data: x.data, hora: _lemHora_(x.hora_inicio),
    modalidade: online ? 'online' : 'presencial', estado: 'agendada', endereco: ender, mapa: online ? '' : _ageMapaDe_(cfgL, x.data, x.local), meet_link: online ? String(x.meet_link || '') : '' };
  return { ok: true, ja_confirmada: ja, data: x.data, hora: _lemHora_(x.hora_inicio), modalidade: online ? 'online' : 'presencial',
    estado: 'agendada', endereco: ender, mapa: online ? '' : _ageMapaDe_(cfgL, x.data, x.local), meet_link: online ? String(x.meet_link || '') : '' };
}

/** Marcas dos tres lembretes para uma sessao que nasce ou muda de data: 'dispensado' quando ela ja esta dentro do prazo daquele lembrete. */
function _ageMarcasLembrete_(dataIso, hora, agora, msgs) {
  var mg = msgs || _msgLer_(null); // 14.30: a antecedencia de cada lembrete e a que o profissional escolheu
  var e1 = _msgEnvia_(dataIso, hora, mg.lembrete48.horas), e2 = _msgEnvia_(dataIso, hora, mg.lembrete.horas), e3 = _msgEnvia_(dataIso, hora, mg.lembrete_dia.horas);
  return { lembrete48_em: (e1 && agora.carimbo >= e1) ? 'dispensado' : '', ultimo_aviso_em: (e2 && agora.carimbo >= e2) ? 'dispensado' : '',
    lembrete_dia_em: (e3 && agora.carimbo >= e3) ? 'dispensado' : '' }; // 14.33
}

/** Linha nova em Sessoes, com as marcas dos lembretes. */
function _ageNovaSessao_(ctx, agora, campos) {
  var marcas = _ageMarcasLembrete_(campos.data, campos.hora_inicio, agora, _msgLer_(ctx.controle));
  campos.lembrete48_em = marcas.lembrete48_em; campos.ultimo_aviso_em = marcas.ultimo_aviso_em; campos.lembrete_dia_em = marcas.lembrete_dia_em;
  _ageGravar_(ctx.abaS, COLUNAS_SESSOES, 0, campos);
}

/**
 * Eventos da agenda feitos pelo PACIENTE nos ultimos AGENDA_EVENTOS_DIAS dias, do mais novo ao mais antigo
 * (nenhuma aba nova: saem das colunas que ja existem). tipo: confirmou | agendou (ate o 14.6) | agendar (pedido, 14.7) | cancelou | remarcar | repor.
 */
function _ageEventos_(ctx, pacs, agora) {
  var corte = _lemIso_(_lemDia_(agora.data) - AGENDA_EVENTOS_DIAS), lista = [];
  var nome = function (sigla) { var p = pacs[_siglaChave_(sigla)]; return p ? p.nome : sigla; };
  var ev = function (tipo, x, em) {
    if (!em || em.slice(0, 10) < corte) return;
    var e = { tipo: tipo, sigla: x.sigla, nome: nome(x.sigla), data: x.data, hora: _lemHora_(x.hora_inicio), em: em, sessao: x.id || '' }; // 19.8: o sino abre a sessao
    lista.push(e);
    return e;
  };
  // 14.22: a sessao cancelada pelo proprio pedido de reagendar nao vira um segundo evento ("cancelou"): o evento e o pedido
  var pediuReag = {};
  ctx.pedidos.forEach(function (p) { if (p.tipo === 'remarcar' && p.sessao_id) pediuReag[p.sessao_id + '|' + p.criado_em] = true; });
  ctx.sessoes.forEach(function (x) {
    if (_ageSemRegistro_(x)) return;
    if (x.origem === 'paciente' && !x.reposicao_de) ev('agendou', x, x.criado_em);
    if (x.confirmada_em) ev('confirmou', x, x.confirmada_em);
    if (x.estado === 'cancelada' && x.cancelada_por === 'paciente' && !x.reagendada_para && !pediuReag[x.id + '|' + x.cancelada_em]) ev('cancelou', x, x.cancelada_em);
  });
  ctx.pedidos.forEach(function (p) {
    if (p.estado === 'vencido') { // 14.28: o vencimento aparece no sino (sem e-mail)
      var xo = ctx.sessoes.filter(function (y) { return y.id === p.sessao_id; })[0] || {};
      ev('venceu', { sigla: p.sigla, data: p.data || xo.data || '', hora_inicio: p.hora || xo.hora_inicio || '', id: p.sessao_id || '' }, p.venceu_em);
    }
    if (p.tipo === 'agendar') { ev('agendar', { sigla: p.sigla, data: p.data, hora_inicio: p.hora }, p.criado_em); return; } // 14.7: o pedido, nao a sessao
    var x = ctx.sessoes.filter(function (y) { return y.id === p.sessao_id; })[0];
    if (!x) return;
    // remarcacao: o evento mostra o horario PEDIDO (depois de aprovado, a sessao ja esta nele e a data antiga nao existe mais)
    if (p.tipo === 'repor') ev('repor', x, p.criado_em);
    else { // 14.5: pedido com "horario ideal" (sem horario ate o profissional escolher) leva a sugestao
      var e = ev('remarcar', p.data ? { sigla: x.sigla, data: p.data, hora_inicio: p.hora, id: x.id } : x, p.criado_em);
      if (e && p.sugestao) { e.sugestao = p.sugestao; e.sem_horario = !p.data; }
    }
  });
  // 14.36.1: "ainda nao agendou" — o toque abre a Agenda no dia de hoje; `lembrado` e o dia em que o lembrete saiu
  _ageNaoAgendou_(ctx, agora).forEach(function (n) {
    var e = ev('nao_agendou', { sigla: n.sigla, data: agora.data, hora_inicio: '' }, n.prazo_em);
    if (e) e.lembrado = n.lembrado_em.slice(0, 10);
  });
  return lista.sort(function (a, b) { return a.em < b.em ? 1 : (a.em > b.em ? -1 : 0); }).slice(0, 60);
}

/** Grava uma chave da Config_Agenda (cria a aba se preciso). */
function _ageConfigGravar_(controle, chave, valor) {
  if (_MEMO_.age) _MEMO_.age.cfg = new Map(); // 14.12
  _loteLimpar_(); // 14.45
  var aba = _gradeObterOuCriarAba_(controle, GRADE_ABA_CONFIG, ['chave', 'valor']);
  var v = aba.getDataRange().getDisplayValues();
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][0]).trim() === chave) { aba.getRange(i + 1, 2).setValue(_lemCelula_(valor)); return; }
  }
  aba.appendRow([chave, _lemCelula_(valor)]);
}

/** Janelas ativas da Grade: [ { dia_semana, ini, fim (minutos), modalidade } ]. */
function _ageJanelas_(controle) {
  var aba = controle ? controle.getSheetByName(GRADE_ABA_HORARIOS) : null;
  if (!aba) return [];
  var v = aba.getDataRange().getDisplayValues();
  if (v.length < 2) return [];
  var cab = v[0], iD = cab.indexOf('dia_semana'), iI = cab.indexOf('hora_inicio'), iF = cab.indexOf('hora_fim'), iM = cab.indexOf('modalidade'), iA = cab.indexOf('ativo'), iL = cab.indexOf('locais');
  var lista = [];
  for (var r = 1; r < v.length; r++) {
    var dia = parseInt(v[r][iD], 10), ini = _ageMin_(v[r][iI]), fim = _ageMin_(v[r][iF]);
    if (!(dia >= 1 && dia <= 7) || ini === null || fim === null || fim <= ini) continue;
    if (iA >= 0 && String(v[r][iA] || 'sim').trim().toLowerCase() === 'nao') continue;
    lista.push({ dia_semana: dia, ini: ini, fim: fim, modalidade: String(v[r][iM] || '').trim(), locais: _gradeLocaisIds_(iL >= 0 ? v[r][iL] : '') }); // 14.39
  }
  return lista;
}
/** 14.39: a celula `locais` da Grade (ids separados por espaco) como lista. */
function _gradeLocaisIds_(celula) {
  return String(celula === undefined || celula === null ? '' : celula).replace(/^'/, '').split(/[\s,]+/).filter(function (x) { return !!x; });
}
/** 14.39: o local vale naquela data? (ativo e, se tem "a partir de", a data ja chegou). Pura. */
function _ageLocalValeEm_(l, dataIso) {
  return !!l && l.ativo && (!l.desde || !dataIso || l.desde <= dataIso);
}
/**
 * 14.39: os locais que um periodo da Grade oferece numa data. Com locais marcados no periodo: os marcados que valem na data
 * (nenhum = o periodo nao oferece horario nesse dia). Sem locais marcados (Grade de antes do 14.39): o local padrao de cada
 * modalidade naquela data — o mesmo comportamento de antes. Pura.
 */
function _ageJanelaLocais_(cfg, j, dataIso) {
  var ls = (cfg && cfg.locais) || [], ids = (j && j.locais) || [];
  if (ids.length) return ls.filter(function (l) { return ids.indexOf(l.id) !== -1 && _ageLocalValeEm_(l, dataIso); });
  var mods = j.modalidade === 'ambas' ? ['presencial', 'online'] : [j.modalidade === 'online' ? 'online' : 'presencial'], saida = [];
  mods.forEach(function (m) { var l = _ageLocalDe_(cfg, { modalidade: m, data: dataIso }); if (l) saida.push(l); });
  return saida;
}
/** 14.39: o local como o paciente o ve (nome, tipo e endereco; nada de valor). */
function _ageLocalPaciente_(l) {
  return { id: l.id, nome: l.nome, tipo: l.tipo, endereco: l.tipo === 'online' ? '' : String(l.endereco || '') };
}

/** O horario cabe inteiro numa janela aberta da Grade? */
function _ageNaGrade_(janelas, dataIso, ini, dur) {
  var dow = _ageDow_(_lemDia_(dataIso));
  return janelas.some(function (j) { return j.dia_semana === dow && ini >= j.ini && ini + dur <= j.fim; });
}

/**
 * Tudo o que uma acao da agenda precisa, lido uma vez: sessoes (todas), ativas (nao canceladas),
 * bloqueios, series, pedidos e a config. Com `criar`, as abas nascem.
 */
/** 14.45: as abas que o contexto da Agenda le (funcao, e nao lista fixa: algumas constantes sao declaradas mais abaixo no arquivo). */
function _loteAgenda_() { return [GRADE_ABA_CONFIG, ABA_LOCAIS, ABA_SESSOES, ABA_SERIES, ABA_BLOQUEIOS, ABA_PEDIDOS_AGENDA]; }
function _ageCtx_(controle, criar) {
  return _loteCom_(controle, _loteAgenda_(), function () {
    var c = { controle: controle, cfg: _ageConfig_(controle) };
    c.abaS = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, criar);
    c.abaR = _ageAba_(controle, ABA_SERIES, COLUNAS_SERIES, criar);
    c.abaB = _ageAba_(controle, ABA_BLOQUEIOS, COLUNAS_BLOQUEIOS, criar);
    c.abaP = _ageAba_(controle, ABA_PEDIDOS_AGENDA, COLUNAS_PEDIDOS_AGENDA, criar);
    c.sessoes = _ageLer_(c.abaS); // 14.12: cada aba da Agenda e lida uma vez por chamada
    c.series = _ageLer_(c.abaR);
    c.bloqueios = _ageLer_(c.abaB);
    c.pedidos = _agePedidosVencer_(_ageLer_(c.abaP), _lemAgora_()); // 14.28
    return c;
  });
}

/**
 * 14.28 (decisao do usuario): pedido sem resposta vence. Com dia e hora, vence quando esse horario chega; so com texto,
 * PEDIDO_SEM_DATA_DIAS depois de feito. Nada e gravado: o pedido continua 'pendente' na planilha e a leitura o entrega como
 * 'vencido' (com `venceu_em`), de modo que toda regra que procura pedido pendente deixa de ve-lo.
 */
var PEDIDO_SEM_DATA_DIAS = 7;
function _agePedidoVenceEm_(p) {
  if (_lemDia_(p.data) !== null && _lemHora_(p.hora)) return p.data + ' ' + _lemHora_(p.hora);
  var c = String(p.criado_em || ''), d = _lemDia_(c.slice(0, 10));
  return d === null ? '' : _lemIso_(d + PEDIDO_SEM_DATA_DIAS) + ' ' + (c.slice(11, 16) || '00:00');
}
function _agePedidosVencer_(lista, agora) {
  lista.forEach(function (p) {
    if (p.estado !== 'pendente') return;
    var v = _agePedidoVenceEm_(p);
    if (v && v <= agora.carimbo) { p.estado = 'vencido'; p.venceu_em = v; }
  });
  return lista;
}
function _ageAtiva_(x) { return x.estado !== 'cancelada'; }
/** 14.6: sessao cancelada e COBRADA — continua na grade do profissional (apagada, sem ocupar o horario) para poder ser reposta. */
/** 14.24: sessao que saiu sem ser cancelamento de ninguem — as recorrentes mudaram ('edicao_serie') ou foi marcada por engano e apagada
 *  ('engano'). A linha fica na planilha; nenhuma leitura a mostra (profissional, paciente, historico, sino, resumo). */
var MSG_AGE_NAO_APAGA = 'Esta sessão não pode ser apagada. Use o cancelamento.';
var MSG_AGE_NAO_APAGA_PAGA = 'Esta sessão tem pagamento lançado e não pode ser apagada. Use o cancelamento.';
function _ageSemRegistro_(x) { return x.cancelada_por === 'edicao_serie' || x.cancelada_por === 'engano'; }
function _ageCanceladaCobrada_(x) { return x.estado === 'cancelada' && x.cobrada === 'Sim' && !_ageSemRegistro_(x); }
/** 14.19: toda sessao cancelada por alguem (paciente ou profissional) continua na grade, apagada e sem ocupar o horario, com a etiqueta. */
function _ageCanceladaVisivel_(x) { return x.estado === 'cancelada' && !_ageSemRegistro_(x); }
/** 14.19: o momento que conta para o prazo do cancelamento — quando o paciente avisou ('AAAA-MM-DD HH:mm'), nunca depois de agora. */
function _ageAvisouEm_(texto, agora) {
  var m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(String(texto || '').trim());
  if (!m || _lemDia_(m[1]) === null || _ageMin_(m[2]) === null) return { data: agora.data, hora: agora.hora, carimbo: agora.carimbo };
  var antes = m[1] < agora.data || (m[1] === agora.data && m[2] <= agora.hora);
  return antes ? { data: m[1], hora: m[2], carimbo: m[1] + ' ' + m[2] } : { data: agora.data, hora: agora.hora, carimbo: agora.carimbo };
}
/** 14.19: o paragrafo do e-mail de cancelamento (um lugar so: o e-mail e a previa que a janela mostra antes de salvar). */
function _ageTextoCancelamento_(x, prof) {
  return 'A sessão de ' + _ageDataBR_(x.data) + ' às ' + _lemHora_(x.hora_inicio) + ' com ' + prof + ' foi cancelada. Para marcar outra data, acesse Minhas sessões.';
}

/** O bloqueio pega o intervalo [ini, ini + dur) do dia `dataIso`? */
function _ageBloqueioPega_(b, dataIso, ini, dur) {
  var d = _lemDia_(dataIso), di = _lemDia_(b.data_inicio), df = _lemDia_(b.data_fim || b.data_inicio);
  if (d === null || di === null || df === null) return false;
  var todo = String(b.dia_todo || '').toLowerCase() === 'sim';
  var hi = todo ? 0 : _ageMin_(b.hora_inicio), hf = todo ? 1440 : _ageMin_(b.hora_fim);
  if (hi === null || hf === null) return false;
  var a = d * 1440 + ini;
  return a < df * 1440 + hf && di * 1440 + hi < a + dur;
}

/** '' (livre) | 'ocupado' (ha sessao) | 'bloqueado' (ha bloqueio). `ignorar`: ids de sessao fora da conta. */
/** 14.40: o id do local de uma sessao (o gravado, ou o padrao da modalidade naquela data); '' se nao ha locais. */
function _ageLocalId_(cfg, x) { var l = _ageLocalDe_(cfg, x); return l ? l.id : ''; }
/** 14.40: ha bloqueio DAQUELE local pegando o intervalo? (o bloqueio de todos os locais e conferido por _ageOcupado_) */
function _ageBloqueioDoLocal_(ctx, dataIso, ini, dur, localId) {
  if (!localId) return false;
  for (var j = 0; j < ctx.bloqueios.length; j++) { var b = ctx.bloqueios[j]; if (b.local && b.local === localId && _ageBloqueioPega_(b, dataIso, ini, dur)) return true; }
  return false;
}
// 14.40: `localId` = o local da sessao que quer o horario. Bloqueio de um local so so fecha o horario para sessao DAQUELE local
// ('bloqueado_local'); sem `localId` (quem pergunta se o horario existe, como os horarios livres), ele nao conta — os livres tiram o local.
function _ageOcupado_(ctx, dataIso, hora, dur, ignorar, localId) {
  var ini = _ageMin_(hora), fora = ignorar || {};
  for (var i = 0; i < ctx.sessoes.length; i++) {
    var x = ctx.sessoes[i];
    if (!_ageAtiva_(x) || x.data !== dataIso || fora[x.id]) continue;
    if (_ageSobrepoe_(ini, dur, _ageMin_(x.hora_inicio), _ageDur_(x.duracao_min, ctx.cfg.duracao_slot_min))) return 'ocupado';
  }
  for (var j = 0; j < ctx.bloqueios.length; j++) if (!ctx.bloqueios[j].local && _ageBloqueioPega_(ctx.bloqueios[j], dataIso, ini, dur)) return 'bloqueado';
  if (_ageBloqueioDoLocal_(ctx, dataIso, ini, dur, localId)) return 'bloqueado_local';
  return '';
}

function _ageRecusa_(motivo) {
  if (motivo === 'bloqueado_local') return { ok: false, codigo: 'bloqueado', local: true, erro: MSG_AGE_BLOQUEADO_LOCAL }; // 14.40
  return { ok: false, codigo: motivo, erro: motivo === 'bloqueado' ? MSG_AGE_BLOQUEADO : MSG_AGE_OCUPADO };
}

/** Pacientes da Controle por sigla: { nome, primeiro, telefone, email, ativo }. */
function _agePacientes_(controle) {
  if (_MEMO_.age && controle && _MEMO_.age.pacs.get(controle)) return _MEMO_.age.pacs.get(controle); // 14.12
  var mapa = {};
  if (_MEMO_.age && controle) _MEMO_.age.pacs.set(controle, mapa);
  lerAbaComoObjetos(controle, ABA_PACIENTES).forEach(function (p) {
    var sigla = _siglaChave_(p.sigla);
    if (!sigla) return;
    var nome = String(p.ind_nome || p.nome || '').trim();
    mapa[sigla] = { nome: nome || String(p.sigla).trim(), primeiro: _lemPrimeiroNome_(p), telefone: normalizarTelefone(p.telefone),
      email: normalizarEmail(p.email), ativo: _estaAtivo_(p.ativo), frequencia: String(p.frequencia || '').trim().toLowerCase(), // 14.29
      valor: String(p.valor_sessao === undefined || p.valor_sessao === null ? '' : p.valor_sessao).replace(/[^0-9.,]/g, '').slice(0, 12) }; // 14.7: a sessao aprovada nasce com o valor do cadastro
  });
  var excluidos = _excluidosLer_(controle); // 19.6
  Object.keys(excluidos).forEach(function (sig) { if (!mapa[sig]) mapa[sig] = { nome: excluidos[sig] + MARCA_EXCLUIDO, primeiro: '', telefone: '', email: '', ativo: false, valor: '', excluido: true }; });
  return mapa;
}

function _ageAvisosLista_(v) {
  var visto = {}, lista = [];
  (Array.isArray(v) ? v : String(v === undefined || v === null ? '' : v).split(',')).forEach(function (x) {
    var t = String(x).trim();
    if (AGENDA_AVISOS.indexOf(t) !== -1 && !visto[t]) { visto[t] = true; lista.push(t); }
  });
  return lista;
}

/** Data em que a sessao `id` foi reposta ('' se nao foi): a reposicao ativa que aponta para ela. */
function _ageRepostaEm_(ctx, id) {
  var r = ctx.sessoes.filter(function (x) { return x.reposicao_de === id && _ageAtiva_(x); })[0];
  return r ? r.data : '';
}

/** A sessao pode ganhar reposicao? Cobrada, por falta ou cancelamento, e ainda nao reposta. */
function _agePodeRepor_(ctx, x) {
  return x.cobrada === 'Sim' && (x.estado === 'falta' || x.estado === 'cancelada') && !x.reposicao_de && !_ageRepostaEm_(ctx, x.id);
}

/** 14.22: a sessao nova de uma sessao reagendada (ou null) e a original de uma sessao que nasceu de um reagendamento (ou null). */
function _ageReagendadaEm_(ctx, x) {
  return x.reagendada_para ? (ctx.sessoes.filter(function (y) { return y.id === x.reagendada_para; })[0] || null) : null;
}
function _ageReagendadaDe_(ctx, x) {
  return ctx.sessoes.filter(function (y) { return y.reagendada_para === x.id; })[0] || null;
}
/**
 * 14.22: da data nova a uma sessao JA cancelada e liga as duas. A cobranca calculada no cancelamento continua valendo:
 * original cobrada = a nova nao gera outra (e a reposicao dela); original nao cobrada = a nova e uma sessao comum.
 * O paciente sempre confirma depois (14.5.4): a nova nasce a confirmar.
 */
function _ageReagendar_(ctx, agora, x, data, hora, extra) {
  var novoId = ('rg-' + x.id).slice(0, 60), semCobranca = x.cobrada === 'Sim' || !!x.reposicao_de;
  var nova = { id: novoId, sigla: x.sigla, data: data, hora_inicio: hora, duracao_min: String(_ageDur_(x.duracao_min, ctx.cfg.duracao_slot_min)),
    modalidade: (extra && extra.local) ? extra.local.tipo : x.modalidade, local: (extra && extra.local) ? extra.local.id : (x.local || ''), // 14.39: o local escolhido no pedido
    valor: x.valor, notas: x.notas || '', estado: 'agendada', cobrada: semCobranca ? 'Nao' : '',
    reposicao_de: x.reposicao_de || (x.cobrada === 'Sim' ? x.id : ''), origem: extra.origem, avisos: x.avisos,
    criado_em: agora.carimbo, criado_por: extra.criado_por, atualizado_em: agora.carimbo };
  _ageNovaSessao_(ctx, agora, nova);
  _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { reagendada_para: novoId, atualizado_em: agora.carimbo });
  x.reagendada_para = novoId;
  return nova;
}
/** 14.22: a frase do reagendamento (a previa que a janela mostra antes de salvar; a mesma construcao do e-mail "Sessao remarcada"). */
function _ageTextoReagendamento_(x, prof, data, hora) {
  return 'Sua sessão com ' + prof + ' passou de ' + _ageDataBR_(x.data) + ' às ' + _lemHora_(x.hora_inicio) + ' para ' + _ageDataBR_(data) + ' às ' + hora + '.';
}

/** Sessao como a tela do profissional a recebe. */
function _ageSessaoProf_(ctx, x, pacs) {
  var p = pacs[_siglaChave_(x.sigla)] || { nome: x.sigla, telefone: '', email: '' };
  return { id: x.id, sigla: x.sigla, nome: p.nome, data: x.data, hora: _lemHora_(x.hora_inicio),
    duracao_min: _ageDur_(x.duracao_min, ctx.cfg.duracao_slot_min), modalidade: x.modalidade === 'online' ? 'online' : 'presencial',
    local: (function (l) { return l ? l.id : ''; })(_ageLocalDe_(ctx.cfg, x)), // 14.38: o local que vale para a sessao (o gravado ou o padrao)
    valor: x.valor, notas: x.notas, serie_id: x.serie_id, estado: x.estado || 'agendada', cobrada: x.cobrada,
    reposicao_de: x.reposicao_de, reposta_em: _ageRepostaEm_(ctx, x.id), pode_repor: _agePodeRepor_(ctx, x), origem: x.origem || 'profissional',
    pode_apagar: _agePodeApagar_(ctx, x), // 14.24
    confirmada: !!x.confirmada_em, avisos: _ageAvisosDaSessao_(x.avisos), cancelada_por: x.cancelada_por,
    cancel_motivo: x.cancel_motivo || '', cancel_avisou_em: x.cancel_avisou_em || '', cancelada_em: x.cancelada_em || '', // 14.19
    cancel_no_prazo: x.cancel_no_prazo || '', // 14.20
    reagendada_para: (function (n) { return n ? { id: n.id, data: n.data, hora: _lemHora_(n.hora_inicio) } : null; })(_ageReagendadaEm_(ctx, x)), // 14.22
    reagendada_de: (function (o) { return o ? { id: o.id, data: o.data, hora: _lemHora_(o.hora_inicio) } : null; })(_ageReagendadaDe_(ctx, x)),
    pedido_reagendar: ctx.pedidos.some(function (q) { return q.sessao_id === x.id && q.tipo === 'remarcar' && q.estado === 'pendente'; }),
    link_confirmar: ((x.estado === 'agendada' || x.estado === '') && ctx.profId) ? _ageLinkConfirmar_(ctx.profId, x.id) : '', // 14.4
    meet_link: x.modalidade === 'online' ? (x.meet_link || '') : '', endereco: x.modalidade === 'online' ? '' : _ageEndereco_(ctx.cfg, x.data, x.local), // 14.5
    mapa: x.modalidade === 'online' ? '' : _ageMapaDe_(ctx.cfg, x.data, x.local), no_calendar: !!x.gcal_evento,
    telefone: p.telefone, tem_email: !!p.email,
    proxima: _ageProximaDoPaciente_(ctx, x), confirmada_em: x.confirmada_em || '', aviso_ultimo: _ageAvisoUltimo_(x), // 14.27: o balao da grade
    credito: _ageViraCredito_(ctx, x), // 14.28: cancelada sem cobranca que ja estava paga
    confirma_abre: ((x.estado === 'agendada' || x.estado === '') && !x.confirmada_em && _ageMinutosAte_(x.data, x.hora_inicio, _lemAgora_()) > 0 && !_ageConfirmaAberta_(x.data, x.hora_inicio, _lemAgora_(), ctx.cfg)) ? _ageConfirmaAbreEm_(x.data, x.hora_inicio, ctx.cfg) : null };
}
/** 14.28: a sessao cancelada sem cobranca ja tinha pagamento confirmado? (o valor volta como credito). So le o financeiro quando ha uma dessas na leitura. */
function _ageViraCredito_(ctx, x) {
  if (x.estado !== 'cancelada' || x.cobrada === 'Sim' || !ctx.controle) return false;
  if (!ctx._pagas) {
    ctx._pagas = {};
    var conf = {};
    _lembretesLer_(_finAba_(ctx.controle, ABA_FIN_PAGAMENTOS, false)).forEach(function (p) { if (p.situacao === 'confirmado') conf[p.id] = true; });
    _lembretesLer_(_finAba_(ctx.controle, ABA_FIN_ALOCACOES, false)).forEach(function (a) { if (conf[a.pagamento_id] && (parseInt(a.valor, 10) || 0) > 0) ctx._pagas[a.sessao_id] = true; });
  }
  return !!ctx._pagas[x.id];
}
/** 14.27: a proxima sessao agendada do mesmo paciente depois desta ('' se nao ha). O indice por paciente e montado uma vez por leitura. */
function _ageProximaDoPaciente_(ctx, x) {
  if (!ctx._prox) {
    ctx._prox = {};
    ctx.sessoes.forEach(function (y) { if (y.estado !== 'agendada' && y.estado !== '') return; var k = _siglaChave_(y.sigla); (ctx._prox[k] = ctx._prox[k] || []).push(y.data + ' ' + _lemHora_(y.hora_inicio)); });
    Object.keys(ctx._prox).forEach(function (k) { ctx._prox[k].sort(); });
  }
  var eu = x.data + ' ' + _lemHora_(x.hora_inicio), lista = ctx._prox[_siglaChave_(x.sigla)] || [];
  for (var i = 0; i < lista.length; i++) if (lista[i] > eu) return lista[i].slice(0, 10);
  return '';
}
/** 14.27: o ultimo e-mail enviado sobre a sessao: { tipo, em } ou null. Sessao anterior ao pacote: sai das marcas dos lembretes. */
function _ageAvisoUltimo_(x) {
  var v = String(x.aviso_ultimo || '').split('|');
  if (v.length === 2 && _lemDia_(v[1].slice(0, 10)) !== null) return { tipo: v[0], em: v[1] };
  var m24 = String(x.ultimo_aviso_em || ''), m48 = String(x.lembrete48_em || ''), mDia = String(x.lembrete_dia_em || '');
  if (_lemDia_(mDia.slice(0, 10)) !== null) return { tipo: 'lembrete_dia', em: mDia };
  if (_lemDia_(m24.slice(0, 10)) !== null) return { tipo: 'lembrete', em: m24 };
  if (_lemDia_(m48.slice(0, 10)) !== null) return { tipo: 'lembrete48', em: m48 };
  return null;
}

/** Pedidos pendentes, com o que a tela mostra (nome e a sessao a que se referem). */
function _agePedidosPendentes_(ctx, pacs) {
  return ctx.pedidos.filter(function (p) { return p.estado === 'pendente'; }).map(function (p) {
    var x = (p.sessao_id && ctx.sessoes.filter(function (y) { return y.id === p.sessao_id; })[0]) || {};
    var pac = pacs[_siglaChave_(p.sigla)] || { nome: p.sigla };
    return { id: p.id, sigla: p.sigla, nome: pac.nome, tipo: p.tipo, sessao_id: p.sessao_id, sessao_data: x.data || '',
      sessao_hora: _lemHora_(x.hora_inicio), data: p.data, hora: _lemHora_(p.hora), criado_em: p.criado_em, sugestao: p.sugestao || '', // 14.5
      modalidade: p.tipo === 'agendar' ? (p.modalidade === 'online' ? 'online' : 'presencial') : '', // 14.7
      local: p.local || '', local_nome: (function (l) { return l ? l.nome : ''; })(((ctx.cfg && ctx.cfg.locais) || []).filter(function (y) { return y.id === p.local; })[0]) }; // 14.39
  });
}

/** Leitura do periodo para a tela do profissional (uma chamada: sessoes, bloqueios, feriados, pedidos, series, config). */
function _ageLeitura_(ctx, de, ate, pacs, agora) {
  var hoje = agora.data, h = _lemDia_(hoje);
  var a = _lemDia_(de), b = _lemDia_(ate);
  if (a === null) a = h - 7;
  if (b === null || b < a) b = a + 41;
  if (b - a > AGENDA_LEITURA_DIAS) b = a + AGENDA_LEITURA_DIAS;
  var deIso = _lemIso_(a), ateIso = _lemIso_(b);
  var sessoes = ctx.sessoes.filter(function (x) { return x.data >= deIso && x.data <= ateIso && (_ageAtiva_(x) || _ageCanceladaVisivel_(x)); })
    .map(function (x) { return _ageSessaoProf_(ctx, x, pacs); });
  var series = {};
  sessoes.forEach(function (x) {
    if (!x.serie_id || series[x.serie_id]) return;
    var r = ctx.series.filter(function (y) { return y.id === x.serie_id; })[0];
    if (r) series[r.id] = { cada: parseInt(r.cada, 10) || 1, unidade: r.unidade, dias_semana: String(r.dias_semana || '').split(',').filter(String).map(Number),
      modo_mes: r.modo_mes, fim_tipo: r.fim_tipo, fim_n: parseInt(r.fim_n, 10) || 0, fim_data: r.fim_data };
  });
  var externa = ctx.profId ? _calEstadoTela_(ctx.profId, ctx.cfg) : null; // 14.8
  if (externa) {
    var futOn = ctx.sessoes.filter(function (x) {
      return x.modalidade === 'online' && (x.estado === 'agendada' || x.estado === '') && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
    });
    externa.links_novos = futOn.filter(function (x) { return x.meet_troca === 'pendente'; }).length;
    externa.links_fila = futOn.filter(function (x) { return x.meet_troca === 'fila'; }).length;
  }
  var bloqSaida = function (x) { return { id: x.id, data_inicio: x.data_inicio, hora_inicio: _lemHora_(x.hora_inicio), data_fim: x.data_fim || x.data_inicio,
    hora_fim: _lemHora_(x.hora_fim), dia_todo: String(x.dia_todo || '').toLowerCase() === 'sim', nome: x.nome,
    local: x.local || '', local_nome: (function (l) { return l ? l.nome : ''; })(x.local ? (ctx.cfg.locais || []).filter(function (y) { return y.id === x.local; })[0] : null) }; }; // 14.40
  var bloqueios = ctx.bloqueios.filter(function (x) { return x.data_inicio <= ateIso && (x.data_fim || x.data_inicio) >= deIso; }).map(bloqSaida);
  // 14.16: a tela "Bloquear datas" lista todos os bloqueios de hoje em diante, e nao so os do periodo mostrado na grade
  var bloqFuturos = ctx.bloqueios.filter(function (x) { return (x.data_fim || x.data_inicio) >= hoje; }).map(bloqSaida)
    .sort(function (a, b) { var p = a.data_inicio + ' ' + a.hora_inicio, q = b.data_inicio + ' ' + b.hora_inicio; return p < q ? -1 : (p > q ? 1 : 0); });
  return { de: deIso, ate: ateIso, hoje: hoje, agora_hora: agora.hora, config: ctx.cfg, sessoes: sessoes, series: series, bloqueios: bloqueios, bloqueios_futuros: bloqFuturos,
    feriados: _ageFeriadosEntre_(deIso, ateIso), pedidos: _agePedidosPendentes_(ctx, pacs),
    lembretes: _lemAgEntre_(ctx.controle, deIso, ateIso, pacs), // 14.26
    mensagens: (function (m) { var r = {}; MSG_ORDEM.forEach(function (t) { r[t] = { ligado: m[t].ligado, horas: m[t].horas }; }); return r; })(_msgLer_(ctx.controle)), // 14.30; 14.33: todos os e-mails (a tela esconde o botao do que esta desligado)
    eventos: _ageEventos_(ctx, pacs, agora), eventos_vistos_ate: ctx.cfg.agenda_vistos_ate || '', // 14.4
    agenda_externa: externa, ocupados: (externa && externa.ocupado) ? _calOcupadosTela_(ctx.profId, ctx.cfg, deIso, ateIso) : [] }; // 14.8
}

/** 14.26: lembretes do profissional. A aba nasce no primeiro lembrete; enquanto nao existe, a leitura custa so a procura pelo nome. */
function _lemAgLer_(controle) {
  var aba = _ageAba_(controle, ABA_LEMBRETES_AGENDA, COLUNAS_LEMBRETES_AGENDA, false);
  return aba ? _ageLer_(aba) : [];
}
/** O que a tela mostra de um lembrete. O paciente vinculado vai so pelo nome (e a sigla, para a tela abrir o vinculo ao editar). */
function _lemAgSaida_(x, pacs) {
  var p = x.sigla ? pacs[_siglaChave_(x.sigla)] : null;
  return { id: x.id, data: x.data, hora: _lemHora_(x.hora), nome: x.nome, comentario: x.comentario || '', sigla: p ? x.sigla : '', paciente: p ? p.nome : '', feito: !!x.feito_em };
}
function _lemAgEntre_(controle, deIso, ateIso, pacs) {
  return _lemAgLer_(controle).filter(function (x) { return x.data >= deIso && x.data <= ateIso; }).map(function (x) { return _lemAgSaida_(x, pacs); })
    .sort(function (a, b) { var p = a.data + ' ' + a.hora, q = b.data + ' ' + b.hora; return p < q ? -1 : (p > q ? 1 : 0); });
}

/** Profissional do cracha + a Controle dele. */
function _ageProf_(s) {
  var auth = _authProfissional_(s);
  if (!auth.ok) return auth;
  var controle = abrirControleDoProfissional(auth.profissional.profissional_id);
  if (!controle) return { ok: false, erro: 'Controle do profissional não encontrada.' };
  return { ok: true, profissionalId: auth.profissional.profissional_id, controle: controle, nome: auth.profissional.nome_completo };
}

/** Fecha a resposta de uma acao do profissional que gravou: a agenda do periodo que a tela esta mostrando vai junto (sem chamada nova). */
function _ageResposta_(alvo, resp, periodo, agora) {
  var p = periodo && typeof periodo === 'object' ? periodo : {};
  _calSincronizar_(alvo.controle, alvo.profissionalId, { max: 3, agora: agora }); // 14.5: o espelho no Calendar (nunca derruba a acao)
  _calSincLembretes_(alvo.controle, alvo.profissionalId, { max: 2, agora: agora }); // 14.31: os lembretes do profissional tambem
  var ctx = _ageCtx_(alvo.controle, false);
  ctx.profId = alvo.profissionalId; // 14.4: o link de confirmacao de cada sessao
  resp.agenda = _ageLeitura_(ctx, p.de, p.ate, _agePacientes_(alvo.controle), agora);
  return resp;
}

function _ageIdValido_(id) { return /^[A-Za-z0-9-]{8,64}$/.test(String(id === undefined || id === null ? '' : id).trim()); }

/** Confere os campos de uma sessao que vieram da tela. */
function _ageValidarSessao_(d, cfg) {
  var v = { data: String(d.data || '').trim(), hora: _lemHora_(d.hora), dur: _ageDur_(d.duracao_min, cfg.duracao_slot_min),
    modalidade: d.modalidade === 'online' ? 'online' : 'presencial',
    local: undefined, // 14.38
    valor: String(d.valor === undefined || d.valor === null ? '' : d.valor).replace(/[^0-9.,]/g, '').slice(0, 12),
    notas: String(d.notas === undefined || d.notas === null ? '' : d.notas).replace(/\s+/g, ' ').trim().slice(0, AGENDA_NOTAS_MAX),
    avisos: (function (l) { return l.join(',') + (l.indexOf('lembrete_dia') === -1 ? (l.length ? ',' : '') + AVISO_SEM_DIA : ''); })(_ageAvisosLista_(d.avisos)) }; // 14.33: sem o lembrete do dia, grava a marca
  if (_lemDia_(v.data) === null) return { ok: false, erro: 'Escolha a data.' };
  if (!v.hora) return { ok: false, erro: 'Escolha o horário.' };
  if (_ageMin_(v.hora) + v.dur > 1440) return { ok: false, erro: 'Escolha o horário.' };
  if (d.local !== undefined && d.local !== null && String(d.local) !== '') { // 14.38: o local escolhido na janela manda na modalidade
    var locV = ((cfg && cfg.locais) || []).filter(function (l) { return l.id === String(d.local); })[0];
    if (!locV) return { ok: false, codigo: 'sem_local', erro: 'Escolha o local.' };
    v.local = locV.id; v.modalidade = locV.tipo;
  }
  v.ok = true;
  return v;
}

// ---------- 14.30: mensagens editaveis pelo profissional ----------
// O padrao mora aqui; a aba `Mensagens` da Controle guarda so o que o profissional mudou (uma linha por e-mail, texto literal).
// Marcadores do texto: {paciente} {profissional} {dia} {quando} {antes} {depois} {quantas} {pedido} {onde} {prazo}.
var ABA_MENSAGENS = 'Mensagens';
var MSG_CONVITE_PRIMEIRA_VEZ = "Na primeira vez, toque em 'Adicionar à agenda' para a sessão entrar no seu calendário. As próximas sessões entrarão de forma automática."; // 14.35: redacao do usuario
var COLUNAS_MENSAGENS = ['id', 'ligado', 'horas', 'assunto', 'titulo', 'texto', 'atualizado_em', 'confirmar', 'reagendar', 'cancelar', 'avisar_dias'];
var MSG_AVISAR_DIAS = [3, 7, 14]; // 14.36.1: em quantos dias o profissional e avisado de que o paciente nao agendou (0 = nao avisar); so o e-mail `agendar` tem // 14.34: os botoes "Reagendar" e "Cancelar" de cada e-mail; // 14.33: `confirmar` = o e-mail leva o botao "Confirmar presenca"
var MSG_HORAS = [72, 48, 36, 24, 12, 6, 3];
// 14.42: o assunto padrao antigo, gravado na aba Mensagens por quem salvou o e-mail sem mexer no assunto, vale como o padrao de hoje
var MSG_ASSUNTO_ANTIGO = { remarcacao: 'Sessão remarcada — COGNIATIVO' };
var MSG_ORDEM = ['confirmacao', 'serie', 'lembrete48', 'lembrete', 'lembrete_dia', 'cancelamento', 'remarcacao', 'pedido_aprovado', 'pedido_recusado', 'agendar', 'novo_link']; // 14.36 + 21.4.5
var MSG_PADRAO = {
  confirmacao: { nome: 'Sessão agendada', auto: false, confirma: true, acoes: true, horas: 0, marcas: ['paciente', 'profissional', 'dia', 'onde', 'prazo'], assunto: 'Sessão agendada — COGNIATIVO', titulo: 'Sua sessão está agendada',
    texto: 'Sua sessão com {profissional} está marcada para {dia}.' },
  serie: { nome: 'Sessões recorrentes agendadas', auto: false, horas: 0, marcas: ['paciente', 'profissional', 'quantas', 'dia', 'onde'], assunto: 'Sessões agendadas — COGNIATIVO', titulo: 'Suas sessões estão agendadas',
    texto: 'Foram marcadas {quantas} sessões com {profissional}. A primeira é {dia}. Todas as datas estão em Minhas sessões.' },
  lembrete48: { nome: 'Primeiro lembrete', auto: true, confirma: true, acoes: true, horas: 48, marcas: ['paciente', 'profissional', 'dia', 'onde', 'prazo'], assunto: 'Lembrete de sessão — COGNIATIVO', titulo: 'Sua sessão é em dois dias',
    texto: 'Lembrete da sua sessão com {profissional}: {dia}.' },
  lembrete: { nome: 'Segundo lembrete', auto: true, confirma: true, acoes: true, horas: 36, marcas: ['paciente', 'profissional', 'dia', 'onde', 'prazo'], assunto: 'Lembrete de sessão — COGNIATIVO', titulo: 'Sua sessão está chegando',
    texto: 'Lembrete da sua sessão com {profissional}: {dia}.' },
  lembrete_dia: { nome: 'Lembrete do dia', auto: true, confirma: true, acoes: false, horas: 3, marcas: ['paciente', 'profissional', 'dia', 'onde', 'prazo'], assunto: 'Lembrete de sessão — COGNIATIVO', titulo: 'Sua sessão está próxima',
    texto: 'Lembrete da sua sessão com {profissional}: {dia}.' }, // 14.33
  cancelamento: { nome: 'Sessão cancelada', auto: false, horas: 0, marcas: ['paciente', 'profissional', 'quando'], assunto: 'Sessão cancelada — COGNIATIVO', titulo: 'Sessão cancelada',
    texto: 'A sessão de {quando} com {profissional} foi cancelada. Para marcar outra data, acesse Minhas sessões.' },
  remarcacao: { nome: 'Sessão reagendada', auto: false, confirma: true, acoes: true, horas: 0, marcas: ['paciente', 'profissional', 'antes', 'depois', 'onde'], assunto: 'Sessão reagendada — COGNIATIVO', titulo: 'Sua sessão mudou de horário',
    texto: 'Sua sessão com {profissional} passou de {antes} para {depois}.' },
  pedido_aprovado: { nome: 'Pedido aprovado', auto: false, confirma: true, acoes: true, horas: 0, marcas: ['paciente', 'profissional', 'dia', 'onde'], assunto: 'Pedido aprovado — COGNIATIVO', titulo: 'Seu pedido foi aprovado',
    texto: '{profissional} aprovou o seu pedido. A sessão está marcada para {dia}.' },
  pedido_recusado: { nome: 'Pedido não aprovado', auto: false, horas: 0, marcas: ['paciente', 'profissional', 'pedido'], assunto: 'Pedido respondido — COGNIATIVO', titulo: 'Seu pedido não foi aprovado',
    texto: '{profissional} não pôde aprovar o horário pedido ({pedido}). Veja outros horários em Minhas sessões ou fale diretamente com {profissional}.' },
  // 14.36: sai com o clique em "Lembrar o paciente de agendar", no menu "Mais" da sessao (texto aprovado pelo usuario em 02/12/2026)
  agendar: { nome: 'Lembrar de agendar', auto: false, horas: 0, avisar: 7, marcas: ['paciente', 'profissional'], assunto: 'Vamos agendar a sua próxima sessão? — COGNIATIVO', titulo: 'Agende a sua próxima sessão',
    texto: 'Você ainda não tem a próxima sessão marcada com {profissional}. Escolha o melhor dia e horário pelo botão abaixo.' },
  // 21.4.5 (1C.2): novo link apos troca de conta do Google (envio em 1 toque; textos aprovados em 16/12/2026)
  novo_link: { nome: 'Novo link da sessão on-line', auto: false, horas: 0, marcas: ['paciente', 'profissional', 'dia', 'onde'], assunto: 'Novo link da sessão — COGNIATIVO', titulo: 'Sua sessão tem um novo link',
    texto: 'Sua sessão com {profissional} em {dia} continua marcada no mesmo horário, agora com um novo link de acesso. {onde}' }
};
/** As mensagens do profissional: o padrao com o que ele mudou por cima. { tipo: { ligado, confirmar, horas, assunto, titulo, texto, padrao } }. So leitura.
 *  14.33: todo e-mail pode ser desligado (desligado nao e enviado e a tela nem oferece enviar); `confirmar` diz se ele leva o botao "Confirmar presenca". */
function _msgLer_(controle) {
  var mapa = {}, salvas = {};
  var aba = controle ? _ageAba_(controle, ABA_MENSAGENS, COLUNAS_MENSAGENS, false) : null;
  if (aba) _ageLer_(aba).forEach(function (l) { salvas[l.id] = l; });
  MSG_ORDEM.forEach(function (tipo) {
    var p = MSG_PADRAO[tipo], g = salvas[tipo] || null, h = g ? parseInt(g.horas, 10) : NaN;
    // 14.34: caixa vazia (linha salva antes do pacote) = o padrao daquele e-mail
    var caixa = function (col) { var v = g ? String(g[col] || '').toLowerCase() : ''; return p.acoes !== undefined && (v === 'sim' ? true : (v === 'nao' ? false : p.acoes === true)); };
    mapa[tipo] = { ligado: !(g && String(g.ligado).toLowerCase() === 'nao'), confirmar: !!p.confirma && !(g && String(g.confirmar).toLowerCase() === 'nao'), reagendar: caixa('reagendar'), cancelar: caixa('cancelar'), horas: (p.auto && MSG_HORAS.indexOf(h) !== -1) ? h : p.horas,
      assunto: (g && g.assunto && g.assunto !== MSG_ASSUNTO_ANTIGO[tipo]) ? g.assunto : p.assunto, titulo: (g && g.titulo) || p.titulo, texto: (g && g.texto) || p.texto, padrao: !g };
    // 14.36.1: prazo do aviso "o paciente nao agendou" (celula vazia = o padrao; '0' = nao avisar)
    if (p.avisar !== undefined) { var av = g ? String(g.avisar_dias === undefined ? '' : g.avisar_dias).trim() : ''; mapa[tipo].avisar_dias = av === '0' ? 0 : (MSG_AVISAR_DIAS.indexOf(parseInt(av, 10)) !== -1 ? parseInt(av, 10) : p.avisar); }
  });
  return mapa;
}
/**
 * Quando um e-mail automatico sai: `horas` antes da sessao; se cair de madrugada (das 22h as 6h59), sai as 20h da noite anterior a esse
 * horario (decisao do usuario: nenhum e-mail automatico de madrugada). Devolve 'AAAA-MM-DD HH:mm' ou ''. Pura.
 */
function _msgEnvia_(dataIso, hora, horas) {
  var d = _lemDia_(dataIso), m = _ageMin_(hora);
  if (d === null || m === null) return '';
  var t = d * 1440 + m - horas * 60, dia = Math.floor(t / 1440), min = t - dia * 1440;
  if (min < 420) { dia -= 1; min = 1200; } else if (min >= 1320) min = 1200;
  return _lemIso_(dia) + ' ' + _age2_(Math.floor(min / 60)) + ':' + _age2_(min % 60);
}
/** Troca os marcadores do texto pelos valores; marcador que nao existe naquele e-mail some. O resultado e texto puro (o layout escapa). */
function _msgPreencher_(texto, v) {
  return String(texto || '').replace(/\{(\w+)\}/g, function (tudo, k) { return k === 'onde' ? tudo : (v[k] === undefined || v[k] === null ? '' : String(v[k])); }).replace(/\s+/g, ' ').trim();
}
/** O que a tela "Mensagens" recebe: a lista na ordem, com o texto padrao de cada uma para o "Voltar ao texto padrao". */
function _msgSaida_(controle) {
  var m = _msgLer_(controle);
  return MSG_ORDEM.map(function (tipo) {
    var p = MSG_PADRAO[tipo], x = m[tipo];
    return { id: tipo, nome: p.nome, auto: p.auto, ligado: x.ligado, pode_confirmar: !!p.confirma, confirmar: x.confirmar, pode_acoes: p.acoes !== undefined, reagendar: x.reagendar, cancelar: x.cancelar, horas: x.horas, assunto: x.assunto, titulo: x.titulo, texto: x.texto, mudou: !x.padrao, marcas: p.marcas, pode_avisar: p.avisar !== undefined, avisar_dias: x.avisar_dias === undefined ? 0 : x.avisar_dias, // 14.36.1
      padrao: { avisar_dias: p.avisar === undefined ? 0 : p.avisar, horas: p.horas, assunto: p.assunto, titulo: p.titulo, texto: p.texto, acoes: p.acoes === true } };
  });
}
function profLerMensagens(s) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  return { ok: true, mensagens: _msgSaida_(alvo.controle), horas: MSG_HORAS, prazo_horas: _ageConfig_(alvo.controle).prazo_cancelar_horas,
    meus: _meuSaida_(alvo.controle, alvo.profissionalId) }; // 14.36
}
/** Salva um e-mail (`dados`: { ligado, horas, assunto, titulo, texto }) ou volta ao padrao (`dados.restaurar`: a linha do profissional e apagada). */
function profSalvarMensagem(s, id, dados) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var tipo = String(id || ''), p = MSG_PADRAO.hasOwnProperty(tipo) ? MSG_PADRAO[tipo] : null, d = dados && typeof dados === 'object' ? dados : {};
  if (!p) return { ok: false, erro: 'Mensagem não encontrada.' };
  var aba = _ageAba_(alvo.controle, ABA_MENSAGENS, COLUNAS_MENSAGENS, true);
  var linha = _ageLer_(aba).filter(function (l) { return l.id === tipo; })[0];
  if (d.restaurar === true) {
    if (linha) { aba.deleteRow(linha.__linha); _ageEsquecer_(aba); }
    return { ok: true, restaurada: true, mensagens: _msgSaida_(alvo.controle) };
  }
  var limpo = function (v, max) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); };
  var assunto = limpo(d.assunto, 90), titulo = limpo(d.titulo, 70), texto = limpo(d.texto, 600), h = parseInt(d.horas, 10);
  if (!assunto) return { ok: false, erro: 'Escreva o assunto.' };
  if (!titulo) return { ok: false, erro: 'Escreva o título.' };
  if (!texto) return { ok: false, erro: 'Escreva o texto.' };
  if (p.auto && MSG_HORAS.indexOf(h) === -1) return { ok: false, erro: 'Escolha quando o e-mail sai.' };
  var campos = { id: tipo, ligado: d.ligado === false ? 'Nao' : 'Sim', horas: p.auto ? String(h) : '', assunto: assunto, titulo: titulo, texto: texto, atualizado_em: _lemAgora_().carimbo,
    confirmar: (p.confirma && d.confirmar === false) ? 'Nao' : 'Sim', // 14.33
    // 14.34: quem nao manda a caixa (tela antiga) deixa o padrao daquele e-mail
    reagendar: (p.acoes === undefined || d.reagendar === undefined) ? '' : (d.reagendar === false ? 'Nao' : 'Sim'),
    cancelar: (p.acoes === undefined || d.cancelar === undefined) ? '' : (d.cancelar === false ? 'Nao' : 'Sim'),
    // 14.36.1: quem nao manda o prazo (tela antiga) deixa o que ja estava gravado
    avisar_dias: p.avisar === undefined ? '' : (d.avisar_dias === undefined ? (linha ? String(linha.avisar_dias === undefined ? '' : linha.avisar_dias) : '') : (parseInt(d.avisar_dias, 10) === 0 ? '0' : (MSG_AVISAR_DIAS.indexOf(parseInt(d.avisar_dias, 10)) !== -1 ? String(parseInt(d.avisar_dias, 10)) : ''))) };
  _ageGravar_(aba, COLUNAS_MENSAGENS, linha ? linha.__linha : 0, campos);
  return { ok: true, mensagens: _msgSaida_(alvo.controle) };
}

// ---------- 14.36: os e-mails do profissional ("Adicionar e-mail") ----------
// Modelos livres do profissional (aba `Emails_Proprios`) e os envios deles (aba `Envios_Email`), no molde da Agenda: texto literal,
// lido por `_ageLer_`. Nada sai sozinho: o envio e na hora, com o clique, ou no dia e hora que o profissional marcou (o gatilho so
// cumpre a marca). Cada paciente recebe o e-mail sozinho; o texto nunca vai para log. Sem botao, sem link e sem convite de agenda.
var ABA_EMAILS_PROPRIOS = 'Emails_Proprios';
var COLUNAS_EMAILS_PROPRIOS = ['id', 'objetivo', 'assunto', 'titulo', 'texto', 'atualizado_em'];
var ABA_ENVIOS_EMAIL = 'Envios_Email';
var COLUNAS_ENVIOS_EMAIL = ['id', 'objetivo', 'assunto', 'titulo', 'texto', 'para_tipo', 'siglas', 'quantos', 'quando', 'estado', 'criado_em', 'enviado_em', 'enviados', 'falhas', 'motivo', 'modo', 'canal'];
// `canal` (14.36.1): '' = e-mail; 'whatsapp' = o profissional abriu a mensagem no WhatsApp (o sistema nao envia: so registra o toque).
// `modo` 'agendar' = o lembrete "Lembrar de agendar" de um paciente — e dele que sai o aviso "ainda nao agendou".
// `modo`: 'marcado' (dia e hora que o profissional escolheu) ou 'agora' (clique em Enviar; se for para muita gente, o gatilho envia na rodada seguinte).
// `enviado_em` guarda o inicio enquanto o estado e `enviando` e o fim depois.
var MEU_OBJETIVOS = ['Mudança de valor', 'Mudança de endereço', 'Férias ou recesso', 'Mudança de procedimento', 'Aviso', 'Outro'];
var MEU_MODELOS_MAX = 40;       // modelos por profissional
var MEU_DESTINOS_MAX = 80;      // pacientes por envio
var MEU_AGORA_MAX = 15;         // "Enviar agora" manda na propria chamada ate este numero; acima, o gatilho envia (em ate 5 minutos)
var MEU_PRESO_MIN = 30;         // envio que ficou `enviando` por mais que isso foi interrompido: vira "nao saiu"
var MEU_ENVIOS_LISTA = 30;      // envios que a tela mostra (os mais novos)
var MEU_ATRASO_MAX_MIN = 1440;  // envio marcado que passou disso sem sair nao sai mais (gatilho parado): fica como "nao saiu"
var PROPRIOS_EMAIL_DIA_MAX = 80; // e-mails proprios por dia e por profissional (cota a parte das outras)
var MSG_MEU_SEM_TEXTO = 'Escreva o assunto e o texto antes de enviar.';
var MSG_MEU_SEM_PACIENTE = 'Escolha pelo menos um paciente.';
var MSG_MEU_HORA = 'Escolha um dia e uma hora entre 7h e 21h59.';
var MSG_MEU_PASSOU = 'Escolha um dia e uma hora que ainda não passaram.';
var MSG_MEU_COTA = 'O limite de e-mails de hoje foi atingido. Tente amanhã.';
var MSG_MEU_MUITOS = 'São pacientes demais para um envio só. Envie em partes.';
var MSG_MEU_UM = 'Este paciente não tem e-mail no cadastro ou está inativo.';
var MSG_MEU_SEM_TELEFONE = 'Este paciente não tem telefone no cadastro ou está inativo.';
var MSG_MEU_SEM_TEXTO_WHATS = 'Escreva o texto antes de abrir o WhatsApp.';
/** 14.36.1: grava um envio ja concluido de um paciente so (o lembrete de agendar, por e-mail ou WhatsApp, e a mensagem aberta no WhatsApp). O mesmo `id` nao grava duas vezes. */
function _meuRegistrarUm_(controle, id, sigla, campos, agora) {
  return _comTrava_(function () {
    var aba = _ageAba_(controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, true);
    _ageEsquecer_(aba);
    if (_ageLer_(aba).some(function (l) { return l.id === id; })) return false;
    var linha = { id: id, objetivo: '', assunto: '', titulo: '', texto: '', para_tipo: 'um', siglas: _siglaChave_(sigla), quantos: '1', quando: '', estado: 'enviado', criado_em: agora.carimbo, enviado_em: agora.carimbo,
      enviados: '1', falhas: '0', motivo: '', modo: 'agora', canal: '' };
    for (var k in campos) linha[k] = campos[k];
    _ageGravar_(aba, COLUNAS_ENVIOS_EMAIL, 0, linha);
    return true;
  });
}
/**
 * 14.36.1: quem recebeu o "Lembrar de agendar" e, passado o prazo que o profissional escolheu, continua sem sessao futura e sem pedido de
 * agendamento esperando resposta. Vale o lembrete mais novo de cada paciente (outro lembrete recomeca o prazo). Nada e gravado: e calculado
 * na leitura, como o pedido vencido. Devolve [{ sigla, lembrado_em, prazo_em }] (`prazo_em` = quando o prazo se completou).
 */
function _ageNaoAgendou_(ctx, agora) {
  var aba = ctx.controle ? _ageAba_(ctx.controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, false) : null;
  if (!aba) return [];
  var ultimo = {};
  _ageLer_(aba).forEach(function (e) {
    if (e.modo !== 'agendar' || e.estado !== 'enviado' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(e.enviado_em)) return;
    var k = _siglaChave_(e.siglas);
    if (k && (!ultimo[k] || e.enviado_em > ultimo[k])) ultimo[k] = e.enviado_em;
  });
  // so interessa o lembrete cujo prazo pode ter se completado dentro da janela do sino: mais novo que isso ainda nao venceu (menor prazo),
  // mais velho ja saiu da janela (maior prazo). Sem nenhum assim, nada mais e lido (o Inicio continua enxuto).
  var hojeN = _lemDia_(agora.data), menor = Math.min.apply(null, MSG_AVISAR_DIAS), maior = Math.max.apply(null, MSG_AVISAR_DIAS);
  var siglas = Object.keys(ultimo).filter(function (k) { var d = _lemDia_(ultimo[k].slice(0, 10)); return d !== null && d + menor <= hojeN && d + maior >= hojeN - AGENDA_EVENTOS_DIAS; });
  if (!siglas.length) return [];
  var dias = _msgLer_(ctx.controle).agendar.avisar_dias;
  if (!dias) return [];
  var pacs = _agePacientes_(ctx.controle), lista = [];
  siglas.forEach(function (k) {
    var p = pacs[k];
    if (!p || !p.ativo || p.excluido) return;
    var venceu = _lemIso_(_lemDia_(ultimo[k].slice(0, 10)) + dias) + ' ' + ultimo[k].slice(11, 16);
    if (venceu > agora.carimbo) return;
    // agendou: existe sessao dele, nao cancelada, em data e hora posteriores ao lembrete (futura, de hoje ou ja atendida)
    if ((ctx.sessoes || []).some(function (x) { return _siglaChave_(x.sigla) === k && !_ageSemRegistro_(x) && _ageAtiva_(x) && (x.data + ' ' + _lemHora_(x.hora_inicio)) > ultimo[k]; })) return;
    // pediu e espera resposta: qualquer pedido dele ainda pendente e nao vencido (o Inicio entrega os pedidos sem a marca de vencido: confere aqui)
    if ((ctx.pedidos || []).some(function (q) { if (_siglaChave_(q.sigla) !== k || q.estado !== 'pendente') return false; var v = _agePedidoVenceEm_(q); return !v || v > agora.carimbo; })) return;
    lista.push({ sigla: k, lembrado_em: ultimo[k], prazo_em: venceu });
  });
  return lista;
}
/** Minutos de `de` ate `ate` ('AAAA-MM-DD HH:mm'); null se algum nao for data e hora. */
function _meuMinutos_(de, ate) {
  var d1 = _lemDia_(String(de).slice(0, 10)), d2 = _lemDia_(String(ate).slice(0, 10)), m1 = _ageMin_(String(de).slice(11, 16)), m2 = _ageMin_(String(ate).slice(11, 16));
  return (d1 === null || d2 === null || m1 === null || m2 === null) ? null : (d2 - d1) * 1440 + m2 - m1;
}

/** Assunto, titulo e texto como sao guardados: uma linha so no assunto e no titulo; o texto guarda as quebras de linha (no maximo uma linha em branco seguida). */
function _meuLimpar_(d) {
  var x = d && typeof d === 'object' ? d : {};
  var uma = function (v, max) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); };
  var texto = String(x.texto === undefined || x.texto === null ? '' : x.texto).replace(/\r\n?/g, '\n').split('\n')
    .map(function (l) { return l.replace(/[ \t ]+/g, ' ').trim(); }).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
  var obj = uma(x.objetivo, 40);
  return { objetivo: MEU_OBJETIVOS.indexOf(obj) !== -1 ? obj : '', assunto: uma(x.assunto, 90), titulo: uma(x.titulo, 70), texto: texto };
}
/** Quem pode receber: pacientes ativos com e-mail, por ordem de nome. `sem_email` = ativos que ficam de fora por nao ter e-mail. */
function _meuDestinos_(controle) {
  var pacs = _agePacientes_(controle), lista = [], sem = 0;
  Object.keys(pacs).forEach(function (sig) {
    var p = pacs[sig];
    if (!p || !p.ativo || p.excluido) return;
    if (!p.email) { sem++; return; }
    lista.push({ sigla: sig, nome: p.nome, primeiro: p.primeiro, email: p.email });
  });
  lista.sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
  return { lista: lista, sem_email: sem };
}
/** O e-mail de um paciente: {paciente} e {profissional} preenchidos; cada linha do texto vira uma linha do e-mail (o layout escapa). */
function _meuMontar_(m, primeiro, profNome, assinatura) {
  var vars = { paciente: primeiro || '', profissional: profNome || '' };
  var por = function (t) { return String(t || '').replace(/\{(\w+)\}/g, function (tudo, k) { return vars[k] === undefined ? '' : String(vars[k]); }); };
  var assunto = por(m.assunto).replace(/\s+/g, ' ').trim(), titulo = por(m.titulo || m.assunto).replace(/\s+/g, ' ').trim();
  var linhas = por(m.texto).split('\n').map(function (l) { return l.replace(/[ \t]+/g, ' ').trim(); });
  var ola = primeiro ? 'Olá, ' + primeiro + '.' : 'Olá.', ass = assinatura || [];
  return { assunto: assunto, texto: [EMAIL_DESTAQUE, '', ola, ''].concat(linhas).concat(['']).concat(ass).join('\n'),
    html: _layoutEmail_({ previa: titulo, titulo: titulo, acompanhamento: '', ola: ola, paragrafo: '', linhas: linhas, semBotao: true, link: SITE_URL, aviso: '', assinatura: ass }) };
}
/**
 * Envia o e-mail `m` aos pacientes de `siglas` (ou a todos os ativos com e-mail, com `todos`). Um e-mail por paciente.
 * Devolve { enviados, falhas, motivo }: motivo '' ou sem_conexao | sem_destino | muitos | cota (com motivo, nada saiu).
 */
function _meuEnviarLote_(controle, profId, m, siglas, todos) {
  var r = { enviados: 0, falhas: 0, motivo: '' };
  if (!_emailPermitido_(profId)) { r.motivo = 'sem_conexao'; return r; }
  var todosOs = _meuDestinos_(controle).lista, quer = {};
  (siglas || []).forEach(function (s) { quer[_siglaChave_(s)] = true; });
  var destinos = todos ? todosOs : todosOs.filter(function (p) { return quer[p.sigla]; });
  if (!destinos.length) { r.motivo = 'sem_destino'; return r; }
  if (destinos.length > MEU_DESTINOS_MAX) { r.motivo = 'muitos'; return r; }
  var prof = buscarProfissional(profId) || {}, nome = String(prof.nome_completo || '').trim(), ass = _assinaturaDoProfissional_(profId);
  if (!_reservarEmail_('proprios', destinos.length, profId)) { r.motivo = 'cota'; return r; }
  destinos.forEach(function (p) {
    var saiu = false;
    try { saiu = _enviarEmail_(p.email, _meuMontar_(m, p.primeiro, nome, ass), profId); } catch (e) { saiu = false; }
    if (saiu) r.enviados++; else r.falhas++;
  });
  if (r.falhas) { try { _reservarEmail_('proprios', -r.falhas, profId); } catch (e) { /* a cota fica gasta; nada mais depende disso */ } }
  return r;
}
/** Para quem foi (ou vai), como a tela mostra: o nome quando e um so; a contagem quando sao varios. */
function _meuParaTexto_(e, pacs) {
  var n = parseInt(e.quantos, 10) || 0;
  if (e.para_tipo === 'todos') return 'Todos (' + n + (n === 1 ? ' paciente)' : ' pacientes)');
  if (e.para_tipo === 'um') { var p = pacs[_siglaChave_(e.siglas)]; return p ? p.nome : '1 paciente'; }
  return n + (n === 1 ? ' paciente' : ' pacientes');
}
/** O que a tela "Configuracoes de e-mail" recebe sobre os e-mails do profissional. So leitura. */
function _meuSaida_(controle, profId) {
  var abaM = _ageAba_(controle, ABA_EMAILS_PROPRIOS, COLUNAS_EMAILS_PROPRIOS, false), abaE = _ageAba_(controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, false);
  var pacs = _agePacientes_(controle), d = _meuDestinos_(controle);
  var envios = (abaE ? _ageLer_(abaE) : []).slice().sort(function (a, b) { return a.criado_em < b.criado_em ? 1 : (a.criado_em > b.criado_em ? -1 : b.__linha - a.__linha); }).slice(0, MEU_ENVIOS_LISTA); // o mais novo primeiro; no mesmo minuto, o gravado por ultimo
  return {
    modelos: (abaM ? _ageLer_(abaM) : []).map(function (l) { return { id: l.id, objetivo: l.objetivo, assunto: l.assunto, titulo: l.titulo, texto: l.texto }; }),
    envios: envios.map(function (e) { return { id: e.id, assunto: e.assunto, para: _meuParaTexto_(e, pacs), quando: e.quando, estado: e.estado, canal: e.canal === 'whatsapp' ? 'whatsapp' : '', fila: e.estado === 'marcado' && e.modo === 'agora', enviado_em: e.enviado_em, enviados: parseInt(e.enviados, 10) || 0, falhas: parseInt(e.falhas, 10) || 0, motivo: e.motivo }; }),
    objetivos: MEU_OBJETIVOS, destinatarios: d.lista.map(function (p) { return { sigla: p.sigla, nome: p.nome }; }), sem_email: d.sem_email, pode_enviar: _emailPermitido_(profId)
  };
}
/** Salva um modelo (`dados`: { id?, objetivo, assunto, titulo, texto }) ou o apaga (`dados.apagar` com `id`). */
function profSalvarEmailProprio(s, dados) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var d = dados && typeof dados === 'object' ? dados : {}, id = String(d.id || '').trim();
  var aba = _ageAba_(alvo.controle, ABA_EMAILS_PROPRIOS, COLUNAS_EMAILS_PROPRIOS, true), linhas = _ageLer_(aba);
  var linha = id ? linhas.filter(function (l) { return l.id === id; })[0] : null;
  if (id && !linha) return { ok: false, erro: 'E-mail não encontrado.' };
  if (d.apagar === true) {
    if (!linha) return { ok: false, erro: 'E-mail não encontrado.' };
    aba.deleteRow(linha.__linha); _ageEsquecer_(aba);
    return { ok: true, apagado: true, meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
  }
  var m = _meuLimpar_(d);
  if (!m.assunto) return { ok: false, erro: 'Escreva o assunto.' };
  if (!linha && linhas.length >= MEU_MODELOS_MAX) return { ok: false, erro: 'Você chegou ao limite de e-mails guardados. Apague um para guardar outro.' };
  var novoId = linha ? linha.id : Utilities.getUuid();
  _ageGravar_(aba, COLUNAS_EMAILS_PROPRIOS, linha ? linha.__linha : 0, { id: novoId, objetivo: m.objetivo, assunto: m.assunto, titulo: m.titulo, texto: m.texto, atualizado_em: _lemAgora_().carimbo });
  return { ok: true, id: novoId, meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
}
/** O erro que a tela mostra para cada motivo de `_meuEnviarLote_`. */
function _meuErro_(motivo) {
  return motivo === 'sem_conexao' ? MSG_EMAIL_CONECTE : (motivo === 'cota' ? MSG_MEU_COTA : (motivo === 'muitos' ? MSG_MEU_MUITOS : MSG_MEU_SEM_PACIENTE));
}
/**
 * Envia um e-mail do profissional. `dados`: { assunto, titulo, texto, objetivo, para: { tipo: 'um' | 'alguns' | 'todos', siglas: [] },
 * quando: { data, hora } (sem `quando`, sai agora) } — ou { pronto: 'agendar', sigla } para o e-mail "Lembrar de agendar" de um paciente.
 * Agora: grava o envio como `enviando`, envia e fecha com as contagens. Marcado: so grava; quem envia e `enviarEmailsMarcados_`.
 */
function profEnviarEmailProprio(s, dados) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_();
  if (d.pronto === 'agendar') {
    var msg = _msgLer_(alvo.controle).agendar;
    if (!msg || msg.ligado === false) return { ok: true, enviado: false, motivo: 'desligado_msg' };
    var pacA = _agePacientes_(alvo.controle)[_siglaChave_(d.sigla)];
    var idA = String(d.id_envio || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 60) || Utilities.getUuid();
    if (d.canal === 'whatsapp') { // 14.36.1: a mensagem vai pelo WhatsApp do profissional; aqui so fica o registro (e o prazo do aviso comeca)
      if (!pacA || !pacA.ativo || pacA.excluido || !pacA.telefone) return { ok: false, erro: MSG_MEU_SEM_TELEFONE };
      _meuRegistrarUm_(alvo.controle, idA, d.sigla, { assunto: msg.assunto, modo: 'agendar', canal: 'whatsapp' }, agora);
      return { ok: true, registrado: true, meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
    }
    if (d.id_envio) { // o mesmo pedido repetido (corte de conexao e "Tentar de novo") nao manda o e-mail de novo
      var abaJa = _ageAba_(alvo.controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, false);
      if (abaJa && _ageLer_(abaJa).some(function (l) { return l.id === idA; })) return { ok: true, enviado: true, duplicado: true, motivo: '', hora: agora.hora, meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
    }
    var naoSai = (!pacA || !pacA.ativo || pacA.excluido) ? 'inativo' : (!pacA.email ? 'sem_email' : (!_emailPermitido_(alvo.profissionalId) ? 'sem_conexao' : (!_reservarEmail_('sessoes') ? 'cota' : '')));
    if (naoSai) return { ok: true, enviado: false, motivo: naoSai };
    var profA = buscarProfissional(alvo.profissionalId) || {};
    var emailA = montarEmailSessao('agendar', { nome: pacA.primeiro, profissional: String(profA.nome_completo || '').trim(), assinatura: _assinaturaDoProfissional_(alvo.profissionalId), msg: msg });
    var saiuA = _enviarEmail_(pacA.email, emailA, alvo.profissionalId);
    var registrou = true; // 14.36.1: fica na lista dos envios e comeca o prazo do aviso; se o registro falhar, o e-mail ja saiu e a tela diz isso
    if (saiuA) { try { _meuRegistrarUm_(alvo.controle, idA, d.sigla, { assunto: msg.assunto, modo: 'agendar' }, agora); } catch (erroReg) { registrou = false; } }
    if (saiuA && !registrou) return { ok: true, enviado: true, sem_registro: true, motivo: '', hora: agora.hora };
    return { ok: true, enviado: saiuA, motivo: saiuA ? '' : 'falha', hora: agora.hora, meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
  }
  var m = _meuLimpar_(d), para = d.para && typeof d.para === 'object' ? d.para : {};
  if (d.canal === 'whatsapp') { // 14.36.1
    var sigW = Array.isArray(para.siglas) ? para.siglas[0] : '', pacW = _agePacientes_(alvo.controle)[_siglaChave_(sigW)];
    if (!m.texto) return { ok: false, erro: MSG_MEU_SEM_TEXTO_WHATS };
    if (!pacW || !pacW.ativo || pacW.excluido || !pacW.telefone) return { ok: false, erro: MSG_MEU_SEM_TELEFONE };
    _meuRegistrarUm_(alvo.controle, String(d.id_envio || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 60) || Utilities.getUuid(), sigW,
      { objetivo: m.objetivo, assunto: m.assunto || m.texto.split('\n')[0].slice(0, 60), titulo: m.titulo, texto: m.texto, canal: 'whatsapp' }, agora);
    return { ok: true, registrado: true, meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
  }
  if (!m.assunto || !m.texto) return { ok: false, erro: MSG_MEU_SEM_TEXTO };
  var tipo = ['um', 'alguns', 'todos'].indexOf(para.tipo) !== -1 ? para.tipo : '';
  var disponiveis = _meuDestinos_(alvo.controle).lista, tem = {};
  disponiveis.forEach(function (p) { tem[p.sigla] = true; });
  var siglas = [];
  (Array.isArray(para.siglas) ? para.siglas : []).forEach(function (x) { var k = _siglaChave_(x); if (tem[k] && siglas.indexOf(k) === -1) siglas.push(k); });
  if (tipo === 'um') siglas = siglas.slice(0, 1);
  var quantos = tipo === 'todos' ? disponiveis.length : siglas.length;
  if (tipo === 'um' && !quantos && Array.isArray(para.siglas) && String(para.siglas[0] || '').trim()) return { ok: false, erro: MSG_MEU_UM };
  if (!tipo || !quantos) return { ok: false, erro: MSG_MEU_SEM_PACIENTE };
  if (quantos > MEU_DESTINOS_MAX) return { ok: false, erro: MSG_MEU_MUITOS };
  if (!_emailPermitido_(alvo.profissionalId)) return { ok: false, erro: MSG_EMAIL_CONECTE };
  var quando = '';
  if (d.quando && typeof d.quando === 'object') {
    var dia = String(d.quando.data || ''), hora = _lemHora_(d.quando.hora);
    if (_lemDia_(dia) === null || !hora || hora < '07:00' || hora >= '22:00') return { ok: false, erro: MSG_MEU_HORA };
    quando = dia + ' ' + hora;
    if (quando <= agora.carimbo) return { ok: false, erro: MSG_MEU_PASSOU };
  }
  // `id_envio` vem da tela: o mesmo pedido repetido ("Tentar de novo" depois de um corte) acha a linha e nao envia de novo
  var id = String(d.id_envio || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 60) || Utilities.getUuid();
  var fila = !quando && quantos > MEU_AGORA_MAX; // muita gente: o gatilho envia, fora desta chamada
  var aba = null, repetido = null;
  // esta acao nao esta na trava do doPost: so as gravacoes travam; o envio acontece fora da trava (uma gravacao de outra pessoa nao espera os e-mails)
  _comTrava_(function () {
    aba = _ageAba_(alvo.controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, true);
    _ageEsquecer_(aba);
    repetido = _ageLer_(aba).filter(function (l) { return l.id === id; })[0] || null;
    if (repetido) return;
    _ageGravar_(aba, COLUNAS_ENVIOS_EMAIL, 0, { id: id, objetivo: m.objetivo, assunto: m.assunto, titulo: m.titulo, texto: m.texto, para_tipo: tipo, siglas: tipo === 'todos' ? '' : siglas.join(','), quantos: String(quantos),
      quando: quando || (fila ? agora.carimbo : ''), modo: quando ? 'marcado' : 'agora', estado: (quando || fila) ? 'marcado' : 'enviando', criado_em: agora.carimbo, enviado_em: (quando || fila) ? '' : agora.carimbo });
  });
  var saida = function (extra) { extra.meus = _meuSaida_(alvo.controle, alvo.profissionalId); return extra; };
  if (repetido) return saida({ ok: true, duplicado: true, marcado: repetido.estado === 'marcado', fila: repetido.estado === 'marcado' && repetido.modo === 'agora', quando: repetido.modo === 'agora' ? '' : repetido.quando,
    quantos: parseInt(repetido.quantos, 10) || 0, enviados: parseInt(repetido.enviados, 10) || 0, falhas: parseInt(repetido.falhas, 10) || 0 });
  if (quando) return saida({ ok: true, marcado: true, quando: quando, quantos: quantos });
  if (fila) return saida({ ok: true, marcado: true, fila: true, quantos: quantos });
  var lote = { enviados: 0, falhas: 0, motivo: 'interrompido' };
  try {
    lote = _meuEnviarLote_(alvo.controle, alvo.profissionalId, m, siglas, tipo === 'todos');
  } finally {
    // o envio nunca fica preso em `enviando`: mesmo interrompido, fecha com o que saiu
    _comTrava_(function () {
      _ageEsquecer_(aba);
      var linha = _ageLer_(aba).filter(function (l) { return l.id === id; })[0];
      if (linha) _ageGravar_(aba, COLUNAS_ENVIOS_EMAIL, linha.__linha, { estado: lote.enviados ? 'enviado' : 'falhou', enviado_em: _lemAgora_().carimbo, enviados: String(lote.enviados), falhas: String(lote.falhas), motivo: lote.motivo });
    });
  }
  if (lote.motivo) return saida({ ok: false, erro: _meuErro_(lote.motivo) });
  return saida({ ok: true, enviados: lote.enviados, falhas: lote.falhas });
}
/** Cancela um envio marcado que ainda nao saiu. */
function profCancelarEnvioEmail(s, id) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var aba = _ageAba_(alvo.controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, false);
  var linha = aba ? _ageLer_(aba).filter(function (l) { return l.id === String(id || '').trim(); })[0] : null;
  if (!linha || linha.estado !== 'marcado') return { ok: false, erro: 'Este envio já saiu ou já foi cancelado.', meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
  _ageGravar_(aba, COLUNAS_ENVIOS_EMAIL, linha.__linha, { estado: 'cancelado' });
  return { ok: true, meus: _meuSaida_(alvo.controle, alvo.profissionalId) };
}
/**
 * Gatilho (dentro de `enviarLembretes_`): cumpre os envios marcados cuja hora chegou. A marca `enviando` e gravada antes de enviar,
 * dentro da trava e com a planilha relida (o envio nunca sai duas vezes, e o cancelado nao sai). Entre 22h e 6h59 o envio marcado espera.
 * Sem cota no dia, continua marcado e tenta na rodada seguinte; sem a conta de e-mail, ou atrasado demais, fica como `falhou`. Nunca lanca.
 */
function enviarEmailsMarcados_(quando) {
  var agora = _lemAgora_(quando);
  var r = { profissionais: 0, vencendo: 0, enviados: 0, falhas: 0, sem_conexao: 0, sem_cota: 0, atrasados: 0, presos: 0 };
  lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_PROFISSIONAIS).forEach(function (prof) {
    try {
      if (!prof.profissional_id || !_estaAtivo_(prof.ativo)) return;
      var controle = abrirControleDoProfissional(prof.profissional_id);
      var aba = _ageAba_(controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, false);
      if (!aba) return;
      // a planilha e relida dentro da trava a cada gravacao (`_ageEsquecer_`): outra rodada, ou o profissional cancelando, pode ter mudado a linha
      var fechar = function (id, campos) {
        try { _comTrava_(function () { _ageEsquecer_(aba); var l = _ageLer_(aba).filter(function (y) { return y.id === id; })[0]; if (l) _ageGravar_(aba, COLUNAS_ENVIOS_EMAIL, l.__linha, campos); }); }
        catch (erroFechar) { /* sem a trava a linha fica `enviando` e a rodada seguinte a fecha como interrompida */ }
      };
      var linhas = _ageLer_(aba);
      // envio que ficou `enviando` (a execucao morreu no meio): nao sai de novo sozinho; fica como "nao saiu", com o motivo
      linhas.filter(function (e) { var min = e.estado === 'enviando' ? _meuMinutos_(e.enviado_em || e.criado_em, agora.carimbo) : null; return min !== null && min > MEU_PRESO_MIN; })
        .forEach(function (e) { r.presos++; fechar(e.id, { estado: 'falhou', motivo: 'interrompido', enviado_em: agora.carimbo }); });
      // decisao do usuario (14.30): nenhum e-mail sai sozinho entre 22h e 6h59 — o envio marcado espera as 7h; so o "Enviar agora" que foi para a fila sai a qualquer hora
      var noite = agora.hora < '07:00' || agora.hora >= '22:00';
      var devidos = linhas.filter(function (e) { return e.estado === 'marcado' && e.quando && e.quando <= agora.carimbo && !(noite && e.modo !== 'agora'); });
      if (!devidos.length) return;
      r.profissionais++;
      devidos.forEach(function (e) {
        r.vencendo++;
        var atraso = _meuMinutos_(e.quando, agora.carimbo);
        var reserva;
        try {
          reserva = _comTrava_(function () {
            _ageEsquecer_(aba);
            var atual = _ageLer_(aba).filter(function (l) { return l.id === e.id; })[0];
            if (!atual || atual.estado !== 'marcado') return 'ja';
            _ageGravar_(aba, COLUNAS_ENVIOS_EMAIL, atual.__linha, { estado: 'enviando', enviado_em: agora.carimbo });
            return 'ok';
          });
        } catch (erroTrava) { reserva = 'falha'; }
        if (reserva !== 'ok') return;
        if (atraso === null || atraso > MEU_ATRASO_MAX_MIN) { r.atrasados++; fechar(e.id, { estado: 'falhou', motivo: 'atrasado', enviado_em: agora.carimbo }); return; }
        var lote = { enviados: 0, falhas: 0, motivo: 'interrompido' };
        try {
          lote = _meuEnviarLote_(controle, prof.profissional_id, e, String(e.siglas || '').split(',').filter(function (x) { return x; }), e.para_tipo === 'todos');
        } finally {
          if (lote.motivo === 'cota') { r.sem_cota++; fechar(e.id, { estado: 'marcado', enviado_em: '' }); }
          else {
            if (lote.motivo === 'sem_conexao') r.sem_conexao++;
            r.enviados += lote.enviados; r.falhas += lote.falhas;
            fechar(e.id, { estado: lote.enviados ? 'enviado' : 'falhou', enviado_em: agora.carimbo, enviados: String(lote.enviados), falhas: String(lote.falhas), motivo: lote.motivo });
          }
        }
      });
    } catch (e) {
      r.falhas++;
      console.error('e-mails marcados: ' + String(e && e.message || e).slice(0, 160));
    }
  });
  return r;
}

// ---------- e-mails de sessao ----------

var AGE_DIAS_NOME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function _ageDataBR_(iso) { return String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) + '/' + String(iso).slice(0, 4); }
function _ageDiaMes_(iso) { return String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7); }
function _ageDiaNome_(iso) { var n = _lemDia_(iso); return n === null ? '' : AGE_DIAS_NOME[_lemDiaDaSemana_(n)]; }
function _ageModNome_(m) { return m === 'online' ? 'On-line' : 'Presencial'; }
/** "quinta, 26/11/2026, às 10:00 (On-line)" */
function _ageQuando_(x) { return _ageDiaNome_(x.data) + ', ' + _ageDataBR_(x.data) + ', às ' + _lemHora_(x.hora_inicio || x.hora) + ' (' + _ageModNome_(x.modalidade) + ')'; }

/**
 * E-mail de sessao (textos aprovados pelo usuario em 22/11/2026), no layout dos convites.
 * tipo: confirmacao | serie | lembrete | cancelamento | remarcacao | pedido_aprovado | pedido_recusado | profissional
 * p: { nome (primeiro nome de quem recebe), profissional, sessao, anterior, n, horas, frase, assinatura }
 */
function montarEmailSessao(tipo, p) {
  var prof = String(p.profissional || '').trim();
  var x = p.sessao || {};
  var t;
  // 14.4: confirmacao e lembretes levam o botao "Confirmar presenca" com o link que confirma direto (p.link)
  var sobConfirmar = 'Para reagendar ou cancelar, entre no COGNIATIVO.'; // 14.30: saiu "com N horas ou mais de antecedencia" (o paciente ja cancela fora do prazo)
  if (tipo === 'confirmacao') t = { assunto: 'Sessão agendada — COGNIATIVO', titulo: 'Sua sessão está agendada',
    paragrafo: 'Sua sessão com ' + prof + ' está marcada para ' + _ageQuando_(x) + '.', botao: 'Confirmar presença', aviso: '', sob: sobConfirmar, confirma: true };
  else if (tipo === 'lembrete48') t = { assunto: 'Lembrete de sessão — COGNIATIVO', titulo: 'Sua sessão é em dois dias',
    paragrafo: 'Lembrete da sua sessão com ' + prof + ': ' + _ageQuando_(x) + '.', botao: 'Confirmar presença', aviso: '', sob: sobConfirmar, confirma: true };
  else if (tipo === 'serie') t = { assunto: 'Sessões agendadas — COGNIATIVO', titulo: 'Suas sessões estão agendadas',
    paragrafo: 'Foram marcadas ' + p.n + ' sessões com ' + prof + '. A primeira é ' + _ageQuando_(x) + '. Todas as datas estão em Minhas sessões.', botao: 'Ver minhas sessões',
    aviso: 'Para cancelar ou pedir reagendamento, entre no COGNIATIVO.' }; // 14.30
  else if (tipo === 'lembrete') t = { assunto: 'Lembrete de sessão — COGNIATIVO', titulo: 'Sua sessão está chegando',
    paragrafo: 'Lembrete da sua sessão com ' + prof + ': ' + _ageQuando_(x) + '.', botao: 'Confirmar presença', aviso: '', sob: sobConfirmar, confirma: true };
  else if (tipo === 'lembrete_dia') t = { assunto: 'Lembrete de sessão — COGNIATIVO', titulo: 'Sua sessão está próxima',
    paragrafo: 'Lembrete da sua sessão com ' + prof + ': ' + _ageQuando_(x) + '.', botao: 'Confirmar presença', aviso: '', sob: sobConfirmar, confirma: true }; // 14.33
  else if (tipo === 'cancelamento') t = { assunto: 'Sessão cancelada — COGNIATIVO', titulo: 'Sessão cancelada',
    paragrafo: _ageTextoCancelamento_(x, prof), botao: 'Ver minhas sessões', aviso: '' };
  else if (tipo === 'remarcacao') t = { assunto: 'Sessão reagendada — COGNIATIVO', titulo: 'Sua sessão mudou de horário',
    paragrafo: 'Sua sessão com ' + prof + ' passou de ' + _ageDataBR_(p.anterior.data) + ' às ' + _lemHora_(p.anterior.hora_inicio) + ' para ' + _ageDataBR_(x.data) + ' às ' + _lemHora_(x.hora_inicio) + ' (' + _ageModNome_(x.modalidade) + ').', botao: 'Confirmar presença', aviso: '', sob: sobConfirmar, confirma: true }; // 14.5.2: remarcada, a sessao volta a pedir a confirmacao
  else if (tipo === 'pedido_aprovado') t = { assunto: 'Pedido aprovado — COGNIATIVO', titulo: 'Seu pedido foi aprovado',
    paragrafo: prof + ' aprovou o seu pedido. A sessão está marcada para ' + _ageQuando_(x) + '.', botao: 'Confirmar presença', aviso: '', sob: sobConfirmar, confirma: true }; // 14.5.4: pedido aprovado sempre pede a confirmacao (o paciente confirma depois, mesmo tendo pedido o horario)
  else if (tipo === 'pedido_recusado') t = { assunto: 'Pedido respondido — COGNIATIVO', titulo: 'Seu pedido não foi aprovado',
    paragrafo: prof + ' não pôde aprovar o horário pedido (' + _ageDataBR_(x.data) + ' às ' + _lemHora_(x.hora_inicio) + '). Veja outros horários em Minhas sessões ou fale diretamente com ' + prof + '.', botao: 'Ver minhas sessões', aviso: '' };
  else if (tipo === 'agendar') t = { assunto: MSG_PADRAO.agendar.assunto, titulo: MSG_PADRAO.agendar.titulo,
    paragrafo: 'Você ainda não tem a próxima sessão marcada com ' + prof + '. Escolha o melhor dia e horário pelo botão abaixo.', botao: 'Agendar sessão', aviso: '' }; // 14.36
  else if (tipo === 'novo_link') t = { assunto: MSG_PADRAO.novo_link.assunto, titulo: MSG_PADRAO.novo_link.titulo,
    paragrafo: 'Sua sessão com ' + prof + ' em ' + _ageQuando_(x) + ' continua marcada no mesmo horário, agora com um novo link de acesso.', botao: 'Ver minhas sessões', aviso: '' }; // 21.4.5
  else t = { assunto: 'Agenda — movimento de paciente', titulo: 'Movimento na sua agenda', paragrafo: String(p.frase || ''), botao: 'Abrir a Agenda', aviso: '' };
  // 14.30: assunto, titulo e texto sao os do profissional (tela "Mensagens"); sem escolha dele, o padrao da o mesmo texto de sempre
  var mm = (p.msg && MSG_PADRAO.hasOwnProperty(tipo)) ? p.msg : null;
  // o prazo de cancelar da Grade, como dia e hora (14.33: vai tambem na linha abaixo do botao, enquanto ainda nao passou; sem a palavra cobranca)
  var pz = (x.data && p.horas !== undefined) ? _ageConfirmaAbreEm_(x.data, x.hora_inicio || x.hora, { confirmar_abre_horas: p.horas }) : null;
  if (t.sob && pz && (!p.agora || (pz.data + ' ' + pz.hora) > p.agora)) t.sob = 'Para reagendar ou cancelar, entre no COGNIATIVO. O prazo vai até ' + _ageDiaNome_(pz.data) + ', ' + _ageDiaMes_(pz.data) + ', às ' + pz.hora + '.';
  if (mm && !(tipo === 'pedido_recusado' && !x.data)) {
    var vars = { paciente: p.nome || '', profissional: prof, dia: x.data ? _ageQuando_(x) : '', quando: x.data ? _ageDataBR_(x.data) + ' às ' + _lemHora_(x.hora_inicio || x.hora) : '',
      antes: p.anterior ? _ageDataBR_(p.anterior.data) + ' às ' + _lemHora_(p.anterior.hora_inicio) : '',
      depois: x.data ? _ageDataBR_(x.data) + ' às ' + _lemHora_(x.hora_inicio || x.hora) + ' (' + _ageModNome_(x.modalidade) + ')' : '', quantas: p.n || '',
      pedido: x.data ? _ageDataBR_(x.data) + ' às ' + _lemHora_(x.hora_inicio || x.hora) : '', prazo: pz ? _ageDiaNome_(pz.data) + ', ' + _ageDiaMes_(pz.data) + ', às ' + pz.hora : '' };
    t.assunto = _msgPreencher_(mm.assunto, vars).replace(/\s*\{onde\}/g, '') || t.assunto;
    t.titulo = _msgPreencher_(mm.titulo, vars).replace(/\s*\{onde\}/g, '') || t.titulo;
    t.paragrafo = _msgPreencher_(mm.texto, vars) || t.paragrafo;
  }
  // sessao ja confirmada (ou sem link): o botao volta a ser o do sistema e a frase avisa
  var link = tipo === 'agendar' ? SITE_URL + '?ir=sessoes' : SITE_URL, sob = EMAIL_LEMBRETE_SOB_BOTAO; // 14.36: o botao "Agendar sessao" abre Minhas sessoes
  if (t.confirma && p.confirmada) { t.paragrafo += ' Sua presença já está confirmada.'; t.botao = 'Ver minhas sessões'; }
  else if (t.confirma && p.link) { link = p.link; sob = t.sob; }
  else if (t.confirma) { t.botao = 'Ver minhas sessões'; }
  // 14.34: os botoes "Reagendar" e "Cancelar" (links sem senha daquela sessao). Com eles, a linha do prazo deixa de mandar entrar no sistema.
  var acoes = [];
  if (p.link_reagendar) acoes.push({ rotulo: 'Reagendar', url: p.link_reagendar });
  if (p.link_cancelar) acoes.push({ rotulo: 'Cancelar', url: p.link_cancelar });
  var sobAcoes = '';
  if (acoes.length) {
    var oQue = acoes.length === 2 ? 'reagendar ou cancelar' : acoes[0].rotulo.toLowerCase();
    if (pz && (!p.agora || (pz.data + ' ' + pz.hora) > p.agora)) sobAcoes = 'O prazo para ' + oQue + ' vai até ' + _ageDiaNome_(pz.data) + ', ' + _ageDiaMes_(pz.data) + ', às ' + pz.hora + '.';
    if (link !== SITE_URL) sob = '';
  }
  // 14.5: onde a sessao acontece — endereco (com link do mapa) na presencial, sala do Meet na on-line
  var extra = null;
  if (['confirmacao', 'serie', 'lembrete48', 'lembrete', 'lembrete_dia', 'remarcacao', 'pedido_aprovado', 'novo_link'].indexOf(tipo) !== -1) {
    var ondeFrase = '';
    if (x.modalidade === 'online' && p.meet) { ondeFrase = 'A sessão acontece pelo Google Meet.'; extra = { rotulo: 'Iniciar sessão on-line', url: p.meet }; } // 14.17: o mesmo nome para o profissional e para o paciente
    else if (x.modalidade !== 'online' && p.endereco) { ondeFrase = 'Endereço: ' + (p.local_nome ? p.local_nome + ', ' : '') + p.endereco + '.'; extra = { rotulo: 'Abrir o endereço no mapa', url: p.mapa || _ageMapa_(p.endereco) }; }
    // 14.30: com o marcador {onde} no texto, a frase do local entra onde o profissional pos; sem ele, vai no fim, como sempre
    if (t.paragrafo.indexOf('{onde}') !== -1) t.paragrafo = t.paragrafo.replace(/\s*\{onde\}/g, ondeFrase ? ' ' + ondeFrase : '').trim();
    else if (ondeFrase) t.paragrafo += ' ' + ondeFrase;
  }
  t.paragrafo = String(t.paragrafo).replace(/\s*\{onde\}/g, '').trim();
  if (tipo === 'pedido_recusado' && !x.data) t.paragrafo = prof + ' não pôde atender ao horário que você sugeriu. Veja outros horários em Minhas sessões ou fale diretamente com ' + prof + '.';
  // 14.35: no e-mail do agendamento que vai como convite, a frase do usuario sobre a primeira vez
  if (p.convite && (tipo === 'confirmacao' || tipo === 'serie')) t.aviso = (t.aviso ? t.aviso + ' ' : '') + MSG_CONVITE_PRIMEIRA_VEZ;
  var ola = p.nome ? 'Olá, ' + p.nome + '.' : 'Olá.';
  var ass = p.assinatura || [];
  var textoAcoes = [];
  acoes.forEach(function (a) { textoAcoes.push(a.rotulo + ': ' + a.url, ''); });
  if (sobAcoes) textoAcoes.push(sobAcoes, '');
  var texto = [EMAIL_DESTAQUE, '', ola, '', t.paragrafo, ''].concat(extra ? [extra.rotulo + ': ' + extra.url, ''] : []).concat([link, '']).concat((link !== SITE_URL && sob) ? [sob, ''] : []).concat(textoAcoes).concat(t.aviso ? [t.aviso, ''] : []).concat(ass).join('\n');
  var html = _layoutEmail_({ previa: t.titulo, titulo: t.titulo, acompanhamento: '', ola: ola, paragrafo: t.paragrafo, botao: t.botao,
    sobBotao: sob, link: link, aviso: t.aviso, assinatura: ass, linkExtra: extra, acoes: acoes, sobAcoes: sobAcoes });
  return { assunto: t.assunto, texto: texto, html: html };
}

/**
 * Manda um aviso de sessao ao PACIENTE. So sai com a chave geral ligada, paciente ativo e com e-mail,
 * cota do dia livre e, quando `caixa` e dada, com a caixa daquele aviso marcada na sessao.
 * Devolve '' (enviado) ou o motivo: desligado | caixa | inativo | sem_email | sem_conexao | cota | falha.
 */
function _ageAvisarPaciente_(ctx, profId, pac, tipo, sessao, caixa, extra) {
  // 14.33: e-mail desligado em "Configuracoes de e-mail" nao e enviado de jeito nenhum (nem com o clique) e nao entra no historico
  var msgDoTipo = _msgLer_(ctx.controle || ctx.controleLog)[tipo] || null;
  if (msgDoTipo && msgDoTipo.ligado === false) return 'desligado_msg';
  var forcar = !!(extra && extra.forcar); // 14.4: "Enviar e-mail agora" e decisao do profissional, sessao por sessao — nao depende da chave nem da caixa
  if (!forcar && ctx.cfg.avisos_sessao !== 'Sim') return 'desligado';
  if (!forcar && caixa && _ageAvisosDaSessao_(sessao.avisos).indexOf(caixa) === -1) return 'caixa';
  var naoSai = (!pac || !pac.ativo) ? 'inativo' : (!pac.email ? 'sem_email' : (!_emailPermitido_(profId) ? 'sem_conexao' : (!_reservarEmail_('sessoes') ? 'cota' : ''))); // 14.10
  if (naoSai) { _ageAvisoLog_(ctx, sessao, tipo, naoSai, forcar); return naoSai; } // 14.27: o que nao saiu tambem entra no historico
  var prof = buscarProfissional(profId) || {};
  var p = { nome: pac.primeiro, profissional: String(prof.nome_completo || '').trim(), sessao: sessao, horas: ctx.cfg.prazo_cancelar_horas,
    assinatura: _assinaturaDoProfissional_(profId), confirmada: !!sessao.confirmada_em,
    agora: _lemAgora_().carimbo,
    link: (sessao.data && !(msgDoTipo && msgDoTipo.confirmar === false) && _ageConfirmaAberta_(sessao.data, sessao.hora_inicio || sessao.hora, _lemAgora_(), ctx.cfg)) ? _ageLinkConfirmar_(profId, sessao.id) : '' }; // 14.26.1: o botao de confirmar so vai no e-mail com a confirmacao aberta; 14.33: e com a caixa "Confirmar presenca" daquele e-mail marcada
  // 14.34: "Reagendar" e "Cancelar" so vao no e-mail de uma sessao ainda agendada e que nao comecou, com a caixa daquele e-mail marcada
  var podeAgir = !!(msgDoTipo && sessao.id && sessao.data && (sessao.estado === 'agendada' || !sessao.estado) && _ageMinutosAte_(sessao.data, sessao.hora_inicio || sessao.hora, _lemAgora_()) > 0);
  if (podeAgir && msgDoTipo.reagendar) p.link_reagendar = _ageLinkReagendar_(profId, sessao.id);
  if (podeAgir && msgDoTipo.cancelar) p.link_cancelar = _ageLinkCancelar_(profId, sessao.id);
  for (var k in (extra || {})) p[k] = extra[k];
  p.msg = msgDoTipo; // 14.30
  // 14.5: endereco (presencial), sala do Meet (on-line: espelha a sessao agora se ainda nao ha link) e o evento em anexo
  if (sessao.modalidade === 'online') {
    if (!sessao.meet_link && sessao.id && ctx.controle && tipo !== 'cancelamento' && tipo !== 'pedido_recusado') sessao.meet_link = _calSincronizar_(ctx.controle, profId, { ids: [sessao.id], max: 1 })[sessao.id] || '';
    p.meet = sessao.meet_link || '';
  } else if (sessao.data) {
    var locId = sessao.local; // 14.38: o objeto da sessao que chega aqui nem sempre traz o local; a planilha traz
    if (locId === undefined && sessao.id && ctx.abaS) { var gravadaLoc = _ageLer_(ctx.abaS).filter(function (y) { return y.id === sessao.id; })[0]; locId = gravadaLoc ? gravadaLoc.local : ''; }
    var locE = _ageLocalDe_(ctx.cfg, { modalidade: 'presencial', data: sessao.data, local: locId });
    p.endereco = _ageEndereco_(ctx.cfg, sessao.data, locId);
    p.mapa = _ageMapaDe_(ctx.cfg, sessao.data, locId); // 14.43
    p.local_nome = (locE && !locE.deduzido) ? locE.nome : '';
  }
  // 14.35: convite de agenda. Quando o remetente manda convite (conta conectada com a permissao de enviar), TODO e-mail de uma sessao
  // leva o convite daquela sessao (mesma identificacao: a agenda do paciente nao duplica) — agendamento, os tres lembretes, reagendamento
  // e pedido aprovado poem ou movem o evento; o cancelamento o retira. Nas recorrentes, o e-mail unico leva o convite da primeira data;
  // as outras entram com o lembrete de cada uma. Sem convite, fica o arquivo em anexo de sempre (14.5).
  var remet = _emailRemetente_(profId);
  var conviteDe = { confirmacao: 'REQUEST', serie: 'REQUEST', lembrete48: 'REQUEST', lembrete: 'REQUEST', lembrete_dia: 'REQUEST', remarcacao: 'REQUEST', pedido_aprovado: 'REQUEST', novo_link: 'REQUEST', cancelamento: 'CANCEL' }[tipo];
  // a sessao que nasceu de um reagendamento (id novo) leva a identificacao da sessao de origem: na agenda do paciente o evento MUDA
  // de dia, em vez de nascer outro ao lado do antigo
  var alvoConvite = sessao;
  if (sessao.id && ctx.sessoes) {
    var raiz = sessao, voltas = 0, antes;
    while (voltas++ < 20 && (antes = _ageReagendadaDe_(ctx, raiz))) raiz = antes;
    if (raiz !== sessao) { alvoConvite = {}; for (var kc in sessao) alvoConvite[kc] = sessao[kc]; alvoConvite.id_convite = raiz.id; }
  }
  // pedido de reagendar recusado: a sessao foi cancelada quando o paciente pediu; este e-mail retira o evento dela
  if (tipo === 'pedido_recusado' && p.retirar && p.retirar.id && p.retirar.data && p.retirar.estado === 'cancelada' && !p.retirar.reagendada_para) {
    var raizR = p.retirar, voltasR = 0, antesR;
    if (ctx.sessoes) while (voltasR++ < 20 && (antesR = _ageReagendadaDe_(ctx, raizR))) raizR = antesR;
    alvoConvite = {}; for (var kr in p.retirar) alvoConvite[kr] = p.retirar[kr];
    alvoConvite.id_convite = raizR.id; conviteDe = 'CANCEL';
  }
  var vaiConvite = !!(remet && remet.convite && conviteDe && alvoConvite.id && alvoConvite.data && pac.email);
  p.convite = vaiConvite && conviteDe === 'REQUEST';
  var email = montarEmailSessao(tipo, p);
  var icsDe = { confirmacao: 'PUBLISH', serie: 'PUBLISH', remarcacao: 'PUBLISH', pedido_aprovado: 'PUBLISH', novo_link: 'PUBLISH', cancelamento: 'CANCEL' }[tipo];
  if (vaiConvite) {
    email.convite = { metodo: conviteDe, texto: _ageIcs_([alvoConvite], p.profissional, ctx.cfg, conviteDe, _ageAgoraUtc_(), { de: remet.contaConvite, para: pac.email }) };
  } else if (icsDe && sessao.id && sessao.data) {
    var lista = (p.sessoes && p.sessoes.length) ? p.sessoes : [sessao];
    email.anexo = { nome: 'sessao.ics', metodo: icsDe, texto: _ageIcs_(lista, p.profissional, ctx.cfg, icsDe, _ageAgoraUtc_()) };
  }
  var saiu = _enviarEmail_(pac.email, email, profId);
  _ageAvisoLog_(ctx, sessao, tipo, saiu ? '' : 'falha', forcar);
  return saiu ? '' : 'falha';
}
/** 14.27: a tentativa de e-mail no historico da sessao (`como`: clique do profissional ou sozinho) e, se saiu, na coluna do ultimo aviso. */
function _ageAvisoLog_(ctx, sessao, tipo, motivo, forcar) {
  var onde = ctx.controle || ctx.controleLog;
  if (!sessao || !sessao.id || !onde) return;
  _ageLog_(onde, sessao.id, 'email', tipo + '|' + motivo + '|' + (forcar ? 'clique' : 'sozinho'));
  if (!motivo && sessao.__linha && ctx.abaS) {
    var gr = { aviso_ultimo: tipo + '|' + _lemAgora_().carimbo };
    if (sessao.meet_troca && sessao.modalidade === 'online' && tipo !== 'cancelamento' && tipo !== 'pedido_recusado') gr.meet_troca = '';
    _comTravaSeDer_(function () { _ageGravar_(ctx.abaS, COLUNAS_SESSOES, sessao.__linha, gr); });
  }
}

/** Avisa o PROFISSIONAL de um movimento feito pelo paciente (mesma chave geral). Nunca derruba a acao que chamou. */
function _ageAvisarProfissional_(ctx, profId, frase) {
  try {
    if (ctx.cfg.avisos_sessao !== 'Sim') return 'desligado';
    var prof = buscarProfissional(profId) || {};
    var email = normalizarEmail(prof.email);
    if (!email) return 'sem_email';
    if (!_emailPermitido_(profId)) return 'sem_conexao'; // 14.10: o aviso ao profissional sai da conta dele mesmo
    if (!_reservarEmail_('sessoes')) return 'cota';
    var nome = String(prof.nome_completo || '').trim().split(/\s+/)[0] || '';
    return _enviarEmail_(email, montarEmailSessao('profissional', { nome: nome, frase: frase, assinatura: [] }), profId) ? '' : 'falha';
  } catch (e) {
    console.error('agenda: aviso ao profissional nao saiu: ' + String(e && e.message || e).slice(0, 160));
    return 'falha';
  }
}

// ---------- acoes do profissional ----------

/** Agenda do periodo (padrao: de 7 dias atras a 5 semanas a frente). */
function profLerAgenda(s, de, ate, siglaPaciente) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  if (siglaPaciente) return _loteCom_(alvo.controle, _loteProntuario_(), function () { return _ageHistorico_(alvo.controle, siglaPaciente); }); // 19.8: "Historico de sessoes" do paciente aberto; 21.4.2 (8.106): as abas do Prontuario num pedido so
  return _loteCom_(alvo.controle, _loteAgenda_().concat([ABA_LEMBRETES_AGENDA, ABA_MENSAGENS, ABA_ENVIOS_EMAIL]), function () { // 14.45
    var ctx = _ageCtx_(alvo.controle, false);
    ctx.profId = alvo.profissionalId;
    var r = _ageLeitura_(ctx, de, ate, _agePacientes_(alvo.controle), _lemAgora_());
    r.ok = true;
    return r;
  });
}

/** 21.4.2 (debito 8.106): as abas que _ageHistorico_ le por _ageAba_ + _ageLer_ (o lote as entrega por _loteTomar_). Fora: `Pacientes`
 *  (lerAbaComoObjetos, valores com datas) e `Excluidos` (lida por getSheetByName, que o lote nao alcanca). Medido em 09/12/2026 na
 *  conta descartavel (2 x 30 amostras alternadas, respostas iguais): mediana de 2,17-2,52 s aba por aba para 0,72-0,81 s com o lote. */
function _loteProntuario_() { return [ABA_SESSOES, ABA_EVOLUCOES, ABA_NOTAS_SESSAO, ABA_MODELOS_NOTAS, ABA_CONSENTIMENTO, ABA_ENVIOS_SESSAO, ABA_FILA_IA, ABA_ANOTACOES_COMP, ABA_ARQUIVOS_COMP, ABA_PLANOS_GAS, ABA_RESPOSTAS_GAS]; }

/**
 * 19.8: todas as sessoes de UM paciente do profissional, da mais recente para a mais antiga — so a aba de sessoes e a de pacientes.
 * Sai a sessao que uma edicao das recorrentes tirou (nunca existiu para o paciente). O valor e o da sessao; sem ele, o do cadastro
 * (reposicao nao tem valor). A tela separa as proximas das anteriores.
 */
function _ageHistorico_(controle, siglaPaciente) {
  var sig = _siglaChave_(siglaPaciente), pac = _agePacientes_(controle)[sig];
  if (!sig || !pac || pac.excluido) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var agora = _lemAgora_();
  var linhasSessoes = _ageLer_(_ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false));
  var pendNao = linhasSessoes.filter(function (x) {
    return _siglaChave_(x.sigla) === sig && !_ageSemRegistro_(x) && (x.estado === 'agendada' || x.estado === '') &&
      x.modalidade === 'online' && x.meet_sinc === 'pendente_nao' && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
  }).length;
  var lista = linhasSessoes.filter(function (x) {
    return _siglaChave_(x.sigla) === sig && !_ageSemRegistro_(x);
  }).map(function (x) {
    return { id: x.id, data: x.data, hora: _lemHora_(x.hora_inicio), modalidade: x.modalidade === 'online' ? 'online' : 'presencial',
      valor: x.reposicao_de ? '' : (String(x.valor === undefined || x.valor === null ? '' : x.valor).trim() || pac.valor || ''),
      estado: x.estado || 'agendada', confirmada: !!x.confirmada_em, reposicao: !!x.reposicao_de, reagendada: !!x.reagendada_para }; // 14.24: a etiqueta "Reagendada" do histórico
  }).sort(function (a, b) { var ka = a.data + ' ' + a.hora, kb = b.data + ' ' + b.hora; return ka < kb ? 1 : (ka > kb ? -1 : 0); });
  return { ok: true, historico: lista, hoje: agora.data, hora: agora.hora, evolucoes: _evoAtivas_(controle, sig), notas: _notasAtivas_(controle, sig), modelos_notas: _modelosNotas_(controle, true),
    envios: _enviosSessao_(controle, sig), consentimento: _consentimento_(controle, sig),
    consentimento_salas_pendentes: pendNao, fila_ia: _iaFilaDoPaciente_(controle, sig),
    anotacoes_comp: _anotCompAtivas_(controle, sig), arquivos_comp: _arqCompLista_(controle, sig),
    planos_gas: _gasDoPaciente_(controle, sig, agora.data) }; // 21.1..21.6
}

/** 21.1: as evolucoes ativas de um paciente, por sessao: { id da sessao: {id, salvo_em, tipo, registro, ...} }. */
function _evoAtivas_(controle, sig) {
  return _versoesAtivas_(controle, ABA_EVOLUCOES, COLUNAS_EVOLUCOES, sig, function (x) {
    var o = { id: x.id, salvo_em: x.salvo_em };
    EVO_CAMPOS.forEach(function (c) { o[c] = x[c] || ''; });
    return o;
  });
}
/** 21.2: versao ativa por sessao (a que nenhuma outra substitui) de uma aba-molde de versoes (Evolucoes, Notas_Sessao). */
function _versoesAtivas_(controle, nomeAba, colunas, sig, montar) {
  var linhas = _ageLer_(_ageAba_(controle, nomeAba, colunas, false)).filter(function (x) { return _siglaChave_(x.sigla) === sig; });
  var substituidas = {};
  linhas.forEach(function (x) { if (x.substitui) substituidas[x.substitui] = true; });
  var mapa = {}, quando = {};
  linhas.forEach(function (x) {
    if (substituidas[x.id] || !x.sessao_id) return;
    if (quando[x.sessao_id] && quando[x.sessao_id] > x.salvo_em) return;
    quando[x.sessao_id] = x.salvo_em;
    mapa[x.sessao_id] = montar(x);
  });
  return mapa;
}
/** 21.2: as notas ativas de um paciente, por sessao: { id da sessao: {id, salvo_em, modelo, blocos} }. */
function _notasAtivas_(controle, sig) {
  return _versoesAtivas_(controle, ABA_NOTAS_SESSAO, COLUNAS_NOTAS_SESSAO, sig, function (x) {
    var b = [];
    try { b = JSON.parse(x.blocos || '[]'); } catch (e) { b = []; }
    return { id: x.id, salvo_em: x.salvo_em, modelo: x.modelo || 'TCC', blocos: Array.isArray(b) ? b : [] };
  });
}
var NOTAS_CORES = { indigo: 1, verde: 1, ameixa: 1, ambar: 1, vermelho: 1, cinza: 1 };
var NOTAS_GRIFOS = { amarelo: 1, lavanda: 1, verde: 1, ameixa: 1, risco: 1 };

function _notasUrlSegura_(u) {
  var s = String(u || '').replace(/&amp;/g, '&').trim();
  if (!s || s.length > 500 || /[\x00-\x1f\x7f"'<>`\\]/.test(s)) return '';
  if (!/^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+)$/i.test(s)) return '';
  return s.replace(/&/g, '&amp;');
}

/** 21.4.4 (1B): sanitiza HTML rico com pilha; modoNotas=true permite cores/grifos, modoNotas=false (Evolucao CFP) restringe a formatacao formal. */
function _limparRicoHtml_(v, modoNotas) {
  var s = String(v === undefined || v === null ? '' : v);
  s = s.replace(/<(script|style|iframe|object|embed|svg|math|template|textarea|title)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  var mapaBase = { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', s: 's', strike: 's', del: 's', ul: 'ul', ol: 'ol', li: 'li', p: 'p', div: 'p', blockquote: 'blockquote', br: 'br' };
  var pilhaSpan = [], pilhaA = [];
  s = s.replace(/<\s*(\/?)\s*([a-zA-Z0-9]+)\b([^<>]*)>/g, function (m, fecha, tag, attrs) {
    var tl = tag.toLowerCase();
    var n = mapaBase[tl];
    if (n) {
      if (n === 'br') return fecha ? '' : '<br>';
      return '<' + fecha + n + '>';
    }
    if (tl === 'a') {
      if (fecha) return pilhaA.pop() ? '</a>' : '';
      var mh = String(attrs || '').match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      var url = _notasUrlSegura_(mh ? (mh[1] || mh[2] || mh[3] || '') : '');
      pilhaA.push(!!url);
      return url ? '<a href="' + url + '">' : '';
    }
    if (modoNotas && tl === 'mark') {
      if (fecha) return '</mark>';
      var mg = String(attrs || '').match(/\bdata-grifo\s*=\s*(?:"([a-z]+)"|'([a-z]+)'|([a-z]+))/i);
      var gr = mg ? String(mg[1] || mg[2] || mg[3] || '').toLowerCase() : '';
      return NOTAS_GRIFOS[gr] ? '<mark data-grifo="' + gr + '">' : '<mark>';
    }
    if (modoNotas && tl === 'span') {
      if (fecha) return pilhaSpan.pop() ? '</span>' : '';
      var mc = String(attrs || '').match(/\bdata-cor\s*=\s*(?:"([a-z]+)"|'([a-z]+)'|([a-z]+))/i);
      var cor = mc ? String(mc[1] || mc[2] || mc[3] || '').toLowerCase() : '';
      var ok = !!NOTAS_CORES[cor];
      pilhaSpan.push(ok);
      return ok ? '<span data-cor="' + cor + '">' : '';
    }
    return '';
  });
  return s.replace(/<(?!(\/?(b|i|u|s|ul|ol|li|p|blockquote|br|mark)>|mark data-grifo="[a-z]+">|span data-cor="[a-z]+">|\/span>|a href="[^"]+">|\/a>))/g, '&lt;');
}

/** 21.2 / 21.4.4: texto de um bloco das notas — 11 ferramentas sanitizadas; atributos estranhos saem. */
function _notasHtml_(v) {
  return _limparRicoHtml_(v, true);
}

/** 21.4.4: texto de uma secao da Evolucao CFP — apenas 8 controles formais (sem cor, grifo ou marcador). */
function _evoHtml_(v) {
  return _limparRicoHtml_(v, false);
}

/**
 * 21.1: salva uma versao nova da evolucao de uma sessao realizada do paciente.
 * dados: { sessao_id, base (id da versao que a tela mostrava; '' = nao havia), id_envio, campos: {tipo, registro, demanda,
 * evolucao, procedimentos, encaminhamentos} }. A versao salva em outra tela depois da `base` volta como conflito
 * (codigo 'conflito', com a versao atual) e nada e gravado. O mesmo id_envio repetido nao grava de novo.
 */
function profSalvarEvolucao(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.id_envio) || !_ageIdValido_(d.sessao_id)) return { ok: false, erro: 'Parametros incompletos' };
  var sessao = _ageLer_(_ageAba_(alvo.controle, ABA_SESSOES, COLUNAS_SESSOES, false)).filter(function (x) {
    return x.id === String(d.sessao_id).trim() && _siglaChave_(x.sigla) === sig && !_ageSemRegistro_(x);
  })[0];
  if (!sessao || sessao.estado !== 'realizada') return { ok: false, erro: 'A evolução só pode ser salva em sessão com status Realizada.' };
  var c = d.campos && typeof d.campos === 'object' ? d.campos : {}, campos = {}, algum = false;
  for (var i = 0; i < EVO_CAMPOS.length; i++) {
    var v = String(c[EVO_CAMPOS[i]] === undefined || c[EVO_CAMPOS[i]] === null ? '' : c[EVO_CAMPOS[i]]).replace(/\r\n?/g, '\n').trim();
    if (EVO_CAMPOS[i] === 'tipo') v = v.replace(/[<>]/g, '').trim();
    else if (v.indexOf('<') !== -1) v = _evoHtml_(v).trim();
    if (v.length > EVO_MAX) return { ok: false, erro: 'Um dos campos passou de ' + EVO_MAX + ' caracteres.' };
    campos[EVO_CAMPOS[i]] = v;
    if (v && EVO_CAMPOS[i] !== 'tipo' && v.replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '')) algum = true;
  }
  if (!algum) return { ok: false, erro: 'Escreva a evolução antes de salvar.' };
  var aba = _ageAba_(alvo.controle, ABA_EVOLUCOES, COLUNAS_EVOLUCOES, true);
  var id = 'ev-' + String(d.id_envio).trim();
  var ativas = _evoAtivas_(alvo.controle, sig), atual = ativas[sessao.id] || null;
  if (_ageLer_(aba).some(function (x) { return x.id === id; })) return { ok: true, duplicado: true, evolucao: atual };
  var base = String(d.base || '').trim();
  if ((atual ? atual.id : '') !== base) return { ok: false, codigo: 'conflito', erro: 'Esta evolução foi salva em outra tela enquanto você escrevia.', atual: atual };
  var linha = { id: id, sigla: sig, sessao_id: sessao.id, substitui: atual ? atual.id : '', salvo_em: _lemAgora_().carimbo, salvo_por: 'profissional' };
  EVO_CAMPOS.forEach(function (k) { linha[k] = campos[k]; });
  _ageGravar_(aba, COLUNAS_EVOLUCOES, 0, linha);
  return { ok: true, evolucao: _evoAtivas_(alvo.controle, sig)[sessao.id] || null };
}

/** 21.2.1: os modelos de notas do profissional: [{id, nome, blocos: [{k, t}], apagado}]; sem `comApagados`, so os vivos. */
function _modelosNotas_(controle, comApagados) {
  return _ageLer_(_ageAba_(controle, ABA_MODELOS_NOTAS, COLUNAS_MODELOS_NOTAS, false)).filter(function (x) { return comApagados || !x.apagado_em; }).map(function (x) {
    var b = [];
    try { b = JSON.parse(x.blocos || '[]'); } catch (e) { b = []; }
    return { id: x.id, nome: x.nome, blocos: Array.isArray(b) ? b : [], apagado: !!x.apagado_em };
  });
}
/** 21.2.1: cria ou edita um modelo de notas do profissional. dados: { id ('' = novo), id_envio, nome, blocos: [{k, t}] }. */
function profSalvarModeloNotas(s, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var nome = String(d.nome === undefined || d.nome === null ? '' : d.nome).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!nome) return { ok: false, erro: 'Dê um nome ao modelo.' };
  var entrada = Array.isArray(d.blocos) ? d.blocos : [], blocos = [], chaves = {};
  for (var i = 0; i < entrada.length; i++) {
    var b = entrada[i] && typeof entrada[i] === 'object' ? entrada[i] : {};
    var k = String(b.k || '').trim(), t = String(b.t === undefined || b.t === null ? '' : b.t).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!t) continue;
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(k) || chaves[k]) return { ok: false, erro: 'Parametros incompletos' };
    chaves[k] = true;
    blocos.push({ k: k, t: t });
  }
  if (!blocos.length) return { ok: false, erro: 'Escreva o título de pelo menos um bloco.' };
  if (blocos.length > MODELO_BLOCOS_MAX) return { ok: false, erro: 'O modelo pode ter até ' + MODELO_BLOCOS_MAX + ' blocos.' };
  var aba = _ageAba_(alvo.controle, ABA_MODELOS_NOTAS, COLUNAS_MODELOS_NOTAS, true), agora = _lemAgora_().carimbo;
  var todos = _ageLer_(aba), id = String(d.id || '').trim();
  if (id) {
    var x = todos.filter(function (y) { return y.id === id && !y.apagado_em; })[0];
    if (!x) return { ok: false, codigo: 'sumiu', erro: 'Este modelo foi apagado em outra tela.', modelos_notas: _modelosNotas_(alvo.controle, true) };
    _ageGravar_(aba, COLUNAS_MODELOS_NOTAS, x.__linha, { nome: nome, blocos: JSON.stringify(blocos), atualizado_em: agora });
  } else {
    if (!_ageIdValido_(d.id_envio)) return { ok: false, erro: 'Parametros incompletos' };
    id = 'mm-' + String(d.id_envio).trim();
    if (!todos.some(function (y) { return y.id === id; })) {
      if (todos.filter(function (y) { return !y.apagado_em; }).length >= MODELOS_NOTAS_MAX) return { ok: false, erro: 'Você pode ter até ' + MODELOS_NOTAS_MAX + ' modelos próprios.' };
      _ageGravar_(aba, COLUNAS_MODELOS_NOTAS, 0, { id: id, nome: nome, blocos: JSON.stringify(blocos), criado_em: agora, atualizado_em: agora, apagado_em: '' });
    }
  }
  return { ok: true, id: id, modelos_notas: _modelosNotas_(alvo.controle, true) }; // com os apagados marcados: as notas antigas continuam com o nome deles
}
/** 21.2.1: apaga (marca `apagado_em`) um modelo do profissional; as notas que o usaram continuam como estao. */
function profApagarModeloNotas(s, id) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var aba = _ageAba_(alvo.controle, ABA_MODELOS_NOTAS, COLUNAS_MODELOS_NOTAS, false);
  var x = _ageLer_(aba).filter(function (y) { return y.id === String(id || '').trim(); })[0];
  if (x && !x.apagado_em) _ageGravar_(aba, COLUNAS_MODELOS_NOTAS, x.__linha, { apagado_em: _lemAgora_().carimbo });
  return { ok: true, modelos_notas: aba ? _modelosNotas_(alvo.controle, true) : [] };
}

/**
 * 21.2: salva uma versao nova das notas de uma sessao realizada. dados: { sessao_id, base, id_envio, modelo, blocos: [{k, t, h, p}] }.
 * Mesmas regras da evolucao: so sessao Realizada do paciente do profissional; `base` velha = conflito e nada gravado; id_envio repetido
 * nao grava de novo. Cada texto passa por _notasHtml_ (so a formatacao permitida).
 */
function profSalvarNotas(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.id_envio) || !_ageIdValido_(d.sessao_id)) return { ok: false, erro: 'Parametros incompletos' };
  var modelo = String(d.modelo || '').trim();
  if (NOTAS_MODELOS.indexOf(modelo) === -1 && !_modelosNotas_(alvo.controle, true).some(function (m) { return m.id === modelo; })) return { ok: false, erro: 'Modelo de notas desconhecido.' }; // 21.2.1: ou um modelo do profissional (mesmo apagado depois, para as notas que ja o usam)
  var sessao = _ageLer_(_ageAba_(alvo.controle, ABA_SESSOES, COLUNAS_SESSOES, false)).filter(function (x) {
    return x.id === String(d.sessao_id).trim() && _siglaChave_(x.sigla) === sig && !_ageSemRegistro_(x);
  })[0];
  if (!sessao || sessao.estado !== 'realizada') return { ok: false, erro: 'As notas só podem ser salvas em sessão com status Realizada.' };
  var entrada = Array.isArray(d.blocos) ? d.blocos : [];
  if (!entrada.length || entrada.length > NOTAS_BLOCOS_MAX) return { ok: false, erro: 'Parametros incompletos' };
  var blocos = [], algum = false, chaves = {};
  for (var i = 0; i < entrada.length; i++) {
    var b = entrada[i] && typeof entrada[i] === 'object' ? entrada[i] : {};
    var k = String(b.k || '').trim();
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(k) || chaves[k]) return { ok: false, erro: 'Parametros incompletos' };
    chaves[k] = true;
    var t = String(b.t === undefined || b.t === null ? '' : b.t).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    var h = _notasHtml_(b.h).trim();
    if (h.length > NOTAS_BLOCO_MAX) return { ok: false, erro: 'Um dos blocos passou de ' + NOTAS_BLOCO_MAX + ' caracteres.' };
    if (h.replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '')) algum = true;
    var obj = { k: k, t: t, h: h, p: b.p === true };
    var orig = String(b.o || '').trim();
    if (orig === 'ia' || orig === 'manual' || orig === 'editado') obj.o = orig;
    if (Array.isArray(b.tg)) {
      var tags = [], seen = {};
      for (var ti = 0; ti < b.tg.length && tags.length < 8; ti++) {
        var tg = String(b.tg[ti] === undefined || b.tg[ti] === null ? '' : b.tg[ti]).replace(/[<>]/g, '').replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
        if (!tg) continue;
        var low = tg.toLowerCase();
        if (seen[low]) continue;
        seen[low] = true;
        tags.push(tg);
      }
      if (tags.length) obj.tg = tags;
    }
    blocos.push(obj);
  }
  if (!algum) return { ok: false, erro: 'Escreva alguma nota antes de salvar.' };
  var json = JSON.stringify(blocos);
  if (json.length > NOTAS_TOTAL_MAX) return { ok: false, erro: 'As notas desta sessão passaram do tamanho máximo. Divida o texto em menos blocos ou encurte.' };
  var aba = _ageAba_(alvo.controle, ABA_NOTAS_SESSAO, COLUNAS_NOTAS_SESSAO, true);
  var id = 'nt-' + String(d.id_envio).trim();
  var atual = _notasAtivas_(alvo.controle, sig)[sessao.id] || null;
  if (_ageLer_(aba).some(function (x) { return x.id === id; })) return { ok: true, duplicado: true, notas: atual };
  if ((atual ? atual.id : '') !== String(d.base || '').trim()) return { ok: false, codigo: 'conflito', erro: 'Estas notas foram salvas em outra tela enquanto você escrevia.', atual: atual };
  _ageGravar_(aba, COLUNAS_NOTAS_SESSAO, 0, { id: id, sigla: sig, sessao_id: sessao.id, substitui: atual ? atual.id : '', modelo: modelo, blocos: json, salvo_em: _lemAgora_().carimbo, salvo_por: 'profissional' });
  return { ok: true, notas: _notasAtivas_(alvo.controle, sig)[sessao.id] || null };
}

/* ============================================================
   Pacote 21.4 — Envio da sessao e consentimento de gravacao
   ============================================================ */

/** 21.4: o consentimento do paciente: { atual: {id, resposta, data, salvo_em} | null, historico: [{resposta, data, salvo_em, retirada}] (mais recente primeiro) }. */
function _consentimento_(controle, sig) {
  var linhas = _ageLer_(_ageAba_(controle, ABA_CONSENTIMENTO, COLUNAS_CONSENTIMENTO, false)).filter(function (x) {
    return _siglaChave_(x.sigla) === sig && (x.resposta === 'sim' || x.resposta === 'nao');
  }); // na ordem das linhas: a ultima e a atual
  var hist = linhas.map(function (x, i) {
    return { resposta: x.resposta, data: x.data, salvo_em: x.salvo_em, retirada: x.resposta === 'nao' && i > 0 && linhas[i - 1].resposta === 'sim' };
  }).reverse();
  var u = linhas[linhas.length - 1];
  return { atual: u ? { id: u.id, resposta: u.resposta, data: u.data, salvo_em: u.salvo_em } : null, historico: hist };
}
function _consentimentoSim_(controle, sig) {
  var c = _consentimento_(controle, sig).atual;
  return c && c.resposta === 'sim' ? c : null;
}
/** 21.4: data AAAA-MM-DD que existe no calendario. */
function _envioDataOk_(v) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').trim());
  if (!m) return false;
  var d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
}

/**
 * 21.4: salva a resposta do consentimento de gravacao. dados: { resposta: 'sim' | 'nao', data: AAAA-MM-DD (ate hoje), base (id da
 * resposta que a tela mostrava; '' = nenhuma), id_envio }. Cada troca e uma linha nova; a mesma resposta com a mesma data nao grava.
 */
function profSalvarConsentimento(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.id_envio)) return { ok: false, erro: 'Parametros incompletos' };
  var resposta = d.resposta === 'sim' || d.resposta === 'nao' ? d.resposta : '';
  if (!resposta) return { ok: false, erro: 'Marque Sim ou Não.' };
  var data = String(d.data || '').trim();
  if (!_envioDataOk_(data)) return { ok: false, erro: 'Informe a data da resposta.' };
  var agora = _lemAgora_();
  if (data > agora.data) return { ok: false, erro: 'A data da resposta não pode estar no futuro.' };
  var id = 'cg-' + String(d.id_envio).trim(), sai = null;
  try {
    sai = _comTrava_(function () {
      var aba = _ageAba_(alvo.controle, ABA_CONSENTIMENTO, COLUNAS_CONSENTIMENTO, true);
      _ageEsquecer_(aba);
      var atual = _consentimento_(alvo.controle, sig).atual;
      if (_ageLer_(aba).some(function (x) { return x.id === id; })) return { ok: true, duplicado: true, consentimento: _consentimento_(alvo.controle, sig) };
      if ((atual ? atual.id : '') !== String(d.base || '').trim()) return { ok: false, codigo: 'conflito', erro: 'O consentimento foi alterado em outra tela.', consentimento: _consentimento_(alvo.controle, sig) };
      if (atual && atual.resposta === resposta && atual.data === data) return { ok: true, sem_mudanca: true, consentimento: _consentimento_(alvo.controle, sig) };
      _ageGravar_(aba, COLUNAS_CONSENTIMENTO, 0, { id: id, sigla: sig, resposta: resposta, data: data, salvo_em: agora.carimbo, salvo_por: 'profissional' });
      return null;
    });
  } catch (erroTrava) {
    if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
    return { ok: false, erro: MSG_OCUPADO };
  }
  if (sai) return sai;
  var sinc = _meetSincConsentimentoPaciente_(alvo.controle, alvo.profissionalId, sig, resposta === 'sim', agora);
  return { ok: true, consentimento: _consentimento_(alvo.controle, sig), salas_atualizadas: sinc.atualizadas, salas_pendentes: sinc.pendentes };
}

/** 21.4: os envios de um paciente, por sessao: { id da sessao: [{id, tipo, nome, tamanho, estado, consentimento_de, enviado_em, com_texto, paginas}] }
 *  (sem os removidos). 21.4.1: `com_texto` = ha texto para ver (o txt, ou o texto tirado do Word ou do PDF); `paginas` = do PDF, quando contadas;
 *  `parcial` = o PDF passa de ENVIO_PDF_PAGINAS_TEXTO paginas e o texto veio so delas. */
function _enviosSessao_(controle, sig) {
  var mapa = {};
  _ageLer_(_ageAba_(controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).forEach(function (x) {
    if (_siglaChave_(x.sigla) !== sig || x.removido_em || !x.sessao_id) return;
    (mapa[x.sessao_id] = mapa[x.sessao_id] || []).push({ id: x.id, tipo: x.tipo, nome: x.nome, tamanho: parseInt(x.tamanho, 10) || 0, estado: x.estado,
      consentimento_de: x.consentimento_de || '', enviado_em: x.enviado_em, com_texto: x.tipo === 'txt' || !!x.texto_id, paginas: parseInt(x.texto_paginas, 10) || 0,
      parcial: !!x.texto_id && (parseInt(x.texto_paginas, 10) || 0) > ENVIO_PDF_PAGINAS_TEXTO,
      tem_diarizacao: !!x.diarizacao_id, transcrito_em: x.transcrito_em || '', audio_expurgado: !!x.audio_expurgado_em });
  });
  return mapa;
}
/** 21.4: a sessao Realizada do paciente (ou null). */
function _envioSessaoRealizada_(controle, sig, sessaoId) {
  var x = _ageLer_(_ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false)).filter(function (y) {
    return y.id === String(sessaoId || '').trim() && _siglaChave_(y.sigla) === sig && !_ageSemRegistro_(y);
  })[0];
  return x && x.estado === 'realizada' ? x : null;
}
/** 21.4: tipo pelo final do nome do arquivo: ['audio' | 'txt' | 'word' | 'pdf', mime] ou null. O que o navegador diz do arquivo nao vale. */
function _envioTipo_(nome) {
  var m = /\.([A-Za-z0-9]{2,5})$/.exec(String(nome || '').trim());
  return m && ENVIO_TIPOS[m[1].toLowerCase()] ? ENVIO_TIPOS[m[1].toLowerCase()] : null;
}
/** 21.4: mensagem de erro do envio para o log, sem endereco nenhum (o do envio retomavel vale como credencial de upload). */
function _envioLogSeguro_(e) { return String(e && e.message || e).replace(/https?:\/\/\S+/g, '[endereco]').slice(0, 200); }
function _envioChave_(profId, envio) { return 'env:' + profId + ':' + envio; }
function _envioEstadoLer_(profId, envio) {
  var v = _cacheLer_(_envioChave_(profId, envio));
  try { return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function _envioEstadoGuardar_(profId, envio, st) { _cacheGuardar_(_envioChave_(profId, envio), JSON.stringify(st), 21600); }
/** 21.4: pasta Envios_Sessao/<sigla> dentro da pasta do profissional (nasce no primeiro envio). */
function _envioPasta_(profId, sig) {
  var prof = buscarProfissional(profId);
  if (!prof || !prof.pasta_drive_id) return null;
  var sub = function (pai, nome) { var it = pai.getFoldersByName(nome); return it.hasNext() ? it.next() : pai.createFolder(nome); };
  return sub(sub(DriveApp.getFolderById(prof.pasta_drive_id), ENVIO_PASTA), sig);
}

/**
 * 21.4: comeca um envio. dados: { sessao_id, nome, tamanho (bytes), id_envio }. O arquivo vai em partes (profEnvioParte) direto
 * para o Drive pelo envio retomavel; o endereco do envio fica so no servidor (cache, 6 h). Audio so com consentimento "Sim".
 */
function profEnvioIniciar(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), envio = String(d.id_envio || '').trim();
  if (!_ageIdValido_(envio) || !_ageIdValido_(d.sessao_id)) return { ok: false, erro: 'Parametros incompletos' };
  var sessao = _envioSessaoRealizada_(alvo.controle, sig, d.sessao_id);
  if (!sessao) return { ok: false, erro: 'O envio só pode ser feito em sessão com status Realizada.' };
  var tipo = _envioTipo_(d.nome);
  if (!tipo) return { ok: false, erro: 'Formato não aceito. Use MP3, M4A, WAV, OGG ou WebM para áudio, ou TXT, Word ou PDF para texto.' };
  var total = parseInt(d.tamanho, 10);
  if (!(total > 0)) return { ok: false, erro: 'O arquivo está vazio. Escolha outro.' };
  if (tipo[0] === 'audio' && total > ENVIO_AUDIO_MAX) return { ok: false, erro: 'O áudio passa de 120 MB. Escolha um arquivo menor.' };
  if (tipo[0] !== 'audio' && total > ENVIO_TEXTO_MAX) return { ok: false, erro: 'O arquivo passa de 10 MB. Escolha um arquivo menor.' };
  var cons = _consentimentoSim_(alvo.controle, sig);
  if (tipo[0] === 'audio' && !cons) return { ok: false, codigo: 'sem_consentimento', erro: 'O envio de áudio precisa do consentimento de gravação do paciente.' };
  var aba = _ageAba_(alvo.controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false);
  if (_ageLer_(aba).some(function (x) { return x.id === 'en-' + envio; })) return { ok: true, duplicado: true, envios: _enviosSessao_(alvo.controle, sig)[sessao.id] || [] };
  var st = _envioEstadoLer_(alvo.profissionalId, envio);
  if (st) return { ok: true, envio: envio, parte: ENVIO_PARTE, recebido: st.rec };
  var orig = String(d.nome).trim().replace(/[\u0000-\u001f]/g, '').slice(-120); // o nome que a tela mostra (sem a sigla, que saiu da tela no 19.6)
  var nome = sig + '_' + sessao.data + '_' + orig.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80); // o nome do arquivo no Drive
  try {
    var pasta = _envioPasta_(alvo.profissionalId, sig);
    if (!pasta) return { ok: false, erro: 'Pasta do profissional não encontrada.' };
    var r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + _tokenDoScript_(), 'X-Upload-Content-Type': tipo[1], 'X-Upload-Content-Length': String(total) },
      payload: JSON.stringify({ name: nome, mimeType: tipo[1], parents: [pasta.getId()] }) });
    var cab = r.getHeaders() || {}, url = cab.Location || cab.location || '';
    if (r.getResponseCode() !== 200 || !url) throw new Error('inicio do envio: ' + r.getResponseCode());
    _envioEstadoGuardar_(alvo.profissionalId, envio, { u: url, total: total, rec: 0, sessao: sessao.id, sig: sig, nome: orig, tipo: tipo[0], mime: tipo[1], cons: cons ? cons.data : '', arq: '' });
  } catch (erroInicio) {
    console.error('profEnvioIniciar: ' + _envioLogSeguro_(erroInicio));
    return { ok: false, erro: 'Não foi possível começar o envio agora. Tente de novo.' };
  }
  return { ok: true, envio: envio, parte: ENVIO_PARTE, recebido: 0 };
}

/**
 * 21.4: uma parte do arquivo. dados: { envio, inicio (byte), dados (base64) }. A parte que o Drive ja recebeu nao e reenviada;
 * a resposta diz sempre de onde continuar (`recebido`). Na ultima, a linha da aba Envios_Sessao e gravada (na trava).
 */
function profEnvioParte(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), envio = String(d.envio || '').trim();
  if (!_ageIdValido_(envio)) return { ok: false, erro: 'Parametros incompletos' };
  var feito = _ageLer_(_ageAba_(alvo.controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function (x) { return x.id === 'en-' + envio; })[0];
  if (feito) return { ok: true, concluido: true, envios: _enviosSessao_(alvo.controle, sig)[feito.sessao_id] || [] };
  var st = _envioEstadoLer_(alvo.profissionalId, envio);
  if (!st || st.sig !== sig) return { ok: false, codigo: 'expirou', erro: 'Este envio expirou. Escolha o arquivo de novo.' };
  if (!st.arq) {
    var inicio = parseInt(d.inicio, 10);
    if (inicio !== st.rec) return { ok: true, recebido: st.rec };
    var b64 = String(d.dados || '');
    if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) return { ok: false, erro: 'Não foi possível ler o arquivo.' };
    var bytes = Utilities.base64Decode(b64), fim = inicio + bytes.length;
    if (!bytes.length || bytes.length > ENVIO_PARTE || fim > st.total || (fim < st.total && bytes.length % 262144 !== 0)) return { ok: false, erro: 'Não foi possível ler o arquivo.' };
    try {
      var r = UrlFetchApp.fetch(st.u, { method: 'put', contentType: st.mime, payload: bytes, muteHttpExceptions: true,
        headers: { 'Content-Range': 'bytes ' + inicio + '-' + (fim - 1) + '/' + st.total } });
      var codigo = r.getResponseCode();
      if (codigo === 308) {
        var faixa = (r.getHeaders() || {}), rg = /bytes=0-(\d+)/.exec(String(faixa.Range || faixa.range || ''));
        st.rec = rg ? parseInt(rg[1], 10) + 1 : inicio;
        _envioEstadoGuardar_(alvo.profissionalId, envio, st);
        return { ok: true, recebido: st.rec };
      }
      if (codigo === 404 || codigo === 410) { CacheService.getScriptCache().remove(_envioChave_(alvo.profissionalId, envio)); return { ok: false, codigo: 'expirou', erro: 'Este envio expirou. Escolha o arquivo de novo.' }; }
      if (codigo !== 200 && codigo !== 201) throw new Error('parte do envio: ' + codigo);
      st.arq = String(JSON.parse(r.getContentText() || '{}').id || '');
      if (!st.arq) throw new Error('parte do envio: sem id');
      st.rec = st.total;
      _envioEstadoGuardar_(alvo.profissionalId, envio, st);
    } catch (erroParte) {
      console.error('profEnvioParte: ' + _envioLogSeguro_(erroParte));
      return { ok: false, codigo: 'falhou', erro: 'A conexão falhou no meio do envio.', recebido: st.rec };
    }
  }
  try { // o arquivo esta no Drive: a linha que o liga a sessao
    _comTrava_(function () {
      var aba = _ageAba_(alvo.controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
      _ageEsquecer_(aba);
      if (_ageLer_(aba).some(function (x) { return x.id === 'en-' + envio; })) return;
      _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, 0, { id: 'en-' + envio, sigla: sig, sessao_id: st.sessao, tipo: st.tipo, nome: st.nome, mime: st.mime, tamanho: String(st.total),
        arquivo_id: st.arq, estado: st.tipo === 'audio' ? 'aguardando_transcricao' : (st.tipo === 'txt' ? 'texto' : 'anexo'),
        consentimento_de: st.tipo === 'audio' ? st.cons : '', enviado_em: _lemAgora_().carimbo, removido_em: '' });
    });
  } catch (erroTrava) {
    if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
    return { ok: false, codigo: 'falhou', erro: MSG_OCUPADO, recebido: st.rec };
  }
  return { ok: true, concluido: true, envios: _enviosSessao_(alvo.controle, sig)[st.sessao] || [] };
}

/** 21.4: um envio do paciente que ainda vale (ou null). */
function _envioDoPaciente_(controle, sig, id) {
  var aba = _ageAba_(controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false);
  var x = _ageLer_(aba).filter(function (y) { return y.id === String(id || '').trim() && _siglaChave_(y.sigla) === sig && !y.removido_em; })[0];
  return x ? { aba: aba, linha: x } : null;
}

/** 21.4: o conteudo de um envio de texto: txt = o texto; Word e PDF = o arquivo (base64) para abrir. O audio fica no Drive.
 *  21.4.1: `modo = 'texto'` devolve o texto tirado do Word ou do PDF (sem ele ainda: `codigo: 'sem_texto'`); sem `modo`, como antes. */
function profLerEnvio(s, siglaPaciente, id, modo) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var e = _envioDoPaciente_(alvo.controle, _siglaChave_(alvo.sigla), id);
  if (!e) return { ok: false, erro: 'Arquivo não encontrado.' };
  if (e.linha.tipo === 'audio' && modo !== 'texto') return { ok: false, erro: 'O áudio fica guardado no seu Google Drive.' };
  if (modo === 'texto' && e.linha.tipo !== 'txt' && !e.linha.texto_id) return { ok: false, codigo: 'sem_texto', erro: 'O texto deste arquivo ainda não está disponível.' };
  try {
    if (modo === 'texto' && e.linha.texto_id) {
      var textoLido = DriveApp.getFileById(e.linha.texto_id).getBlob().getDataAsString('UTF-8');
      var respTxt = { ok: true, texto: textoLido };
      if (e.linha.diarizacao_id) {
        var diarObj = _iaLerJsonBatch_(e.linha.diarizacao_id);
        if (diarObj) {
          var diarNorm = _iaNormalizarDiarizacao_(diarObj);
          respTxt.diarizacao = diarNorm;
          if (diarNorm.origem === 'meet') respTxt.texto = _iaSerializarTranscricaoTxt_(diarNorm);
          if (diarNorm.resumo_meet) respTxt.resumo_meet = diarNorm.resumo_meet;
        }
      }
      if (!respTxt.resumo_meet && _meetEhImportacao_(e.linha) && e.linha.arquivo_id && e.linha.arquivo_id !== e.linha.texto_id) {
        try {
          var repArq = _meetParseMarkdown_(DriveApp.getFileById(e.linha.arquivo_id).getBlob().getDataAsString('UTF-8'), _profNomeCompleto_(alvo.profissionalId));
          if (repArq && repArq.resumo_meet) respTxt.resumo_meet = repArq.resumo_meet;
        } catch (eResArq) {}
      }
      return respTxt;
    }
    var blob = DriveApp.getFileById(e.linha.arquivo_id).getBlob();
    if (e.linha.tipo === 'txt') {
      var brutoTxt = blob.getDataAsString('UTF-8');
      if (modo === 'texto' && _meetEhImportacao_(e.linha)) {
        var rep = _meetParseMarkdown_(brutoTxt, _profNomeCompleto_(alvo.profissionalId));
        var respRep = { ok: true, texto: rep.texto, reparo_meet: true };
        if (rep.diarizacao && rep.diarizacao.turnos && rep.diarizacao.turnos.length) respRep.diarizacao = rep.diarizacao;
        if (rep.resumo_meet) respRep.resumo_meet = rep.resumo_meet;
        return respRep;
      }
      return { ok: true, texto: brutoTxt };
    }
    return { ok: true, arquivo: { nome: e.linha.nome, tipo: e.linha.mime, base64: Utilities.base64Encode(blob.getBytes()) } };
  } catch (erroLeitura) { return { ok: false, erro: 'Não foi possível abrir o arquivo agora.' }; }
}

/** 21.4.1: paginas de um PDF pelo padrao `/Type /Page` nos bytes (melhor esforco: 0 = nao contou). Acertou nos PDFs medidos em 09/12/2026. */
function _envioPdfPaginas_(blob) {
  try { return (String(blob.getDataAsString('ISO-8859-1')).match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length; } catch (e) { return 0; }
}

/** 21.4.1: um pedido a API do Drive com o token do script (resposta crua; nunca lanca por codigo HTTP). */
function _envioDriveApi_(metodo, url, corpo) {
  var o = { method: metodo, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + _tokenDoScript_() } };
  if (corpo) { o.contentType = 'application/json; charset=UTF-8'; o.payload = JSON.stringify(corpo); }
  return UrlFetchApp.fetch(url, o);
}
var ENVIO_TEMP_NOME = 'temporario_extracao';
var ENVIO_TEMP_SOBRA_MS = 10 * 60 * 1000; // copia temporaria com mais de 10 min e sobra de uma execucao cortada (a conversao leva ate ~1 min)

/** 21.4.1: apaga de vez as copias temporarias que sobraram na pasta (execucao cortada pelo Google no meio da conversao). */
function _envioLimparTemporarios_(pasta) {
  try {
    var it = pasta.getFilesByName(ENVIO_TEMP_NOME), agora = Date.now();
    while (it.hasNext()) {
      var f = it.next();
      if (agora - f.getDateCreated().getTime() < ENVIO_TEMP_SOBRA_MS) continue; // pode ser a de um pedido em andamento
      var d = _envioDriveApi_('delete', 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(f.getId()) + '?supportsAllDrives=true').getResponseCode();
      if (d !== 204 && d !== 200 && d !== 404) f.setTrashed(true);
    }
  } catch (e) { console.error('_envioLimparTemporarios_: ' + _envioLogSeguro_(e)); }
}

/**
 * 21.4.1: o texto de um Word ou PDF guardado no Drive (ou null). O Drive converte o arquivo numa copia Google Docs temporaria,
 * na mesma pasta, que se le como texto e se apaga de vez na mesma hora, com ou sem erro (a que sobrar de uma execucao cortada sai
 * no pedido seguinte, por _envioLimparTemporarios_). Nada do texto vai para o log.
 * Medido em 09/12/2026 (VMC-offline\medida_21_4_1\MEDIDA.md): Word inteiro (200 paginas); PDF com texto ou escaneado so ate a pagina 80.
 */
function _envioExtrairTexto_(arquivoId, pastaId) {
  var base = 'https://www.googleapis.com/drive/v3/files/', tmp = '';
  try {
    var c = _envioDriveApi_('post', base + encodeURIComponent(arquivoId) + '/copy?supportsAllDrives=true&ocrLanguage=pt&fields=id',
      { name: ENVIO_TEMP_NOME, mimeType: 'application/vnd.google-apps.document', parents: [pastaId] });
    if (c.getResponseCode() !== 200) throw new Error('copia: ' + c.getResponseCode());
    tmp = String(JSON.parse(c.getContentText() || '{}').id || '');
    if (!tmp) throw new Error('copia: sem id');
    var e = _envioDriveApi_('get', base + encodeURIComponent(tmp) + '/export?mimeType=text%2Fplain');
    if (e.getResponseCode() !== 200) throw new Error('exportar: ' + e.getResponseCode());
    return String(e.getContentText('UTF-8')).replace(/^\uFEFF/, '');
  } catch (erro) {
    console.error('_envioExtrairTexto_: ' + _envioLogSeguro_(erro));
    return null;
  } finally {
    if (tmp) {
      var apagou = false;
      try { var d = _envioDriveApi_('delete', base + encodeURIComponent(tmp) + '?supportsAllDrives=true').getResponseCode(); apagou = d === 204 || d === 200 || d === 404; } catch (e2) { apagou = false; }
      if (!apagou) { try { DriveApp.getFileById(tmp).setTrashed(true); } catch (e3) { console.error('_envioExtrairTexto_: temporario nao apagado'); } }
    }
  }
}

/**
 * 21.4.1: tira o texto de um Word ou PDF ja enviado e o guarda como .txt ao lado do original, no Drive do profissional; a linha do
 * envio passa a "texto" e aponta para ele (`texto_id`). A conversao roda fora da trava; so a ligacao entra nela (molde do
 * profEnvioParte). Arquivo que ja tem texto responde a lista sem converter de novo. Sem texto: `codigo: 'sem_texto'`, nada gravado.
 */
function profExtrairEnvio(s, siglaPaciente, id) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), e = _envioDoPaciente_(alvo.controle, sig, id);
  if (!e || (e.linha.tipo !== 'word' && e.linha.tipo !== 'pdf')) return { ok: false, erro: 'Arquivo não encontrado.' };
  var lista = function () { return _enviosSessao_(alvo.controle, sig)[e.linha.sessao_id] || []; };
  if (e.linha.texto_id) return { ok: true, envios: lista() };
  var falhou = function () { return { ok: false, codigo: 'sem_texto', erro: 'Não foi possível tirar o texto deste arquivo. Ele continua anexado.', envios: lista() }; };
  var original, pasta, paginas = 0;
  try {
    original = DriveApp.getFileById(e.linha.arquivo_id);
    pasta = original.getParents().next();
    if (e.linha.tipo === 'pdf') paginas = _envioPdfPaginas_(original.getBlob());
  } catch (erroArq) { console.error('profExtrairEnvio: ' + _envioLogSeguro_(erroArq)); return falhou(); }
  _envioLimparTemporarios_(pasta);
  var texto = _envioExtrairTexto_(e.linha.arquivo_id, pasta.getId());
  if (!texto || !String(texto).trim()) return falhou();
  var txt;
  try { txt = pasta.createFile(String(original.getName()).replace(/\.[A-Za-z0-9]{2,5}$/, '') + '_texto.txt', texto, MimeType.PLAIN_TEXT); }
  catch (erroTxt) { console.error('profExtrairEnvio: ' + _envioLogSeguro_(erroTxt)); return falhou(); }
  var ligou = false;
  try {
    _comTrava_(function () {
      var aba = _ageAba_(alvo.controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true); // `true`: as colunas do 21.4.1 nascem aqui na primeira vez
      _ageEsquecer_(aba);
      var x = _ageLer_(aba).filter(function (y) { return y.id === e.linha.id; })[0];
      if (!x || x.removido_em || x.texto_id) return; // removido ou ja ligado por outro pedido no meio: o .txt novo sai
      _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, x.__linha, { estado: 'texto', texto_id: txt.getId(), texto_paginas: paginas ? String(paginas) : '' });
      ligou = true;
    });
  } catch (erroTrava) {
    try { txt.setTrashed(true); } catch (e1) { /* o .txt sem ligacao fica na pasta do paciente */ }
    if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
    return { ok: false, erro: MSG_OCUPADO };
  }
  if (!ligou) { try { txt.setTrashed(true); } catch (e2) { /* idem */ } }
  return { ok: true, envios: lista() };
}

/** 21.4: tira um envio da sessao. So marca `removido_em`; o arquivo continua no Drive do profissional. */
function profRemoverEnvio(s, siglaPaciente, id) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), e = _envioDoPaciente_(alvo.controle, sig, id);
  if (!e) return { ok: false, erro: 'Arquivo não encontrado.' };
  _ageGravar_(e.aba, COLUNAS_ENVIOS_SESSAO, e.linha.__linha, { removido_em: _lemAgora_().carimbo });
  return { ok: true, envios: _enviosSessao_(alvo.controle, sig)[e.linha.sessao_id] || [] };
}

/** 21.4.5 (1C.2): exporta um Google Doc (Anota pra Mim do Meet) em Markdown preservando timestamps HH:MM:SS. */
function _meetExportarDocMarkdown_(docId, profId) {
  var id = String(docId || '').trim();
  if (!/^[A-Za-z0-9_-]{8,120}$/.test(id)) return '';
  var tok = _calDoDono_(profId) ? _tokenDoScript_() : _calToken_(profId);
  if (!tok) return '';
  try {
    var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '/export?mimeType=text%2Fmarkdown&supportsAllDrives=true', {
      method: 'get', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok }
    });
    if (r.getResponseCode() !== 200) return '';
    return String(r.getContentText('UTF-8') || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  } catch (e) {
    console.error('_meetExportarDocMarkdown_: ' + _envioLogSeguro_(e));
    return '';
  }
}

function _profNomeCompleto_(profissionalId) {
  var p = buscarProfissional(profissionalId);
  return String((p && (p.nome_completo || p.nome)) || '').trim();
}

function _meetEhImportacao_(linha) {
  return !!(linha && linha.tipo === 'txt' && /^Transcri[cç][aã]o do Meet/i.test(String(linha.nome || '')));
}

function _meetNormNome_(v) {
  return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function _meetEhFalanteProf_(nomeFala, nomeProf) {
  var sp = _meetNormNome_(nomeFala), pr = _meetNormNome_(nomeProf);
  if (!sp || !pr) return false;
  if (sp === pr) return true;
  var sToks = sp.split(' '), pToks = pr.split(' ');
  if (sToks[0] !== pToks[0]) return false;
  return sToks.length === 1 || pToks.indexOf(sToks[1]) !== -1;
}

function _meetPadTs_(ts) {
  var m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(ts || '').trim());
  if (!m) return '00:00:00';
  return m[3] ? ('0' + m[1]).slice(-2) + ':' + m[2] + ':' + m[3] : '00:' + ('0' + m[1]).slice(-2) + ':' + m[2];
}

function _meetDesescaparMd_(s) {
  return String(s === undefined || s === null ? '' : s).replace(/\\([$.[\]()!+\-_*#])/g, '$1');
}

function _meetLimparInterjeicao_(s) {
  var t = String(s === undefined || s === null ? '' : s).trim();
  if (!t) return '';
  if (/^\u0423\u0433\u0443[\u043cm]?\.?$/i.test(t)) return 'Uhum.';
  if (/^[\u041c\u043c]\.?$|^M\.$/.test(t)) return 'Hm.';
  if (/^\u0422\u0430\u043a\.?$/i.test(t)) return 'Tá.';
  if (/^[\u0410\u0430]\.?$|^A\.$/.test(t)) return 'Ah.';
  if (/^[\u0423\u0443]\.?$/.test(t)) return 'Hum.';
  return t;
}

function _meetLimparLinhaNota_(raw) {
  var l = String(raw || '')
    .replace(/\{#[^}]+\}/g, '')
    .replace(/\(\[([0-9:]+)\]\(#[^)]+\)\)/g, '($1)')
    .replace(/\[([0-9:]+)\]\(#[^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\(#[^)]+\)/g, '$1');
  return _meetDesescaparMd_(l).trim();
}

function _meetExtrairResumoNotas_(linhasPre) {
  if (!Array.isArray(linhasPre) || !linhasPre.length) return null;
  var rxRuido = /avalie a nova guia|^Dica:\s*voc[eê] pode acessar|Revise as anota[cç][oõ]es do Gemini|As anota[cç][oõ]es do Gemini podem|Como est[aá] a qualidade|google\.qualtrics\.com|support\.google\.com/i;
  var rxQuerMais = /Quer ver mais\?|Ver as anota[cç][oõ]es completas/i;
  var rxTitRap = /^#{1,6}\s*\**\s*(?:Notas\s+r[aá]pidas|[^\n]*?[-—–]\s*Notas\s+r[aá]pidas)\**\s*$/i;
  var rxTitComp = /^#{1,6}\s*\**\s*(?:Notas\s+(?:completas|complementares)|[^\n]*?[-—–]\s*Notas\s+(?:completas|complementares))\**\s*$/i;
  var rxTitObs = /^#{1,6}\s*\**\s*(?:Observa[cç][oõ]es|[^\n]*?[-—–]\s*Observa[cç][oõ]es)\**\s*$/i;
  var rxAnexos = /^#{1,6}\s*\**\s*Anexos\**\s*$/i;
  var rxResumo = /^#{1,6}\s*\**\s*Resumo\**\s*$/i;
  var rxDataIsolada = /^\d{1,2}\s+de\s+[A-Za-zç]{3,10}\.?\s+de\s+\d{4}$/i;

  var temMarca3Guias = linhasPre.some(function (raw) {
    return /avalie a nova guia|Notas\s+r[aá]pidas|Notas\s+(?:completas|complementares)|Quer ver mais\?|Ver as anota[cç][oõ]es completas/i.test(String(raw || ''));
  });
  var viuTitObs = false, fase = 1, viuResumo1 = false, emAnexos = false;
  var rapidas = [], completas = [];

  for (var i = 0; i < linhasPre.length; i++) {
    var bruto = String(linhasPre[i] || '').trim();
    if (!bruto || /^(?:---+|\*\*\*+)$/.test(bruto)) continue;
    if (rxQuerMais.test(bruto)) { fase = 2; emAnexos = false; continue; }
    if (rxRuido.test(bruto)) continue;
    var limpo = _meetLimparLinhaNota_(bruto);
    if (!limpo || /^(?:---+|\*\*\*+)$/.test(limpo) || rxDataIsolada.test(limpo)) continue;
    if (rxTitRap.test(limpo)) { fase = 1; emAnexos = false; continue; }
    if (rxTitComp.test(limpo)) { fase = 2; emAnexos = false; continue; }
    if (rxTitObs.test(limpo)) {
      viuTitObs = true;
      if (rapidas.length) fase = 2;
      emAnexos = false;
      continue;
    }
    if (rxAnexos.test(limpo)) { emAnexos = true; continue; }
    if (emAnexos) {
      if (/^#{1,6}\s/.test(limpo)) { emAnexos = false; fase = 2; }
      else continue;
    }
    if (fase === 1 && rxResumo.test(limpo)) {
      if (viuResumo1) fase = 2;
      else viuResumo1 = true;
    }
    if (fase === 1) rapidas.push(limpo);
    else completas.push(limpo);
  }

  var txtRap = rapidas.join('\n').trim();
  var txtComp = completas.join('\n').trim();
  if (!txtComp && txtRap && (viuTitObs || !temMarca3Guias)) {
    txtComp = txtRap;
    txtRap = '';
  }
  if (!txtRap && !txtComp) return null;
  return { notas_rapidas: txtRap.slice(0, 30000), notas_completas: txtComp.slice(0, 60000) };
}

function _meetParseMarkdown_(md, nomeProfissional) {
  var bruto = String(md === undefined || md === null ? '' : md).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  var todas = bruto.split('\n');
  var rxEnc = /^#{1,6}\s*\**\s*A transcri[cç][aã]o foi encerrada/i;
  var rxTitTr = /^#{1,6}\s*\**[^\n]*?(?:\\?-\s*)?Transcri[cç][aã]o(?:\s+da\s+sess[aã]o)?\**\s*$/i;
  var rxTsBloco = /^\s*#{1,6}\s*\**(\d{1,2}:\d{2}:\d{2})\**(?:\s*\{#\d{1,2}:\d{2}:\d{2}\})?\s*$/;
  var rxTsTurno = /^\[(\d{1,2}:\d{2}:\d{2})\]\s*\*{0,2}([^*\n:]{1,80}?)\*{0,2}:\*{0,2}\s+(.+)$/;
  var primeiroBloco = -1;
  for (var i = 0; i < todas.length; i++) {
    if (rxTsBloco.test(todas[i]) || rxTsTurno.test(todas[i].trim())) { primeiroBloco = i; break; }
  }
  var iniTitTr = -1, iniSecao = -1;
  for (var j = 0; j < todas.length; j++) {
    if (primeiroBloco !== -1 && j > primeiroBloco) break;
    var ln = todas[j].trim();
    if (!rxEnc.test(ln) && rxTitTr.test(ln)) { iniTitTr = j; iniSecao = j + 1; }
  }
  if (iniSecao === -1) {
    iniSecao = primeiroBloco !== -1 ? primeiroBloco : 0;
    iniTitTr = iniSecao;
  }
  var resumoMeet = iniTitTr > 0 ? _meetExtrairResumoNotas_(todas.slice(0, iniTitTr)) : null;

  var rxRuido = /avalie a nova guia|Quer ver mais\?|Ver as anota[cç][oõ]es completas|^Dica:\s*voc[eê] pode acessar|Revise as anota[cç][oõ]es do Gemini|As anota[cç][oõ]es do Gemini podem|Como est[aá] a qualidade|google\.qualtrics\.com|support\.google\.com/i;
  var limpas = [], curTs = '00:00:00', turnos = [], lastTurno = null;
  var rxFala = /^\s*\*{0,2}([^*\n:]{1,80}?)\*{0,2}:\*{0,2}\s+(.+)$/;

  for (var k = iniSecao; k < todas.length; k++) {
    var l = todas[k].replace(/\{#\d{1,2}:\d{2}:\d{2}\}/g, '').replace(/\(\[\d{1,2}:\d{2}:\d{2}\]\(#\d{1,2}:\d{2}:\d{2}\)\)/g, '').trim();
    if (!l || /^\s*---+\s*$/.test(l) || rxEnc.test(l) || rxRuido.test(l)) continue;
    var mTs = rxTsBloco.exec(l);
    if (mTs) { curTs = _meetPadTs_(mTs[1]); continue; }
    var mInline = rxTsTurno.exec(l);
    if (mInline) {
      var tsIn = _meetPadTs_(mInline[1]);
      var nomIn = _meetDesescaparMd_(mInline[2].replace(/\*/g, '')).trim();
      var txtIn = _meetLimparInterjeicao_(_meetDesescaparMd_(mInline[3]).replace(/\*\*/g, '').trim());
      if (nomIn && txtIn) {
        curTs = tsIn;
        lastTurno = { ts: tsIn, falante: _meetEhFalanteProf_(nomIn, nomeProfissional) ? 'Profissional' : 'Paciente', texto: txtIn };
        turnos.push(lastTurno);
        continue;
      }
    }
    var mF = rxFala.exec(l);
    if (mF && !/^https?$/i.test(mF[1].trim()) && !/^\d+$/.test(mF[1].trim())) {
      var nom = _meetDesescaparMd_(mF[1].replace(/\*/g, '')).trim();
      var txt = _meetLimparInterjeicao_(_meetDesescaparMd_(mF[2]).replace(/\*\*/g, '').trim());
      if (nom && txt) {
        lastTurno = { ts: curTs, falante: _meetEhFalanteProf_(nom, nomeProfissional) ? 'Profissional' : 'Paciente', texto: txt };
        turnos.push(lastTurno);
        continue;
      }
    }
    var pl = _meetDesescaparMd_(l.replace(/^#{1,6}\s*/, '').replace(/\*\*/g, '')).trim();
    if (pl) {
      limpas.push(pl);
      if (lastTurno && !/^#{1,6}\s/.test(l)) lastTurno.texto = _meetLimparInterjeicao_((lastTurno.texto + ' ' + pl).replace(/\s+/g, ' ').trim());
    }
  }

  if (turnos.length) {
    var diar = _iaNormalizarDiarizacao_({ turnos: turnos, origem: 'meet', estatisticas: {}, resumo_meet: resumoMeet });
    return { texto: _iaSerializarTranscricaoTxt_(diar), diarizacao: diar, resumo_meet: resumoMeet };
  }
  return { texto: limpas.join('\n').slice(0, IA_TEXTO_MAX), diarizacao: null, resumo_meet: resumoMeet };
}

function _meetEntriesParaMarkdown_(entries, nomesPorPart) {
  if (!Array.isArray(entries) || !entries.length) return '';
  var linhas = ['# Transcrição da sessão', ''];
  entries.forEach(function (e) {
    if (!e || !e.text) return;
    var hm = /(\d{2}:\d{2}:\d{2})/.exec(String(e.startTime || ''));
    var ts = hm ? hm[1] : '';
    var nome = (nomesPorPart && e.participant && nomesPorPart[e.participant]) || 'Participante';
    linhas.push((ts ? '[' + ts + '] ' : '') + '**' + nome + ':** ' + String(e.text).replace(/\s+/g, ' ').trim());
  });
  return linhas.length > 2 ? linhas.join('\n') : '';
}

function _meetBuscarTextoConferencia_(profId, cfg, sessao) {
  if (_TRAVA_ATIVA_) throw new Error('Chamada ao Meet nao pode rodar dentro de _comTrava_');
  // 1. Caminho primario: Meet API v2 conferenceRecords -> smartNotes -> transcripts
  if (sessao.meet_space && /^spaces\/[A-Za-z0-9_-]+$/.test(sessao.meet_space) && _meetPermitido_(profId)) {
    var cr = _meetApi_('get', '/conferenceRecords?filter=' + encodeURIComponent('space.name="' + sessao.meet_space + '"'), null, profId);
    var recs = (cr.codigo === 200 && cr.corpo && Array.isArray(cr.corpo.conferenceRecords)) ? cr.corpo.conferenceRecords.slice() : [];
    recs.sort(function (a, b) { return String(b.startTime || b.name || '').localeCompare(String(a.startTime || a.name || '')); });
    for (var i = 0; i < recs.length; i++) {
      var recName = String((recs[i] && recs[i].name) || '');
      if (!/^conferenceRecords\/[A-Za-z0-9_-]+$/.test(recName)) continue;
      var snR = _meetApi_('get', '/' + recName + '/smartNotes', null, profId);
      var sns = (snR.codigo === 200 && snR.corpo && Array.isArray(snR.corpo.smartNotes)) ? snR.corpo.smartNotes : [];
      for (var j = 0; j < sns.length; j++) {
        var sn = sns[j];
        var docId = sn && sn.state === 'FILE_GENERATED' && sn.docsDestination && sn.docsDestination.document;
        if (docId) {
          var md = _meetExportarDocMarkdown_(docId, profId);
          if (md) return { ok: true, texto: md };
        }
      }
      var trR = _meetApi_('get', '/' + recName + '/transcripts', null, profId);
      var trs = (trR.codigo === 200 && trR.corpo && Array.isArray(trR.corpo.transcripts)) ? trR.corpo.transcripts : [];
      for (var k = 0; k < trs.length; k++) {
        var tr = trs[k];
        var docTr = tr && tr.state === 'FILE_GENERATED' && tr.docsDestination && tr.docsDestination.document;
        if (docTr) {
          var mdTr = _meetExportarDocMarkdown_(docTr, profId);
          if (mdTr) return { ok: true, texto: mdTr };
        }
        if (tr && /^conferenceRecords\/[^/]+\/transcripts\/[A-Za-z0-9_-]+$/.test(String(tr.name || ''))) {
          var ent = [], pag = '';
          for (var p = 0; p < 8; p++) {
            var er = _meetApi_('get', '/' + tr.name + '/entries?pageSize=250' + (pag ? '&pageToken=' + encodeURIComponent(pag) : ''), null, profId);
            if (er.codigo !== 200 || !er.corpo) break;
            if (Array.isArray(er.corpo.transcriptEntries)) ent = ent.concat(er.corpo.transcriptEntries);
            pag = String(er.corpo.nextPageToken || '');
            if (!pag) break;
          }
          if (ent.length) {
            var nomes = {}, pr = _meetApi_('get', '/' + recName + '/participants?pageSize=250', null, profId);
            if (pr.codigo === 200 && pr.corpo && Array.isArray(pr.corpo.participants)) {
              pr.corpo.participants.forEach(function (pt) {
                if (!pt || !pt.name) return;
                nomes[pt.name] = (pt.signedinUser && pt.signedinUser.displayName) || (pt.anonymousUser && pt.anonymousUser.displayName) || (pt.phoneUser && pt.phoneUser.displayName) || 'Participante';
              });
            }
            var mdEnt = _meetEntriesParaMarkdown_(ent, nomes);
            if (mdEnt) return { ok: true, texto: mdEnt };
          }
        }
      }
    }
  }
  // 2. Fallback: anexos do evento no Google Calendar (ex.: Fazer anotacoes -> Presencial)
  if (sessao.gcal_evento && cfg && cfg.gcal_id && _calConectada_(profId, cfg)) {
    var evR = _calApi_('get', '/calendars/' + encodeURIComponent(cfg.gcal_id) + '/events/' + encodeURIComponent(sessao.gcal_evento) +
      '?fields=' + encodeURIComponent('attachments(fileId,fileUrl,mimeType,title)'), null, profId);
    var atts = (evR.codigo === 200 && evR.corpo && Array.isArray(evR.corpo.attachments)) ? evR.corpo.attachments : [];
    for (var a = 0; a < atts.length; a++) {
      var att = atts[a] || {};
      var fid = String(att.fileId || '').trim();
      if (!fid && att.fileUrl) { var mf = /\/d\/([A-Za-z0-9_-]+)/.exec(String(att.fileUrl)); fid = mf ? mf[1] : ''; }
      if (!fid || (att.mimeType && att.mimeType !== 'application/vnd.google-apps.document')) continue;
      var mdAtt = _meetExportarDocMarkdown_(fid, profId);
      if (mdAtt) return { ok: true, texto: mdAtt };
    }
  }
  return { ok: false };
}

/** 21.4.5 (1C.2): importa a transcricao / Smart Notes do Meet como .txt em Envios_Sessao/<sigla>. Roda fora da trava; grava dentro dela. */
function profBuscarMeetSessao(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), envio = String(d.id_envio || '').trim();
  if (!_ageIdValido_(envio) || !_ageIdValido_(d.sessao_id)) return { ok: false, erro: 'Parametros incompletos' };
  var sessao = _envioSessaoRealizada_(alvo.controle, sig, d.sessao_id);
  if (!sessao) return { ok: false, erro: 'A busca no Meet só pode ser feita em sessão com status Realizada.' };
  var idLinha = 'en-' + envio;
  var abaExist = _ageAba_(alvo.controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false);
  if (abaExist && _ageLer_(abaExist).some(function (x) { return x.id === idLinha; })) {
    return { ok: true, duplicado: true, envios: _enviosSessao_(alvo.controle, sig)[sessao.id] || [] };
  }
  var cfg = _ageConfig_(alvo.controle);
  var achou = _meetBuscarTextoConferencia_(alvo.profissionalId, cfg, sessao);
  if (!achou.ok || !achou.texto) {
    return { ok: false, codigo: 'sem_transcricao',
      erro: 'Ainda não há transcrição do Meet disponível para esta sessão. Após encerrar a chamada, o Google pode levar alguns minutos para gerar o documento.' };
  }
  var parsed = _meetParseMarkdown_(achou.texto, _profNomeCompleto_(alvo.profissionalId));
  var texto = parsed.texto || achou.texto;
  if (texto.length > IA_TEXTO_MAX) texto = texto.slice(0, IA_TEXTO_MAX);
  var nomeVisivel = 'Transcrição do Meet (' + _ageDataBR_(sessao.data) + ').txt';
  var nomeDrive = sig + '_' + sessao.data + '_transcricao_meet_' + envio.slice(-8) + '.txt';
  var arq;
  try {
    var pasta = _envioPasta_(alvo.profissionalId, sig);
    if (!pasta) return { ok: false, erro: 'Pasta do profissional não encontrada.' };
    arq = pasta.createFile(nomeDrive, texto, MimeType.PLAIN_TEXT);
  } catch (erroDrive) {
    console.error('profBuscarMeetSessao: ' + _envioLogSeguro_(erroDrive));
    return { ok: false, erro: 'Não foi possível guardar a transcrição no Drive agora. Tente de novo.' };
  }
  var bytesLen = Utilities.newBlob(texto, 'text/plain', nomeDrive).getBytes().length;
  var gravou = false;
  var linhaGravada = { id: idLinha, sigla: sig, sessao_id: sessao.id, tipo: 'txt', nome: nomeVisivel, mime: 'text/plain',
    tamanho: String(bytesLen), arquivo_id: arq.getId(), estado: 'texto', consentimento_de: '', enviado_em: _lemAgora_().carimbo, removido_em: '' };
  try {
    _comTrava_(function () {
      var aba = _ageAba_(alvo.controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
      _ageEsquecer_(aba);
      if (_ageLer_(aba).some(function (x) { return x.id === idLinha; })) return;
      _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, 0, linhaGravada);
      gravou = true;
    });
  } catch (erroTrava) {
    try { arq.setTrashed(true); } catch (e1) { /* sem impacto */ }
    if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
    return { ok: false, erro: MSG_OCUPADO };
  }
  if (!gravou) { try { arq.setTrashed(true); } catch (e2) { /* duplicado concorrente */ } }
  else if (parsed.diarizacao && parsed.diarizacao.turnos && parsed.diarizacao.turnos.length) {
    _iaPersistirTranscricaoDrive_(alvo.controle, alvo.profissionalId, sig, linhaGravada, parsed.diarizacao);
  }
  return { ok: true, importado: true, mensagem: 'Transcrição do Meet importada como texto da sessão.', envios: _enviosSessao_(alvo.controle, sig)[sessao.id] || [] };
}

/* ============================================================
   Pacote 21.4.3 (1C.1) — Rascunhos de Notas (Detalhado) e Evolucao CFP com IA
   Roda sempre FORA de _comTrava_ (UrlFetchApp ao Gemini); so devolve o rascunho
   para revisao na tela (salvar continua exclusivo dos botoes Salvar notas / Salvar).
   ============================================================ */

function _iaSha256_(texto) {
  var dig = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(texto === undefined || texto === null ? '' : texto), Utilities.Charset.UTF_8);
  return dig.map(function (b) { return ('0' + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join('');
}

function _iaCacheLer_(chave) {
  var bruto = _cacheLer_(chave);
  if (!bruto) return null;
  try { return JSON.parse(bruto); } catch (e) { return null; }
}

function _iaCacheGuardar_(chave, obj) {
  try {
    var txt = JSON.stringify(obj);
    if (txt.length < 90000) _cacheGuardar_(chave, txt, IA_CACHE_SEG);
  } catch (e) { /* cache cheio nao derruba geracao */ }
}

function _iaDetectarFonte_(texto) {
  var s = String(texto || '');
  return /\b\d{1,2}:\d{2}:\d{2}\b/.test(s) && /transcri[cç][aã]o/i.test(s) ? 'MEET_EXPORT_FULL' : 'SESSION_TEXT';
}

function _iaLerTextoSessao_(controle, sig, sessaoId, envioId) {
  var lista = _ageLer_(_ageAba_(controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false)).filter(function (x) {
    return _siglaChave_(x.sigla) === sig && !x.removido_em && x.sessao_id === sessaoId && (x.tipo === 'txt' || !!x.texto_id);
  });
  if (envioId) {
    var esp = String(envioId).trim();
    lista = lista.filter(function (x) { return x.id === esp; });
  }
  if (!lista.length) return { ok: false, codigo: 'sem_texto' };
  lista.sort(function (a, b) {
    var ea = String(a.enviado_em || ''), eb = String(b.enviado_em || '');
    return ea < eb ? 1 : (ea > eb ? -1 : ((b.__linha || 0) - (a.__linha || 0)));
  });
  var esc = lista[0], arqId = esc.texto_id || esc.arquivo_id;
  if (!arqId) return { ok: false, codigo: 'sem_texto' };
  try {
    var txt = String(DriveApp.getFileById(arqId).getBlob().getDataAsString('UTF-8') || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    if (!esc.texto_id && _meetEhImportacao_(esc)) {
      var rep = _meetParseMarkdown_(txt, '');
      if (rep && rep.texto) txt = rep.texto;
    }
    if (!txt) return { ok: false, codigo: 'sem_texto' };
    if (txt.length > IA_TEXTO_MAX) txt = txt.slice(0, IA_TEXTO_MAX);
    return { ok: true, envio_id: esc.id, texto: txt, fonte: _iaDetectarFonte_(txt) };
  } catch (erroLeitura) {
    console.error('_iaLerTextoSessao_: ' + _envioLogSeguro_(erroLeitura));
    return { ok: false, codigo: 'erro_leitura', erro: 'Não foi possível ler o texto da sessão no Drive agora.' };
  }
}

function _iaTextoParaNotasHtml_(md) {
  var bruto = String(md === undefined || md === null ? '' : md).replace(/\r\n?/g, '\n').trim();
  if (!bruto) return '';
  var inline = function (t) {
    return _escHtml_(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  };
  var linhas = bruto.split('\n'), saida = [], emLista = false;
  for (var i = 0; i < linhas.length; i++) {
    var ln = linhas[i].trim();
    if (!ln) {
      if (emLista) { saida.push('</ul>'); emLista = false; }
      continue;
    }
    var mItem = /^[-*•]\s+(.*)$/.exec(ln);
    if (mItem) {
      if (!emLista) { saida.push('<ul>'); emLista = true; }
      saida.push('<li>' + inline(mItem[1].trim()) + '</li>');
    } else {
      if (emLista) { saida.push('</ul>'); emLista = false; }
      saida.push('<p>' + inline(ln) + '</p>');
    }
  }
  if (emLista) saida.push('</ul>');
  return _notasHtml_(saida.join('')).slice(0, NOTAS_BLOCO_MAX);
}

function _iaHtmlParaTextoPlano_(html) {
  var s = String(html || '');
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|div|ul|ol|blockquote)>/gi, '\n').replace(/<li[^>]*>/gi, '- ');
  s = s.replace(/<[^>]*>/g, '');
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

function _iaLimparTextoPlano_(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/\r\n?/g, '\n')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .trim()
    .slice(0, EVO_MAX);
}

function _iaChaveApi_() {
  return String(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
}

function _iaMontarCorpoGemini_(instrucao, payloadUsuario, esquema) {
  return {
    systemInstruction: { parts: [{ text: String(instrucao || '') }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(payloadUsuario || {}) }] }],
    generationConfig: {
      thinkingConfig: { thinkingLevel: 'MINIMAL' },
      responseMimeType: 'application/json',
      responseJsonSchema: esquema
    }
  };
}

function _iaChamarGemini_(instrucao, payloadUsuario, esquema) {
  if (_TRAVA_ATIVA_) throw new Error('Chamada ao Gemini nao pode rodar dentro de _comTrava_');
  var chave = _iaChaveApi_();
  if (!chave) return { ok: false, codigo: 'sem_chave', erro: 'A geração com IA ainda não está configurada neste servidor.' };
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(IA_MODELO_PADRAO) + ':generateContent';
  var corpo = _iaMontarCorpoGemini_(instrucao, payloadUsuario, esquema);
  var res;
  try {
    res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json; charset=UTF-8',
      muteHttpExceptions: true,
      headers: { 'x-goog-api-key': chave },
      payload: JSON.stringify(corpo)
    });
  } catch (erroRede) {
    console.error('_iaChamarGemini_: ' + _envioLogSeguro_(erroRede));
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível conectar ao serviço de IA agora. Tente de novo.' };
  }
  var codigo = res.getResponseCode();
  if (codigo !== 200) {
    console.error('_iaChamarGemini_: HTTP ' + codigo);
    return {
      ok: false,
      codigo: codigo === 429 ? 'ocupado_ia' : 'falha_ia',
      erro: codigo === 429
        ? 'O serviço de IA está ocupado no momento. Aguarde alguns segundos e tente de novo.'
        : 'Não foi possível gerar o rascunho com IA agora. Tente de novo.'
    };
  }
  try {
    var env = JSON.parse(res.getContentText() || '{}');
    var parte = env && env.candidates && env.candidates[0] && env.candidates[0].content && env.candidates[0].content.parts && env.candidates[0].content.parts[0];
    var dados = JSON.parse(String(parte && parte.text || ''));
    if (!dados || typeof dados !== 'object') throw new Error('vazio');
    return { ok: true, dados: dados };
  } catch (erroParse) {
    console.error('_iaChamarGemini_: resposta invalida');
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível interpretar a resposta da IA agora. Tente de novo.' };
  }
}

function _iaEnviarBatchGemini_(alvoTipo, jobId, instrucao, payloadUsuario, esquema) {
  if (_TRAVA_ATIVA_) throw new Error('Chamada ao Gemini Batch nao pode rodar dentro de _comTrava_');
  var chave = _iaChaveApi_();
  if (!chave) return { ok: false, codigo: 'sem_chave', erro: 'A geração com IA ainda não está configurada neste servidor.' };
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(IA_MODELO_PADRAO) + ':batchGenerateContent';
  var corpo = {
    batch: {
      display_name: 'cogniativo-' + alvoTipo + '-' + String(jobId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24),
      input_config: {
        requests: {
          requests: [{
            request: _iaMontarCorpoGemini_(instrucao, payloadUsuario, esquema),
            metadata: { key: String(jobId || '') }
          }]
        }
      }
    }
  };
  var res;
  try {
    res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': chave }, payload: JSON.stringify(corpo)
    });
  } catch (erroRede) {
    console.error('_iaEnviarBatchGemini_: ' + _envioLogSeguro_(erroRede));
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível iniciar o processamento em segundo plano agora. Tente de novo.' };
  }
  var codigo = res.getResponseCode();
  if (codigo !== 200) {
    console.error('_iaEnviarBatchGemini_: HTTP ' + codigo);
    return { ok: false, codigo: codigo === 429 ? 'ocupado_ia' : 'falha_ia',
      erro: codigo === 429 ? 'O serviço de IA está ocupado no momento. Aguarde alguns segundos e tente de novo.' : 'Não foi possível iniciar o processamento em segundo plano agora. Tente de novo.' };
  }
  var env = {};
  try { env = JSON.parse(res.getContentText() || '{}'); } catch (e) { env = {}; }
  var batchName = String(env.name || '');
  if (!/^batches\/[A-Za-z0-9_-]+$/.test(batchName)) {
    console.error('_iaEnviarBatchGemini_: nome invalido');
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível iniciar o processamento em segundo plano agora. Tente de novo.' };
  }
  return { ok: true, batchName: batchName };
}

function _iaNotasFormatar_(blocosAlvo, dados) {
  var porChave = {};
  (Array.isArray(dados && dados.blocos) ? dados.blocos : []).forEach(function (it) {
    if (it && it.k && !porChave[String(it.k).trim()]) porChave[String(it.k).trim()] = String(it.texto || '');
  });
  return blocosAlvo.map(function (b) {
    return { k: b.k, t: b.t, h: _iaTextoParaNotasHtml_(porChave[b.k] || '') };
  });
}

function _iaEvoFormatar_(tipoSessao, dataBR, hora, mod, dados) {
  var formatarLista = function (arr) {
    if (!Array.isArray(arr)) return _iaLimparTextoPlano_(arr);
    return _iaLimparTextoPlano_(arr.map(function (x) {
      var t = String(x || '').replace(/^[-*•]\s*/, '').trim();
      return t ? '- ' + t : '';
    }).filter(Boolean).join('\n'));
  };
  return {
    tipo: tipoSessao,
    registro: _iaLimparTextoPlano_(dados && dados.registro) || ('Atendimento realizado em ' + dataBR + ' às ' + hora + ', na modalidade ' + mod + '.'),
    demanda: _iaLimparTextoPlano_(dados && dados.demanda),
    evolucao: _iaLimparTextoPlano_(dados && dados.evolucao),
    procedimentos: formatarLista(dados && dados.procedimentos),
    encaminhamentos: formatarLista(dados && dados.encaminhamentos)
  };
}

function _iaApagarFilesApi_(fileName) {
  var nome = String(fileName || '').trim();
  if (!/^files\/[A-Za-z0-9._-]+$/.test(nome)) return false;
  var chave = _iaChaveApi_();
  if (!chave) return false;
  try {
    var r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + nome, {
      method: 'delete', muteHttpExceptions: true, headers: { 'x-goog-api-key': chave }
    });
    var cod = r.getResponseCode();
    return cod === 200 || cod === 204 || cod === 404;
  } catch (e) {
    console.error('_iaApagarFilesApi_: ' + _envioLogSeguro_(e));
    return false;
  }
}

function _iaAguardarFilesApi_(fileObj, chave) {
  var cur = fileObj || {}, nome = String(cur.name || '').trim();
  for (var t = 0; t < 15 && cur && cur.state === 'PROCESSING' && /^files\/[A-Za-z0-9._-]+$/.test(nome); t++) {
    Utilities.sleep(1000);
    try {
      var g = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + nome, {
        method: 'get', muteHttpExceptions: true, headers: { 'x-goog-api-key': chave }
      });
      if (g.getResponseCode() === 200) {
        var j = JSON.parse(g.getContentText() || '{}');
        cur = j.file || j;
      }
    } catch (e) { /* segue tentativa */ }
  }
  return cur;
}

function _iaUploadDriveParaFilesApi_(arquivoId, mimeType, displayName, totalBytes) {
  var chave = _iaChaveApi_();
  if (!chave) return { ok: false, codigo: 'sem_chave', erro: 'A geração com IA ainda não está configurada neste servidor.' };
  var idArq = String(arquivoId || '').trim();
  if (!idArq) return { ok: false, erro: 'Áudio não encontrado no Drive.' };
  var total = parseInt(totalBytes, 10) || 0;
  var arqObj = null;
  if (!(total > 0)) {
    try { arqObj = DriveApp.getFileById(idArq); total = Number(arqObj.getSize() || 0); } catch (eSz) { total = 0; }
  }
  if (!(total > 0)) return { ok: false, erro: 'O áudio está vazio ou indisponível.' };
  var mime = String(mimeType || 'audio/webm').trim();
  var rotulo = String(displayName || 'sessao_audio').replace(/[\u0000-\u001f]/g, '').slice(0, 80);
  var startResp;
  try {
    startResp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/upload/v1beta/files', {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: {
        'x-goog-api-key': chave,
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(total),
        'X-Goog-Upload-Header-Content-Type': mime
      },
      payload: JSON.stringify({ file: { display_name: rotulo } })
    });
  } catch (erroStart) {
    console.error('_iaUploadDriveParaFilesApi_ start: ' + _envioLogSeguro_(erroStart));
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível preparar o envio do áudio para transcrição agora.' };
  }
  if (startResp.getResponseCode() !== 200) {
    console.error('_iaUploadDriveParaFilesApi_ start HTTP ' + startResp.getResponseCode());
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível iniciar o envio do áudio para transcrição agora.' };
  }
  var cabs = startResp.getHeaders() || {};
  var uploadUrl = cabs['x-goog-upload-url'] || cabs['X-Goog-Upload-URL'] || '';
  if (!uploadUrl) return { ok: false, codigo: 'falha_ia', erro: 'Resposta incompleta ao preparar envio do áudio.' };

  var tokDrive = _tokenDoScript_(), offset = 0, finalResp = null;
  while (offset < total) {
    var end = Math.min(offset + ENVIO_PARTE, total), isLast = end >= total, bytesChunk = null;
    try {
      var rDrive = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(idArq) + '?alt=media&supportsAllDrives=true', {
        method: 'get', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + tokDrive, Range: 'bytes=' + offset + '-' + (end - 1) }
      });
      var rcDrive = rDrive.getResponseCode();
      if (rcDrive === 200 || rcDrive === 206) bytesChunk = rDrive.getContent();
    } catch (erroRange) {
      console.error('_iaUploadDriveParaFilesApi_ drive: ' + _envioLogSeguro_(erroRange));
    }
    if (!bytesChunk || !bytesChunk.length) {
      return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível ler os dados do áudio no Google Drive.' };
    }
    var lenChunk = bytesChunk.length, endReal = Math.min(offset + lenChunk, total), ultimo = endReal >= total;
    var upResp;
    try {
      upResp = UrlFetchApp.fetch(uploadUrl, {
        method: 'post', contentType: 'application/octet-stream', muteHttpExceptions: true,
        headers: { 'X-Goog-Upload-Offset': String(offset), 'X-Goog-Upload-Command': ultimo ? 'upload, finalize' : 'upload' },
        payload: bytesChunk
      });
    } catch (erroUp) {
      console.error('_iaUploadDriveParaFilesApi_ upload: ' + _envioLogSeguro_(erroUp));
      return { ok: false, codigo: 'falha_ia', erro: 'Falha de conexão durante o envio do áudio para transcrição.' };
    }
    if (upResp.getResponseCode() !== 200) {
      console.error('_iaUploadDriveParaFilesApi_ upload HTTP ' + upResp.getResponseCode());
      return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível concluir o envio do áudio para transcrição.' };
    }
    finalResp = upResp;
    offset = endReal;
  }
  var info = {};
  try { info = JSON.parse((finalResp && finalResp.getContentText()) || '{}'); } catch (eInfo) { info = {}; }
  var f = _iaAguardarFilesApi_(info.file || info, chave);
  if (!f || !f.uri || !/^files\/[A-Za-z0-9._-]+$/.test(String(f.name || ''))) {
    return { ok: false, codigo: 'falha_ia', erro: 'O áudio enviado não ficou pronto para transcrição. Tente de novo.' };
  }
  if (f.state === 'FAILED') {
    _iaApagarFilesApi_(f.name);
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível decodificar este arquivo de áudio.' };
  }
  return { ok: true, name: String(f.name), uri: String(f.uri), mimeType: String(f.mimeType || mime) };
}

function _iaSchemaTranscricaoAudio_() {
  return {
    type: 'object',
    required: ['estatisticas', 'turnos'],
    properties: {
      estatisticas: {
        type: 'object',
        required: ['profissional_pct', 'paciente_pct', 'silencio_pct'],
        properties: {
          profissional_pct: { type: 'integer' },
          paciente_pct: { type: 'integer' },
          silencio_pct: { type: 'integer' }
        }
      },
      turnos: {
        type: 'array',
        items: {
          type: 'object',
          required: ['ts', 'falante', 'texto'],
          properties: {
            ts: { type: 'string' },
            falante: { type: 'string', enum: ['Profissional', 'Paciente'] },
            texto: { type: 'string' }
          }
        }
      }
    }
  };
}

function _iaInstrucaoTranscricaoAudio_(origemCaptura) {
  return [
    'Você é o transcritor clínico do sistema COGNIATIVO.',
    'Transcreva integralmente o áudio da sessão de psicoterapia em português do Brasil em turnos cronológicos diarizados.',
    'Regras estritas:',
    '1. Identifique cada fala exclusivamente como "Profissional" ou "Paciente" considerando o conteúdo clínico, perguntas terapêuticas e relatos pessoais' + (origemCaptura === 'presencial' || origemCaptura === 'ditado' ? ' (áudio de microfone único: separe terapeuta e paciente pelo contexto das falas).' : '.'),
    '2. Preserve todas as falas integralmente na ordem do áudio, com timestamp "HH:MM:SS" no início de cada turno; PROIBIDO resumir ou cortar falas com reticências ("...").',
    '3. Calcule "estatisticas": percentuais inteiros (0 a 100) somando 100 para profissional_pct, paciente_pct e silencio_pct.',
    '4. Nunca invente nomes reais ou conteúdo que não esteja no áudio.'
  ].join('\n');
}

function _iaNormalizarDiarizacao_(bruto) {
  var d = bruto && typeof bruto === 'object' ? bruto : {};
  var ehMeet = d.origem === 'meet';
  var rawTurnos = Array.isArray(d.turnos) ? d.turnos : [];
  var turnos = [];
  rawTurnos.forEach(function (t) {
    if (!t || typeof t !== 'object') return;
    var txt = String(t.texto === undefined || t.texto === null ? '' : t.texto).replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim().slice(0, 8000);
    if (ehMeet) txt = _meetLimparInterjeicao_(_meetDesescaparMd_(txt));
    if (!txt) return;
    var falRaw = String(t.falante || '').trim().toLowerCase();
    var fal = (falRaw === 'profissional' || falRaw === 'terapeuta') ? 'Profissional' : 'Paciente';
    var mTs = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(t.ts || t.inicio || '').trim());
    var ts = mTs ? (mTs[3] ? ('0' + mTs[1]).slice(-2) + ':' + mTs[2] + ':' + mTs[3] : '00:' + ('0' + mTs[1]).slice(-2) + ':' + mTs[2]) : '00:00:00';
    turnos.push({ ts: ts, falante: fal, texto: txt });
  });
  var est = d.estatisticas && typeof d.estatisticas === 'object' ? d.estatisticas : {};
  var prof = Math.max(0, Math.min(100, Math.round(Number(est.profissional_pct) || 0)));
  var pac = Math.max(0, Math.min(100, Math.round(Number(est.paciente_pct) || 0)));
  var sil = ehMeet ? 0 : Math.max(0, Math.min(100, Math.round(Number(est.silencio_pct) || 0)));
  var soma = prof + pac + sil;
  if ((soma <= 0 || d.recalcular_estatisticas === true || ehMeet) && turnos.length) {
    var cProf = 0, cPac = 0;
    turnos.forEach(function (x) { if (x.falante === 'Profissional') cProf += x.texto.length; else cPac += x.texto.length; });
    var totLen = cProf + cPac || 1;
    var baseFala = (!ehMeet && soma > 0) ? Math.max(20, 100 - Math.min(80, sil)) : 100;
    sil = (!ehMeet && soma > 0) ? (100 - baseFala) : 0;
    prof = Math.round(cProf * baseFala / totLen);
    pac = baseFala - prof;
  } else if (soma > 0 && soma !== 100) {
    prof = Math.round(prof * 100 / soma);
    pac = Math.round(pac * 100 / soma);
    sil = ehMeet ? 0 : Math.max(0, 100 - prof - pac);
  }
  var out = { estatisticas: { profissional_pct: prof, paciente_pct: pac, silencio_pct: sil }, turnos: turnos };
  if (ehMeet) out.origem = 'meet';
  if (d.resumo_meet && typeof d.resumo_meet === 'object') {
    var nr = String(d.resumo_meet.notas_rapidas || '').trim().slice(0, 30000);
    var nc = String(d.resumo_meet.notas_completas || '').trim().slice(0, 60000);
    if (nr || nc) out.resumo_meet = { notas_rapidas: nr, notas_completas: nc };
  }
  return out;
}

function _iaSerializarTranscricaoTxt_(diar) {
  var d = _iaNormalizarDiarizacao_(diar);
  var cab = 'Transcrição da sessão · Paciente ' + d.estatisticas.paciente_pct + '% · Profissional ' + d.estatisticas.profissional_pct + '% · Silêncio ' + (d.origem === 'meet' ? '—' : d.estatisticas.silencio_pct + '%');
  var linhas = d.turnos.map(function (t) { return '[' + t.ts + '] ' + t.falante + ': ' + t.texto; });
  return [cab, ''].concat(linhas).join('\n').slice(0, IA_TEXTO_MAX);
}

function _iaMontarCorpoAudioGemini_(instrucao, fileUri, mimeType, esquema) {
  return {
    systemInstruction: { parts: [{ text: String(instrucao || '') }] },
    contents: [{
      role: 'user',
      parts: [
        { text: 'Transcreva integralmente o áudio clínico em turnos diarizados conforme o esquema JSON.' },
        { file_data: { mime_type: String(mimeType || 'audio/webm'), file_uri: String(fileUri || '') } }
      ]
    }],
    generationConfig: {
      thinkingConfig: { thinkingLevel: 'MINIMAL' },
      responseMimeType: 'application/json',
      responseJsonSchema: esquema
    }
  };
}

function _iaChamarGeminiAudio_(instrucao, fileUri, mimeType, esquema) {
  if (_TRAVA_ATIVA_) throw new Error('Chamada ao Gemini audio nao pode rodar dentro de _comTrava_');
  var chave = _iaChaveApi_();
  if (!chave) return { ok: false, codigo: 'sem_chave', erro: 'A geração com IA ainda não está configurada neste servidor.' };
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(IA_MODELO_PADRAO) + ':generateContent';
  var corpo = _iaMontarCorpoAudioGemini_(instrucao, fileUri, mimeType, esquema);
  var res;
  try {
    res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': chave }, payload: JSON.stringify(corpo)
    });
  } catch (erroRede) {
    console.error('_iaChamarGeminiAudio_: ' + _envioLogSeguro_(erroRede));
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível conectar ao serviço de transcrição agora. Tente de novo.' };
  }
  var codigo = res.getResponseCode();
  if (codigo !== 200) {
    console.error('_iaChamarGeminiAudio_: HTTP ' + codigo);
    return {
      ok: false, codigo: codigo === 429 ? 'ocupado_ia' : 'falha_ia',
      erro: codigo === 429 ? 'O serviço de IA está ocupado no momento. Aguarde alguns segundos e tente de novo.' : 'Não foi possível transcrever o áudio agora. Tente de novo.'
    };
  }
  try {
    var env = JSON.parse(res.getContentText() || '{}');
    var parte = env && env.candidates && env.candidates[0] && env.candidates[0].content && env.candidates[0].content.parts && env.candidates[0].content.parts[0];
    var dados = JSON.parse(String((parte && parte.text) || ''));
    if (!dados || typeof dados !== 'object') throw new Error('vazio');
    return { ok: true, dados: dados };
  } catch (erroParse) {
    console.error('_iaChamarGeminiAudio_: resposta invalida');
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível interpretar a transcrição gerada agora. Tente de novo.' };
  }
}

function _iaEnviarBatchAudioGemini_(jobId, instrucao, fileUri, mimeType, esquema) {
  if (_TRAVA_ATIVA_) throw new Error('Chamada ao Gemini Batch audio nao pode rodar dentro de _comTrava_');
  var chave = _iaChaveApi_();
  if (!chave) return { ok: false, codigo: 'sem_chave', erro: 'A geração com IA ainda não está configurada neste servidor.' };
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(IA_MODELO_PADRAO) + ':batchGenerateContent';
  var corpo = {
    batch: {
      display_name: 'cogniativo-audio-' + String(jobId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24),
      input_config: {
        requests: {
          requests: [{
            request: _iaMontarCorpoAudioGemini_(instrucao, fileUri, mimeType, esquema),
            metadata: { key: String(jobId || '') }
          }]
        }
      }
    }
  };
  var res;
  try {
    res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': chave }, payload: JSON.stringify(corpo)
    });
  } catch (erroRede) {
    console.error('_iaEnviarBatchAudioGemini_: ' + _envioLogSeguro_(erroRede));
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível iniciar a transcrição em segundo plano agora. Tente de novo.' };
  }
  var codigo = res.getResponseCode();
  if (codigo !== 200) {
    console.error('_iaEnviarBatchAudioGemini_: HTTP ' + codigo);
    return { ok: false, codigo: codigo === 429 ? 'ocupado_ia' : 'falha_ia',
      erro: codigo === 429 ? 'O serviço de IA está ocupado no momento. Aguarde alguns segundos e tente de novo.' : 'Não foi possível iniciar a transcrição em segundo plano agora. Tente de novo.' };
  }
  var env = {};
  try { env = JSON.parse(res.getContentText() || '{}'); } catch (e) { env = {}; }
  var batchName = String(env.name || '');
  if (!/^batches\/[A-Za-z0-9_-]+$/.test(batchName)) {
    console.error('_iaEnviarBatchAudioGemini_: nome invalido');
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível iniciar a transcrição em segundo plano agora. Tente de novo.' };
  }
  return { ok: true, batchName: batchName };
}

function _iaHorasDesde_(carimbo, agoraCarimbo) {
  var p = function (s) {
    var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || '').trim());
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
  };
  var a = p(carimbo), b = p(agoraCarimbo);
  if (a === null || b === null) return 0;
  return (b - a) / 3600000;
}

function _iaPersistirTranscricaoDrive_(controle, profId, sig, envioRow, dadosBrutos) {
  var diar = _iaNormalizarDiarizacao_(dadosBrutos);
  if (!diar.turnos.length) return { ok: false, codigo: 'falha_ia', erro: 'A transcrição retornou vazia para este áudio.' };
  var texto = _iaSerializarTranscricaoTxt_(diar);
  var pasta = _envioPasta_(profId, sig);
  if (!pasta) return { ok: false, erro: 'Pasta do profissional não encontrada.' };
  var origName = String((envioRow && envioRow.nome) || 'sessao.webm');
  var baseNome = sig + '_' + String((envioRow && envioRow.enviado_em) || '').slice(0, 10) + '_' + origName.replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/[^A-Za-z0-9._-]/g, '_').slice(-60);
  var arqTxt = null, arqJson = null;
  try {
    arqTxt = pasta.createFile(baseNome + '_texto.txt', texto, MimeType.PLAIN_TEXT);
    arqJson = pasta.createFile(baseNome + '_diarizacao.json', JSON.stringify(diar), MimeType.PLAIN_TEXT);
  } catch (eArq) {
    if (arqTxt) { try { arqTxt.setTrashed(true); } catch (eT) {} }
    console.error('_iaPersistirTranscricaoDrive_: ' + _envioLogSeguro_(eArq));
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível guardar os arquivos da transcrição no Drive agora.' };
  }
  var agoraCarimbo = _lemAgora_().carimbo;
  var antTxtId = envioRow && envioRow.texto_id ? String(envioRow.texto_id) : '';
  var antDiarId = envioRow && envioRow.diarizacao_id ? String(envioRow.diarizacao_id) : '';
  var gravado = false;
  try {
    _comTrava_(function () {
      var aba = _ageAba_(controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
      _ageEsquecer_(aba);
      var x = _ageLer_(aba).filter(function (y) { return y.id === envioRow.id; })[0];
      if (!x || x.removido_em) return;
      _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, x.__linha, {
        estado: 'texto', texto_id: arqTxt.getId(), diarizacao_id: arqJson.getId(),
        transcrito_em: x.transcrito_em || agoraCarimbo
      });
      gravado = true;
    });
  } catch (erroTrava) {
    try { arqTxt.setTrashed(true); } catch (e1) {}
    try { arqJson.setTrashed(true); } catch (e2) {}
    if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
    return { ok: false, erro: MSG_OCUPADO };
  }
  if (!gravado) {
    try { arqTxt.setTrashed(true); } catch (e3) {}
    try { arqJson.setTrashed(true); } catch (e4) {}
    return { ok: false, erro: 'Este envio foi removido durante a transcrição.' };
  }
  if (antTxtId && antTxtId !== arqTxt.getId()) { try { DriveApp.getFileById(antTxtId).setTrashed(true); } catch (e5) {} }
  if (antDiarId && antDiarId !== arqJson.getId()) { try { DriveApp.getFileById(antDiarId).setTrashed(true); } catch (e6) {} }
  return { ok: true, diarizacao: diar, texto: texto };
}

function _iaFilaDoPaciente_(controle, sig) {
  var aba = _ageAba_(controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
  if (!aba) return {};
  var mapa = {};
  _ageLer_(aba).forEach(function (x) {
    if (_siglaChave_(x.sigla) !== sig || !x.sessao_id || (x.estado !== 'processando' && x.estado !== 'pronto')) return;
    if (!mapa[x.sessao_id]) mapa[x.sessao_id] = {};
    var alvo = x.alvo === 'evo' ? 'evo' : (x.alvo === 'transcricao' ? 'transcricao' : (x.alvo === 'gas_analise' ? 'gas_analise' : 'notas'));
    mapa[x.sessao_id][alvo] = { job_id: x.id, estado: x.estado, modelo: x.modelo || '', envio_id: x.envio_id || '', criado_em: x.criado_em || '' };
  });
  return mapa;
}

function _iaRegistrarJobBatch_(controle, linha, substituirSessaoAlvo) {
  _comTrava_(function () {
    var aba = _ageAba_(controle, ABA_FILA_IA, COLUNAS_FILA_IA, true);
    _ageEsquecer_(aba);
    if (substituirSessaoAlvo) {
      _ageLer_(aba).forEach(function (x) {
        if (_siglaChave_(x.sigla) === linha.sigla && x.sessao_id === linha.sessao_id && x.alvo === linha.alvo && (x.estado === 'processando' || x.estado === 'pronto')) {
          _ageGravar_(aba, COLUNAS_FILA_IA, x.__linha, { estado: 'substituido' });
        }
      });
    }
    if (_ageLer_(aba).some(function (x) { return x.id === linha.id; })) return;
    _ageGravar_(aba, COLUNAS_FILA_IA, 0, linha);
  });
}

function _iaLerJsonBatch_(arquivoId) {
  try {
    var txt = DriveApp.getFileById(String(arquivoId || '').trim()).getBlob().getDataAsString('UTF-8');
    var obj = JSON.parse(String(txt || '{}'));
    return (obj && typeof obj === 'object') ? obj : null;
  } catch (e) {
    console.error('_iaLerJsonBatch_: ' + _envioLogSeguro_(e));
    return null;
  }
}

function _iaConsultarUmBatch_(controle, profId, jobRow, consumir) {
  if (!jobRow) return { ok: false, codigo: 'nao_encontrado', erro: 'Rascunho em segundo plano não encontrado.' };
  var sig = _siglaChave_(jobRow.sigla), alvo = jobRow.alvo === 'evo' ? 'evo' : (jobRow.alvo === 'transcricao' ? 'transcricao' : (jobRow.alvo === 'gas_analise' ? 'gas_analise' : 'notas'));
  var abaFila = _ageAba_(controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
  var colId = abaFila ? _garantirColunas_(abaFila, COLUNAS_FILA_IA).indexOf('id') + 1 : 0;
  var gravarJob = function (campos) {
    if (!abaFila || !colId) return;
    _comTravaSeDer_(function () {
      if (String(abaFila.getRange(jobRow.__linha, colId).getDisplayValues()[0][0]).trim() === jobRow.id) {
        _ageGravar_(abaFila, COLUNAS_FILA_IA, jobRow.__linha, campos);
      }
    });
  };
  var reverterEnvioBatch = function () {
    if (alvo !== 'transcricao' || !jobRow.envio_id) return;
    _comTravaSeDer_(function () {
      var abaEnv = _ageAba_(controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false);
      if (!abaEnv) return;
      _ageEsquecer_(abaEnv);
      var rowEnv = _ageLer_(abaEnv).filter(function (x) { return x.id === jobRow.envio_id && !x.removido_em; })[0];
      if (rowEnv && rowEnv.estado === 'transcrevendo_batch') {
        _ageGravar_(abaEnv, COLUNAS_ENVIOS_SESSAO, rowEnv.__linha, { estado: rowEnv.texto_id ? 'texto' : 'aguardando_transcricao' });
      }
    });
  };
  if ((jobRow.estado === 'pronto' || jobRow.estado === 'entregue') && jobRow.arquivo_id) {
    var salvo = _iaLerJsonBatch_(jobRow.arquivo_id);
    if (!salvo) return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível ler o resultado do processamento em segundo plano.' };
    if (consumir && jobRow.estado === 'pronto') gravarJob({ estado: 'entregue' });
    if (alvo === 'transcricao') {
      return { ok: true, estado: 'pronto', job_id: jobRow.id, envio_id: jobRow.envio_id || '', diarizacao: salvo.diarizacao, texto: salvo.texto || '',
        envios: _enviosSessao_(controle, sig)[jobRow.sessao_id] || [] };
    }
    if (alvo === 'gas_analise') {
      return { ok: true, estado: 'pronto', job_id: jobRow.id, plano_id: jobRow.sessao_id, analise: salvo.analise,
        planos_gas: _gasDoPaciente_(controle, sig, _lemAgora_().data) };
    }
    return alvo === 'evo'
      ? { ok: true, estado: 'pronto', job_id: jobRow.id, campos: salvo.campos, requer_revisao: true }
      : { ok: true, estado: 'pronto', job_id: jobRow.id, modelo: salvo.modelo || jobRow.modelo, detalhe: 'DETALHADO', blocos: salvo.blocos };
  }
  if (jobRow.estado === 'falhou') {
    return { ok: false, codigo: 'falha_ia', erro: jobRow.erro || 'Não foi possível concluir o rascunho em segundo plano. Tente de novo.' };
  }
  if (_TRAVA_ATIVA_) throw new Error('Consulta ao Gemini Batch nao pode rodar dentro de _comTrava_');
  var chave = _iaChaveApi_();
  if (!chave) return { ok: false, codigo: 'sem_chave', erro: 'A geração com IA ainda não está configurada neste servidor.' };
  if (!/^batches\/[A-Za-z0-9_-]+$/.test(String(jobRow.batch_name || ''))) {
    return { ok: false, codigo: 'falha_ia', erro: 'Identificador do processamento em segundo plano inválido.' };
  }
  var res;
  try {
    res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + jobRow.batch_name, {
      method: 'get', muteHttpExceptions: true, headers: { 'x-goog-api-key': chave }
    });
  } catch (erroRede) {
    console.error('_iaConsultarUmBatch_: ' + _envioLogSeguro_(erroRede));
    return { ok: true, estado: 'processando', job_id: jobRow.id };
  }
  var cod = res.getResponseCode();
  if (cod !== 200) {
    if (cod === 404) {
      if (jobRow.gemini_file_name) _iaApagarFilesApi_(jobRow.gemini_file_name);
      reverterEnvioBatch();
      gravarJob({ estado: 'falhou', erro: 'Processamento não encontrado no Google.' });
      return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível concluir o rascunho em segundo plano. Tente de novo.' };
    }
    return { ok: true, estado: 'processando', job_id: jobRow.id };
  }
  var j = {};
  try { j = JSON.parse(res.getContentText() || '{}'); } catch (eP) { return { ok: true, estado: 'processando', job_id: jobRow.id }; }
  var state = String((j.metadata && j.metadata.state) || j.state || '');
  var falhou = state === 'JOB_STATE_FAILED' || state === 'BATCH_STATE_FAILED' || state === 'JOB_STATE_CANCELLED' || state === 'BATCH_STATE_CANCELLED' || !!j.error;
  var concluiu = falhou || j.done === true || state === 'JOB_STATE_SUCCEEDED' || state === 'BATCH_STATE_SUCCEEDED';
  if (!concluiu) {
    if (alvo === 'transcricao' && jobRow.envio_id && _iaHorasDesde_(jobRow.criado_em, _lemAgora_().carimbo) >= IA_BATCH_REENVIO_HORAS) {
      var envRe = _envioDoPaciente_(controle, sig, jobRow.envio_id);
      if (envRe && !envRe.linha.audio_expurgado_em && envRe.linha.arquivo_id) {
        try { UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + jobRow.batch_name + ':cancel', { method: 'post', muteHttpExceptions: true, headers: { 'x-goog-api-key': chave } }); } catch (eC) {}
        try { UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + jobRow.batch_name, { method: 'delete', muteHttpExceptions: true, headers: { 'x-goog-api-key': chave } }); } catch (eD0) {}
        if (jobRow.gemini_file_name) _iaApagarFilesApi_(jobRow.gemini_file_name);
        var upRe = _iaUploadDriveParaFilesApi_(envRe.linha.arquivo_id, envRe.linha.mime, envRe.linha.nome, envRe.linha.tamanho);
        if (upRe.ok) {
          var subRe = _iaEnviarBatchAudioGemini_(jobRow.id, _iaInstrucaoTranscricaoAudio_(jobRow.modelo || ''), upRe.uri, upRe.mimeType, _iaSchemaTranscricaoAudio_());
          if (subRe.ok) {
            gravarJob({ batch_name: subRe.batchName, gemini_file_name: upRe.name, criado_em: _lemAgora_().carimbo, erro: '' });
            return { ok: true, estado: 'processando', job_id: jobRow.id, reenviado: true };
          }
          _iaApagarFilesApi_(upRe.name);
        }
      }
    }
    return { ok: true, estado: 'processando', job_id: jobRow.id };
  }
  var apagarRemoto = function () {
    if (jobRow.gemini_file_name) _iaApagarFilesApi_(jobRow.gemini_file_name);
    try { UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/' + jobRow.batch_name, { method: 'delete', muteHttpExceptions: true, headers: { 'x-goog-api-key': chave } }); } catch (eD) { /* melhor esforco */ }
  };
  if (falhou) {
    reverterEnvioBatch();
    gravarJob({ estado: 'falhou', erro: 'Falha no processamento em segundo plano.', concluido_em: _lemAgora_().carimbo });
    apagarRemoto();
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível concluir o rascunho em segundo plano. Tente de novo.' };
  }
  var listaResp = (j.response && (j.response.inlinedResponses || j.response.inlineResponses)) || [];
  var item0 = (Array.isArray(listaResp) && listaResp[0]) || null;
  var genResp = item0 && (item0.response || item0);
  var parte = genResp && genResp.candidates && genResp.candidates[0] && genResp.candidates[0].content && genResp.candidates[0].content.parts && genResp.candidates[0].content.parts[0];
  var dadosJson = null;
  try { dadosJson = JSON.parse(String((parte && parte.text) || '')); } catch (eJson) { dadosJson = null; }
  if (!dadosJson || typeof dadosJson !== 'object') {
    reverterEnvioBatch();
    gravarJob({ estado: 'falhou', erro: 'Resposta inválida da IA.', concluido_em: _lemAgora_().carimbo });
    apagarRemoto();
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível interpretar a resposta da IA agora. Tente de novo.' };
  }
  var pacote;
  if (alvo === 'transcricao') {
    var envAlvo = _envioDoPaciente_(controle, sig, jobRow.envio_id);
    if (!envAlvo) {
      gravarJob({ estado: 'falhou', erro: 'Áudio removido antes da conclusão.', concluido_em: _lemAgora_().carimbo });
      apagarRemoto();
      return { ok: false, codigo: 'falha_ia', erro: 'O áudio original não está mais disponível na sessão.' };
    }
    var pers = _iaPersistirTranscricaoDrive_(controle, profId, sig, envAlvo.linha, dadosJson);
    if (!pers.ok) {
      reverterEnvioBatch();
      gravarJob({ estado: 'falhou', erro: pers.erro || 'Erro ao salvar transcrição.', concluido_em: _lemAgora_().carimbo });
      apagarRemoto();
      return pers;
    }
    pacote = { diarizacao: pers.diarizacao, texto: pers.texto };
  } else if (alvo === 'evo') {
    var ses = _envioSessaoRealizada_(controle, sig, jobRow.sessao_id) || { data: '', hora_inicio: '', modalidade: 'presencial' };
    var dataBR = ses.data ? _ageDataBR_(ses.data) : '', hora = _lemHora_(ses.hora_inicio) || '', mod = ses.modalidade === 'online' ? 'on-line' : 'presencial';
    pacote = { campos: _iaEvoFormatar_(jobRow.tipo_sessao || 'Acompanhamento', dataBR, hora, mod, dadosJson) };
  } else if (alvo === 'gas_analise') {
    var persGas = _gasPersistirAnaliseBatch_(controle, sig, jobRow.sessao_id, jobRow.envio_id || '', dadosJson);
    if (!persGas.ok) {
      gravarJob({ estado: 'falhou', erro: persGas.erro || 'Erro ao salvar análise longitudinal.', concluido_em: _lemAgora_().carimbo });
      apagarRemoto();
      return persGas;
    }
    pacote = { analise: persGas.analise };
  } else {
    var blocosAlvo = [];
    try { blocosAlvo = JSON.parse(jobRow.blocos_json || '[]'); } catch (eBl) { blocosAlvo = []; }
    pacote = { modelo: jobRow.modelo || 'TCC', blocos: _iaNotasFormatar_(blocosAlvo, dadosJson) };
  }
  var arqId = '';
  try {
    var pasta = _envioPasta_(profId, sig);
    if (pasta) {
      var arq = pasta.createFile(sig + '_' + jobRow.sessao_id + '_batch_' + alvo + '_' + jobRow.id.slice(-8) + '.json', JSON.stringify(pacote), MimeType.PLAIN_TEXT);
      arqId = arq.getId();
    }
  } catch (eArq) { console.error('_iaConsultarUmBatch_: ' + _envioLogSeguro_(eArq)); }
  if (!arqId) {
    if (alvo === 'transcricao') reverterEnvioBatch();
    return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível guardar o rascunho processado agora.' };
  }
  gravarJob({ estado: consumir ? 'entregue' : 'pronto', arquivo_id: arqId, erro: '', concluido_em: _lemAgora_().carimbo });
  _iaCacheGuardar_('ia:env:' + profId + ':' + alvo + ':' + String(jobRow.id).replace(/^ia-/, ''), pacote);
  if (jobRow.input_hash) _iaCacheGuardar_('ia:hash:' + profId + ':' + jobRow.input_hash, pacote);
  apagarRemoto();
  if (alvo === 'transcricao') {
    return { ok: true, estado: 'pronto', job_id: jobRow.id, envio_id: jobRow.envio_id || '', diarizacao: pacote.diarizacao, texto: pacote.texto,
      envios: _enviosSessao_(controle, sig)[jobRow.sessao_id] || [] };
  }
  if (alvo === 'gas_analise') {
    return { ok: true, estado: 'pronto', job_id: jobRow.id, plano_id: jobRow.sessao_id, analise: pacote.analise,
      planos_gas: _gasDoPaciente_(controle, sig, _lemAgora_().data) };
  }
  return alvo === 'evo'
    ? { ok: true, estado: 'pronto', job_id: jobRow.id, campos: pacote.campos, requer_revisao: true }
    : { ok: true, estado: 'pronto', job_id: jobRow.id, modelo: pacote.modelo, detalhe: 'DETALHADO', blocos: pacote.blocos };
}

function profConsultarBatchIA(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.sessao_id)) return { ok: false, erro: 'Parametros incompletos' };
  var aba = _ageAba_(alvo.controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
  if (!aba) return { ok: false, codigo: 'nao_encontrado', erro: 'Nenhum rascunho em segundo plano para esta sessão.' };
  var alvoTipo = d.alvo === 'evo' ? 'evo' : (d.alvo === 'transcricao' ? 'transcricao' : (d.alvo === 'gas_analise' ? 'gas_analise' : 'notas'));
  var linhas = _ageLer_(aba).filter(function (x) { return _siglaChave_(x.sigla) === sig && x.sessao_id === String(d.sessao_id).trim(); });
  var jobRow = d.job_id
    ? linhas.filter(function (x) { return x.id === String(d.job_id).trim(); })[0]
    : linhas.filter(function (x) { return x.alvo === alvoTipo && x.estado !== 'substituido'; }).slice(-1)[0];
  return _iaConsultarUmBatch_(alvo.controle, alvo.profissionalId, jobRow, d.consumir === true);
}

/** 21.4.7 (1C.3): transcreve audio em turnos diarizados via Files API 8 MiB + gemini-3.5-flash-lite (Agora ou Batch -50%). */
function profTranscreverAudioIA(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.id_envio) || !_ageIdValido_(d.envio_id)) return { ok: false, erro: 'Parametros incompletos' };
  var e = _envioDoPaciente_(alvo.controle, sig, d.envio_id);
  if (!e || e.linha.tipo !== 'audio') return { ok: false, erro: 'Áudio não encontrado.' };
  if (e.linha.audio_expurgado_em) return { ok: false, erro: 'O áudio original já foi descartado após a confirmação da transcrição.' };
  var cons = _consentimentoSim_(alvo.controle, sig);
  if (!cons && !e.linha.consentimento_de) return { ok: false, codigo: 'sem_consentimento', erro: 'A transcrição de áudio exige o consentimento de gravação do paciente.' };

  var sessaoId = e.linha.sessao_id;
  if (e.linha.texto_id && d.forcar !== true) {
    var lido = profLerEnvio(s, siglaPaciente, e.linha.id, 'texto');
    if (lido && lido.ok) {
      return { ok: true, reaproveitado: true, envio_id: e.linha.id, diarizacao: lido.diarizacao || null, texto: lido.texto,
        envios: _enviosSessao_(alvo.controle, sig)[sessaoId] || [] };
    }
  }
  var lockKey = 'ia:aud:run:' + alvo.profissionalId + ':' + e.linha.id;
  if (_cacheLer_(lockKey)) return { ok: false, codigo: 'em_andamento', erro: 'A transcrição deste áudio já está em andamento. Aguarde alguns instantes.' };

  var origem = String(d.origem || '').trim();
  var instrucao = _iaInstrucaoTranscricaoAudio_(origem);
  var esquema = _iaSchemaTranscricaoAudio_();
  var modo = d.modo === 'segundo_plano' ? 'segundo_plano' : 'agora';
  var jobId = 'ia-' + String(d.id_envio).trim();

  if (modo === 'segundo_plano') {
    var abaFila = _ageAba_(alvo.controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
    if (abaFila) {
      var filas = _ageLer_(abaFila);
      var dup = filas.filter(function (x) { return x.id === jobId; })[0];
      if (dup) {
        return dup.estado === 'processando'
          ? { ok: true, estado: 'processando', job_id: dup.id, envio_id: e.linha.id }
          : _iaConsultarUmBatch_(alvo.controle, alvo.profissionalId, dup, false);
      }
      if (d.forcar !== true) {
        var ativo = filas.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.sessao_id === sessaoId && x.alvo === 'transcricao' && x.envio_id === e.linha.id && x.estado === 'processando'; })[0];
        if (ativo) return { ok: true, estado: 'processando', job_id: ativo.id, envio_id: e.linha.id };
      }
    }
  }

  _cacheGuardar_(lockKey, '1', 300);
  var fileUp = null;
  try {
    fileUp = _iaUploadDriveParaFilesApi_(e.linha.arquivo_id, e.linha.mime, e.linha.nome, e.linha.tamanho);
    if (!fileUp.ok) return fileUp;

    if (modo === 'segundo_plano') {
      var sub = _iaEnviarBatchAudioGemini_(jobId, instrucao, fileUp.uri, fileUp.mimeType, esquema);
      if (!sub.ok) {
        _iaApagarFilesApi_(fileUp.name);
        return sub;
      }
      try {
        _iaRegistrarJobBatch_(alvo.controle, {
          id: jobId, sigla: sig, sessao_id: sessaoId, alvo: 'transcricao', modelo: origem,
          blocos_json: '', tipo_sessao: '', input_hash: _iaSha256_(e.linha.id + '|' + e.linha.arquivo_id),
          batch_name: sub.batchName, estado: 'processando', arquivo_id: '', erro: '',
          criado_em: _lemAgora_().carimbo, concluido_em: '', envio_id: e.linha.id, gemini_file_name: fileUp.name
        }, true);
        _comTrava_(function () {
          var abaE = _ageAba_(alvo.controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, true);
          _ageEsquecer_(abaE);
          var rowE = _ageLer_(abaE).filter(function (y) { return y.id === e.linha.id && !y.removido_em; })[0];
          if (rowE && !rowE.texto_id) _ageGravar_(abaE, COLUNAS_ENVIOS_SESSAO, rowE.__linha, { estado: 'transcrevendo_batch' });
        });
      } catch (erroTravaB) {
        _iaApagarFilesApi_(fileUp.name);
        if (!erroTravaB || erroTravaB.message !== ERRO_TRAVA) throw erroTravaB;
        return { ok: false, erro: MSG_OCUPADO };
      }
      return { ok: true, modo: 'segundo_plano', estado: 'processando', job_id: jobId, envio_id: e.linha.id,
        envios: _enviosSessao_(alvo.controle, sig)[sessaoId] || [] };
    }

    var resp = _iaChamarGeminiAudio_(instrucao, fileUp.uri, fileUp.mimeType, esquema);
    if (!resp.ok) return resp;
    var pers = _iaPersistirTranscricaoDrive_(alvo.controle, alvo.profissionalId, sig, e.linha, resp.dados);
    if (!pers.ok) return pers;
    try {
      var abaF = _ageAba_(alvo.controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
      if (abaF) {
        _comTravaSeDer_(function () {
          _ageLer_(abaF).forEach(function (x) {
            if (_siglaChave_(x.sigla) === sig && x.envio_id === e.linha.id && x.alvo === 'transcricao' && x.estado === 'processando') {
              _ageGravar_(abaF, COLUNAS_FILA_IA, x.__linha, { estado: 'substituido' });
            }
          });
        });
      }
    } catch (eSub) {}
    return { ok: true, modo: 'agora', envio_id: e.linha.id, diarizacao: pers.diarizacao, texto: pers.texto,
      envios: _enviosSessao_(alvo.controle, sig)[sessaoId] || [] };
  } finally {
    if (modo === 'agora' && fileUp && fileUp.name) _iaApagarFilesApi_(fileUp.name);
    try { CacheService.getScriptCache().remove(lockKey); } catch (eRm) {}
  }
}

/** 21.4.7 (1C.3): salva edicao dos turnos / inverter falantes na transcricao diarizada (.txt e .json). */
function profSalvarTranscricaoEnvio(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.envio_id) || !_ageIdValido_(d.id_envio)) return { ok: false, erro: 'Parametros incompletos' };
  var e = _envioDoPaciente_(alvo.controle, sig, d.envio_id);
  if (!e || (!e.linha.texto_id && !_meetEhImportacao_(e.linha))) return { ok: false, erro: 'Transcrição não encontrada.' };
  var diarIn = d.diarizacao && typeof d.diarizacao === 'object' ? d.diarizacao : {};
  if (e.linha.diarizacao_id && (!diarIn.origem || !diarIn.resumo_meet)) {
    var antDiar = _iaLerJsonBatch_(e.linha.diarizacao_id);
    if (antDiar) {
      if (!diarIn.origem && antDiar.origem) diarIn.origem = antDiar.origem;
      if (!diarIn.resumo_meet && antDiar.resumo_meet) diarIn.resumo_meet = antDiar.resumo_meet;
    }
  } else if (!e.linha.diarizacao_id && _meetEhImportacao_(e.linha) && e.linha.arquivo_id) {
    if (!diarIn.origem) diarIn.origem = 'meet';
    if (!diarIn.resumo_meet) {
      try {
        var repAnt = _meetParseMarkdown_(DriveApp.getFileById(e.linha.arquivo_id).getBlob().getDataAsString('UTF-8'), _profNomeCompleto_(alvo.profissionalId));
        if (repAnt && repAnt.resumo_meet) diarIn.resumo_meet = repAnt.resumo_meet;
      } catch (eResAnt) {}
    }
  }
  var pers = _iaPersistirTranscricaoDrive_(alvo.controle, alvo.profissionalId, sig, e.linha, diarIn);
  if (!pers.ok) return pers;
  return { ok: true, envio_id: e.linha.id, diarizacao: pers.diarizacao, texto: pers.texto,
    envios: _enviosSessao_(alvo.controle, sig)[e.linha.sessao_id] || [] };
}

/** 21.4.7 (1C.3): apaga audio bruto no Drive 7+ dias apos transcricao confirmada apenas de colegas (NUNCA do dono). */
function _envioLimparAudiosColegas_(quando) {
  var agora = _lemAgora_(quando);
  var diaHoje = _lemDia_(agora.data);
  var r = { ok: true, data: agora.data, verificados: 0, apagados: 0, protegidos_dono: 0, sem_texto_valido: 0, falhas: 0 };
  if (diaHoje === null) return r;
  lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_PROFISSIONAIS).forEach(function (prof) {
    try {
      var pid = String(prof.profissional_id || '').trim(), sigProf = _siglaChave_(prof.sigla || '');
      if (!pid || !_estaAtivo_(prof.ativo)) return;
      if (_calDoDono_(pid) || sigProf === 'VMC' || pid === 'PROF_VMC') { r.protegidos_dono++; return; }
      var controle = abrirControleDoProfissional(pid);
      if (!controle || !controle.getSheetByName(ABA_ENVIOS_SESSAO)) return;
      var aba = _ageAba_(controle, ABA_ENVIOS_SESSAO, COLUNAS_ENVIOS_SESSAO, false);
      if (!aba) return;
      _ageLer_(aba).forEach(function (x) {
        if (x.tipo !== 'audio' || x.removido_em || x.audio_expurgado_em || !x.arquivo_id || !x.texto_id || !x.transcrito_em) return;
        var diaTr = _lemDia_(String(x.transcrito_em).slice(0, 10));
        if (diaTr === null || (diaHoje - diaTr) < ENVIO_EXPURGO_DIAS) return;
        r.verificados++;
        var txtOk = false;
        try {
          var conteudo = String(DriveApp.getFileById(x.texto_id).getBlob().getDataAsString('UTF-8') || '').trim();
          txtOk = conteudo.length > 0;
        } catch (eTxt) { txtOk = false; }
        if (!txtOk) { r.sem_texto_valido++; return; }
        var apagou = false;
        try {
          var codDel = _envioDriveApi_('delete', 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(x.arquivo_id) + '?supportsAllDrives=true').getResponseCode();
          apagou = codDel === 200 || codDel === 204 || codDel === 404;
        } catch (eDel) { apagou = false; }
        if (!apagou) {
          try { DriveApp.getFileById(x.arquivo_id).setTrashed(true); apagou = true; } catch (eTr) { apagou = false; }
        }
        if (!apagou) { r.falhas++; return; }
        _comTravaSeDer_(function () {
          _ageGravar_(aba, COLUNAS_ENVIOS_SESSAO, x.__linha, { audio_expurgado_em: agora.carimbo });
        });
        r.apagados++;
      });
    } catch (eProf) {
      r.falhas++;
      console.error('_envioLimparAudiosColegas_: ' + String(eProf && eProf.message || eProf).slice(0, 160));
    }
  });
  return r;
}

/* ============================================================
   Pacote 21.5 — Anotacoes Complementares e Arquivos do paciente
   ============================================================ */

/** 21.5: anotacoes complementares ativas de um paciente (nao substituidas e nao apagadas), da data mais recente para a mais antiga. */
function _anotCompAtivas_(controle, sig) {
  var linhas = _ageLer_(_ageAba_(controle, ABA_ANOTACOES_COMP, COLUNAS_ANOTACOES_COMP, false)).filter(function (x) {
    return _siglaChave_(x.sigla) === sig;
  });
  var substituidas = {};
  linhas.forEach(function (x) { if (x.substitui) substituidas[x.substitui] = true; });
  return linhas.filter(function (x) { return !substituidas[x.id] && !x.apagado_em; }).map(function (x) {
    return {
      id: x.id,
      data_ref: x.data_ref || '',
      titulo: x.titulo || '',
      texto: x.texto || '',
      privada: x.privada === 'Sim',
      criado_em: x.criado_em || x.salvo_em || '',
      salvo_em: x.salvo_em || '',
      editada: !!x.substitui
    };
  }).sort(function (a, b) {
    if (a.data_ref !== b.data_ref) return a.data_ref < b.data_ref ? 1 : -1;
    if (a.salvo_em !== b.salvo_em) return a.salvo_em < b.salvo_em ? 1 : -1;
    return a.id < b.id ? 1 : (a.id > b.id ? -1 : 0);
  });
}

/** 21.5: salva ou edita (criando nova versao com `substitui`) uma anotacao complementar do paciente. */
function profSalvarAnotacaoComp(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.id_envio)) return { ok: false, erro: 'Parametros incompletos' };
  var dataRef = String(d.data_ref || '').trim();
  if (!_envioDataOk_(dataRef)) return { ok: false, erro: 'Informe uma data válida.' };
  var agora = _lemAgora_();
  if (dataRef > agora.data) return { ok: false, erro: 'A data da anotação não pode estar no futuro.' };
  var titulo = String(d.titulo === undefined || d.titulo === null ? '' : d.titulo).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (titulo.length > ANOT_TITULO_MAX) return { ok: false, erro: 'O título pode ter até ' + ANOT_TITULO_MAX + ' caracteres.' };
  var texto = _notasHtml_(d.texto).trim();
  if (texto.length > ANOT_MAX) return { ok: false, erro: 'A anotação passou de ' + ANOT_MAX + ' caracteres.' };
  if (!texto.replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '')) return { ok: false, erro: 'Escreva a anotação antes de salvar.' };
  var privada = d.privada === true ? 'Sim' : 'Nao';

  var aba = _ageAba_(alvo.controle, ABA_ANOTACOES_COMP, COLUNAS_ANOTACOES_COMP, true);
  var linhas = _ageLer_(aba).filter(function (x) { return _siglaChave_(x.sigla) === sig; });
  var id = 'ac-' + String(d.id_envio).trim();
  if (linhas.some(function (x) { return x.id === id; })) {
    return { ok: true, duplicado: true, id: id, anotacoes_comp: _anotCompAtivas_(alvo.controle, sig) };
  }
  var base = String(d.base || '').trim(), criadoEm = agora.carimbo;
  if (base) {
    var linhaBase = linhas.filter(function (x) { return x.id === base; })[0];
    if (!linhaBase) return { ok: false, erro: 'Anotação não encontrada.' };
    var substituida = linhas.some(function (x) { return x.substitui === base; });
    if (substituida || linhaBase.apagado_em) {
      var ponta = base, prox;
      while ((prox = linhas.filter(function (x) { return x.substitui === ponta; })[0])) ponta = prox.id;
      var linhaPonta = linhas.filter(function (x) { return x.id === ponta; })[0];
      var atualId = (linhaPonta && !linhaPonta.apagado_em) ? linhaPonta.id : '';
      return { ok: false, codigo: 'conflito', atual_id: atualId, erro: 'Esta anotação foi alterada ou excluída em outra tela enquanto você escrevia.',
        anotacoes_comp: _anotCompAtivas_(alvo.controle, sig) };
    }
    criadoEm = linhaBase.criado_em || linhaBase.salvo_em || agora.carimbo;
  }
  _ageGravar_(aba, COLUNAS_ANOTACOES_COMP, 0, {
    id: id, sigla: sig, substitui: base, data_ref: dataRef, titulo: titulo, texto: texto,
    privada: privada, criado_em: criadoEm, salvo_em: agora.carimbo, salvo_por: 'profissional', apagado_em: ''
  });
  return { ok: true, id: id, anotacoes_comp: _anotCompAtivas_(alvo.controle, sig) };
}

/** 21.5: exclusao logica (`apagado_em`) de uma anotacao complementar (preserva o registro na Controle). */
function profExcluirAnotacaoComp(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), id = String(d.id || '').trim();
  if (!id) return { ok: false, erro: 'Parametros incompletos' };
  var aba = _ageAba_(alvo.controle, ABA_ANOTACOES_COMP, COLUNAS_ANOTACOES_COMP, false);
  if (!aba) return { ok: false, erro: 'Anotação não encontrada.' };
  var linhas = _ageLer_(aba).filter(function (x) { return _siglaChave_(x.sigla) === sig; });
  var x = linhas.filter(function (y) { return y.id === id; })[0];
  if (!x) return { ok: false, erro: 'Anotação não encontrada.' };
  if (x.apagado_em) return { ok: true, anotacoes_comp: _anotCompAtivas_(alvo.controle, sig) };
  if (linhas.some(function (y) { return y.substitui === id; })) {
    return { ok: false, codigo: 'conflito', erro: 'Esta anotação foi alterada em outra tela antes da exclusão.',
      anotacoes_comp: _anotCompAtivas_(alvo.controle, sig) };
  }
  _ageGravar_(aba, COLUNAS_ANOTACOES_COMP, x.__linha, { apagado_em: _lemAgora_().carimbo });
  return { ok: true, anotacoes_comp: _anotCompAtivas_(alvo.controle, sig) };
}

/** 21.5: tipo pelo final do nome do arquivo complementar: ['pdf'|'word'|'txt'|'imagem', mime] ou null. */
function _arqCompTipo_(nome) {
  var m = /\.([A-Za-z0-9]{2,5})$/.exec(String(nome || '').trim());
  return m && ARQ_COMP_TIPOS[m[1].toLowerCase()] ? ARQ_COMP_TIPOS[m[1].toLowerCase()] : null;
}
function _arqCompChave_(profId, envio) { return 'arqc:' + profId + ':' + envio; }
function _arqCompEstadoLer_(profId, envio) {
  var v = _cacheLer_(_arqCompChave_(profId, envio));
  try { return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function _arqCompEstadoGuardar_(profId, envio, st) { _cacheGuardar_(_arqCompChave_(profId, envio), JSON.stringify(st), 21600); }
/** 21.5: pasta Arquivos_Paciente/<sigla> dentro da pasta do profissional (nasce no primeiro arquivo). */
function _arqCompPasta_(profId, sig) {
  var prof = buscarProfissional(profId);
  if (!prof || !prof.pasta_drive_id) return null;
  var sub = function (pai, nome) { var it = pai.getFoldersByName(nome); return it.hasNext() ? it.next() : pai.createFolder(nome); };
  return sub(sub(DriveApp.getFolderById(prof.pasta_drive_id), ARQ_COMP_PASTA), sig);
}

/** 21.5: lista ativa dos arquivos complementares de um paciente (sem `arquivo_id` do Drive). */
function _arqCompLista_(controle, sig) {
  return _ageLer_(_ageAba_(controle, ABA_ARQUIVOS_COMP, COLUNAS_ARQUIVOS_COMP, false)).filter(function (x) {
    return _siglaChave_(x.sigla) === sig && !x.removido_em;
  }).map(function (x) {
    return {
      id: x.id,
      categoria: x.categoria || 'outro',
      data_ref: x.data_ref || '',
      descricao: x.descricao || '',
      tipo: x.tipo || 'pdf',
      nome: x.nome || '',
      mime: x.mime || 'application/octet-stream',
      tamanho: parseInt(x.tamanho, 10) || 0,
      enviado_em: x.enviado_em || ''
    };
  }).sort(function (a, b) {
    if (a.data_ref !== b.data_ref) return a.data_ref < b.data_ref ? 1 : -1;
    if (a.enviado_em !== b.enviado_em) return a.enviado_em < b.enviado_em ? 1 : -1;
    return a.id < b.id ? 1 : (a.id > b.id ? -1 : 0);
  });
}

/** 21.5: inicia envio retomavel (ate 25 MB) de arquivo complementar do paciente. Nao exige consentimento de gravacao. */
function profArqCompIniciar(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), envio = String(d.id_envio || '').trim();
  if (!_ageIdValido_(envio)) return { ok: false, erro: 'Parametros incompletos' };
  var cat = String(d.categoria || '').trim().toLowerCase();
  if (ARQ_COMP_CATEGORIAS.indexOf(cat) === -1) return { ok: false, erro: 'Escolha o tipo do arquivo.' };
  var dataRef = String(d.data_ref || '').trim();
  if (!_envioDataOk_(dataRef)) return { ok: false, erro: 'Informe a data do documento.' };
  if (dataRef > _lemAgora_().data) return { ok: false, erro: 'A data do documento não pode estar no futuro.' };
  var desc = String(d.descricao === undefined || d.descricao === null ? '' : d.descricao).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (desc.length > ARQ_COMP_DESCRICAO_MAX) return { ok: false, erro: 'A descrição pode ter até ' + ARQ_COMP_DESCRICAO_MAX + ' caracteres.' };
  var tipo = _arqCompTipo_(d.nome);
  if (!tipo) return { ok: false, erro: 'Formato não aceito. Use PDF, Word (DOC ou DOCX), TXT, JPG, PNG ou WebP.' };
  var total = parseInt(d.tamanho, 10);
  if (!(total > 0)) return { ok: false, erro: 'O arquivo está vazio. Escolha outro.' };
  if (total > ARQ_COMP_MAX) return { ok: false, erro: 'O arquivo passa de 25 MB. Escolha um arquivo menor.' };

  var aba = _ageAba_(alvo.controle, ABA_ARQUIVOS_COMP, COLUNAS_ARQUIVOS_COMP, false);
  if (_ageLer_(aba).some(function (x) { return x.id === 'aq-' + envio; })) {
    return { ok: true, duplicado: true, arquivos_comp: _arqCompLista_(alvo.controle, sig) };
  }
  var st = _arqCompEstadoLer_(alvo.profissionalId, envio);
  if (st && st.sig === sig) return { ok: true, envio: envio, parte: ENVIO_PARTE, recebido: st.rec };
  var orig = String(d.nome).trim().replace(/[\u0000-\u001f]/g, '').slice(-120);
  var nome = sig + '_' + dataRef + '_' + orig.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80);
  try {
    var pasta = _arqCompPasta_(alvo.profissionalId, sig);
    if (!pasta) return { ok: false, erro: 'Pasta do profissional não encontrada.' };
    var r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
      method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + _tokenDoScript_(), 'X-Upload-Content-Type': tipo[1], 'X-Upload-Content-Length': String(total) },
      payload: JSON.stringify({ name: nome, mimeType: tipo[1], parents: [pasta.getId()] })
    });
    var cab = r.getHeaders() || {}, url = cab.Location || cab.location || '';
    if (r.getResponseCode() !== 200 || !url) throw new Error('inicio do envio: ' + r.getResponseCode());
    _arqCompEstadoGuardar_(alvo.profissionalId, envio, {
      u: url, total: total, rec: 0, sig: sig, cat: cat, data: dataRef, desc: desc, nome: orig, tipo: tipo[0], mime: tipo[1], arq: ''
    });
  } catch (erroInicio) {
    console.error('profArqCompIniciar: ' + _envioLogSeguro_(erroInicio));
    return { ok: false, erro: 'Não foi possível começar o envio agora. Tente de novo.' };
  }
  return { ok: true, envio: envio, parte: ENVIO_PARTE, recebido: 0 };
}

/** 21.5: envia uma parte de arquivo complementar pelo upload retomavel e grava a linha final em Arquivos_Comp dentro de _comTrava_. */
function profArqCompParte(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla), envio = String(d.envio || '').trim();
  if (!_ageIdValido_(envio)) return { ok: false, erro: 'Parametros incompletos' };
  var feito = _ageLer_(_ageAba_(alvo.controle, ABA_ARQUIVOS_COMP, COLUNAS_ARQUIVOS_COMP, false)).filter(function (x) { return x.id === 'aq-' + envio; })[0];
  if (feito) return { ok: true, concluido: true, arquivos_comp: _arqCompLista_(alvo.controle, sig) };
  var st = _arqCompEstadoLer_(alvo.profissionalId, envio);
  if (!st || st.sig !== sig) return { ok: false, codigo: 'expirou', erro: 'Este envio expirou. Escolha o arquivo de novo.' };
  if (!st.arq) {
    var inicio = parseInt(d.inicio, 10);
    if (inicio !== st.rec) return { ok: true, recebido: st.rec };
    var b64 = String(d.dados || '');
    if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) return { ok: false, erro: 'Não foi possível ler o arquivo.' };
    var bytes = Utilities.base64Decode(b64), fim = inicio + bytes.length;
    if (!bytes.length || bytes.length > ENVIO_PARTE || fim > st.total || (fim < st.total && bytes.length % 262144 !== 0)) return { ok: false, erro: 'Não foi possível ler o arquivo.' };
    try {
      var r = UrlFetchApp.fetch(st.u, {
        method: 'put', contentType: st.mime, payload: bytes, muteHttpExceptions: true,
        headers: { 'Content-Range': 'bytes ' + inicio + '-' + (fim - 1) + '/' + st.total }
      });
      var codigo = r.getResponseCode();
      if (codigo === 308) {
        var faixa = (r.getHeaders() || {}), rg = /bytes=0-(\d+)/.exec(String(faixa.Range || faixa.range || ''));
        st.rec = rg ? parseInt(rg[1], 10) + 1 : inicio;
        _arqCompEstadoGuardar_(alvo.profissionalId, envio, st);
        return { ok: true, recebido: st.rec };
      }
      if (codigo === 404 || codigo === 410) {
        CacheService.getScriptCache().remove(_arqCompChave_(alvo.profissionalId, envio));
        return { ok: false, codigo: 'expirou', erro: 'Este envio expirou. Escolha o arquivo de novo.' };
      }
      if (codigo !== 200 && codigo !== 201) throw new Error('parte do envio: ' + codigo);
      st.arq = String(JSON.parse(r.getContentText() || '{}').id || '');
      if (!st.arq) throw new Error('parte do envio: sem id');
      st.rec = st.total;
      _arqCompEstadoGuardar_(alvo.profissionalId, envio, st);
    } catch (erroParte) {
      console.error('profArqCompParte: ' + _envioLogSeguro_(erroParte));
      return { ok: false, codigo: 'falhou', erro: 'A conexão falhou no meio do envio.', recebido: st.rec };
    }
  }
  try {
    _comTrava_(function () {
      var aba = _ageAba_(alvo.controle, ABA_ARQUIVOS_COMP, COLUNAS_ARQUIVOS_COMP, true);
      _ageEsquecer_(aba);
      if (_ageLer_(aba).some(function (x) { return x.id === 'aq-' + envio; })) return;
      _ageGravar_(aba, COLUNAS_ARQUIVOS_COMP, 0, {
        id: 'aq-' + envio, sigla: sig, categoria: st.cat, data_ref: st.data, descricao: st.desc, tipo: st.tipo,
        nome: st.nome, mime: st.mime, tamanho: String(st.total), arquivo_id: st.arq, enviado_em: _lemAgora_().carimbo, removido_em: ''
      });
    });
  } catch (erroTrava) {
    if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
    return { ok: false, codigo: 'falhou', erro: MSG_OCUPADO, recebido: st.rec };
  }
  return { ok: true, concluido: true, arquivos_comp: _arqCompLista_(alvo.controle, sig) };
}

/** 21.5: devolve o arquivo complementar (nome, mime, base64) para abrir no navegador do profissional dono. */
function profLerArqComp(s, siglaPaciente, id) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  var aba = _ageAba_(alvo.controle, ABA_ARQUIVOS_COMP, COLUNAS_ARQUIVOS_COMP, false);
  var e = _ageLer_(aba).filter(function (y) { return y.id === String(id || '').trim() && _siglaChave_(y.sigla) === sig && !y.removido_em; })[0];
  if (!e) return { ok: false, erro: 'Arquivo não encontrado.' };
  try {
    var blob = DriveApp.getFileById(e.arquivo_id).getBlob();
    return { ok: true, arquivo: { nome: e.nome, tipo: e.mime, base64: Utilities.base64Encode(blob.getBytes()) } };
  } catch (erroLeitura) {
    return { ok: false, erro: 'Não foi possível abrir o arquivo agora.' };
  }
}

/** 21.5: remove o arquivo complementar apenas da lista (marca `removido_em`, mantendo o arquivo no Drive). */
function profRemoverArqComp(s, siglaPaciente, id) {
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  var aba = _ageAba_(alvo.controle, ABA_ARQUIVOS_COMP, COLUNAS_ARQUIVOS_COMP, false);
  var e = _ageLer_(aba).filter(function (y) { return y.id === String(id || '').trim() && _siglaChave_(y.sigla) === sig && !y.removido_em; })[0];
  if (!e) return { ok: false, erro: 'Arquivo não encontrado.' };
  _ageGravar_(aba, COLUNAS_ARQUIVOS_COMP, e.__linha, { removido_em: _lemAgora_().carimbo });
  return { ok: true, arquivos_comp: _arqCompLista_(alvo.controle, sig) };
}

function _iaRecolherBatches_(quando) {
  var r = { verificados: 0, concluidos: 0, falhas: 0 };
  if (!_iaChaveApi_()) return r;
  lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_PROFISSIONAIS).forEach(function (prof) {
    try {
      if (!prof.profissional_id || !_estaAtivo_(prof.ativo)) return;
      var controle = abrirControleDoProfissional(prof.profissional_id);
      if (!controle || !controle.getSheetByName(ABA_FILA_IA)) return;
      var aba = _ageAba_(controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
      if (!aba) return;
      var pends = _ageLer_(aba).filter(function (x) { return x.estado === 'processando'; }).slice(0, 3);
      pends.forEach(function (jobRow) {
        r.verificados++;
        var res = _iaConsultarUmBatch_(controle, prof.profissional_id, jobRow, false);
        if (res && res.estado === 'pronto') r.concluidos++;
        else if (res && res.ok === false) r.falhas++;
      });
    } catch (e) {
      r.falhas++;
      console.error('_iaRecolherBatches_: ' + String(e && e.message || e).slice(0, 160));
    }
  });
  return r;
}

/**
 * 21.4.3 (1C.1): gera rascunho detalhado (sempre DETALHADO) das Notas da sessao a partir do texto da sessao.
 * Nao grava na planilha: devolve os blocos formatados para o profissional revisar e salvar.
 * Nunca substitui blocos ja preenchidos nem marcados como Privada.
 */
function profGerarNotasIA(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.id_envio) || !_ageIdValido_(d.sessao_id)) return { ok: false, erro: 'Parametros incompletos' };
  var sessao = _envioSessaoRealizada_(alvo.controle, sig, d.sessao_id);
  if (!sessao) return { ok: false, erro: 'As notas só podem ser geradas em sessão com status Realizada.' };

  var modelo = String(d.modelo || 'TCC').trim();
  var proprio = _modelosNotas_(alvo.controle, true).filter(function (m) { return m.id === modelo; })[0] || null;
  if (NOTAS_MODELOS.indexOf(modelo) === -1 && !proprio) return { ok: false, erro: 'Modelo de notas desconhecido.' };
  var modeloNome = proprio ? proprio.nome : (NOTAS_MODELOS_NOMES[modelo] || modelo);

  var chaveEnvio = 'ia:env:' + alvo.profissionalId + ':notas:' + String(d.id_envio).trim();
  var cacheEnvio = _iaCacheLer_(chaveEnvio);
  if (cacheEnvio) return { ok: true, reaproveitado: true, modelo: cacheEnvio.modelo, detalhe: 'DETALHADO', blocos: cacheEnvio.blocos };

  var blocosAlvo = [], chaves = {};
  if (Array.isArray(d.blocos)) {
    if (!d.blocos.length || d.blocos.length > NOTAS_BLOCOS_MAX) return { ok: false, erro: 'Todos os blocos desta sessão já têm texto ou estão marcados como privados.' };
    for (var i = 0; i < d.blocos.length; i++) {
      var b = d.blocos[i] && typeof d.blocos[i] === 'object' ? d.blocos[i] : {};
      var k = String(b.k || '').trim();
      var t = String(b.t === undefined || b.t === null ? '' : b.t).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(k) || chaves[k] || !t) return { ok: false, erro: 'Parametros incompletos' };
      chaves[k] = true;
      blocosAlvo.push({ k: k, t: t });
    }
  } else {
    var baseBlocos = proprio ? (proprio.blocos || []).map(function (x) { return [x.k, x.t]; }) : (NOTAS_MODELOS_BLOCOS[modelo] || NOTAS_MODELOS_BLOCOS.TCC);
    var salvo = _notasAtivas_(alvo.controle, sig)[sessao.id];
    var ocupados = {};
    if (salvo && Array.isArray(salvo.blocos)) {
      salvo.blocos.forEach(function (x) {
        if (x && (x.p === true || String(x.h || '').replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, ''))) ocupados[x.k] = true;
      });
    }
    baseBlocos.forEach(function (par) { if (!ocupados[par[0]]) blocosAlvo.push({ k: par[0], t: par[1] }); });
    if (!blocosAlvo.length) return { ok: false, erro: 'Todos os blocos desta sessão já têm texto ou estão marcados como privados.' };
  }

  var fonte = _iaLerTextoSessao_(alvo.controle, sig, sessao.id, d.envio_id);
  if (!fonte.ok) {
    return fonte.codigo === 'sem_texto'
      ? { ok: false, codigo: 'sem_texto', erro: 'Envie o texto da sessão (TXT, Word ou PDF) na aba Envio da sessão antes de gerar as notas.' }
      : { ok: false, erro: fonte.erro };
  }

  var inputHash = _iaSha256_([IA_VERSAO_PROMPT, 'notas', 'DETALHADO', sessao.id, modelo, JSON.stringify(blocosAlvo), _iaSha256_(fonte.texto)].join('|'));
  var chaveHash = 'ia:hash:' + alvo.profissionalId + ':' + inputHash;
  if (d.forcar !== true) {
    var cacheHash = _iaCacheLer_(chaveHash);
    if (cacheHash) {
      _iaCacheGuardar_(chaveEnvio, cacheHash);
      return { ok: true, reaproveitado: true, modelo: cacheHash.modelo, detalhe: 'DETALHADO', blocos: cacheHash.blocos };
    }
  }

  var instrucao = [
    'Você é um assistente de documentação clínica do sistema COGNIATIVO.',
    'Gere notas da sessão em português do Brasil, sempre no nível DETALHADO (cobertura clínica completa e minuciosa), fiel ao modelo "' + modeloNome + '".',
    'Regras estritas:',
    '1. Escreva em 3ª pessoa, tom técnico-descritivo e sem diagnósticos não presentes no texto.',
    '2. Para o bloco de chave "summary" (quando presente), escreva 2 parágrafos densos iniciados por **Tema em negrito:** seguido do texto.',
    '3. Para os demais blocos, escreva itens em lista Markdown ("- **Tópico curto:** descrição detalhada..."), distinguindo relato da pessoa atendida, intervenções do profissional e respostas observadas.',
    '4. Use apenas **negrito** e listas com "- ". Não use tags HTML nem cabeçalhos #.',
    '5. Citações literais curtas entre aspas duplas devem ser copiadas palavra por palavra; PROIBIDO usar reticências ("..." ou "…") dentro de aspas.',
    '6. Quando sourceType for "MEET_EXPORT_FULL" (transcrição com marcas HH:MM:SS), extraia citações literais exclusivamente das falas com horário.',
    '7. Se não houver material na sessão para um bloco específico, registre objetivamente em uma frase que não foi trazido material sobre esse ponto nesta sessão, sem inventar fatos.',
    '8. Retorne exatamente um item em "blocos" para cada item de "modelBlocks", mantendo exatamente a chave "k".'
  ].join('\n');

  var esquema = {
    type: 'object',
    required: ['blocos'],
    properties: {
      blocos: {
        type: 'array',
        items: {
          type: 'object',
          required: ['k', 'texto'],
          properties: {
            k: { type: 'string' },
            texto: { type: 'string' }
          }
        }
      }
    }
  };

  var payloadNotas = {
    detailLevel: 'DETAILED',
    modelId: modelo,
    modelName: modeloNome,
    sourceType: fonte.fonte,
    sessionDate: _ageDataBR_(sessao.data),
    sessionTime: _lemHora_(sessao.hora_inicio),
    modality: sessao.modalidade === 'online' ? 'on-line' : 'presencial',
    modelBlocks: blocosAlvo,
    sessionText: fonte.texto
  };

  if (d.modo === 'segundo_plano') {
    var jobIdN = 'ia-' + String(d.id_envio).trim();
    var abaFilaN = _ageAba_(alvo.controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
    if (abaFilaN) {
      var filasN = _ageLer_(abaFilaN);
      var dupN = filasN.filter(function (x) { return x.id === jobIdN; })[0];
      if (dupN) return dupN.estado === 'processando' ? { ok: true, estado: 'processando', job_id: dupN.id } : _iaConsultarUmBatch_(alvo.controle, alvo.profissionalId, dupN, false);
      if (d.forcar !== true) {
        var ativoN = filasN.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.sessao_id === sessao.id && x.alvo === 'notas' && x.estado === 'processando'; })[0];
        if (ativoN) return { ok: true, estado: 'processando', job_id: ativoN.id };
      }
    }
    var subN = _iaEnviarBatchGemini_('notas', jobIdN, instrucao, payloadNotas, esquema);
    if (!subN.ok) return subN;
    try {
      _iaRegistrarJobBatch_(alvo.controle, {
        id: jobIdN, sigla: sig, sessao_id: sessao.id, alvo: 'notas', modelo: modelo,
        blocos_json: JSON.stringify(blocosAlvo), tipo_sessao: '', input_hash: inputHash,
        batch_name: subN.batchName, estado: 'processando', arquivo_id: '', erro: '',
        criado_em: _lemAgora_().carimbo, concluido_em: ''
      }, true);
    } catch (erroTravaN) {
      if (!erroTravaN || erroTravaN.message !== ERRO_TRAVA) throw erroTravaN;
      return { ok: false, erro: MSG_OCUPADO };
    }
    return { ok: true, estado: 'processando', job_id: jobIdN };
  }

  var resp = _iaChamarGemini_(instrucao, payloadNotas, esquema);
  if (!resp.ok) return resp;

  var resultado = _iaNotasFormatar_(blocosAlvo, resp.dados);
  var pacote = { modelo: modelo, blocos: resultado };
  _iaCacheGuardar_(chaveEnvio, pacote);
  _iaCacheGuardar_(chaveHash, pacote);
  return { ok: true, modelo: modelo, detalhe: 'DETALHADO', blocos: resultado };
}

/**
 * 21.4.3 (1C.1): gera rascunho da Evolucao Profissional (CFP 001/2009) a partir das notas nao privadas
 * e/ou do texto da sessao. Blocos marcados como Privada NUNCA entram no payload da IA.
 */
function profGerarEvolucaoIA(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(d.id_envio) || !_ageIdValido_(d.sessao_id)) return { ok: false, erro: 'Parametros incompletos' };
  var sessao = _envioSessaoRealizada_(alvo.controle, sig, d.sessao_id);
  if (!sessao) return { ok: false, erro: 'A evolução só pode ser gerada em sessão com status Realizada.' };

  var chaveEnvio = 'ia:env:' + alvo.profissionalId + ':evo:' + String(d.id_envio).trim();
  var cacheEnvio = _iaCacheLer_(chaveEnvio);
  if (cacheEnvio) return { ok: true, reaproveitado: true, campos: cacheEnvio.campos, requer_revisao: true };

  var notasSalvas = _notasAtivas_(alvo.controle, sig)[sessao.id];
  var notasPublicas = [];
  if (notasSalvas && Array.isArray(notasSalvas.blocos)) {
    notasSalvas.blocos.forEach(function (b) {
      if (!b || b.p === true) return; // sigilo: bloco marcado como Privada nunca entra na Evolucao
      var plano = _iaHtmlParaTextoPlano_(b.h);
      if (plano) notasPublicas.push({ titulo: String(b.t || ''), texto: plano });
    });
  }
  var fonte = _iaLerTextoSessao_(alvo.controle, sig, sessao.id, d.envio_id);
  if (!notasPublicas.length && !fonte.ok) {
    return fonte.codigo === 'erro_leitura'
      ? { ok: false, erro: fonte.erro }
      : { ok: false, codigo: 'sem_fonte', erro: 'Envie o texto da sessão na aba Envio da sessão ou salve notas não privadas antes de gerar a evolução.' };
  }

  var tipoSessao = String(d.tipo || 'Acompanhamento').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Acompanhamento';
  var dataBR = _ageDataBR_(sessao.data), hora = _lemHora_(sessao.hora_inicio), mod = sessao.modalidade === 'online' ? 'on-line' : 'presencial';
  var inputHash = _iaSha256_([IA_VERSAO_PROMPT, 'evo', sessao.id, sessao.data, hora, mod, tipoSessao, JSON.stringify(notasPublicas), fonte.ok ? _iaSha256_(fonte.texto) : ''].join('|'));
  var chaveHash = 'ia:hash:' + alvo.profissionalId + ':' + inputHash;
  if (d.forcar !== true) {
    var cacheHash = _iaCacheLer_(chaveHash);
    if (cacheHash) {
      _iaCacheGuardar_(chaveEnvio, cacheHash);
      return { ok: true, reaproveitado: true, campos: cacheHash.campos, requer_revisao: true };
    }
  }

  var instrucao = [
    'Você é um assistente de redação de prontuário psicológico (Resolução CFP 001/2009) do sistema COGNIATIVO.',
    'Gere uma evolução formal, objetiva e juridicamente adequada em português do Brasil para os cinco campos estruturados do prontuário.',
    'Regras estritas:',
    '1. Use obrigatoriamente a 3ª pessoa impessoal ("A pessoa atendida" e "O profissional"). Não invente nomes próprios, diagnósticos, medicamentos nem escores ausentes dos insumos.',
    '2. "registro": 1 frase objetiva registrando atendimento do tipo "' + tipoSessao + '", realizado em ' + dataBR + ' às ' + hora + ', na modalidade ' + mod + '.',
    '3. "demanda": 1 parágrafo conciso com a demanda e os objetivos trabalhados na sessão (deixe string vazia "" apenas se não houver elementos claros).',
    '4. "evolucao": 1 a 2 parágrafos integrando relato clínico, intervenções realizadas e resposta observada na sessão.',
    '5. "procedimentos": lista de 2 a 6 itens objetivos descrevendo os procedimentos técnico-científicos adotados.',
    '6. "encaminhamentos": lista de 1 a 5 itens objetivos com combinados, tarefas entre sessões e encaminhamentos.',
    '7. Não use marcação Markdown (** ou #). Quando sourceType for "MEET_EXPORT_FULL", extraia citações literais exclusivamente das falas com horário.'
  ].join('\n');

  var esquema = {
    type: 'object',
    required: ['registro', 'demanda', 'evolucao', 'procedimentos', 'encaminhamentos'],
    properties: {
      registro: { type: 'string' },
      demanda: { type: 'string' },
      evolucao: { type: 'string' },
      procedimentos: { type: 'array', items: { type: 'string' } },
      encaminhamentos: { type: 'array', items: { type: 'string' } }
    }
  };

  var payloadEvo = {
    sessionDate: dataBR,
    sessionTime: hora,
    modality: mod,
    sessionType: tipoSessao,
    sourceType: fonte.ok ? fonte.fonte : 'PUBLIC_NOTES_ONLY',
    publicNotes: notasPublicas,
    sessionText: fonte.ok ? fonte.texto : ''
  };

  if (d.modo === 'segundo_plano') {
    var jobIdE = 'ia-' + String(d.id_envio).trim();
    var abaFilaE = _ageAba_(alvo.controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
    if (abaFilaE) {
      var filasE = _ageLer_(abaFilaE);
      var dupE = filasE.filter(function (x) { return x.id === jobIdE; })[0];
      if (dupE) return dupE.estado === 'processando' ? { ok: true, estado: 'processando', job_id: dupE.id } : _iaConsultarUmBatch_(alvo.controle, alvo.profissionalId, dupE, false);
      if (d.forcar !== true) {
        var ativoE = filasE.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.sessao_id === sessao.id && x.alvo === 'evo' && x.estado === 'processando'; })[0];
        if (ativoE) return { ok: true, estado: 'processando', job_id: ativoE.id };
      }
    }
    var subE = _iaEnviarBatchGemini_('evo', jobIdE, instrucao, payloadEvo, esquema);
    if (!subE.ok) return subE;
    try {
      _iaRegistrarJobBatch_(alvo.controle, {
        id: jobIdE, sigla: sig, sessao_id: sessao.id, alvo: 'evo', modelo: '',
        blocos_json: '', tipo_sessao: tipoSessao, input_hash: inputHash,
        batch_name: subE.batchName, estado: 'processando', arquivo_id: '', erro: '',
        criado_em: _lemAgora_().carimbo, concluido_em: ''
      }, true);
    } catch (erroTravaE) {
      if (!erroTravaE || erroTravaE.message !== ERRO_TRAVA) throw erroTravaE;
      return { ok: false, erro: MSG_OCUPADO };
    }
    return { ok: true, estado: 'processando', job_id: jobIdE };
  }

  var resp = _iaChamarGemini_(instrucao, payloadEvo, esquema);
  if (!resp.ok) return resp;

  var campos = _iaEvoFormatar_(tipoSessao, dataBR, hora, mod, resp.dados);
  var pacote = { campos: campos };
  _iaCacheGuardar_(chaveEnvio, pacote);
  _iaCacheGuardar_(chaveHash, pacote);
  return { ok: true, campos: campos, requer_revisao: true };
}

/* ============================================================
   PACOTE 21.6 (ONDA 2A) — METAS TERAPÊUTICAS (GAS — Goal Attainment Scaling)
   Kiresuk & Sherman (1968); Turner-Stokes (2009); Bard-Pondarré et al. (2023)
   ============================================================ */
var ABA_PLANOS_GAS = 'Planos_GAS';
var COLUNAS_PLANOS_GAS = ['id', 'sigla', 'titulo', 'status', 'data_inicio', 'data_alvo', 'objetivos', 'problemas', 'metas_json', 'analise_json', 'criado_em', 'atualizado_em', 'concluido_em', 'apagado_em'];
var ABA_RESPOSTAS_GAS = 'Respostas_GAS';
var COLUNAS_RESPOSTAS_GAS = ['id', 'plano_id', 'sigla', 'data', 'respondido_em', 'origem', 'sessao_id', 'notas_json', 'observacao_prof', 'apagado_em', 'apagado_por'];

var GAS_NIVEIS_ROTULO = {
  '-2': 'Muito abaixo do esperado',
  '-1': 'Abaixo do esperado',
  '0': 'No nível esperado (meta atingida)',
  '1': 'Acima do esperado',
  '2': 'Muito acima do esperado'
};
var GAS_STATUS_VALIDOS = ['ativo', 'concluido', 'arquivado'];

function _gasIdValido_(id) {
  return /^[A-Za-z0-9_-]{8,64}$/.test(String(id === undefined || id === null ? '' : id).trim());
}

function _gasMetaIdValido_(id) {
  return /^[A-Za-z0-9_-]{2,64}$/.test(String(id === undefined || id === null ? '' : id).trim());
}

function _gasTxt_(v, max, multi) {
  var s = String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n');
  s = multi ? s.replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : s.replace(/\s+/g, ' ').trim();
  return s.slice(0, max);
}

function _gasAgoraIso_(quando) {
  var d = quando instanceof Date ? quando : new Date();
  return Utilities.formatDate(d, 'America/Sao_Paulo', 'yyyy-MM-dd') + 'T' + Utilities.formatDate(d, 'America/Sao_Paulo', 'HH:mm:ss');
}

/** Fórmula oficial não ponderada (Kiresuk & Sherman, 1968; Turner-Stokes, 2009, w_i = 1, rho = 0.3). */
function _gasTScore_(soma, n) {
  if (!n || n <= 0) return null;
  return Math.round(50 + (10 * Number(soma)) / Math.sqrt(0.7 * n + 0.3 * n * n));
}

function _gasMovimento_(atual, ref) {
  if (atual === null || atual === undefined || ref === null || ref === undefined) return '';
  var diff = Number(atual) - Number(ref);
  return diff > 0 ? 'Avançou' : (diff < 0 ? 'Regrediu' : 'Manteve');
}

function _gasFaixaContextual_(t, deltaInicial, dataAlvo, hojeIso) {
  if (t === null || t === undefined) return { codigo: 'sem_avaliacao', rotulo: 'Aguardando primeira avaliação' };
  if (t > 60) return { codigo: 'acima', rotulo: 'Acima do esperado (+1 DP)' };
  if (t >= 50) return { codigo: 'esperado', rotulo: t === 50 ? 'Resultado esperado (50)' : 'Meta atingida / faixa esperada' };
  if (t >= 40) return { codigo: 'progresso', rotulo: 'Em progresso / abaixo da meta final' };
  var antesDoPrazo = !dataAlvo || !hojeIso || String(hojeIso) < String(dataAlvo);
  if (typeof deltaInicial === 'number' && deltaInicial > 0 && antesDoPrazo) {
    return { codigo: 'evolucao_inicial', rotulo: 'Em evolução (+' + deltaInicial + ' pts desde a partida)' };
  }
  return { codigo: 'atencao', rotulo: 'Atenção: avaliar ajuste do plano' };
}

function _gasParseMetas_(metasRaw) {
  var arr = [];
  if (Array.isArray(metasRaw)) arr = metasRaw;
  else {
    try { arr = JSON.parse(String(metasRaw || '[]')); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
  }
  return arr.filter(function (m) { return m && typeof m === 'object' && m.id; }).map(function (m, idx) {
    var ni = parseInt(m.nivel_inicial, 10);
    if ([-2, -1, 0].indexOf(ni) === -1) ni = -2;
    return {
      id: String(m.id).trim(),
      ordem: parseInt(m.ordem, 10) > 0 ? parseInt(m.ordem, 10) : (idx + 1),
      titulo: String(m.titulo || '').trim(),
      nivel_inicial: ni,
      n_m2: String(m.n_m2 || '').trim(),
      n_m1: String(m.n_m1 || '').trim(),
      n_0: String(m.n_0 || '').trim(),
      n_p1: String(m.n_p1 || '').trim(),
      n_p2: String(m.n_p2 || '').trim(),
      ativa: m.ativa !== false && !m.apagado_em,
      criada_em: String(m.criada_em || ''),
      atualizado_em: String(m.atualizado_em || ''),
      apagado_em: String(m.apagado_em || ''),
      versao_atual: parseInt(m.versao_atual, 10) > 0 ? parseInt(m.versao_atual, 10) : 1,
      versoes: Array.isArray(m.versoes) ? m.versoes : []
    };
  }).sort(function (a, b) {
    if (a.ativa !== b.ativa) return a.ativa ? -1 : 1;
    return a.ordem - b.ordem;
  });
}

function _gasDeduplicarNotas_(notasRaw) {
  var arr = [];
  if (Array.isArray(notasRaw)) arr = notasRaw;
  else {
    try { arr = JSON.parse(String(notasRaw || '[]')); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
  }
  var mapa = {}, ordemIds = [];
  arr.forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    var mid = String(item.meta_id || '').trim();
    if (!mid) return;
    var notaNum = null;
    if (item.nota !== undefined && item.nota !== null && String(item.nota).trim() !== '') {
      var nParsed = Number(item.nota);
      if (Number.isInteger(nParsed) && nParsed >= -2 && nParsed <= 2) notaNum = nParsed;
    } else if (item.opcao !== undefined && item.opcao !== null && String(item.opcao).trim() !== '') {
      var opParsed = Number(item.opcao);
      if (Number.isInteger(opParsed) && opParsed >= 0 && opParsed <= 4) notaNum = opParsed - 2;
    }
    if (notaNum === null) return;
    if (ordemIds.indexOf(mid) === -1) ordemIds.push(mid);
    mapa[mid] = { meta_id: mid, nota: notaNum, versao_meta: parseInt(item.versao_meta, 10) > 0 ? parseInt(item.versao_meta, 10) : 1 };
  });
  return ordemIds.map(function (mid) { return mapa[mid]; });
}

/**
 * Motor determinístico GAS (servidor + espelhado no cliente).
 * - T_inicial: calculado sobre as metas ativas usando nivel_inicial (-2, -1 ou 0).
 * - Denominador n na data t: metas ativas que já receberam >= 1 resposta até t.
 *   Meta criada depois ou nunca respondida até t fica fora do n (nivel_inicial NÃO entra como resposta falsa).
 *   Meta já iniciada e pulada em t entra com ultimaNotaConhecida (repetida_anterior: true, parcial: true).
 */
function _gasCalcularSerie_(planoRow, respostasRows, hojeIso) {
  var metasTodas = _gasParseMetas_(planoRow.metas_json);
  var metasAtivas = metasTodas.filter(function (m) { return m.ativa; });
  var k = metasAtivas.length;
  var somaIni = metasAtivas.reduce(function (acc, m) { return acc + m.nivel_inicial; }, 0);
  var tInicial = k > 0 ? _gasTScore_(somaIni, k) : null;

  var listaResp = Array.isArray(respostasRows) ? respostasRows : [];
  var excluidasCount = listaResp.filter(function (r) { return !!r.apagado_em; }).length;
  var ativasResp = listaResp.filter(function (r) { return !r.apagado_em; }).slice().sort(function (a, b) {
    var ka = String(a.respondido_em || a.data || '') + '|' + String(a.id || '');
    var kb = String(b.respondido_em || b.data || '') + '|' + String(b.id || '');
    return ka < kb ? -1 : (ka > kb ? 1 : 0);
  });

  var ultimaNota = {};
  var primeiraVezRespondida = {};
  var pontos = [];
  var tAnterior = null;

  ativasResp.forEach(function (r) {
    var dedup = _gasDeduplicarNotas_(r.notas_json);
    var noEnvio = {}, versaoNoEnvio = {};
    dedup.forEach(function (d) {
      noEnvio[d.meta_id] = d.nota;
      versaoNoEnvio[d.meta_id] = d.versao_meta;
    });
    var antesEnvio = {};
    metasAtivas.forEach(function (m) {
      if (ultimaNota[m.id] !== undefined) antesEnvio[m.id] = ultimaNota[m.id];
    });
    metasAtivas.forEach(function (m) {
      if (Object.prototype.hasOwnProperty.call(noEnvio, m.id)) {
        ultimaNota[m.id] = noEnvio[m.id];
        primeiraVezRespondida[m.id] = true;
      }
    });

    var soma = 0, n = 0, respondidasAtivas = 0, temCarry = false, detalhes = [];
    metasAtivas.forEach(function (m) {
      var veio = Object.prototype.hasOwnProperty.call(noEnvio, m.id);
      if (veio) {
        respondidasAtivas++;
        var nota = noEnvio[m.id];
        soma += nota;
        n++;
        var refAnt = antesEnvio[m.id] !== undefined ? antesEnvio[m.id] : m.nivel_inicial;
        detalhes.push({
          meta_id: m.id, ordem: m.ordem, nota: nota, respondida: true, repetida_anterior: false,
          versao_meta: versaoNoEnvio[m.id] || m.versao_atual || 1,
          nivel_rotulo: GAS_NIVEIS_ROTULO[String(nota)] || '',
          diff_inicio: nota - m.nivel_inicial,
          movimento_inicio: _gasMovimento_(nota, m.nivel_inicial),
          diff_anterior: nota - refAnt,
          movimento_anterior: _gasMovimento_(nota, refAnt)
        });
      } else if (ultimaNota[m.id] !== undefined) {
        temCarry = true;
        var notaAnt = ultimaNota[m.id];
        soma += notaAnt;
        n++;
        detalhes.push({
          meta_id: m.id, ordem: m.ordem, nota: notaAnt, respondida: false, repetida_anterior: true,
          versao_meta: m.versao_atual || 1,
          nivel_rotulo: GAS_NIVEIS_ROTULO[String(notaAnt)] || '',
          diff_inicio: notaAnt - m.nivel_inicial,
          movimento_inicio: _gasMovimento_(notaAnt, m.nivel_inicial),
          diff_anterior: 0,
          movimento_anterior: 'Manteve'
        });
      }
    });

    if (n <= 0) return;
    var t = _gasTScore_(soma, n);
    var parcial = temCarry || (respondidasAtivas < k);
    var deltaIni = tInicial !== null ? (t - tInicial) : null;
    var deltaAnt = tAnterior !== null ? (t - tAnterior) : null;
    tAnterior = t;
    pontos.push({
      id: String(r.id || ''),
      data: String(r.data || '').slice(0, 10),
      respondido_em: String(r.respondido_em || ''),
      origem: r.origem === 'profissional' ? 'profissional' : 'paciente',
      sessao_id: String(r.sessao_id || ''),
      observacao_prof: String(r.observacao_prof || ''),
      n: n,
      soma: soma,
      t_score: t,
      delta_inicial: deltaIni,
      delta_anterior: deltaAnt,
      parcial: parcial,
      tem_carry_forward: temCarry,
      respondidas_count: respondidasAtivas,
      metas: detalhes
    });
  });

  var ultimo = pontos.length ? pontos[pontos.length - 1] : null;
  var tAtual = ultimo ? ultimo.t_score : null;
  var deltaT = (tAtual !== null && tInicial !== null) ? (tAtual - tInicial) : null;
  var faixa = _gasFaixaContextual_(tAtual, deltaT, planoRow.data_alvo, hojeIso);

  var qualquerRespostaPorMeta = {};
  ativasResp.forEach(function (r) {
    _gasDeduplicarNotas_(r.notas_json).forEach(function (d) { qualquerRespostaPorMeta[d.meta_id] = true; });
  });

  var estadoMetas = metasAtivas.map(function (m) {
    var tem = ultimaNota[m.id] !== undefined;
    var notaAtual = tem ? ultimaNota[m.id] : null;
    var detUlt = ultimo ? (ultimo.metas.filter(function (x) { return x.meta_id === m.id; })[0] || null) : null;
    return {
      id: m.id,
      ordem: m.ordem,
      titulo: m.titulo,
      nivel_inicial: m.nivel_inicial,
      tem_respostas: !!qualquerRespostaPorMeta[m.id],
      nota_atual: notaAtual,
      nivel_rotulo: tem ? (GAS_NIVEIS_ROTULO[String(notaAtual)] || '') : 'Sem avaliação',
      diff_inicio: tem ? (notaAtual - m.nivel_inicial) : null,
      movimento_inicio: tem ? _gasMovimento_(notaAtual, m.nivel_inicial) : '',
      movimento_anterior: detUlt ? detUlt.movimento_anterior : '',
      repetida_anterior: detUlt ? detUlt.repetida_anterior : false
    };
  });

  var analise = null;
  if (planoRow.analise_json) {
    try {
      var aj = typeof planoRow.analise_json === 'object' ? planoRow.analise_json : JSON.parse(String(planoRow.analise_json));
      if (aj && typeof aj === 'object' && aj.sintese_geral) analise = aj;
    } catch (eA) { analise = null; }
  }
  var analiseDesatualizada = !!(analise && ultimo && String(analise.ultimo_envio_id || '') !== String(ultimo.id));

  return {
    t_inicial: tInicial,
    t_atual: tAtual,
    delta_t: deltaT,
    faixa_codigo: faixa.codigo,
    faixa_rotulo: faixa.rotulo,
    total_avaliacoes: pontos.length,
    respostas_excluidas_count: excluidasCount,
    ultima_data: ultimo ? ultimo.data : '',
    ultimo_envio_id: ultimo ? ultimo.id : '',
    respondido_hoje: !!(hojeIso && pontos.some(function (pt) { return pt.data === hojeIso; })),
    metas_todas: metasTodas,
    metas_ativas: metasAtivas,
    estado_metas: estadoMetas,
    avaliacoes: pontos,
    analise: analise,
    analise_desatualizada: analiseDesatualizada,
    qualquer_resposta_por_meta: qualquerRespostaPorMeta
  };
}

function _gasContarRetencao_(controle, sig) {
  if (!controle) return 0;
  var alvo = _siglaChave_(sig);
  var aba = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  if (!aba) return 0;
  return _ageLer_(aba).filter(function (p) { return _siglaChave_(p.sigla) === alvo; }).length;
}

function _gasMontarPlanoProf_(planoRow, respsDoPlano, hojeIso) {
  var serie = _gasCalcularSerie_(planoRow, respsDoPlano, hojeIso);
  var metasOut = serie.metas_todas.map(function (m) {
    return {
      id: m.id, ordem: m.ordem, titulo: m.titulo, nivel_inicial: m.nivel_inicial,
      n_m2: m.n_m2, n_m1: m.n_m1, n_0: m.n_0, n_p1: m.n_p1, n_p2: m.n_p2,
      ativa: m.ativa, criada_em: m.criada_em, atualizado_em: m.atualizado_em, apagado_em: m.apagado_em,
      versao_atual: m.versao_atual, versoes: m.versoes,
      tem_respostas: !!serie.qualquer_resposta_por_meta[m.id]
    };
  });
  return {
    id: planoRow.id,
    titulo: planoRow.titulo,
    status: GAS_STATUS_VALIDOS.indexOf(planoRow.status) !== -1 ? planoRow.status : 'ativo',
    data_inicio: planoRow.data_inicio || '',
    data_alvo: planoRow.data_alvo || '',
    objetivos: planoRow.objetivos || '',
    problemas: planoRow.problemas || '',
    criado_em: planoRow.criado_em || '',
    atualizado_em: planoRow.atualizado_em || '',
    concluido_em: planoRow.concluido_em || '',
    metas: metasOut,
    t_inicial: serie.t_inicial,
    t_atual: serie.t_atual,
    delta_t: serie.delta_t,
    faixa_codigo: serie.faixa_codigo,
    faixa_rotulo: serie.faixa_rotulo,
    total_avaliacoes: serie.total_avaliacoes,
    respostas_excluidas_count: serie.respostas_excluidas_count,
    ultima_data: serie.ultima_data,
    ultimo_envio_id: serie.ultimo_envio_id,
    respondido_hoje: serie.respondido_hoje,
    estado_metas: serie.estado_metas,
    avaliacoes: serie.avaliacoes,
    analise: serie.analise,
    analise_desatualizada: serie.analise_desatualizada
  };
}

function _gasDoPaciente_(controle, sigla, hojeIso) {
  if (!controle) return [];
  var alvo = _siglaChave_(sigla);
  var abaP = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  if (!abaP) return [];
  var planos = _ageLer_(abaP).filter(function (p) { return _siglaChave_(p.sigla) === alvo && !p.apagado_em; });
  if (!planos.length) return [];
  var abaR = _ageAba_(controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
  var respsPorPlano = {};
  if (abaR) {
    _ageLer_(abaR).forEach(function (r) {
      if (_siglaChave_(r.sigla) !== alvo) return;
      (respsPorPlano[r.plano_id] = respsPorPlano[r.plano_id] || []).push(r);
    });
  }
  return planos.map(function (p) {
    return _gasMontarPlanoProf_(p, respsPorPlano[p.id] || [], hojeIso);
  }).sort(function (a, b) {
    var oa = a.status === 'ativo' ? 0 : (a.status === 'concluido' ? 1 : 2);
    var ob = b.status === 'ativo' ? 0 : (b.status === 'concluido' ? 1 : 2);
    if (oa !== ob) return oa - ob;
    return String(b.atualizado_em || b.criado_em).localeCompare(String(a.atualizado_em || a.criado_em));
  });
}

/** Resumo leve por sigla para o atalho global "Metas Terapêuticas" no Início do profissional (zero chamada extra). */
function _gasDoInicio_(controle, hojeIso) {
  var mapa = {};
  if (!controle) return mapa;
  var abaP = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  if (!abaP) return mapa;
  var planos = _ageLer_(abaP).filter(function (p) { return !p.apagado_em; });
  if (!planos.length) return mapa;
  var abaR = _ageAba_(controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
  var respsPorPlano = {};
  if (abaR) {
    _ageLer_(abaR).forEach(function (r) {
      (respsPorPlano[r.plano_id] = respsPorPlano[r.plano_id] || []).push(r);
    });
  }
  planos.forEach(function (p) {
    var sig = _siglaChave_(p.sigla);
    if (!sig) return;
    var serie = _gasCalcularSerie_(p, respsPorPlano[p.id] || [], hojeIso);
    var ultimos5 = serie.avaliacoes.slice(-5).map(function (pt) { return { data: pt.data, t_score: pt.t_score, parcial: pt.parcial }; });
    (mapa[sig] = mapa[sig] || []).push({
      id: p.id,
      titulo: p.titulo,
      status: GAS_STATUS_VALIDOS.indexOf(p.status) !== -1 ? p.status : 'ativo',
      data_inicio: p.data_inicio || '',
      data_alvo: p.data_alvo || '',
      metas_ativas_count: serie.metas_ativas.length,
      t_inicial: serie.t_inicial,
      t_atual: serie.t_atual,
      delta_t: serie.delta_t,
      faixa_codigo: serie.faixa_codigo,
      faixa_rotulo: serie.faixa_rotulo,
      total_avaliacoes: serie.total_avaliacoes,
      ultima_data: serie.ultima_data,
      ultimos_t: ultimos5
    });
  });
  return mapa;
}

/** Resumo higienizado para o cartão no Início do paciente (zero objetivos/problemas/análise/T-Score). */
function _gasResumoInicioPaciente_(controle, sigla, hojeIso) {
  if (!controle) return null;
  var alvo = _siglaChave_(sigla);
  var abaP = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  if (!abaP) return null;
  var ativos = _ageLer_(abaP).filter(function (p) { return _siglaChave_(p.sigla) === alvo && !p.apagado_em && p.status === 'ativo'; });
  if (!ativos.length) return null;
  var abaR = _ageAba_(controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
  var respHoje = {};
  if (abaR) {
    _ageLer_(abaR).forEach(function (r) {
      if (_siglaChave_(r.sigla) === alvo && !r.apagado_em && String(r.data || '').slice(0, 10) === hojeIso) respHoje[r.plano_id] = true;
    });
  }
  var totalMetas = 0;
  ativos.forEach(function (p) { totalMetas += _gasParseMetas_(p.metas_json).filter(function (m) { return m.ativa; }).length; });
  return {
    planos_ativos: ativos.length,
    total_metas: totalMetas,
    titulo_principal: String(ativos[0].titulo || '').trim(),
    respondido_hoje: ativos.every(function (p) { return !!respHoje[p.id]; })
  };
}

/** Se o paciente não tiver mais nenhum plano GAS ativo, encerra lembretes ativos do tipo `metas`. */
function _gasEncerrarLembretesSeSemAtivo_(controle, sigla, agoraCarimbo) {
  var alvo = _siglaChave_(sigla);
  var abaP = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  var aindaTemAtivo = abaP ? _ageLer_(abaP).some(function (p) {
    return _siglaChave_(p.sigla) === alvo && !p.apagado_em && p.status === 'ativo';
  }) : false;
  if (aindaTemAtivo) return false;
  var abaL = _lembretesAba_(controle, false);
  if (!abaL) return false;
  var encerrou = false;
  _lembretesLer_(abaL).forEach(function (item) {
    if (_siglaChave_(item.sigla) === alvo && item.tipo === 'metas' && _lemAtivo_(item)) {
      _lembreteGravar_(abaL, item.__linha, { ativo: 'Nao', encerrado_em: agoraCarimbo, atualizado_em: agoraCarimbo });
      encerrou = true;
    }
  });
  return encerrou;
}

function _gasFecharRespostaProf_(alvo, agora, extra) {
  var resp = {
    ok: true,
    planos_gas: _gasDoPaciente_(alvo.controle, alvo.sigla, agora.data),
    resumo_inicio: _gasDoInicio_(alvo.controle, agora.data)[_siglaChave_(alvo.sigla)] || [],
    lembretes: _lembretesDoPaciente_(alvo.controle, alvo.sigla, agora.data)
  };
  if (extra) { for (var k in extra) resp[k] = extra[k]; }
  return resp;
}

/**
 * 21.6 (2A): cria, edita, duplica, altera status (ativo | concluido | arquivado) ou exclui logicamente um plano GAS.
 * - Exige 1..5 metas ativas com título (1..255), nivel_inicial in {-2,-1,0} e os 5 níveis descritivos preenchidos.
 * - Preserva ordem explícita 1..5, trava nivel_inicial após a meta receber respostas e grava histórico em `versoes`
 *   quando o texto de uma meta já respondida é alterado.
 * - Bloqueia edição de plano concluído/arquivado e encerra lembretes `metas` quando não resta plano ativo.
 */
function profSalvarPlanoGas(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  var agora = _lemAgora_();
  var operacao = String(d.operacao || 'salvar').trim();
  var abaP = _ageAba_(alvo.controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, true);
  var todosPlanos = _ageLer_(abaP);

  if (operacao === 'duplicar') {
    if (!_gasIdValido_(d.origem_id) || !_gasIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
    var dupJa = todosPlanos.filter(function (x) { return x.id === String(d.id).trim(); })[0];
    if (dupJa) {
      if (_siglaChave_(dupJa.sigla) !== sig) return { ok: false, erro: 'Identificador inválido.' };
      return _gasFecharRespostaProf_(alvo, agora, { duplicado: true, plano_id: dupJa.id });
    }
    var orig = todosPlanos.filter(function (x) { return x.id === String(d.origem_id).trim() && _siglaChave_(x.sigla) === sig && !x.apagado_em; })[0];
    if (!orig) return { ok: false, erro: 'Plano original não encontrado.' };
    var metasOrig = _gasParseMetas_(orig.metas_json).filter(function (m) { return m.ativa; });
    var inicioDup = String(d.data_inicio || agora.data).trim();
    if (_lemDia_(inicioDup) === null) inicioDup = agora.data;
    var alvoDup = String(d.data_alvo || '').trim();
    if (alvoDup && (_lemDia_(alvoDup) === null || _lemDia_(alvoDup) < _lemDia_(inicioDup))) alvoDup = '';
    var metasClonadas = metasOrig.slice(0, 5).map(function (m, idx) {
      return {
        id: String(d.id).trim().slice(0, 48) + '-m' + (idx + 1),
        ordem: idx + 1,
        titulo: m.titulo,
        nivel_inicial: m.nivel_inicial,
        n_m2: m.n_m2, n_m1: m.n_m1, n_0: m.n_0, n_p1: m.n_p1, n_p2: m.n_p2,
        ativa: true,
        criada_em: agora.carimbo,
        atualizado_em: agora.carimbo,
        apagado_em: '',
        versao_atual: 1,
        versoes: []
      };
    });
    var titDup = _gasTxt_(d.titulo || (orig.titulo + ' (cópia)'), 255, false);
    _ageGravar_(abaP, COLUNAS_PLANOS_GAS, 0, {
      id: String(d.id).trim(),
      sigla: alvo.sigla,
      titulo: titDup,
      status: 'ativo',
      data_inicio: inicioDup,
      data_alvo: alvoDup,
      objetivos: orig.objetivos || '',
      problemas: orig.problemas || '',
      metas_json: JSON.stringify(metasClonadas),
      analise_json: '',
      criado_em: agora.carimbo,
      atualizado_em: agora.carimbo,
      concluido_em: '',
      apagado_em: ''
    });
    return _gasFecharRespostaProf_(alvo, agora, { plano_id: String(d.id).trim() });
  }

  if (!_gasIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var idPlano = String(d.id).trim();
  var existente = todosPlanos.filter(function (x) { return x.id === idPlano; })[0] || null;
  if (existente && (_siglaChave_(existente.sigla) !== sig || existente.apagado_em)) {
    return { ok: false, erro: 'Plano de metas não encontrado.' };
  }

  if (operacao === 'excluir') {
    if (!existente) return { ok: false, erro: 'Plano de metas não encontrado.' };
    _ageGravar_(abaP, COLUNAS_PLANOS_GAS, existente.__linha, { apagado_em: agora.carimbo, atualizado_em: agora.carimbo });
    var lemEncEx = _gasEncerrarLembretesSeSemAtivo_(alvo.controle, alvo.sigla, agora.carimbo);
    return _gasFecharRespostaProf_(alvo, agora, { lembretes_encerrados: lemEncEx });
  }

  if (operacao === 'status') {
    if (!existente) return { ok: false, erro: 'Plano de metas não encontrado.' };
    var novoSt = String(d.status || '').trim();
    if (GAS_STATUS_VALIDOS.indexOf(novoSt) === -1) return { ok: false, erro: 'Status do plano inválido.' };
    var camposSt = {
      status: novoSt,
      atualizado_em: agora.carimbo,
      concluido_em: novoSt === 'ativo' ? '' : (existente.concluido_em || agora.carimbo)
    };
    _ageGravar_(abaP, COLUNAS_PLANOS_GAS, existente.__linha, camposSt);
    var lemEncSt = novoSt !== 'ativo' ? _gasEncerrarLembretesSeSemAtivo_(alvo.controle, alvo.sigla, agora.carimbo) : false;
    return _gasFecharRespostaProf_(alvo, agora, { plano_id: idPlano, lembretes_encerrados: lemEncSt });
  }

  // operacao === 'salvar' (criar ou editar plano ativo)
  if (existente && existente.status && existente.status !== 'ativo') {
    return { ok: false, erro: 'Este plano já foi concluído ou arquivado e não pode ser editado.' };
  }

  var titulo = _gasTxt_(d.titulo, 255, false);
  if (!titulo) return { ok: false, erro: 'Informe o título do plano de metas.' };
  var dataInicio = String(d.data_inicio || '').trim();
  if (_lemDia_(dataInicio) === null) return { ok: false, erro: 'Informe uma data de início válida.' };
  var dataAlvo = String(d.data_alvo || '').trim();
  if (dataAlvo) {
    if (_lemDia_(dataAlvo) === null || _lemDia_(dataAlvo) < _lemDia_(dataInicio)) {
      return { ok: false, erro: 'A data-alvo prevista não pode ser anterior à data de início.' };
    }
  }
  var objetivos = _gasTxt_(d.objetivos, 4000, true);
  var problemas = _gasTxt_(d.problemas, 4000, true);

  var metasIn = Array.isArray(d.metas) ? d.metas : [];
  if (metasIn.length < 1 || metasIn.length > 5) {
    return { ok: false, erro: 'O plano deve ter entre 1 e 5 metas ativas.' };
  }

  var metasAntigas = existente ? _gasParseMetas_(existente.metas_json) : [];
  var mapaAntigas = {};
  metasAntigas.forEach(function (m) { mapaAntigas[m.id] = m; });

  var respondidasMap = {};
  if (existente) {
    var abaR = _ageAba_(alvo.controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
    if (abaR) {
      _ageLer_(abaR).forEach(function (r) {
        if (r.plano_id !== idPlano || r.apagado_em) return;
        _gasDeduplicarNotas_(r.notas_json).forEach(function (n) { respondidasMap[n.meta_id] = true; });
      });
    }
  }

  var idsVistos = {}, metasFinais = [];
  for (var i = 0; i < metasIn.length; i++) {
    var mIn = metasIn[i] && typeof metasIn[i] === 'object' ? metasIn[i] : {};
    var mid = String(mIn.id || (idPlano.slice(0, 48) + '-m' + (i + 1))).trim();
    if (!_gasMetaIdValido_(mid) || idsVistos[mid]) return { ok: false, erro: 'Identificador de meta inválido ou duplicado.' };
    idsVistos[mid] = true;

    var mTit = _gasTxt_(mIn.titulo, 255, false);
    var nm2 = _gasTxt_(mIn.n_m2, 500, false);
    var nm1 = _gasTxt_(mIn.n_m1, 500, false);
    var n0 = _gasTxt_(mIn.n_0, 500, false);
    var np1 = _gasTxt_(mIn.n_p1, 500, false);
    var np2 = _gasTxt_(mIn.n_p2, 500, false);
    if (!mTit || !nm2 || !nm1 || !n0 || !np1 || !np2) {
      return { ok: false, erro: 'Preencha o título e os 5 níveis descritivos de todas as metas.' };
    }
    var niRaw = mIn.nivel_inicial;
    if (niRaw === '' || niRaw === null || niRaw === undefined || !Number.isInteger(Number(niRaw)) || [-2, -1, 0].indexOf(Number(niRaw)) === -1) {
      return { ok: false, erro: 'O nível de partida deve ser -2, -1 ou 0.' };
    }
    var ni = Number(niRaw);
    var mOld = mapaAntigas[mid] || null;
    var versaoAtual = mOld ? (mOld.versao_atual || 1) : 1;
    var versoes = mOld && Array.isArray(mOld.versoes) ? mOld.versoes.slice() : [];

    if (mOld && respondidasMap[mid]) {
      if (ni !== mOld.nivel_inicial) {
        return { ok: false, erro: 'O nível de partida de uma meta já avaliada não pode ser alterado.' };
      }
      var textoMudou = mTit !== mOld.titulo || nm2 !== mOld.n_m2 || nm1 !== mOld.n_m1 || n0 !== mOld.n_0 || np1 !== mOld.n_p1 || np2 !== mOld.n_p2;
      if (textoMudou) {
        versoes.push({
          versao: versaoAtual,
          alterado_em: agora.carimbo,
          titulo: mOld.titulo,
          n_m2: mOld.n_m2, n_m1: mOld.n_m1, n_0: mOld.n_0, n_p1: mOld.n_p1, n_p2: mOld.n_p2
        });
        versaoAtual++;
      }
    }

    metasFinais.push({
      id: mid,
      ordem: i + 1,
      titulo: mTit,
      nivel_inicial: ni,
      n_m2: nm2, n_m1: nm1, n_0: n0, n_p1: np1, n_p2: np2,
      ativa: true,
      criada_em: mOld ? (mOld.criada_em || agora.carimbo) : agora.carimbo,
      atualizado_em: agora.carimbo,
      apagado_em: '',
      versao_atual: versaoAtual,
      versoes: versoes
    });
  }

  // Metas anteriores removidas na edição recebem exclusão lógica (preservando rastro CFP e recalculando leituras ativas)
  metasAntigas.forEach(function (mOld) {
    if (idsVistos[mOld.id]) return;
    metasFinais.push({
      id: mOld.id,
      ordem: mOld.ordem,
      titulo: mOld.titulo,
      nivel_inicial: mOld.nivel_inicial,
      n_m2: mOld.n_m2, n_m1: mOld.n_m1, n_0: mOld.n_0, n_p1: mOld.n_p1, n_p2: mOld.n_p2,
      ativa: false,
      criada_em: mOld.criada_em || agora.carimbo,
      atualizado_em: agora.carimbo,
      apagado_em: mOld.apagado_em || agora.carimbo,
      versao_atual: mOld.versao_atual || 1,
      versoes: mOld.versoes || []
    });
  });

  if (existente) {
    _ageGravar_(abaP, COLUNAS_PLANOS_GAS, existente.__linha, {
      titulo: titulo,
      data_inicio: dataInicio,
      data_alvo: dataAlvo,
      objetivos: objetivos,
      problemas: problemas,
      metas_json: JSON.stringify(metasFinais),
      atualizado_em: agora.carimbo
    });
  } else {
    _ageGravar_(abaP, COLUNAS_PLANOS_GAS, 0, {
      id: idPlano,
      sigla: alvo.sigla,
      titulo: titulo,
      status: 'ativo',
      data_inicio: dataInicio,
      data_alvo: dataAlvo,
      objetivos: objetivos,
      problemas: problemas,
      metas_json: JSON.stringify(metasFinais),
      analise_json: '',
      criado_em: agora.carimbo,
      atualizado_em: agora.carimbo,
      concluido_em: '',
      apagado_em: ''
    });
  }
  return _gasFecharRespostaProf_(alvo, agora, { plano_id: idPlano });
}

/**
 * 21.6 (2A): registra avaliação colaborativa em sessão pelo profissional (`origem: 'profissional'`)
 * ou realiza exclusão lógica auditada de uma resposta (`apagar_id`).
 */
function profRegistrarRespostaGas(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  var agora = _lemAgora_();
  var abaP = _ageAba_(alvo.controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  if (!abaP) return { ok: false, erro: 'Plano de metas não encontrado.' };

  if (d.apagar_id) {
    if (!_gasIdValido_(d.apagar_id)) return { ok: false, erro: 'Parametros incompletos' };
    var abaRDel = _ageAba_(alvo.controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
    var rowDel = abaRDel ? _ageLer_(abaRDel).filter(function (r) { return r.id === String(d.apagar_id).trim() && _siglaChave_(r.sigla) === sig; })[0] : null;
    if (!rowDel) return { ok: false, erro: 'Avaliação não encontrada.' };
    if (!rowDel.apagado_em) {
      _ageGravar_(abaRDel, COLUNAS_RESPOSTAS_GAS, rowDel.__linha, { apagado_em: agora.carimbo, apagado_por: 'profissional' });
    }
    return _gasFecharRespostaProf_(alvo, agora, { apagado_id: rowDel.id });
  }

  var idEnvio = String(d.id || d.id_envio || '').trim();
  if (!_gasIdValido_(idEnvio) || !_gasIdValido_(d.plano_id)) return { ok: false, erro: 'Parametros incompletos' };
  var plano = _ageLer_(abaP).filter(function (p) { return p.id === String(d.plano_id).trim() && _siglaChave_(p.sigla) === sig && !p.apagado_em; })[0];
  if (!plano) return { ok: false, erro: 'Plano de metas não encontrado.' };
  if (plano.status !== 'ativo') return { ok: false, codigo: 'plano_encerrado', erro: 'Este plano de metas já foi concluído.' };

  var abaR = _ageAba_(alvo.controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, true);
  var ja = _ageLer_(abaR).filter(function (r) { return r.id === idEnvio; })[0];
  if (ja) {
    if (_siglaChave_(ja.sigla) !== sig) return { ok: false, erro: 'Identificador inválido.' };
    return _gasFecharRespostaProf_(alvo, agora, { duplicado: true, envio_id: idEnvio });
  }

  var metasAtivas = _gasParseMetas_(plano.metas_json).filter(function (m) { return m.ativa; });
  var mapaMetas = {};
  metasAtivas.forEach(function (m) { mapaMetas[m.id] = m; });

  var dedup = _gasDeduplicarNotas_(d.respostas).filter(function (x) { return !!mapaMetas[x.meta_id]; }).map(function (x) {
    return { meta_id: x.meta_id, nota: x.nota, versao_meta: mapaMetas[x.meta_id].versao_atual || 1 };
  });
  if (!dedup.length) return { ok: false, erro: 'Responda pelo menos uma meta para registrar.' };

  var dataAval = String(d.data || agora.data).trim();
  if (_lemDia_(dataAval) === null) dataAval = agora.data;
  var isoResp = dataAval === agora.data ? _gasAgoraIso_() : (dataAval + 'T12:00:00');
  var sessaoId = d.sessao_id && _ageIdValido_(d.sessao_id) ? String(d.sessao_id).trim() : '';
  var obsProf = _gasTxt_(d.observacao_prof, 1000, true);

  _ageGravar_(abaR, COLUNAS_RESPOSTAS_GAS, 0, {
    id: idEnvio,
    plano_id: plano.id,
    sigla: alvo.sigla,
    data: dataAval,
    respondido_em: isoResp,
    origem: 'profissional',
    sessao_id: sessaoId,
    notas_json: JSON.stringify(dedup),
    observacao_prof: obsProf,
    apagado_em: '',
    apagado_por: ''
  });
  _ageGravar_(abaP, COLUNAS_PLANOS_GAS, plano.__linha, { atualizado_em: agora.carimbo });
  if (dataAval === agora.data) _lembretesCumprir_(alvo.profissionalId, alvo.sigla, 'metas', '');
  return _gasFecharRespostaProf_(alvo, agora, { envio_id: idEnvio, plano_id: plano.id });
}

/**
 * 21.6 (2A): leitura higienizada para o paciente autenticado (blindagem LGPD).
 * JAMAIS serializa `objetivos`, `problemas`, `analise_json`, `observacao_prof` nem números de T-Score/alertas clínicos.
 */
function lerMinhasMetas(sigla) {
  var paciente = buscarPaciente(sigla);
  if (!paciente || !_estaAtivo_(paciente.ativo)) return { ok: false, erro: 'Paciente nao encontrado' };
  var controle = abrirControleDoProfissional(paciente.__profissional_id);
  var hoje = _lemAgora_().data;
  if (!controle) return { ok: true, hoje: hoje, planos: [] };
  var alvo = _siglaChave_(sigla);
  var abaP = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  if (!abaP) return { ok: true, hoje: hoje, planos: [] };
  var ativos = _ageLer_(abaP).filter(function (p) { return _siglaChave_(p.sigla) === alvo && !p.apagado_em && p.status === 'ativo'; });
  if (!ativos.length) return { ok: true, hoje: hoje, planos: [] };

  var abaR = _ageAba_(controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
  var respsPorPlano = {};
  if (abaR) {
    _ageLer_(abaR).forEach(function (r) {
      if (_siglaChave_(r.sigla) !== alvo || r.apagado_em) return;
      (respsPorPlano[r.plano_id] = respsPorPlano[r.plano_id] || []).push(r);
    });
  }

  var planosPac = ativos.map(function (p) {
    var metasAtivas = _gasParseMetas_(p.metas_json).filter(function (m) { return m.ativa; });
    var resps = (respsPorPlano[p.id] || []).slice().sort(function (a, b) {
      var ka = String(a.respondido_em || a.data || '') + '|' + String(a.id || '');
      var kb = String(b.respondido_em || b.data || '') + '|' + String(b.id || '');
      return ka < kb ? -1 : (ka > kb ? 1 : 0);
    });
    var respondidoHoje = resps.some(function (r) { return String(r.data || '').slice(0, 10) === hoje; });

    var metasOut = metasAtivas.map(function (m) {
      var textosNiveis = [m.n_m2, m.n_m1, m.n_0, m.n_p1, m.n_p2];
      var pontosDegrau = [];
      resps.forEach(function (r) {
        var achou = _gasDeduplicarNotas_(r.notas_json).filter(function (x) { return x.meta_id === m.id; })[0];
        if (!achou) return;
        var idxOpcao = achou.nota + 2; // 0..4 (degrau 1..5 sem expor números -2..+2)
        pontosDegrau.push({
          data: String(r.data || '').slice(0, 10),
          degrau: idxOpcao + 1,
          texto: textosNiveis[idxOpcao] || ''
        });
      });
      return {
        id: m.id,
        ordem: m.ordem,
        titulo: m.titulo,
        degrau_partida: m.nivel_inicial + 3, // 1..3 (onde 3 = meta combinada)
        degrau_meta: 3,
        opcoes: textosNiveis.map(function (txt, idx) { return { opcao: idx, texto: txt }; }),
        evolucao: pontosDegrau
      };
    });

    return {
      id: p.id,
      titulo: p.titulo,
      data_inicio: p.data_inicio || '',
      data_alvo: p.data_alvo || '',
      respondido_hoje: respondidoHoje,
      total_registros: resps.length,
      metas: metasOut
    };
  });

  return { ok: true, hoje: hoje, planos: planosPac };
}

/**
 * 21.6 (2A): grava autoavaliação do paciente autenticado (`origem: 'paciente'`).
 * Bloqueia envio em plano concluído/arquivado, exige >= 1 meta respondida, deduplica por meta_id e cumpre lembrete `metas`.
 */
function salvarRespostaGas(sigla, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var paciente = buscarPaciente(sigla);
  if (!paciente || !_estaAtivo_(paciente.ativo)) return { ok: false, erro: 'Paciente nao encontrado' };
  var controle = abrirControleDoProfissional(paciente.__profissional_id);
  if (!controle) return { ok: false, erro: 'Controle do profissional não encontrada.' };
  var alvo = _siglaChave_(sigla);
  var idEnvio = String(d.id_envio || d.id || '').trim();
  if (!_gasIdValido_(idEnvio) || !_gasIdValido_(d.plano_id)) return { ok: false, erro: 'Parametros incompletos' };

  var abaP = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  var plano = abaP ? _ageLer_(abaP).filter(function (p) { return p.id === String(d.plano_id).trim() && _siglaChave_(p.sigla) === alvo && !p.apagado_em; })[0] : null;
  if (!plano) return { ok: false, erro: 'Plano de metas não encontrado.' };
  if (plano.status !== 'ativo') return { ok: false, codigo: 'plano_encerrado', erro: 'Este plano de metas já foi concluído.' };

  var abaR = _ageAba_(controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, true);
  var ja = _ageLer_(abaR).filter(function (r) { return r.id === idEnvio; })[0];
  if (ja) {
    if (_siglaChave_(ja.sigla) !== alvo) return { ok: false, erro: 'Identificador inválido.' };
    var lidoDup = lerMinhasMetas(sigla);
    lidoDup.duplicado = true;
    return lidoDup;
  }

  var metasAtivas = _gasParseMetas_(plano.metas_json).filter(function (m) { return m.ativa; });
  var mapaMetas = {};
  metasAtivas.forEach(function (m) { mapaMetas[m.id] = m; });

  var dedup = _gasDeduplicarNotas_(d.respostas).filter(function (x) { return !!mapaMetas[x.meta_id]; }).map(function (x) {
    return { meta_id: x.meta_id, nota: x.nota, versao_meta: mapaMetas[x.meta_id].versao_atual || 1 };
  });
  if (!dedup.length) return { ok: false, erro: 'Responda pelo menos uma meta para registrar.' };

  var agora = _lemAgora_();
  _ageGravar_(abaR, COLUNAS_RESPOSTAS_GAS, 0, {
    id: idEnvio,
    plano_id: plano.id,
    sigla: String(paciente.sigla).trim(),
    data: agora.data,
    respondido_em: _gasAgoraIso_(),
    origem: 'paciente',
    sessao_id: '',
    notas_json: JSON.stringify(dedup),
    observacao_prof: '',
    apagado_em: '',
    apagado_por: ''
  });
  _ageGravar_(abaP, COLUNAS_PLANOS_GAS, plano.__linha, { atualizado_em: agora.carimbo });
  _lembretesCumprir_(paciente.__profissional_id, sigla, 'metas', '');

  var atualizado = lerMinhasMetas(sigla);
  atualizado.envio_id = idEnvio;
  return atualizado;
}

/**
 * 21.6 (2A): assistente IA SMART (`⚡`, gemini-3.5-flash-lite + responseJsonSchema) para sugerir
 * 3 a 5 metas do plano (`escopo: 'plano'`) ou os 5 níveis de 1 meta (`escopo: 'niveis'`).
 * Segue Bard-Pondarré et al. (2023, Tabela II): 1ª pessoa observável e variação de 1 única dimensão mensurável.
 * Devolve apenas rascunho para revisão humana obrigatória (nunca grava na planilha).
 */
function profSugerirMetasGas(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var escopo = d.escopo === 'niveis' ? 'niveis' : 'plano';
  var objetivos = _gasTxt_(d.objetivos, 3000, true);
  var problemas = _gasTxt_(d.problemas, 3000, true);
  var tituloPlano = _gasTxt_(d.titulo_plano, 255, false);
  var tituloMeta = _gasTxt_(d.titulo_meta, 255, false);
  var dataInicio = String(d.data_inicio || '').trim();
  var dataAlvo = String(d.data_alvo || '').trim();

  if (escopo === 'niveis' && !tituloMeta) {
    return { ok: false, erro: 'Informe o título da meta antes de sugerir os 5 níveis com IA.' };
  }
  if (escopo === 'plano' && !objetivos && !problemas && !tituloPlano) {
    return { ok: false, erro: 'Preencha os objetivos gerais ou a lista de problemas para sugerir metas com IA.' };
  }

  var niSug = [-2, -1, 0].indexOf(Number(d.nivel_inicial)) !== -1 ? Number(d.nivel_inicial) : -2;
  var instrucao = [
    'Você é um psicólogo clínico especialista em Terapia Cognitivo-Comportamental (TCC) e Goal Attainment Scaling (GAS — Kiresuk & Sherman, 1968; Turner-Stokes, 2009; Bard-Pondarré et al., 2023).',
    escopo === 'niveis'
      ? 'Elabore os 5 níveis descritivos (-2, -1, 0, +1, +2) em português do Brasil para a meta informada.'
      : 'Sugira entre 3 e 5 metas terapêuticas SMART em português do Brasil, cada uma com seus 5 níveis descritivos (-2, -1, 0, +1, +2).',
    'Regras metodológicas estritas (Tabela II de Bard-Pondarré et al., 2023):',
    '1. Escreva TODAS as descrições dos níveis em 1ª pessoa do singular, de forma concreta, comportamental e diretamente observável pelo paciente no cotidiano (ex.: "Consigo...", "Realizo...", "Não consigo...").',
    '2. REGRA DE UMA ÚNICA DIMENSÃO POR META: entre os níveis -2 e +2 de uma mesma meta, varie APENAS UMA variável mensurável (somente frequência semanal, OU somente duração, OU somente grau de autonomia/suporte). PROIBIDO misturar duas variáveis mudando ao mesmo tempo.',
    '3. Garanta progressão estritamente crescente e monotônica de -2 (pior desempenho) até +2 (melhor desempenho), SEM lacunas numéricas e SEM sobreposição entre faixas vizinhas.',
    '4. Calibre o nível 0 como o resultado realista esperado ao final do prazo do plano, e o nível +2 como o cenário ideal/aspiracional. Se nivel_inicial for -2, descreva a linha de base atual em -2 e um avanço intermediário em -1; se nivel_inicial for -1, descreva a linha de base atual em -1 e eventual piora/recaída em -2; se nivel_inicial for 0 (meta de manutenção / prevenção de recaída), descreva a manutenção atual em 0, sinais de recaída em -1/-2 e expansão de repertório em +1/+2.',
    '5. Nunca mencione prescrição ou ajuste de medicamentos nem termos diagnósticos estigmatizantes nos textos que o paciente lerá.'
  ].join('\n');

  var itemMetaSchema = {
    type: 'object',
    required: ['titulo', 'nivel_inicial', 'dimensao_variada', 'n_m2', 'n_m1', 'n_0', 'n_p1', 'n_p2'],
    properties: {
      titulo: { type: 'string' },
      nivel_inicial: { type: 'integer' },
      dimensao_variada: { type: 'string' },
      n_m2: { type: 'string' },
      n_m1: { type: 'string' },
      n_0: { type: 'string' },
      n_p1: { type: 'string' },
      n_p2: { type: 'string' }
    }
  };
  var esquema = escopo === 'niveis'
    ? itemMetaSchema
    : { type: 'object', required: ['metas'], properties: { metas: { type: 'array', items: itemMetaSchema } } };

  var entrada = {
    escopo: escopo,
    titulo_plano: tituloPlano,
    data_inicio: dataInicio,
    data_alvo: dataAlvo,
    objetivos_gerais: objetivos,
    lista_problemas: problemas,
    titulo_meta: tituloMeta,
    nivel_inicial_solicitado: niSug
  };

  var resp = _iaChamarGemini_(instrucao, entrada, esquema);
  if (!resp.ok) return resp;

  var validarItem = function (m) {
    if (!m || typeof m !== 'object') return null;
    var tit = _gasTxt_(m.titulo || tituloMeta, 255, false);
    var nm2 = _gasTxt_(m.n_m2, 500, false);
    var nm1 = _gasTxt_(m.n_m1, 500, false);
    var n0 = _gasTxt_(m.n_0, 500, false);
    var np1 = _gasTxt_(m.n_p1, 500, false);
    var np2 = _gasTxt_(m.n_p2, 500, false);
    if (!tit || !nm2 || !nm1 || !n0 || !np1 || !np2) return null;
    var unicos = {};
    [nm2, nm1, n0, np1, np2].forEach(function (t) { unicos[t.toLowerCase()] = true; });
    if (Object.keys(unicos).length < 5) return null; // rejeita níveis duplicados/ambíguos
    var ni = [-2, -1, 0].indexOf(Number(m.nivel_inicial)) !== -1 ? Number(m.nivel_inicial) : niSug;
    return {
      titulo: tit,
      nivel_inicial: escopo === 'niveis' ? niSug : ni,
      dimensao_variada: _gasTxt_(m.dimensao_variada, 120, false),
      n_m2: nm2, n_m1: nm1, n_0: n0, n_p1: np1, n_p2: np2
    };
  };

  if (escopo === 'niveis') {
    var um = validarItem(resp.dados);
    if (!um) return { ok: false, codigo: 'falha_ia', erro: 'A sugestão da IA veio incompleta. Tente novamente.' };
    return { ok: true, escopo: 'niveis', meta: um, requer_revisao: true };
  }

  var listaBruta = Array.isArray(resp.dados.metas) ? resp.dados.metas : [];
  var metasValidas = listaBruta.map(validarItem).filter(Boolean).slice(0, 5);
  if (!metasValidas.length) return { ok: false, codigo: 'falha_ia', erro: 'Não foi possível gerar sugestões válidas agora. Tente novamente.' };
  return { ok: true, escopo: 'plano', metas: metasValidas, requer_revisao: true };
}

function _gasLimparVicioChatbot_(txt) {
  return String(txt || '')
    .replace(/\n*\s*(Se desejar,?\s*posso|Caso queira,?\s*posso|Estou à disposição|Fico à disposição|Posso elaborar)[^\n]*$/gi, '')
    .trim();
}

function _gasNormalizarAnaliseIa_(bruto, ultimoEnvioId, serie, agoraCarimbo) {
  var d = bruto && typeof bruto === 'object' ? bruto : {};
  var sintese = _gasLimparVicioChatbot_(_gasTxt_(d.sintese_geral, 3500, true));
  var tendencias = _gasLimparVicioChatbot_(_gasTxt_(d.tendencias_padroes, 3500, true));
  if (!sintese) return null;
  var porMeta = (Array.isArray(d.analise_por_meta) ? d.analise_por_meta : []).slice(0, 5).map(function (m, idx) {
    return {
      ordem: parseInt(m && m.ordem, 10) || (idx + 1),
      titulo: _gasTxt_(m && m.titulo, 255, false),
      analise: _gasLimparVicioChatbot_(_gasTxt_(m && m.analise, 2000, true))
    };
  }).filter(function (m) { return m.titulo || m.analise; });
  var recs = (Array.isArray(d.recomendacoes_clinicas) ? d.recomendacoes_clinicas : []).slice(0, 6).map(function (r) {
    var ev = String((r && r.nivel_evidencia) || 'A').trim().toUpperCase();
    if (ev !== 'A' && ev !== 'B') ev = 'B';
    return {
      titulo: _gasTxt_(r && r.titulo, 160, false),
      intervencao: _gasLimparVicioChatbot_(_gasTxt_(r && r.intervencao, 1500, true)),
      nivel_evidencia: ev
    };
  }).filter(function (r) { return r.titulo && r.intervencao; });

  return {
    sintese_geral: sintese,
    analise_por_meta: porMeta,
    tendencias_padroes: tendencias,
    recomendacoes_clinicas: recs,
    t_inicial_na_analise: serie ? serie.t_inicial : null,
    t_atual_na_analise: serie ? serie.t_atual : null,
    delta_t_na_analise: serie ? serie.delta_t : null,
    ultimo_envio_id: String(ultimoEnvioId || ''),
    gerada_em: agoraCarimbo
  };
}

function _gasPersistirAnaliseBatch_(controle, sig, planoId, ultimoEnvioId, dadosJson) {
  var abaP = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  if (!abaP) return { ok: false, erro: 'Plano de metas não encontrado.' };
  var plano = _ageLer_(abaP).filter(function (p) { return p.id === planoId && _siglaChave_(p.sigla) === sig && !p.apagado_em; })[0];
  if (!plano) return { ok: false, erro: 'Plano de metas não encontrado.' };
  var abaR = _ageAba_(controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
  var resps = abaR ? _ageLer_(abaR).filter(function (r) { return r.plano_id === planoId && _siglaChave_(r.sigla) === sig; }) : [];
  var agora = _lemAgora_();
  var serie = _gasCalcularSerie_(plano, resps, agora.data);
  var analise = _gasNormalizarAnaliseIa_(dadosJson, ultimoEnvioId || serie.ultimo_envio_id, serie, agora.carimbo);
  if (!analise) return { ok: false, codigo: 'falha_ia', erro: 'A resposta da análise longitudinal veio incompleta.' };
  try {
    _comTrava_(function () {
      var abaW = _ageAba_(controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, true);
      _ageEsquecer_(abaW);
      var rowW = _ageLer_(abaW).filter(function (x) { return x.id === planoId && !x.apagado_em; })[0];
      if (rowW) _ageGravar_(abaW, COLUNAS_PLANOS_GAS, rowW.__linha, { analise_json: JSON.stringify(analise), atualizado_em: agora.carimbo });
    });
  } catch (erroTrava) {
    if (!erroTrava || erroTrava.message !== ERRO_TRAVA) throw erroTrava;
    return { ok: false, erro: MSG_OCUPADO };
  }
  return { ok: true, analise: analise };
}

/**
 * 21.6 (2A): Análise Longitudinal GAS (`⚡ Gerar agora` ou `🌙 Em segundo plano -50%` via Batch API).
 * Entrega todos os T-Scores, deltas, faixas e flags `repetida_anterior` pré-calculados ao modelo,
 * com trava estrita CFP (proibido prescrever/ajustar medicação, inventar sexo/idade ou recalcular T-Score).
 */
function profAnalisarGasIa(s, siglaPaciente, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, siglaPaciente);
  if (!alvo.ok) return alvo;
  var sig = _siglaChave_(alvo.sigla);
  if (!_gasIdValido_(d.id_envio) || !_gasIdValido_(d.plano_id)) return { ok: false, erro: 'Parametros incompletos' };
  var planoId = String(d.plano_id).trim();

  var abaP = _ageAba_(alvo.controle, ABA_PLANOS_GAS, COLUNAS_PLANOS_GAS, false);
  var plano = abaP ? _ageLer_(abaP).filter(function (p) { return p.id === planoId && _siglaChave_(p.sigla) === sig && !p.apagado_em; })[0] : null;
  if (!plano) return { ok: false, erro: 'Plano de metas não encontrado.' };

  var abaR = _ageAba_(alvo.controle, ABA_RESPOSTAS_GAS, COLUNAS_RESPOSTAS_GAS, false);
  var resps = abaR ? _ageLer_(abaR).filter(function (r) { return r.plano_id === planoId && _siglaChave_(r.sigla) === sig; }) : [];
  var agora = _lemAgora_();
  var serie = _gasCalcularSerie_(plano, resps, agora.data);
  if (!serie.avaliacoes.length) {
    return { ok: false, codigo: 'sem_avaliacoes', erro: 'Registre pelo menos uma avaliação antes de gerar a análise longitudinal.' };
  }

  var instrucao = [
    'Você é um assistente clínico de Psicologia Baseada em Evidências do sistema COGNIATIVO, especializado em Monitoramento Baseado em Medidas (MBC) e Goal Attainment Scaling (GAS — Kiresuk & Sherman, 1968; Turner-Stokes, 2009).',
    'Elabore uma análise longitudinal clínica, técnica e objetiva em português do Brasil sobre a evolução do plano de metas.',
    'PROIBIÇÕES E REGRAS ESTRITAS:',
    '1. PROIBIDO recalcular T-Score ou contradizer os valores pré-calculados pelo servidor (`t_inicial`, `t_atual`, `delta_t_inicial`, `faixa_rotulo` e `t_score` de cada data). Cite exatamente os números fornecidos.',
    '2. PROIBIDO tratar meta com `repetida_anterior: true` como resposta nova daquela data: quando `repetida_anterior` for `true`, explicite que a meta não foi respondida naquele envio e manteve a última nota conhecida por carry-forward.',
    '3. PROIBIDO inferir ou inventar sexo, gênero ou idade não informados (use "a pessoa atendida" ou "o(a) paciente").',
    '4. PROIBIDO sugerir prescrição, introdução, suspensão ou ajuste de medicação psiquiátrica. Mantenha 100% das recomendações dentro do escopo legal do psicólogo (CFP): intervenções psicológicas com evidência nível A ou B (TCC, Ativação Comportamental, Exposição Gradual, Reestruturação Cognitiva, ACT, DBT, treino de habilidades, higiene comportamental) e ajustes metodológicos SMART na calibração da própria GAS.',
    '5. PROIBIDO encerrar textos com frases conversacionais de chatbot (como "Se desejar, posso...", "Estou à disposição"). Escreva em registro documental clínico em 3ª pessoa.'
  ].join('\n');

  var esquema = {
    type: 'object',
    required: ['sintese_geral', 'analise_por_meta', 'tendencias_padroes', 'recomendacoes_clinicas'],
    properties: {
      sintese_geral: { type: 'string' },
      analise_por_meta: {
        type: 'array',
        items: {
          type: 'object',
          required: ['ordem', 'titulo', 'analise'],
          properties: {
            ordem: { type: 'integer' },
            titulo: { type: 'string' },
            analise: { type: 'string' }
          }
        }
      },
      tendencias_padroes: { type: 'string' },
      recomendacoes_clinicas: {
        type: 'array',
        items: {
          type: 'object',
          required: ['titulo', 'intervencao', 'nivel_evidencia'],
          properties: {
            titulo: { type: 'string' },
            intervencao: { type: 'string' },
            nivel_evidencia: { type: 'string', enum: ['A', 'B'] }
          }
        }
      }
    }
  };

  var payloadIa = {
    plano: {
      titulo: plano.titulo,
      status: plano.status,
      data_inicio: plano.data_inicio,
      data_alvo: plano.data_alvo || null,
      objetivos_gerais: plano.objetivos || null,
      lista_problemas: plano.problemas || null
    },
    metricas_autoritativas: {
      t_inicial: serie.t_inicial,
      t_atual: serie.t_atual,
      delta_t_inicial: serie.delta_t,
      faixa_atual: serie.faixa_rotulo,
      total_avaliacoes: serie.total_avaliacoes
    },
    metas: serie.metas_ativas.map(function (m) {
      var est = serie.estado_metas.filter(function (e) { return e.id === m.id; })[0] || {};
      return {
        ordem: m.ordem,
        titulo: m.titulo,
        nivel_inicial: m.nivel_inicial,
        niveis: { '-2': m.n_m2, '-1': m.n_m1, '0': m.n_0, '+1': m.n_p1, '+2': m.n_p2 },
        nota_atual: est.nota_atual,
        posicao_atual: est.nivel_rotulo,
        movimento_desde_inicio: est.movimento_inicio
      };
    }),
    serie_temporal: serie.avaliacoes.map(function (av) {
      return {
        data: av.data,
        origem: av.origem,
        t_score: av.t_score,
        delta_desde_inicio: av.delta_inicial,
        delta_desde_anterior: av.delta_anterior,
        envio_parcial: av.parcial,
        observacao_profissional: av.observacao_prof || null,
        metas_no_envio: av.metas.map(function (mm) {
          return {
            ordem: mm.ordem,
            nota: mm.nota,
            posicao: mm.nivel_rotulo,
            movimento_anterior: mm.movimento_anterior,
            repetida_anterior: mm.repetida_anterior
          };
        })
      };
    })
  };

  var inputHash = _iaSha256_([IA_VERSAO_PROMPT, 'gas_analise', plano.id, plano.atualizado_em, serie.ultimo_envio_id, String(serie.total_avaliacoes)].join('|'));

  if (d.modo === 'segundo_plano') {
    var jobIdG = 'ia-' + String(d.id_envio).trim();
    var abaFilaG = _ageAba_(alvo.controle, ABA_FILA_IA, COLUNAS_FILA_IA, false);
    if (abaFilaG) {
      var filasG = _ageLer_(abaFilaG);
      var dupG = filasG.filter(function (x) { return x.id === jobIdG; })[0];
      if (dupG) return dupG.estado === 'processando' ? { ok: true, estado: 'processando', job_id: dupG.id, plano_id: planoId } : _iaConsultarUmBatch_(alvo.controle, alvo.profissionalId, dupG, false);
      if (d.forcar !== true) {
        var ativoG = filasG.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.sessao_id === planoId && x.alvo === 'gas_analise' && x.estado === 'processando'; })[0];
        if (ativoG) return { ok: true, estado: 'processando', job_id: ativoG.id, plano_id: planoId };
      }
    }
    var subG = _iaEnviarBatchGemini_('gas_analise', jobIdG, instrucao, payloadIa, esquema);
    if (!subG.ok) return subG;
    try {
      _iaRegistrarJobBatch_(alvo.controle, {
        id: jobIdG, sigla: sig, sessao_id: planoId, alvo: 'gas_analise', modelo: '',
        blocos_json: '', tipo_sessao: '', input_hash: inputHash,
        batch_name: subG.batchName, estado: 'processando', arquivo_id: '', erro: '',
        criado_em: agora.carimbo, concluido_em: '', envio_id: serie.ultimo_envio_id, gemini_file_name: ''
      }, true);
    } catch (erroTravaG) {
      if (!erroTravaG || erroTravaG.message !== ERRO_TRAVA) throw erroTravaG;
      return { ok: false, erro: MSG_OCUPADO };
    }
    return { ok: true, modo: 'segundo_plano', estado: 'processando', job_id: jobIdG, plano_id: planoId };
  }

  var resp = _iaChamarGemini_(instrucao, payloadIa, esquema);
  if (!resp.ok) return resp;
  var pers = _gasPersistirAnaliseBatch_(alvo.controle, sig, planoId, serie.ultimo_envio_id, resp.dados);
  if (!pers.ok) return pers;
  return _gasFecharRespostaProf_(alvo, _lemAgora_(), { plano_id: planoId, analise: pers.analise });
}

/**
 * Cria ou edita uma sessao. `dados`: { id, sigla, data, hora, duracao_min, modalidade, valor, notas, avisos,
 *   repeticao (cria a serie), reposicao_de (liga a sessao cobrada que esta repoe), escopo ('seguintes' ao editar
 *   sessao de serie), simular }. Com `simular: true` nada e gravado: volta a lista de datas, as puladas, as em
 * feriado e o conflito. O `id` vem da tela: salvar de novo o mesmo id edita, nunca duplica.
 */
function profSalvarSessao(s, dados, periodo) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _lembreteAlvo_(s, d.sigla);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var id = String(d.id).trim(), simular = d.simular === true;
  var ctx = _ageCtx_(alvo.controle, !simular);
  var agora = _lemAgora_();
  var v = _ageValidarSessao_(d, ctx.cfg);
  if (!v.ok) return v;
  var janelas = _ageJanelas_(alvo.controle);
  var iniMin = _ageMin_(v.hora);
  var pac = _agePacientes_(alvo.controle)[_siglaChave_(alvo.sigla)];
  var existente = ctx.sessoes.filter(function (x) { return x.id === id; })[0];
  var avisoDe = function (iso) {
    return { fora_grade: !_ageNaGrade_(janelas, iso, iniMin, v.dur), passado: _ageMinutosAte_(iso, v.hora, agora) < 0, feriado: _ageFeriadoEm_(iso) };
  };

  if (existente) {
    if (_siglaChave_(existente.sigla) !== _siglaChave_(alvo.sigla) || !_ageAtiva_(existente)) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
    var mudouQuando = existente.data !== v.data || _lemHora_(existente.hora_inicio) !== v.hora || _ageDur_(existente.duracao_min, ctx.cfg.duracao_slot_min) !== v.dur;
    // 14.6: "esta e as seguintes" leva tambem o DIA — as seguintes da serie andam o mesmo numero de dias (terca -> quinta: todas vao para quinta)
    var delta = _lemDia_(v.data) - _lemDia_(existente.data);
    var seguintes = (d.escopo === 'seguintes' && existente.serie_id) ? ctx.sessoes.filter(function (x) { return x.serie_id === existente.serie_id && x.id !== id && x.data > existente.data && x.estado === 'agendada'; }) : [];
    var plano = _ageSeguintesPlano_(ctx, seguintes, delta, v.hora, v.dur, id);
    var proprio = {}; proprio[id] = true;
    plano.movidas.forEach(function (m) { proprio[m.x.id] = true; }); // as que saem do lugar nao contam como ocupacao
    var locEd = _ageLocalId_(ctx.cfg, { modalidade: v.modalidade, data: v.data, local: v.local !== undefined ? v.local : (existente.local || '') }); // 14.40
    var oc = (mudouQuando || locEd !== _ageLocalId_(ctx.cfg, existente)) ? _ageOcupado_(ctx, v.data, v.hora, v.dur, proprio, locEd) : '';
    if (simular) return { ok: true, simulacao: { datas: oc ? [] : [v.data].concat(plano.movidas.map(function (m) { return m.data; })), puladas: (oc ? [v.data] : []).concat(plano.puladas),
      conflito: oc, avisos: avisoDe(v.data), seguintes: seguintes.length } };
    if (oc) return _ageRecusa_(oc);
    var anterior = { data: existente.data, hora_inicio: existente.hora_inicio };
    var campos = { data: v.data, hora_inicio: v.hora, duracao_min: String(v.dur), modalidade: v.modalidade, local: v.local !== undefined ? v.local : (existente.local || ''), valor: existente.reposicao_de ? existente.valor : v.valor,
      notas: v.notas, avisos: v.avisos, atualizado_em: agora.carimbo };
    if (existente.modalidade === 'online' && v.modalidade !== 'online') {
      campos.meet_space = ''; campos.meet_auto = ''; campos.meet_sinc = ''; campos.meet_troca = '';
      if (!_calConectada_(alvo.profissionalId, ctx.cfg)) campos.meet_link = '';
    }
    if (mudouQuando) { // 14.4: a confirmacao cai e os lembretes voltam a valer para a data nova
      var marcas = _ageMarcasLembrete_(v.data, v.hora, agora, _msgLer_(ctx.controle));
      campos.confirmada_em = ''; campos.ultimo_aviso_em = marcas.ultimo_aviso_em; campos.lembrete48_em = marcas.lembrete48_em; campos.lembrete_dia_em = marcas.lembrete_dia_em;
    }
    if (d.situacao !== undefined) { // 14.15: o status vem junto com o Salvar (nada grava antes dele)
      var st = _ageStatusCampos_(ctx, existente, d.situacao, false, d.cobrar);
      if (!st.ok) return st;
      if (st.campos) { campos.estado = st.campos.estado; campos.cobrada = st.campos.cobrada; }
    }
    _ageGravar_(ctx.abaS, COLUNAS_SESSOES, existente.__linha, campos);
    var naoAlteradas = plano.puladas;
    plano.movidas.forEach(function (m) {
      var x = m.x, camposSeg = { hora_inicio: v.hora, duracao_min: String(v.dur), modalidade: v.modalidade, local: v.local !== undefined ? v.local : (x.local || ''), valor: v.valor, notas: v.notas, avisos: v.avisos, atualizado_em: agora.carimbo };
      if (x.modalidade === 'online' && v.modalidade !== 'online') {
        camposSeg.meet_space = ''; camposSeg.meet_auto = ''; camposSeg.meet_sinc = ''; camposSeg.meet_troca = '';
        if (!_calConectada_(alvo.profissionalId, ctx.cfg)) camposSeg.meet_link = '';
      }
      if (m.data !== m.de || m.horaDe !== v.hora) { // mudou o dia ou a hora: o paciente confirma de novo e os lembretes valem para a data nova
        var marcasSeg = _ageMarcasLembrete_(m.data, v.hora, agora, _msgLer_(ctx.controle));
        camposSeg.data = m.data; camposSeg.confirmada_em = ''; camposSeg.ultimo_aviso_em = marcasSeg.ultimo_aviso_em; camposSeg.lembrete48_em = marcasSeg.lembrete48_em; camposSeg.lembrete_dia_em = marcasSeg.lembrete_dia_em;
      }
      _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, camposSeg);
    });
    if (delta !== 0 && plano.movidas.length) { // a regra da serie acompanha o dia novo (so a semanal guarda dias da semana)
      var serie = ctx.series.filter(function (y) { return y.id === existente.serie_id; })[0];
      if (serie && serie.unidade === 'semana' && String(serie.dias_semana || '').trim()) {
        var diasNovos = String(serie.dias_semana).split(',').filter(String).map(function (n) { return ((((parseInt(n, 10) - 1 + delta) % 7) + 7) % 7) + 1; })
          .filter(function (n, i, a) { return a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
        _ageGravar_(ctx.abaR, COLUNAS_SERIES, serie.__linha, { dias_semana: diasNovos.join(',') });
      }
    }
    var resp = { ok: true, editada: true, remarcada: mudouQuando, nao_alteradas: naoAlteradas, movidas: plano.movidas.length };
    if (mudouQuando && (existente.data !== v.data || _lemHora_(existente.hora_inicio) !== v.hora) && _ageFase_(v.data, v.hora, v.dur, agora) !== 'depois') { // 14.43
      resp.aviso = AGE_EMAIL_AUTOMATICO ? _ageAvisarPaciente_(ctx, alvo.profissionalId, pac, 'remarcacao', { id: id, data: v.data, hora_inicio: v.hora, modalidade: v.modalidade, avisos: v.avisos, duracao_min: String(v.dur) }, 'cancelamento', { anterior: { data: existente.data, hora_inicio: existente.hora_inicio } }) : 'clique'; // 14.13
    }
    return _ageResposta_(alvo, resp, periodo, agora);
  }

  var base = { sigla: alvo.sigla, hora_inicio: v.hora, duracao_min: String(v.dur), modalidade: v.modalidade, local: v.local || '', valor: v.valor, notas: v.notas,
    estado: 'agendada', origem: 'profissional', avisos: v.avisos, criado_em: agora.carimbo, criado_por: String(alvo.nome || ''), atualizado_em: agora.carimbo };

  var repoe = String(d.reposicao_de || '').trim();
  if (repoe) {
    var orig = ctx.sessoes.filter(function (x) { return x.id === repoe; })[0];
    if (!orig || _siglaChave_(orig.sigla) !== _siglaChave_(alvo.sigla) || !_agePodeRepor_(ctx, orig)) return { ok: false, erro: 'Esta sessão não pode ser reposta.' };
    base.reposicao_de = repoe; base.valor = orig.valor; base.cobrada = 'Nao';
  }

  if (d.repeticao && !repoe) {
    var rg = _ageRegra_(d.repeticao);
    if (!rg.ok) return rg;
    var serie = _ageSerie_(rg.regra, v.data, function (iso) { return !!_ageOcupado_(ctx, iso, v.hora, v.dur, null, _ageLocalId_(ctx.cfg, { modalidade: v.modalidade, data: iso, local: v.local || '' })); });
    if (!serie.ok) return serie;
    var sim = { datas: serie.datas, puladas: serie.puladas, feriados: serie.feriados, pulados_feriado: serie.pulados_feriado,
      fora_grade: serie.datas.filter(function (iso) { return !_ageNaGrade_(janelas, iso, iniMin, v.dur); }),
      passado: serie.datas.filter(function (iso) { return _ageMinutosAte_(iso, v.hora, agora) < 0; }) };
    if (simular) return { ok: true, simulacao: sim };
    if (!serie.datas.length) return _ageRecusa_('ocupado');
    var serieId = 'serie-' + id.slice(0, 50);
    _ageGravar_(ctx.abaR, COLUNAS_SERIES, 0, { id: serieId, sigla: alvo.sigla, cada: String(rg.regra.cada), unidade: rg.regra.unidade, dias_semana: rg.regra.dias_semana.join(','),
      modo_mes: rg.regra.modo_mes, fim_tipo: rg.regra.fim_tipo, fim_n: rg.regra.fim_n ? String(rg.regra.fim_n) : '', fim_data: rg.regra.fim_data, ocupado: 'pular', criada_em: agora.carimbo });
    serie.datas.forEach(function (iso, i) {
      var linha = {}; for (var k in base) linha[k] = base[k];
      linha.id = i === 0 ? id : id.slice(0, 58) + '-' + (i + 1); linha.data = iso; linha.serie_id = serieId;
      _ageNovaSessao_(ctx, agora, linha);
    });
    var respS = { ok: true, criadas: serie.datas.length, simulacao: sim };
    respS.aviso = !AGE_EMAIL_AUTOMATICO ? 'clique' : _ageAvisarPaciente_(ctx, alvo.profissionalId, pac, serie.datas.length > 1 ? 'serie' : 'confirmacao', // 14.13
      { id: id, data: serie.datas[0], hora_inicio: v.hora, modalidade: v.modalidade, avisos: v.avisos, duracao_min: String(v.dur) }, 'confirmacao',
      { n: serie.datas.length, sessoes: serie.datas.map(function (iso, i) { return { id: i === 0 ? id : id.slice(0, 58) + '-' + (i + 1), data: iso, hora_inicio: v.hora, modalidade: v.modalidade, duracao_min: String(v.dur) }; }) }); // 14.5: o anexo leva todas as datas
    return _ageResposta_(alvo, respS, periodo, agora);
  }

  var ocN = _ageOcupado_(ctx, v.data, v.hora, v.dur, null, _ageLocalId_(ctx.cfg, { modalidade: v.modalidade, data: v.data, local: v.local || '' })); // 14.40
  if (simular) return { ok: true, simulacao: { datas: ocN ? [] : [v.data], puladas: ocN ? [v.data] : [], conflito: ocN, avisos: avisoDe(v.data) } };
  if (ocN) return _ageRecusa_(ocN);
  base.id = id; base.data = v.data;
  _ageNovaSessao_(ctx, agora, base);
  var respN = { ok: true, criadas: 1 };
  var faseN = _ageFase_(v.data, v.hora, v.dur, agora); // 14.43: agendada em cima da hora (ja comecou e nao terminou) tambem oferece o envio
  if (faseN === 'antes' || faseN === 'durante') respN.aviso = !AGE_EMAIL_AUTOMATICO ? 'clique' : _ageAvisarPaciente_(ctx, alvo.profissionalId, pac, 'confirmacao', { id: id, data: v.data, hora_inicio: v.hora, modalidade: v.modalidade, avisos: v.avisos, duracao_min: String(v.dur) }, 'confirmacao'); // 14.13
  return _ageResposta_(alvo, respN, periodo, agora);
}

/**
 * Refaz a repeticao a partir de uma sessao: as seguintes da serie que ainda estao agendadas saem
 * (estado cancelada, cancelada_por edicao_serie — nao e cancelamento de ninguem) e as datas da regra
 * nova entram. `dados`: { id (do envio), sessao_id, repeticao, simular }.
 */
function profEditarSerie(s, dados, periodo) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var id = String(d.id).trim(), simular = d.simular === true;
  var ctx = _ageCtx_(alvo.controle, !simular);
  var agora = _lemAgora_();
  var ref = ctx.sessoes.filter(function (x) { return x.id === String(d.sessao_id || '').trim(); })[0];
  if (!ref || !_ageAtiva_(ref)) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  var desfazer = d.desfazer === true; // 14.15: a sessao deixa de se repetir — as seguintes saem, esta fica
  if (desfazer && !ref.serie_id) {
    return simular ? { ok: true, simulacao: { datas: [ref.data], puladas: [], feriados: [], pulados_feriado: [], fora_grade: [], passado: [], mantidas: [], novas: [], retiradas: [] } }
      : _ageResposta_(alvo, { ok: true, duplicado: true }, periodo, agora);
  }
  var rg = desfazer ? { ok: true, regra: null } : _ageRegra_(d.repeticao);
  if (!rg.ok) return rg;
  var novaId = 'serie-' + id.slice(0, 50);
  if (ctx.series.some(function (x) { return x.id === novaId; })) return _ageResposta_(alvo, { ok: true, duplicado: true }, periodo, agora);
  var saem = ref.serie_id ? ctx.sessoes.filter(function (x) { return x.serie_id === ref.serie_id && x.id !== ref.id && x.data > ref.data && x.estado === 'agendada'; }) : [];
  var fora = {}; fora[ref.id] = true; saem.forEach(function (x) { fora[x.id] = true; });
  var hora = _lemHora_(ref.hora_inicio), dur = _ageDur_(ref.duracao_min, ctx.cfg.duracao_slot_min);
  var serie = desfazer ? { ok: true, datas: [ref.data], puladas: [], feriados: [], pulados_feriado: [] }
    : _ageSerie_(rg.regra, ref.data, function (iso) { return !!_ageOcupado_(ctx, iso, hora, dur, fora, _ageLocalId_(ctx.cfg, { modalidade: ref.modalidade, data: iso, local: ref.local || '' })); });
  if (!serie.ok) return serie;
  // 14.15: a sessao que ja existe numa data que continua na regra nao e tocada — guarda a confirmacao do paciente e o pedido pendente
  var naRegra = {}; serie.datas.forEach(function (iso) { naRegra[iso] = true; });
  var ficam = saem.filter(function (x) { return naRegra[x.data]; }), retiradas = saem.filter(function (x) { return !naRegra[x.data]; });
  var jaTem = {}; ficam.forEach(function (x) { jaTem[x.data] = true; });
  var novas = serie.datas.filter(function (iso) { return iso !== ref.data && !jaTem[iso]; });
  var janelas = _ageJanelas_(alvo.controle);
  var sim = { datas: serie.datas, puladas: serie.puladas, feriados: serie.feriados, pulados_feriado: serie.pulados_feriado,
    fora_grade: serie.datas.filter(function (iso) { return !_ageNaGrade_(janelas, iso, _ageMin_(hora), dur); }), passado: [],
    mantidas: ficam.map(function (x) { return x.data; }), novas: novas, retiradas: retiradas.map(function (x) { return x.data; }) };
  if (simular) return { ok: true, simulacao: sim };
  retiradas.forEach(function (x) {
    _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { estado: 'cancelada', cancelada_em: agora.carimbo, cancelada_por: 'edicao_serie', cobrada: 'Nao', atualizado_em: agora.carimbo });
    _agePedidosFechar_(ctx, x.id, agora, 'sem_efeito');
  });
  var antiga = ref.serie_id ? ctx.series.filter(function (x) { return x.id === ref.serie_id; })[0] : null;
  if (antiga && !antiga.encerrada_em) _ageGravar_(ctx.abaR, COLUNAS_SERIES, antiga.__linha, { encerrada_em: agora.carimbo });
  if (!desfazer) _ageGravar_(ctx.abaR, COLUNAS_SERIES, 0, { id: novaId, sigla: ref.sigla, cada: String(rg.regra.cada), unidade: rg.regra.unidade, dias_semana: rg.regra.dias_semana.join(','),
    modo_mes: rg.regra.modo_mes, fim_tipo: rg.regra.fim_tipo, fim_n: rg.regra.fim_n ? String(rg.regra.fim_n) : '', fim_data: rg.regra.fim_data, ocupado: 'pular', criada_em: agora.carimbo });
  _ageGravar_(ctx.abaS, COLUNAS_SESSOES, ref.__linha, { serie_id: desfazer ? '' : novaId, atualizado_em: agora.carimbo });
  ficam.forEach(function (x) { _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { serie_id: novaId, atualizado_em: agora.carimbo }); });
  var n = 0;
  novas.forEach(function (iso) {
    n++;
    _ageNovaSessao_(ctx, agora, { id: id.slice(0, 58) + '-' + n, sigla: ref.sigla, data: iso, hora_inicio: hora, duracao_min: String(dur), modalidade: ref.modalidade,
      valor: ref.valor, notas: ref.notas, serie_id: novaId, estado: 'agendada', origem: 'profissional', avisos: ref.avisos,
      criado_em: agora.carimbo, criado_por: String(alvo.nome || ''), atualizado_em: agora.carimbo });
  });
  return _ageResposta_(alvo, { ok: true, criadas: n, retiradas: retiradas.length, mantidas: ficam.length, simulacao: sim }, periodo, agora);
}

/**
 * Cancela uma sessao agendada. `opcoes`: { escopo: 'esta' | 'seguintes', quem: 'paciente' | 'profissional', avisar }.
 * A cobranca segue a tabela: pedido do paciente com menos que a antecedencia combinada = cobrada.
 */
function profCancelarSessao(s, id, opcoes, periodo) {
  var o = opcoes && typeof opcoes === 'object' ? opcoes : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var simular = o.simular === true; // 14.19: a janela mostra as tres linhas e a previa antes do Salvar
  var ctx = _ageCtx_(alvo.controle, !simular);
  var agora = _lemAgora_();
  var ref = ctx.sessoes.filter(function (x) { return x.id === String(id || '').trim(); })[0];
  if (!ref) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  if (ref.estado === 'cancelada') return simular ? { ok: false, erro: MSG_AGE_NAO_ACHEI } : _ageResposta_(alvo, { ok: true, duplicado: true, canceladas: 0 }, periodo, agora);
  if (ref.estado !== 'agendada' && ref.estado !== '') return { ok: false, erro: 'Esta sessão já tem status e não pode ser cancelada.' };
  var quem = o.quem === 'paciente' ? 'paciente' : 'profissional';
  // 14.19: o prazo conta de quando o paciente avisou (padrao: agora); o motivo fica so para o profissional;
  // `cobrar` (true/false) e o clique do profissional sobre o que a regra propos — so vale para a sessao aberta e so quando foi o paciente
  var avisou = quem === 'paciente' ? _ageAvisouEm_(o.avisou_em, agora) : agora;
  var motivo = String(o.motivo === undefined || o.motivo === null ? '' : o.motivo).replace(/\s+/g, ' ').trim().slice(0, 200);
  // 14.22: `reagendar` { data, hora } = a sessao ganha data nova ("Reagendada"): so a sessao aberta, nunca as seguintes
  var rg = o.reagendar && typeof o.reagendar === 'object' ? { data: String(o.reagendar.data || '').trim(), hora: _lemHora_(o.reagendar.hora) } : null;
  if (rg) {
    if (_lemDia_(rg.data) === null || !rg.hora) return { ok: false, codigo: 'sem_horario', erro: 'Escolha o horário.' };
    if (rg.data === ref.data && rg.hora === _lemHora_(ref.hora_inicio)) return { ok: false, codigo: 'mesmo', erro: 'Escolha um horário diferente do atual.' };
    var foraRg = {}; foraRg[ref.id] = true;
    if (_ageOcupado_(ctx, rg.data, rg.hora, _ageDur_(ref.duracao_min, ctx.cfg.duracao_slot_min), foraRg, _ageLocalId_(ctx.cfg, { modalidade: ref.modalidade, data: rg.data, local: ref.local || '' }))) return { ok: false, codigo: 'ocupado', erro: MSG_AGE_OCUPADO };
  }
  var lista = [ref];
  if (!rg && o.escopo === 'seguintes' && ref.serie_id) {
    ctx.sessoes.forEach(function (x) { if (x.serie_id === ref.serie_id && x.id !== ref.id && x.data > ref.data && x.estado === 'agendada') lista.push(x); });
  }
  var cobrancaDe = function (x) {
    var noPrazo = _ageNoPrazo_(x.data, x.hora_inicio, avisou, ctx.cfg.prazo_cancelar_horas);
    // 14.20: a antecedencia vem calculada e o profissional pode troca-la (o paciente avisou por fora, antes): so na sessao aberta
    if (x === ref && quem === 'paciente' && (o.no_prazo === true || o.no_prazo === false)) noPrazo = o.no_prazo;
    var proposta = _ageCobrada_(quem === 'paciente' ? 'cancel_paciente' : 'cancel_profissional', noPrazo, !!x.reposicao_de, ctx.cfg);
    var final = (x === ref && quem === 'paciente' && !x.reposicao_de && (o.cobrar === true || o.cobrar === false)) ? (o.cobrar ? 'Sim' : 'Nao') : proposta;
    return { no_prazo: noPrazo, proposta: proposta, cobrada: final };
  };
  var cRef = cobrancaDe(ref);
  if (simular) {
    return { ok: true, simulacao: { quem: quem, horas: ctx.cfg.prazo_cancelar_horas, no_prazo: cRef.no_prazo, proposta: cRef.proposta, cobrada: cRef.cobrada,
      pode_trocar: quem === 'paciente' && !ref.reposicao_de, quantas: lista.length,
      previa: rg ? _ageTextoReagendamento_(ref, String(alvo.nome || ''), rg.data, rg.hora) : _ageTextoCancelamento_(ref, String(alvo.nome || '')) } };
  }
  if (lista.length > 1) {
    var regra = ctx.series.filter(function (x) { return x.id === ref.serie_id; })[0];
    if (regra && !regra.encerrada_em) _ageGravar_(ctx.abaR, COLUNAS_SERIES, regra.__linha, { encerrada_em: agora.carimbo });
  }
  lista.forEach(function (x) {
    _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { estado: 'cancelada', cancelada_em: agora.carimbo, cancelada_por: quem,
      cobrada: cobrancaDe(x).cobrada, cancel_motivo: motivo, cancel_avisou_em: quem === 'paciente' ? avisou.carimbo : '',
      cancel_no_prazo: quem === 'paciente' ? (cobrancaDe(x).no_prazo ? 'Sim' : 'Nao') : '', atualizado_em: agora.carimbo });
    _agePedidosFechar_(ctx, x.id, agora);
  });
  var resp = { ok: true, canceladas: lista.length, cobrada: cRef.cobrada };
  if (rg) {
    ref.cobrada = cRef.cobrada;
    var novaRg = _ageReagendar_(ctx, agora, ref, rg.data, rg.hora, { origem: 'profissional', criado_por: String(alvo.nome || '') });
    resp.reagendada = { id: novaRg.id, data: rg.data, hora: rg.hora, de: { data: ref.data, hora: _lemHora_(ref.hora_inicio) } };
  }
  resp.aviso = !AGE_EMAIL_AUTOMATICO ? 'clique' : (o.avisar === true ? _ageAvisarPaciente_(ctx, alvo.profissionalId, _agePacientes_(alvo.controle)[_siglaChave_(ref.sigla)], 'cancelamento', ref, '') : 'caixa'); // 14.13
  return _ageResposta_(alvo, resp, periodo, agora);
}

/** 14.24: pode ser apagada a sessao ainda agendada, ou a cancelada sem cobranca, que nao esta ligada a outra (reposicao ou reagendamento). */
function _agePodeApagar_(ctx, x) {
  if (!x || _ageSemRegistro_(x)) return false;
  var estado = x.estado || 'agendada';
  if (estado !== 'agendada' && estado !== 'cancelada') return false;
  if (estado === 'cancelada' && x.cobrada === 'Sim') return false;
  if (x.reposicao_de && estado !== 'agendada') return false; // 14.31: a reposicao ainda agendada pode ser apagada (marcada por engano); a que ja foi cancelada segue o cancelamento
  if (x.reagendada_para || _ageRepostaEm_(ctx, x.id) || _ageReagendadaDe_(ctx, x)) return false;
  return true;
}

/** 14.24 (pedido do usuario): apagar a sessao marcada por engano. Nao e cancelamento: nao cobra, nao avisa o paciente e nao fica
 *  registrada como cancelada. `opcoes.escopo = 'seguintes'` apaga tambem as proximas da mesma regra. Sessao com pagamento lancado e recusada. */
function profApagarSessao(s, id, opcoes, periodo) {
  var o = opcoes && typeof opcoes === 'object' ? opcoes : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, true);
  var agora = _lemAgora_();
  var ref = ctx.sessoes.filter(function (x) { return x.id === String(id || '').trim(); })[0];
  if (!ref) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  if (_ageSemRegistro_(ref)) return _ageResposta_(alvo, { ok: true, duplicado: true, apagadas: 0 }, periodo, agora);
  if (!_agePodeApagar_(ctx, ref)) return { ok: false, codigo: 'nao_pode', erro: MSG_AGE_NAO_APAGA };
  var lista = [ref];
  if (o.escopo === 'seguintes' && ref.serie_id && (ref.estado || 'agendada') === 'agendada') {
    ctx.sessoes.forEach(function (x) { if (x.serie_id === ref.serie_id && x.id !== ref.id && x.data > ref.data && (x.estado || 'agendada') === 'agendada' && _agePodeApagar_(ctx, x)) lista.push(x); });
  }
  var alvoIds = {};
  lista.forEach(function (x) { alvoIds[x.id] = true; });
  if (_lembretesLer_(_finAba_(alvo.controle, ABA_FIN_ALOCACOES, false)).some(function (a) { return alvoIds[a.sessao_id]; })) return { ok: false, codigo: 'pagamento', erro: MSG_AGE_NAO_APAGA_PAGA };
  if (lista.length > 1) {
    var regra = ctx.series.filter(function (x) { return x.id === ref.serie_id; })[0];
    if (regra && !regra.encerrada_em) _ageGravar_(ctx.abaR, COLUNAS_SERIES, regra.__linha, { encerrada_em: agora.carimbo });
  }
  lista.forEach(function (x) {
    _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { estado: 'cancelada', cancelada_em: agora.carimbo, cancelada_por: 'engano', cobrada: 'Nao', atualizado_em: agora.carimbo });
    _agePedidosFechar_(ctx, x.id, agora, 'sem_efeito');
  });
  return _ageResposta_(alvo, { ok: true, apagadas: lista.length }, periodo, agora);
}

/** Pedidos pendentes de uma sessao que deixou de existir como estava: recusados. */
function _agePedidosFechar_(ctx, sessaoId, agora, estado) {
  var fim = estado || 'recusado'; // 14.15: 'sem_efeito' quando a sessao saiu porque as recorrentes mudaram (ninguem recusou nada)
  ctx.pedidos.forEach(function (p) {
    if (p.sessao_id === sessaoId && p.estado === 'pendente') { _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, p.__linha, { estado: fim, decidido_em: agora.carimbo }); p.estado = fim; }
  });
}

/** Situacao: 'realizada' | 'falta' | '' (volta a ficar sem marcacao). */
function profMarcarSituacao(s, id, situacao, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false);
  var agora = _lemAgora_();
  var x = ctx.sessoes.filter(function (y) { return y.id === String(id || '').trim(); })[0];
  if (!x || !_ageAtiva_(x)) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  var st = _ageStatusCampos_(ctx, x, situacao, true);
  if (!st.ok) return st;
  _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { estado: st.campos.estado, cobrada: st.campos.cobrada, atualizado_em: agora.carimbo });
  return _ageResposta_(alvo, { ok: true }, periodo, agora);
}

/** O que o status muda na linha da sessao. `campos` vem nulo quando o status pedido ja e o da sessao (a nao ser com `sempre`). */
function _ageStatusCampos_(ctx, x, situacao, sempre, cobrar) {
  var estado = situacao === 'realizada' ? 'realizada' : (situacao === 'falta' ? 'falta' : 'agendada');
  // 14.19: na falta, `cobrar` (true/false) e o clique do profissional sobre o que a regra propos (nunca em reposicao)
  var clique = estado === 'falta' && !x.reposicao_de && (cobrar === true || cobrar === false);
  if (!sempre && !clique && estado === (x.estado || 'agendada')) return { ok: true, campos: null };
  if (estado === 'agendada' && _ageRepostaEm_(ctx, x.id)) return { ok: false, erro: 'Esta sessão já foi reposta. Cancele a reposição antes de mudar o status.' };
  if (clique && !cobrar && _ageRepostaEm_(ctx, x.id)) return { ok: false, erro: 'Esta sessão já foi reposta. Cancele a reposição antes de deixar de cobrar.' };
  var cobrada = estado === 'agendada' ? (x.reposicao_de ? 'Nao' : '') : _ageCobrada_(estado, true, !!x.reposicao_de, ctx.cfg);
  if (clique) cobrada = cobrar ? 'Sim' : 'Nao';
  return { ok: true, campos: { estado: estado, cobrada: cobrada } };
}

/** Cria ou edita um bloqueio. `dados`: { id, data_inicio, hora_inicio, data_fim, hora_fim, dia_todo, nome }. */
function profSalvarBloqueio(s, dados, periodo) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var todo = d.dia_todo === true || String(d.dia_todo).toLowerCase() === 'sim';
  var b = { id: String(d.id).trim(), data_inicio: String(d.data_inicio || '').trim(), data_fim: String(d.data_fim || d.data_inicio || '').trim(),
    hora_inicio: todo ? '' : _lemHora_(d.hora_inicio), hora_fim: todo ? '' : _lemHora_(d.hora_fim), dia_todo: todo ? 'Sim' : 'Nao',
    nome: String(d.nome === undefined || d.nome === null ? '' : d.nome).replace(/\s+/g, ' ').trim().slice(0, 80),
    local: String(d.local === undefined || d.local === null ? '' : d.local).trim() }; // 14.40: '' = todos os locais
  var di = _lemDia_(b.data_inicio), df = _lemDia_(b.data_fim);
  if (di === null || df === null) return { ok: false, erro: 'Escolha a data.' };
  if (!todo && (!b.hora_inicio || !b.hora_fim)) return { ok: false, erro: 'Escolha o horário.' };
  if (df < di || (df === di && !todo && b.hora_fim <= b.hora_inicio)) return { ok: false, erro: 'A data de término não pode ser antes do início.' };
  if (df - di > AGENDA_SERIE_DIAS) return { ok: false, erro: MSG_AGE_TETO };
  var ctx = _ageCtx_(alvo.controle, true);
  var agora = _lemAgora_();
  if (b.local && !((ctx.cfg.locais || []).some(function (l) { return l.id === b.local; }))) return { ok: false, codigo: 'sem_local', erro: 'Escolha o local.' }; // 14.40
  var pega = ctx.sessoes.some(function (x) {
    return (x.estado === 'agendada' || x.estado === '') && (!b.local || _ageLocalId_(ctx.cfg, x) === b.local) && // 14.40: o bloqueio de um local so esbarra nas sessoes dele
      _ageBloqueioPega_(b, x.data, _ageMin_(x.hora_inicio), _ageDur_(x.duracao_min, ctx.cfg.duracao_slot_min));
  });
  if (pega) return { ok: false, codigo: 'sessoes', erro: MSG_AGE_BLOQ_SESSOES };
  var existente = ctx.bloqueios.filter(function (x) { return x.id === b.id; })[0];
  _ageGravar_(ctx.abaB, COLUNAS_BLOQUEIOS, existente ? existente.__linha : 0, b);
  return _ageResposta_(alvo, { ok: true }, periodo, agora);
}

function profApagarBloqueio(s, id, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false);
  var b = ctx.bloqueios.filter(function (x) { return x.id === String(id || '').trim(); })[0];
  if (b) { ctx.abaB.deleteRow(b.__linha); _ageEsquecer_(ctx.abaB); } // 14.12
  return _ageResposta_(alvo, { ok: true }, periodo, _lemAgora_());
}

/** 14.26 (pedido do usuario): cria ou altera um lembrete do profissional. `dados.so_feito` muda so a marca de feito (true/false em `dados.feito`). */
function profSalvarLembreteAgenda(s, dados, periodo) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var id = String(d.id).trim(), agora = _lemAgora_();
  var aba = _ageAba_(alvo.controle, ABA_LEMBRETES_AGENDA, COLUNAS_LEMBRETES_AGENDA, true);
  var existente = _ageLer_(aba).filter(function (x) { return x.id === id; })[0];
  if (d.so_feito === true) {
    if (!existente) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
    _ageGravar_(aba, COLUNAS_LEMBRETES_AGENDA, existente.__linha, { feito_em: d.feito === true ? (existente.feito_em || agora.carimbo) : '', atualizado_em: agora.carimbo, gcal_sinc: 'pendente' });
    return _ageResposta_(alvo, { ok: true }, periodo, agora);
  }
  var limpa = function (v, max) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); };
  var nome = limpa(d.nome, 120), data = String(d.data || '').trim(), hora = _lemHora_(d.hora), sig = String(d.sigla || '').trim();
  if (!nome) return { ok: false, codigo: 'sem_nome', erro: 'Escreva o nome do lembrete.' };
  if (_lemDia_(data) === null || !hora) return { ok: false, codigo: 'sem_horario', erro: 'Escolha o dia e a hora.' };
  var pac = sig ? _agePacientes_(alvo.controle)[_siglaChave_(sig)] : null;
  if (sig && (!pac || pac.excluido)) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var campos = { data: data, hora: hora, nome: nome, comentario: limpa(d.comentario, 500), sigla: sig, atualizado_em: agora.carimbo, gcal_sinc: 'pendente' }; // 14.31
  if (!existente) { campos.id = id; campos.feito_em = ''; campos.criado_em = agora.carimbo; }
  _ageGravar_(aba, COLUNAS_LEMBRETES_AGENDA, existente ? existente.__linha : 0, campos);
  return _ageResposta_(alvo, { ok: true }, periodo, agora);
}

function profApagarLembreteAgenda(s, id, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var aba = _ageAba_(alvo.controle, ABA_LEMBRETES_AGENDA, COLUNAS_LEMBRETES_AGENDA, false);
  var x = aba ? _ageLer_(aba).filter(function (y) { return y.id === String(id || '').trim(); })[0] : null;
  if (x) {
    if (x.gcal_evento) _calLembreteApagar_(alvo.controle, alvo.profissionalId, x.gcal_evento); // 14.31: sai tambem da Google Agenda (se o Google nao responder, o lembrete e apagado aqui do mesmo jeito)
    aba.deleteRow(x.__linha); _ageEsquecer_(aba);
  }
  return _ageResposta_(alvo, { ok: true }, periodo, _lemAgora_());
}

/** Aprova (a sessao nasce, muda ou a reposicao nasce) ou recusa um pedido do paciente. `quando` { data, hora }: aprovar em outro horario. */
/** 14.39: o local gravado num pedido, se ainda existe e vale na data (senao null). Pura. */
function _agePedidoLocal_(cfg, localId, dataIso) {
  var id = String(localId === undefined || localId === null ? '' : localId).trim();
  if (!id) return null;
  var l = ((cfg && cfg.locais) || []).filter(function (y) { return y.id === id; })[0];
  return _ageLocalValeEm_(l, dataIso) ? l : null;
}
function profDecidirPedido(s, id, aprovar, periodo, quando) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false);
  var agora = _lemAgora_();
  var p = ctx.pedidos.filter(function (x) { return x.id === String(id || '').trim(); })[0];
  if (!p) return { ok: false, erro: 'Pedido não encontrado.' };
  if (p.estado === 'vencido') return { ok: false, codigo: 'vencido', erro: 'Este pedido venceu.' }; // 14.28
  if (p.estado !== 'pendente') return _ageResposta_(alvo, { ok: true, duplicado: true }, periodo, agora);
  var ehAgendar = p.tipo === 'agendar'; // 14.7: pedido de agendamento — nao ha sessao ate ser aprovado
  var x = ehAgendar ? null : ctx.sessoes.filter(function (y) { return y.id === p.sessao_id; })[0];
  var pac = _agePacientes_(alvo.controle)[_siglaChave_(p.sigla)];
  // 14.5: `quando` { data, hora } = o horario que o profissional escolheu (obrigatorio quando o paciente so escreveu o horario ideal)
  var q = quando && typeof quando === 'object' ? quando : {};
  var escolheu = _lemDia_(q.data) !== null && !!_lemHora_(q.hora);
  var dataPed = escolheu ? String(q.data).trim() : p.data;
  var hora = escolheu ? _lemHora_(q.hora) : _lemHora_(p.hora);
  if (aprovar !== true) {
    _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, p.__linha, { estado: 'recusado', decidido_em: agora.carimbo });
    var av = !AGE_EMAIL_AUTOMATICO ? 'clique' : _ageAvisarPaciente_(ctx, alvo.profissionalId, pac, 'pedido_recusado', { data: p.data, hora_inicio: _lemHora_(p.hora), modalidade: ehAgendar ? p.modalidade : (x ? x.modalidade : ''), avisos: '' }, ''); // 14.13
    return _ageResposta_(alvo, { ok: true, aprovado: false, aviso: av, pedido: p.id }, periodo, agora);
  }
  if (ehAgendar) {
    // 14.7: aprovado (no horario pedido ou em outro), a sessao nasce A CONFIRMAR (14.5.4) e o e-mail "Pedido aprovado" leva o botao "Confirmar presenca"
    if (_lemDia_(dataPed) === null || !hora) return { ok: false, codigo: 'sem_horario', erro: 'Escolha o horário.' };
    if (!(_ageMinutosAte_(dataPed, hora, agora) > 0)) return { ok: false, codigo: 'passou', erro: MSG_AGE_PEDIDO_PASSOU };
    var durA = ctx.cfg.duracao_slot_min;
    if (_ageOcupado_(ctx, dataPed, hora, durA, null)) return { ok: false, codigo: 'ocupado', erro: MSG_AGE_PEDIDO_OCUPADO };
    // a modalidade pedida vale se a Grade a oferece naquele horario; senao, a que a Grade oferece
    var modA = p.modalidade === 'online' ? 'online' : 'presencial', modsA = [], locsA = [], dowA = _ageDow_(_lemDia_(dataPed)), iniA = _ageMin_(hora);
    _ageJanelas_(alvo.controle).forEach(function (j) {
      if (j.dia_semana !== dowA || iniA < j.ini || iniA + durA > j.fim) return;
      var lj = _ageJanelaLocais_(ctx.cfg, j, dataPed); // 14.39
      lj.forEach(function (l) { if (!locsA.some(function (y) { return y.id === l.id; })) locsA.push(l); });
      (lj.length ? lj.map(function (l) { return l.tipo; }) : (j.modalidade === 'ambas' ? ['presencial', 'online'] : [j.modalidade === 'online' ? 'online' : 'presencial'])).forEach(function (m) { if (modsA.indexOf(m) === -1) modsA.push(m); });
    });
    // 14.39: o local do pedido vale se ainda existe e vale na data aprovada (o profissional pode ter escolhido outro horario)
    var locA = _agePedidoLocal_(ctx.cfg, p.local, dataPed);
    if (locA && locsA.length && !locsA.some(function (y) { return y.id === locA.id; })) locA = null; // a Grade nao oferece esse local no horario aprovado
    if (locA) modA = locA.tipo;
    else if (modsA.length && modsA.indexOf(modA) === -1) modA = modsA[0];
    if (!locA) locA = locsA.filter(function (l) { return l.tipo === modA; })[0] || null;
    if (locA && locA.duracao_min && locA.duracao_min <= durA) durA = locA.duracao_min; // a duracao padrao do local, se cabe no horario da Grade
    if (_ageBloqueioDoLocal_(ctx, dataPed, _ageMin_(hora), durA, locA ? locA.id : _ageLocalId_(ctx.cfg, { modalidade: modA, data: dataPed, local: '' }))) return { ok: false, codigo: 'ocupado', erro: MSG_AGE_BLOQUEADO_LOCAL }; // 14.40
    var idS = 'ag-' + p.id.slice(0, 56);
    var nova = { id: idS, sigla: p.sigla, data: dataPed, hora_inicio: hora, duracao_min: String(durA), modalidade: modA, local: locA ? locA.id : '',
      valor: (pac && String(pac.valor || '') !== '') ? pac.valor : (locA ? locA.valor : ''), notas: '',
      estado: 'agendada', origem: 'pedido', avisos: AGENDA_AVISOS.join(','), criado_em: agora.carimbo, criado_por: String(alvo.nome || ''), atualizado_em: agora.carimbo };
    _ageNovaSessao_(ctx, agora, nova);
    _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, p.__linha, { estado: 'aprovado', decidido_em: agora.carimbo, sessao_id: idS, data: dataPed, hora: hora });
    var avG = !AGE_EMAIL_AUTOMATICO ? 'clique' : _ageAvisarPaciente_(ctx, alvo.profissionalId, pac, 'pedido_aprovado', nova, ''); // 14.13
    return _ageResposta_(alvo, { ok: true, aprovado: true, data: dataPed, hora: hora, aviso: avG, pedido: p.id }, periodo, agora);
  }
  if (!x) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  if (_lemDia_(dataPed) === null || !hora) return { ok: false, codigo: 'sem_horario', erro: 'Escolha o horário.' };
  var dur = _ageDur_(x.duracao_min, ctx.cfg.duracao_slot_min);
  var fora = {};
  // 14.22: o pedido de reagendar cancela a sessao na hora; aqui ela ja esta cancelada. `legado` = pedido de antes do 14.22, com a sessao ainda agendada
  var legado = p.tipo === 'remarcar' && (x.estado === 'agendada' || x.estado === '');
  if (p.tipo === 'remarcar') {
    if (!legado && !(x.estado === 'cancelada' && !x.reagendada_para)) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
    if (legado) fora[x.id] = true;
  } else if (!_agePodeRepor_(ctx, x)) {
    return { ok: false, erro: 'Esta sessão não pode ser reposta.' };
  }
  if (_ageOcupado_(ctx, dataPed, hora, dur, fora)) return { ok: false, codigo: 'ocupado', erro: MSG_AGE_PEDIDO_OCUPADO };
  var locPed = _agePedidoLocal_(ctx.cfg, p.local, dataPed); // 14.40: o local em que a sessao vai nascer nao pode estar bloqueado ali
  if (_ageBloqueioDoLocal_(ctx, dataPed, _ageMin_(hora), dur, locPed ? locPed.id : _ageLocalId_(ctx.cfg, { modalidade: x.modalidade, data: dataPed, local: x.local || '' }))) return { ok: false, codigo: 'ocupado', erro: MSG_AGE_BLOQUEADO_LOCAL };
  // 14.5.4 (decisao do usuario, 23/11/2026): o paciente SEMPRE confirma depois — mesmo quando foi ele quem pediu o horario.
  // Toda sessao remarcada ou reposta por pedido fica a confirmar e o e-mail "Pedido aprovado" leva o botao "Confirmar presenca".
  var idNova = 'rep-' + p.id.slice(0, 56);
  var locR = _agePedidoLocal_(ctx.cfg, p.local, dataPed); // 14.39: o local que o paciente escolheu ao pedir (se ainda vale)
  if (p.tipo === 'remarcar') {
    if (legado) {
      var cobLeg = _ageCobrada_('cancel_paciente', true, !!x.reposicao_de, ctx.cfg);
      _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { estado: 'cancelada', cancelada_em: agora.carimbo, cancelada_por: 'paciente', cancel_no_prazo: 'Sim', cobrada: cobLeg, atualizado_em: agora.carimbo });
      x.estado = 'cancelada'; x.cobrada = cobLeg;
    }
    idNova = _ageReagendar_(ctx, agora, x, dataPed, hora, { origem: 'pedido', criado_por: String(alvo.nome || ''), local: locR }).id;
  } else {
    _ageNovaSessao_(ctx, agora, { id: 'rep-' + p.id.slice(0, 56), sigla: x.sigla, data: dataPed, hora_inicio: hora, duracao_min: String(dur), modalidade: locR ? locR.tipo : x.modalidade,
      local: locR ? locR.id : (x.local || ''), valor: x.valor, notas: '', estado: 'agendada', cobrada: 'Nao', reposicao_de: x.id, origem: 'paciente', avisos: x.avisos,
      criado_em: agora.carimbo, criado_por: String(alvo.nome || ''), atualizado_em: agora.carimbo });
  }
  _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, p.__linha, escolheu ? { estado: 'aprovado', decidido_em: agora.carimbo, data: dataPed, hora: hora } : { estado: 'aprovado', decidido_em: agora.carimbo });
  var avA = !AGE_EMAIL_AUTOMATICO ? 'clique' : _ageAvisarPaciente_(ctx, alvo.profissionalId, pac, 'pedido_aprovado', { id: idNova, data: dataPed, hora_inicio: hora, modalidade: locR ? locR.tipo : x.modalidade, local: locR ? locR.id : (x.local || ''), avisos: '', duracao_min: String(dur) }, ''); // 14.13
  return _ageResposta_(alvo, { ok: true, aprovado: true, data: dataPed, hora: hora, aviso: avA, pedido: p.id }, periodo, agora);
}

/**
 * 14.6: para onde vai cada sessao seguinte da serie quando a sessao aberta muda (`delta` dias, hora e duracao novas).
 * Devolve { movidas: [{ x, data }], puladas: [datas que ficam como estao] }. Horario ocupado ou bloqueado no destino: a sessao
 * fica onde esta. Quem vai sair do lugar nao conta como ocupacao; quem fica, conta (a ordem evita que uma caia sobre a outra).
 */
function _ageSeguintesPlano_(ctx, seguintes, delta, hora, dur, idAberta) {
  var plano = { movidas: [], puladas: [] };
  if (!seguintes.length) return plano;
  var ordem = seguintes.slice().sort(function (a, b) { return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0); });
  if (delta > 0) ordem.reverse(); // andando para a frente, a ultima sai primeiro
  var pendentes = {}; ordem.forEach(function (x) { pendentes[x.id] = true; });
  ordem.forEach(function (x) {
    var destino = _lemIso_(_lemDia_(x.data) + delta);
    var fora = {}; for (var k in pendentes) fora[k] = true; // as que ainda nao foram decididas (vao andar na mesma direcao) + ela mesma
    fora[idAberta] = true; // a sessao aberta tambem sai do lugar antigo
    if (_ageOcupado_(ctx, destino, hora, dur, fora, _ageLocalId_(ctx.cfg, { modalidade: x.modalidade, data: destino, local: x.local || '' }))) { plano.puladas.push(x.data); delete pendentes[x.id]; return; } // fica: passa a contar como ocupacao
    plano.movidas.push({ x: x, data: destino, de: x.data, horaDe: _lemHora_(x.hora_inicio) });
    delete pendentes[x.id];
    x.data = destino; x.hora_inicio = hora; x.duracao_min = String(dur); // ja no lugar novo: e ali que ela ocupa para as proximas da fila
  });
  plano.movidas.sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  plano.puladas.sort();
  return plano;
}

/** 14.4: zera o contador do sino (guarda o instante em que os eventos foram vistos). */
function profMarcarEventosVistos(s, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var agora = _lemAgora_();
  _ageConfigGravar_(alvo.controle, 'agenda_vistos_ate', agora.carimbo);
  return _ageResposta_(alvo, { ok: true }, periodo, agora);
}

/**
 * 14.4: "Enviar e-mail agora" — manda ao paciente o e-mail da sessao na hora, mesmo com a chave geral desligada.
 * `dados`: { tipo: 'confirmacao' | 'lembrete' | 'remarcacao' | 'cancelamento', anterior: { data, hora } (so em remarcacao) }.
 * Saida: { ok, enviado, motivo ('' | inativo | sem_email | cota | falha), hora }.
 */
function profAvisarSessao(s, id, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false), agora = _lemAgora_();
  // 14.13: a resposta a um pedido (aprovado ou recusado) tambem so sai com o clique: `dados.pedido` = id do pedido
  if (d.pedido) {
    var ped = ctx.pedidos.filter(function (y) { return y.id === String(d.pedido).trim(); })[0];
    if (!ped || (ped.estado !== 'aprovado' && ped.estado !== 'recusado')) return { ok: false, erro: 'Pedido não encontrado.' };
    var pacPed = _agePacientes_(alvo.controle)[_siglaChave_(ped.sigla)], motPed;
    if (ped.estado === 'recusado') {
      var orig = ped.tipo === 'agendar' ? null : ctx.sessoes.filter(function (y) { return y.id === ped.sessao_id; })[0];
      motPed = _ageAvisarPaciente_(ctx, alvo.profissionalId, pacPed, 'pedido_recusado', { data: ped.data, hora_inicio: _lemHora_(ped.hora), modalidade: ped.tipo === 'agendar' ? ped.modalidade : (orig ? orig.modalidade : ''), avisos: '' }, '',
        { forcar: true, retirar: ped.tipo === 'remarcar' ? orig : null }); // 14.35: o convite de retirada da sessao que o pedido cancelou
      return { ok: true, enviado: motPed === '', motivo: motPed, hora: agora.hora, tipo: 'pedido_recusado' };
    }
    var idPed = ped.tipo === 'repor' ? 'rep-' + ped.id.slice(0, 56) : (ped.tipo === 'agendar' ? 'ag-' + ped.id.slice(0, 56) : ped.sessao_id);
    var sPed = ctx.sessoes.filter(function (y) { return y.id === idPed; })[0];
    if (ped.tipo === 'remarcar' && sPed && sPed.reagendada_para) sPed = _ageReagendadaEm_(ctx, sPed); // 14.22: o e-mail fala da sessao nova
    if (!sPed || sPed.estado === 'cancelada') return { ok: false, erro: MSG_AGE_NAO_ACHEI };
    motPed = _ageAvisarPaciente_(ctx, alvo.profissionalId, pacPed, 'pedido_aprovado', sPed, '', { forcar: true });
    return { ok: true, enviado: motPed === '', motivo: motPed, hora: agora.hora, tipo: 'pedido_aprovado' };
  }
  var x = ctx.sessoes.filter(function (y) { return y.id === String(id || '').trim(); })[0];
  if (!x) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  var tipo = ['confirmacao', 'lembrete', 'remarcacao', 'cancelamento'].indexOf(d.tipo) !== -1 ? d.tipo : 'confirmacao';
  if ((tipo === 'cancelamento') !== (x.estado === 'cancelada')) tipo = x.estado === 'cancelada' ? 'cancelamento' : 'confirmacao';
  var extra = { forcar: true };
  // 14.13: sessoes recorrentes — um e-mail so, com a lista das datas (desta em diante)
  if (d.tipo === 'serie' && x.serie_id && x.estado !== 'cancelada') {
    var irmas = ctx.sessoes.filter(function (y) { return y.serie_id === x.serie_id && _ageAtiva_(y) && y.data >= x.data; })
      .sort(function (a, b) { return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0); });
    if (irmas.length > 1) { tipo = 'serie'; extra.n = irmas.length; extra.sessoes = irmas; }
  }
  // 14.43: sessao que ja terminou nao recebe e-mail de agendamento, lembrete ou reagendamento; na que esta em andamento
  // o lembrete ("sua sessao esta chegando") nao cabe — vai o e-mail do agendamento, com dia, hora e onde e
  if (tipo !== 'cancelamento' && tipo !== 'serie') {
    var faseX = _ageFase_(x.data, x.hora_inicio, _ageDur_(x.duracao_min, ctx.cfg.duracao_slot_min), agora);
    if (faseX === 'depois') return { ok: true, enviado: false, motivo: 'terminou', hora: agora.hora, tipo: tipo };
    if (faseX === 'durante' && tipo === 'lembrete') tipo = 'confirmacao';
  }
  if (tipo === 'remarcacao') {
    var ant = d.anterior && typeof d.anterior === 'object' ? d.anterior : {};
    if (_lemDia_(ant.data) === null || !_lemHora_(ant.hora)) tipo = 'confirmacao';
    else extra.anterior = { data: String(ant.data), hora_inicio: _lemHora_(ant.hora) };
  }
  var motivo = _ageAvisarPaciente_(ctx, alvo.profissionalId, _agePacientes_(alvo.controle)[_siglaChave_(x.sigla)], tipo, x, '', extra);
  return { ok: true, enviado: motivo === '', motivo: motivo, hora: agora.hora, tipo: tipo };
}

/** 14.27: nomes dos e-mails de sessao, como o historico e o balao os mostram. */
var AGE_EMAIL_NOME = { confirmacao: 'E-mail do agendamento', serie: 'E-mail das sessões agendadas', lembrete48: 'Primeiro lembrete', lembrete: 'Segundo lembrete', lembrete_dia: 'Lembrete do dia',
  cancelamento: 'E-mail do cancelamento', remarcacao: 'E-mail do reagendamento', pedido_aprovado: 'E-mail do pedido aprovado', pedido_recusado: 'E-mail do pedido recusado', novo_link: 'E-mail de novo link' };
var AGE_EMAIL_MOTIVO = { sem_email: 'paciente sem e-mail', sem_conexao: 'conta de e-mail não conectada', cota: 'limite de e-mails do dia', inativo: 'paciente inativo', falha: 'falha no envio' };
function _ageQuandoCurto_(dataHora) { var t = String(dataHora || '').trim().split(' '); return t[0] ? _ageDiaMes_(t[0]) + (t[1] ? ' às ' + _lemHora_(t[1]) : '') : ''; }
/**
 * 14.27: historico de eventos de uma sessao, do mais novo ao mais antigo: [{ em, texto, erro }].
 * Junta o que foi registrado em `Eventos_Sessoes` com o que as colunas da sessao e os pedidos ja contam. So leitura.
 * `incompleto`: a sessao e anterior ao primeiro registro (o que veio antes sai so das marcas que a sessao guarda).
 */
function profLerHistoricoSessao(s, id) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false);
  var x = ctx.sessoes.filter(function (y) { return y.id === String(id || '').trim(); })[0];
  if (!x || _ageSemRegistro_(x) && x.cancelada_por !== 'engano') return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  var abaE = _ageAba_(alvo.controle, ABA_EVENTOS_SESSOES, COLUNAS_EVENTOS_SESSOES, false);
  var todos = abaE ? _ageLer_(abaE) : [], meus = todos.filter(function (e) { return e.sessao_id === x.id; });
  var primeiro = todos.length ? todos.map(function (e) { return e.em; }).sort()[0] : '';
  var quem = function (q) { return q === 'paciente' ? 'o paciente' : (q === 'profissional' ? 'você' : 'o sistema'); };
  var lista = [], tem = {}, ordem = 0;
  var por = function (em, texto, erro) { if (em) lista.push({ em: em, texto: texto, erro: !!erro, o: ordem }); };
  meus.forEach(function (e) {
    var d = String(e.detalhe || '').split('|');
    tem[e.tipo] = true; ordem++; // no mesmo minuto, vale a ordem em que foram registrados
    if (e.tipo === 'mudou') { var m = String(e.detalhe).split('>'); por(e.em, 'Dia ou hora alterados por ' + quem(e.quem) + ': de ' + _ageQuandoCurto_(m[0]) + ' para ' + _ageQuandoCurto_(m[1]) + '.'); }
    else if (e.tipo === 'status') por(e.em, 'Status marcado por ' + quem(e.quem) + ': ' + ({ realizada: 'Realizada', falta: 'Falta', agendada: 'Agendada' }[d[0]] || d[0]) + '.');
    else if (e.tipo === 'cancelada') por(e.em, 'Sessão cancelada ' + (d[0] === 'paciente' ? 'pelo paciente' : 'por você') + (d[2] ? (d[2] === 'Sim' ? ', dentro do prazo' : ', fora do prazo') : '') + (d[1] === 'Sim' ? ', cobrada.' : ', não cobrada.'));
    else if (e.tipo === 'apagada') por(e.em, 'Sessão apagada por você (marcada por engano).');
    else if (e.tipo === 'reagendada') { var n = ctx.sessoes.filter(function (y) { return y.id === d[0]; })[0]; por(e.em, 'Sessão reagendada' + (n ? ' para ' + _ageDiaMes_(n.data) + ' às ' + _lemHora_(n.hora_inicio) : '') + '.'); }
    else if (e.tipo === 'confirmou') por(e.em, 'O paciente confirmou a presença.');
    else if (e.tipo === 'whatsapp') por(e.em, 'WhatsApp aberto por você, com a mensagem da sessão.');
    else if (e.tipo === 'email') {
      var nome = AGE_EMAIL_NOME[d[0]] || 'E-mail';
      tem['email:' + d[0]] = true;
      if (d[1]) por(e.em, nome + ' não foi enviado: ' + (AGE_EMAIL_MOTIVO[d[1]] || d[1]) + '.', true);
      else por(e.em, nome + ' enviado' + (d[2] === 'clique' ? ', pelo seu clique.' : ', sozinho.'));
    }
  });
  ordem = 0;
  // o que as colunas da sessao ja contam (sempre: a criacao; so quando nao ha registro: confirmacao, lembretes e cancelamento)
  var orig = _ageReagendadaDe_(ctx, x);
  por(x.criado_em, orig ? 'Sessão criada pelo reagendamento da sessão de ' + _ageDiaMes_(orig.data) + ' às ' + _lemHora_(orig.hora_inicio) + '.'
    : (x.reposicao_de ? 'Sessão de reposição criada.' : (x.origem === 'pedido' || x.origem === 'paciente' ? 'Sessão criada a partir do pedido do paciente.' : 'Sessão criada por você.')));
  var marca = function (v) { return _lemDia_(String(v || '').slice(0, 10)) !== null ? String(v) : ''; };
  if (!tem.confirmou) por(marca(x.confirmada_em), 'O paciente confirmou a presença.');
  if (!tem['email:lembrete48']) por(marca(x.lembrete48_em), 'Primeiro lembrete enviado, sozinho.');
  if (!tem['email:lembrete']) por(marca(x.ultimo_aviso_em), 'Segundo lembrete enviado, sozinho.');
  if (!tem['email:lembrete_dia']) por(marca(x.lembrete_dia_em), 'Lembrete do dia enviado, sozinho.');
  if (!tem.cancelada && !tem.apagada && x.estado === 'cancelada' && x.cancelada_por !== 'engano' && x.cancelada_por !== 'edicao_serie')
    por(marca(x.cancelada_em), 'Sessão cancelada ' + (x.cancelada_por === 'paciente' ? 'pelo paciente' : 'por você') + (x.cobrada === 'Sim' ? ', cobrada.' : ', não cobrada.'));
  // pedidos do paciente sobre esta sessao e a resposta
  ctx.pedidos.forEach(function (p) {
    var daqui = p.sessao_id === x.id, nasceu = x.id === 'ag-' + p.id.slice(0, 56) || x.id === 'rep-' + p.id.slice(0, 56);
    if (!daqui && !nasceu) return;
    var oque = p.tipo === 'repor' ? 'reposição' : (p.tipo === 'agendar' ? 'agendamento' : 'reagendamento');
    por(p.criado_em, 'O paciente pediu ' + oque + (p.data ? ' para ' + _ageDiaMes_(p.data) + ' às ' + _lemHora_(p.hora) : ', com um horário sugerido') + '.');
    if (p.estado === 'aprovado') por(marca(p.decidido_em), 'Você aprovou o pedido de ' + oque + '.');
    else if (p.estado === 'recusado') por(marca(p.decidido_em), 'Você recusou o pedido de ' + oque + '.');
    else if (p.estado === 'vencido') por(p.venceu_em, 'O pedido de ' + oque + ' venceu sem resposta.', true); // 14.28
  });
  lista.sort(function (a, b) { return a.em < b.em ? 1 : (a.em > b.em ? -1 : b.o - a.o); });
  lista.forEach(function (e) { delete e.o; });
  return { ok: true, id: x.id, eventos: lista, incompleto: !primeiro || String(x.criado_em || '') < primeiro, desde: primeiro ? primeiro.slice(0, 10) : '' };
}
/** 14.27: o profissional tocou no botao do WhatsApp da sessao. So registra o toque: o sistema nao sabe se a mensagem foi enviada. */
function profRegistrarWhatsApp(s, id) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false);
  var x = ctx.sessoes.filter(function (y) { return y.id === String(id || '').trim(); })[0];
  if (!x || _ageSemRegistro_(x)) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  _ageLog_(alvo.controle, x.id, 'whatsapp', '');
  return { ok: true };
}

// ---------- acoes do paciente ----------

/** Paciente do cracha + a Controle do profissional dele. */
function _agePaciente_(sigla) {
  var paciente = buscarPaciente(sigla);
  if (!paciente) return { ok: false, erro: 'Paciente nao encontrado' };
  var controle = abrirControleDoProfissional(paciente.__profissional_id);
  if (!controle) return { ok: false, erro: 'Paciente nao encontrado' };
  var prof = buscarProfissional(paciente.__profissional_id) || {};
  return { ok: true, sigla: String(paciente.sigla).trim(), paciente: paciente, controle: controle, profissionalId: paciente.__profissional_id,
    profissional: String(prof.nome_completo || '').trim(), nome: String(paciente.ind_nome || paciente.nome || paciente.sigla).trim() };
}

/** As sessoes do paciente como a tela "Minhas sessoes" as recebe (sem valor e sem notas). */
function _ageMinhas_(ctx, alvo, agora) {
  var chave = _siglaChave_(alvo.sigla), horas = ctx.cfg.prazo_cancelar_horas;
  var pedidos = ctx.pedidos.filter(function (p) { return _siglaChave_(p.sigla) === chave; });
  var sessoes = ctx.sessoes.filter(function (x) { return _siglaChave_(x.sigla) === chave && !_ageSemRegistro_(x); }).map(function (x) {
    var futura = _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0, agendada = x.estado === 'agendada' || x.estado === '';
    var noPrazo = _ageNoPrazo_(x.data, x.hora_inicio, agora, horas);
    var pend = pedidos.filter(function (p) { return p.sessao_id === x.id && p.estado === 'pendente'; })[0];
    var ultimo = pedidos.filter(function (p) { return p.sessao_id === x.id; }).sort(function (a, b) { return a.criado_em < b.criado_em ? 1 : -1; })[0];
    return { id: x.id, data: x.data, hora: _lemHora_(x.hora_inicio), duracao_min: _ageDur_(x.duracao_min, ctx.cfg.duracao_slot_min),
      modalidade: x.modalidade === 'online' ? 'online' : 'presencial', estado: x.estado || 'agendada', reposicao: !!x.reposicao_de,
      reposta_em: _ageRepostaEm_(ctx, x.id), confirmada: !!x.confirmada_em, futura: futura,
      pode_confirmar: agendada && futura && !x.confirmada_em && _ageConfirmaAberta_(x.data, x.hora_inicio, agora, ctx.cfg), // 14.26.1
      confirma_abre: (agendada && futura && !x.confirmada_em && !_ageConfirmaAberta_(x.data, x.hora_inicio, agora, ctx.cfg)) ? _ageConfirmaAbreEm_(x.data, x.hora_inicio, ctx.cfg) : null,
      pode_cancelar: agendada && futura, pode_remarcar: agendada && futura && !pend,
      no_prazo: noPrazo, cobra_fora: !noPrazo && !x.reposicao_de && ctx.cfg.cobrar_cancel_fora === 'Sim', // 14.22: fora do prazo a tela avisa antes
      reagendada_para: (function (n) { return n ? { data: n.data, hora: _lemHora_(n.hora_inicio) } : null; })(_ageReagendadaEm_(ctx, x)),
      reagendada_de: (function (o) { return o ? { data: o.data, hora: _lemHora_(o.hora_inicio) } : null; })(_ageReagendadaDe_(ctx, x)),
      pode_repor: _agePodeRepor_(ctx, x) && !pend,
      meet_link: (agendada && futura && x.modalidade === 'online') ? (x.meet_link || '') : '', // 14.5
      endereco: (agendada && futura && x.modalidade !== 'online') ? _ageEndereco_(ctx.cfg, x.data, x.local) : '',
      mapa: (agendada && futura && x.modalidade !== 'online') ? _ageMapaDe_(ctx.cfg, x.data, x.local) : '',
      pedido: ultimo ? { tipo: ultimo.tipo, estado: ultimo.estado, data: ultimo.data, hora: _lemHora_(ultimo.hora), sugestao: ultimo.sugestao || '' } : null };
  }).sort(function (a, b) { var p = a.data + ' ' + a.hora, q = b.data + ' ' + b.hora; return p < q ? -1 : (p > q ? 1 : 0); });
  // 14.7: pedidos de agendamento do paciente — o que espera resposta e o que foi recusado ha ate 7 dias (so de horario que ainda nao passou)
  var hojeN = _lemDia_(agora.data);
  var agendar = pedidos.filter(function (p) {
    if (p.tipo !== 'agendar') return false;
    if (p.estado === 'vencido') return hojeN - _lemDia_(String(p.venceu_em).slice(0, 10)) <= 7; // 14.28: o pedido que venceu aparece como "sem resposta" por 7 dias
    if (!(_ageMinutosAte_(p.data, _lemHora_(p.hora), agora) > 0)) return false;
    if (p.estado === 'pendente') return true;
    var dec = _lemDia_(String(p.decidido_em || '').slice(0, 10));
    return p.estado === 'recusado' && dec !== null && hojeN - dec <= 7;
  }).map(function (p) { return { id: p.id, estado: p.estado, data: p.data, hora: _lemHora_(p.hora), modalidade: p.modalidade === 'online' ? 'online' : 'presencial',
      local_nome: (function (l) { return l ? l.nome : ''; })(((ctx.cfg && ctx.cfg.locais) || []).filter(function (y) { return y.id === p.local; })[0]) }; }) // 14.39
    .sort(function (a, b) { var p = a.data + ' ' + a.hora, q = b.data + ' ' + b.hora; return p < q ? -1 : (p > q ? 1 : 0); });
  return { ok: true, hoje: agora.data, agora_hora: agora.hora, antecedencia_horas: horas, cobra_fora_prazo: ctx.cfg.cobrar_cancel_fora === 'Sim', // 14.22
    confirmar_abre_horas: ctx.cfg.confirmar_abre_horas, // 14.26.1
    profissional: alvo.profissional, sessoes: sessoes, pedidos_agendar: agendar };
}

/**
 * 14.7: horarios pedidos por pacientes e ainda sem resposta (so os que nao passaram). Enquanto o profissional nao decide,
 * eles ficam fora da lista de horarios livres. `menosId`: pedido cuja reserva nao conta (o profissional escolhendo o horario dele).
 * A reserva nao impede o profissional de marcar ali: quem decide ocupacao continua sendo _ageOcupado_.
 */
function _ageReservas_(ctx, agora, menosId) {
  return ctx.pedidos.filter(function (p) {
    return p.estado === 'pendente' && p.id !== menosId && _lemDia_(p.data) !== null && !!_lemHora_(p.hora) && _ageMinutosAte_(p.data, _lemHora_(p.hora), agora) > 0;
  }).map(function (p) {
    var x = p.sessao_id ? ctx.sessoes.filter(function (y) { return y.id === p.sessao_id; })[0] : null;
    return { data: p.data, ini: _ageMin_(_lemHora_(p.hora)), dur: _ageDur_(x ? x.duracao_min : '', ctx.cfg.duracao_slot_min) };
  });
}

/** Proxima sessao agendada do paciente (para a faixa do Inicio): { data, hora, modalidade } ou null. */
function _ageProxima_(controle, sigla, agora) {
  var chave = _siglaChave_(sigla);
  var lista = _lembretesLer_(_ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false)).filter(function (x) {
    return _siglaChave_(x.sigla) === chave && (x.estado === 'agendada' || x.estado === '') && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
  }).sort(function (a, b) { var p = a.data + ' ' + a.hora_inicio, q = b.data + ' ' + b.hora_inicio; return p < q ? -1 : 1; });
  return lista.length ? { data: lista[0].data, hora: _lemHora_(lista[0].hora_inicio), modalidade: lista[0].modalidade === 'online' ? 'online' : 'presencial' } : null;
}

function lerMinhasSessoes(sigla) {
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  return _ageMinhas_(_ageCtx_(alvo.controle, false), alvo, _lemAgora_());
}

// 14.20: codigos das duas regras de agendamento do paciente (as opcoes sao as do Doctoralia, mais 24 e 48 horas, que ja existiam aqui).
// Primeiro agendamento: 'Nh' = N horas de margem (0h = nesse instante); 'amanha' = dia seguinte; 'Nd' = N dias de margem (2 a 7).
// Ultimo agendamento: 'Nd' = em N dias (1 a 6); 'Ns' = dentro de N semanas (1 a 24). Quem nunca escolheu fica com uma semana
// (decisao do usuario, 26/11/2026). AGENDAR_ULTIMO_PADRAO so e trocado pelas suites antigas, que pedem horarios a semanas de distancia.
var AGENDAR_PRIMEIRO_RE = /^(\d{1,3}h|amanha|[2-7]d)$/;
var AGENDAR_ULTIMO_RE = /^([1-6]d|([1-9]|1\d|2[0-4])s)$/;
var AGENDAR_ULTIMO_PADRAO = '1s';
/** De quando ate quando o paciente pode agendar: { horas (margem), de (primeiro dia), ate (ultimo dia ou '') }. Pura; o "agora" vem por parametro. */
function _ageAgendarLimites_(cfg, agora) {
  var hoje = _lemDia_(agora.data), p = String((cfg && cfg.agendar_primeiro) || ''), u = String((cfg && cfg.agendar_ultimo) || '');
  if (!AGENDAR_PRIMEIRO_RE.test(p)) p = (parseInt(cfg && cfg.antecedencia_min_horas, 10) >= 0 ? parseInt(cfg.antecedencia_min_horas, 10) : GRADE_CONFIG_PADRAO.antecedencia_min_horas) + 'h'; // quem nunca escolheu continua com a antecedencia de antes
  if (!AGENDAR_ULTIMO_RE.test(u)) u = AGENDAR_ULTIMO_PADRAO;
  var r = { horas: 0, de: agora.data, ate: '' };
  if (p === 'amanha') r.de = _lemIso_(hoje + 1);
  else if (/d$/.test(p)) r.de = _lemIso_(hoje + parseInt(p, 10));
  else r.horas = parseInt(p, 10);
  if (/d$/.test(u)) r.ate = _lemIso_(hoje + parseInt(u, 10));
  else if (/s$/.test(u)) r.ate = _lemIso_(hoje + 7 * parseInt(u, 10));
  return r;
}

/**
 * Horarios livres para o paciente em `dias` dias a partir de `deIso`: janelas da Grade, de
 * `duracao_slot_min` em `duracao_slot_min`, menos sessoes, bloqueios, feriados e o que esta a menos
 * que a antecedencia combinada. Saida: [ { data, hora, modalidades: ['presencial', 'online'], locais: [{ id, nome, tipo, endereco }] } ] (14.39).
 */
function _ageLivres_(ctx, janelas, deIso, dias, agora, horas) {
  var ini = _lemDia_(deIso), dur = ctx.cfg.duracao_slot_min, mapa = {}, lista = [];
  if (ini === null) return lista;
  var lim = horas === undefined ? _ageAgendarLimites_(ctx.cfg, agora) : null; // 14.20: so o paciente tem primeiro e ultimo agendamento disponivel
  var prazo = lim ? lim.horas : horas;                                       // 14.5: o profissional ve os livres sem o prazo do paciente
  var externos = ctx.externos || [];                                        // 14.5: ocupado na agenda pessoal do Google
  var reservas = _ageReservas_(ctx, agora, ctx.semReservaDe);               // 14.7: horarios pedidos e ainda sem resposta
  for (var k = 0; k < dias; k++) {
    var iso = _lemIso_(ini + k), dow = _ageDow_(ini + k);
    if (_ageFeriadoEm_(iso)) continue;
    if (lim && (iso < lim.de || (lim.ate && iso > lim.ate))) continue; // 14.20
    janelas.forEach(function (j) {
      if (j.dia_semana !== dow) return;
      var locsJ = _ageJanelaLocais_(ctx.cfg, j, iso); // 14.39: onde o profissional atende nesse periodo, nessa data
      if (!locsJ.length && (j.locais || []).length) return; // os locais marcados nao valem nessa data: o periodo nao oferece horario
      for (var t = j.ini; t + dur <= j.fim; t += dur) {
        var hora = ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + (t % 60)).slice(-2);
        if (!_ageNoPrazo_(iso, hora, agora, prazo) || _ageMinutosAte_(iso, hora, agora) <= 0) continue; // 14.5: horario que ja comecou nunca e livre
        if (_ageOcupado_(ctx, iso, hora, dur, null)) continue;
        if (reservas.some(function (v) { return v.data === iso && _ageSobrepoe_(t, dur, v.ini, v.dur); })) continue;
        var abs = (ini + k) * 1440 + t;
        if (externos.some(function (e) { return abs < e.fim && e.ini < abs + dur; })) continue;
        var locsT = locsJ.filter(function (l) { return !_ageBloqueioDoLocal_(ctx, iso, t, dur, l.id); }); // 14.40: local bloqueado nesse horario nao e oferecido
        if (locsJ.length && !locsT.length) continue;
        var mods = j.modalidade === 'ambas' ? ['presencial', 'online'] : [j.modalidade === 'online' ? 'online' : 'presencial'];
        if (locsT.length) { mods = []; locsT.forEach(function (l) { if (mods.indexOf(l.tipo) === -1) mods.push(l.tipo); }); } // 14.39: a modalidade vem dos locais
        var chave = iso + ' ' + hora;
        if (!mapa[chave]) { mapa[chave] = { data: iso, hora: hora, modalidades: [], locais: [] }; lista.push(mapa[chave]); }
        mods.forEach(function (m) { if (mapa[chave].modalidades.indexOf(m) === -1) mapa[chave].modalidades.push(m); });
        locsT.forEach(function (l) { if (!mapa[chave].locais.some(function (y) { return y.id === l.id; })) mapa[chave].locais.push(_ageLocalPaciente_(l)); });
      }
    });
  }
  return lista.sort(function (a, b) { var p = a.data + ' ' + a.hora, q = b.data + ' ' + b.hora; return p < q ? -1 : (p > q ? 1 : 0); });
}

/** Horarios livres da semana que comeca em `de` (7 dias; padrao: hoje). */
/**
 * 14.29 (regra do usuario): a janela do reagendamento, em dias depois da sessao, pela frequencia das sessoes recorrentes do
 * paciente — semanal 3, quinzenal 7, mais espacadas 14. Sessao avulsa (sem recorrencia): 0, sem sugestoes. Pura.
 */
var AGE_FREQUENCIAS = { semanal: 3, quinzenal: 7, mensal: 14, livre: 0 }; // 14.29: o que o profissional escolhe no cadastro -> dias da janela
/** A frequencia que a recorrencia do paciente sugere ('' se ele nao tem sessoes recorrentes): semanal | quinzenal | mensal. */
function _ageFrequenciaDaSerie_(serie) {
  var d = _ageJanelaReagendar_(serie);
  return d === 3 ? 'semanal' : (d === 7 ? 'quinzenal' : (d === 14 ? 'mensal' : ''));
}
function _ageJanelaReagendar_(serie) {
  if (!serie) return 0;
  var cada = parseInt(serie.cada, 10) || 1;
  if (serie.unidade !== 'semana') return 14;
  return cada <= 1 ? 3 : (cada === 2 ? 7 : 14);
}
/** Os horarios livres dentro da janela, logo depois da sessao `x` (respeitando o periodo aberto ao paciente). So leitura. */
function _ageSugestoes_(ctx, alvo, x, agora) {
  var serie = x.serie_id ? ctx.series.filter(function (r) { return r.id === x.serie_id; })[0] : null;
  var freq = String((_agePacientes_(alvo.controle)[_siglaChave_(x.sigla)] || {}).frequencia || '');
  // a frequencia escolhida no cadastro vale sobre a da recorrencia; "sem frequencia fixa" desliga as sugestoes
  var dias = AGE_FREQUENCIAS.hasOwnProperty(freq) ? AGE_FREQUENCIAS[freq] : _ageJanelaReagendar_(serie), d = _lemDia_(x.data);
  if (!dias || d === null) return { dias: 0, livres: [] };
  var deIso = _lemIso_(d + 1), guardado = ctx.externos;
  ctx.externos = _calOcupados_(alvo.profissionalId, ctx.cfg, deIso, dias);
  var livres = _ageLivres_(ctx, _ageJanelas_(alvo.controle), deIso, dias, agora);
  ctx.externos = guardado;
  return { dias: dias, livres: livres };
}
function lerHorariosLivres(sigla, de, sessao) {
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  var agora = _lemAgora_();
  var deIso = _lemDia_(de) === null || String(de) < agora.data ? agora.data : String(de);
  var ctx = _ageCtx_(alvo.controle, false);
  ctx.externos = _calOcupados_(alvo.profissionalId, ctx.cfg, deIso, 7);
  var resp = { ok: true, de: deIso, hoje: agora.data, agenda_ate: _ageAgendarLimites_(ctx.cfg, agora).ate, livres: _ageLivres_(ctx, _ageJanelas_(alvo.controle), deIso, 7, agora) }; // 14.20: ate quando a agenda esta aberta
  var xs = sessao ? _ageDoPaciente_(ctx, alvo, sessao) : null; // 14.29: so a sessao do proprio paciente, e so se ainda esta agendada
  if (xs && (xs.estado === 'agendada' || xs.estado === '')) { var sg = _ageSugestoes_(ctx, alvo, xs, agora); resp.sugeridos = sg.livres; resp.janela_dias = sg.dias; }
  return resp;
}

/** 14.5: horarios livres para o PROFISSIONAL repor ou remarcar (14 dias a partir de `de`; sem o prazo do paciente). */
function profLerHorariosLivres(s, de, pedido) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var agora = _lemAgora_();
  var deIso = _lemDia_(de) === null || String(de) < agora.data ? agora.data : String(de);
  var ctx = _ageCtx_(alvo.controle, false);
  ctx.semReservaDe = String(pedido === undefined || pedido === null ? '' : pedido).trim(); // 14.7: escolhendo o horario de um pedido, a reserva dele nao conta
  ctx.externos = _calOcupados_(alvo.profissionalId, ctx.cfg, deIso, CAL_LIVRES_DIAS_PROF);
  return { ok: true, de: deIso, hoje: agora.data, dias: CAL_LIVRES_DIAS_PROF, livres: _ageLivres_(ctx, _ageJanelas_(alvo.controle), deIso, CAL_LIVRES_DIAS_PROF, agora, 0) };
}

/** O horario (data, hora) esta entre os livres do paciente? Devolve o slot ou null. */
function _ageSlotLivre_(ctx, controle, data, hora, agora) {
  if (ctx.profId && !ctx.externos) ctx.externos = _calOcupados_(ctx.profId, ctx.cfg, data, 1); // 14.5
  return _ageLivres_(ctx, _ageJanelas_(controle), data, 1, agora).filter(function (x) { return x.hora === hora; })[0] || null;
}

/**
 * 14.7 (decisao do usuario, 23/11/2026): o paciente PEDE o horario; a sessao so nasce quando o profissional aprova.
 * `dados`: { id, data, hora, modalidade }. Grava um pedido `agendar` pendente; o horario fica reservado ate a resposta.
 * O nome da acao nao mudou (chave tecnica).
 */
function pacienteAgendarSessao(sigla, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var id = String(d.id).trim(), agora = _lemAgora_();
  var ctx = _ageCtx_(alvo.controle, true);
  ctx.profId = alvo.profissionalId; // 14.5: o ocupado do Google entra na conferencia do horario
  var ja = ctx.pedidos.filter(function (p) { return p.id === id; })[0];
  if (ja) {
    if (_siglaChave_(ja.sigla) !== _siglaChave_(alvo.sigla)) return { ok: false, erro: 'Parametros incompletos' };
    var rd = _ageMinhas_(ctx, alvo, agora); rd.duplicado = true; return rd;
  }
  var data = String(d.data || '').trim(), hora = _lemHora_(d.hora);
  var slot = (_lemDia_(data) !== null && hora) ? _ageSlotLivre_(ctx, alvo.controle, data, hora, agora) : null;
  if (!slot) return { ok: false, codigo: 'ocupado', erro: MSG_AGE_ACABOU };
  var locP = _ageLocalDoSlot_(slot, d.local, d.modalidade); // 14.39: o local escolhido pelo paciente, se o horario o oferece
  var modalidade = locP ? locP.tipo : (slot.modalidades.indexOf(d.modalidade) !== -1 ? d.modalidade : slot.modalidades[0]);
  _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, 0, { id: id, sigla: alvo.sigla, tipo: 'agendar', sessao_id: '', data: data, hora: hora, estado: 'pendente',
    criado_em: agora.carimbo, modalidade: modalidade, local: locP ? locP.id : '' });
  _ageAvisarProfissional_(ctx, alvo.profissionalId, alvo.nome + ' pediu para agendar uma sessão em ' + _ageDiaMes_(data) + ' às ' + hora + (locP ? ' (' + locP.nome + ')' : '') + '.');
  return _ageMinhas_(_ageCtx_(alvo.controle, false), alvo, agora);
}

/**
 * 14.39: o local de um horario livre para o pedido do paciente: o que ele escolheu, se o horario o oferece; senao o primeiro da
 * modalidade pedida; senao o primeiro que o horario oferece (null se o horario nao traz locais).
 */
function _ageLocalDoSlot_(slot, localId, modalidade) {
  var ls = (slot && slot.locais) || [], id = String(localId === undefined || localId === null ? '' : localId).trim();
  var escolhido = id ? ls.filter(function (l) { return l.id === id; })[0] : null;
  if (escolhido) return escolhido;
  var daMod = ls.filter(function (l) { return l.tipo === modalidade; })[0];
  return daMod || ls[0] || null;
}
/** Sessao do proprio paciente pelo id (ou null). */
function _ageDoPaciente_(ctx, alvo, id) {
  var x = ctx.sessoes.filter(function (y) { return y.id === String(id || '').trim(); })[0];
  return x && _siglaChave_(x.sigla) === _siglaChave_(alvo.sigla) ? x : null;
}

function pacienteConfirmarSessao(sigla, id) {
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false), agora = _lemAgora_();
  var x = _ageDoPaciente_(ctx, alvo, id);
  if (!x || (x.estado !== 'agendada' && x.estado !== '') || _ageMinutosAte_(x.data, x.hora_inicio, agora) <= 0) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  if (!x.confirmada_em && !_ageConfirmaAberta_(x.data, x.hora_inicio, agora, ctx.cfg)) return { ok: false, erro: _ageConfirmaAbreFrase_(x.data, x.hora_inicio, ctx.cfg) }; // 14.26.1
  if (!x.confirmada_em) _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { confirmada_em: agora.carimbo, atualizado_em: agora.carimbo, gcal_sinc: 'pendente' }); // 14.11
  return _ageMinhas_(_ageCtx_(alvo.controle, false), alvo, agora);
}

/** 14.22: o cancelamento feito pelo paciente (direto ou ao pedir reagendamento): dentro ou fora do prazo, com a cobranca que a politica manda. */
function _ageCancelarPeloPaciente_(ctx, x, agora) {
  var noPrazo = _ageNoPrazo_(x.data, x.hora_inicio, agora, ctx.cfg.prazo_cancelar_horas);
  var cobrada = _ageCobrada_('cancel_paciente', noPrazo, !!x.reposicao_de, ctx.cfg);
  _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { estado: 'cancelada', cancelada_em: agora.carimbo, cancelada_por: 'paciente', cancel_no_prazo: noPrazo ? 'Sim' : 'Nao', cobrada: cobrada, atualizado_em: agora.carimbo });
  x.estado = 'cancelada'; x.cobrada = cobrada;
}
/** O paciente cancela a propria sessao. Dentro do prazo nao e cobrada; fora do prazo, segue a politica de cobranca. */
function pacienteCancelarSessao(sigla, id) {
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  var ctx = _ageCtx_(alvo.controle, false), agora = _lemAgora_();
  var x = _ageDoPaciente_(ctx, alvo, id);
  if (!x) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  if (x.estado === 'cancelada') { var rd = _ageMinhas_(ctx, alvo, agora); rd.duplicado = true; return rd; }
  if (x.estado !== 'agendada' && x.estado !== '') return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  if (!(_ageMinutosAte_(x.data, x.hora_inicio, agora) > 0)) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  _ageCancelarPeloPaciente_(ctx, x, agora); // 14.22: fora do prazo o paciente tambem cancela; a cobranca segue a politica (a tela avisa antes)
  _agePedidosFechar_(ctx, x.id, agora);
  _ageAvisarProfissional_(ctx, alvo.profissionalId, alvo.nome + ' cancelou a sessão de ' + _ageDiaMes_(x.data) + ' às ' + _lemHora_(x.hora_inicio) + '.');
  _calSincronizar_(alvo.controle, alvo.profissionalId, { max: 2, agora: agora }); // 14.5
  return _ageMinhas_(_ageCtx_(alvo.controle, false), alvo, agora);
}

/**
 * Pedido do paciente: remarcar a propria sessao (so com a antecedencia combinada) ou repor uma sessao cobrada.
 * `dados`: { id, tipo: 'remarcar' | 'repor', sessao_id, data, hora }. A agenda so muda quando o profissional aprova.
 */
function pacientePedirAgenda(sigla, dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var id = String(d.id).trim(), agora = _lemAgora_();
  var ctx = _ageCtx_(alvo.controle, true);
  ctx.profId = alvo.profissionalId; // 14.5
  if (ctx.pedidos.some(function (p) { return p.id === id; })) { var rd = _ageMinhas_(ctx, alvo, agora); rd.duplicado = true; return rd; }
  var tipo = d.tipo === 'repor' ? 'repor' : 'remarcar';
  var x = _ageDoPaciente_(ctx, alvo, d.sessao_id);
  if (!x) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  if (ctx.pedidos.some(function (p) { return p.sessao_id === x.id && p.estado === 'pendente'; })) return { ok: false, erro: 'Já existe um pedido aguardando resposta para esta sessão.' };
  if (tipo === 'remarcar') {
    if (x.estado !== 'agendada' && x.estado !== '') return { ok: false, erro: MSG_AGE_NAO_ACHEI };
    if (!(_ageMinutosAte_(x.data, x.hora_inicio, agora) > 0)) return { ok: false, erro: MSG_AGE_NAO_ACHEI };
  } else if (!_agePodeRepor_(ctx, x)) {
    return { ok: false, erro: 'Esta sessão não pode ser reposta.' };
  }
  var data = String(d.data || '').trim(), hora = _lemHora_(d.hora);
  // 14.5: nenhum horario livre serve -> o paciente escreve o horario ideal; o profissional escolhe o horario ao aprovar
  var sugestao = String(d.sugestao === undefined || d.sugestao === null ? '' : d.sugestao).replace(/\s+/g, ' ').trim().slice(0, AGENDA_SUGESTAO_MAX);
  if (sugestao && !data) {
    if (tipo === 'remarcar') _ageCancelarPeloPaciente_(ctx, x, agora); // 14.22 (decisao do usuario): o pedido de reagendar cancela a sessao na hora
    _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, 0, { id: id, sigla: alvo.sigla, tipo: tipo, sessao_id: x.id, data: '', hora: '', estado: 'pendente', criado_em: agora.carimbo, sugestao: sugestao });
    _ageAvisarProfissional_(ctx, alvo.profissionalId, alvo.nome + (tipo === 'remarcar' ? ' pediu reagendamento da sessão de ' : ' pediu reposição da sessão de ') +
      _ageDiaMes_(x.data) + (tipo === 'remarcar' ? ' às ' + _lemHora_(x.hora_inicio) : '') + ' e sugeriu: ' + sugestao);
    return _ageMinhas_(_ageCtx_(alvo.controle, false), alvo, agora);
  }
  if (d.preferido === true) { // 14.28 (pedido do usuario): nenhum horario livre serve -> o paciente diz o dia e a hora que prefere; o texto e opcional
    if (_lemDia_(data) === null || !hora || !(_ageMinutosAte_(data, hora, agora) > 0)) return { ok: false, erro: 'Escolha um dia e uma hora que ainda não passaram.' };
    if (tipo === 'remarcar') _ageCancelarPeloPaciente_(ctx, x, agora);
    _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, 0, { id: id, sigla: alvo.sigla, tipo: tipo, sessao_id: x.id, data: data, hora: hora, estado: 'pendente', criado_em: agora.carimbo, sugestao: sugestao });
    _ageAvisarProfissional_(ctx, alvo.profissionalId, alvo.nome + (tipo === 'remarcar' ? ' pediu reagendamento da sessão de ' : ' pediu reposição da sessão de ') +
      _ageDiaMes_(x.data) + ' e prefere ' + _ageDiaMes_(data) + ' às ' + hora + (sugestao ? ' (' + sugestao + ')' : '') + '.');
    return _ageMinhas_(_ageCtx_(alvo.controle, false), alvo, agora);
  }
  var slotR = (_lemDia_(data) === null || !hora) ? null : _ageSlotLivre_(ctx, alvo.controle, data, hora, agora);
  if (!slotR) return { ok: false, codigo: 'ocupado', erro: MSG_AGE_ACABOU };
  // 14.39: o paciente escolhe o local tambem ao reagendar; sem escolha, vale o da sessao original se o horario o oferece
  var locR = _ageLocalDoSlot_(slotR, d.local || x.local, x.modalidade === 'online' ? 'online' : 'presencial');
  if (tipo === 'remarcar') _ageCancelarPeloPaciente_(ctx, x, agora); // 14.22
  _ageGravar_(ctx.abaP, COLUNAS_PEDIDOS_AGENDA, 0, { id: id, sigla: alvo.sigla, tipo: tipo, sessao_id: x.id, data: data, hora: hora, estado: 'pendente', criado_em: agora.carimbo,
    local: locR ? locR.id : '' });
  _ageAvisarProfissional_(ctx, alvo.profissionalId, tipo === 'remarcar'
    ? alvo.nome + ' pediu reagendamento de ' + _ageDiaMes_(x.data) + ' às ' + _lemHora_(x.hora_inicio) + ' para ' + _ageDiaMes_(data) + ' às ' + hora + '.'
    : alvo.nome + ' pediu reposição da sessão de ' + _ageDiaMes_(x.data) + ', em ' + _ageDiaMes_(data) + ' às ' + hora + '.');
  if (tipo === 'remarcar') _calSincronizar_(alvo.controle, alvo.profissionalId, { max: 2, agora: agora }); // 14.22: a sessao original saiu da agenda
  return _ageMinhas_(_ageCtx_(alvo.controle, false), alvo, agora);
}

// ---------- lista do profissional, exclusao de paciente e gatilho ----------

/** Pedidos pendentes e eventos da agenda de todos os pacientes da Controle, por sigla (vao na lista do login: blocos do Inicio sem chamada nova). */
function _ageInicio_(controle) {
  var r = { pedidos: {}, eventos: {} };
  if (!controle || !controle.getSheetByName(ABA_SESSOES)) return r;
  // 19.7.1: pedidos e eventos saem so das abas de sessoes e de pedidos — sem a configuracao, as series e os bloqueios do _ageCtx_ (tres leituras a menos)
  var ctx = { controle: controle, sessoes: _ageLer_(_ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false)), pedidos: _ageLer_(_ageAba_(controle, ABA_PEDIDOS_AGENDA, COLUNAS_PEDIDOS_AGENDA, false)) };
  var pend = _agePedidosPendentes_(ctx, {});
  // 14.39: o nome do local do pedido — a configuracao so e lida quando ha pedido pendente com local (o Inicio continua enxuto, 19.7.1)
  if (pend.some(function (p) { return p.local && !p.local_nome; })) {
    var locsI = _ageConfig_(controle).locais || [];
    pend.forEach(function (p) { var l = p.local ? locsI.filter(function (y) { return y.id === p.local; })[0] : null; if (l) p.local_nome = l.nome; });
  }
  pend.forEach(function (p) { var k = _siglaChave_(p.sigla); (r.pedidos[k] = r.pedidos[k] || []).push(p); });
  _ageEventos_(ctx, {}, _lemAgora_()).forEach(function (e) { var k = _siglaChave_(e.sigla); (r.eventos[k] = r.eventos[k] || []).push(e); });
  return r;
}

/** Paciente excluido: sessoes e pedidos dele saem (a sigla pode voltar a ser usada por outro paciente). */
function _agendaApagarDoPaciente_(controle, sigla, guardar) {
  var alvo = _siglaChave_(sigla), fica = guardar || {}; // 19.6: `guardar` = { id da sessao: true } — so vale para a aba Sessoes
  [[ABA_SESSOES, COLUNAS_SESSOES], [ABA_SERIES, COLUNAS_SERIES], [ABA_PEDIDOS_AGENDA, COLUNAS_PEDIDOS_AGENDA], [ABA_LEMBRETES_AGENDA, COLUNAS_LEMBRETES_AGENDA]].forEach(function (par) { // 14.26: os lembretes vinculados a ele saem junto (21.1: as evolucoes FICAM — decisao do usuario, 07/12/2026: o registro de atendimento da Resolucao CFP 001/2009 fica guardado)
    var aba = _ageAba_(controle, par[0], par[1], false);
    if (!aba) return;
    _lembretesLer_(aba).reverse().forEach(function (x) { if (_siglaChave_(x.sigla) === alvo && !(par[0] === ABA_SESSOES && fica[x.id])) aba.deleteRow(x.__linha); });
    _ageEsquecer_(aba); // 14.12
  });
  // 14.36.1: os envios feitos so para ele (mensagens e lembretes de agendar) saem junto — outro paciente com a mesma sigla nao herda o aviso "ainda nao agendou"
  var abaEnv = _ageAba_(controle, ABA_ENVIOS_EMAIL, COLUNAS_ENVIOS_EMAIL, false);
  if (abaEnv) {
    _ageLer_(abaEnv).slice().sort(function (a, b) { return b.__linha - a.__linha; }).forEach(function (x) { if (x.para_tipo === 'um' && _siglaChave_(x.siglas) === alvo) abaEnv.deleteRow(x.__linha); });
    _ageEsquecer_(abaEnv);
  }
}

/**
 * Lembrete da sessao por e-mail: sai na primeira rodada do gatilho depois de faltarem 24 horas
 * (e so para sessao que ainda nao comecou). Chamada no fim de enviarLembretes_, de hora em hora.
 * A marca `ultimo_aviso_em` e gravada ANTES do envio, dentro da trava e relendo a celula: duas
 * rodadas nunca mandam o mesmo lembrete duas vezes. Devolve so contagens.
 */
function enviarAvisosSessao_(quando) {
  var agora = _lemAgora_(quando);
  var r = { profissionais: 0, sessoes: 0, vencendo: 0, enviados: 0, ja_enviados: 0, desligados: 0, sem_email: 0, sem_conexao: 0, inativos: 0, sem_cota: 0, falhas: 0, calendar: 0, recolocados: 0, meet_sinc: 0, links_novos: 0 };
  lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_PROFISSIONAIS).forEach(function (prof) {
    try {
      if (!prof.profissional_id || !_estaAtivo_(prof.ativo)) return;
      var controle = abrirControleDoProfissional(prof.profissional_id);
      var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
      r.recolocados += _calRecolocar_(controle, prof.profissional_id, agora); // 14.11: evento apagado direto no Google volta para a fila
      r.calendar += Object.keys(_calSincronizar_(controle, prof.profissional_id, { max: CAL_SINC_RODADA, agora: agora, contar: true })).length; // 14.5: series e o que ficou pendente
      r.calendar += _calSincLembretes_(controle, prof.profissional_id, { max: CAL_SINC_RODADA, agora: agora }); // 14.31
      r.meet_sinc += _meetSincPendentes_(controle, prof.profissional_id, agora); // 21.4.5
      r.links_novos += _ageEnviarFilaLinksNovos_(controle, prof.profissional_id, agora); // 21.4.5
      var sessoes = _lembretesLer_(aba);
      if (!sessoes.length) return;
      r.profissionais++;
      r.sessoes += sessoes.length;
      // 14.4: cada lembrete com a sua caixa e a sua marca (14.33: sao tres)
      var devidas = [], msgs = _msgLer_(controle);
      sessoes.forEach(function (x) {
        if (x.estado !== 'agendada' && x.estado !== '') return;
        var m = _ageMinutosAte_(x.data, x.hora_inicio, agora), caixas = _ageAvisosDaSessao_(x.avisos);
        if (m === null || m <= 0) return;
        // 14.30: cada lembrete sai na antecedencia que o profissional escolheu (padrao 48 h e 36 h), nunca de madrugada, e so se estiver ligado
        var e1 = _msgEnvia_(x.data, x.hora_inicio, msgs.lembrete48.horas), e2 = _msgEnvia_(x.data, x.hora_inicio, msgs.lembrete.horas), e3 = _msgEnvia_(x.data, x.hora_inicio, msgs.lembrete_dia.horas);
        var caixaDia = caixas.indexOf('lembrete_dia') !== -1; // 14.33: `_ageAvisosDaSessao_` ja da o lembrete do dia a sessao antiga que tem o segundo lembrete
        if (msgs.lembrete48.ligado && e1 && agora.carimbo >= e1 && (e1 >= e2 || agora.carimbo < e2) && !x.lembrete48_em && caixas.indexOf('lembrete48') !== -1) devidas.push({ x: x, tipo: 'lembrete48', coluna: 'lembrete48_em' });
        if (msgs.lembrete.ligado && e2 && agora.carimbo >= e2 && (e2 >= e3 || agora.carimbo < e3) && !x.ultimo_aviso_em && caixas.indexOf('lembrete') !== -1) devidas.push({ x: x, tipo: 'lembrete', coluna: 'ultimo_aviso_em' });
        if (msgs.lembrete_dia.ligado && e3 && agora.carimbo >= e3 && !x.lembrete_dia_em && caixaDia) devidas.push({ x: x, tipo: 'lembrete_dia', coluna: 'lembrete_dia_em' });
      });
      if (!devidas.length) return;
      var cfg = _ageConfig_(controle);
      if (cfg.avisos_sessao !== 'Sim') { r.desligados += devidas.length; return; }
      if (!_emailPermitido_(prof.profissional_id)) { r.sem_conexao += devidas.length; return; } // 14.10
      var pacs = _agePacientes_(controle);
      var ctx = { cfg: cfg, controleLog: controle, abaS: aba }; // 14.27: o lembrete enviado entra no historico e no ultimo aviso
      var header = _garantirColunas_(aba, COLUNAS_SESSOES);
      var colId = header.indexOf('id') + 1;
      devidas.forEach(function (item) {
        var x = item.x, colMarca = header.indexOf(item.coluna) + 1;
        r.vencendo++;
        var pac = pacs[_siglaChave_(x.sigla)];
        if (!pac || !pac.ativo) { r.inativos++; return; }
        if (!pac.email) { r.sem_email++; return; }
        var reserva;
        try {
          reserva = _comTrava_(function () {
            if (String(aba.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() !== x.id) return 'mudou';
            if (String(aba.getRange(x.__linha, colMarca).getDisplayValues()[0][0]).trim()) return 'ja';
            aba.getRange(x.__linha, colMarca).setValue(_lemCelula_(agora.carimbo)); _ageEsquecer_(aba); // 14.12: marca gravada direto na celula
            return 'ok';
          });
        } catch (erroTrava) { reserva = 'falha'; }
        if (reserva === 'ja' || reserva === 'mudou') { r.ja_enviados++; return; }
        if (reserva !== 'ok') { r.falhas++; return; }
        var motivo = _ageAvisarPaciente_(ctx, prof.profissional_id, pac, item.tipo, x, item.tipo);
        if (!motivo) { r.enviados++; return; }
        if (motivo === 'cota') r.sem_cota++; else r.falhas++;
        _comTravaSeDer_(function () { aba.getRange(x.__linha, colMarca).setValue(''); _ageEsquecer_(aba); });
      });
    } catch (e) {
      r.falhas++;
      console.error('agenda: ' + String(e && e.message || e).slice(0, 160));
    }
  });
  if (_AGE_LOG_.length) _comTravaSeDer_(_ageLogGravar_); // 14.27: os lembretes enviados entram no historico
  return r;
}


// ------------------------------------------------------------
// monitorarPing_ — monitor horario da implantacao de producao
// ------------------------------------------------------------

/**
 * Chama o ping da implantacao de producao. Se a resposta nao tiver
 * ok:true e versao_pacote, avisa o dono por e-mail (no maximo 1 por hora).
 *
 * O limite de tempo e o proprio do UrlFetchApp (~60 s, nao configuravel
 * no Apps Script); o tempo decorrido vai para o log.
 */
function monitorarPing_() {
  var inicio = new Date();
  var codigo = 0;
  var corpo = '';
  var falha = '';

  try {
    var resp = UrlFetchApp.fetch(E3_PING_URL, {
      method: 'post',
      contentType: 'text/plain;charset=utf-8',
      payload: JSON.stringify({ acao: 'ping' }),
      followRedirects: true,
      muteHttpExceptions: true
    });
    codigo = resp.getResponseCode();
    corpo = resp.getContentText();
  } catch (e) {
    falha = 'excecao na chamada: ' + String(e);
  }

  if (!falha && codigo !== 200) {
    falha = 'HTTP ' + codigo;
  }
  if (!falha) {
    var dados = null;
    try { dados = JSON.parse(corpo); } catch (e) { dados = null; }
    if (!dados || dados.ok !== true || !dados.versao_pacote) {
      falha = 'resposta sem ok:true e versao_pacote';
    }
  }

  var decorrido = Math.round((new Date().getTime() - inicio.getTime()) / 1000);
  try {
    _envioLimparAudiosColegas_();
  } catch (eExp) {
    console.error('E3 monitor expurgo audio: ' + _envioLogSeguro_(eExp));
  }
  if (!falha) {
    Logger.log('E3 monitor: ping OK em ' + decorrido + ' s.');
    return { ok: true, segundos: decorrido };
  }

  console.error('E3 monitor: ' + falha + ' (' + decorrido + ' s).');
  var enviado = _e3AvisarFalhaPing_(inicio, falha, codigo, corpo);
  return { ok: false, falha: falha, segundos: decorrido, email_enviado: enviado };
}

/**
 * E-mail de aviso ao dono, no maximo 1 por hora.
 */
function _e3AvisarFalhaPing_(agora, falha, codigo, corpo) {
  var props = PropertiesService.getScriptProperties();
  var ultimo = Number(props.getProperty(E3_PROP_ULTIMO_AVISO) || 0);
  var agoraMs = agora.getTime();
  if (ultimo && (agoraMs - ultimo) < 3600000) {
    Logger.log('E3 monitor: aviso silenciado (menos de 1 h desde o ultimo).');
    return false;
  }

  var dono = _e3EmailDoDono_();
  if (!dono) {
    console.error('E3 monitor: sem e-mail do dono; aviso nao enviado.');
    return false;
  }

  var quando = Utilities.formatDate(agora, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss');
  var texto =
    'O monitor horário não conseguiu confirmar que o servidor está no ar.\n\n' +
    'Hora (America/Sao_Paulo): ' + quando + '\n' +
    'Problema: ' + falha + '\n' +
    'Código HTTP: ' + (codigo ? codigo : '(sem resposta)') + '\n\n' +
    'Início da resposta (200 caracteres):\n' + e3Truncar(corpo, 200) + '\n\n' +
    'Confira a implantação de produção e a página Execuções do projeto.';

  try {
    MailApp.sendEmail({
      to: dono,
      subject: 'COGNIATIVO - servidor sem resposta no ping',
      body: texto,
      name: 'COGNIATIVO'
    });
    props.setProperty(E3_PROP_ULTIMO_AVISO, String(agoraMs));
    Logger.log('E3 monitor: aviso enviado ao dono.');
    return true;
  } catch (e) {
    console.error('E3 monitor: falha ao enviar e-mail: ' + String(e));
    return false;
  }
}


// ------------------------------------------------------------
// instalarGatilhos — uso unico
// ------------------------------------------------------------

/**
 * Remove gatilhos anteriores (backup e monitor, inclusive os que apontam
 * para o nome antigo backupDiario_) e cria UM so: monitorarPing_ diario.
 * O backup nao tem gatilho — e sob demanda (decisao do usuario de 30/09).
 * Rodada uma vez; repetir e seguro (apaga antes de criar).
 */
function instalarGatilhos() {
  var alvos = ['backupDiario_', 'backupSobDemanda_', 'monitorarPing_', 'enviarLembretes_'];
  var removidos = 0;

  var existentes = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existentes.length; i++) {
    if (alvos.indexOf(existentes[i].getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(existentes[i]);
      removidos++;
    }
  }

  ScriptApp.newTrigger('monitorarPing_')
    .timeBased()
    .atHour(7)
    .everyDays(1)
    .inTimezone('America/Sao_Paulo')
    .create();

  // 19.2.1: lembretes por e-mail (a hora de cada item e escolhida pelo profissional; o e-mail sai na primeira
  // rodada depois dela). 19.2.3: a rodada passou de hora em hora para a cada 5 minutos — com a rodada horaria o
  // e-mail chegava ate uma hora depois do horario escolhido.
  ScriptApp.newTrigger('enviarLembretes_')
    .timeBased()
    .everyMinutes(5)
    .create();

  var msg = 'E3: ' + removidos + ' gatilho(s) antigo(s) removido(s). Criados: ' +
            'monitorarPing_ (diario, entre 7 h e 8 h, America/Sao_Paulo) e ' +
            'enviarLembretes_ (a cada 5 minutos). ' +
            'Backup e sob demanda (rodarBackupAgora), sem gatilho.';
  Logger.log(msg);
  return msg;
}


// ------------------------------------------------------------
// Execucao manual (Pacote E3, 30/09/2026)
// ------------------------------------------------------------
//
// backupSobDemanda_ e monitorarPing_ terminam em `_`, o que no Apps Script
// marca funcao PRIVADA: o gatilho de tempo chama sem problema, mas ela nao
// aparece no seletor de funcao do editor. Estes dois involucros publicos
// existem so para permitir a execucao manual de verificacao (pelo editor
// ou por `clasp run`), sem renomear o que instalarGatilhos registra como
// handler.
//
// Nao sao acao do doPost: o web app so roteia pelo switch de doPost, logo
// isto NAO amplia a superficie exposta na web.

/**
 * 18.1.4: funcao de verificacao do clasp run — so leitura, sem tocar em dado algum.
 * Uso: clasp --user run run-function versaoDoServidor
 */
function versaoDoServidor() {
  return { ok: true, versao_pacote: VERSAO_PACOTE, politica_versao: POLITICA_VERSAO, hora_servidor: _e3HoraServidor_() };
}

function rodarBackupAgora() {
  return backupSobDemanda_();
}

function rodarMonitorAgora() {
  return monitorarPing_();
}

// ---------- Pacote 14.5: endereco do consultorio, evento em anexo (.ics) e Google Calendar ----------
// O espelho e de MAO UNICA (do COGNIATIVO para o Google) e nunca bloqueia a agenda: toda gravacao que muda o que o
// Calendar mostra marca a sessao com gcal_sinc = 'pendente' (_ageGravar_), e _calSincronizar_ cria, muda ou apaga o
// evento — na propria acao (ate 3) e no gatilho de 5 minutos (series e o que falhou). Vale para o profissional que
// conectou a propria conta (14.8) e, sem conectar, para o dono do script; sempre com a chave `google_calendar` = Sim
// na Config_Agenda (nasce 'Nao'). Acesso pela API REST com o token de quem conectou (_calToken_).

function _age2_(n) { return ('0' + Math.floor(n)).slice(-2); }

// ---------- 14.38: locais de atendimento ----------
// Aba `Locais` na Controle, uma linha por local, texto literal (molde dos lembretes). O atendimento on-line e um local como os outros.
// A aba nasce no primeiro Salvar; ate la os locais sao DEDUZIDOS da Config (o on-line, o endereco de hoje e o "novo endereco a partir de"),
// e tudo funciona como antes. A sessao guarda o id do local na coluna `local`; sem ele, vale o local padrao da modalidade naquela data.
var ABA_LOCAIS = 'Locais';
var COLUNAS_LOCAIS = ['id', 'nome', 'tipo', 'endereco', 'cor', 'valor', 'duracao_min', 'desde', 'ativo', 'criado_em', 'atualizado_em',
  'mapa_link']; // 14.43: o link do Google Maps do local (o do botao Compartilhar), colado pelo profissional
var LOCAIS_CORES = ['azul', 'safira', 'turquesa', 'verde-agua', 'bambu', 'oliva', 'lilas', 'violeta', 'rosa', 'ameixa', 'areia', 'cinza'];
var LOCAIS_MAX = 20;

function _locaisDeduzidos_(cfg) {
  var c = cfg || {}, ls = [
    { id: 'loc-online', nome: 'On-line', tipo: 'online', endereco: '', cor: 'azul', valor: '', duracao_min: '', desde: '', ativo: true, deduzido: true },
    { id: 'loc-consultorio', nome: 'Consultório', tipo: 'presencial', endereco: String(c.endereco || ''), cor: 'verde-agua', valor: '', duracao_min: '', desde: '', ativo: true, deduzido: true }];
  if (c.endereco_novo && c.endereco_novo_desde) ls.push({ id: 'loc-consultorio-novo', nome: 'Consultório (novo endereço)', tipo: 'presencial', endereco: String(c.endereco_novo),
    cor: 'lilas', valor: '', duracao_min: '', desde: String(c.endereco_novo_desde), ativo: true, deduzido: true });
  return ls;
}
function _locaisLer_(controle, cfg) {
  var aba = controle ? _ageAba_(controle, ABA_LOCAIS, null, false) : null; // 14.45: a mesma aba que o lote pediu
  var linhas = aba ? _lembretesLer_(aba) : [];
  if (!linhas.length) return _locaisDeduzidos_(cfg);
  return linhas.map(function (l) {
    return { id: String(l.id), nome: String(l.nome || ''), tipo: l.tipo === 'online' ? 'online' : 'presencial', endereco: l.tipo === 'online' ? '' : String(l.endereco || ''),
      cor: LOCAIS_CORES.indexOf(l.cor) !== -1 ? l.cor : 'cinza', valor: String(l.valor || ''), duracao_min: parseInt(l.duracao_min, 10) > 0 ? parseInt(l.duracao_min, 10) : '',
      desde: _lemDia_(l.desde) === null ? '' : String(l.desde), ativo: String(l.ativo || '').toLowerCase() !== 'nao', deduzido: false,
      mapa_link: l.tipo === 'online' ? '' : _mapaLinkLimpo_(l.mapa_link) };
  });
}
/** O local de uma sessao: o gravado nela (se ainda combina com a modalidade); senao o padrao — o on-line, ou o presencial que vale naquela data. Funcao pura. */
function _ageLocalDe_(cfg, x) {
  var ls = (cfg && cfg.locais) || [], online = x && x.modalidade === 'online', tipo = online ? 'online' : 'presencial';
  var gravado = (x && x.local) ? ls.filter(function (l) { return l.id === x.local; })[0] : null;
  if (gravado && gravado.tipo === tipo) return gravado;
  var data = String((x && x.data) || '');
  var doTipo = ls.filter(function (l) { return l.tipo === tipo && l.ativo; });
  if (online) return doTipo[0] || null;
  var valem = doTipo.filter(function (l) { return !l.desde || !data || l.desde <= data; }), melhor = null;
  valem.forEach(function (l) { if (!melhor || String(l.desde || '') > String(melhor.desde || '')) melhor = l; });
  return melhor || doTipo[0] || null;
}
/**
 * Cria ou edita um local de atendimento. `dados`: { id, nome, tipo, endereco, cor, valor, duracao_min, desde, ativo }.
 * No primeiro Salvar a aba nasce com os locais deduzidos (os ids nao mudam) e depois recebe a mudanca. O tipo de um local que ja tem
 * sessao nao muda (a sessao perderia o sentido); desativar some das listas e as sessoes antigas continuam com ele.
 */
function profSalvarLocal(s, dados, periodo) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id)) return { ok: false, erro: 'Parametros incompletos' };
  var id = String(d.id).trim(), agora = _lemAgora_();
  var limpa = function (v, max) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); };
  var nome = limpa(d.nome, 60), tipo = d.tipo === 'online' ? 'online' : 'presencial', cor = String(d.cor || '');
  if (!nome) return { ok: false, codigo: 'sem_nome', erro: 'Escreva o nome do local.' };
  if (LOCAIS_CORES.indexOf(cor) === -1) return { ok: false, codigo: 'sem_cor', erro: 'Escolha a cor do local.' };
  var desde = String(d.desde || '').trim();
  if (desde && _lemDia_(desde) === null) return { ok: false, erro: 'Data inválida.' };
  var dur = parseInt(d.duracao_min, 10);
  // 14.43: o link do Google Maps e opcional; cliente antigo (sem o campo) nao apaga o que esta gravado
  var mapaDado = d.mapa_link !== undefined && d.mapa_link !== null, mapaLink = (mapaDado && tipo !== 'online') ? String(d.mapa_link).trim() : '';
  if (mapaLink && !_mapaLinkLimpo_(mapaLink)) return { ok: false, codigo: 'mapa_link', erro: 'Cole o link do Google Maps: no Maps, toque em Compartilhar e copie o link.' };
  var cfg = _ageConfig_(alvo.controle), atuais = cfg.locais || [];
  var aba = _ageAba_(alvo.controle, ABA_LOCAIS, COLUNAS_LOCAIS, true);
  if (!_lembretesLer_(aba).length) { // primeira vez: os deduzidos viram linhas, com os mesmos ids
    _locaisDeduzidos_(cfg).forEach(function (l) {
      _ageGravar_(aba, COLUNAS_LOCAIS, 0, { id: l.id, nome: l.nome, tipo: l.tipo, endereco: l.endereco, cor: l.cor, valor: '', duracao_min: '', desde: l.desde, ativo: 'Sim', criado_em: agora.carimbo, atualizado_em: agora.carimbo });
    });
  }
  var linhas = _lembretesLer_(aba), existente = linhas.filter(function (x) { return x.id === id; })[0];
  if (!existente && linhas.length >= LOCAIS_MAX) return { ok: false, erro: 'Limite de locais atingido.' };
  if (linhas.some(function (x) { return x.id !== id && String(x.nome || '').toLowerCase() === nome.toLowerCase(); })) return { ok: false, codigo: 'nome_repetido', erro: 'Já existe um local com esse nome.' };
  if (existente && existente.tipo !== tipo) {
    var usado = _ageLer_(_ageAba_(alvo.controle, ABA_SESSOES, COLUNAS_SESSOES, false)).some(function (x) { return x.local === id; }) || atuais.filter(function (l) { return l.tipo === existente.tipo && l.ativo; }).length <= 1;
    if (usado) return { ok: false, codigo: 'tipo_em_uso', erro: 'O tipo deste local não pode mudar: ele já tem sessões ou é o único desse tipo. Crie outro local.' };
  }
  var ativo = d.ativo !== false;
  if (!ativo) { // sempre sobra um local ativo de cada tipo que ja existe: a sessao sem local precisa de um padrao
    var outros = linhas.filter(function (x) { return x.id !== id && x.tipo === tipo && String(x.ativo || '').toLowerCase() !== 'nao'; });
    if (!outros.length) return { ok: false, codigo: 'ultimo', erro: 'Este é o único local ' + (tipo === 'online' ? 'on-line' : 'presencial') + ' ativo. Crie ou reative outro antes de desativar este.' };
  }
  var campos = { nome: nome, tipo: tipo, endereco: tipo === 'online' ? '' : limpa(d.endereco, 200), cor: cor,
    valor: String(d.valor === undefined || d.valor === null ? '' : d.valor).replace(/[^0-9.,]/g, '').slice(0, 12), duracao_min: (dur >= 10 && dur <= 240) ? String(dur) : '',
    desde: desde, ativo: ativo ? 'Sim' : 'Nao', atualizado_em: agora.carimbo };
  if (!existente) { campos.id = id; campos.criado_em = agora.carimbo; }
  if (mapaDado || tipo === 'online') campos.mapa_link = mapaLink;
  _ageGravar_(aba, COLUNAS_LOCAIS, existente ? existente.__linha : 0, campos);
  _ageEsquecer_(aba);
  if (_MEMO_.age) _MEMO_.age.cfg = new Map(); // a configuracao guardada na chamada leva os locais: le de novo
  return _ageResposta_(alvo, { ok: true }, periodo, agora);
}

/** Endereco do consultorio que vale na data da sessao (o novo a partir de `endereco_novo_desde`). */
function _ageEndereco_(cfg, dataIso, localId) {
  var c = cfg || {};
  if (c.locais && c.locais.length) { // 14.38: o endereco e o do local da sessao (ou o do local presencial que vale na data)
    var loc = _ageLocalDe_(c, { modalidade: 'presencial', data: dataIso, local: localId });
    if (loc) return loc.endereco || '';
  }
  if (c.endereco_novo && c.endereco_novo_desde && String(dataIso || '') >= c.endereco_novo_desde) return c.endereco_novo;
  return c.endereco || '';
}

/** Link que abre o endereco no mapa do aparelho (Google Maps). */
function _ageMapa_(endereco) {
  return endereco ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(endereco) : '';
}
/** 14.43: o link do Google Maps que o profissional colou no local — so endereco do proprio Google Maps; '' se nao for. Funcao pura. */
function _mapaLinkLimpo_(v) {
  var t = String(v === undefined || v === null ? '' : v).trim();
  if (/\.\.|%2e|%2f|%5c|\/url([\/?#]|$)/i.test(t)) return ''; // nada de subir de pasta nem do redirecionador do Google (/url?q=)
  return (t.length <= 1000 && /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(www\.)?google\.com(\.br)?\/maps[\/?]|maps\.google\.com(\.br)?\/)[A-Za-z0-9\-._~:\/?#@!$&()*+,;=%]*$/.test(t)) ? t : '';
}
/** 14.43: o mapa de uma sessao presencial — o link colado no local dela; sem ele, a busca pelo endereco, como sempre. */
function _ageMapaDe_(cfg, dataIso, localId) {
  var c = cfg || {}, loc = (c.locais && c.locais.length) ? _ageLocalDe_(c, { modalidade: 'presencial', data: dataIso, local: localId }) : null;
  return (loc && loc.mapa_link) || _ageMapa_(_ageEndereco_(c, dataIso, localId));
}

/** Instante de agora em UTC, no formato do .ics, e um numero de sequencia que so cresce (minutos). */
function _ageAgoraUtc_() {
  var d = new Date();
  return { carimbo: d.getUTCFullYear() + _age2_(d.getUTCMonth() + 1) + _age2_(d.getUTCDate()) + 'T' + _age2_(d.getUTCHours()) + _age2_(d.getUTCMinutes()) + _age2_(d.getUTCSeconds()) + 'Z',
    seq: Math.floor(d.getTime() / 60000) - 29000000 };
}

/** Data civil de Sao Paulo + minutos -> instante UTC do .ics (Sao Paulo = UTC-3, sem horario de verao desde 2019). */
function _ageIcsUtc_(iso, minLocal) {
  var t = minLocal + 180, m = t % 1440;
  return _lemIso_(_lemDia_(iso) + Math.floor(t / 1440)).replace(/-/g, '') + 'T' + _age2_(m / 60) + _age2_(m % 60) + '00Z';
}

/**
 * Evento(s) da sessao no formato iCalendar, para o anexo do e-mail. Titulo neutro ("Sessao com <profissional>"):
 * e o que aparece na agenda do paciente. Mesmo UID a cada envio: abrir o anexo de uma remarcacao atualiza o evento
 * guardado; o de cancelamento (METHOD:CANCEL) o retira.
 */
function _ageIcs_(sessoes, profissional, cfg, metodo, utc, convite) {
  var icsTexto = function (t) { return String(t === undefined || t === null ? '' : t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); };
  var dobra = function (linha) { var partes = []; for (var i = 0; i < linha.length; i += 60) partes.push((i ? ' ' : '') + linha.slice(i, i + 60)); return partes.join('\r\n'); };
  var icsParam = function (t) { return String(t === undefined || t === null ? '' : t).replace(/[\r\n";:,]/g, ' ').replace(/\s+/g, ' ').trim(); }; // valor de parametro: sem aspas nem separadores
  var icsEnd = function (t) { return String(t === undefined || t === null ? '' : t).replace(/[\s<>";,]/g, ''); };
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//COGNIATIVO//Agenda//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:' + metodo];
  (sessoes || []).forEach(function (x) {
    var ini = _ageMin_(_lemHora_(x.hora_inicio || x.hora));
    if (ini === null || _lemDia_(x.data) === null || !x.id) return;
    var dur = _ageDur_(x.duracao_min, cfg.duracao_slot_min), online = x.modalidade === 'online';
    var local = online ? (x.meet_link || 'On-line') : _ageEndereco_(cfg, x.data, x.local);
    L.push('BEGIN:VEVENT', 'UID:' + (x.id_convite || x.id) + '@cogniativo', 'DTSTAMP:' + utc.carimbo, 'SEQUENCE:' + utc.seq, // 14.35: `id_convite` = a sessao de origem de uma reagendada
      'DTSTART:' + _ageIcsUtc_(x.data, ini), 'DTEND:' + _ageIcsUtc_(x.data, ini + dur), 'SUMMARY:' + icsTexto('Sessão com ' + profissional));
    if (local) L.push('LOCATION:' + icsTexto(local));
    // 14.35: no convite, quem organiza e a conta que envia e o unico convidado e o paciente; RSVP=FALSE pede que o programa
    // de e-mail dele nao mande resposta ("Aceito") ao profissional — nada e lido de volta
    if (convite && convite.de && convite.para) L.push('ORGANIZER;CN=' + icsParam(profissional) + ':mailto:' + icsEnd(convite.de),
      'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE:mailto:' + icsEnd(convite.para));
    L.push('DESCRIPTION:' + icsTexto(online ? ('Sessão on-line.' + (x.meet_link ? ' ' + x.meet_link : '')) : 'Sessão presencial.'),
      'STATUS:' + (metodo === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'), 'TRANSP:OPAQUE', 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(dobra).join('\r\n') + '\r\n';
}

/** Chamada a API do Google Calendar. Devolve { codigo, corpo } — nunca lanca: quem chama decide o que fazer com a falha. */
function _calApi_(metodo, caminho, corpo, profId) {
  try {
    var token = _calToken_(profId); // 14.8: a conta que o profissional conectou; sem `profId`, a do script (funcoes do editor)
    if (!token) return { codigo: 0, corpo: null };
    var opcoes = { method: metodo, headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
    if (corpo !== undefined && corpo !== null) { opcoes.contentType = 'application/json'; opcoes.payload = JSON.stringify(corpo); }
    var r = UrlFetchApp.fetch('https://www.googleapis.com/calendar/v3' + caminho, opcoes);
    var texto = r.getContentText(), dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch (e) { dados = null; }
    if (r.getResponseCode() === 401 && profId) _cacheEsquecer_(['gcalat:' + profId]); // acesso vencido antes da hora: renova na proxima
    return { codigo: r.getResponseCode(), corpo: dados };
  } catch (e) {
    console.error('calendar: ' + String(e && e.message || e).slice(0, 160));
    return { codigo: 0, corpo: null };
  }
}

/**
 * O script consegue falar com o Google Calendar do dono? E a funcao que se roda no EDITOR para dar a autorizacao
 * (pelo `clasp run` o token e o de quem chama, sem o escopo do Calendar: la a resposta e 403).
 * Devolve so { ok, codigo, agendas, motivo } — nenhum nome de agenda.
 */
function autorizarGoogleCalendar() {
  var r = _calApi_('get', '/users/me/calendarList?maxResults=250&fields=items(id)');
  var erro = (r.corpo && r.corpo.error) || {};
  var motivo = (erro.errors && erro.errors[0] && erro.errors[0].reason) || erro.status || '';
  var saida = { ok: r.codigo === 200, codigo: r.codigo, agendas: (r.corpo && r.corpo.items) ? r.corpo.items.length : 0, motivo: String(motivo).slice(0, 60) };
  console.log('calendar: ' + JSON.stringify(saida));
  return saida;
}

/** 21.4.5 (1C.2): permissao da Meet API v2 (usa _calToken_ e nunca cria outro token OAuth do script). */
function _meetPermitido_(profId) {
  if (profId !== undefined && profId !== null) {
    var g = _gcalGuardada_(profId);
    if (g) return String(g.escopos || '').indexOf(GCAL_ESCOPO_MEET) !== -1;
    return _calDoDono_(profId);
  }
  return true;
}

function _meetApi_(metodo, caminho, corpo, profId) {
  var tentar = function () {
    var token = _calToken_(profId);
    if (!token) return { codigo: 0, corpo: null };
    var opcoes = { method: metodo, headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
    if (corpo !== undefined && corpo !== null) { opcoes.contentType = 'application/json'; opcoes.payload = JSON.stringify(corpo); }
    var r = UrlFetchApp.fetch('https://meet.googleapis.com/v2' + caminho, opcoes);
    var texto = r.getContentText(), dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch (e) { dados = null; }
    return { codigo: r.getResponseCode(), corpo: dados };
  };
  try {
    var res = tentar();
    if (res.codigo === 401 && profId && _gcalGuardada_(profId)) {
      _cacheEsquecer_(['gcalat:' + profId]);
      res = tentar();
    }
    return res;
  } catch (e) {
    console.error('meet: ' + _envioLogSeguro_(e));
    return { codigo: 0, corpo: null };
  }
}

/** 21.4.5 (1C.2): funcao de 1 clique no Editor do Apps Script apos clasp push para autorizar o escopo do Meet. */
function autorizarGoogleMeet() {
  var r = _meetApi_('post', '/spaces', { config: { accessType: 'TRUSTED' } });
  var saida = { ok: r.codigo === 200, codigo: r.codigo, spaceCriado: !!(r.corpo && r.corpo.name) };
  console.log('meet: ' + JSON.stringify(saida));
  return saida;
}

function _meetPayloadConfig_(ligarAuto, incluirAccessType) {
  var st = ligarAuto ? 'ON' : 'OFF';
  var cfg = {
    artifactConfig: {
      smartNotesConfig: { autoSmartNotesGeneration: st },
      transcriptionConfig: { autoTranscriptionGeneration: st }
    }
  };
  if (incluirAccessType) cfg.accessType = 'TRUSTED';
  return cfg;
}

/** Cria sala no Meet em 3 niveis (1: com auto conforme consentimento · 2: retry com auto OFF · 3: null -> Calendar createRequest). */
function _meetCriarSala_(profId, comAuto) {
  if (!_meetPermitido_(profId)) return null;
  var r1 = _meetApi_('post', '/spaces', { config: _meetPayloadConfig_(!!comAuto, true) }, profId);
  if (r1.codigo === 200 && r1.corpo && r1.corpo.name && r1.corpo.meetingUri) {
    return { space: String(r1.corpo.name), link: String(r1.corpo.meetingUri), auto: comAuto ? 'Sim' : 'Nao' };
  }
  if (comAuto) {
    var r2 = _meetApi_('post', '/spaces', { config: _meetPayloadConfig_(false, true) }, profId);
    if (r2.codigo === 200 && r2.corpo && r2.corpo.name && r2.corpo.meetingUri) {
      return { space: String(r2.corpo.name), link: String(r2.corpo.meetingUri), auto: 'Nao' };
    }
  }
  return null;
}

function _meetPatchArtefatos_(profId, spaceName, ligarAuto) {
  if (_TRAVA_ATIVA_) throw new Error('Chamada ao Meet nao pode rodar dentro de _comTrava_');
  var sp = String(spaceName || '').trim();
  if (!/^spaces\/[A-Za-z0-9_-]+$/.test(sp) || !_meetPermitido_(profId)) return { ok: false, codigo: 0 };
  var r = _meetApi_('patch', '/' + sp + '?updateMask=config.artifactConfig', { config: _meetPayloadConfig_(!!ligarAuto, false) }, profId);
  return { ok: r.codigo === 200, codigo: r.codigo };
}

function _meetSincConsentimentoPaciente_(controle, profId, sig, ligarAuto, agora) {
  var out = { atualizadas: 0, pendentes: 0 };
  var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
  if (!aba) return out;
  var cfg = _ageConfig_(controle);
  var alvos = _ageLer_(aba).filter(function (x) {
    return _siglaChave_(x.sigla) === sig && !_ageSemRegistro_(x) && (x.estado === 'agendada' || x.estado === '') &&
      x.modalidade === 'online' && /^spaces\/[A-Za-z0-9_-]+$/.test(String(x.meet_space || '')) &&
      _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
  });
  if (!alvos.length) return out;
  var conectada = _calConectada_(profId, cfg);
  var colId = _garantirColunas_(aba, COLUNAS_SESSOES).indexOf('id') + 1;
  var gravar = function (x, campos) {
    _comTravaSeDer_(function () {
      if (String(aba.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() === x.id) _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, campos);
    });
  };
  alvos.forEach(function (x) {
    if (!conectada) {
      if (!ligarAuto && (x.meet_auto === 'Sim' || x.meet_sinc === 'pendente_sim' || x.meet_sinc === 'pendente_nao')) {
        gravar(x, { meet_sinc: 'pendente_nao' });
        out.pendentes++;
      } else if (ligarAuto && (x.meet_auto !== 'Sim' || x.meet_sinc)) {
        gravar(x, { meet_sinc: 'pendente_sim' });
        out.pendentes++;
      }
      return;
    }
    var res = _meetPatchArtefatos_(profId, x.meet_space, ligarAuto);
    if (res.ok) {
      gravar(x, { meet_auto: ligarAuto ? 'Sim' : 'Nao', meet_sinc: '' });
      out.atualizadas++;
    } else {
      gravar(x, { meet_sinc: ligarAuto ? 'pendente_sim' : 'pendente_nao' });
      out.pendentes++;
    }
  });
  return out;
}

function _meetSincPendentes_(controle, profId, agora) {
  var n = 0;
  try {
    if (!controle) return 0;
    var cfg = _ageConfig_(controle);
    if (!_calConectada_(profId, cfg) || !_meetPermitido_(profId)) return 0;
    var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
    if (!aba) return 0;
    var pend = _lembretesLer_(aba).filter(function (x) {
      return (x.meet_sinc === 'pendente_sim' || x.meet_sinc === 'pendente_nao') && !_ageSemRegistro_(x) &&
        (x.estado === 'agendada' || x.estado === '') && x.modalidade === 'online' &&
        /^spaces\/[A-Za-z0-9_-]+$/.test(String(x.meet_space || '')) && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
    }).slice(0, 5);
    if (!pend.length) return 0;
    var colId = _garantirColunas_(aba, COLUNAS_SESSOES).indexOf('id') + 1;
    pend.forEach(function (x) {
      var ligar = !!_consentimentoSim_(controle, _siglaChave_(x.sigla));
      var res = _meetPatchArtefatos_(profId, x.meet_space, ligar);
      if (res.ok) {
        _comTravaSeDer_(function () {
          if (String(aba.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() === x.id) {
            _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, { meet_auto: ligar ? 'Sim' : 'Nao', meet_sinc: '' });
            n++;
          }
        });
      }
    });
  } catch (e) {
    console.error('meet sync: ' + _envioLogSeguro_(e));
  }
  return n;
}

/** O profissional e o dono do script? (o e-mail do cadastro, sem o "+marcador", e o da conta que roda o servidor) */
function _calDoDono_(profId) {
  // 14.41: a resposta vale para o pedido inteiro (era refeita seis ou sete vezes por leitura da Agenda, cada uma lendo o cadastro).
  // A memoria e do pedido: no seguinte tudo e lido de novo. Falha nao e guardada.
  var chave = String(profId === undefined || profId === null ? '' : profId);
  if (_MEMO_.dono === undefined) _MEMO_.dono = {};
  if (_MEMO_.dono[chave] !== undefined) return _MEMO_.dono[chave];
  try {
    var prof = buscarProfissional(profId) || {};
    var dono = normalizarEmail(Session.getEffectiveUser().getEmail());
    var resp = !!dono && normalizarEmail(prof.email).replace(/\+[^@]*@/, '@') === dono;
    _MEMO_.dono[chave] = resp;
    return resp;
  } catch (e) {
    return false;
  }
}

/** Id da agenda do Google que recebe o espelho: a de nome `gcal_nome` (padrao CAL_NOME_PADRAO); nasce se nao existir. '' se nao deu. */
function _calAgendaId_(controle, cfg, profId) {
  if (cfg.gcal_id) return cfg.gcal_id;
  var nome = cfg.gcal_nome || CAL_NOME_PADRAO, id = '';
  if (!_gcalGuardada_(profId)) { // dono do script: pode procurar a agenda pelo nome; a conta conectada so enxerga a que o sistema criar
    var r = _calApi_('get', '/users/me/calendarList?maxResults=250&fields=items(id,summary)', null, profId);
    if (r.codigo !== 200 || !r.corpo) return '';
    var achada = (r.corpo.items || []).filter(function (c) { return c.summary === nome; })[0];
    id = achada ? achada.id : '';
  }
  if (!id) {
    var nova = _calApi_('post', '/calendars', { summary: nome, timeZone: 'America/Sao_Paulo' }, profId);
    if (nova.codigo !== 200 || !nova.corpo || !nova.corpo.id) return '';
    id = nova.corpo.id;
  }
  _comTravaSeDer_(function () { _ageConfigGravar_(controle, 'gcal_id', id); });
  cfg.gcal_id = id;
  return id;
}

/** 'AAAA-MM-DD' + minutos desde 00:00 -> 'AAAA-MM-DDTHH:mm:00' (hora local; o fuso vai ao lado). */
function _calQuando_(iso, min) {
  var m = min % 1440;
  return _lemIso_(_lemDia_(iso) + Math.floor(min / 1440)) + 'T' + _age2_(m / 60) + ':' + _age2_(m % 60) + ':00';
}

/** A sessao como evento do Google Calendar: nome do paciente no titulo, cor pela modalidade, endereco ou sala do Meet. */
function _calEvento_(x, pac, cfg) {
  var ini = _ageMin_(_lemHora_(x.hora_inicio)), dur = _ageDur_(x.duracao_min, cfg.duracao_slot_min), online = x.modalidade === 'online';
  var ev = { summary: 'Sessão de Psicoterapia — ' + (pac ? pac.nome : x.sigla),
    start: { dateTime: _calQuando_(x.data, ini), timeZone: 'America/Sao_Paulo' }, end: { dateTime: _calQuando_(x.data, ini + dur), timeZone: 'America/Sao_Paulo' },
    colorId: CAL_COR[online ? 'online' : 'presencial'], location: online ? String(x.meet_link || '') : _ageEndereco_(cfg, x.data, x.local),
    description: 'Criado pelo COGNIATIVO.' + (x.reposicao_de ? ' Reposição.' : '') + (x.confirmada_em ? ' Presença confirmada pelo paciente.' : ''), // 14.11
    status: 'confirmed', extendedProperties: { 'private': { cogniativo: x.id } } };
  // um link do Meet por sessao on-line, nunca o mesmo: cada evento pede a sua propria sala
  if (online && !x.meet_link) ev.conferenceData = { createRequest: { requestId: ('cg' + x.id + x.data + ini).replace(/[^A-Za-z0-9]/g, '').slice(-60), conferenceSolutionKey: { type: 'hangoutsMeet' } } };
  if (!online && x.meet_link) ev.conferenceData = null;
  return ev;
}

/**
 * Espelha no Google Calendar as sessoes marcadas como pendentes. `o`: { ids (so estas), max, agora }.
 * Devolve { id da sessao: link do Meet ('' se nao ha) } do que foi espelhado. Nunca lanca e nunca bloqueia:
 * o que falhar continua 'pendente' e volta na rodada seguinte do gatilho.
 */
function _calSincronizar_(controle, profId, o) {
  var feitos = {}, op = o || {};
  try {
    if (!controle) return feitos;
    var cfg = _ageConfig_(controle);
    if (!_calConectada_(profId, cfg)) return feitos;
    var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
    if (!aba) return feitos;
    var so = null;
    if (op.ids) { so = {}; op.ids.forEach(function (i) { so[i] = true; }); }
    var pend = _ageLer_(aba).filter(function (x) { return x.gcal_sinc === 'pendente' && (!so || so[x.id]); }); // 14.12
    if (!pend.length) return feitos;
    var hoje = (op.agora || _lemAgora_()).data, max = op.max || 1, n = 0, calId = null, pacs = null;
    var colId = _garantirColunas_(aba, COLUNAS_SESSOES).indexOf('id') + 1;
    var gravar = function (x, campos) {
      _comTravaSeDer_(function () {
        if (String(aba.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() === x.id) _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, campos);
      });
    };
    for (var i = 0; i < pend.length; i++) {
      var x = pend[i], ativa = x.estado !== 'cancelada';
      if (!x.gcal_evento && (!ativa || x.data < hoje)) {
        gravar(x, ativa ? { gcal_sinc: '' } : { gcal_sinc: '', meet_link: '', meet_space: '', meet_auto: '', meet_sinc: '', meet_troca: '' });
        continue; // nada a espelhar (cancelada sem evento, ou sessao lancada no passado)
      }
      if (n >= max) break;
      n++;
      if (calId === null) calId = _calAgendaId_(controle, cfg, profId);
      if (!calId) break;
      var base = '/calendars/' + encodeURIComponent(calId) + '/events';
      if (!ativa) {
        var ap = _calApi_('delete', base + '/' + encodeURIComponent(x.gcal_evento), null, profId);
        if ([200, 204, 404, 410].indexOf(ap.codigo) !== -1) {
          gravar(x, { gcal_evento: '', gcal_sinc: '', meet_link: '', meet_space: '', meet_auto: '', meet_sinc: '', meet_troca: '' });
          feitos[x.id] = '';
        }
        continue;
      }
      if (x.modalidade === 'online' && !x.meet_link && !x.meet_space && x.data >= hoje) {
        var autoOn = !!_consentimentoSim_(controle, _siglaChave_(x.sigla));
        var criada = _meetCriarSala_(profId, autoOn);
        if (criada) {
          gravar(x, { meet_space: criada.space, meet_link: criada.link, meet_auto: criada.auto, meet_sinc: '' });
          x.meet_space = criada.space; x.meet_link = criada.link; x.meet_auto = criada.auto; x.meet_sinc = '';
        }
      }
      if (!pacs) pacs = _agePacientes_(controle);
      var corpo = _calEvento_(x, pacs[_siglaChave_(x.sigla)], cfg);
      var r = x.gcal_evento ? _calApi_('patch', base + '/' + encodeURIComponent(x.gcal_evento) + '?conferenceDataVersion=1', corpo, profId) : null;
      // 14.11: evento apagado direto no Google — se o proprio evento nao voltou com o patch, nasce outro; a sala do Meet
      // que o paciente ja recebeu continua a mesma (vai escrita no local do evento novo, que nao pede sala nova)
      if (!r || r.codigo === 404 || r.codigo === 410 || (r.codigo === 200 && r.corpo && r.corpo.status === 'cancelled')) {
        if (x.modalidade === 'online' && x.meet_link) corpo.location = x.meet_link;
        r = _calApi_('post', base + '?conferenceDataVersion=1', corpo, profId);
      }
      if (r.codigo === 200 && r.corpo && r.corpo.id) {
        var ehOnline = x.modalidade === 'online';
        var meet = ehOnline ? String(r.corpo.hangoutLink || x.meet_link || '') : '';
        var camposSync = { gcal_evento: r.corpo.id, gcal_sinc: '', meet_link: meet };
        if (!ehOnline) { camposSync.meet_space = ''; camposSync.meet_auto = ''; camposSync.meet_sinc = ''; camposSync.meet_troca = ''; }
        gravar(x, camposSync);
        feitos[x.id] = meet;
      } else if (r.codigo === 404) { // a agenda foi apagada no Google: esquece o id e tenta de novo na proxima rodada
        _comTravaSeDer_(function () { _ageConfigGravar_(controle, 'gcal_id', ''); });
        break;
      }
    }
  } catch (e) {
    console.error('calendar: ' + String(e && e.message || e).slice(0, 160));
  }
  return feitos;
}

/** 14.31: o lembrete do profissional como evento da Google Agenda dele (meia hora; nunca vai a paciente). */
function _calLembreteEvento_(x, pac) {
  var ini = _ageMin_(_lemHora_(x.hora));
  return { summary: (x.feito_em ? 'Feito: ' : 'Lembrete: ') + x.nome,
    start: { dateTime: _calQuando_(x.data, ini), timeZone: 'America/Sao_Paulo' }, end: { dateTime: _calQuando_(x.data, ini + 30), timeZone: 'America/Sao_Paulo' },
    description: 'Lembrete criado no COGNIATIVO.' + (x.comentario ? ' ' + x.comentario : '') + (pac ? ' Paciente: ' + pac.nome + '.' : ''),
    status: 'confirmed', extendedProperties: { 'private': { cogniativo: 'lem-' + x.id } } };
}
/**
 * 14.31: espelha na Google Agenda os lembretes do profissional que estao na fila ('pendente') ou que nunca foram (de hoje em diante).
 * Mao unica, como as sessoes: nunca lanca, nunca bloqueia; o que falhar fica na fila para a rodada seguinte. Devolve quantos foram.
 */
function _calSincLembretes_(controle, profId, o) {
  var n = 0, op = o || {};
  try {
    if (!controle) return 0;
    var cfg = _ageConfig_(controle);
    if (!_calConectada_(profId, cfg)) return 0;
    var aba = _ageAba_(controle, ABA_LEMBRETES_AGENDA, COLUNAS_LEMBRETES_AGENDA, false);
    if (!aba) return 0;
    var hoje = (op.agora || _lemAgora_()).data, max = op.max || 1;
    var pend = _ageLer_(aba).filter(function (x) { return x.gcal_sinc === 'pendente' || (!x.gcal_sinc && !x.gcal_evento && x.data >= hoje); });
    if (!pend.length) return 0;
    var colId = _garantirColunas_(aba, COLUNAS_LEMBRETES_AGENDA).indexOf('id') + 1, calId = null, pacs = null;
    var gravar = function (x, campos) {
      _comTravaSeDer_(function () {
        if (String(aba.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() === x.id) _ageGravar_(aba, COLUNAS_LEMBRETES_AGENDA, x.__linha, campos);
      });
    };
    for (var i = 0; i < pend.length; i++) {
      var x = pend[i];
      if (!x.gcal_evento && x.data < hoje) { gravar(x, { gcal_sinc: 'ok' }); continue; } // lembrete que ja passou e nunca foi: nada a espelhar
      if (n >= max) break;
      if (calId === null) calId = _calAgendaId_(controle, cfg, profId);
      if (!calId) break;
      if (!pacs) pacs = _agePacientes_(controle);
      var base = '/calendars/' + encodeURIComponent(calId) + '/events', corpo = _calLembreteEvento_(x, x.sigla ? pacs[_siglaChave_(x.sigla)] : null);
      var r = x.gcal_evento ? _calApi_('patch', base + '/' + encodeURIComponent(x.gcal_evento), corpo, profId) : null;
      if (!r || r.codigo === 404 || r.codigo === 410 || (r.codigo === 200 && r.corpo && r.corpo.status === 'cancelled')) r = _calApi_('post', base, corpo, profId);
      if (r.codigo === 200 && r.corpo && r.corpo.id) { gravar(x, { gcal_evento: r.corpo.id, gcal_sinc: 'ok' }); n++; }
      else if (r.codigo === 404) { _comTravaSeDer_(function () { _ageConfigGravar_(controle, 'gcal_id', ''); }); break; }
      else break;
    }
  } catch (e) {
    console.error('calendar (lembrete): ' + String(e && e.message || e).slice(0, 160));
  }
  return n;
}
/** 14.31: tira da Google Agenda o evento de um lembrete apagado. Nunca lanca. */
function _calLembreteApagar_(controle, profId, evento) {
  try {
    var cfg = _ageConfig_(controle);
    if (!cfg.gcal_id || !_calConectada_(profId, cfg)) return false;
    var r = _calApi_('delete', '/calendars/' + encodeURIComponent(cfg.gcal_id) + '/events/' + encodeURIComponent(evento), null, profId);
    return [200, 204, 404, 410].indexOf(r.codigo) !== -1;
  } catch (e) {
    console.error('calendar (lembrete): ' + String(e && e.message || e).slice(0, 160));
    return false;
  }
}

/**
 * 14.11: os ids dos eventos que existem na agenda do espelho, de hoje em diante: { id: true }.
 * {} se a agenda inteira foi apagada no Google; null se nao deu para saber (falha ou agenda grande demais) —
 * e, sem saber, ninguem mexe em nada.
 */
function _calEventosVivos_(calId, hojeIso, profId) {
  var vivos = {}, pagina = '';
  for (var i = 0; i < CAL_LISTA_PAGINAS; i++) {
    var r = _calApi_('get', '/calendars/' + encodeURIComponent(calId) + '/events?maxResults=2500&showDeleted=false&singleEvents=true&timeMin=' +
      encodeURIComponent(hojeIso + 'T00:00:00-03:00') + '&fields=' + encodeURIComponent('items(id,status),nextPageToken') + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''), null, profId);
    if (r.codigo === 404 || r.codigo === 410) return {};
    if (r.codigo !== 200 || !r.corpo) return null;
    (r.corpo.items || []).forEach(function (e) { if (e && e.id && e.status !== 'cancelled') vivos[e.id] = true; });
    pagina = String(r.corpo.nextPageToken || '');
    if (!pagina) return vivos;
  }
  return null;
}

/**
 * 14.11 (decisao do usuario, 24/11/2026): evento apagado direto no Google volta. A cada rodada do gatilho, a sessao
 * futura e agendada que ja tinha evento e nao o tem mais na agenda do espelho volta para a fila (gcal_sinc =
 * 'pendente'); quem recoloca e _calSincronizar_, na mesma rodada. Apagar no Google nunca cancela sessao nem avisa
 * paciente: aqui so se le o Google e so se grava a marca da fila. Devolve quantas sessoes voltaram para a fila.
 */
function _calRecolocar_(controle, profId, agora) {
  var n = 0;
  try {
    if (!controle) return 0;
    var cfg = _ageConfig_(controle);
    if (!cfg.gcal_id || !_calConectada_(profId, cfg)) return 0;
    var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
    if (!aba) return 0;
    var alvo = _lembretesLer_(aba).filter(function (x) {
      return x.gcal_evento && x.gcal_sinc !== 'pendente' && (x.estado === 'agendada' || x.estado === '') && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
    });
    if (!alvo.length) return 0;
    var vivos = _calEventosVivos_(cfg.gcal_id, agora.data, profId);
    if (!vivos) return 0;
    var sumiram = alvo.filter(function (x) { return !vivos[x.gcal_evento]; });
    if (!sumiram.length) return 0;
    var colId = _garantirColunas_(aba, COLUNAS_SESSOES).indexOf('id') + 1;
    _comTravaSeDer_(function () {
      sumiram.forEach(function (x) {
        if (String(aba.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() !== x.id) return;
        _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, { gcal_sinc: 'pendente' });
        n++;
      });
    });
  } catch (e) {
    console.error('calendar: ' + String(e && e.message || e).slice(0, 160));
  }
  return n;
}

/** Ao ligar o espelho: as sessoes agendadas de hoje em diante que ainda nao tem evento entram na fila. */
function _calMarcarFuturas_(controle, refazer, trocouConta) {
  var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
  if (!aba) return;
  var agora = _lemAgora_(), hoje = agora.data;
  _lembretesLer_(aba).forEach(function (x) {
    if (!((x.estado === 'agendada' || x.estado === '') && x.data >= hoje)) return;
    if (trocouConta && x.modalidade === 'online' && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0) {
      var teveLink = !!(x.meet_link || x.meet_troca === 'pendente' || x.meet_troca === 'fila');
      _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, {
        gcal_evento: '', gcal_sinc: 'pendente', meet_link: '', meet_space: '', meet_auto: '', meet_sinc: '',
        meet_troca: teveLink ? 'pendente' : ''
      });
      return;
    }
    // 14.8: `refazer` = a conta do Google mudou — os eventos antigos ficam na agenda antiga e nascem de novo na nova
    if (refazer && x.gcal_evento) _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, { gcal_evento: '', gcal_sinc: 'pendente' });
    else if (!x.gcal_evento && x.gcal_sinc !== 'pendente') _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, { gcal_sinc: 'pendente' });
  });
}

/** Instante do Google ('2026-11-26T13:00:00Z') -> minutos absolutos de Sao Paulo (dia * 1440 + minutos); null se nao der. */
function _calAbs_(rfc) {
  var t = Date.parse(rfc);
  if (isNaN(t)) return null;
  var loc = new Date(t - 3 * 3600000);
  var dia = _lemDia_(loc.getUTCFullYear() + '-' + _age2_(loc.getUTCMonth() + 1) + '-' + _age2_(loc.getUTCDate()));
  return dia === null ? null : dia * 1440 + loc.getUTCHours() * 60 + loc.getUTCMinutes();
}

/**
 * Horarios ocupados na agenda PESSOAL do Google do profissional (a principal), em `dias` dias a partir de `deIso`:
 * [ { ini, fim } ] em minutos absolutos. So tira horarios da lista de livres; nunca impede o profissional de marcar.
 * As sessoes do COGNIATIVO ficam em outra agenda e nao entram aqui. 5 minutos no cache; falha = lista vazia.
 */
function _calOcupados_(profId, cfg, deIso, dias) {
  try {
    var d0 = _lemDia_(deIso);
    if (d0 === null || !_calConectada_(profId, cfg) || cfg.agenda_ocupado !== 'Sim') return []; // 14.8: so quando o profissional ligou a opcao
    var chave = 'calocup:' + profId + ':' + deIso + ':' + dias;
    var guardado = _cacheLer_(chave);
    if (guardado) { try { return JSON.parse(guardado); } catch (e) { /* le de novo */ } }
    var r = _calApi_('post', '/freeBusy', { timeMin: deIso + 'T00:00:00-03:00', timeMax: _lemIso_(d0 + dias) + 'T00:00:00-03:00', items: [{ id: 'primary' }] }, profId);
    if (r.codigo !== 200 || !r.corpo || !r.corpo.calendars || !r.corpo.calendars.primary) return [];
    var lista = (r.corpo.calendars.primary.busy || []).map(function (b) { return { ini: _calAbs_(b.start), fim: _calAbs_(b.end) }; })
      .filter(function (b) { return b.ini !== null && b.fim !== null && b.fim > b.ini; });
    _cacheGuardar_(chave, JSON.stringify(lista), 300);
    return lista;
  } catch (e) {
    return [];
  }
}

// ---------- Pacote 14.8: cada profissional conecta a propria conta do Google ----------
// (decisao do usuario, 23/11/2026) O espelho deixa de ser so da conta do dono do script. O profissional toca em
// "Conectar Google Agenda", da a permissao na tela do Google (a volta chega pela pagina conectar.html do site, 14.8.1)
// e o servidor guarda a permissao dele (refresh token) no
// cofre do script (PropertiesService, chave 'gcal:<profissional>') — nunca em planilha, nunca em resposta, nunca em log.
// O dono do script continua valendo pelo token do proprio script, sem conectar. O Google so RECEBE as sessoes; os
// compromissos pessoais so fecham horarios quando o profissional liga a opcao `agenda_ocupado` (nasce 'Nao').
// A chave do botao (cliente OAuth) fica em duas propriedades do script que so o usuario preenche.
var GCAL_PROP_ID = 'GOOGLE_OAUTH_CLIENT_ID';
var GCAL_PROP_SEGREDO = 'GOOGLE_OAUTH_CLIENT_SECRET';
var GCAL_ESCOPOS = ['openid', 'email', 'https://www.googleapis.com/auth/calendar.app.created', 'https://www.googleapis.com/auth/meetings.space.created']; // agenda propria + salas Meet
var GCAL_ESCOPO_AGENDA = 'https://www.googleapis.com/auth/calendar.app.created';
var GCAL_ESCOPO_MEET = 'https://www.googleapis.com/auth/meetings.space.created';
var GCAL_ESCOPO_OCUPADO = 'https://www.googleapis.com/auth/calendar.freebusy';                   // ver SE esta ocupado, nunca o que e
var GCAL_ESTADO_MIN = 20;       // validade do pedido de conexao (ida ao Google e volta)
var GCAL_OCUPADOS_DIAS = 62;    // janela maxima dos compromissos pessoais mostrados na Agenda
var MSG_GCAL_INDISPONIVEL = 'A conexão com o Google ainda não está disponível.';
var MSG_GCAL_CONECTE = 'Conecte a sua agenda primeiro.';

function _gcalCliente_() {
  // 14.41: as duas propriedades sao lidas uma vez por pedido. A memoria nunca sai do servidor (nada dela vai a resposta, planilha ou log).
  if (_MEMO_.gcalCliente !== undefined) return _MEMO_.gcalCliente;
  try {
    var p = PropertiesService.getScriptProperties();
    var id = String(p.getProperty(GCAL_PROP_ID) || '').trim(), seg = String(p.getProperty(GCAL_PROP_SEGREDO) || '').trim();
    _MEMO_.gcalCliente = (id && seg) ? { id: id, segredo: seg } : null;
    return _MEMO_.gcalCliente;
  } catch (e) {
    return null;
  }
}

/** A permissao guardada do profissional: { rt, conta, escopos } ou null. O `rt` nunca sai do servidor. */
function _gcalGuardada_(profId) {
  if (!profId) return null;
  if (_MEMO_.gcal === undefined) _MEMO_.gcal = {};
  if (_MEMO_.gcal[profId] !== undefined) return _MEMO_.gcal[profId];
  var g = null;
  try { var bruto = PropertiesService.getScriptProperties().getProperty('gcal:' + profId); g = bruto ? JSON.parse(bruto) : null; } catch (e) { g = null; }
  if (g && !g.rt) g = null;
  _MEMO_.gcal[profId] = g;
  return g;
}
function _gcalGuardar_(profId, dados) {
  PropertiesService.getScriptProperties().setProperty('gcal:' + profId, JSON.stringify(dados));
  if (_MEMO_.gcal === undefined) _MEMO_.gcal = {};
  _MEMO_.gcal[profId] = dados;
}
function _gcalEsquecer_(profId) {
  try { PropertiesService.getScriptProperties().deleteProperty('gcal:' + profId); } catch (e) { /* nada guardado */ }
  if (_MEMO_.gcal === undefined) _MEMO_.gcal = {};
  _MEMO_.gcal[profId] = null;
  if (_MEMO_.emailDe) delete _MEMO_.emailDe[profId];
  _cacheEsquecer_(['gcalat:' + profId]);
}
/**
 * 14.35: permissao SO DE ENVIO do dono do script — { rt, conta }, na propriedade `envio:<profissional>`. Existe para o e-mail
 * de sessao dele poder sair como convite de agenda (pelo Gmail); nao da acesso a agenda nem a caixa de entrada, e nada do espelho
 * da agenda a le. O `rt` nunca sai do servidor.
 */
function _envioGuardada_(profId) {
  if (!profId) return null;
  if (_MEMO_.envio === undefined) _MEMO_.envio = {};
  if (_MEMO_.envio[profId] !== undefined) return _MEMO_.envio[profId];
  var g = null;
  try { var bruto = PropertiesService.getScriptProperties().getProperty('envio:' + profId); g = bruto ? JSON.parse(bruto) : null; } catch (e) { g = null; }
  if (g && (!g.rt || !g.conta)) g = null;
  _MEMO_.envio[profId] = g;
  return g;
}
function _envioGuardar_(profId, dados) {
  PropertiesService.getScriptProperties().setProperty('envio:' + profId, JSON.stringify(dados));
  if (_MEMO_.envio === undefined) _MEMO_.envio = {};
  _MEMO_.envio[profId] = dados;
  if (_MEMO_.emailDe) delete _MEMO_.emailDe[profId];
}
function _envioEsquecer_(profId) {
  try { PropertiesService.getScriptProperties().deleteProperty('envio:' + profId); } catch (e) { /* nada guardado */ }
  if (_MEMO_.envio === undefined) _MEMO_.envio = {};
  _MEMO_.envio[profId] = null;
  if (_MEMO_.emailDe) delete _MEMO_.emailDe[profId];
  _cacheEsquecer_(['envioat:' + profId]);
}
/** Retira no Google a permissao de envio e esquece. Nunca lanca. */
function _envioDesligar_(profId) {
  var g = _envioGuardada_(profId);
  if (g && g.rt) {
    try { UrlFetchApp.fetch('https://oauth2.googleapis.com/revoke', { method: 'post', muteHttpExceptions: true, payload: { token: g.rt } }); }
    catch (e) { console.error('convite de agenda: a permissao de envio nao foi retirada no Google'); }
  }
  _envioEsquecer_(profId);
}
/** Token de acesso da permissao de envio (55 minutos no cache). '' se nao ha ou se caiu (caiu: esquece; o e-mail volta a sair pelo script). */
function _envioToken_(profId) {
  var g = _envioGuardada_(profId);
  if (!g) return '';
  var guardado = _cacheLer_('envioat:' + profId);
  if (guardado) return guardado;
  var cli = _gcalCliente_();
  if (!cli) return '';
  try {
    var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true,
      payload: { client_id: cli.id, client_secret: cli.segredo, refresh_token: g.rt, grant_type: 'refresh_token' } });
    var d = _gcalJson_(r);
    if (r.getResponseCode() === 200 && d && d.access_token) {
      _cacheGuardar_('envioat:' + profId, d.access_token, Math.max(60, (parseInt(d.expires_in, 10) || 3600) - 300));
      return d.access_token;
    }
    if (d && d.error === 'invalid_grant') _envioEsquecer_(profId);
  } catch (e) {
    console.error('convite de agenda: nao renovei o acesso de envio (' + String(e && e.message || e).slice(0, 120) + ')');
  }
  return '';
}
/** Retira a permissao no Google e esquece o que estava guardado (desconectar, profissional desativado). Nunca lanca. */
function _gcalDesligar_(profId) {
  var g = _gcalGuardada_(profId);
  if (g && g.rt) {
    try { UrlFetchApp.fetch('https://oauth2.googleapis.com/revoke', { method: 'post', muteHttpExceptions: true, payload: { token: g.rt } }); }
    catch (e) { console.error('agenda externa: a permissao nao foi retirada no Google'); }
  }
  _gcalEsquecer_(profId);
}

/** Pedido de conexao assinado: gcal|profissional|validade|ocupado. E o `state` que vai ao Google e volta. */
function _gcalEstado_(profId, ocupado, agoraMs, soEnvio) {
  var corpo = _b64url_(['gcal', String(profId), String(agoraMs + GCAL_ESTADO_MIN * 60000), soEnvio ? 'e' : (ocupado ? '1' : '0')].join('|')); // 14.35: 'e' = pedido so de envio (dono)
  return corpo + '.' + _hmacHex_(corpo, _segredoSessao_()).slice(0, 32);
}
function _gcalLerEstado_(estado, agoraMs) {
  var partes = String(estado === undefined || estado === null ? '' : estado).split('.');
  if (partes.length !== 2 || !partes[0] || _hmacHex_(partes[0], _segredoSessao_()).slice(0, 32) !== partes[1]) return null;
  var c;
  try { c = _deB64url_(partes[0]).split('|'); } catch (e) { return null; }
  if (c.length !== 4 || c[0] !== 'gcal' || !c[1] || !(parseInt(c[2], 10) > agoraMs)) return null;
  return { profId: c[1], ocupado: c[3] === '1', soEnvio: c[3] === 'e' };
}

/**
 * 14.8.1: endereco para onde o Google devolve o profissional — a pagina conectar.html do site, ao lado do index-dev.html.
 * Nao e mais o /exec do Apps Script: com mais de uma conta do Google no navegador o Google acrescenta `authuser=N` e o
 * Apps Script nao abre a pagina. Tem de ser igual, letra por letra, ao endereco cadastrado na chave do botao.
 */
function _gcalVolta_() {
  return String(SITE_URL).replace(/[^\/]*$/, 'conectar.html');
}

/** Endereco da tela de permissao do Google ('' se a chave do botao nao esta configurada). */
function _gcalUrl_(profId, ocupado, soEnvio) {
  var cli = _gcalCliente_(), volta = _gcalVolta_();
  if (!cli || !volta) return '';
  // 14.35: `soEnvio` (dono do script) pede so a identificacao da conta e o envio de e-mails — nenhuma permissao de agenda
  var escopos = soEnvio ? ['openid', 'email', GCAL_ESCOPO_EMAIL] : GCAL_ESCOPOS.concat([GCAL_ESCOPO_EMAIL]).concat(ocupado ? [GCAL_ESCOPO_OCUPADO] : []); // 14.10: pede tambem o envio de e-mails
  var q = { client_id: cli.id, redirect_uri: volta, response_type: 'code', scope: escopos.join(' '),
    access_type: 'offline', prompt: 'consent', include_granted_scopes: soEnvio ? 'false' : 'true', state: _gcalEstado_(profId, ocupado, Date.now(), soEnvio) };
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
}

function _gcalJson_(resposta) {
  try { return JSON.parse(resposta.getContentText()); } catch (e) { return null; }
}
/** E-mail da conta que deu a permissao (do id_token que o proprio Google devolveu ao servidor). */
function _gcalConta_(idToken) {
  try { return normalizarEmail(JSON.parse(_deB64url_(String(idToken || '').split('.')[1])).email || ''); } catch (e) { return ''; }
}

/**
 * Volta do Google (concluirConexaoAgenda): troca o codigo pela permissao e liga o espelho do profissional do `state`.
 * Devolve 'conectada' | 'envio' (14.35: so a permissao de envio do dono) | 'negada' (o profissional nao permitiu) | 'erro'. Nunca lanca.
 */
function _gcalRetorno_(par) {
  try {
    var est = _gcalLerEstado_(par.state, Date.now());
    if (!est) return 'erro';
    if (par.error || !par.code) return 'negada';
    var cli = _gcalCliente_();
    if (!cli) return 'erro';
    var prof = buscarProfissional(est.profId);
    if (!prof || !_estaAtivo_(prof.ativo)) return 'erro';
    var controle = abrirControleDoProfissional(est.profId);
    if (!controle) return 'erro';
    var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true,
      payload: { code: String(par.code), client_id: cli.id, client_secret: cli.segredo, redirect_uri: _gcalVolta_(), grant_type: 'authorization_code' } });
    var d = _gcalJson_(r);
    if (r.getResponseCode() !== 200 || !d || !d.refresh_token) { console.error('agenda externa: o Google nao devolveu a permissao (' + r.getResponseCode() + ')'); return 'erro'; }
    var conta = _gcalConta_(d.id_token), escopos = String(d.scope || '');
    // 14.35: pedido so de envio (dono do script) — guarda a parte; nenhuma configuracao da agenda muda
    if (est.soEnvio) {
      if (!_calDoDono_(est.profId) || !conta || escopos.indexOf(GCAL_ESCOPO_EMAIL) === -1) {
        try { UrlFetchApp.fetch('https://oauth2.googleapis.com/revoke', { method: 'post', muteHttpExceptions: true, payload: { token: d.refresh_token } }); } catch (erroRevoga2) { /* nada a retirar */ }
        return 'negada';
      }
      _envioGuardar_(est.profId, { rt: d.refresh_token, conta: conta });
      if (d.access_token) _cacheGuardar_('envioat:' + est.profId, d.access_token, Math.max(60, (parseInt(d.expires_in, 10) || 3600) - 300));
      return 'envio';
    }
    var temOcupado = escopos.indexOf(GCAL_ESCOPO_OCUPADO) !== -1;
    // 14.10: a tela do Google mostra caixas — o profissional pode permitir a agenda, o envio de e-mails, os dois ou nenhum
    var temAgenda = escopos.indexOf(GCAL_ESCOPO_AGENDA) !== -1, temEmail = escopos.indexOf(GCAL_ESCOPO_EMAIL) !== -1;
    if (!temAgenda && !temEmail) {
      try { UrlFetchApp.fetch('https://oauth2.googleapis.com/revoke', { method: 'post', muteHttpExceptions: true, payload: { token: d.refresh_token } }); } catch (erroRevoga) { /* nada a retirar */ }
      return 'negada';
    }
    _comTrava_(function () {
      var antes = _gcalGuardada_(est.profId), cfg = _ageConfig_(controle);
      var outraConta = !antes || antes.conta !== conta;
      var trocouConta = !!(antes && antes.conta && antes.conta !== conta);
      _gcalGuardar_(est.profId, { rt: d.refresh_token, conta: conta, escopos: escopos });
      if (_MEMO_.emailDe) delete _MEMO_.emailDe[est.profId];
      if (d.access_token) _cacheGuardar_('gcalat:' + est.profId, d.access_token, Math.max(60, (parseInt(d.expires_in, 10) || 3600) - 300));
      _ageConfigGravar_(controle, 'google_calendar', temAgenda ? 'Sim' : 'Nao');
      _ageConfigGravar_(controle, 'agenda_conta', conta);
      _ageConfigGravar_(controle, 'agenda_aviso', '');
      _ageConfigGravar_(controle, 'agenda_ocupado', temAgenda && temOcupado && (est.ocupado || cfg.agenda_ocupado === 'Sim') ? 'Sim' : 'Nao');
      if (outraConta) _ageConfigGravar_(controle, 'gcal_id', ''); // conta nova: a agenda do espelho nasce nela
      if (temAgenda) _calMarcarFuturas_(controle, outraConta, trocouConta);
    });
    return 'conectada';
  } catch (e) {
    console.error('agenda externa: a volta do Google falhou: ' + String(e && e.message || e).slice(0, 160));
    return 'erro';
  }
}

/**
 * 14.8.1: a pagina conectar.html do site (para onde o Google devolve o profissional, em OUTRA aba) entrega aqui o que
 * recebeu: `state` e `code`, ou `error` quando ele nao permitiu. Acao publica, sem cracha — a aba da volta nao tem a sessao
 * do profissional (que mora so na memoria da aba do COGNIATIVO); quem protege e o `state`, assinado pelo servidor, com o
 * profissional e a validade. Fica fora de ACOES_COM_TRAVA: a conversa com o Google roda sem a trava e so a gravacao a pega
 * (dentro de _gcalRetorno_). Devolve so o resultado — nenhum dado da conta, nenhuma permissao.
 */
function concluirConexaoAgenda(dados) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var resultado = d.state ? _gcalRetorno_({ state: String(d.state), code: d.code ? String(d.code) : '', error: d.error ? String(d.error) : '' }) : 'erro';
  return { ok: resultado === 'conectada' || resultado === 'envio', resultado: resultado };
}

/** A permissao caiu no Google (retirada pelo profissional ou vencida): esquece, desliga o espelho e deixa o aviso para a tela. */
function _gcalCaiu_(profId) {
  _gcalEsquecer_(profId);
  try {
    var controle = abrirControleDoProfissional(profId);
    if (controle) _comTravaSeDer_(function () { _ageConfigGravar_(controle, 'google_calendar', 'Nao'); _ageConfigGravar_(controle, 'agenda_aviso', 'caiu'); });
  } catch (e) { /* o aviso fica para a proxima */ }
}

/** Token de acesso da conta conectada (55 minutos no cache). '' se nao ha conexao ou se ela caiu. */
function _gcalToken_(profId) {
  var g = _gcalGuardada_(profId);
  if (!g) return '';
  var guardado = _cacheLer_('gcalat:' + profId);
  if (guardado) return guardado;
  var cli = _gcalCliente_();
  if (!cli) return '';
  try {
    var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true,
      payload: { client_id: cli.id, client_secret: cli.segredo, refresh_token: g.rt, grant_type: 'refresh_token' } });
    var d = _gcalJson_(r);
    if (r.getResponseCode() === 200 && d && d.access_token) {
      _cacheGuardar_('gcalat:' + profId, d.access_token, Math.max(60, (parseInt(d.expires_in, 10) || 3600) - 300));
      return d.access_token;
    }
    if (d && d.error === 'invalid_grant') _gcalCaiu_(profId);
  } catch (e) {
    console.error('agenda externa: nao renovei o acesso (' + String(e && e.message || e).slice(0, 120) + ')');
  }
  return '';
}

/** Token para falar com o Calendar do profissional: o da conta que ele conectou; para o dono do script, o do proprio script. */
function _calToken_(profId) {
  if (profId !== undefined && profId !== null) {
    if (_gcalGuardada_(profId)) return _gcalToken_(profId);
    if (!_calDoDono_(profId)) return '';
  }
  return _tokenDoScript_();
}
/** 21.4: o token do proprio script (Drive e Calendar do dono) — pedido so aqui; nunca vai a log nem a resposta. */
function _tokenDoScript_() { return ScriptApp.getOAuthToken(); }

/** O espelho esta ligado e ha por onde falar com o Google? */
function _calConectada_(profId, cfg) {
  return !!cfg && cfg.google_calendar === 'Sim' && (!!_gcalGuardada_(profId) || _calDoDono_(profId));
}

/** Como a tela mostra a conta conectada (nenhum segredo): { servico, disponivel, conectada, conta, ocupado, aviso, email, email_conta }.
 *  14.10: `email` = os e-mails aos pacientes saem da conta dele (`email_conta`); `ligada` = ha permissao guardada (agenda, e-mail ou os dois). */
function _calEstadoTela_(profId, cfg) {
  var g = _gcalGuardada_(profId), dono = !g && _calDoDono_(profId);
  var conectada = !!cfg && cfg.google_calendar === 'Sim' && (!!g || dono);
  var conta = '';
  if (conectada) { try { conta = g ? String(g.conta || '') : normalizarEmail(Session.getEffectiveUser().getEmail()); } catch (e) { conta = ''; } }
  return { servico: 'google', disponivel: !!g || dono || !!_gcalCliente_(), direta: dono, conectada: conectada, conta: conta, // `direta`: o dono do script liga sem ir ao Google
    ocupado: conectada && cfg.agenda_ocupado === 'Sim', aviso: conectada ? '' : String((cfg && cfg.agenda_aviso) || ''),
    ligada: !!g, email: _emailPermitido_(profId), email_conta: _emailPermitido_(profId) ? String(_emailRemetente_(profId).conta || '') : '',
    // 14.35: os e-mails de sessao saem como convite de agenda? `convite_pedir`: o dono do script ainda pode dar a permissao so de envio
    convite: !!((_emailRemetente_(profId) || {}).convite), convite_conta: String((_emailRemetente_(profId) || {}).contaConvite || ''),
    convite_pedir: _calDoDono_(profId) && !_envioGuardada_(profId) && !g && !!_gcalCliente_(), convite_retirar: _calDoDono_(profId) && !!_envioGuardada_(profId),
    links_novos: 0, links_fila: 0 };
}

/** Compromissos pessoais do periodo como a Agenda os desenha: [ { data, hora_inicio, hora_fim } ], um pedaco por dia, sem titulo. */
function _calOcupadosTela_(profId, cfg, deIso, ateIso) {
  var a = _lemDia_(deIso), b = _lemDia_(ateIso), lista = [];
  if (a === null || b === null || b < a) return lista;
  _calOcupados_(profId, cfg, deIso, Math.min(b - a + 1, GCAL_OCUPADOS_DIAS)).forEach(function (o) {
    for (var d = Math.floor(o.ini / 1440); d <= Math.floor((o.fim - 1) / 1440); d++) {
      if (d < a || d > b) continue;
      var ini = Math.max(o.ini, d * 1440) - d * 1440, fim = Math.min(o.fim, (d + 1) * 1440) - d * 1440;
      lista.push({ data: _lemIso_(d), hora_inicio: _age2_(ini / 60) + ':' + _age2_(ini % 60), hora_fim: fim >= 1440 ? '23:59' : _age2_(fim / 60) + ':' + _age2_(fim % 60) });
    }
  });
  return lista;
}

/**
 * "Conectar Google Agenda". O dono do script ja tem a permissao: o espelho liga na hora. Os demais recebem o endereco
 * da tela de permissao do Google (`url`); a conexao se completa na volta (doGet). `dados`: { ocupado: true } pede junto
 * a permissao de ver os horarios ocupados.
 */
function profAgendaConectar(s, dados, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var d = dados && typeof dados === 'object' ? dados : {};
  // 14.35: o dono do script permite (ou retira) so o envio pelo Gmail, para o e-mail de sessao sair como convite de agenda.
  // `dados.envio`: true devolve o endereco da tela do Google; false retira a permissao. Nada da agenda muda.
  if (d.envio === true || d.envio === false) {
    if (!_calDoDono_(alvo.profissionalId)) return { ok: false, erro: 'Parametros incompletos' };
    if (d.envio === false) { _envioDesligar_(alvo.profissionalId); return _ageResposta_(alvo, { ok: true, convite: false }, periodo, _lemAgora_()); }
    var urlE = _gcalUrl_(alvo.profissionalId, false, true);
    if (!urlE) return { ok: false, codigo: 'indisponivel', erro: MSG_GCAL_INDISPONIVEL };
    return { ok: true, conectada: false, url: urlE };
  }
  if (!_gcalGuardada_(alvo.profissionalId) && _calDoDono_(alvo.profissionalId)) {
    _ageConfigGravar_(alvo.controle, 'google_calendar', 'Sim');
    _ageConfigGravar_(alvo.controle, 'agenda_aviso', '');
    _calMarcarFuturas_(alvo.controle);
    // as sessoes que ja existiam entram na fila; quem as leva ao Google e o gatilho (nada e enviado na hora)
    var ctx0 = _ageCtx_(alvo.controle, false), p0 = periodo && typeof periodo === 'object' ? periodo : {};
    ctx0.profId = alvo.profissionalId;
    return { ok: true, conectada: true, agenda: _ageLeitura_(ctx0, p0.de, p0.ate, _agePacientes_(alvo.controle), _lemAgora_()) };
  }
  var url = _gcalUrl_(alvo.profissionalId, d.ocupado === true);
  if (!url) return { ok: false, codigo: 'indisponivel', erro: MSG_GCAL_INDISPONIVEL };
  return { ok: true, conectada: false, url: url };
}

/** "Desconectar": retira a permissao no Google e desliga o espelho. O que ja esta na agenda do Google fica la. */
function profAgendaDesconectar(s, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  _gcalDesligar_(alvo.profissionalId);
  _ageConfigGravar_(alvo.controle, 'google_calendar', 'Nao');
  _ageConfigGravar_(alvo.controle, 'agenda_conta', '');
  _ageConfigGravar_(alvo.controle, 'agenda_ocupado', 'Nao');
  _ageConfigGravar_(alvo.controle, 'agenda_aviso', '');
  return _ageResposta_(alvo, { ok: true }, periodo, _lemAgora_());
}

/**
 * Opcao do profissional: os compromissos da agenda pessoal fecham horarios no COGNIATIVO? `dados`: { ocupado: true | false }.
 * Ligar numa conta conectada que ainda nao deu essa permissao devolve `url` (a tela do Google pede so o que falta).
 */
function profAgendaOpcao(s, dados, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var d = dados && typeof dados === 'object' ? dados : {}, cfg = _ageConfig_(alvo.controle);
  if (!_calConectada_(alvo.profissionalId, cfg)) return { ok: false, codigo: 'desconectada', erro: MSG_GCAL_CONECTE };
  if (d.ocupado === true) {
    var g = _gcalGuardada_(alvo.profissionalId);
    if (g && String(g.escopos || '').indexOf(GCAL_ESCOPO_OCUPADO) === -1) {
      var url = _gcalUrl_(alvo.profissionalId, true);
      if (!url) return { ok: false, codigo: 'indisponivel', erro: MSG_GCAL_INDISPONIVEL };
      return { ok: true, precisa_permissao: true, url: url };
    }
  }
  _ageConfigGravar_(alvo.controle, 'agenda_ocupado', d.ocupado === true ? 'Sim' : 'Nao');
  return _ageResposta_(alvo, { ok: true }, periodo, _lemAgora_());
}

function _ageProcessarLinksNovos_(controle, profId, alvos, agora) {
  var out = { enviados: 0, falhas: 0, sem_email: 0 };
  if (!alvos.length) return out;
  var ctx = { controle: controle, controleLog: controle, cfg: _ageConfig_(controle), abaS: _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false) };
  ctx.profId = profId;
  ctx.sessoes = ctx.abaS ? _ageLer_(ctx.abaS) : [];
  var pacs = _agePacientes_(controle);
  var colId = ctx.abaS ? _garantirColunas_(ctx.abaS, COLUNAS_SESSOES).indexOf('id') + 1 : 0;
  alvos.forEach(function (x) {
    var pac = pacs[_siglaChave_(x.sigla)];
    if (!pac || !pac.ativo || !pac.email) {
      out.sem_email++;
      if (ctx.abaS && colId) {
        _comTravaSeDer_(function () {
          if (String(ctx.abaS.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() === x.id) {
            _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { meet_troca: '' });
          }
        });
      }
      return;
    }
    if (!x.meet_link && x.id) x.meet_link = _calSincronizar_(controle, profId, { ids: [x.id], max: 1 })[x.id] || '';
    if (!x.meet_link) { out.falhas++; return; }
    var mot = _ageAvisarPaciente_(ctx, profId, pac, 'novo_link', x, '', { forcar: true });
    if (mot === '') {
      out.enviados++;
    } else if (mot === 'sem_email' || mot === 'inativo' || mot === 'desligado_msg') {
      out.sem_email++;
      if (ctx.abaS && colId) {
        _comTravaSeDer_(function () {
          if (String(ctx.abaS.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() === x.id) {
            _ageGravar_(ctx.abaS, COLUNAS_SESSOES, x.__linha, { meet_troca: '' });
          }
        });
      }
    } else {
      out.falhas++;
    }
  });
  return out;
}

/** 21.4.5 (1C.2): 1 toque envia o novo link aos pacientes das sessoes on-line futuras apos troca de conta (max 15 na chamada; resto na fila do gatilho). */
function profEnviarLinksNovos(s, dados, periodo) {
  var d = dados && typeof dados === 'object' ? dados : {};
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  if (!_ageIdValido_(d.id_envio)) return { ok: false, erro: 'Parametros incompletos' };
  var agora = _lemAgora_(), chave = 'lnk:' + alvo.profissionalId + ':' + String(d.id_envio).trim();
  var cache = _cacheLer_(chave);
  if (cache) {
    try {
      var prev = JSON.parse(cache);
      prev.duplicado = true;
      return _ageResposta_(alvo, prev, periodo, agora);
    } catch (eC) { /* reexecuta se cache ilegivel */ }
  }
  if (!_emailPermitido_(alvo.profissionalId)) return { ok: false, codigo: 'sem_conexao', erro: MSG_EMAIL_CONECTE };
  var msg = _msgLer_(alvo.controle).novo_link;
  if (!msg || msg.ligado === false) return { ok: false, erro: 'O e-mail de novo link está desligado nas Configurações de e-mail.' };
  var aba = _ageAba_(alvo.controle, ABA_SESSOES, COLUNAS_SESSOES, false);
  var pends = aba ? _ageLer_(aba).filter(function (x) {
    return x.modalidade === 'online' && (x.estado === 'agendada' || x.estado === '') &&
      x.meet_troca === 'pendente' && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
  }).sort(function (a, b) { return (a.data + ' ' + _lemHora_(a.hora_inicio)).localeCompare(b.data + ' ' + _lemHora_(b.hora_inicio)); }) : [];
  if (!pends.length) return _ageResposta_(alvo, { ok: true, enviados: 0, na_fila: 0, falhas: 0, sem_email: 0 }, periodo, agora);
  var loteAgora = pends.slice(0, MEU_AGORA_MAX), resto = pends.slice(MEU_AGORA_MAX);
  var res = _ageProcessarLinksNovos_(alvo.controle, alvo.profissionalId, loteAgora, agora);
  var naFila = 0;
  if (resto.length && aba) {
    var colId = _garantirColunas_(aba, COLUNAS_SESSOES).indexOf('id') + 1;
    _comTravaSeDer_(function () {
      resto.forEach(function (x) {
        if (String(aba.getRange(x.__linha, colId).getDisplayValues()[0][0]).trim() === x.id) {
          _ageGravar_(aba, COLUNAS_SESSOES, x.__linha, { meet_troca: 'fila' });
          naFila++;
        }
      });
    });
  }
  var resp = { ok: true, enviados: res.enviados, na_fila: naFila, falhas: res.falhas, sem_email: res.sem_email };
  _cacheGuardar_(chave, JSON.stringify(resp), 3600);
  return _ageResposta_(alvo, resp, periodo, agora);
}

function _ageEnviarFilaLinksNovos_(controle, profId, agora) {
  try {
    if (!controle || !_emailPermitido_(profId)) return 0;
    var msg = _msgLer_(controle).novo_link;
    if (!msg || msg.ligado === false) return 0;
    var aba = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
    if (!aba) return 0;
    var fila = _lembretesLer_(aba).filter(function (x) {
      return x.modalidade === 'online' && (x.estado === 'agendada' || x.estado === '') &&
        x.meet_troca === 'fila' && _ageMinutosAte_(x.data, x.hora_inicio, agora) > 0;
    }).slice(0, MEU_AGORA_MAX);
    if (!fila.length) return 0;
    return _ageProcessarLinksNovos_(controle, profId, fila, agora).enviados;
  } catch (e) {
    console.error('links novos (fila): ' + _envioLogSeguro_(e));
    return 0;
  }
}

/** 19.2.1: roda o gatilho dos lembretes a mao (clasp --user run run-function rodarLembretesAgora). Devolve so contagens. */
function rodarLembretesAgora() {
  return enviarLembretes_();
}

/**
 * 19.2.1: tira o gatilho dos lembretes (rollback do pacote: gatilho que aponta para funcao
 * que nao existe mais da erro toda hora). Uso: clasp --user run run-function removerGatilhoLembretes
 */
function removerGatilhoLembretes() {
  var removidos = 0;
  ScriptApp.getProjectTriggers().forEach(function (g) {
    if (g.getHandlerFunction() === 'enviarLembretes_') { ScriptApp.deleteTrigger(g); removidos++; }
  });
  return { ok: true, removidos: removidos };
}


// ============================================================
// FASE 20 — FLUXO DE CAIXA (Pacote 20.0)
// O financeiro LE a Agenda: o item a receber e a propria linha de `Sessoes`; nenhuma sessao e copiada.
// Abas novas na Controle (nascem no primeiro uso; toda celula e texto literal, `_lemCelula_`, lida por
// `getDisplayValues`): Fin_Cadastro, Fin_Pessoas, Fin_Pagamentos, Fin_Alocacoes, Fin_Cobrancas,
// Fin_Despesas_Fixas, Fin_Despesas e Config_Financeiro. Valores em CENTAVOS (inteiro em texto); o `valor`
// da sessao continua em reais, como a Agenda grava (`_finCent_` converte). Situacao de sessao e de
// cobranca (paga, parcial, atrasada) e sempre calculada, nunca gravada. As regras sao puras e recebem o
// "agora" por parametro. Nada e gerado nem enviado sozinho: nao ha gatilho neste bloco.
// ============================================================
var ABA_FIN_CADASTRO = 'Fin_Cadastro';
var ABA_FIN_PESSOAS = 'Fin_Pessoas';
var ABA_FIN_PAGAMENTOS = 'Fin_Pagamentos';
var ABA_FIN_ALOCACOES = 'Fin_Alocacoes';
var ABA_FIN_COBRANCAS = 'Fin_Cobrancas';
var ABA_FIN_FIXAS = 'Fin_Despesas_Fixas';
var ABA_FIN_DESPESAS = 'Fin_Despesas';
var ABA_FIN_CONFIG = 'Config_Financeiro';
var ABA_FIN_RECIBOS = 'Fin_Recibos'; // 20.1
var COLUNAS_FIN = {};
COLUNAS_FIN[ABA_FIN_CADASTRO] = ['id', 'modo', 'n', 'quando', 'pagador', 'recibo', 'titular', 'canal', 'encaminhamento', 'recibo_pedido_em', 'atualizado_em', 'enc_item', 'enc_sub', 'enc_texto', 'enc_nome']; // id = sigla do paciente; 19.5: encaminhamento em item e subitem (as quatro ultimas, aditivas)
COLUNAS_FIN[ABA_FIN_PESSOAS] = ['id', 'sigla', 'papel', 'nome', 'documento', 'telefone', 'email', 'criado_em'];
COLUNAS_FIN[ABA_FIN_PAGAMENTOS] = ['id', 'sigla', 'data', 'valor', 'forma', 'quem', 'origem', 'situacao', 'obs', 'arquivo_id', 'arquivo_nome', 'arquivo_tipo', 'criado_em', 'decidido_em'];
COLUNAS_FIN[ABA_FIN_ALOCACOES] = ['id', 'pagamento_id', 'sessao_id', 'sigla', 'valor', 'criado_em'];
COLUNAS_FIN[ABA_FIN_COBRANCAS] = ['id', 'sigla', 'para', 'canal', 'mes', 'sessoes', 'total', 'texto', 'vence_em', 'criada_em', 'enviada_em', 'enviada_por'];
COLUNAS_FIN[ABA_FIN_FIXAS] = ['id', 'nome', 'categoria', 'tipo', 'valor', 'dia', 'desde', 'encerrada_em', 'criado_em', 'conta', 'historico']; // 20.1: conta do plano de contas e historico fixo do item
COLUNAS_FIN[ABA_FIN_DESPESAS] = ['id', 'fixa_id', 'competencia', 'nome', 'categoria', 'valor', 'vence', 'paga_em', 'situacao', 'obs', 'arquivo_id', 'arquivo_nome', 'arquivo_tipo', 'criado_em', 'conta', 'historico', 'lote']; // 20.1: livro caixa
COLUNAS_FIN[ABA_FIN_CONFIG] = ['id', 'valor']; // id = chave
COLUNAS_FIN[ABA_FIN_RECIBOS] = ['id', 'sigla', 'mes', 'data', 'datas', 'unitario', 'modalidade', 'valor', 'descricao', 'titular_nome', 'titular_documento', 'situacao', 'numero', 'lote', 'arquivo_id', 'arquivo_nome', 'arquivo_tipo', 'criado_em', 'atualizado_em']; // 20.1
var FIN_CONFIG_PADRAO = { dados_receber: '', formas: 'Pix|Dinheiro|Transferência|Cartão|Outro', valor_padrao: '0', prazo_dias: '5',
  texto_cobranca: '{nome}, {saudacao}. Como vai?\n\nSegue o demonstrativo das sessões de {mes}.\n\n{demonstrativo}\n\n*Total: {total}*\n\nDados para o pagamento:\n*{dados}*',
  categorias: 'Aluguel|Contas (água, luz, internet)|Sistemas e assinaturas|Material|Serviços de terceiros|Formação e supervisão|Impostos e taxas|Outras',
  fiscal: 'Nao', cpf_emissor: '', cod_rendimento: 'R01.001.001', cod_ocupacao: '255' }; // 20.1: camada fiscal (desligada por padrao)
var FIN_CADASTRO_PADRAO = { modo: 'sessao', n: '', quando: '', pagador: 'paciente', recibo: 'Nao', titular: 'paciente', canal: 'ambos', encaminhamento: '', recibo_pedido_em: '', enc_item: '', enc_sub: '', enc_texto: '', enc_nome: '' };
/* 19.5 — Encaminhamento em item e subitem. A lista e a que o usuario aprovou em 25/11/2026 (onze itens; subitem so em rede
   social, medico e outro profissional de saude). Aqui ficam so as chaves; os rotulos sao da tela (FIN_ENC_ROTULOS, index-dev.html).
   Gravam-se item, subitem, texto do "outro" e nome em colunas separadas, para o grafico contar sem ler texto livre. */
var FIN_ENC = { rede_social: ['instagram', 'tiktok', 'facebook', 'youtube', 'outra'], busca: [], plataforma: [], paciente: [], colega: [],
  medico: ['psiquiatra', 'neurologista', 'cardiologista', 'clinico_geral', 'outra'],
  outro_prof: ['nutricionista', 'fisioterapeuta', 'fonoaudiologo', 'terapeuta_ocupacional', 'outro'], convenio: [], familiar: [], espontanea: [], outro: [] };
var FIN_ENC_TEXTO = { plataforma: true, outro: true };                       // itens com caixa de texto propria (o subitem "outra"/"outro" tambem abre a caixa)
var FIN_ENC_NOME = { colega: true, medico: true, outro_prof: true, convenio: true }; // itens com o nome de quem indicou (pode ficar em branco e ser preenchido depois)
/** Pura: o que a tela mandou vira os quatro campos validos; chave desconhecida vira vazio, e campo que nao cabe naquele item sai. */
function _finEnc_(d) {
  var tem = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var item = tem(FIN_ENC, String(d.enc_item || '')) ? String(d.enc_item) : '';
  var sub = item && FIN_ENC[item].indexOf(String(d.enc_sub || '')) !== -1 ? String(d.enc_sub) : '';
  return { enc_item: item, enc_sub: sub,
    enc_texto: (item && (tem(FIN_ENC_TEXTO, item) || sub === 'outra' || sub === 'outro')) ? _finTxt_(d.enc_texto, 80) : '',
    enc_nome: (item && tem(FIN_ENC_NOME, item)) ? _finTxt_(d.enc_nome, 100) : '' };
}
/** Pura: o encaminhamento de um cadastro. O texto livre de antes do 19.5 (coluna `encaminhamento`) aparece como "Outro" com aquele texto — nada se perde. */
function _finEncDoCad_(cad) {
  var o = _finEnc_(cad || {});
  if (!o.enc_item && String((cad || {}).encaminhamento || '').trim()) o = { enc_item: 'outro', enc_sub: '', enc_texto: String(cad.encaminhamento).trim(), enc_nome: '' };
  return o;
}
var FIN_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
var FIN_ARQUIVO_MAX_B64 = 7200000;      // ~5,4 MB em base64 (o limite dito na tela e 5 MB)
var FIN_ARQUIVO_TIPOS = ['image/jpeg', 'image/png', 'application/pdf'];
var FIN_COBRANCAS_EMAIL_DIA_MAX = 60;   // e-mails de cobranca por dia (cota propria)
var FIN_PASTA_COMPROVANTES = 'Comprovantes';

// ---------- regras puras ----------

/** Dinheiro digitado ("280", "280,5", "1.120,00", "R$ 90") -> centavos inteiros (0 se nao for numero). */
function _finCent_(txt) {
  var t = String(txt === undefined || txt === null ? '' : txt).replace(/[^0-9.,]/g, '');
  if (!t) return 0;
  if (t.indexOf(',') !== -1) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  var n = Math.round(parseFloat(t) * 100);
  return isFinite(n) && n > 0 ? n : 0;
}
/** Centavos que vieram da tela (inteiro >= 0, teto de R$ 999.999,99); qualquer outra coisa vira -1. */
function _finInt_(v) {
  var n = Number(v);
  return (typeof v !== 'boolean' && v !== '' && v !== null && isFinite(n) && Math.floor(n) === n && n >= 0 && n <= 99999999) ? n : -1;
}
function _finBRL_(c) {
  var n = Math.round(Number(c) || 0), neg = n < 0; n = Math.abs(n);
  return (neg ? '- ' : '') + 'R$ ' + String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + ('0' + (n % 100)).slice(-2);
}
function _finDataLonga_(iso) { var p = String(iso).split('-'); return p[2] + ' de ' + FIN_MESES[Number(p[1]) - 1] + ' de ' + p[0]; }
function _finMesNome_(mes) { var p = String(mes).split('-'); return FIN_MESES[Number(p[1]) - 1] + ' de ' + p[0]; }
/** Ultimo dia ('AAAA-MM-DD') do mes 'AAAA-MM'. */
function _finFimDoMes_(mes) { var p = String(mes).split('-'); return _lemIso_(Math.round(Date.UTC(Number(p[0]), Number(p[1]), 0) / 86400000)); }
/** 'AAAA-MM' deslocado de `n` meses. */
function _finMesMais_(mes, n) {
  var p = String(mes).split('-'), t = Number(p[0]) * 12 + (Number(p[1]) - 1) + n;
  return Math.floor(t / 12) + '-' + ('0' + (t % 12 + 1)).slice(-2);
}
/** CPF (11) ou CNPJ (14) com os digitos conferidos. Devolve so os digitos, '' se vazio, null se invalido. */
function _finDocumento_(txt) {
  var d = String(txt === undefined || txt === null ? '' : txt).replace(/\D/g, '');
  if (!d) return '';
  var dv = function (base, pesos) { var s = 0; for (var i = 0; i < pesos.length; i++) s += Number(base.charAt(i)) * pesos[i]; var r = s % 11; return r < 2 ? 0 : 11 - r; };
  if (/^(\d)\1+$/.test(d)) return null;
  if (d.length === 11) {
    var a = dv(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]), b = dv(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    return (a === Number(d.charAt(9)) && b === Number(d.charAt(10))) ? d : null;
  }
  if (d.length === 14) {
    var c1 = dv(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]), c2 = dv(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    return (c1 === Number(d.charAt(12)) && c2 === Number(d.charAt(13))) ? d : null;
  }
  return null;
}
/** O documento como a tela o mostra na leitura em lista: so o miolo (nunca o numero inteiro fora do cadastro aberto). */
function _finDocMascara_(d) {
  d = String(d || '').replace(/\D/g, '');
  if (d.length === 11) return '***.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-**';
  if (d.length === 14) return '**.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/****-**';
  return '';
}
/** A sessao ja aconteceu em relacao ao "agora"? */
function _finPassou_(x, agora) { return x.data < agora.data || (x.data === agora.data && _lemHora_(x.hora_inicio) <= agora.hora); }
/**
 * A sessao entra no "a receber"? A tabela da Agenda manda (`cobrada`): Sim entra, Nao nao entra, reposicao nunca.
 * Sem situacao marcada: a que ja ocorreu entra como proposta; a futura so entra para quem paga o mes
 * (mensal adiantado ou por faixa) e so no mes corrente.
 */
function _finCobravel_(x, cad, agora) {
  if (x.reposicao_de) return false;
  if (x.cobrada === 'Sim') return true;
  if (x.cobrada === 'Nao' || x.estado === 'cancelada') return false;
  if (_finPassou_(x, agora)) return true;
  return cad.modo === 'mensal' && cad.quando !== 'seguinte' && String(x.data).slice(0, 7) === agora.data.slice(0, 7);
}
/**
 * A sessao em aberto ja pode ser cobrada hoje, pelo modo de pagamento do paciente?
 * Por sessao e a cada N: so o que ja ocorreu (e, no N, so com N ocorridas em aberto). Mensal: mes fechado em
 * aberto sempre; mes corrente desde o dia 1 (adiantado e faixa 1 a 10), o dia 11 ou o dia 21; "mes seguinte"
 * so depois que o mes fecha.
 */
function _finElegivel_(s, cad, hojeIso, ocorridasAbertas) {
  if (cad.modo !== 'mensal') return !s.futura && (cad.modo !== 'n' || ocorridasAbertas >= (parseInt(cad.n, 10) || 2));
  var mes = s.data.slice(0, 7), mesHoje = hojeIso.slice(0, 7), dia = Number(hojeIso.slice(8, 10));
  if (mes !== mesHoje) return mes < mesHoje;
  if (cad.quando === 'seguinte') return false;
  return cad.quando === 'f2' ? dia >= 11 : (cad.quando === 'f3' ? dia >= 21 : true);
}
/** Sugestao de abatimento: as mais antigas primeiro, ate o valor acabar. Devolve { itens: [{sessao, valor}], sobra }. */
function _finSugerir_(abertas, valor) {
  var resta = valor, itens = [];
  abertas.slice().sort(function (a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora); }).forEach(function (s) {
    var falta = s.valor - s.pago;
    if (resta <= 0 || falta <= 0) return;
    var v = Math.min(resta, falta); itens.push({ sessao: s.id, valor: v }); resta -= v;
  });
  return { itens: itens, sobra: resta };
}
/** Periodo pedido pela tela -> { de, ate, rotulo, antes: {de, ate} } (o periodo de comparacao). */
function _finPeriodo_(p, hojeIso) {
  p = p && typeof p === 'object' ? p : {};
  var hoje = _lemDia_(hojeIso), mes = hojeIso.slice(0, 7), ano = hojeIso.slice(0, 4), de, ate, rotulo;
  var maiuscula = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  if (p.periodo === 'mes_passado') { mes = _finMesMais_(mes, -1); de = mes + '-01'; ate = _finFimDoMes_(mes); rotulo = maiuscula(_finMesNome_(mes)); }
  else if (p.periodo === 'semana') { var seg = hoje - ((new Date(hoje * 86400000).getUTCDay() + 6) % 7); de = _lemIso_(seg); ate = _lemIso_(seg + 6); rotulo = 'Semana de ' + de.slice(8) + '/' + de.slice(5, 7) + ' a ' + ate.slice(8) + '/' + ate.slice(5, 7); }
  else if (p.periodo === 'ano') { de = ano + '-01-01'; ate = ano + '-12-31'; rotulo = 'Ano de ' + ano; }
  else if (p.periodo === '12m') { de = _finMesMais_(mes, -11) + '-01'; ate = _finFimDoMes_(mes); rotulo = 'Últimos 12 meses'; }
  else if (p.periodo === 'personalizado' && _lemDia_(p.de) !== null && _lemDia_(p.ate) !== null && p.de <= p.ate && _lemDia_(p.ate) - _lemDia_(p.de) <= 400) {
    de = p.de; ate = p.ate; rotulo = de.slice(8) + '/' + de.slice(5, 7) + '/' + de.slice(0, 4) + ' a ' + ate.slice(8) + '/' + ate.slice(5, 7) + '/' + ate.slice(0, 4);
  } else { de = mes + '-01'; ate = _finFimDoMes_(mes); rotulo = maiuscula(_finMesNome_(mes)); }
  var dias = _lemDia_(ate) - _lemDia_(de) + 1, antes;
  if (p.comparar === 'ano_passado') antes = { de: (Number(de.slice(0, 4)) - 1) + de.slice(4), ate: (Number(ate.slice(0, 4)) - 1) + ate.slice(4) };
  else if (de.slice(8) === '01' && ate === _finFimDoMes_(ate.slice(0, 7))) { // meses inteiros: compara com os meses inteiros anteriores
    var n = (Number(ate.slice(0, 4)) * 12 + Number(ate.slice(5, 7))) - (Number(de.slice(0, 4)) * 12 + Number(de.slice(5, 7))) + 1;
    antes = { de: _finMesMais_(de.slice(0, 7), -n) + '-01', ate: _finFimDoMes_(_finMesMais_(ate.slice(0, 7), -n)) };
  } else antes = { de: _lemIso_(_lemDia_(de) - dias), ate: _lemIso_(_lemDia_(de) - 1) };
  return { de: de, ate: ate, rotulo: rotulo, dias: dias, antes: antes };
}
/** "bom dia" ate 11:59, "boa tarde" ate 17:59, "boa noite" depois. */
function _finSaudacao_(hora) { return hora < '12:00' ? 'bom dia' : (hora < '18:00' ? 'boa tarde' : 'boa noite'); }
/** A mensagem de cobranca: o modelo da configuracao com {nome}, {saudacao}, {mes}, {demonstrativo}, {total} e {dados}. */
function _finTextoCobranca_(modelo, v) {
  var n = v.sessoes.length, valores = {};
  v.sessoes.forEach(function (s) { valores[s.valor] = true; });
  var umValor = Object.keys(valores).length === 1;
  var demo = n + (n === 1 ? ' sessão' : ' sessões') + ' de psicoterapia' + (umValor ? ' (' + _finBRL_(v.sessoes[0].valor) + (n === 1 ? ')' : ' cada)') : '') + (n === 1 ? ', no dia:' : ', nos dias:') + '\n' +
    v.sessoes.map(function (s, i) { return String.fromCharCode(97 + (i % 26)) + '. ' + _finDataLonga_(s.data) + (umValor ? '' : ' (' + _finBRL_(s.valor) + ')') + (s.pago ? ' (já pago: ' + _finBRL_(s.pago) + ')' : ''); }).join('\n');
  var troca = { nome: v.nome, saudacao: v.saudacao, mes: v.mes, demonstrativo: demo, total: _finBRL_(v.total), dados: v.dados || '' };
  return String(modelo || FIN_CONFIG_PADRAO.texto_cobranca).replace(/\{(nome|saudacao|mes|demonstrativo|total|dados)\}/g, function (_, k) { return troca[k]; });
}

// ---------- leitura das abas ----------

function _finAba_(controle, nome, criar) { return _ageAba_(controle, nome, COLUNAS_FIN[nome], criar); }
function _finGravar_(controle, nome, linha, campos) { _ageGravar_(_finAba_(controle, nome, true), COLUNAS_FIN[nome], linha, campos); }
function _finConfigDe_(linhas) {
  var c = {}, k;
  for (k in FIN_CONFIG_PADRAO) c[k] = FIN_CONFIG_PADRAO[k];
  linhas.forEach(function (l) { c[l.id] = l.valor; });
  var lista = function (t) { return String(t || '').split('|').map(function (x) { return x.trim(); }).filter(function (x) { return x; }); };
  return { dados_receber: c.dados_receber, formas: lista(c.formas), valor_padrao: Math.max(0, parseInt(c.valor_padrao, 10) || 0), prazo_dias: Math.min(90, Math.max(0, parseInt(c.prazo_dias, 10) || 0)),
    texto_cobranca: c.texto_cobranca, categorias: lista(c.categorias), fiscal: c.fiscal === 'Sim', fiscal_disponivel: true, cpf_emissor: c.cpf_emissor, cod_rendimento: c.cod_rendimento, cod_ocupacao: c.cod_ocupacao };
}
/** Tudo o que as regras precisam, lido uma vez: sessoes da Agenda, pacientes, abas do financeiro e a configuracao. Leitura nunca cria aba. */
/** 14.45: as abas que o contexto do financeiro le, num pedido so. */
function _loteFin_() { return [GRADE_ABA_CONFIG, ABA_LOCAIS, ABA_SESSOES, ABA_FIN_CADASTRO, ABA_FIN_PESSOAS, ABA_FIN_PAGAMENTOS, ABA_FIN_ALOCACOES, ABA_FIN_COBRANCAS, ABA_FIN_FIXAS, ABA_FIN_DESPESAS, ABA_FIN_RECIBOS, ABA_FIN_CONFIG]; }
function _finCtx_(controle) { return _loteCom_(controle, _loteFin_(), function () { return _finCtxLer_(controle); }); }
function _finCtxLer_(controle) {
  var ler = function (nome) { return _lembretesLer_(_finAba_(controle, nome, false)); };
  var c = { controle: controle, cfgAgenda: _ageConfig_(controle), pacs: _agePacientes_(controle), cadastros: {} };
  c.abaS = _ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false);
  c.sessoes = _ageLer_(c.abaS); // 19.7: a mesma leitura serve a Agenda na mesma chamada (copia das linhas; sem a memoria, le como antes)
  ler(ABA_FIN_CADASTRO).forEach(function (l) { c.cadastros[_siglaChave_(l.id)] = l; });
  c.pessoas = ler(ABA_FIN_PESSOAS); c.pagamentos = ler(ABA_FIN_PAGAMENTOS); c.alocacoes = ler(ABA_FIN_ALOCACOES);
  c.cobrancas = ler(ABA_FIN_COBRANCAS); c.fixas = ler(ABA_FIN_FIXAS); c.despesas = ler(ABA_FIN_DESPESAS); c.recibos = ler(ABA_FIN_RECIBOS);
  c.config = _finConfigDe_(ler(ABA_FIN_CONFIG));
  // 14.28 (achado da conferencia Agenda x Fluxo de caixa): o valor alocado numa sessao cancelada SEM cobranca volta a ser credito do
  // paciente. Nada e apagado nem regravado: essas alocacoes so deixam de contar (`devolvidas`); se a sessao voltar a ser cobrada, contam de novo.
  var semCobranca = {};
  c.sessoes.forEach(function (x) { if (x.estado === 'cancelada' && x.cobrada !== 'Sim') semCobranca[x.id] = true; });
  c.devolvidas = c.alocacoes.filter(function (a) { return !!semCobranca[a.sessao_id]; });
  c.alocacoes = c.alocacoes.filter(function (a) { return !semCobranca[a.sessao_id]; });
  return c;
}
function _finCad_(c, sigla) {
  var l = c.cadastros[_siglaChave_(sigla)] || {}, o = {}, k;
  for (k in FIN_CADASTRO_PADRAO) o[k] = l[k] || FIN_CADASTRO_PADRAO[k];
  return o;
}
/** Valor da sessao em centavos: o da sessao; sem ele, o do cadastro do paciente; sem ele, o valor padrao do profissional. */
function _finValor_(x, c) {
  var p = c.pacs[_siglaChave_(x.sigla)];
  return _finCent_(x.valor) || _finCent_(p && p.valor) || c.config.valor_padrao;
}
/**
 * O estado calculado: quanto cada sessao ja recebeu, o credito de cada paciente e a lista de sessoes como o
 * financeiro as ve. So pagamento CONFIRMADO conta (comprovante aguardando, recusado e pagamento desfeito nao).
 */
function _finEstado_(c, agora) {
  var e = { pago: {}, credito: {}, sessoes: [], porId: {}, confirmados: {}, pagoEm: {} };
  c.pagamentos.forEach(function (p) {
    if (p.situacao !== 'confirmado') return;
    var s = _siglaChave_(p.sigla);
    e.confirmados[p.id] = p; e.credito[s] = (e.credito[s] || 0) + (parseInt(p.valor, 10) || 0);
  });
  c.alocacoes.forEach(function (a) {
    var p = e.confirmados[a.pagamento_id], v = parseInt(a.valor, 10) || 0, s = _siglaChave_(a.sigla);
    if (!p) return;
    e.pago[a.sessao_id] = (e.pago[a.sessao_id] || 0) + v; e.credito[s] = (e.credito[s] || 0) - v;
    if (!e.pagoEm[a.sessao_id] || p.data > e.pagoEm[a.sessao_id]) e.pagoEm[a.sessao_id] = p.data;
  });
  c.sessoes.forEach(function (x) {
    var estado = x.estado || 'agendada';
    if (estado === 'cancelada' && x.cobrada !== 'Sim') return; // cancelada sem cobranca nao e assunto do financeiro
    if (_lemDia_(x.data) === null) return;
    var passou = _finPassou_(x, agora), cobravel = _finCobravel_(x, _finCad_(c, x.sigla), agora);
    var s = { id: x.id, sigla: String(x.sigla).trim(), data: x.data, hora: _lemHora_(x.hora_inicio), modalidade: x.modalidade === 'online' ? 'online' : 'presencial',
      estado: (estado === 'agendada' && passou) ? 'ocorrida' : estado, cobravel: cobravel, valor: _finValor_(x, c), pago: 0, reposicao: !!x.reposicao_de, futura: !passou, cancelada_por: x.cancelada_por || '' };
    s.pago = Math.min(e.pago[x.id] || 0, s.valor);
    e.sessoes.push(s); e.porId[s.id] = s;
  });
  e.sessoes.sort(function (a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora); });
  return e;
}
function _finAbertas_(e, sigla) {
  var alvo = sigla ? _siglaChave_(sigla) : '';
  return e.sessoes.filter(function (s) { return s.cobravel && s.pago < s.valor && (!alvo || _siglaChave_(s.sigla) === alvo); });
}
/** Situacao da cobranca, calculada: a_enviar, enviada, parcial (recebeu parte depois de cobrada), atrasada (vencida com saldo) ou paga. */
function _finCobranca_(cb, e, hojeIso) {
  var ids = String(cb.sessoes || '').split(',').filter(function (x) { return x; }), total = 0, pago = 0, pagaEm = '';
  ids.forEach(function (id) {
    var s = e.porId[id];
    if (!s || !s.cobravel) return;
    total += s.valor; pago += s.pago;
    if (e.pagoEm[id] && e.pagoEm[id] > pagaEm) pagaEm = e.pagoEm[id];
  });
  // `total` = o que a cobranca pediu (gravado ao gerar ou enviar); `falta` = o que as sessoes dela ainda devem hoje
  var falta = total - pago, cobrado = parseInt(cb.total, 10) || total;
  var sit = !cb.enviada_em ? 'a_enviar' : (falta <= 0 ? 'paga' : ((cb.vence_em && cb.vence_em < hojeIso) ? 'atrasada' : (falta < cobrado ? 'parcial' : 'enviada')));
  return { id: cb.id, sigla: cb.sigla, para: cb.para, canal: cb.canal, mes: _finMesNome_(cb.mes), sessoes: ids, total: cobrado, falta: Math.max(0, falta), pago: Math.max(0, cobrado - Math.max(0, falta)), texto: cb.texto, vence_em: cb.vence_em,
    enviada_em: String(cb.enviada_em || '').slice(0, 10), paga_em: sit === 'paga' ? pagaEm : '', situacao: sit };
}
/** O que o sistema PROPOE cobrar hoje: por paciente e por mes das sessoes, fora o que ja esta numa cobranca ainda nao paga. */
function _finPropostas_(c, e, hojeIso) {
  var emCobranca = {}, grupos = {}, ordem = [];
  c.cobrancas.forEach(function (cb) { var v = _finCobranca_(cb, e, hojeIso); if (v.situacao !== 'paga') v.sessoes.forEach(function (id) { emCobranca[id] = true; }); });
  var ocorridas = {};
  _finAbertas_(e).forEach(function (s) { if (!s.futura) ocorridas[_siglaChave_(s.sigla)] = (ocorridas[_siglaChave_(s.sigla)] || 0) + 1; });
  _finAbertas_(e).forEach(function (s) {
    var sig = _siglaChave_(s.sigla), p = c.pacs[sig], cad = _finCad_(c, sig);
    if (!p || !p.ativo || emCobranca[s.id] || !_finElegivel_(s, cad, hojeIso, ocorridas[sig] || 0)) return;
    var k = sig + '|' + s.data.slice(0, 7);
    if (!grupos[k]) { grupos[k] = { sigla: s.sigla, mes: s.data.slice(0, 7), sessoes: [], total: 0, motivo: _finMotivo_(cad) }; ordem.push(k); }
    grupos[k].sessoes.push(s.id); grupos[k].total += s.valor - s.pago;
  });
  return ordem.map(function (k) { return grupos[k]; });
}
function _finMotivo_(cad) {
  if (cad.modo === 'n') return 'A cada ' + (parseInt(cad.n, 10) || 2) + ' sessões';
  if (cad.modo !== 'mensal') return 'Por sessão';
  return 'Mensal, ' + ({ adiantado: 'adiantado', f1: 'do dia 1 ao 10', f2: 'do dia 11 ao 20', f3: 'do dia 21 ao fim do mês', seguinte: 'no mês seguinte' })[cad.quando || 'f1'];
}
/** Pagadores do paciente (so nomes na leitura em lista): os cadastrados ou, se for ele mesmo quem paga, o proprio paciente. */
function _finPagadores_(c, sigla, completo) {
  var sig = _siglaChave_(sigla), p = c.pacs[sig] || {};
  if (_finCad_(c, sig).pagador !== 'outro') return [{ nome: p.nome || sigla, email: p.email || '', telefone: p.telefone || '' }];
  var lista = c.pessoas.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.papel === 'pagador'; }).map(function (x) {
    return completo ? { nome: x.nome, documento: x.documento, telefone: x.telefone, email: x.email } : { nome: x.nome, email: x.email, telefone: x.telefone };
  });
  return lista.length ? lista : [{ nome: p.nome || sigla, email: p.email || '', telefone: p.telefone || '' }];
}
/**
 * Contas do periodo: as despesas lancadas e, para cada despesa fixa ativa, a conta de cada mes que ainda
 * nao tem lancamento (nasce na leitura, com o id `fixa:<id>:<AAAA-MM>`; so vira linha quando o profissional paga).
 * Valor fixo sugere o ultimo valor pago; valor variavel vem em branco (0) ate ele informar.
 */
function _finDespesas_(c, de, ate, hojeIso) {
  var lista = [], temLinha = {}, ultimo = {}, tipoDe = {};
  c.fixas.forEach(function (f) { tipoDe[f.id] = f.tipo === 'variavel' ? 'variavel' : 'fixo'; });
  c.despesas.slice().sort(function (a, b) { return String(a.competencia).localeCompare(String(b.competencia)); }).forEach(function (d) {
    if (d.fixa_id) { temLinha[d.fixa_id + '|' + d.competencia] = true; if (d.situacao === 'paga') ultimo[d.fixa_id] = parseInt(d.valor, 10) || 0; }
    var ref = d.situacao === 'paga' ? d.paga_em : d.vence;
    if (ref >= de && ref <= ate) lista.push({ id: d.id, nome: d.nome, categoria: d.categoria, valor: parseInt(d.valor, 10) || 0, vence: d.vence, paga_em: d.paga_em, situacao: d.situacao === 'paga' ? 'paga' : 'a_pagar',
      fixa: !!d.fixa_id, tipo: d.fixa_id ? (tipoDe[d.fixa_id] || 'fixo') : '', obs: d.obs, tem_arquivo: !!d.arquivo_id, conta: d.conta || '', historico: d.historico || '', em_lote: !!d.lote });
  });
  c.fixas.forEach(function (f) {
    var mes = de.slice(0, 7), fim = ate.slice(0, 7) < hojeIso.slice(0, 7) ? ate.slice(0, 7) : hojeIso.slice(0, 7);
    for (; mes <= fim; mes = _finMesMais_(mes, 1)) {
      if (mes < String(f.desde).slice(0, 7) || (f.encerrada_em && mes > String(f.encerrada_em).slice(0, 7)) || temLinha[f.id + '|' + mes]) continue;
      var ultimoDia = Number(_finFimDoMes_(mes).slice(8)), vence = mes + '-' + ('0' + Math.min(ultimoDia, Math.max(1, parseInt(f.dia, 10) || 1))).slice(-2);
      if (vence < de || vence > ate) continue;
      lista.push({ id: 'fixa:' + f.id + ':' + mes, nome: f.nome, categoria: f.categoria, valor: f.tipo === 'variavel' ? 0 : (ultimo[f.id] !== undefined ? ultimo[f.id] : (parseInt(f.valor, 10) || 0)),
        vence: vence, paga_em: '', situacao: 'a_pagar', fixa: true, tipo: f.tipo === 'variavel' ? 'variavel' : 'fixo', obs: '', tem_arquivo: false, conta: f.conta || '', historico: f.historico || '', em_lote: false });
    }
  });
  return lista.sort(function (a, b) { return String(a.vence).localeCompare(String(b.vence)); });
}
/** Recebido (pelo mes das sessoes) e despesas pagas de um intervalo: os numeros da comparacao. */
function _finTotais_(c, e, de, ate, hojeIso) {
  var t = { recebido: 0, despesas: 0 };
  e.sessoes.forEach(function (s) { if (s.cobravel && s.data >= de && s.data <= ate) t.recebido += s.pago; });
  _finDespesas_(c, de, ate, hojeIso).forEach(function (d) { if (d.situacao === 'paga') t.despesas += d.valor; });
  return t;
}
/** Os numeros do Resumo que nao saem da lista de sessoes do periodo. */
function _finResumo_(c, e, per, agora) {
  var hoje = agora.data, ano = hoje.slice(0, 4), r = { recebido_entrada: 0, anterior: _finTotais_(c, e, per.antes.de, per.antes.ate, hoje) };
  c.pagamentos.forEach(function (p) { if (p.situacao === 'confirmado' && p.data >= per.de && p.data <= per.ate) r.recebido_entrada += parseInt(p.valor, 10) || 0; });
  // serie do grafico: por dia ate 62 dias; acima disso, por mes
  var porMes = per.dias > 62, mapa = {}, chaves = [];
  if (porMes) { for (var m = per.de.slice(0, 7); m <= per.ate.slice(0, 7); m = _finMesMais_(m, 1)) { mapa[m] = { dia: m + '-01', sessoes: 0, valor: 0 }; chaves.push(m); } }
  else { for (var d = _lemDia_(per.de); d <= _lemDia_(per.ate); d++) { mapa[_lemIso_(d)] = { dia: _lemIso_(d), sessoes: 0, valor: 0 }; chaves.push(_lemIso_(d)); } }
  var noPeriodo = e.sessoes.filter(function (s) { return s.data >= per.de && s.data <= per.ate; });
  noPeriodo.forEach(function (s) { var k = porMes ? s.data.slice(0, 7) : s.data; if (s.cobravel && mapa[k]) { mapa[k].sessoes++; mapa[k].valor += s.valor; } });
  r.granul = porMes ? 'mes' : 'dia';
  r.serie = chaves.map(function (k) { return mapa[k]; });
  // o ano corrente
  var a = { fat: 0, n: 0, rec: 0, com: 0, sem: 0, meses: {} };
  e.sessoes.forEach(function (s) {
    if (!s.cobravel || s.data.slice(0, 4) !== ano) return;
    a.fat += s.valor; a.n++; a.rec += s.pago; a.meses[s.data.slice(0, 7)] = true;
    if (_finCad_(c, s.sigla).recibo === 'Sim') a.com += s.valor; else a.sem += s.valor;
  });
  var nMeses = Object.keys(a.meses).length, media = nMeses ? Math.round(a.fat / nMeses) : 0;
  r.ano = { faturamento: a.fat, valor_medio: a.n ? Math.round(a.fat / a.n) : 0, acumulado: a.rec, media_mensal: media, com_recibo: a.com, sem_recibo: a.sem, projecao: media * 12 };
  // agenda do periodo (todas as linhas de Sessoes, tambem as canceladas sem cobranca)
  var g = { realizadas: 0, faltas: 0, canc_prof: 0, canc_pac: 0, online: 0, presencial: 0 }, primeira = {}, temNoPeriodo = {}, temAntes = {}, temDepois = {};
  c.sessoes.forEach(function (x) {
    var sig = _siglaChave_(x.sigla), estado = x.estado || 'agendada';
    if (_lemDia_(x.data) === null) return;
    if (estado !== 'cancelada' && (!primeira[sig] || x.data < primeira[sig])) primeira[sig] = x.data;
    if (estado !== 'cancelada' && x.data > per.ate) temDepois[sig] = true;
    if (estado !== 'cancelada' && x.data >= per.antes.de && x.data <= per.antes.ate) temAntes[sig] = true;
    if (x.data < per.de || x.data > per.ate) return;
    if (estado === 'cancelada') { if (x.cancelada_por === 'paciente') g.canc_pac++; else if (!_ageSemRegistro_(x)) g.canc_prof++; return; }
    temNoPeriodo[sig] = true;
    if (estado === 'falta') g.faltas++; else if (estado === 'realizada' || _finPassou_(x, agora)) g.realizadas++;
    if (x.modalidade === 'online') g.online++; else g.presencial++;
  });
  var totalAg = g.realizadas + g.faltas + g.canc_prof + g.canc_pac, pct = function (n) { return totalAg ? Math.round(n * 100 / totalAg) : 0; };
  g.pct_faltas = pct(g.faltas); g.pct_canc_prof = pct(g.canc_prof); g.pct_canc_pac = pct(g.canc_pac);
  r.agenda = g;
  var pc = { novos: 0, regulares: 0, sem_sessao: 0, sairam: 0, com_saldo: 0 }, saldo = {}, enc = {};
  _finAbertas_(e).forEach(function (s) { saldo[_siglaChave_(s.sigla)] = true; });
  Object.keys(c.pacs).forEach(function (sig) {
    var p = c.pacs[sig];
    if (saldo[sig]) pc.com_saldo++;
    if (temNoPeriodo[sig]) { if (primeira[sig] >= per.de) pc.novos++; else pc.regulares++; }
    else if (temAntes[sig] && !temDepois[sig]) pc.sairam++;
    else if (p.ativo) pc.sem_sessao++;
    // 19.5: conta todo paciente com encaminhamento informado, ativo ou nao (palavra do usuario: "de onde veio mais pacientes"), no item e no subitem
    var origem = _finEncDoCad_(_finCad_(c, sig));
    if (origem.enc_item) {
      var g = enc[origem.enc_item] || (enc[origem.enc_item] = { n: 0, subs: {} });
      g.n++;
      if (origem.enc_sub) g.subs[origem.enc_sub] = (g.subs[origem.enc_sub] || 0) + 1;
    }
  });
  r.pacientes = pc;
  var porN = function (x, y) { return y.n - x.n || String(x.item || x.sub).localeCompare(String(y.item || y.sub)); };
  r.encaminhamento = Object.keys(enc).map(function (k) {
    return { item: k, n: enc[k].n, subs: Object.keys(enc[k].subs).map(function (s) { return { sub: s, n: enc[k].subs[s] }; }).sort(porN) };
  }).sort(porN);
  return r;
}
function _finComprovantes_(c) {
  return c.pagamentos.filter(function (p) { return p.origem === 'comprovante' && p.situacao === 'aguardando'; }).map(function (p) {
    var pac = c.pacs[_siglaChave_(p.sigla)] || {};
    return { id: p.id, sigla: p.sigla, nome: pac.nome || p.sigla, valor: parseInt(p.valor, 10) || 0, data: p.data, arquivo_nome: p.arquivo_nome, arquivo_tipo: p.arquivo_tipo };
  });
}
/** A leitura da pagina Fluxo de caixa. */
function _finLeitura_(c, p, agora) {
  var e = _finEstado_(c, agora), per = _finPeriodo_(p, agora.data), comSessao = {};
  var sessoes = e.sessoes.filter(function (s) { return s.data >= per.de && s.data <= per.ate; });
  var abertas = _finAbertas_(e);
  sessoes.concat(abertas).forEach(function (s) { comSessao[_siglaChave_(s.sigla)] = true; });
  var pacientes = Object.keys(c.pacs).filter(function (sig) { return c.pacs[sig].ativo || comSessao[sig] || (e.credito[sig] || 0) > 0; }).map(function (sig) {
    var pc = c.pacs[sig], cad = _finCad_(c, sig);
    return { sigla: sig, nome: pc.nome, telefone: pc.telefone, tem_email: !!pc.email, valor: _finCent_(pc.valor) || c.config.valor_padrao, modo: cad.modo, n: cad.n, quando: cad.quando,
      recibo: cad.recibo === 'Sim', canal: cad.canal, encaminhamento: cad.encaminhamento, pagadores: _finPagadores_(c, sig, false).map(function (x) { return { nome: x.nome, tem_email: !!x.email, telefone: x.telefone }; }),
      credito: Math.max(0, e.credito[sig] || 0), recibo_pedido: String(cad.recibo_pedido_em || '').slice(0, 7) === agora.data.slice(0, 7) };
  }).sort(function (a, b) { return String(a.nome).localeCompare(String(b.nome), 'pt-BR'); });
  return { hoje: agora.data, periodo: { de: per.de, ate: per.ate, rotulo: per.rotulo }, config: c.config, pacientes: pacientes, sessoes: sessoes, abertas: abertas,
    cobrancas: c.cobrancas.map(function (cb) { var v = _finCobranca_(cb, e, agora.data); v.recibo_emitido = c.recibos.some(function (r) { return _siglaChave_(r.sigla) === _siglaChave_(cb.sigla) && r.mes === cb.mes && (r.situacao === 'emitido' || r.situacao === 'no_lote'); }); return v; }).sort(function (a, b) { return String(b.vence_em).localeCompare(String(a.vence_em)); }),
    propostas: _finPropostas_(c, e, agora.data), despesas: _finDespesas_(c, per.de, per.ate, agora.data), comprovantes: _finComprovantes_(c),
    recibos: c.config.fiscal ? _finRecibos_(c, e, per, agora.data) : [], lote: c.config.fiscal ? _finLote_(c, e, per, agora.data) : null, fiscal: c.config.fiscal ? _finDemonstrativo_(c, per) : null, // 20.1
    resumo: _finResumo_(c, e, per, agora) };
}
/** O financeiro de UM paciente, para o modulo do paciente aberto: cadastro (com os documentos), o que a anamnese ja tem e o extrato. */
function _finPaciente_(c, sigla, agora) {
  var sig = _siglaChave_(sigla), e = _finEstado_(c, agora), cad = _finCad_(c, sig), pc = c.pacs[sig] || {}, extrato = [], emAberto = 0;
  e.sessoes.forEach(function (s) {
    if (_siglaChave_(s.sigla) !== sig || !s.cobravel) return;
    emAberto += s.valor - s.pago;
    extrato.push({ data: s.data, tipo: 'sessao', id: s.id, texto: ({ falta: 'Sessão (falta)', cancelada: 'Sessão (cancelada fora do prazo)', agendada: 'Sessão agendada' })[s.estado] || 'Sessão realizada', situacao: s.pago >= s.valor ? 'paga' : (s.pago ? 'parcial' : 'aberta'), valor: s.valor, pago: s.pago });
  });
  c.pagamentos.forEach(function (p) {
    if (_siglaChave_(p.sigla) !== sig || p.situacao !== 'confirmado') return;
    extrato.push({ data: p.data, tipo: 'pagamento', id: p.id, texto: 'Pagamento' + (p.forma ? ' · ' + p.forma : '') + (p.quem && p.quem !== pc.nome ? ' · ' + p.quem : ''), valor: parseInt(p.valor, 10) || 0 });
  });
  extrato.sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
  var anam = { nome: '', cpf: '' };
  try {
    var plan = _planilhaDoPaciente_(sig), linha = plan ? lerAbaComoObjetos(plan, ABA_ANAMNESE)[0] : null;
    if (linha) anam = { nome: String(linha.nome_completo || '').trim(), cpf: _finDocMascara_(linha.cpf) };
  } catch (erroAnamnese) { /* sem a anamnese o cadastro abre assim mesmo */ }
  var titular = c.pessoas.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.papel === 'recibo'; })[0];
  var encPac = _finEncDoCad_(cad); // 19.5
  return { cadastro: { valor: _finCent_(pc.valor), enc_item: encPac.enc_item, enc_sub: encPac.enc_sub, enc_texto: encPac.enc_texto, enc_nome: encPac.enc_nome, modo: cad.modo, n: cad.n, quando: cad.quando, pagador: cad.pagador, recibo: cad.recibo, titular: cad.titular, canal: cad.canal,
      pagadores: cad.pagador === 'outro' ? _finPagadores_(c, sig, true).filter(function (x) { return x.documento !== undefined; }) : [],
      titular_nome: titular ? titular.nome : '', titular_documento: titular ? titular.documento : '' },
    anamnese: anam, em_aberto: emAberto, credito: Math.max(0, e.credito[sig] || 0), valor_padrao: c.config.valor_padrao, extrato: extrato,
    recibo_pedido: String(cad.recibo_pedido_em || '').slice(0, 7) === agora.data.slice(0, 7) };
}
/** Os blocos do Inicio do profissional: comprovantes a conferir, pedidos de recibo do mes e contas que vencem em 7 dias. */
function _finInicio_(c, agora) {
  var ate = _lemIso_(_lemDia_(agora.data) + 7), mes = agora.data.slice(0, 7), recibos = [];
  Object.keys(c.cadastros).forEach(function (sig) {
    var l = c.cadastros[sig], p = c.pacs[sig];
    if (p && p.ativo && String(l.recibo_pedido_em || '').slice(0, 7) === mes) recibos.push({ sigla: sig, nome: p.nome, data: String(l.recibo_pedido_em).slice(0, 10) });
  });
  return { comprovantes: _finComprovantes_(c), recibos: recibos, status_pendente: _stpVisao_(c, agora), sessoes_hoje: _hojeVisao_(c, agora), // 20.2; 14.17
    lembretes_hoje: _lemAgEntre_(c.controle, agora.data, agora.data, c.pacs), // 14.26
    contas: _finDespesas_(c, mes + '-01', ate > _finFimDoMes_(mes) ? ate : _finFimDoMes_(mes), agora.data).filter(function (d) { return d.situacao === 'a_pagar' && d.vence <= ate; })
      .map(function (d) { return { nome: d.nome, valor: d.valor, vence: d.vence }; }) };
}

/**
 * 19.7: o que ia por paciente na lista do login — lembretes de hoje e atrasados (so paciente ativo, com o contato dos
 * botoes), pedidos pendentes e eventos da Agenda. Mesmo formato de antes, por sigla. Um bloco que falhe nao derruba os outros.
 */
function _inicioPorPaciente_(c, agora) {
  var mapa = {}, de = function (sig) { return mapa[sig] || (mapa[sig] = {}); };
  try {
    var lem = _lembretesDoInicio_(c.controle, agora.data);
    Object.keys(lem).forEach(function (sig) {
      var p = c.pacs[sig];
      if (!p || !p.ativo || p.excluido) return;
      var o = de(sig); o.lembretes = lem[sig]; o.telefone = p.telefone; o.tem_email = !!p.email;
    });
  } catch (erroLem) { console.error('inicio: lembretes nao foram junto: ' + String(erroLem && erroLem.message || erroLem).slice(0, 120)); }
  try {
    var age = _ageInicio_(c.controle);
    Object.keys(age.pedidos).forEach(function (sig) { if (c.pacs[sig] && !c.pacs[sig].excluido) de(sig).pedidos_agenda = age.pedidos[sig]; });
    Object.keys(age.eventos).forEach(function (sig) { if (c.pacs[sig] && !c.pacs[sig].excluido) de(sig).eventos_agenda = age.eventos[sig]; });
  } catch (erroAge) { console.error('inicio: pedidos da agenda nao foram junto: ' + String(erroAge && erroAge.message || erroAge).slice(0, 120)); }
  try {
    var gasIni = _gasDoInicio_(c.controle, agora.data);
    Object.keys(gasIni).forEach(function (sig) { if (c.pacs[sig] && !c.pacs[sig].excluido) de(sig).metas_gas = gasIni[sig]; });
  } catch (erroGasIni) { console.error('inicio: metas GAS nao foram junto: ' + String(erroGasIni && erroGasIni.message || erroGasIni).slice(0, 120)); }
  return mapa;
}

// ---------- acoes do profissional ----------

function _finResposta_(alvo, resp, p, agora) { resp.financeiro = _finLeitura_(_finCtx_(alvo.controle), p, agora); return resp; }
function _finTxt_(v, max) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
function _finDoPaciente_(c, sigla) { var sig = _siglaChave_(sigla); return (sig && c.pacs[sig]) ? sig : ''; }

/** Leitura unica do financeiro do profissional: `so: 'inicio'` (blocos do Inicio), `siglaPaciente` (um paciente) ou o periodo da pagina. */
function profLerFinanceiro(s, p) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  p = p && typeof p === 'object' ? p : {};
  var extrasLote = [ABA_PEDIDOS_AGENDA, ABA_LEMBRETES_AGENDA, ABA_ENVIOS_EMAIL, ABA_MENSAGENS];
  if (p.so === 'inicio' && p.por_paciente === true) extrasLote = extrasLote.concat([ABA_PLANOS_GAS, ABA_RESPOSTAS_GAS]);
  return _loteCom_(alvo.controle, _loteFin_().concat(extrasLote), function () { return _finLerDe_(alvo, p); }); // 14.45 + 21.6
}
function _finLerDe_(alvo, p) {
  var c = _finCtx_(alvo.controle), agora = _lemAgora_();
  if (p.so === 'inicio') {
    var rIni = { ok: true, inicio: _finInicio_(c, agora) };
    if (p.por_paciente === true) rIni.por_paciente = _inicioPorPaciente_(c, agora); // 19.7
    return rIni;
  }
  if (p.siglaPaciente) {
    var sig = _finDoPaciente_(c, p.siglaPaciente);
    return sig ? { ok: true, paciente: _finPaciente_(c, sig, agora) } : { ok: false, erro: 'Este paciente nao pertence a voce' };
  }
  return { ok: true, financeiro: _finLeitura_(c, p, agora) };
}

/** Cadastro financeiro do paciente. O valor da sessao mora no cadastro do paciente (`valor_sessao`, 14.6): e o mesmo dado. */
function profSalvarCadastroFinanceiro(s, siglaPaciente, dados) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), sig = _finDoPaciente_(c, siglaPaciente), d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_();
  if (!sig) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var um = function (v, lista, padrao) { return lista.indexOf(v) !== -1 ? v : padrao; };
  var cad = { id: sig, modo: um(d.modo, ['sessao', 'n', 'mensal'], 'sessao'), pagador: um(d.pagador, ['paciente', 'outro'], 'paciente'), recibo: d.recibo === 'Sim' ? 'Sim' : 'Nao',
    titular: um(d.titular, ['paciente', 'pagador', 'outro'], 'paciente'), canal: um(d.canal, ['email', 'whatsapp', 'ambos'], 'ambos'), atualizado_em: agora.carimbo };
  // 19.5: a tela nova manda item, subitem, texto e nome; o texto livre antigo sai da coluna velha (ja veio na tela como "Outro" + texto).
  // Quem ainda mandar so `encaminhamento` (pagina aberta de antes do pacote) grava como antes e nao toca nos campos novos.
  if (d.enc_item !== undefined) { var encNovo = _finEnc_(d); cad.enc_item = encNovo.enc_item; cad.enc_sub = encNovo.enc_sub; cad.enc_texto = encNovo.enc_texto; cad.enc_nome = encNovo.enc_nome; cad.encaminhamento = ''; }
  else cad.encaminhamento = _finTxt_(d.encaminhamento, 80);
  cad.n = cad.modo === 'n' ? String(Math.min(12, Math.max(2, parseInt(d.n, 10) || 2))) : '';
  cad.quando = cad.modo === 'mensal' ? um(d.quando, ['adiantado', 'f1', 'f2', 'f3', 'seguinte'], 'f1') : '';
  var pessoas = [];
  if (cad.pagador === 'outro') {
    var lista = Array.isArray(d.pagadores) ? d.pagadores.slice(0, 4) : [];
    for (var i = 0; i < lista.length; i++) {
      var pg = lista[i] || {}, nome = _finTxt_(pg.nome, 100), doc = _finDocumento_(pg.documento);
      if (!nome && !String(pg.documento || '').trim()) continue;
      if (!nome) return { ok: false, erro: 'Informe o nome de quem paga.' };
      if (doc === null) return { ok: false, erro: 'O CPF ou CNPJ de ' + nome + ' não confere. Revise os números.' };
      pessoas.push({ papel: 'pagador', nome: nome, documento: doc, telefone: normalizarTelefone(pg.telefone), email: normalizarEmail(pg.email) });
    }
    if (!pessoas.length) return { ok: false, erro: 'Informe o nome de quem paga.' };
  }
  if (cad.recibo === 'Sim' && cad.titular === 'outro') {
    var tNome = _finTxt_(d.titular_nome, 100), tDoc = _finDocumento_(d.titular_documento);
    if (!tNome) return { ok: false, erro: 'Informe em nome de quem sai o recibo.' };
    if (tDoc === null) return { ok: false, erro: 'O CPF do recibo não confere. Revise os números.' };
    pessoas.push({ papel: 'recibo', nome: tNome, documento: tDoc, telefone: '', email: '' });
  }
  if (cad.recibo === 'Sim' && cad.titular === 'pagador' && cad.pagador !== 'outro') cad.titular = 'paciente';
  // valor da sessao: o mesmo campo do cabecalho do paciente (14.6); vale para as proximas sessoes ainda nao pagas
  var valor = _finInt_(d.valor);
  if (valor < 0) return { ok: false, erro: 'Valor da sessão inválido.' };
  var reais = valor ? String(valor / 100).replace('.', ',') : '';
  var abaPac = alvo.controle.getSheetByName(ABA_PACIENTES);
  if (!abaPac || !_atualizarLinhaPorChave_(abaPac, 'sigla', sig, {}, { valor_sessao: _lemCelula_(reais) })) return { ok: false, erro: 'Paciente não encontrado na Controle.' };
  var e = _finEstado_(c, agora), antigo = _finCent_(c.pacs[sig].valor);
  if (antigo !== valor && valor) c.sessoes.forEach(function (x) { // decisao 6: mudam so as proximas ainda nao pagas; a que teve o valor trocado a mao (diferente do cadastro antigo) fica
    if (_siglaChave_(x.sigla) === sig && (x.estado || 'agendada') === 'agendada' && !_finPassou_(x, agora) && !x.reposicao_de && !(e.pago[x.id] > 0) && (!_finCent_(x.valor) || _finCent_(x.valor) === antigo)) _ageGravar_(c.abaS, COLUNAS_SESSOES, x.__linha, { valor: reais, atualizado_em: agora.carimbo });
  });
  var linhaCad = c.cadastros[sig];
  _finGravar_(alvo.controle, ABA_FIN_CADASTRO, linhaCad ? linhaCad.__linha : 0, cad);
  var abaPes = _finAba_(alvo.controle, ABA_FIN_PESSOAS, true);
  _lembretesLer_(abaPes).reverse().forEach(function (x) { if (_siglaChave_(x.sigla) === sig) abaPes.deleteRow(x.__linha); });
  pessoas.forEach(function (x) { x.id = Utilities.getUuid(); x.sigla = sig; x.criado_em = agora.carimbo; _finGravar_(alvo.controle, ABA_FIN_PESSOAS, 0, x); });
  return { ok: true, paciente: _finPaciente_(_finCtx_(alvo.controle), sig, agora) };
}

function profSalvarConfigFinanceiro(s, dados, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var d = dados && typeof dados === 'object' ? dados : {}, atual = {}, agora = _lemAgora_();
  var lista = function (t, max) { return String(t === undefined || t === null ? '' : t).split(/[|\n]/).map(function (x) { return _finTxt_(x, 40); }).filter(function (x, i, l) { return x && l.indexOf(x) === i; }).slice(0, max).join('|'); };
  var novo = { dados_receber: String(d.dados_receber === undefined || d.dados_receber === null ? '' : d.dados_receber).replace(/\r/g, '').trim().slice(0, 600), formas: lista(d.formas, 12),
    valor_padrao: String(_finCent_(d.valor_padrao)), prazo_dias: String(Math.min(90, Math.max(0, parseInt(d.prazo_dias, 10) || 0))),
    texto_cobranca: String(d.texto_cobranca === undefined || d.texto_cobranca === null ? '' : d.texto_cobranca).replace(/\r/g, '').trim().slice(0, 1500), categorias: lista(d.categorias, 30) };
  if (!novo.formas) return { ok: false, erro: 'Informe pelo menos uma forma de pagamento.' };
  if (!novo.categorias) return { ok: false, erro: 'Informe pelo menos uma categoria de despesa.' };
  if (!novo.texto_cobranca) novo.texto_cobranca = FIN_CONFIG_PADRAO.texto_cobranca;
  if (d.fiscal !== undefined) { // 20.1: recibos e livro caixa
    var cpfE = _finDocumento_(d.cpf_emissor), codR = String(d.cod_rendimento === undefined || d.cod_rendimento === null ? '' : d.cod_rendimento).trim().toUpperCase(), codO = String(d.cod_ocupacao === undefined || d.cod_ocupacao === null ? '' : d.cod_ocupacao).trim();
    novo.fiscal = d.fiscal === 'Sim' ? 'Sim' : 'Nao';
    if (novo.fiscal === 'Sim' && (!cpfE || cpfE.length !== 11)) return { ok: false, erro: 'Informe o seu CPF: ele vai em cada linha do lote de recibos.' };
    novo.cpf_emissor = cpfE && cpfE.length === 11 ? cpfE : '';
    novo.cod_rendimento = /^R\d{2}\.\d{3}\.\d{3}$/.test(codR) ? codR : FIN_CONFIG_PADRAO.cod_rendimento;
    novo.cod_ocupacao = /^\d{1,4}$/.test(codO) ? codO : FIN_CONFIG_PADRAO.cod_ocupacao;
  }
  _lembretesLer_(_finAba_(alvo.controle, ABA_FIN_CONFIG, true)).forEach(function (l) { atual[l.id] = l; });
  Object.keys(novo).forEach(function (k) { if (!atual[k] || atual[k].valor !== novo[k]) _finGravar_(alvo.controle, ABA_FIN_CONFIG, atual[k] ? atual[k].__linha : 0, { id: k, valor: novo[k] }); });
  return _finResposta_(alvo, { ok: true }, periodo, agora);
}

/** Confere a alocacao pedida: cada sessao e do paciente, esta em aberto e nao recebe mais do que falta. Devolve a lista limpa ou { erro }. */
function _finConferirAlocacao_(e, sig, itens, teto) {
  var limpa = [], soma = 0, vistos = {};
  (Array.isArray(itens) ? itens : []).forEach(function (it) {
    var s = e.porId[String(it && it.sessao || '')], v = _finInt_(it && it.valor);
    if (!s || _siglaChave_(s.sigla) !== sig || !s.cobravel || v <= 0 || vistos[s.id] || v > s.valor - s.pago) { limpa = null; return; }
    if (limpa) { vistos[s.id] = true; limpa.push({ sessao: s.id, valor: v }); soma += v; }
  });
  if (!limpa) return { erro: 'As sessões escolhidas mudaram. Abra o pagamento de novo.' };
  return soma > teto ? { erro: 'As sessões escolhidas somam mais que o valor disponível.' } : { itens: limpa, soma: soma };
}
function _finAlocar_(controle, pagamentoId, sig, itens, agora) {
  itens.forEach(function (it) { _finGravar_(controle, ABA_FIN_ALOCACOES, 0, { id: Utilities.getUuid(), pagamento_id: pagamentoId, sessao_id: it.sessao, sigla: sig, valor: String(it.valor), criado_em: agora.carimbo }); });
}
/** Antes e depois, para a janela de confirmar (o painel nunca muda antes da confirmacao). */
function _finAntesDepois_(e, sig, soma, sobra) {
  var aberto = 0, recebido = 0;
  e.sessoes.forEach(function (x) { if (_siglaChave_(x.sigla) === sig && x.cobravel) { aberto += x.valor - x.pago; recebido += x.pago; } });
  var credito = Math.max(0, e.credito[sig] || 0);
  return { antes: { recebido: recebido, a_receber: aberto, credito: credito }, depois: { recebido: recebido + soma, a_receber: aberto - soma, credito: credito + sobra } };
}
/**
 * Lanca um pagamento. `dados`: { id, data, valor (centavos), forma, quem, obs, sessoes: [{sessao, valor}], credito }.
 * `sessoes` e a escolha do profissional (a tela sugere as mais antigas); o que nao for alocado fica como credito do
 * paciente. Com `credito: true` nenhum dinheiro novo entra: o credito que ja existe e que abate as sessoes escolhidas.
 * `simular: true` devolve o antes e o depois sem gravar. O mes do pagamento e o das sessoes que ele quita.
 */
function profSalvarPagamento(s, siglaPaciente, dados, simular, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), sig = _finDoPaciente_(c, siglaPaciente), d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_();
  if (!sig) return { ok: false, erro: 'Este paciente nao pertence a voce' };
  var id = String(d.id || '').trim(), e = _finEstado_(c, agora);
  if (!_ageIdValido_(id)) return { ok: false, erro: 'Identificador inválido.' };
  if (c.pagamentos.concat(c.alocacoes).some(function (x) { return x.id === id || x.pagamento_id === id; })) return simular ? { ok: false, erro: 'Este pagamento já foi lançado.' } : _finResposta_(alvo, { ok: true, duplicado: true }, periodo, agora);
  if (d.credito) { // usar o credito do paciente: aloca do saldo dos pagamentos ja confirmados, os mais antigos primeiro
    var saldoTotal = Math.max(0, e.credito[sig] || 0), confCred = _finConferirAlocacao_(e, sig, d.sessoes, saldoTotal);
    if (confCred.erro) return { ok: false, erro: confCred.erro };
    if (!confCred.soma) return { ok: false, erro: 'Marque as sessões que o crédito vai quitar.' };
    if (simular) return { ok: true, simulacao: _finAntesDepois_(e, sig, confCred.soma, -confCred.soma) };
    var usado = {};
    c.alocacoes.forEach(function (a) { usado[a.pagamento_id] = (usado[a.pagamento_id] || 0) + (parseInt(a.valor, 10) || 0); });
    var fontes = c.pagamentos.filter(function (p) { return p.situacao === 'confirmado' && _siglaChave_(p.sigla) === sig; }).sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); })
      .map(function (p) { return { id: p.id, livre: (parseInt(p.valor, 10) || 0) - (usado[p.id] || 0) }; }).filter(function (f) { return f.livre > 0; });
    confCred.itens.forEach(function (it) {
      var falta = it.valor;
      fontes.forEach(function (f) { if (falta <= 0 || f.livre <= 0) return; var v = Math.min(falta, f.livre); _finAlocar_(alvo.controle, f.id, sig, [{ sessao: it.sessao, valor: v }], agora); f.livre -= v; falta -= v; });
    });
    return _finResposta_(alvo, { ok: true }, periodo, agora);
  }
  var valor = _finInt_(d.valor), forma = _finTxt_(d.forma, 40);
  if (valor <= 0) return { ok: false, erro: 'Informe o valor do pagamento.' };
  if (_lemDia_(d.data) === null || d.data > agora.data) return { ok: false, erro: 'Informe a data do pagamento (não pode ser futura).' };
  if (!forma) return { ok: false, erro: 'Escolha a forma de pagamento.' };
  var conf = _finConferirAlocacao_(e, sig, d.sessoes, valor);
  if (conf.erro) return { ok: false, erro: conf.erro };
  if (simular) return { ok: true, simulacao: _finAntesDepois_(e, sig, conf.soma, valor - conf.soma) };
  _finGravar_(alvo.controle, ABA_FIN_PAGAMENTOS, 0, { id: id, sigla: sig, data: d.data, valor: String(valor), forma: forma, quem: _finTxt_(d.quem, 100) || c.pacs[sig].nome, origem: 'profissional', situacao: 'confirmado',
    obs: _finTxt_(d.obs, 200), criado_em: agora.carimbo, decidido_em: agora.carimbo });
  _finAlocar_(alvo.controle, id, sig, conf.itens, agora);
  return _finResposta_(alvo, { ok: true, sobra: valor - conf.soma }, periodo, agora);
}

/** Desfaz um pagamento confirmado: ele deixa de contar (a linha fica, com a situacao `estornado`); as sessoes voltam a ficar em aberto. */
function profEstornarPagamento(s, id) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), p = c.pagamentos.filter(function (x) { return x.id === String(id || ''); })[0], agora = _lemAgora_();
  if (!p || !_finDoPaciente_(c, p.sigla)) return { ok: false, erro: 'Pagamento não encontrado.' };
  if (p.situacao === 'confirmado') _finGravar_(alvo.controle, ABA_FIN_PAGAMENTOS, p.__linha, { situacao: 'estornado', decidido_em: agora.carimbo });
  else if (p.situacao !== 'estornado') return { ok: false, erro: 'Só um pagamento confirmado pode ser desfeito.' };
  return { ok: true, paciente: _finPaciente_(_finCtx_(alvo.controle), p.sigla, agora) };
}

/**
 * Comprovante enviado pelo paciente: confirmar (vira pagamento, com a forma, o valor conferido e as sessoes que o
 * profissional escolher) ou recusar. Nada conta como pago antes desta confirmacao.
 */
function profDecidirComprovante(s, id, aprovar, dados, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), p = c.pagamentos.filter(function (x) { return x.id === String(id || ''); })[0], d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_();
  if (!p || p.origem !== 'comprovante') return { ok: false, erro: 'Comprovante não encontrado.' };
  var sig = _finDoPaciente_(c, p.sigla);
  if (!sig) return { ok: false, erro: 'Comprovante não encontrado.' };
  if (p.situacao !== 'aguardando') return _finResposta_(alvo, { ok: true, duplicado: true }, periodo, agora);
  if (!aprovar) { _finGravar_(alvo.controle, ABA_FIN_PAGAMENTOS, p.__linha, { situacao: 'recusado', decidido_em: agora.carimbo }); return _finResposta_(alvo, { ok: true }, periodo, agora); }
  var valor = _finInt_(d.valor), forma = _finTxt_(d.forma, 40);
  if (valor <= 0) return { ok: false, erro: 'Informe o valor do pagamento.' };
  if (_lemDia_(d.data) === null || d.data > agora.data) return { ok: false, erro: 'Informe a data do pagamento (não pode ser futura).' };
  if (!forma) return { ok: false, erro: 'Escolha a forma de pagamento.' };
  var conf = _finConferirAlocacao_(_finEstado_(c, agora), sig, d.sessoes, valor);
  if (conf.erro) return { ok: false, erro: conf.erro };
  _finGravar_(alvo.controle, ABA_FIN_PAGAMENTOS, p.__linha, { situacao: 'confirmado', data: d.data, valor: String(valor), forma: forma, quem: _finTxt_(d.quem, 100) || c.pacs[sig].nome, obs: _finTxt_(d.obs, 200), decidido_em: agora.carimbo });
  _finAlocar_(alvo.controle, p.id, sig, conf.itens, agora);
  return _finResposta_(alvo, { ok: true, sobra: valor - conf.soma }, periodo, agora);
}

/**
 * Monta as cobrancas dos pacientes escolhidos, para revisar: uma por paciente e por mes das sessoes, na situacao
 * "a enviar". So roda quando o profissional pede; nada e enviado aqui.
 */
function profGerarCobrancas(s, siglas, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), agora = _lemAgora_(), e = _finEstado_(c, agora), quer = {}, feitas = 0;
  (Array.isArray(siglas) ? siglas : []).forEach(function (x) { quer[_siglaChave_(x)] = true; });
  _finPropostas_(c, e, agora.data).forEach(function (pr) {
    var sig = _siglaChave_(pr.sigla);
    if (!quer[sig]) return;
    var cad = _finCad_(c, sig), para = _finPagadores_(c, sig, false)[0], lista = pr.sessoes.map(function (id) { return e.porId[id]; });
    var texto = _finTextoCobranca_(c.config.texto_cobranca, { nome: String(para.nome).trim().split(/\s+/)[0], saudacao: _finSaudacao_(agora.hora), mes: _finMesNome_(pr.mes),
      sessoes: lista.map(function (x) { return { data: x.data, valor: x.valor, pago: x.pago }; }), total: pr.total, dados: c.config.dados_receber });
    _finGravar_(alvo.controle, ABA_FIN_COBRANCAS, 0, { id: Utilities.getUuid(), sigla: sig, para: para.nome, canal: cad.canal, mes: pr.mes, sessoes: pr.sessoes.join(','), total: String(pr.total), texto: texto,
      vence_em: _lemIso_(_lemDia_(agora.data) + c.config.prazo_dias), criada_em: agora.carimbo });
    feitas++;
  });
  if (!feitas) return { ok: false, erro: 'Nenhuma sessão a cobrar para os pacientes escolhidos.' };
  return _finResposta_(alvo, { ok: true, geradas: feitas }, periodo, agora);
}

/** E-mail de cobranca no layout do sistema: o texto que o profissional revisou, linha a linha; sem botao (quem paga pode nao ter acesso). */
function montarEmailCobranca(texto, mes, assinatura) {
  var linhas = String(texto || '').replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/^\*(.*)\*$/, '$1'); });
  return { assunto: 'Demonstrativo de ' + mes, texto: linhas.concat(['']).concat(assinatura || []).join('\n'),
    html: _layoutEmail_({ previa: 'Demonstrativo de ' + mes, titulo: 'Demonstrativo do mês', ola: linhas[0] || '', paragrafo: '', linhas: linhas.slice(1), semBotao: true, link: SITE_URL, aviso: '', assinatura: assinatura || [] }) };
}

/**
 * Envia uma cobranca revisada. `dados`: { canal: 'email' | 'marcar', sessoes: [ids], vence_em, texto }.
 * 'email' manda o e-mail a quem paga; 'marcar' so registra que ela saiu por fora (WhatsApp). Sessao desmarcada
 * fica fora DESTA cobranca e continua em aberto. E a unica porta de saida de cobranca: nao ha gatilho.
 */
function profEnviarCobranca(s, id, dados, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), cb = c.cobrancas.filter(function (x) { return x.id === String(id || ''); })[0], d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_();
  if (!cb) return { ok: false, erro: 'Cobrança não encontrada.' };
  var sig = _finDoPaciente_(c, cb.sigla), e = _finEstado_(c, agora);
  if (!sig) return { ok: false, erro: 'Cobrança não encontrada.' };
  var atuais = String(cb.sessoes).split(','), ids = (Array.isArray(d.sessoes) ? d.sessoes : atuais).filter(function (x, i, l) { return atuais.indexOf(x) !== -1 && l.indexOf(x) === i && e.porId[x] && e.porId[x].cobravel; });
  var texto = String(d.texto === undefined || d.texto === null ? cb.texto : d.texto).replace(/\r/g, '').trim().slice(0, 3000), vence = _lemDia_(d.vence_em) !== null ? d.vence_em : cb.vence_em;
  if (!ids.length) return { ok: false, erro: 'Marque pelo menos uma sessão.' };
  if (!texto) return { ok: false, erro: 'A mensagem está vazia.' };
  var total = 0; ids.forEach(function (x) { total += e.porId[x].valor - e.porId[x].pago; });
  var campos = { sessoes: ids.join(','), total: String(total), texto: texto, vence_em: vence };
  if (d.canal === 'email') {
    var para = _finPagadores_(c, sig, false).filter(function (x) { return x.email; })[0];
    if (!para) return { ok: false, erro: 'Quem paga não tem e-mail no cadastro. Use o WhatsApp ou complete o cadastro.' };
    if (!_emailPermitido_(alvo.profissionalId)) return { ok: false, codigo: 'sem_conexao', erro: MSG_EMAIL_CONECTE }; // 14.10
    if (!_reservarEmail_('cobrancas', 1)) return { ok: false, erro: 'O limite de e-mails de cobrança de hoje foi atingido. Tente amanhã ou use o WhatsApp.' };
    if (!_enviarEmail_(para.email, montarEmailCobranca(texto, _finMesNome_(cb.mes), _assinaturaDoProfissional_(alvo.profissionalId)), alvo.profissionalId)) return { ok: false, erro: 'O e-mail não pôde ser enviado agora. Tente de novo.' };
    campos.enviada_em = agora.carimbo; campos.enviada_por = 'email';
  } else if (d.canal === 'marcar') { campos.enviada_em = agora.carimbo; campos.enviada_por = 'whatsapp'; }
  _finGravar_(alvo.controle, ABA_FIN_COBRANCAS, cb.__linha, campos);
  return _finResposta_(alvo, { ok: true }, periodo, agora);
}

/** Descarta uma cobranca que ainda nao foi enviada (as sessoes continuam em aberto e voltam a ser propostas). */
function profDescartarCobranca(s, id, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), cb = c.cobrancas.filter(function (x) { return x.id === String(id || ''); })[0];
  if (cb && cb.enviada_em) return { ok: false, erro: 'Esta cobrança já foi enviada e fica no histórico.' };
  if (cb) _finAba_(alvo.controle, ABA_FIN_COBRANCAS, true).deleteRow(cb.__linha);
  return _finResposta_(alvo, { ok: true }, periodo, _lemAgora_());
}

/**
 * "Nao cobrar esta sessao": a sessao deixa de ser cobrada tambem na Agenda (`cobrada = Nao`). E um gesto proprio:
 * desmarcar uma sessao na cobranca NAO passa por aqui. Sessao com pagamento nao pode ser isentada.
 */
function profNaoCobrarSessao(s, sessoes, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), agora = _lemAgora_(), e = _finEstado_(c, agora), ids = Array.isArray(sessoes) ? sessoes : [], linhas = [];
  for (var i = 0; i < ids.length; i++) {
    var x = c.sessoes.filter(function (l) { return l.id === String(ids[i]); })[0], v = x && e.porId[x.id];
    if (!x || !v || !v.cobravel) return { ok: false, erro: 'Sessão não encontrada entre as que estão a receber.' };
    if (v.pago > 0) return { ok: false, erro: 'Esta sessão já tem pagamento. Desfaça o pagamento antes de deixar de cobrar.' };
    linhas.push(x);
  }
  if (!linhas.length) return { ok: false, erro: 'Escolha a sessão que não deve ser cobrada.' };
  linhas.forEach(function (x) { _ageGravar_(c.abaS, COLUNAS_SESSOES, x.__linha, { cobrada: 'Nao', atualizado_em: agora.carimbo }); });
  var fora = {}; linhas.forEach(function (x) { fora[x.id] = true; });
  c.cobrancas.forEach(function (cb) { // a sessao sai das cobrancas ainda nao enviadas; cobranca que ficar vazia e descartada
    if (cb.enviada_em) return;
    var resto = String(cb.sessoes).split(',').filter(function (id) { return !fora[id]; });
    if (resto.length !== String(cb.sessoes).split(',').length) _finGravar_(alvo.controle, ABA_FIN_COBRANCAS, cb.__linha, { sessoes: resto.join(',') });
  });
  var abaC = _finAba_(alvo.controle, ABA_FIN_COBRANCAS, false);
  _lembretesLer_(abaC).reverse().forEach(function (cb) { if (!cb.enviada_em && !cb.sessoes) abaC.deleteRow(cb.__linha); });
  return _finResposta_(alvo, { ok: true }, periodo, agora);
}

// ---------- arquivos (comprovantes) ----------

/** Guarda o arquivo na pasta "Comprovantes" do profissional. Devolve { id, nome, tipo } ou { erro }. */
function _finGuardarArquivo_(profissionalId, arquivo, prefixo) {
  var a = arquivo && typeof arquivo === 'object' ? arquivo : null;
  if (!a || !a.base64) return { erro: 'Escolha a foto ou o PDF do comprovante.' };
  var tipo = String(a.tipo || ''), b64 = String(a.base64);
  if (FIN_ARQUIVO_TIPOS.indexOf(tipo) === -1) return { erro: 'O comprovante precisa ser uma foto (JPG ou PNG) ou um PDF.' };
  if (b64.length > FIN_ARQUIVO_MAX_B64) return { erro: 'O arquivo passa de 5 MB.' };
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) return { erro: 'Não foi possível ler o arquivo.' };
  var prof = buscarProfissional(profissionalId);
  if (!prof || !prof.pasta_drive_id) return { erro: 'Pasta do profissional não encontrada.' };
  try {
    var pasta = DriveApp.getFolderById(prof.pasta_drive_id), it = pasta.getFoldersByName(FIN_PASTA_COMPROVANTES);
    var destino = it.hasNext() ? it.next() : pasta.createFolder(FIN_PASTA_COMPROVANTES);
    var nome = prefixo + '_' + _finTxt_(a.nome, 60).replace(/[^A-Za-z0-9._-]/g, '_');
    var arq = DriveApp.createFile(Utilities.newBlob(Utilities.base64Decode(b64), tipo, nome));
    arq.moveTo(destino);
    return { id: arq.getId(), nome: nome, tipo: tipo };
  } catch (erroArquivo) {
    console.error('_finGuardarArquivo_: ' + String(erroArquivo && erroArquivo.message || erroArquivo).slice(0, 200));
    return { erro: 'Não foi possível guardar o arquivo agora. Tente de novo.' };
  }
}
/** Entrega um comprovante so a quem pode ve-lo: o profissional dono ou o paciente que o enviou. */
function lerArquivoFinanceiro(s, id) {
  var alvo = s && s.tipo === 'paciente' ? _agePaciente_(s.sigla) : _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), alvoId = String(id || '');
  var l = c.pagamentos.filter(function (x) { return x.id === alvoId && x.arquivo_id; })[0] || c.recibos.filter(function (x) { return x.id === alvoId && x.arquivo_id; })[0] || (s.tipo === 'paciente' ? null : c.despesas.filter(function (x) { return x.id === alvoId && x.arquivo_id; })[0]);
  if (!l || (s.tipo === 'paciente' && _siglaChave_(l.sigla) !== _siglaChave_(s.sigla))) return { ok: false, erro: 'Arquivo não encontrado.' };
  try {
    return { ok: true, arquivo: { nome: l.arquivo_nome, tipo: l.arquivo_tipo, base64: Utilities.base64Encode(DriveApp.getFileById(l.arquivo_id).getBlob().getBytes()) } };
  } catch (erroLeitura) { return { ok: false, erro: 'Não foi possível abrir o arquivo agora.' }; }
}

// ---------- despesas e contas a pagar ----------

/**
 * Lanca ou paga uma despesa. `dados`: { id, nome, categoria, valor (centavos), data, situacao: 'paga' | 'a_pagar',
 * repete: '' | 'fixo' | 'variavel', obs, arquivo }. `id` no formato `fixa:<id>:<AAAA-MM>` e a conta do mes de uma
 * despesa fixa (nasce na leitura): pagar grava o lancamento com a data e o valor reais. `repete` cria a despesa fixa.
 */
function profSalvarDespesa(s, dados, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_(), id = String(d.id || '').trim();
  var valor = _finInt_(d.valor), nome = _finTxt_(d.nome, 80), categoria = _finTxt_(d.categoria, 40), situacao = d.situacao === 'paga' ? 'paga' : 'a_pagar';
  if (_lemDia_(d.data) === null) return { ok: false, erro: 'Informe a data.' };
  if (situacao === 'paga' && d.data > agora.data) return { ok: false, erro: 'A data do pagamento não pode ser futura.' };
  if (valor < 0 || (situacao === 'paga' && valor === 0)) return { ok: false, erro: 'Informe o valor.' };
  var conta = d.conta === undefined ? null : String(d.conta === null ? '' : d.conta).trim().toUpperCase(), historico = d.historico === undefined ? null : _finLoteHistorico_(d.historico).slice(0, 255); // 20.1: livro caixa
  if (conta && !/^P1[01]\.\d{2}\.\d{5}$/.test(conta)) return { ok: false, erro: 'A conta do livro caixa tem o formato P10.01.00002.' };
  if (historico && historico.indexOf(';') !== -1) return { ok: false, erro: 'O histórico não pode ter ponto e vírgula.' };
  var arq = { id: '', nome: '', tipo: '' };
  if (d.arquivo && d.arquivo.base64) { arq = _finGuardarArquivo_(alvo.profissionalId, d.arquivo, 'despesa_' + agora.data); if (arq.erro) return { ok: false, erro: arq.erro }; }
  var comArq = function (o) { if (arq.id) { o.arquivo_id = arq.id; o.arquivo_nome = arq.nome; o.arquivo_tipo = arq.tipo; } return o; };
  var m = /^fixa:([A-Za-z0-9-]{8,64}):(\d{4}-\d{2})$/.exec(id);
  if (m) { // a conta do mes de uma despesa fixa
    var f = c.fixas.filter(function (x) { return x.id === m[1]; })[0];
    if (!f) return { ok: false, erro: 'Despesa não encontrada.' };
    if (c.despesas.some(function (x) { return x.fixa_id === f.id && x.competencia === m[2]; })) return _finResposta_(alvo, { ok: true, duplicado: true }, periodo, agora);
    var ultimoDia = Number(_finFimDoMes_(m[2]).slice(8));
    _finGravar_(alvo.controle, ABA_FIN_DESPESAS, 0, comArq({ id: Utilities.getUuid(), fixa_id: f.id, competencia: m[2], nome: f.nome, categoria: f.categoria, valor: String(valor),
      vence: m[2] + '-' + ('0' + Math.min(ultimoDia, Math.max(1, parseInt(f.dia, 10) || 1))).slice(-2), paga_em: situacao === 'paga' ? d.data : '', situacao: situacao, obs: _finTxt_(d.obs, 200), criado_em: agora.carimbo, conta: conta !== null ? conta : (f.conta || ''), historico: historico !== null ? historico : (f.historico || '') }));
    return _finResposta_(alvo, { ok: true }, periodo, agora);
  }
  if (!_ageIdValido_(id)) return { ok: false, erro: 'Identificador inválido.' };
  var atual = c.despesas.filter(function (x) { return x.id === id; })[0];
  if (atual) { // pagar (ou corrigir) uma despesa que ja existe
    var mud = { valor: String(valor), paga_em: situacao === 'paga' ? d.data : '', situacao: situacao, obs: _finTxt_(d.obs, 200) || atual.obs };
    if (conta !== null) mud.conta = conta;
    if (historico !== null) mud.historico = historico;
    _finGravar_(alvo.controle, ABA_FIN_DESPESAS, atual.__linha, comArq(mud));
    return _finResposta_(alvo, { ok: true }, periodo, agora);
  }
  if (!nome) return { ok: false, erro: 'Informe o nome da despesa.' };
  if (!categoria) return { ok: false, erro: 'Escolha a categoria.' };
  var fixaId = '';
  if (d.repete === 'fixo' || d.repete === 'variavel') {
    fixaId = Utilities.getUuid();
    _finGravar_(alvo.controle, ABA_FIN_FIXAS, 0, { id: fixaId, nome: nome, categoria: categoria, tipo: d.repete, valor: String(valor), dia: String(Number(d.data.slice(8))), desde: d.data.slice(0, 7), criado_em: agora.carimbo, conta: conta || '', historico: historico || '' });
  }
  _finGravar_(alvo.controle, ABA_FIN_DESPESAS, 0, comArq({ id: id, fixa_id: fixaId, competencia: d.data.slice(0, 7), nome: nome, categoria: categoria, valor: String(valor), vence: d.data,
    paga_em: situacao === 'paga' ? d.data : '', situacao: situacao, obs: _finTxt_(d.obs, 200), criado_em: agora.carimbo, conta: conta || '', historico: historico || '' }));
  return _finResposta_(alvo, { ok: true }, periodo, agora);
}

/** A despesa fixa para de gerar a conta dos proximos meses (o que ja foi lancado fica). `id` = o da conta ou o da linha paga. */
function profEncerrarDespesaFixa(s, id, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), agora = _lemAgora_(), m = /^fixa:([A-Za-z0-9-]{8,64}):/.exec(String(id || '')), linha = c.despesas.filter(function (x) { return x.id === String(id || ''); })[0];
  var f = c.fixas.filter(function (x) { return x.id === (m ? m[1] : (linha ? linha.fixa_id : '')); })[0];
  if (!f) return { ok: false, erro: 'Despesa não encontrada.' };
  var mesConta = /^fixa:[A-Za-z0-9-]+:(\d{4}-\d{2})$/.exec(String(id || ''));
  if (!f.encerrada_em) _finGravar_(alvo.controle, ABA_FIN_FIXAS, f.__linha, { encerrada_em: mesConta ? _finMesMais_(mesConta[1], -1) : linha.competencia });
  return _finResposta_(alvo, { ok: true }, periodo, agora);
}

// ---------- lado do paciente (so o proprio financeiro, pela sigla do cracha) ----------

function _finMeu_(c, alvo, agora) {
  var sig = _siglaChave_(alvo.sigla), e = _finEstado_(c, agora), mes = agora.data.slice(0, 7), cad = _finCad_(c, sig), m = { sessoes: [], total: 0, pago: 0, aberto_anterior: 0 };
  e.sessoes.forEach(function (s) {
    if (_siglaChave_(s.sigla) !== sig || !s.cobravel) return;
    if (s.data.slice(0, 7) === mes) { m.sessoes.push({ data: s.data, paga: s.pago >= s.valor }); m.total += s.valor; m.pago += s.pago; }
    else if (s.data.slice(0, 7) < mes) m.aberto_anterior += s.valor - s.pago;
  });
  var rot = { confirmado: 'confirmado', aguardando: 'aguardando', recusado: 'recusado' };
  return { ok: true, meu: { mes: _finMesNome_(mes), sessoes: m.sessoes, total: m.total, pago: m.pago, aberto_anterior: m.aberto_anterior, credito: Math.max(0, e.credito[sig] || 0), dados_receber: c.config.dados_receber,
    pode_recibo: cad.recibo === 'Sim', recibo_pedido: String(cad.recibo_pedido_em || '').slice(0, 7) === mes, profissional: alvo.profissional,
    recibos: c.recibos.filter(function (r) { return _siglaChave_(r.sigla) === sig && r.situacao === 'emitido'; }).sort(function (a, b) { return String(b.mes).localeCompare(String(a.mes)); }).slice(0, 12)
      .map(function (r) { return { id: r.id, mes: _finMesNome_(r.mes), do_mes: r.mes === mes, tem_arquivo: !!r.arquivo_id }; }), // 20.1: o recibo emitido fica disponivel para o paciente
    historico: c.pagamentos.filter(function (p) { return _siglaChave_(p.sigla) === sig && rot[p.situacao]; }).sort(function (a, b) { return String(b.data + ' ' + b.criado_em).localeCompare(String(a.data + ' ' + a.criado_em)) || (b.__linha - a.__linha); }).slice(0, 24)
      .map(function (p) { return { id: p.id, data: p.data, valor: parseInt(p.valor, 10) || 0, forma: p.origem === 'comprovante' && p.situacao !== 'confirmado' ? '' : p.forma, situacao: p.situacao, tem_arquivo: !!p.arquivo_id }; }) } };
}
function lerMeuFinanceiro(sigla) {
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  return _finMeu_(_finCtx_(alvo.controle), alvo, _lemAgora_());
}
/** O paciente envia o comprovante: fica AGUARDANDO a confirmacao do profissional e nao conta como pago. No maximo 3 a conferir por vez. */
function pacienteEnviarComprovante(sigla, dados) {
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_(), id = String(d.id || '').trim(), sig = _siglaChave_(alvo.sigla);
  if (!_ageIdValido_(id)) return { ok: false, erro: 'Identificador inválido.' };
  var ja = c.pagamentos.filter(function (x) { return x.id === id; })[0];
  if (ja) return _siglaChave_(ja.sigla) === sig ? _finMeu_(c, alvo, agora) : { ok: false, erro: 'Identificador inválido.' };
  var valor = _finInt_(d.valor);
  if (valor <= 0) return { ok: false, erro: 'Informe o valor pago.' };
  if (_lemDia_(d.data) === null || d.data > agora.data) return { ok: false, erro: 'Informe a data do pagamento (não pode ser futura).' };
  if (c.pagamentos.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.situacao === 'aguardando'; }).length >= 3) return { ok: false, erro: 'Você já tem comprovantes aguardando conferência. Aguarde o seu terapeuta conferir.' };
  var arq = _finGuardarArquivo_(alvo.profissionalId, d.arquivo, 'comprovante_' + sig + '_' + agora.data);
  if (arq.erro) return { ok: false, erro: arq.erro };
  _finGravar_(alvo.controle, ABA_FIN_PAGAMENTOS, 0, { id: id, sigla: sig, data: d.data, valor: String(valor), forma: '', quem: alvo.nome, origem: 'comprovante', situacao: 'aguardando', obs: '',
    arquivo_id: arq.id, arquivo_nome: arq.nome, arquivo_tipo: arq.tipo, criado_em: agora.carimbo });
  return _finMeu_(_finCtx_(alvo.controle), alvo, agora);
}
/** Pedido de recibo do mes: so para o paciente que o profissional marcou. Fica registrado e aparece no Inicio do profissional. */
function pacientePedirRecibo(sigla) {
  var alvo = _agePaciente_(sigla);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), sig = _siglaChave_(alvo.sigla), l = c.cadastros[sig], agora = _lemAgora_();
  if (!l || l.recibo !== 'Sim') return { ok: false, erro: 'O pedido de recibo não está disponível para você.' };
  if (String(l.recibo_pedido_em || '').slice(0, 7) !== agora.data.slice(0, 7)) _finGravar_(alvo.controle, ABA_FIN_CADASTRO, l.__linha, { recibo_pedido_em: agora.carimbo });
  return _finMeu_(_finCtx_(alvo.controle), alvo, agora);
}

/** Excluir o paciente: saem o cadastro financeiro, quem paga e as cobrancas dele. Pagamentos ficam (sao o caixa do profissional). */
function _finApagarDoPaciente_(controle, sigla, manterCadastro) {
  var alvo = _siglaChave_(sigla);
  // 19.6: quando ficam sessoes, pagamentos ou recibos do excluido, o modo de cobranca dele fica junto (e ele que diz o que era cobravel); quem paga e as cobrancas saem sempre
  [[ABA_FIN_CADASTRO, 'id'], [ABA_FIN_PESSOAS, 'sigla'], [ABA_FIN_COBRANCAS, 'sigla']].filter(function (par) { return !(manterCadastro && par[0] === ABA_FIN_CADASTRO); }).forEach(function (par) {
    var aba = _finAba_(controle, par[0], false);
    _lembretesLer_(aba).reverse().forEach(function (l) { if (_siglaChave_(l[par[1]]) === alvo) aba.deleteRow(l.__linha); });
  });
}
// ---------- Pacote 20.1: recibos e livro caixa (camada fiscal, opcional, ligada na configuracao do profissional) ----------
// O sistema PREPARA, MOSTRA e REGISTRA; nao fala com o site do governo. O arquivo de lote sai no formato do Carne-Leao
// Web: UTF-8 sem BOM, sem cabecalho, separador ";", linhas em CRLF (recibos com 16 campos, despesas com 4). A descricao
// do recibo e montada das datas, em uma linha, ate 255 caracteres (forma compacta quando a longa nao cabe). Codigo do
// rendimento, da ocupacao e CPF de quem emite vem da CONFIGURACAO, nunca do codigo.

/** Centavos -> "1600,00" (virgula, sem milhar): o valor nos campos do lote. */
function _finLoteValorCampo_(cent) { return (Math.round(cent) / 100).toFixed(2).replace('.', ','); }
/** Centavos -> "1.000,00": o valor dentro do texto da descricao. */
function _finLoteValorTexto_(cent) { return _finBRL_(cent).replace('R$ ', ''); }
/** 'AAAA-MM-DD' -> 'DD/MM/AAAA'. */
function _finLoteData_(iso) { var p = String(iso).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
/**
 * Descricao do recibo. `datas`: ['DD/MM/AAAA', ...] em ordem; `modalidade`: '', 'on-line' ou 'presencial'.
 * Devolve o texto ou null (mais de 26 sessoes, mais de 255 caracteres mesmo na forma compacta, ";" ou quebra de linha).
 */
function _finLoteDescricao_(datas, valorSessaoCent, modalidade) {
  var n = datas.length, v = _finLoteValorTexto_(valorSessaoCent), letras = 'abcdefghijklmnopqrstuvwxyz';
  if (!n || n > 26) return null;
  var ext = function (d) { return d.slice(0, 2) + ' de ' + FIN_MESES[Number(d.slice(3, 5)) - 1] + ' de ' + d.slice(6); };
  var itens = datas.map(function (d, i) { return letras.charAt(i) + '. ' + ext(d); }).join(', ');
  var valor, txt;
  if (n === 1) {
    valor = modalidade ? ', ofertada na modalidade ' + modalidade + ', no valor de (R$ ' + v + ')' : ' (R$ ' + v + ')';
    txt = 'Realização de 01 sessão de psicoterapia' + valor + ', datada em: ' + itens + '.';
  } else {
    valor = modalidade ? ', ofertadas na modalidade ' + modalidade + ', no valor de (R$ ' + v + ' cada)' : ' (R$ ' + v + ' cada)';
    txt = 'Realização de ' + ('0' + n).slice(-2) + ' sessões de psicoterapia' + valor + ', datadas em: ' + itens + '.';
  }
  if (txt.length > 255) { // forma compacta: os dias agrupados por mes
    var grupos = [];
    datas.forEach(function (d) {
      var chave = d.slice(3, 5) + '|' + d.slice(6);
      if (grupos.length && grupos[grupos.length - 1].chave === chave) grupos[grupos.length - 1].dias.push(d.slice(0, 2));
      else grupos.push({ chave: chave, dias: [d.slice(0, 2)] });
    });
    var partes = grupos.map(function (g) {
      var lista = g.dias.length === 1 ? g.dias[0] : g.dias.slice(0, -1).join(', ') + ' e ' + g.dias[g.dias.length - 1];
      return lista + ' de ' + FIN_MESES[Number(g.chave.slice(0, 2)) - 1] + ' de ' + g.chave.slice(3);
    });
    txt = 'Realização de ' + ('0' + n).slice(-2) + ' sessões de psicoterapia' + valor + ', datadas em: ' + partes.join(', ') + '.';
  }
  return (txt.length <= 255 && txt.indexOf(';') === -1 && !/[\r\n]/.test(txt)) ? txt : null;
}
/** Linha de recibo do lote (16 campos). `cfg`: { cod_rendimento, cod_ocupacao, cpf_emissor }. */
function _finLoteLinhaRecibo_(dataRecibo, valorTotalCent, descricao, cpf, cfg) {
  var doc = String(cpf).replace(/\D/g, '');
  return [dataRecibo, cfg.cod_rendimento, cfg.cod_ocupacao, _finLoteValorCampo_(valorTotalCent), '', descricao, 'PF', doc, doc, '', '', '', '', 'S', cfg.cpf_emissor, ''].join(';') + '\r\n';
}
/** Historico em uma linha: as quebras viram " - ". */
function _finLoteHistorico_(texto) {
  var quebras = [10, 13, 11, 12, 28, 29, 30, 133, 8232, 8233], t = String(texto === undefined || texto === null ? '' : texto), partes = [''];
  for (var i = 0; i < t.length; i++) { if (quebras.indexOf(t.charCodeAt(i)) !== -1) partes.push(''); else partes[partes.length - 1] += t.charAt(i); }
  return partes.map(function (x) { return x.trim(); }).filter(function (x) { return x; }).join(' - ');
}
/** Linha de despesa do lote (4 campos) ou null se a conta ou o historico nao servem. */
function _finLoteLinhaPagamento_(data, conta, valorCent, historico) {
  var h = _finLoteHistorico_(historico);
  if (!/^P1[01]\.\d{2}\.\d{5}$/.test(String(conta)) || h.length > 255 || h.indexOf(';') !== -1) return null;
  return [data, conta, _finLoteValorCampo_(valorCent), h].join(';') + '\r\n';
}
function _finCpfValido_(doc) { var d = _finDocumento_(doc); return !!d && d.length === 11; }
function _finFiscal_(c) {
  return { ligado: c.config.fiscal === true, cod_rendimento: c.config.cod_rendimento, cod_ocupacao: c.config.cod_ocupacao, cpf_emissor: c.config.cpf_emissor, pronto: c.config.fiscal === true && _finCpfValido_(c.config.cpf_emissor) };
}
/**
 * Em nome de quem sai o recibo do paciente. Com `abrirAnamnese`, o nome e o CPF do proprio paciente sao lidos da
 * anamnese (uma planilha aberta; so quando o recibo e salvo). Sem isso, devolve o nome do cadastro e `documento: null`.
 */
function _finTitular_(c, sigla, abrirAnamnese) {
  var sig = _siglaChave_(sigla), cad = _finCad_(c, sig), pc = c.pacs[sig] || {};
  if (cad.titular === 'outro') { var t = c.pessoas.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.papel === 'recibo'; })[0]; if (t) return { nome: t.nome, documento: t.documento }; }
  if (cad.titular === 'pagador' && cad.pagador === 'outro') { var pg = c.pessoas.filter(function (x) { return _siglaChave_(x.sigla) === sig && x.papel === 'pagador'; })[0]; if (pg) return { nome: pg.nome, documento: pg.documento }; }
  if (!abrirAnamnese) return { nome: pc.nome || sig, documento: null };
  var nome = pc.nome || sig, doc = '';
  try {
    var plan = _planilhaDoPaciente_(sig), linha = plan ? lerAbaComoObjetos(plan, ABA_ANAMNESE)[0] : null;
    if (linha) { nome = String(linha.nome_completo || '').trim() || nome; doc = String(linha.cpf || '').replace(/\D/g, ''); }
  } catch (erroAnamnese) { /* sem a anamnese o recibo fica sem CPF e nao entra no lote */ }
  return { nome: nome, documento: doc };
}
/** O recibo como a tela o recebe (o documento de quem recebe nunca vai inteiro para a lista). */
function _finReciboVisao_(r, c) {
  var datas = String(r.datas || '').split(',').filter(function (x) { return x; }), pc = c.pacs[_siglaChave_(r.sigla)] || {};
  return { id: r.id, sigla: r.sigla, nome: pc.nome || r.sigla, mes: r.mes, mes_nome: _finMesNome_(r.mes), titular: r.titular_nome, titular_doc: r.titular_documento === null ? 'anamnese' : _finDocMascara_(r.titular_documento),
    cpf_ok: r.titular_documento === null ? null : _finCpfValido_(r.titular_documento), sessoes: datas.length, datas: datas, unitario: parseInt(r.unitario, 10) || 0, modalidade: r.modalidade || '', valor: parseInt(r.valor, 10) || 0,
    data: r.data || '', situacao: r.situacao || 'a_emitir', numero: r.numero || '', descricao: r.descricao || '', lote: r.lote || '', tem_arquivo: !!r.arquivo_id, novo: !!r.novo };
}
/**
 * Recibos dos meses do periodo: os que ja foram salvos e, para cada paciente marcado "precisa de recibo" com sessao
 * cobrada no mes e sem recibo valido, a PROPOSTA (id `novo:<sigla>:<AAAA-MM>`), com as datas das sessoes e a descricao
 * ja montadas e a data do recibo EM BRANCO (ela e sempre informada pelo profissional).
 */
function _finRecibos_(c, e, per, hojeIso) {
  var lista = [], tem = {}, fimMes = hojeIso.slice(0, 7) < per.ate.slice(0, 7) ? hojeIso.slice(0, 7) : per.ate.slice(0, 7);
  c.recibos.forEach(function (r) {
    if (r.situacao !== 'cancelado') tem[_siglaChave_(r.sigla) + '|' + r.mes] = true;
    if (r.mes >= per.de.slice(0, 7) && r.mes <= per.ate.slice(0, 7)) lista.push(_finReciboVisao_(r, c));
  });
  var porChave = {};
  e.sessoes.forEach(function (s) {
    var sig = _siglaChave_(s.sigla), mes = s.data.slice(0, 7);
    if (!s.cobravel || mes < per.de.slice(0, 7) || mes > fimMes || tem[sig + '|' + mes] || _finCad_(c, sig).recibo !== 'Sim' || !c.pacs[sig]) return;
    (porChave[sig + '|' + mes] = porChave[sig + '|' + mes] || []).push(s);
  });
  Object.keys(porChave).sort().forEach(function (k) {
    var ss = porChave[k], sig = k.split('|')[0], mes = k.split('|')[1], conta = {}, unit = 0;
    ss.forEach(function (s) { conta[s.valor] = (conta[s.valor] || 0) + 1; if (!unit || conta[s.valor] > conta[unit]) unit = s.valor; });
    var datas = ss.map(function (s) { return _finLoteData_(s.data); }), t = _finTitular_(c, sig, false);
    lista.push(_finReciboVisao_({ id: 'novo:' + sig + ':' + mes, sigla: sig, mes: mes, data: '', datas: datas.join(','), unitario: String(unit), modalidade: '', valor: String(unit * datas.length),
      descricao: _finLoteDescricao_(datas, unit, '') || '', titular_nome: t.nome, titular_documento: t.documento, situacao: 'a_emitir', numero: '', novo: true }, c));
  });
  return lista.sort(function (a, b) { return (a.mes + a.nome).localeCompare(b.mes + b.nome, 'pt-BR'); });
}
/**
 * A previa LITERAL dos lotes do periodo: as linhas que iriam para o arquivo e o que ficou de fora, com o motivo.
 * Recibo entra quando esta salvo, "a emitir", com a data informada e CPF valido de quem recebe. Despesa entra quando
 * esta paga no periodo, tem a conta do plano de contas e o historico, e ainda nao saiu em lote.
 */
function _finLote_(c, e, per, hojeIso) {
  var f = _finFiscal_(c), lote = { pronto: f.pronto, recibos: { linhas: [], itens: [], fora: [] }, despesas: { linhas: [], itens: [], fora: 0, em_lote: 0 } };
  _finRecibos_(c, e, per, hojeIso).forEach(function (r) {
    if (r.situacao !== 'a_emitir') return;
    var bruto = c.recibos.filter(function (x) { return x.id === r.id; })[0];
    var motivo = r.novo ? 'abra o recibo, informe a data e salve' : (!r.data ? 'falta a data do recibo' : (!r.cpf_ok ? 'falta o CPF de quem recebe o recibo' : (!r.descricao ? 'a descrição não cabe em 255 caracteres' : '')));
    if (motivo || !bruto) { lote.recibos.fora.push({ nome: r.nome, motivo: motivo }); return; }
    lote.recibos.itens.push({ id: r.id, data: r.data, titular: r.titular, valor: r.valor, descricao: r.descricao });
    lote.recibos.linhas.push(_finLoteLinhaRecibo_(_finLoteData_(r.data), r.valor, r.descricao, bruto.titular_documento, f));
  });
  c.despesas.forEach(function (d) {
    if (d.situacao !== 'paga' || d.paga_em < per.de || d.paga_em > per.ate) return;
    if (d.lote) { lote.despesas.em_lote++; return; }
    var linha = d.conta ? _finLoteLinhaPagamento_(_finLoteData_(d.paga_em), d.conta, parseInt(d.valor, 10) || 0, d.historico || d.nome) : null;
    if (!linha) { lote.despesas.fora++; return; }
    lote.despesas.itens.push({ id: d.id, data: d.paga_em, conta: d.conta, valor: parseInt(d.valor, 10) || 0, historico: _finLoteHistorico_(d.historico || d.nome) });
    lote.despesas.linhas.push(linha);
  });
  return lote;
}
/** Demonstrativo do periodo: rendimentos (recibos no lote ou emitidos, pela data do recibo) menos as despesas do livro caixa (pagas, com conta dedutivel P10). */
function _finDemonstrativo_(c, per) {
  var d = { rendimentos: 0, despesas: 0, a_emitir: 0 };
  c.recibos.forEach(function (r) {
    if (r.situacao === 'a_emitir' && r.mes >= per.de.slice(0, 7) && r.mes <= per.ate.slice(0, 7)) d.a_emitir++;
    if ((r.situacao === 'no_lote' || r.situacao === 'emitido') && r.data >= per.de && r.data <= per.ate) d.rendimentos += parseInt(r.valor, 10) || 0;
  });
  c.despesas.forEach(function (x) { if (x.situacao === 'paga' && x.paga_em >= per.de && x.paga_em <= per.ate && /^P10\./.test(String(x.conta))) d.despesas += parseInt(x.valor, 10) || 0; });
  d.resultado = d.rendimentos - d.despesas;
  return d;
}

/**
 * Salva um recibo. `id` = o do recibo, ou `novo:<sigla>:<AAAA-MM>` para a proposta do mes. `dados`: { data ('AAAA-MM-DD'),
 * datas (['DD/MM/AAAA']), unitario (centavos), modalidade ('' | 'on-line' | 'presencial'), numero, situacao, arquivo }.
 * A descricao e sempre montada das datas, do valor e da modalidade. Informar o numero marca "emitido"; "cancelado"
 * guarda o numero (recibo cancelado continua consumindo o numero); `situacao: 'a_emitir'` tira o recibo do lote.
 */
function profSalvarRecibo(s, id, dados, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), d = dados && typeof dados === 'object' ? dados : {}, agora = _lemAgora_(), e = _finEstado_(c, agora);
  if (!c.config.fiscal) return { ok: false, erro: 'Ligue "Recibos e livro caixa" na Configuração.' };
  var m = /^novo:([A-Za-z0-9]{1,12}):(\d{4}-\d{2})$/.exec(String(id || '')), atual, sig, mes;
  if (m) {
    sig = _finDoPaciente_(c, m[1]); mes = m[2];
    if (!sig) return { ok: false, erro: 'Este paciente nao pertence a voce' };
    if (c.recibos.some(function (r) { return _siglaChave_(r.sigla) === sig && r.mes === mes && r.situacao !== 'cancelado'; })) return _finResposta_(alvo, { ok: true, duplicado: true }, periodo, agora);
    var proposta = _finRecibos_(c, e, { de: mes + '-01', ate: _finFimDoMes_(mes) }, agora.data).filter(function (r) { return r.id === 'novo:' + sig + ':' + mes; })[0];
    if (!proposta) return { ok: false, erro: 'Não há sessão cobrada deste paciente neste mês.' };
    var tit = _finTitular_(c, sig, true);
    atual = { sigla: sig, mes: mes, data: '', datas: proposta.datas.join(','), unitario: String(proposta.unitario), modalidade: '', titular_nome: tit.nome, titular_documento: tit.documento, situacao: 'a_emitir', numero: '' };
  } else {
    atual = c.recibos.filter(function (r) { return r.id === String(id || ''); })[0];
    if (!atual || !_finDoPaciente_(c, atual.sigla)) return { ok: false, erro: 'Recibo não encontrado.' };
    sig = _siglaChave_(atual.sigla); mes = atual.mes;
  }
  var datas = Array.isArray(d.datas) ? d.datas.map(function (x) { return String(x).trim(); }).filter(function (x) { return x; }) : String(atual.datas).split(',');
  datas = datas.filter(function (x, i, l) { return l.indexOf(x) === i; }).sort(function (a, b) { return (a.slice(6) + a.slice(3, 5) + a.slice(0, 2)).localeCompare(b.slice(6) + b.slice(3, 5) + b.slice(0, 2)); });
  if (!datas.length) return { ok: false, erro: 'Informe pelo menos uma data de sessão.' };
  for (var i = 0; i < datas.length; i++) {
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(datas[i]) || _lemDia_(datas[i].slice(6) + '-' + datas[i].slice(3, 5) + '-' + datas[i].slice(0, 2)) === null) return { ok: false, erro: 'Data de sessão inválida: ' + datas[i].slice(0, 12) + '. Use dia/mês/ano.' };
    if (datas[i].slice(6) + '-' + datas[i].slice(3, 5) !== mes) return { ok: false, erro: 'Um recibo por mês de sessões: a data ' + datas[i] + ' não é de ' + _finMesNome_(mes) + '.' };
  }
  var unit = d.unitario === undefined ? (parseInt(atual.unitario, 10) || 0) : _finInt_(d.unitario);
  if (unit <= 0) return { ok: false, erro: 'Informe o valor unitário.' };
  var modalidade = d.modalidade === undefined ? (atual.modalidade || '') : (d.modalidade === 'on-line' || d.modalidade === 'presencial' ? d.modalidade : '');
  var data = d.data === undefined ? (atual.data || '') : String(d.data || '');
  if (data && _lemDia_(data) === null) return { ok: false, erro: 'Data do recibo inválida.' };
  var desc = _finLoteDescricao_(datas, unit, modalidade);
  if (!desc) return { ok: false, erro: 'A descrição não cabe em 255 caracteres ou há sessões demais (até 26).' };
  var numero = d.numero === undefined ? (atual.numero || '') : _finTxt_(d.numero, 20).replace(/[;]/g, '');
  var situacao = atual.situacao || 'a_emitir';
  if (d.situacao === 'cancelado') { if (!numero) return { ok: false, erro: 'Informe o número do recibo cancelado (ele continua valendo como número usado).' }; situacao = 'cancelado'; }
  else if (d.situacao === 'a_emitir') { situacao = 'a_emitir'; numero = ''; }
  else if (numero) { if (!data) return { ok: false, erro: 'Informe a data do recibo.' }; situacao = 'emitido'; }
  var campos = { data: data, datas: datas.join(','), unitario: String(unit), modalidade: modalidade, valor: String(unit * datas.length), descricao: desc, situacao: situacao, numero: numero, atualizado_em: agora.carimbo };
  if (situacao === 'a_emitir') campos.lote = '';
  if (d.arquivo && d.arquivo.base64) {
    var arq = _finGuardarArquivo_(alvo.profissionalId, d.arquivo, 'recibo_' + sig + '_' + mes);
    if (arq.erro) return { ok: false, erro: arq.erro };
    campos.arquivo_id = arq.id; campos.arquivo_nome = arq.nome; campos.arquivo_tipo = arq.tipo;
  }
  if (m) { campos.id = Utilities.getUuid(); campos.sigla = sig; campos.mes = mes; campos.titular_nome = atual.titular_nome; campos.titular_documento = atual.titular_documento; campos.criado_em = agora.carimbo; }
  _finGravar_(alvo.controle, ABA_FIN_RECIBOS, m ? 0 : atual.__linha, campos);
  return _finResposta_(alvo, { ok: true, id: m ? campos.id : atual.id }, periodo, agora);
}

/**
 * Gera o arquivo de lote do periodo: `qual` = 'recibos' ou 'despesas'. Com `simular: true` devolve so a previa (o portao
 * e da tela: a tabela literal aparece antes de o arquivo existir). Sem simular, marca o que entrou (recibo vira
 * "no lote"; despesa ganha o nome do lote) para nunca repetir linha, e devolve o texto do arquivo.
 */
function profGerarLote(s, qual, simular, periodo) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var c = _finCtx_(alvo.controle), agora = _lemAgora_(), e = _finEstado_(c, agora), per = _finPeriodo_(periodo, agora.data), f = _finFiscal_(c);
  if (!f.ligado) return { ok: false, erro: 'Ligue "Recibos e livro caixa" na Configuração.' };
  if (!f.pronto) return { ok: false, erro: 'Informe o seu CPF na Configuração (ele vai em cada linha do lote de recibos).' };
  var lote = _finLote_(c, e, per, agora.data), parte = qual === 'despesas' ? lote.despesas : lote.recibos;
  if (!parte.linhas.length) return { ok: false, erro: qual === 'despesas' ? 'Nenhuma despesa paga com conta do livro caixa neste período.' : 'Nenhum recibo pronto: informe a data de cada recibo e salve.' };
  if (parte.linhas.length > 1000) return { ok: false, erro: 'O lote passa de 1.000 linhas. Escolha um período menor.' };
  if (simular) return { ok: true, simulacao: parte };
  var nome = (qual === 'despesas' ? 'lote-despesas-' : 'lote-recibos-') + per.de + '-a-' + per.ate + '.csv', marca = nome + ' · ' + agora.carimbo;
  parte.itens.forEach(function (it) {
    if (qual === 'despesas') { var d = c.despesas.filter(function (x) { return x.id === it.id; })[0]; _finGravar_(alvo.controle, ABA_FIN_DESPESAS, d.__linha, { lote: marca }); }
    else { var r = c.recibos.filter(function (x) { return x.id === it.id; })[0]; _finGravar_(alvo.controle, ABA_FIN_RECIBOS, r.__linha, { situacao: 'no_lote', lote: marca, atualizado_em: agora.carimbo }); }
  });
  return _finResposta_(alvo, { ok: true, arquivo: { nome: nome, texto: parte.linhas.join(''), linhas: parte.linhas.length } }, periodo, agora);
}
// ---------- fim da Fase 20 ----------

// ============================================================
// PACOTE 20.2 — STATUS DAS SESSOES
// Bloco "Sessoes com status pendente" do Inicio do profissional e os dois e-mails que vao SO a ele:
// o de fim de dia (sobrou sessao sem status) e o da vespera (a agenda de amanha).
// Decisoes do usuario (23/11/2026): a palavra e "status"; a sessao de hoje so vira pendencia depois que a
// ULTIMA sessao do dia termina; dois e-mails; nome completo; grade com data e hora.
// Regras puras, com o "agora" por parametro. Nenhum e-mail vai a paciente por aqui.
// Remetente: enquanto o profissional nao tiver a propria conta conectada, os dois e-mails so existem para a
// conta do dono do script (_stpDisponivel_ e o unico lugar a trocar quando a conta conectada chegar).
// ============================================================

var STP_LISTA_MAX = 60;        // linhas do bloco do Inicio (as mais antigas primeiro)
var STP_EMAIL_FOLGA_MIN = 60;  // o e-mail de fim de dia sai uma hora depois do fim da ultima sessao
var STP_EMAIL_TETO_MIN = 1435; // ... e nunca depois das 23:55
var STP_HORA_PADRAO = '20:00'; // horario padrao do e-mail da vespera
var STP_DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function _stpHoraValida_(h) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h)); }
/** '09:00' -> '9h'; '10:30' -> '10h30'. */
function _stpHoraCurta_(h) {
  var t = _lemHora_(h);
  return t ? String(+t.slice(0, 2)) + 'h' + (t.slice(3) === '00' ? '' : t.slice(3)) : '';
}
/** Numero por extenso, no feminino (conta sessoes), ate vinte; acima disso, em algarismos. Pedido do usuario (23/11/2026) para o e-mail de fim de dia. */
var STP_EXTENSO = ['zero', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove', 'vinte'];
function _stpExtenso_(n, masculino) { var k = parseInt(n, 10); if (masculino && (k === 1 || k === 2)) return k === 1 ? 'um' : 'dois'; return k >= 0 && k <= 20 ? STP_EXTENSO[k] : String(k); }
function _stpMaiuscula_(t) { return String(t).charAt(0).toUpperCase() + String(t).slice(1); }
/** Fim da sessao em minutos do dia (inicio + duracao; sem duracao valida, a padrao). */
function _stpFimMin_(x, durPadrao) {
  var ini = _ageMin_(x.hora_inicio), dur = parseInt(x.duracao_min, 10);
  return ini === null ? null : ini + (dur > 0 ? dur : durPadrao);
}
/** Minuto em que a agenda do dia termina (o fim da ultima sessao nao cancelada); null se o dia nao tem sessao. */
function _stpFimDoDia_(sessoes, dataIso, durPadrao) {
  var fim = null;
  sessoes.forEach(function (x) {
    if (x.data !== dataIso || !_ageAtiva_(x)) return;
    var f = _stpFimMin_(x, durPadrao);
    if (f !== null && (fim === null || f > fim)) fim = f;
  });
  return fim;
}
/**
 * Sessoes com status pendente: nao cancelada, ainda "agendada", de um dia anterior — ou de hoje, depois que a
 * ultima sessao do dia terminou. Mais antigas primeiro.
 */
function _stpPendentes_(sessoes, agora, durPadrao) {
  var fimHoje = _stpFimDoDia_(sessoes, agora.data, durPadrao), agoraMin = _ageMin_(agora.hora);
  var hojeFechou = fimHoje !== null && agoraMin !== null && agoraMin >= fimHoje;
  return sessoes.filter(function (x) {
    if (!_ageAtiva_(x) || (x.estado !== 'agendada' && x.estado !== '') || _lemDia_(x.data) === null) return false;
    return x.data < agora.data || (x.data === agora.data && hojeFechou);
  }).sort(function (a, b) {
    if (a.data !== b.data) return a.data < b.data ? -1 : 1;
    var ha = _lemHora_(a.hora_inicio), hb = _lemHora_(b.hora_inicio);
    return ha < hb ? -1 : (ha > hb ? 1 : 0);
  });
}
/** O bloco do Inicio: o total e as primeiras linhas (id, paciente, data, hora). `c` e o contexto do financeiro, que ja leu as sessoes. */
/** 14.17 — bloco "Sessoes de hoje" do Inicio: as sessoes do dia que nao foram canceladas, em ordem de hora; a sala so na on-line ainda agendada. */
function _hojeVisao_(c, agora) {
  return (c.sessoes || []).filter(function (x) { return x.data === agora.data && x.estado !== 'cancelada'; })
    .map(function (x) {
      var p = c.pacs[_siglaChave_(x.sigla)], online = x.modalidade === 'online', agendada = x.estado === 'agendada' || x.estado === '';
      return { id: x.id, nome: p ? p.nome : x.sigla, data: x.data, hora: _lemHora_(x.hora_inicio), modalidade: online ? 'online' : 'presencial',
        estado: agendada ? 'agendada' : x.estado, confirmada: !!x.confirmada_em, meet_link: (online && agendada) ? String(x.meet_link || '') : '' };
    }).sort(function (a, b) { return a.hora < b.hora ? -1 : (a.hora > b.hora ? 1 : 0); });
}
function _stpVisao_(c, agora) {
  var todas = _stpPendentes_(c.sessoes, agora, c.cfgAgenda.duracao_slot_min);
  return { total: todas.length, itens: todas.slice(0, STP_LISTA_MAX).map(function (x) {
    var p = c.pacs[_siglaChave_(x.sigla)];
    return { id: x.id, sigla: x.sigla, nome: p ? p.nome : x.sigla, data: x.data, hora: _lemHora_(x.hora_inicio) };
  }) };
}

/**
 * Informa o status de uma ou de varias sessoes pelo bloco do Inicio. `situacao`: 'realizada' | 'falta'.
 * So vale para sessao que esta com status pendente (nunca toca sessao futura, cancelada ou ja marcada) e grava
 * o mesmo que a Agenda grava. Devolve os blocos do Inicio ja atualizados.
 */
function profMarcarStatusLote(s, ids, situacao) {
  var alvo = _ageProf_(s);
  if (!alvo.ok) return alvo;
  var estado = situacao === 'realizada' ? 'realizada' : (situacao === 'falta' ? 'falta' : '');
  var lista = (Array.isArray(ids) ? ids : []).map(function (x) { return String(x === undefined || x === null ? '' : x).trim(); }).filter(String);
  if (!estado || !lista.length || lista.length > STP_LISTA_MAX) return { ok: false, erro: 'Parametros incompletos' };
  var c = _finCtx_(alvo.controle), agora = _lemAgora_(), pend = {}, marcadas = 0;
  _stpPendentes_(c.sessoes, agora, c.cfgAgenda.duracao_slot_min).forEach(function (x) { pend[x.id] = x; });
  lista.forEach(function (id) {
    var x = pend[id];
    if (!x) return;
    _ageGravar_(c.abaS, COLUNAS_SESSOES, x.__linha, { estado: estado, cobrada: _ageCobrada_(estado, true, !!x.reposicao_de, c.cfgAgenda), atualizado_em: agora.carimbo });
    delete pend[id];
    marcadas++;
  });
  return { ok: true, marcadas: marcadas, inicio: _finInicio_(marcadas ? _finCtx_(alvo.controle) : c, agora) };
}

// ---------- os dois e-mails ao profissional ----------

/** Este profissional pode receber os e-mails do sistema sobre a agenda dele? 14.10: o dono do script ou quem conectou a conta com a permissao de envio — o e-mail sai da conta dele mesmo. */
function _stpDisponivel_(profId) { return _emailPermitido_(profId); }

/** As chaves dos dois e-mails na Config_Agenda (nascem desligadas) e a marca do ultimo envio de cada um ('AAAA-MM-DD'). */
function _stpConfig_(controle) {
  var cfg = { email_status_pendente: 'Nao', email_agenda_amanha: 'Nao', email_agenda_hora: STP_HORA_PADRAO, email_status_enviado_em: '', email_agenda_enviado_em: '' };
  var aba = controle ? controle.getSheetByName(GRADE_ABA_CONFIG) : null;
  if (!aba) return cfg;
  var v = aba.getDataRange().getDisplayValues();
  for (var i = 1; i < v.length; i++) {
    var chave = String(v[i][0] || '').trim(), valor = String(v[i][1] || '').trim();
    if (chave === 'email_status_pendente' || chave === 'email_agenda_amanha') cfg[chave] = valor.toLowerCase() === 'sim' ? 'Sim' : 'Nao';
    if (chave === 'email_agenda_hora' && _stpHoraValida_(valor)) cfg.email_agenda_hora = valor;
    if (chave === 'email_status_enviado_em' || chave === 'email_agenda_enviado_em') cfg[chave] = valor;
  }
  return cfg;
}
/**
 * O e-mail de fim de dia vence agora? So em dia com sessao, uma hora depois do fim da ultima, uma vez por dia, e so
 * se sobrou sessao DE HOJE com status pendente. Devolve null ou { hoje: [sessoes], antigas: n }.
 */
function _stpEmailPendenteVence_(sessoes, cfg, agora, durPadrao) {
  if (cfg.email_status_pendente !== 'Sim' || cfg.email_status_enviado_em === agora.data) return null;
  var fim = _stpFimDoDia_(sessoes, agora.data, durPadrao), a = _ageMin_(agora.hora);
  if (fim === null || a === null || a < Math.min(fim + STP_EMAIL_FOLGA_MIN, STP_EMAIL_TETO_MIN)) return null;
  var pend = _stpPendentes_(sessoes, agora, durPadrao), hoje = pend.filter(function (x) { return x.data === agora.data; });
  return hoje.length ? { hoje: hoje, antigas: pend.length - hoje.length } : null;
}
/** O e-mail da vespera vence agora? A partir do horario escolhido, uma vez por dia, e so se amanha tem sessao agendada. Devolve null ou { data, sessoes }. */
function _stpEmailAmanhaVence_(sessoes, cfg, agora) {
  if (cfg.email_agenda_amanha !== 'Sim' || cfg.email_agenda_enviado_em === agora.data || agora.hora < cfg.email_agenda_hora) return null;
  var amanha = _lemIso_(_lemDia_(agora.data) + 1);
  var lista = sessoes.filter(function (x) { return x.data === amanha && (x.estado === 'agendada' || x.estado === ''); }).sort(function (a, b) {
    var ha = _lemHora_(a.hora_inicio), hb = _lemHora_(b.hora_inicio);
    return ha < hb ? -1 : (ha > hb ? 1 : 0);
  });
  return lista.length ? { data: amanha, sessoes: lista } : null;
}

/**
 * E-mail ao profissional sobre a agenda dele (textos aprovados pelo usuario em 23/11/2026), no layout do sistema.
 * tipo 'pendente': p = { nome, sessoes: [{ data, hora, paciente }], antigas }.
 * tipo 'amanha':   p = { nome, data, sessoes: [{ data, hora, paciente, modalidade, confirmada }], pedidos }.
 * O assunto e o titulo nunca levam nome de paciente; o nome completo vai so na grade.
 */
function montarEmailAgendaProfissional(tipo, p) {
  var lista = p.sessoes || [], n = lista.length, t;
  if (tipo === 'pendente') {
    var antigas = parseInt(p.antigas, 10) || 0;
    t = { assunto: 'Sessões com status pendente — COGNIATIVO', titulo: 'Sessões com status pendente', botao: 'Informar o status', aviso: '',
      // texto revisto pelo usuario (23/11/2026): numeros por extenso e a frase das pendencias antigas dizendo o que sao
      paragrafo: (n === 1 ? 'Uma sessão de hoje ainda está sem status.' : _stpMaiuscula_(_stpExtenso_(n)) + ' sessões de hoje ainda estão sem status.') +
        (antigas ? (n === 1 ? ' Além dessa, ' : ' Além dessas, ') + (antigas === 1 ? 'uma sessão de dias anteriores também está sem status.' : _stpExtenso_(antigas) + ' sessões de dias anteriores também estão sem status.') : ''),
      tabela: { cab: ['Data', 'Hora', 'Paciente'], linhas: lista.map(function (x) { return [_ageDiaMes_(x.data), _stpHoraCurta_(x.hora), String(x.paciente || '')]; }) } };
  } else {
    var conf = lista.filter(function (x) { return x.confirmada; }).length, falta = n - conf, dia = _lemDia_(p.data), pedidos = parseInt(p.pedidos, 10) || 0;
    var presenca = n === 1 ? (conf ? 'confirmada' : 'a confirmar')
      : (falta === 0 ? 'todas confirmadas' : (conf === 0 ? 'nenhuma confirmada ainda' : _stpExtenso_(conf) + (conf === 1 ? ' confirmada' : ' confirmadas') + ' e ' + _stpExtenso_(falta) + ' a confirmar')); // 20.2.2: numeros por extenso, como no e-mail de fim de dia
    t = { assunto: 'Sua agenda de amanhã — COGNIATIVO', titulo: 'Sua agenda de amanhã', botao: 'Abrir a Agenda',
      aviso: pedidos ? (pedidos === 1 ? 'Um pedido de paciente aguarda a sua resposta.' : _stpMaiuscula_(_stpExtenso_(pedidos, true)) + ' pedidos de pacientes aguardam a sua resposta.') : '',
      paragrafo: (dia === null ? '' : STP_DIAS[_lemDiaDaSemana_(dia)] + ', ') + _ageDataBR_(p.data) + ': ' + (n === 1 ? 'uma sessão, ' : _stpExtenso_(n) + ' sessões, ') + presenca + '.',
      // na grade do e-mail a modalidade vai sob o nome do paciente (cinco colunas nao cabem num telefone); no texto puro, as cinco em linha
      tabela: { cab: ['Data', 'Hora', 'Paciente', 'Presença'], linhas: lista.map(function (x) {
        return [_ageDiaMes_(x.data), _stpHoraCurta_(x.hora), [String(x.paciente || ''), _ageModNome_(x.modalidade)], x.confirmada ? 'Confirmada' : 'A confirmar'];
      }), cabTexto: ['Data', 'Hora', 'Paciente', 'Modalidade', 'Presença'] } };
  }
  var ola = p.nome ? 'Olá, ' + p.nome + '.' : 'Olá.';
  var texto = [EMAIL_DESTAQUE, '', ola, '', t.paragrafo, '', (t.tabela.cabTexto || t.tabela.cab).join(' · ')].concat(t.tabela.linhas.map(function (l) { return l.map(function (c) { return Array.isArray(c) ? c.join(' · ') : c; }).join(' · '); }))
    .concat(['', SITE_URL, '']).concat(t.aviso ? [t.aviso, ''] : []).join('\n');
  var html = _layoutEmail_({ previa: t.titulo, titulo: t.titulo, acompanhamento: '', ola: ola, paragrafo: t.paragrafo, tabela: t.tabela, botao: t.botao,
    sobBotao: EMAIL_LEMBRETE_SOB_BOTAO, link: SITE_URL, aviso: t.aviso, assinatura: [] });
  return { assunto: t.assunto, texto: texto, html: html };
}

/**
 * Os dois e-mails de UM profissional (quem chama ja conferiu a trava da conta). A marca do dia e gravada ANTES do
 * envio, dentro da trava e relendo a celula: duas rodadas do gatilho nunca mandam o mesmo e-mail duas vezes. Se o
 * envio nao sai (cota ou falha), a marca e desfeita e a rodada seguinte tenta de novo. Devolve so contagens.
 */
function _stpEnviarDe_(prof, controle, agora) {
  var r = { pendente: 0, amanha: 0, ja_enviados: 0, sem_email: 0, sem_cota: 0, falhas: 0 };
  var cfg = _stpConfig_(controle);
  if (cfg.email_status_pendente !== 'Sim' && cfg.email_agenda_amanha !== 'Sim') return r;
  var sessoes = _lembretesLer_(_ageAba_(controle, ABA_SESSOES, COLUNAS_SESSOES, false));
  if (!sessoes.length) return r;
  var devidos = [];
  var fimDeDia = _stpEmailPendenteVence_(sessoes, cfg, agora, _ageConfig_(controle).duracao_slot_min);
  if (fimDeDia) devidos.push({ tipo: 'pendente', marca: 'email_status_enviado_em', dados: fimDeDia });
  var vespera = _stpEmailAmanhaVence_(sessoes, cfg, agora);
  if (vespera) devidos.push({ tipo: 'amanha', marca: 'email_agenda_enviado_em', dados: vespera });
  if (!devidos.length) return r;
  var para = normalizarEmail(prof.email);
  if (!para) { r.sem_email += devidos.length; return r; }
  var pacs = _agePacientes_(controle), nome = String(prof.nome_completo || '').trim().split(/\s+/)[0] || '';
  var linha = function (x) {
    var p = pacs[_siglaChave_(x.sigla)];
    return { data: x.data, hora: x.hora_inicio, paciente: p ? p.nome : x.sigla, modalidade: x.modalidade, confirmada: !!x.confirmada_em };
  };
  devidos.forEach(function (d) {
    var reserva;
    try {
      reserva = _comTrava_(function () {
        if (_stpConfig_(controle)[d.marca] === agora.data) return 'ja';
        _ageConfigGravar_(controle, d.marca, agora.data);
        return 'ok';
      });
    } catch (erroTrava) { reserva = 'falha'; }
    if (reserva === 'ja') { r.ja_enviados++; return; }
    if (reserva !== 'ok') { r.falhas++; return; }
    var desfazer = function () { _comTravaSeDer_(function () { _ageConfigGravar_(controle, d.marca, ''); }); };
    if (!_reservarEmail_('sessoes')) { r.sem_cota++; desfazer(); return; }
    var email = d.tipo === 'pendente'
      ? montarEmailAgendaProfissional('pendente', { nome: nome, sessoes: d.dados.hoje.map(linha), antigas: d.dados.antigas })
      : montarEmailAgendaProfissional('amanha', { nome: nome, data: d.dados.data, sessoes: d.dados.sessoes.map(linha),
          pedidos: _agePedidosVencer_(_lembretesLer_(_ageAba_(controle, ABA_PEDIDOS_AGENDA, COLUNAS_PEDIDOS_AGENDA, false)), _lemAgora_()).filter(function (x) { return x.estado === 'pendente'; }).length });
    if (_enviarEmail_(para, email, prof.profissional_id)) r[d.tipo]++; else { r.falhas++; desfazer(); }
  });
  return r;
}

/** Rodada do gatilho (chamada no fim de enviarLembretes_): os dois e-mails de cada profissional que pode recebe-los. So contagens. */
function enviarEmailsProfissional_(quando) {
  var agora = _lemAgora_(quando);
  var r = { profissionais: 0, pendente: 0, amanha: 0, ja_enviados: 0, sem_email: 0, sem_cota: 0, falhas: 0 };
  lerAbaComoObjetos(_abrirPlanilha_(SISTEMA_VMC_ID), ABA_PROFISSIONAIS).forEach(function (prof) {
    try {
      if (!prof.profissional_id || !_estaAtivo_(prof.ativo) || !_stpDisponivel_(prof.profissional_id)) return;
      var controle = abrirControleDoProfissional(prof.profissional_id);
      if (!controle) return;
      r.profissionais++;
      var parte = _stpEnviarDe_(prof, controle, agora);
      for (var k in parte) r[k] += parte[k];
    } catch (e) {
      r.falhas++;
      console.error('agenda (e-mails ao profissional): ' + String(e && e.message || e).slice(0, 160));
    }
  });
  return r;
}

// ------------------------------------------------------------
// Auxiliares do ping (Pacote E3, decisao 4)
// ------------------------------------------------------------

/**
 * URL da implantacao que esta atendendo a chamada. Prova necessaria para
 * o candidato E2-lite (staging por implantacao). Nunca derruba o ping.
 */
function _e3UrlDoServico_() {
  try {
    return ScriptApp.getService().getUrl() || '';
  } catch (e) {
    return '';
  }
}

/**
 * Hora do servidor no fuso do consultorio.
 */
function _e3HoraServidor_() {
  return Utilities.formatDate(new Date(), 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
}

// 16.11: logo do e-mail (docs/design/marca/logo-email.png, 480 x 112, fundo branco), em base64 para ir
// embutido no e-mail (cid:logo) sem depender do site. Trocou o PNG -> regenerar esta linha.
var EMAIL_LOGO_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAeAAAABwCAIAAABJpzQ1AAAQAElEQVR4nOydBVgUWxvHR0AFRRQRQVLSxELF1ovdit3dde266rWwu9trgYGJ3agodiCKgoCA0g2Cgd+fHe/c4czsMouIC9/5PfvwLGfPzM6eOfM/73nfExrfv39nKBQKhaJ6qDEUCoVCUUmoQFMoFIqKQgWaQqFQVBQq0BQKhaKiUIGmUCgUFYUKNIVCoagoVKApFApFRaECTaFQKCoKFWgKhUJRUahAUygUiopCBZpCoVBUFCrQFAqFoqJQgaZQKBQVhQo0hUKhqChUoCkUCkVFoQJNoVAoKgoVaAqFQlFRqEBTKBSKikIFmkKhUFQUKtAUCoWiomgwv4yYmOSkxNTk5LSv39KLFi1saanPUCgUCkUyOSzQTx4HPXoU9PBBQGhorPBTaLSFhX75imUaNrSFZDOUfIrHTc+XL1+ZlzVr06Y5k6fw8fG9feuurm6JZs2b4C9DofxWCnz//p3JCc66Pzt08F5CwieJ+e3tyzb5ozxeDCV/MWvmggP7j7DvGzWut2Pnei0tTSYv4Hbs9MQ/Z7HvTc2MXV134y9Dofw+ckCgb99+u3f3rfDwBEZ5zM31/pzU0tq6NEPJF2zdssd58Sp+SrfunVatXsSoPA/uP+7i1J+fYm1jee36aYZC+X38VJDw8+evy5aeW7bkbPbUGQQFRU+e6LJ71y2ciqHkfY4cOUGknDju/vVrHri5J064Eyl+b99BtRkK5feRfR90aEjswoWn8Zf5OdLTv584/uj5s+DFS7pQx3ReR60A2eRDnTU0fmEsmsDV5fhxt0xm74iRg5o2a5zlgQUKFBAm5pQDkELJHtm0oKHLE/90+Xl15vD3j5g90y05OY2h5GXatCWjgm3btWRykeDgkHv3HvJf4RGRUg5s3boZkWJsXKa2gz1Dofw+siPQsbHJs2e5ffr0mclRWI3O8dNScpNJk8fUrVuL+9fKquy8v6czeYEGDeuOGj2E+7d4cZ2165cwFMpvRem+JwR0zuzj0dFJzC8AGn3Y9f7AQQ0YSp7l8NE9N2/e8Xn52tKybMtWTZm8w8xZE9u3b+npeV9Xt4SjYyO9UiUZCuW3orRA79rpgcheltkMDYtbWOhbWJaytCqtpVUwLjYlKirploevn1+E4gPdzzylAp3Xady4Pl7M70DEa6yMH7myXUW8GApFNVBOoCHNFy94K85TrnyZCX82NzUVsT6cutg/fx7scsjL+0WIvMPT0r4mJqYWK5Y3Rs5SKBTKr0M5gd665bqCTzW1CvbrV69Dx+oK8lSpYorXfa93a1ZfTEoSCQnq6WlTdaZQKBRGqSCh1z1/BZavvn6xLVv6K1ZnjtoOloucu2hqFhR+1L5DNYZCoVAoSlnQ7meeyfuoaNHCCxZ1LqVfjJGMlVXpZcu7LVx4JioykUusWs20S9eazK8nLS3twvmrDx8+CX4fGvQ+ODTkg46OjnlZU1NT4/Llbbv36FSypC6jPElJye5nLj59+iI4OCQoMPj9+xBjEyNzc1MzM2M7u0rtO7QqUaI4ky2iIqOPHj31ysc3MPD927f+SCldWh8n79q1g1OX9ly2jx/DkYF/oLFxGTMzE+JsuMJPn1K5f3V0ilWq9GPOfWJikrv7xfNnL+PiIyIi09PTyxgZItzn4GDfqnUz4akIcIi/fyA/xcTYSMqE6RMn3B/cfxwa8jE4JBS3Q11DQ7+UnqFhabsqlapXt2vWvEnhwnLHyOPAr9++se8/hH4kPg0ICLp79wGRaGCgjx/FT0GBoFj4KfxiAcKT8MerZElCQuLLl6/5KYUKFrSvmYU5cuPG7Vsed3FPg9+H4I5oamqiOqE8cfHt2re0tbVmKPkaqVO94Rru6rRR3qcTJ7V0bFpBmB4f/yUx4UuBAkzx4oW0i4k0BnA3X7n88smT9zo6WtWrmzVt9svjMz4+vrt27j939lJycoqCbD16dh45crCVtQUjjSdPnu/dfejcucuQfgXZWrduNmBgr3r1HRjJ+Pq+Xbd2K3RfXgY9Pd3FS+ayyxLhp83/exn/01Gjh8ycNZE4pEmjdu/eBXL/VqlSyf3cYby5cvnGuLHTFJTM0GH9p04br2BtjUOHjs2Y9jc/Zdz44TiEkc+hg0c3btwZEhyqIA+aGeelc//4o6HopxUr1ElKVG5YUe8+3ZYum8dP8fcL+KNJe36Kg0PNo257uX+dOvd7+OAJP8P6jcs6dWrLSGPVyo24j/wUNNibNq8UzRwZGbV710G3Y6fCwhQF1RHP7NnTqf+AngwlnyLVglbg3DA1K/mHI6nO4WGp3i/ioiL/UytDQ027qiVK6mWyg+Bu7uxkjxeTK+zcsW/B/OVSch52PYHX9BkTxowdlmXm9eu2rVyxgZHA+fNX8Bo0uM/8BTOl5D918hwUU3Ge6OjYkcMnDhzUe8HCWUy2iI2Lw99/9rrM+Wux4pwowHv3Hv6zb7O+finmp4mPT+jTa9jz5y+zzBka+nFAv1HjJ4yYMnUc85sYMKAXIdAuB49JF2iXQ27CE4rmhKk+asSkmJisZ4F5v/D564WPq+vx7dvXmJjSdZ3yIVJ90O/eyZ2O1bmzPTFLNjAg6ca1cL46g7Cw1KuXw8M+Sl3uLmeB82H40AkS1Zlj2dJ10EcFRjEcAv36jJCozhx7dh/s2L63YuMIrFi+Pkt15ti759CG9dslZia6TXGx8ZDdLNWZBaLQt/dwBadmpBEdFdOlc38p6syBhvDveUt/5kuVOuQ7kylPx05tiJHRUFL4TxgJXL50PSLzhEZrG0vRaYpbNu/q0W2QFHXmwB1p0aLLtWseDCXfIVWg5c1MgTTXqWvFT0lO/vrAK0Y0c3r69wde0fjL5DpDB4+7cOEqozywYadMniPv0/59R9y8eYdRHrhEenYfnJoqV/r37DkoXXBZIOjPn0nSO2LdCTQzY0ZNYSTz6tWbtWu2yDs1I42hQ8e/eePHKMnuXQfgR8r2lyp1SAGGzNOnTzciBf4ZRgLw/BApgwb1EWbbvm3vEuc1jPLAwzOw/2hUKoaSv5Dq4pAn0IaGxYlRcX5vExVIcErKN2SwLafD5CLbtu719Lwv+lGFCraWVhYIvMDA8Xv7jggTsUCjmzZrLOzMwqB79Eg8cArntY21pYVlWUQL4dyEognzwAu8ZPHq+QtFfB1wQa5Ytl70zIgO1alby8bG0tKqLM4MD7XHTU/EBtlPhUuyiSJUJ3wj/19EIE1MjGAexsbGiZ4Bvo6RowZrahYWnFmSVkLXHj18SiTCtf2HY6OaNavhN4aFhUNu4BOHA4fIBh+3o2Mj/lfXrl0j5V+/eXBwaGjmOCHOVro06ZCxsirLZIXwp/Tt1wM3nZ9y5PDJ2X9l0bbh7ly9cpOfUqSIVmendkQ2VJJFC8Vd0gYGpW1srcqXt0lOSn7z1t/X10/U5z5+7PRLV07kldW3KVKQKtAx0cmi6SVLahMp8D4zCokIT81NgYaELV4kUu/t7avu2rORGK3heccLbhAEEonMs2YsqGlfje/mQ79S1LOBuM2evRvxRPET0WMdPuzP+16PiMwwk1u2blqvXm0ifdWKjfDJCE+OcNCixX9x/7JBs4SExJEjJt2+dZf5aXR1S8z+a3LTZk0QeGRT4uLi0T2fPWshYezjS0+eONuzlxOjPHAZrVq5iUjEb1m3YSl/lAvieDDtnRevPnjgCD8nLunM6fPdunfiUvb+s5l7j24E0fMYMWpQr15dmJzA0LA0wryIInApaMBOnzrfoWNrBUcddj1OpHTt1lFbuyiROHbMVOGxyLZpy0phdHTN6s14EYlBQcHOi1ctXDSboeQXpLo45G2VUkyHbK7TUr8xCklLTWdykS2bdwsTu3TtcOLUQeFYunr1HS5ccuMPXGOpXds+OrNbcNu2vcLT4kE9cXI/oc5MRjOme8ztn96CDjLYtHGHMPH0mQvCxFWrF/HVmUNHp9ghlx34RYxkRB2w1arZ3fBw796jM6fOAIoJKdy1W2QAz7WrN8XOnLX/qnDhwo+e3Ni5a72TUzvW3Ktbt9Y/+7cIxyAWK6a9ZOncKlUqEekSHQvSL0nOgSKJ/fr3YJS8GBeBf0MYHoT/7e0bfyLR2MTo9BkX0bErEyeN3rp9jbAHg0ivsM9BybtIFWhtbfFRqELh1tTKwiovrKnO5Bbx8QnH3c4QiTVrVV+z1lnBUWvXLWklW+VHX7/UuPHD7z+8tnff5qpVK3MZYMTB70EcBR3ZuGmFguG6S5fNa9KEXGbklsddzkHBcuniNWEHFgfybUYhc+dN0y6mzfwEOIO8XfgaNqorXI1T1G8jnRYtHdeuX+r79iGEZt2GZQpyCocJwrMEE575HTRoWLdsWTN+CrxnxNhzPtev3yLur4NDTfgriGwuB48Jjz14aDtiiYwc2rRp7rxkrjCdWA6bkqeRKtAldIuKpsfGkmNmSxtksei+QVYZcpBjR08JExc7z8nywNVrnTdsXA5Db+q08ejYEp+6HRN5BpyXzmWyYpGziAns6pJpANYZMfNZ1FXNB9o6duxQRhpCoxJuFrRbCg7pLOhVoEMtempGSSA0whLmU79BHaFDQGhvyiXbFjQjfuDAQb2JFG4PRiEHD5D2tdAGh4JDx4nEUaOHEFNphMBVAk8dkeji4sZQ8gtSBVpXt4hoenhYfGJiJqezja2OurrcSFHRohrWtrnngIZ9SqQMGNgLgcEsD4QidOzURt6nd+54ESk9enYW9sSFmJmZjJ8wgkj0vJMpgPnkMRmLr1OnpoWFOZMVHTuKXrAkeWre4g/FGXANampkbZFixubIpiTVa1QhUgiz9Oe/TnigvFN1796JCMTBDhDd1guRZ8Q5+SloR9u0bUFkuyuIYCNI++fEUYwEnJfOIwKziHVHR8UwlHyB1CBhiRLiAp2e/v2up1+Llv91/4sUUa9dp9TdOyLjptXUCtRy0MvGmKhsExLygUgRRs+zgXA+cWen9ow04OAmRgKEfsh0thjBwAnbcpJm9MJlCQeLYNS2SHELx1qUMTJkFAIHMRw+4eGZxm7D1QMPOHHqLL9LCNrR4JDQjx/CPnwICwsL//L5C5EhIID0IYgGURnRr5NW4YQHCrfvYoErCbeb73pGEPj8uSvtO7Qich45fDI9PVPEpW+/7hoapItPWEtbtW4qcTAGrI3y5W0IdxNqFF3MOn8gVaDLlZP7AJ8+9aR5i0r8+m1mXqSwpoH380wzCcsYadlVLaGrW4jJRUJCyAnERkZlmJ/mvWBesqmJ1Hlcwgvgz3KGvAod0NKXXIDL8qX3K0Z5jLISaCajV1EkPLPZmqjkBGshcOWvXLFB3FuikMTE3+ODZoGXg4gNHjxwRCjQLi6kZ1l0WrawvTc2VqKWomEmBBqKL6U/R1F9pAq0Qx2rIkUKpaSI7EcVFBR9/dprYi0OAwNNg+aGCQlfEhO+ytbiKFhUW9FaHMWKadaoYZ6za3HArklJIWOYit2dUoCAIODakgAAEABJREFUCjVUynpALIi8l9LXi4rMtOkBLEdWImNj44WHSH9cTUyMsifQ+qX0ssyjrS0IQv6E+wLXOWb0VP6SIErxe3cKh9EKlz1/5jcbKuTHDz1uega/z9SQt2zVVDjCB4SEkha0sbERIxlh9RAqPiWPosRyo8SMQT47tt/48EFkRoOOTkFjEy0jYy1RdX7nHzF+3MHdu249eRzkcdN37ZpL06Ye+fw5xx48oc+UkZmozM8hqknClkDRGdLJgYbp/y7Gpl1UxJUk7ALLI0yOZzZLCqhlXRM0CubY5txv3vj16D442+rMZNzc3BsLJIpwqBwxXvuQyOg6qasaffnyhZGM0Ff+9es3hpIvUEKgFaz1nJSUNmf28chIJXqd/v4R06cdjcp8yCufD7t25tiSAnCbCh15Qm+mshQrpl1UIKMBkrUmPj5BOFKVmwID/6ZwcKuf3ztGGj8jebnJhPEz5QUYcdesrMrWdrBHWJJ7mZubEtnU1bO5IX1OgRgyMY7e1eW/CSm4xefOXuJ/ijBvg4Z1RU8l9C/5+QUwkhFmluKwouQJlKjlVlalGzUqJ+/TiIiE0aP2nTv7jJHAfa93f81yS00VMRNu3vBlco4yZcia6i9Z7BRgJOhUSn+iEGQnUhCy5/8r7AVLPDlcOj/vFM4FLl28JvTDoFkaOWrQsxe3n3vfuX7T/ZjbP0eO7eVewjk+6uq/2YIGffpmuio0vWdO/xgieeTwCSKzgkVBf7KW+lOBzr8oZ4b0H6hoJ9DUT1+2bL4+c/rRsLB4eXmePw9GhoULTovud8VkrLWURozb+xmEgxOOH5e0WkUWpy1jQKRIXARDNCdxtmrV7YgMXvcevn8vd7lXDuHcGRkiLhmRIWXpEqZ3Co4SWXRFwmC1S5fIjdOgzqfdXWfNnixvpgy7RwEfeYNDsr1prPDA9O9ZlEmfvt0JN9qB/YfZU+3b58pPL1SoUI8eneWdRyjQHh6eEofKPXr4lBhaw4jVT0oeRTmBNjDQyXJLKm/v0GFD9owYtneJs7uri5eX1zuIMlzMx90eTZxwaPZMN2RQcHjhwho5uCdhw4Z1iJTLl64L18QQgg74tKlzEecR/bR+ffK01656CHfcEBIUFLzvH1fybA0yna1du5ZEBgTEZs9cyCgkKSl59apNYp9IGmYnxQctHK+mppb1mDbhdwnN54mTxiDsxsjnlWB1FA0NDTnXmM1RnNKH2XHAUG3WvAk/BXUAocK7nvdDM4cNnLq0UzDPs159cjEWhDRWr97ESGDe3CVECgKVxiZKxBgpqozSjrz+A+qXtch6sXbEDD3v+B08cHfRgtMQ5RXLz+/ZfcvPLyLLA9u3z8k9CXv0EFnNR8qq0Euc18Cl2LfP8OpVGy5auJJYtri72KxrSaddvFqY2Kt3pqV8EOsXPsw3b95RMF0NLJy/HF1sJi8QmXkEC6hbT9HeUZ53vIjNooCaHB+0MDIcEyO+IF+OIBoqPCRh8Q0+ZmYmDRuR7un9+w5nGVGAR0W4oHav3l0ZSn5BaYHW1Cw4f4Fy2w9Kx9KqdPeetZmcQ69USeFKY6jTgweNVbAm+vJl67iIPKI927ftbdemx+ZNO/mnFc4Hg2E4sP9oeadNS0ubMe1v4VrGCBwJI2CdxCYxzpq5YPKkv4RLSGesBTxgdB6a4CvsgMfIX98Hrc7EP0V2ilGXM4pD6NTy8XnN/DIgrMQkz6NHTp0+dZ6fUr16lUqVKyg+Tx+xhbR69xzq5fVQ3iHwaE2f/rcwvbt8Xwolz5GdUHjJkkUXLOxcpEgOTzmxtNRfsrSrllYOn3bChJHCBYyuXL7RvGln/rqRLBDQLk79N24gV5grpa/XP7MRJJyxDa5d82jq2PGs+0ViMN+9ew9btewqNKzknWfWrEmibsSjR042c+w4feq8nTv23bhxe/euA3jfvLkTHCyMMojNtpOwgH2B7Dg0hFSpSs6h2LFjn+gCxz4+vp079RWd1S2cj8diY02uLuR+5iKhmMTOVfKQ6CwZMDBTxRC20EQGUdDeC0X8w4ewbl0Gwlwg/NEISEyaOHvc2GnCQhs4qDd/MUJKXiebI1tNTUuuWNlj0cLTHz/GMzmBja3BosVdclz0ZWe2WrBoFoSMSI+MjBox7E+8qe1gX62a3evXb/DcyhvOnLFWXOb1eipWLLdg4ay5c8hV8fAsjRo5mZGtN13DvtrbN/737z+Sd9px44fXqSOyizlcHGvWOvfsMUT40XvZ7s6iZ0OorV37VqLrQ6kU/K2yWe7cvteoUdvRo4egP2FqahwXF+/r+9bzzv3tYmu6sshzmovu8zt2zFSE7yrbVUxPT3c7dlpdXf2u1+WcWti+W/dOS5eskbc5DsKewtVrRdm2fU2rFl2EU9hhLuBlZVXWwaFmalravbsPINyiZyhXzmb2X5MZSj4i+1MPzMz11q7vs2zJ2cePJW3LJg8Emjp2qtG3X91ChXJsHgRBr15dbnl4ytsYGzFDxWFDWCWie4Mi/cb12/L2gnv06Jm8/VZYqlatPHnKWHmf1qvvsHrN4imT56SnS10+e9XqxcKAvugoDuHoC26mjALE5tekZ5lHODqibbuW69dtI1QmKjJaqR0jReKTMkqW1EWbhy4LkY4UfuL+fa7DRwxkFF7nN2klX6yYdufO7eS5mLr36MRIA57o1Wudhw+dIPqpv38gXgoOR3uzY9c6BavdUvIiPzXaHwbv3ws6T53e2tCwePbOYGyiu2pNr8FDGv46dWbZvGVV9rb/GDN2mILdsrduX9OufUtGeWAqHnTZoaZw7ETXbh1379konLciBNb9lq2rhGtBMHJGO/zeURzFi+ts3LSCUYa+/boTKRrqciuM6JquBFu37iFSsjGKg2Pg4D7yPurfP2v/BkerVk1XrV7EKA9ccIdcdxELVVPyAT87HQu1ulGjclu2DRg+oomOjpb0AytWMpo+o82mzf2srX92cQyJLF+xAC+lDpk4afT0GRMUZIB6QvpnzVauXzl0WP9DLjvIdeDEcGza6MxZVxhoCvK0aOl4/uKxtrLBeUILGo+u8JDf64NmZHsm/DVH6ja1cNPDdUMkqmvInahia2stXHOZAAb7P3tdFOeRPmCvQgVb0dW0HR0bSV+khQUOE/dzh0WX7JAHumIXLh4TLgxNyQfkjN2qoaHWvkM1vJ48Dnr4MPDxo6CQEJFh9oULa5QurVOufJkOHatZWOgzuQ6M6Br2VfbuOXTy5LkkhZPuELQZOrSf4jXsOUaOGuRQx37/vsPuZy4o2KgbNG3WGCEj4b4qCoBjcd2GpXPmTnVzOxMa+iE2Ng6vggULGpTWNzYxcnJqxx/0GhhILgtnaKiicxbgYWjVutnmTbsUbxmFNhV3TTiYTE2hfC52nmNlZbFm9WZ5Qw+hg1kuga0U/Qf0FMYe+0tefINPlSqVLlxy27vnIO54SLCiSQNoGHr27iK6QTglf1AgR9ZTFyUmJjkpMTU5Oe3rt3RNzYIGBjpKmdi/mrPuF+97PX4fHBL8PjQ4OKRIES1zczMTUyM82N27d8reUP/k5JRzZy89efIccTycNiAgqEwZA3Q8Tc1MEFTs2LHNr16lt6ljR2KrkVNnDlWvTq52//Tpi0+fMk3XrFu3FpMVL71fJWRu1SAlxLIkERGRhKvUxNhIsRWJQ27fuufr6+fz8jVig7Gx8QYGGXuKt27TvGOnNuxGhYiyPnvmzT+qfHkbedMOOaDOMJPfvvXHvQgMfP/5yxe7yhUQKkRMQriVFAqE2NMdXRxhPFMBwplKUkpVMZ53vK5fvxUUiBr6ISjwPcKbsupkbGFh3qpVM7sqObn6I0UF+YUCTcl9LMyrfMscuLvrdVmpxYUpFIrq8GtDc5TcBNYioc6QZrpuDoWSd6ECnU9488ZPOEytT9/u2V6bgkKh/HZ+86K6FAXAIp745ywp20F5et4fOGCMcJV3uiwDhZKnoT5o1cWhVlN2lnNtB3snp3YtWjgKx8w9f/5y04YdwjnrjGwIwaLFWY8IplAoKgsVaBXFxcVNOD29sl1FE+MyeqX0dHWLv/R+ff/+o+TkFNHDy5WzcT/nSueVUSh5GirQqkh6enr9eq1CJW9FSKClpXnx8nE6r4xCyetQH7QqcuPG7Wyrs4WF+YlTB6k6Uyj5ACrQqoijY6MtW1cpO0sYdOna4fzFYxUrlmMoFEreh7o4VBqY0ocOHL19+55wFUo+enq6HTu17dHTqUIFW4ZCoeQXqEDnDXx8fL28Hn4I/ZgQnxifkJiQkFi8uI65uampqRF8GvXqOzAUCiXfQQWaQqFQVBTqg6ZQKBQVhQo0hUKhqCh0LQ6V5vUr/9DQ8IaNahUqVJCh5C7v/N+/execmJhcurRerdpV6C2g5D5UoFWaJYu34C+kARrNUHKRPbuO3rjuxf1bvHixynZ0hAwlt6ECrdI0cazj9ybQ1tZCqaNWr9z17OmraTNGVKpsw6gSA/pmbHP1z4GVjGrj4+MHdS5aVKt12ya6usXfvgmg6kz5LVCBVmkGDc7OcnTspt3StwPPHdjrUVdXZ1Qe7xe+TMYaVdXad2jKZOzwW5OhUH4HVKDzIexm2wXUVGslaHYL82/fvjEqT2xMxk6GVtZ0ujzlN6OcQCNmpaWlaV42YwpyVFTsS++3qZ9STc2NKla0lndIWtrnN77vQoLDCmsWNjUtY2Nblsjw9k3g9+/fbctl9OIDAoLf+QfjGdbX16teQ3y/NV/fgLCPEUmJKYZG+hUrWGsV0RTmeeXjFxQUWqSIlpW1ubExuWvq+6APKSmfzM2N2WM/f/4SH5+ory9pt8CI8OiYmDgDw1Lo+bIpHz9GlimTaQNcf7+gkJAwXKGJqWG58paamuJLyoWHRfn5BSbEJ5mYlrG2MUfBxsbGI7FkyRKlDX4sKxrwLhgFaGllRkSofF6+DfsYmZr2Gb+uQkVr7lN///dfPn9JSsyYdhgc9EHjX3O1fAUr9pci8FW4cCELS1M2PSYmvkgRTe4KUSy+r999CI0wMi5tbW1eTEebuGZUAJjA3E1MTEhiChQoVqwooxD8BPwQbsQ9TsK+0dYugt+ON9HRcZER0aVK6Zb69y58/BBRxui/na1RyCjVpKTksmVNhKWB24f87OHJyZ/83gaivukU10ZmUzOR7b6SklJwDVFRMYUKFjS3MLGy+k+IURtR/ditZiMiotlLLaCmVq5cJi9TclLKmzcBKKii+Akmhrh9xFegJFHNihTVMjP7sbllZGQMHNm4ctwC3Aj2jvi9DUIdKF5cp3JlG35p4/4GBYZqFdGytDQ1MxfZHjM1NS0jgBwSbmCoZ2llXrJkcSID7iMKnP2WjAtO/vT161dcAEPJUygxUQWPwfgx8/F4zJg1cv8/J255/LdFJrx1Awd3re1Abvx+6MCpixdu8VNQk0aN6WvLq+5jRs7FA7x85YyVy3eEhoZz6RDBUaP7cFICYizRg4MAABAASURBVKLj1q3dGxgQwj9h23Z/dO/ZlvsX9XLThv24VC4Fz8+QYd0teQ8hIm+o3LPnjElLSzt25HxgYGjd+jVGjurNSMD10Jnz5272G9AZP+Hg/lM4j7GJofPSKeynz5+93r3zKHSWf0iHjs26dGvFT4Gubdp4AK0IP7F3347q6moo2NZtGvfs3Z5NnDVjZWhI2NLl0zi1wnOLHxgeHsUdCGXv7NSiZetGeD918hI0IcLLZt2+ULEZ05bjgucv/PPokXOetx8lJibP/XscmjF8evL4pRPHL/GPQte+V58OkFH2X4jOqOFz8O+mrQuQ0+OGF/R97Pj+tWpXYRSC5mr2DBG/c9VqFSZNGYI37meuHT18rpNTiwYN7PfvOwl5QiuCb2FkSrRh3T/eL95wR0HjUJ6tWjfmUjzvPNq2xaVt+z9K6+vt2X2M/xVw4hNuIjiXUS1R5bgU1LRhw3uyrQ5qI+SbuE5czPZdzuz7T59S9+52u3c30wbeJUro9OnXkV//UTFQzSpWshk/YcChg6cfPniB0lu+aoaBQakZU5ehvVm5ZtbaVbtRMtwhAwZ1cWxaF3dk2ZKtwe8/cun9Bzo1bVaP/3VXr3iiHkLluZQa9pX6DXDiyzTn7kd1vXL5TlRkDHt+hpKnUNrFkfopbf2avd7ebxyb1atSpRzsuOvX7kEvoBp4cqpV/8/sXbt695PHPgULatSpW71K1fJ4JFCt8aQtXrjJedlUvmH75cvXjRv2p6SkopaXLq0Hkb1z+xFsSTyZq9f9t+T89m2uUOeyFia1a1eF4fDypR8k5qz7daYA071HhkbDNoHKo+La21eubl8J9uPdu08QLps/b/26jXPxFPF/yP37zy5fvI03eDLxQxhlgHF02MUdX4TORM2adj9O6PUMhcDIzFWUAx5FGFnnz944feqKuoZ6p87N2Ww4CiWARxSPE7yc+PbYmPgXL3yhGg51qmX51Zs2Zqgzuiw17CvD5nr+7BXKChKgqVW4cROHFi0aJiWn3PV8jNKr38Bev7Se8AzwBSOKCBHE4TVr2bFdAQguBBpaj6MqVrbBJeHBvn3rIWxbtMfEGbZsOohbiQ4KfibfzpWHjo42xJeRtQH4y74HhoaZeh5oWubNWQtbD22q3b93ZMWy7TAzkRMXZmpmhFuM8nQ5eAYf8TWayeg2+Z/1v44yrF6jEqxFaOLTJz43rt1DjUIrzuZB87Zn11G8adS4NuokeoGPH3m/8Q2AJi5ZPg29qDbt/sANwrEhwR9r1qqCPhAya2j86IigDi+avxGqilqN0q5U2TY6Ohblj/4Bbn1ycsofjpkU8PPnz86LN6O2oJARZtTm7YC+fOk2DXWNwUO7FSpUyOveEzwp/+xxMzQsdfLEZVwAGhVY3yjkRw+99+09DjOc67Vcv3YXKbgAtD12drboqF26dPvxo5dhH6OWLJ9KlDxsiEsXb6GHhG83N8/ORvWU34vSAv3hQzj6hjA/OSsYke61q/c8efxy5/bDq9bOhrmBxGtX76LOoXc2YeIg9D3ZnA0b1Tpy+OzZM9ehbqzpxBEWFrnIeTJrAuCxb9Wm8dzZa6AOaPybNa/PyDqVMDnxqMP6Yw/B8wPLAtZEw4Y/hqAlJCQZGRvY16wMo5VNgWm8Yd2+hw+eXzjv0bNXO/43Qp3xad9+nTgLUTo3b3jh5w8f2YtzjOCrd+04gjdjxvXjLCnYNXXrVl+0YKP76atNmjiU0M1oIU6duAx1xoHz5o/nerXNWzZwdXGHmiv+XsgTlNfCwnT6v6JZp261evXtfXze2lUpz56HkTlGZAJdU3QUB+xo6C//OsH39O9oUUaO7s11NXDlM6evQJnDbcJ3AsDAhHBAQSAQjDRw1zrzBLrzvwJNAEMYSjRrzhgINJsCCx3SjD7e1GnDWH8UHF/wJ6CBOX/2JiHQKByIJiSP/ReVDZUHPZLTJ69wAg29w9+u3Vuz0T+A/or76WuoA2z7zeZEEwiBRs8Axcv/CjQMUGfcxxkzR3ItU/MWDdjmDZZ1+fJW/BYLTQvOPGXaMDuBBfApJRVmio6sAtStV53tmeE5ggfJedkUttXEDWKfl+NuF6fPHPHjwE9puFP9BnRi7zioU6/6nNmr8WDi16Hy878F6tytR5t27R0ZSt5EiZmEnDOkR692tpldcnja4TZF7+yx7AEAF87dxF/0HDl1ZoGpCxWGVZvhvuTRrFl9fgcNzjLHZhnGSOi/fUC24wn/IGo2lw1P8oCBTtwjAWWHfHPqzMKark8fv8z8axj8BLg1lFVntgwgrJOnDuW7rW9cv4fOONoqws8DE7tlq0boIty796NTfPPmffyF64Dw8Dp1ack6cxX4nGBdMrJeNj8RxhFbquSlMt/lpQwa0o24TqeuLdEB5zuC4F1t2jyjZ/30sQ9xnt59OkhXZ0nIrgtW4dQZwzl1ZmQOsWEjesIJw480wDGCUo2LS4BXmjgNfgX/XzTtuL+4L5xHiN2AJjmzE6NdB0f8HHy7+GX9Cwof1iveTJo8hOg3oMmByOLN1aueP4789y6OHtvPTqx/1qhJbR1eBYBFwsgs9IaNa3HhDSaj/WjCyFzSXEqbtk1wpzh1BjCQW8vaKvQYiG9BZqrOeRolLGhuf2jYVsRHrB8DpoqfXxDMUpiT7COB7jYXEeJAvxuWkY+PH79HX7VaeSIbIjyMLHzE/gtHIeQDVtLC+Rvatne0sSnLRdKEwFsdHRP37WvGgAF2dBd3Ho4mf2RnBTi2DOrVq06E/tifid6D8PeyOb1fvIXFBzMHLRNc9oSlw8hcq/a17NAlV7ANN0KOenol0NuAkwS6b2Vtxn+YyUtlCoimwI9BGIZ8YN3HxyXw88MPQOSBf4DJWWRXWqt2VR1BWJIF4ggvKtcysdlwYaz3nAVmPuHFYmS1CO443H1YnYzM2IRZDVsVUogmCjWK7fApuqx/Qb8Ef9EpZIPkBCiTu55P4J37caTsLsI6kTcUvVKlTAOrceVoS2CF2GUecI02G8YKYipxsQlsD4wDjxgS2Zbgm6ySC+8U4XKh5DmUdnGgGhUVszpZwydBZhfHx/2I0S1z3irvPFGRmSqTXmZDm5FVTe6ELOMmDNi6+SCege1bXfAvtKlmbbuu3VrztRLPHrzShHnOyDy/sJv4V66nR36jdPRKkUM+8Kgwsi78STmHRMsenoT4jAuTN2IE4ssoBCI+cfKQLZsPwm2KF1KgO2gR5TkNRBHVdJQzwnQeMuuegIh5wpgVHTnz85QqJXJH4CVwdTnz9k0gk9WF6Ykdri2rRVyFRLs+YlSvfXtPwAWHF5OxeaNFy9aNhe2lEHZoh5GRgeinxrL6z1aD/36R/KFBuiXJtkRbuygEukQJ8u7gQYBAw9ZhBRo9SLdjFy5fui08Z2wMaYUoMGIoeQKlBVrxmA/WcGBtQPRPR8gfGkGIkXChAw2NjGvjDzLBCWf9NRouUQTBEL/C8wk/su+rd7PnjmE1Gt46+OzwBm5KE9MynD118YIHqnV6Zt8BOyw3e6irk8eqyVL6DejM76ELfw57nampn0XzfPn8lckKU7MyzkunoP+BAOktjwcwo9AqwLgjfPoKEB0fvX7tXogglBcShp9QSGZXQtfQqUfAjZ9TXe1XLbClJihVhA0RJISPAkIDW9iwjD5719BIwzn+7VummTiia2Ww8b3v3//LCZc94quIDd66+QDF6OsbgBduHBvqUEjW48oLZO7+KKhjwgk76rJL5QKS8k6ybasL4j0w/FHJTU2NEBxGYlpqGkyTbyo2NYny8ygt0LBDCVOUhR0wVFImu6xxCj+GhaWpwi5kdkBPFi8E9148f42wzPv3H064XerVJ2Nc2ln3a/g7Z944YlzqOffrzC+mZMkSwe8/4lniRp6Kwlp58FGgzw5HB/FpYGAII42KFa3x6j/QCc8qov/w6V+74umYeTCWdKBTUGeYe5B+/v168dwXAq2m9tuWPLxy5Q7UuXGT2oOHduenI/QHgVYrkM2ZOGgmIdN4od8AUxSuOZywatXyooNeOFiTAk4q0U/ZYEkpaaPps01oaDjuOGzqJcum8mMYCGlCoNUK0MUp8xvZuaMPHrwQSfR6hr8VZPIEQ4wNN7G9SAJ0WkXH6mYJ4bhAnAQRpIwT+gUyst4lVA/dQEKd8eSwI0Z/qdBUqZrhQ78u9nshMU/+DVHi0WIVHEFFIhs6BM+fvWaygt+Jhs0IPz7ijUxGIZARM+kj3D/Ihp/jJxCtKTorjMAqzE3YC6vtQHrMf/zYbF0YvwDhy+7StVXNWhnjuAMCsmgdceNQsd8HfQjlDV7mYEdG/+rFTz7KmgeEIogIM54pJpvlQVFpsqNZJ9wufvwQwU9xPXQGwSW4pytW+lFBG8viSMePXSCCZjBANq7fN3XyksjIGEYZYOmMHf2329EL/MQvXzKU97ts6QnWQ4fHjz9LJePaXNzZN1KqLywRXLCy1wYcHKrCLoM5f+jgaX462oa9u4+tXb3H/cw1NgWKwMi81fzF0tBibVq/P8tvOeziPmHcAv4UIUYW+mcyxrf8171lh6bwZ/0ohp1gFhyUaR9xlOSF8zcZyaDc8EJrpCBPkSIZnQbpzfOPCwv+yE/0uveUnaykbIv75cvXeXPWzpi2PDwsip+empoRe2QXMFEMO6Bzx7bD6B3y0+/eeXzzRob7vn4De+ZXUrx4RiUnnr6UlE+nTl5mMmo4taDzG0q7OKCDZmZGqOWyiSrlIbjXr92LjMh45IYM68GNVWriWOfp01ewHJcs3lKhonXNWnawVp4+eXXn9kNGNk5LX8nOIOw7LS3N06euxMUl1KtfIzExGXJw5/YjfNSw8Y9x0DAn8fSuWrETIogrCfsY6eHxALUZuoBKLMUShJJCnadMG6rs5cGiGTaix4Z1+y6e93h4/zkCd9bWZeGygE2NBsPCwpQb7WRbzqJv/04H9p3cs+sofC/4XTHRcY8eeSNE1smpxcnMc/kIqtWodO7sjZ3bD0NiKtvZ4lJRCHDH8wsh4ytsLVAyZ05dKaWvC+d7TEwcMfSQADcI1//2beCOba4NG9WC4gcFhV4471FESxOHSyk3GJW40WiiNm6ZryBbufIWTx777Nxx2KlLy3fvglHIimch1qlbHb8OzTw8s6amZeLiEvF74XWBt0E4LCdLUCVQY08HXFm8cFO3Hm3gbgoKDH3yyBs+aIQrqlWvkOUZcBQuICAgeOL4haj/lSvb4ube9njAdjUGDu5CTL3JcWxsMwYvoeldv2Zvs5YNvn39htYLVU5D9typ2uorlJ9HaYEuwBQYM67fsiXb4PTEi02EAg4e2q2GfSV+zj8nDTqw/yTieHAX8qc1d+3emp2XrBQGBqXG/zkAAupx8z5/sAG0mBtLhCckOTnF+8Wb1St3sSmQDETPYNXC5spSaKB3eKEh4Q8ylQ56ylD2bVtdoR3up69x6fCYT5k+jJ+zeYueAo+yAAADfElEQVQGaOSuX78Hzy8bjm/QsGbP3u2vysqzsJy1OxjZkIPhI3tu3+p65vRVvNhE+LL79OsIseCyoXV89+49bDo8xmxKvXo1FLhHYXGPnzAA0SeoISv3TMYANWN4fuf+tUaKQHt7ZwzUdahTVWw08X8MHNQ1OmonQnzsOtcoBMUCbVelHKIL6DahPeMSEc2DDqJqCUO1WdKlWyvcHVgJaOS4RGNjg1Fj+mrKL3YO+JQQkd698yjsAH79h+tjsGBo+S9i3IQBWzYeRIuOF5uC0pg0dci0yUupPOc/lFiLA6brhLELdHWLr90wB//CRouIiIaRZWJaRoHrDa4P1Gb2W9TUCtStW4MY+sMuTyOMraGzDFXFY1PWwoRLRHwS6pya9hmPiqWlqZW1uTB2D7MIrgaYjegCQ/hwwezqSNxXEIslccDnAKu2VevGbMhRFOFiSQTwaeAKE2XLFTGyYbP29lkP4WLZvtUFpcqfpCe6WBL615CYr1+/ofAtrc1sbMqKng3l4O8X9D1j9l0ldhqLcLEkAkQFw8OjcPG6JXTYa4DByF/xh1gsiYNdgXrWnDHEokKiwNUOuw/mc7XqFdnfJVwsiQ9CedD0qMgY3Hf8WHQdUBXRPeLuArtYEvwhwnnnSMenSOevE/TGN+ClbOoHvhG1yFgw8Ab9woT4jFmp8sZlw4hGd5B9D+ukYaOarPeGQ7hYEge7WJJwySd5C2Phu9JSPxPxdsR1UQIJ8YnaxYqikuMxwa0prFkIfTU2A7FYEiWPooxAxybAAcoJdP5j04b9972eLXSeJHyocgHIIowgbkkdJu8A9/fwobOKaRfNrxWDQvldKNNJzO89KPhhYEzlgjoTYUxG1jPYteMw1Bku6bylzkxGHyjg65evjbM1M5NCoSggO1O98yuKA1w5BSzlKROdEeaCfwbeGz093ZfebzzvPIY6o8c9fGQvJq+BfrTq72JFoeRF6I4quc2nlFQoGvyw8M5zETlGNkxl2IieWS5+T6FQ/n9QwgfNyGJEGhoawv0jKMqCEGjGti+Boeoa6vBpWNuUFS5HR6FQ/s9RTqApFAqFkmvQqUcUCoWiolCBplAoFBWFCjSFQqGoKFSgKRQKRUWhAk2hUCgqChVoCoVCUVGoQFMoFIqKQgWaQqFQVBQq0BQKhaKiUIGmUCgUFYUKNIVCoago/wMAAP//Fjs/6wAAAAZJREFUAwBDyVlOW6C7+AAAAABJRU5ErkJggg==';
