import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  real,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const RANKS = ["S", "A", "B", "C"] as const;
export type Rank = (typeof RANKS)[number];

// sugerida: veio do GLPI e espera aceite; ignorada: recusada (não volta a ser sugerida).
export const STATUS = ["a_fazer", "em_curso", "aguardando", "aguardando_usuario", "cumprida", "sugerida", "ignorada"] as const;
export type Status = (typeof STATUS)[number];

export const ORIGENS = [
  "glpi",
  "demanda",
  "email",
  "convocacao",
  "propria",
  "issue",
  "captura",
] as const;
export type Origem = (typeof ORIGENS)[number];

export const guildas = pgTable("guildas", {
  slug: text("slug").primaryKey(),
  nome: text("nome").notNull(),
  brasao: text("brasao").notNull(),
  ordem: integer("ordem").notNull().default(0),
});

export const missoes = pgTable(
  "missoes",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    titulo: text("titulo").notNull(),
    rank: text("rank").$type<Rank>().notNull().default("C"),
    status: text("status").$type<Status>().notNull().default("a_fazer"),
    origem: text("origem").$type<Origem>().notNull().default("propria"),
    vinculo: text("vinculo"),
    solicitante: text("solicitante"),
    area: text("area"),
    canal: text("canal"),
    /** De onde a missão veio, em texto livre: quem pediu, por onde, quando. */
    procedencia: text("procedencia"),
    prazo: date("prazo"),
    notas: text("notas"),
    triagem: boolean("triagem").notNull().default(false),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadaEm: timestamp("atualizada_em", { withTimezone: true }).notNull().defaultNow(),
    cumpridaEm: timestamp("cumprida_em", { withTimezone: true }),
    /** Último status do chamado no GLPI visto pela sincronia (só missões de chamado já aceitas); null = ainda não visto. */
    glpiStatus: integer("glpi_status"),
  },
  (t) => [index("missoes_guilda_status_idx").on(t.guilda, t.status)],
);

export const resumos = pgTable("resumos", {
  missaoId: integer("missao_id")
    .primaryKey()
    .references(() => missoes.id, { onDelete: "cascade" }),
  problema: text("problema").notNull(),
  feito: text("feito").notNull(),
  falta: text("falta").notNull(),
  geradoEm: timestamp("gerado_em", { withTimezone: true }).notNull().defaultNow(),
});

export const corvos = pgTable("corvos", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  guilda: text("guilda")
    .notNull()
    .references(() => guildas.slug),
  texto: text("texto").notNull(),
  quando: timestamp("quando", { withTimezone: true }).notNull(),
  repeticao: text("repeticao"),
  missaoId: integer("missao_id").references(() => missoes.id, { onDelete: "set null" }),
  disparadoEm: timestamp("disparado_em", { withTimezone: true }),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Fonte externa ligada a uma guilda. Hoje só "ical": o endereço secreto da agenda,
 * guardado cifrado (AES-256-GCM, chave GUILDBOARD_CHAVE). Remover apaga a linha.
 * As colunas nasceram para o OAuth do Google (descartado em 2026-11-10): por isso
 * `rotulo` mora na coluna "email" e o segredo na coluna "refresh_cifrado".
 */
export const contas = pgTable(
  "contas_conectadas",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    provedor: text("provedor").notNull(),
    rotulo: text("email").notNull(),
    segredoCifrado: text("refresh_cifrado").notNull(),
    conectadaEm: timestamp("conectada_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("contas_guilda_provedor_idx").on(t.guilda, t.provedor)],
);

/** Aparelho (navegador) que recebe avisos por Web Push. */
export const inscricoesPush = pgTable("inscricoes_push", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  aparelho: text("aparelho"),
  criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
});

/** Avisos automáticos já mandados (ex.: reunião em 10 min), para não repetir. */
export const avisosEnviados = pgTable("avisos_enviados", {
  chave: text("chave").primaryKey(),
  enviadoEm: timestamp("enviado_em", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Feito avulso da crônica: trabalho que não virou missão (respondeu um e-mail, orientou um
 * usuário, analisou algo). Missões cumpridas entram na crônica sozinhas.
 */
export const feitos = pgTable(
  "feitos",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    dia: date("dia").notNull(),
    texto: text("texto").notNull(),
    /** finalizado | em_andamento (aguarda terceiro, correção ou validação) */
    situacao: text("situacao").$type<"finalizado" | "em_andamento">().notNull().default("finalizado"),
    /** assunto para agrupar no relatório: Fornecedores, Notas fiscais, Sistema, GLPI e documentação… */
    assunto: text("assunto"),
    missaoId: integer("missao_id").references(() => missoes.id, { onDelete: "set null" }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("feitos_guilda_dia_idx").on(t.guilda, t.dia)],
);

/** Relatório de um período (quinzenal), escrito pelo escriba em Markdown. */
export const relatorios = pgTable(
  "relatorios",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    de: date("de").notNull(),
    ate: date("ate").notNull(),
    titulo: text("titulo").notNull(),
    texto: text("texto").notNull(),
    /** rascunho: o escriba pode refazer e a pessoa revisa; fechado: revisado, ninguém sobrescreve (D-40) */
    estado: text("estado").$type<"rascunho" | "fechado">().notNull().default("rascunho"),
    fechadoEm: timestamp("fechado_em", { withTimezone: true }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("relatorios_guilda_periodo_idx").on(t.guilda, t.de, t.ate)],
);

export const PROVEDORES = ["claude-code", "codex"] as const;
export const MODOS_PROJETO = ["leitura", "edicao"] as const;
export type ModoProjeto = (typeof MODOS_PROJETO)[number];
export type Provedor = (typeof PROVEDORES)[number];

/**
 * Projeto: uma pasta (ou repositório) onde os agentes trabalham, dentro de uma guilda.
 * A guilda é o contexto grande (quadro, crônica, GLPI); o projeto é onde o escriba mexe.
 */
export const projetos = pgTable(
  "projetos",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    nome: text("nome").notNull(),
    /** caminho da pasta NESTA máquina (no servidor, o clone); o CLAUDE.md/AGENTS.md dela vale */
    pasta: text("pasta").notNull(),
    descricao: text("descricao"),
    agentePadrao: text("agente_padrao").$type<Provedor>().notNull().default("claude-code"),
    /** leitura: só lê (Read, Grep, Glob). edicao: também edita e roda comandos, cada ação com aprovação do dono */
    modo: text("modo").$type<ModoProjeto>().notNull().default("leitura"),
    ordem: integer("ordem").notNull().default(0),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("projetos_guilda_idx").on(t.guilda)],
);

export const PAPEIS = ["administrador", "visualizador"] as const;
export type Papel = (typeof PAPEIS)[number];

/** Pessoas que entram no Guildboard, com usuário e senha do próprio aplicativo. */
export const usuarios = pgTable("usuarios", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  /** nome de usuário do login, ex.: nome.sobrenome */
  login: text("login").notNull().unique(),
  nome: text("nome").notNull(),
  /** e-mail de recuperação de senha (Gmail ou outro); único */
  email: text("email").unique(),
  papel: text("papel").$type<Papel>().notNull().default("visualizador"),
  ativo: boolean("ativo").notNull().default(true),
  /** scrypt: "s1.<sal>.<hash>" (lib/senha.ts). Nunca a senha. */
  senhaHash: text("senha_hash").notNull(),
  /** senha provisória (criada ou redefinida pelo administrador): troca obrigatória no próximo acesso */
  trocarSenha: boolean("trocar_senha").notNull().default(true),
  falhas: integer("falhas").notNull().default(0),
  bloqueadoAte: timestamp("bloqueado_ate", { withTimezone: true }),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  ultimoAcessoEm: timestamp("ultimo_acesso_em", { withTimezone: true }),
});

/**
 * E-mail de TRABALHO de cada pessoa em cada guilda (ex.: o corporativo no Trabalho).
 * É diferente do e-mail da conta (usuarios.email), que só serve para recuperar a senha.
 * Identifica a agenda ligada e será a conta da aba de e-mail.
 */
export const contasTrabalho = pgTable(
  "contas_trabalho",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    email: text("email").notNull(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("contas_trabalho_usuario_guilda_idx").on(t.usuarioId, t.guilda)],
);

/** Links de recuperação de senha: uso único, 30 minutos. Aqui fica só o SHA-256 do token. */
export const recuperacoes = pgTable("recuperacoes", {
  tokenHash: text("token_hash").primaryKey(),
  usuarioId: integer("usuario_id")
    .notNull()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  usadaEm: timestamp("usada_em", { withTimezone: true }),
});

/** Conversa com um agente dentro de um projeto (o histórico detalhado vem na etapa 3 do PLANO-V2). */
export const sessoesAgente = pgTable(
  "sessoes_agente",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    projetoId: integer("projeto_id")
      .notNull()
      .references(() => projetos.id, { onDelete: "cascade" }),
    provedor: text("provedor").$type<Provedor>().notNull(),
    /** id da conversa no provedor (session_id do Claude Code, thread_id do Codex): é o que retoma.
     *  Vazio até a primeira resposta do agente. */
    modelo: text("modelo"),
    idExterno: text("id_externo"),
    titulo: text("titulo").notNull(),
    criadaPor: integer("criada_por").references(() => usuarios.id, { onDelete: "set null" }),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    ultimoUsoEm: timestamp("ultimo_uso_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sessoes_agente_externo_idx").on(t.provedor, t.idExterno), index("sessoes_agente_projeto_idx").on(t.projetoId)],
);

export const ESTADOS_EXECUCAO = ["na_fila", "rodando", "concluida", "erro", "parada"] as const;
export type EstadoExecucao = (typeof ESTADOS_EXECUCAO)[number];

/**
 * Execução: um pedido ao agente dentro de uma conversa. Entra na fila, o trabalhador do
 * servidor roda e grava os eventos; o navegador só acompanha (e pode fechar e voltar).
 */
export const execucoes = pgTable(
  "execucoes",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    sessaoId: integer("sessao_id")
      .notNull()
      .references(() => sessoesAgente.id, { onDelete: "cascade" }),
    usuarioId: integer("usuario_id").references(() => usuarios.id, { onDelete: "set null" }),
    /** o que o dono escreveu (é o que a tela mostra) */
    pedido: text("pedido").notNull(),
    /** nomes dos arquivos anexados */
    anexos: jsonb("anexos").$type<string[]>(),
    /** o texto completo mandado ao agente (pedido + caminhos dos anexos) */
    mensagem: text("mensagem").notNull(),
    estado: text("estado").$type<EstadoExecucao>().notNull().default("na_fila"),
    erro: text("erro"),
    pararPedido: boolean("parar_pedido").notNull().default(false),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    iniciadaEm: timestamp("iniciada_em", { withTimezone: true }),
    terminadaEm: timestamp("terminada_em", { withTimezone: true }),
  },
  (t) => [index("execucoes_sessao_idx").on(t.sessaoId), index("execucoes_estado_idx").on(t.estado)],
);

/**
 * Pedido de permissão do agente (editar arquivo, rodar comando) esperando o dono decidir na tela.
 * O agente fica parado até a decisão (ou até expirar).
 */
export const aprovacoes = pgTable(
  "aprovacoes",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    execucaoId: integer("execucao_id")
      .notNull()
      .references(() => execucoes.id, { onDelete: "cascade" }),
    ferramenta: text("ferramenta").notNull(),
    entrada: jsonb("entrada").$type<Record<string, unknown>>().notNull(),
    /** pendente | permitida | negada | expirada */
    estado: text("estado").notNull().default("pendente"),
    decididaPor: integer("decidida_por").references(() => usuarios.id, { onDelete: "set null" }),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    decididaEm: timestamp("decidida_em", { withTimezone: true }),
  },
  (t) => [index("aprovacoes_execucao_idx").on(t.execucaoId)],
);

/** Eventos de uma execução, em ordem (seq). É o histórico que qualquer aparelho reabre. */
export const eventosExecucao = pgTable(
  "eventos_execucao",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    execucaoId: integer("execucao_id")
      .notNull()
      .references(() => execucoes.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    tipo: text("tipo").notNull(),
    dados: jsonb("dados").$type<Record<string, unknown>>().notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("eventos_execucao_seq_idx").on(t.execucaoId, t.seq)],
);

/** Consumo por execução e modelo. Com assinatura, o custo em dólar é só equivalente de API. */
export const consumo = pgTable(
  "consumo",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    execucaoId: integer("execucao_id").references(() => execucoes.id, { onDelete: "set null" }),
    provedor: text("provedor").$type<Provedor>().notNull(),
    modelo: text("modelo").notNull(),
    entrada: integer("entrada").notNull().default(0),
    saida: integer("saida").notNull().default(0),
    cacheLeitura: integer("cache_leitura").notNull().default(0),
    cacheCriacao: integer("cache_criacao").notNull().default(0),
    custoEquivUsd: real("custo_equiv_usd"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("consumo_criado_idx").on(t.criadoEm)],
);

/** Última leitura das janelas de limite de cada provedor (ex.: Claude 5 h e 7 dias). */
export const limites = pgTable(
  "limites",
  {
    provedor: text("provedor").$type<Provedor>().notNull(),
    janela: text("janela").notNull(),
    utilizacao: real("utilizacao"),
    renovaEm: timestamp("renova_em", { withTimezone: true }),
    estado: text("estado"),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("limites_provedor_janela_idx").on(t.provedor, t.janela)],
);

/** Sessões abertas. O navegador guarda só o token; aqui fica o SHA-256 dele. */
export const sessoes = pgTable(
  "sessoes",
  {
    tokenHash: text("token_hash").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    ultimoUsoEm: timestamp("ultimo_uso_em", { withTimezone: true }).notNull().defaultNow(),
    aparelho: text("aparelho"),
  },
  (t) => [index("sessoes_usuario_idx").on(t.usuarioId)],
);

export const auditoria = pgTable("auditoria", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  quando: timestamp("quando", { withTimezone: true }).notNull().defaultNow(),
  origem: text("origem").notNull(),
  ferramenta: text("ferramenta").notNull(),
  parametros: jsonb("parametros"),
  ok: boolean("ok").notNull(),
  duracaoMs: integer("duracao_ms").notNull(),
  resumo: text("resumo"),
  /** quem fez: e-mail do usuário, ou "escriba" (token do MCP) */
  usuario: text("usuario"),
});

export type Guilda = typeof guildas.$inferSelect;
export type Missao = typeof missoes.$inferSelect;
export type Resumo = typeof resumos.$inferSelect;
export type Corvo = typeof corvos.$inferSelect;
export type ContaConectada = typeof contas.$inferSelect;
export type Feito = typeof feitos.$inferSelect;
export type Relatorio = typeof relatorios.$inferSelect;
export type Usuario = typeof usuarios.$inferSelect;
export type Projeto = typeof projetos.$inferSelect;
export type SessaoAgente = typeof sessoesAgente.$inferSelect;
export type Execucao = typeof execucoes.$inferSelect;

/**
 * Área de trabalho (etapa 8): os escritórios e a organização dos quadros de cada pessoa em cada
 * guilda, como o dockview serializa. Só organização — nenhum conteúdo dos quadros vem para cá.
 * `revisao` cresce a cada gravação; quem grava com uma revisão velha recebe conflito (409).
 */
export const mesas = pgTable(
  "mesas",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    guilda: text("guilda").notNull(),
    dados: jsonb("dados").notNull(),
    revisao: integer("revisao").notNull().default(1),
    atualizadaEm: timestamp("atualizada_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.guilda] })],
);

/**
 * Filtros de chamados do GLPI (D-37): a pessoa filtra na tela de chamados do GLPI real, copia o
 * endereço e salva aqui com um nome. Guardamos só os critérios da busca (`criteria[...]`,
 * `metacriteria[...]`, `sort`, `order`), nunca o endereço com host nem credencial. O Beholder roda
 * a mesma busca pela API, só leitura, e a pessoa escolhe quais chamados viram card.
 */
export const filtrosGlpi = pgTable(
  "filtros_glpi",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    guilda: text("guilda").notNull(),
    nome: text("nome").notNull(),
    /** Query string da busca, já limpa (só chaves permitidas). */
    criterios: text("criterios").notNull(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("filtros_glpi_usuario_guilda_idx").on(t.usuarioId, t.guilda)],
);
export type FiltroGlpi = typeof filtrosGlpi.$inferSelect;

/** Etapas de uma entrega técnica (D-38). "implantado" só por decisão explícita: commit não comprova implantação. */
export const ETAPAS_DEV = ["levantamento", "desenvolvimento", "validacao", "pronto", "implantado"] as const;
export type EtapaDev = (typeof ETAPAS_DEV)[number];

/**
 * Desenvolvimento (D-38): entrega técnica com documentação própria, separada da Task. Uma task pode
 * originar um desenvolvimento (`missaoId`), e o vínculo evita duplicidade. As seções de texto livre
 * (objetivo, escopo, solução, testes, aceite, implantação…) ficam em `secoes`; as referências do
 * GitHub são só anotadas e viram links — nada é escrito no GitHub.
 */
export const desenvolvimentos = pgTable(
  "desenvolvimentos",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    titulo: text("titulo").notNull(),
    etapa: text("etapa").$type<EtapaDev>().notNull().default("levantamento"),
    /** Texto do impedimento atual; null = sem impedimento. */
    impedimento: text("impedimento"),
    missaoId: integer("missao_id").references(() => missoes.id, { onDelete: "set null" }),
    secoes: jsonb("secoes").$type<Record<string, string>>().notNull().default({}),
    repositorio: text("repositorio"),
    branch: text("branch"),
    pr: integer("pr"),
    commits: text("commits"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
    implantadoEm: timestamp("implantado_em", { withTimezone: true }),
  },
  (t) => [index("desenvolvimentos_guilda_etapa_idx").on(t.guilda, t.etapa), index("desenvolvimentos_missao_idx").on(t.missaoId)],
);
export type Desenvolvimento = typeof desenvolvimentos.$inferSelect;

/** Resumo de uma sessão de IA, separando o que foi só tentado do que foi confirmado (D-39). */
export type ResumoSessao = { tentativa: string; hipotese: string; descoberta: string; decisao: string; resultado: string };
export const ESTADOS_SESSAO_IA = ["nova", "organizada", "arquivada"] as const;
export type EstadoSessaoIa = (typeof ESTADOS_SESSAO_IA)[number];

/**
 * Sessões de IA (D-39): conversas do Claude Code e do Codex — abertas no painel ou fora dele —
 * cuja pasta é a de um projeto cadastrado. Guarda só o índice (pasta, datas, tamanho, título) e o
 * que a pessoa organiza (vínculos, resumo revisado, envio ao diário). O conteúdo continua no
 * arquivo do próprio CLI e só é lido quando alguém abre a sessão ou pede o resumo.
 */
export const sessoesIa = pgTable(
  "sessoes_ia",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    projetoId: integer("projeto_id").references(() => projetos.id, { onDelete: "set null" }),
    provedor: text("provedor").$type<Provedor>().notNull(),
    idExterno: text("id_externo").notNull(),
    /** arquivo do histórico do CLI nesta máquina (nunca vem do navegador) */
    arquivo: text("arquivo").notNull(),
    pasta: text("pasta").notNull(),
    titulo: text("titulo").notNull(),
    inicio: timestamp("inicio", { withTimezone: true }),
    fim: timestamp("fim", { withTimezone: true }),
    tamanho: integer("tamanho").notNull().default(0),
    /** aberta pelo escriba do próprio Beholder */
    doPainel: boolean("do_painel").notNull().default(false),
    estado: text("estado").$type<EstadoSessaoIa>().notNull().default("nova"),
    resumo: jsonb("resumo").$type<ResumoSessao>(),
    /** escriba = sugerido e ainda não revisado; revisado = a pessoa conferiu */
    resumoOrigem: text("resumo_origem").$type<"escriba" | "revisado">(),
    feitoId: integer("feito_id").references(() => feitos.id, { onDelete: "set null" }),
    atualizadaEm: timestamp("atualizada_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sessoes_ia_externo_idx").on(t.provedor, t.idExterno), index("sessoes_ia_guilda_idx").on(t.guilda, t.estado)],
);
export type SessaoIa = typeof sessoesIa.$inferSelect;

/** Uma sessão pode servir a várias atividades, e uma atividade a várias sessões. */
export const vinculosSessaoIa = pgTable(
  "vinculos_sessao_ia",
  {
    sessaoId: integer("sessao_id")
      .notNull()
      .references(() => sessoesIa.id, { onDelete: "cascade" }),
    /** missao = chamado ou task; desenvolvimento = entrega */
    tipo: text("tipo").$type<"missao" | "desenvolvimento">().notNull(),
    alvoId: integer("alvo_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessaoId, t.tipo, t.alvoId] }), index("vinculos_sessao_ia_alvo_idx").on(t.tipo, t.alvoId)],
);

/** Para que serve um HTML de trabalho (D-43). */
export const FINALIDADES_ARTEFATO = ["diagnostico", "evidencias", "resposta", "solucao", "fechamento", "outro"] as const;
export type FinalidadeArtefato = (typeof FINALIDADES_ARTEFATO)[number];

/**
 * HTML de trabalho ligado a uma task/chamado (missão) ou a um desenvolvimento (D-43): diagnóstico,
 * síntese de evidências, proposta de resposta, documentação de solução, texto de fechamento.
 * O arquivo fica em data/artefatos/<guilda>/<id>.html e só abre em preview isolado (sandbox, sem
 * scripts). Gerar o artefato NÃO muda o status do chamado nem escreve no GLPI.
 */
export const artefatos = pgTable(
  "artefatos",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    missaoId: integer("missao_id").references(() => missoes.id, { onDelete: "cascade" }),
    desenvolvimentoId: integer("desenvolvimento_id").references(() => desenvolvimentos.id, { onDelete: "cascade" }),
    titulo: text("titulo").notNull(),
    finalidade: text("finalidade").$type<FinalidadeArtefato>().notNull().default("outro"),
    /** quem produziu: claude, codex ou manual */
    provedor: text("provedor").notNull().default("manual"),
    /** 1, 2, 3… entre artefatos de mesmo título e mesma ligação */
    versao: integer("versao").notNull().default(1),
    sessaoIaId: integer("sessao_ia_id").references(() => sessoesIa.id, { onDelete: "set null" }),
    tamanho: integer("tamanho").notNull().default(0),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("artefatos_missao_idx").on(t.missaoId), index("artefatos_desenvolvimento_idx").on(t.desenvolvimentoId)],
);

/** Quem escreveu a anotação: uma pessoa do painel ou um agente pelo MCP. */
export const AUTORES_ANOTACAO = ["pessoa", "claude", "codex"] as const;
export type TipoAutorAnotacao = (typeof AUTORES_ANOTACAO)[number];

/**
 * Acompanhamento da task/chamado no estilo do GLPI (D-47): cada anotação é uma mensagem com autor,
 * data e hora. Só acrescenta; quem escreveu pode apagar a própria (o administrador, qualquer uma).
 */
export const anotacoes = pgTable(
  "anotacoes",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    guilda: text("guilda")
      .notNull()
      .references(() => guildas.slug),
    missaoId: integer("missao_id")
      .notNull()
      .references(() => missoes.id, { onDelete: "cascade" }),
    tipoAutor: text("tipo_autor").$type<TipoAutorAnotacao>().notNull().default("pessoa"),
    /** pessoa que escreveu (null quando foi um agente) */
    usuarioId: integer("usuario_id").references(() => usuarios.id, { onDelete: "set null" }),
    /** nome mostrado, guardado na hora: continua legível se o usuário mudar ou sair */
    autor: text("autor").notNull(),
    texto: text("texto").notNull(),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("anotacoes_missao_idx").on(t.missaoId, t.criadaEm)],
);
