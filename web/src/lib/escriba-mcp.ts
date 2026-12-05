import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { banco, schema } from "@/db";
import { ORIGENS, RANKS, STATUS } from "@/db/schema";
import { chamadoCompleto, GUILDA_GLPI, chamadosAbertos, STATUS_GLPI } from "./glpi";
import { agendaDaGuilda, agendaDisponivel, convocacoes } from "./agenda";
import { montarBriefing, relogioSP } from "./briefing";
import * as M from "./missoes";
import { criarAnotacao, listarAnotacoes, textoAnotacao } from "./anotacoes";
import { inicioDoDiaSP } from "./tempo";
import * as C from "./cronica";
import { consolidarPeriodo } from "./consolidacao";
import { chamadosDoPeriodo, glpiConfigurado } from "./glpi";
import { gravarTexto } from "./pergaminhos";
import { periodoValido, quinzenaAnterior, quinzenaDe } from "./periodo";
import { hojeSP } from "./tempo";
import { buscarNotas, esquecerIndice, lerNota, notasDatadas, vaultDisponivel } from "./vault";

// Ferramentas que o escriba (Claude Code) usa para mexer no Guildboard.
// Toda chamada passa pelas mesmas regras das telas e fica na auditoria.

type Resultado = { content: { type: "text"; text: string }[]; isError?: boolean };

async function auditar(
  ferramenta: string,
  parametros: unknown,
  fn: () => Promise<unknown>,
  // o que fica gravado na auditoria; dados de chamado nunca entram lá
  resumir: (saida: unknown, texto: string) => string = (_s, t) => t.slice(0, 300),
): Promise<Resultado> {
  const inicio = Date.now();
  let ok = true;
  let saida: unknown;
  try {
    saida = await fn();
  } catch (e) {
    ok = false;
    saida = { erro: e instanceof Error ? e.message : String(e) };
  }
  const texto = JSON.stringify(saida, null, 2);
  try {
    const db = await banco();
    await db.insert(schema.auditoria).values({
      origem: "mcp",
      usuario: "escriba",
      ferramenta,
      parametros: parametros as object,
      ok,
      duracaoMs: Date.now() - inicio,
      resumo: ok ? resumir(saida, texto) : texto.slice(0, 300),
    });
  } catch {
    // auditoria nunca derruba a ferramenta
  }
  return { content: [{ type: "text", text: texto }], ...(ok ? {} : { isError: true }) };
}

const guilda = z.string().describe("Slug da guilda ativa, por exemplo trabalho ou pessoal");
const id = z.number().int().positive().describe("Id da missão");
const campos = {
  titulo: z.string().describe("Título curto e acionável"),
  rank: z
    .enum(RANKS)
    .describe("S crítico (risco de cobrança, nota ou baixa errada ao cliente é sempre S), A alto, B médio, C baixo"),
  origem: z.enum(ORIGENS).describe("glpi, demanda (pedido direto sem chamado), email, convocacao, propria, issue, captura"),
  vinculo: z.string().describe("Número do chamado, id do e-mail, issue etc."),
  solicitante: z.string(),
  area: z.string(),
  canal: z.string().describe("WhatsApp, telefone, pessoalmente…"),
  procedencia: z
    .string()
    .describe("De onde a missão veio, para o dono não esquecer: quem pediu, por onde e quando. Ex.: \"Igor, no WhatsApp, 11/11 de manhã\" ou \"Resumo da reunião de 11/11 (ata-financeiro.pdf)\""),
  prazo: z.string().describe("AAAA-MM-DD"),
  notas: z.string(),
};

export function criarServidorEscriba(contexto: { execucaoId: number | null; comAprovacao?: boolean } = { execucaoId: null }): McpServer {
  const s = new McpServer({ name: "guildboard", version: "0.1.0" });

  s.registerTool(
    "guildas_listar",
    { description: "Lista as guildas (projetos) do Guildboard." },
    async () => auditar("guildas_listar", {}, () => M.listarGuildas()),
  );

  s.registerTool(
    "missoes_listar",
    {
      description:
        "Lista o quadro da guilda: o que está aberto na ordem do quadro (em atendimento, rank, prazo) e as SUGESTÕES (status sugerida, que só entram no quadro quando o dono aceita — para aceitar, missao_atualizar com status a_fazer). Cada item traz tipo: \"missao\" (chamado do GLPI, origem glpi) ou \"tarefa\" (qualquer outra atividade: reunião, pedido direto, documento, sessão, captura). Itens com triagem=true vieram da captura rápida e precisam ser organizados.",
      inputSchema: { guilda, incluir_cumpridas: z.boolean().optional() },
    },
    async (a) =>
      auditar("missoes_listar", a, async () => {
        const comTipo = <T extends { origem: string }>(l: T[]) => l.map((m) => ({ ...m, tipo: m.origem === "glpi" ? "missao" : "tarefa" }));
        const [abertas, sugestoes] = (await Promise.all([M.listarAbertas(a.guilda), M.listarSugeridas(a.guilda)])).map(comTipo);
        return {
          abertas,
          sugestoes,
          ...(a.incluir_cumpridas ? { cumpridas: await M.listarCumpridas(a.guilda) } : {}),
        };
      }),
  );

  s.registerTool(
    "missao_ler",
    { description: "Lê uma missão, o resumo salvo (se houver) e o acompanhamento (anotações com autor, data e hora, da mais antiga para a mais nova).", inputSchema: { guilda, id } },
    async (a) =>
      auditar("missao_ler", a, async () => {
        const m = await M.obterMissao(a.guilda, a.id);
        if (!m) return { erro: "não encontrada" };
        const acompanhamento = (await listarAnotacoes(a.guilda, a.id)).map((n) => ({ autor: n.autor, quando: n.criadaEm, texto: n.texto }));
        return { ...m, acompanhamento };
      }),
  );

  s.registerTool(
    "anotacao_registrar",
    {
      description:
        "Registra uma anotação no acompanhamento de uma task/chamado (D-47), como mensagem com data e hora, no estilo do GLPI. Use para levantamentos, descobertas e andamento; o campo notas da missão é a descrição. Não escreve no GLPI.",
      inputSchema: {
        guilda,
        id,
        texto: textoAnotacao.describe("Texto da anotação (até 20 mil caracteres); quebras de linha são mantidas"),
        agente: z.enum(["claude", "codex"]).optional().describe("Quem escreve; padrão claude"),
      },
    },
    async (a) =>
      auditar("anotacao_registrar", { guilda: a.guilda, id: a.id, agente: a.agente }, () =>
        criarAnotacao({ guilda: a.guilda, missaoId: a.id, texto: a.texto, tipoAutor: a.agente ?? "claude", autor: a.agente === "codex" ? "Codex" : "Claude" }),
      ),
  );

  s.registerTool(
    "missao_criar",
    {
      description: "Cria um item no quadro da guilda: TAREFA (qualquer origem que não seja glpi: reunião = convocacao, pedido direto = demanda, documento, sessão) ou MISSÃO (só com origem glpi e o número do chamado em vinculo; normalmente as missões chegam sozinhas pela sincronia do GLPI). Sempre preencha procedencia (quem pediu, por onde, quando): o dono esquece de onde as coisas vieram.",
      inputSchema: {
        guilda,
        titulo: campos.titulo,
        rank: campos.rank.optional(),
        origem: campos.origem.optional(),
        vinculo: campos.vinculo.optional(),
        solicitante: campos.solicitante.optional(),
        area: campos.area.optional(),
        canal: campos.canal.optional(),
        procedencia: campos.procedencia.optional(),
        prazo: campos.prazo.optional(),
        notas: campos.notas.optional(),
      },
    },
    async (a) => auditar("missao_criar", a, () => M.criarMissao(a)),
  );

  s.registerTool(
    "missao_atualizar",
    {
      description:
        "Atualiza campos de uma missão. Use triagem=false depois de organizar uma captura. Status de trabalho: em_curso = Em atendimento (pode haver várias), a_fazer = Em fila, aguardando = Aguardando retorno (terceiro), aguardando_usuario = Aguardando usuário (quem pediu); cumprida encerra.",
      inputSchema: {
        guilda,
        id,
        titulo: campos.titulo.optional(),
        rank: campos.rank.optional(),
        origem: campos.origem.optional(),
        status: z.enum(STATUS).optional(),
        vinculo: campos.vinculo.optional(),
        solicitante: campos.solicitante.optional(),
        area: campos.area.optional(),
        canal: campos.canal.optional(),
        procedencia: campos.procedencia.optional(),
        prazo: campos.prazo.optional(),
        notas: campos.notas.optional(),
        triagem: z.boolean().optional(),
      },
    },
    async ({ guilda: g, id: i, ...resto }) =>
      auditar("missao_atualizar", { guilda: g, id: i, ...resto }, () => M.atualizarMissao(g, i, resto)),
  );

  s.registerTool(
    "missao_concluir",
    { description: "Marca a missão como cumprida.", inputSchema: { guilda, id } },
    async (a) => auditar("missao_concluir", a, () => M.cumprirMissao(a.guilda, a.id)),
  );

  s.registerTool(
    "missao_resumo_salvar",
    {
      description:
        "Salva o resumo da ficha da missão em três partes curtas: o problema, o que já foi feito e o que falta. Uma ou duas frases cada.",
      inputSchema: { guilda, id, problema: z.string(), feito: z.string(), falta: z.string() },
    },
    async ({ guilda: g, id: i, ...r }) =>
      auditar("missao_resumo_salvar", { guilda: g, id: i }, () => M.salvarResumo(g, i, r)),
  );

  s.registerTool(
    "corvo_criar",
    {
      description: "Cria um lembrete (corvo). quando em ISO 8601 com fuso, por exemplo 2026-11-11T09:00:00-03:00.",
      inputSchema: {
        guilda,
        texto: z.string(),
        quando: z.string(),
        repeticao: z.enum(["diaria", "semanal", "quinzenal", "mensal"]).optional(),
        missao_id: z.number().int().positive().optional(),
      },
    },
    async (a) =>
      auditar("corvo_criar", a, () =>
        M.criarCorvo({ guilda: a.guilda, texto: a.texto, quando: a.quando, repeticao: a.repeticao, missaoId: a.missao_id }),
      ),
  );

  s.registerTool(
    "glpi_fila",
    {
      description:
        "Fila do GLPI que o dono acompanha: chamados não solucionados da categoria configurada atribuídos a ele (meu=true) ou ainda sem técnico (meu=false), com status, prioridade e requerente. Só existe na guilda trabalho. Somente leitura.",
      inputSchema: { guilda },
    },
    async (a) =>
      auditar(
        "glpi_fila",
        a,
        async () => {
          if (a.guilda !== GUILDA_GLPI) throw new Error(`O GLPI só existe na guilda ${GUILDA_GLPI}`);
          return (await chamadosAbertos()).map((c) => ({ ...c, status: STATUS_GLPI[c.status] ?? c.status }));
        },
        (s) => `${Array.isArray(s) ? s.length : 0} chamados`,
      ),
  );

  s.registerTool(
    "glpi_chamado",
    {
      description:
        "Lê um chamado do GLPI: descrição, acompanhamentos, tarefas, solução e a lista de anexos. Use para resumir a missão (depois grave com missao_resumo_salvar) ou rascunhar a resposta no padrão do dono. Só na guilda trabalho. Somente leitura.",
      inputSchema: { guilda, numero: z.number().int().positive().describe("Número do chamado no GLPI") },
    },
    async (a) =>
      auditar(
        "glpi_chamado",
        a,
        async () => {
          if (a.guilda !== GUILDA_GLPI) throw new Error(`O GLPI só existe na guilda ${GUILDA_GLPI}`);
          const c = await chamadoCompleto(a.numero, true);
          return { ...c, status: STATUS_GLPI[c.status] ?? c.status };
        },
        (s) => {
          const c = s as { linha?: unknown[]; documentos?: unknown[] };
          return `${c.linha?.length ?? 0} lançamentos, ${c.documentos?.length ?? 0} anexos`;
        },
      ),
  );

  const exigirAgenda = async (g: string) => {
    if (!agendaDisponivel()) throw new Error("O cofre do servidor não está configurado");
    const c = await agendaDaGuilda(g);
    if (!c) throw new Error(`Nenhuma agenda ligada na guilda ${g}`);
    return c;
  };
  const contar = (s: unknown) => `${Array.isArray(s) ? s.length : 0} itens`;

  s.registerTool(
    "calendario_listar",
    {
      description:
        "Convocações (reuniões) da agenda ligada à guilda, de hoje até N dias à frente, com link do Meet quando houver. Somente leitura. O Gmail não está disponível, por decisão do dono.",
      inputSchema: { guilda, dias: z.number().int().min(1).max(31).optional().describe("quantos dias à frente; padrão 7") },
    },
    async (a) =>
      auditar(
        "calendario_listar",
        a,
        async () => {
          const de = inicioDoDiaSP();
          return convocacoes(await exigirAgenda(a.guilda), de, new Date(de.getTime() + (a.dias ?? 7) * 86_400_000));
        },
        contar,
      ),
  );

  s.registerTool(
    "corvos_listar",
    { description: "Lista os corvos (lembretes) da guilda.", inputSchema: { guilda } },
    async (a) => auditar("corvos_listar", a, () => M.listarCorvos(a.guilda)),
  );

  s.registerTool(
    "briefing_do_dia",
    {
      description:
        "Briefing pronto da guilda, montado pelo painel: de manhã, convocações, as 3 missões do dia, prazos, sugestões e corvos; à tarde, o que foi cumprido, o que fica para amanhã e a agenda de amanhã. Use quando o dono perguntar como está o dia.",
      inputSchema: { guilda, tipo: z.enum(["manha", "tarde"]).optional().describe("padrão: manhã antes das 13h, tarde depois") },
    },
    async (a) =>
      auditar("briefing_do_dia", a, async () => {
        const tipo = a.tipo ?? (relogioSP().minutos < 13 * 60 ? "manha" : "tarde");
        return montarBriefing(a.guilda, tipo);
      }, () => "briefing montado"),
  );

  const periodoDe = (de?: string, ate?: string) => periodoValido(de, ate) ?? quinzenaDe(hojeSP());
  const dia = z.string().describe("AAAA-MM-DD");

  s.registerTool(
    "feito_registrar",
    {
      description:
        "Registra na crônica algo que o dono FEZ e que não é uma missão cumprida (orientou usuário, respondeu e-mail, analisou um caso, abriu chamado com um fornecedor). Missões cumpridas já entram sozinhas. Use situacao em_andamento quando depende de terceiro, correção ou validação.",
      inputSchema: {
        guilda,
        texto: z.string().describe("Uma frase com o que foi feito e o resultado, sem nome de cliente. Ex.: Chamado 1234: chamado redigido para o fornecedor e resposta ao usuário"),
        dia: dia.optional().describe("AAAA-MM-DD; padrão hoje"),
        situacao: z.enum(["finalizado", "em_andamento"]).optional(),
        assunto: z.string().optional().describe("Grupo no relatório: Fornecedores, Notas fiscais, Problemas de sistema e manutenções, GLPI e documentação…"),
        missao_id: z.number().int().positive().optional(),
      },
    },
    async (a) => auditar("feito_registrar", a, () => C.registrarFeito({ guilda: a.guilda, texto: a.texto, dia: a.dia, situacao: a.situacao, assunto: a.assunto, missaoId: a.missao_id })),
  );

  s.registerTool(
    "feito_remover",
    {
      description: "Apaga um feito avulso da crônica pelo id (registrado errado ou repetido). Confirme com o dono antes.",
      inputSchema: { guilda, id: z.number().int().positive() },
    },
    async (a) =>
      auditar("feito_remover", a, async () => {
        await C.removerFeito(a.guilda, a.id);
        return { removido: a.id };
      }),
  );

  s.registerTool(
    "cronica_periodo",
    {
      description:
        "Tudo o que serve para o relatório de um período (padrão: a quinzena atual, 1-15 ou 16-fim). USE 'consolidado.entregas' COMO A LISTA DE ATIVIDADES: cada entrega já junta chamado/task, desenvolvimento, registros do diário e sessões de IA ligados — uma linha por entrega, sem repetir o resultado; traz estado, impedimento e próximo passo. As listas cruas (feitos, missões abertas) servem só para detalhe. Também vêm: chamados do GLPI do dono solucionados no período e os que seguem abertos (todas as categorias), notas datadas do vault no período (o diário das Sessões: leia com notas_ler) e o relatório anterior, para seguir a estrutura.",
      inputSchema: { guilda, de: dia.optional(), ate: dia.optional() },
    },
    async (a) =>
      auditar(
        "cronica_periodo",
        a,
        async () => {
          const p = periodoDe(a.de, a.ate);
          const anterior = await C.relatorioDoPeriodo(a.guilda, quinzenaAnterior(p));
          const [feitos, emAndamento, sessoes, consolidado] = await Promise.all([
            C.cronicaDoPeriodo(a.guilda, p),
            C.emAndamentoNoPeriodo(a.guilda, p),
            notasDatadas(a.guilda, p.de, p.ate),
            consolidarPeriodo(a.guilda, p),
          ]);
          let glpi: unknown = "GLPI não configurado para esta guilda";
          if (a.guilda === GUILDA_GLPI && glpiConfigurado()) {
            try {
              glpi = await chamadosDoPeriodo(p.de, p.ate);
            } catch (e) {
              glpi = `GLPI indisponível: ${e instanceof Error ? e.message : "erro"}`;
            }
          }
          return {
            periodo: p,
            consolidado,
            feitos,
            missoes_abertas_com_movimento: emAndamento,
            glpi,
            notas_do_vault_no_periodo: sessoes,
            relatorio_anterior: anterior ? { id: anterior.id, titulo: anterior.titulo, texto: anterior.texto } : null,
          };
        },
        (s) => {
          const o = s as { feitos?: unknown[]; notas_do_vault_no_periodo?: unknown[] };
          return `${o.feitos?.length ?? 0} feitos, ${o.notas_do_vault_no_periodo?.length ?? 0} notas do vault`;
        },
      ),
  );

  s.registerTool(
    "relatorio_salvar",
    {
      description:
        "Grava o RASCUNHO do relatório do período em Markdown (substitui o rascunho do mesmo período). O dono revisa e fecha no Diário; relatório já fechado é recusado. Devolve o link da página do relatório.",
      inputSchema: {
        guilda,
        de: dia,
        ate: dia,
        titulo: z.string().describe("Ex.: Relatório quinzenal de atividades — 01/11 a 15/11/2026"),
        texto: z.string().describe("Markdown do corpo, sem repetir o título: parágrafo de abertura, seções ## com tabelas | Data | Atividade | Status | (Status = Finalizado ou Em andamento), e a legenda no fim"),
      },
    },
    async (a) =>
      auditar(
        "relatorio_salvar",
        { guilda: a.guilda, de: a.de, ate: a.ate, titulo: a.titulo, caracteres: a.texto.length },
        async () => {
          const r = await C.salvarRelatorio(a);
          return { id: r.id, link: `/${a.guilda}/relatorio/${r.id}` };
        },
        () => "relatório gravado",
      ),
  );

  s.registerTool(
    "artefato_registrar",
    {
      description:
        "Guarda um HTML de trabalho (diagnóstico, evidências, proposta de resposta, documentação da solução ou texto de fechamento) ligado a uma missão (task/chamado) OU a um desenvolvimento. O HTML abre só em preview isolado, sem scripts. NÃO muda o status do chamado nem escreve no GLPI: o que o HTML propõe o dono faz no GLPI. Mesmo título de novo vira a versão seguinte. Sem dados desnecessários de cliente.",
      inputSchema: {
        guilda,
        missaoId: z.number().int().positive().optional().describe("Id da missão (task ou chamado)"),
        desenvolvimentoId: z.number().int().positive().optional().describe("Id do desenvolvimento; use este OU missaoId"),
        titulo: z.string(),
        finalidade: z.enum(["diagnostico", "evidencias", "resposta", "solucao", "fechamento", "outro"]),
        provedor: z.enum(["claude", "codex"]).describe("Quem produziu o HTML"),
        html: z.string().describe("HTML completo e autocontido (estilo inline, sem scripts nem recursos externos), até 2 MB"),
      },
    },
    async (a) =>
      auditar(
        "artefato_registrar",
        { guilda: a.guilda, missaoId: a.missaoId, desenvolvimentoId: a.desenvolvimentoId, titulo: a.titulo, finalidade: a.finalidade, caracteres: a.html.length },
        async () => {
          if (!!a.missaoId === !!a.desenvolvimentoId) throw new Error("Informe missaoId OU desenvolvimentoId");
          const { criarArtefato } = await import("./artefatos");
          const r = await criarArtefato(a.guilda, a.missaoId ? { missaoId: a.missaoId } : { desenvolvimentoId: a.desenvolvimentoId! }, a);
          return { id: r.id, versao: r.versao };
        },
        () => "HTML guardado",
      ),
  );

  s.registerTool(
    "missao_apagar",
    {
      description:
        "Apaga uma missão de vez (não volta). Só com confirmação explícita do dono nesta conversa, citando o título. Para tirar do quadro sem apagar, prefira missao_atualizar com status ignorada. Chamado do GLPI apagado volta como sugestão na próxima sincronia.",
      inputSchema: { guilda, id },
    },
    async (a) => auditar("missao_apagar", a, () => M.apagarMissao(a.guilda, a.id)),
  );

  s.registerTool(
    "corvo_remover",
    { description: "Recolhe (apaga) um corvo da guilda pelo id. Confirme com o dono antes.", inputSchema: { guilda, id: z.number().int().positive() } },
    async (a) =>
      auditar("corvo_remover", a, async () => {
        await M.removerCorvo(a.guilda, a.id);
        return { removido: a.id };
      }),
  );

  s.registerTool(
    "notas_buscar",
    {
      description:
        "Busca no vault do Obsidian da guilda (o grimório): KBs de caso, sessões, auditorias, projetos. Todos os termos precisam aparecer (sem diferenciar acento). Devolve caminho, título, pasta e um trecho. Somente leitura.",
      inputSchema: { guilda, termos: z.string().describe("palavras a procurar, ex.: 'carência apontamento' ou '5113'"), limite: z.number().int().min(1).max(30).optional() },
    },
    async (a) =>
      auditar("notas_buscar", a, async () => {
        if (!(await vaultDisponivel(a.guilda))) throw new Error(`A guilda ${a.guilda} não tem vault configurado`);
        return buscarNotas(a.guilda, a.termos, a.limite ?? 10);
      }, (s) => `${Array.isArray(s) ? s.length : 0} notas`),
  );

  s.registerTool(
    "notas_ler",
    {
      description: "Lê uma nota do vault pelo caminho devolvido por notas_buscar. Somente leitura.",
      inputSchema: { guilda, caminho: z.string() },
    },
    async (a) =>
      auditar("notas_ler", a, async () => {
        const n = await lerNota(a.guilda, a.caminho);
        if (!n) throw new Error("Nota não encontrada nesse caminho");
        return { caminho: n.caminho, titulo: n.titulo, pasta: n.pasta, modificadaEm: n.modificadaEm, texto: n.texto.slice(0, 60_000) };
      }, () => "1 nota lida"),
  );

  s.registerTool(
    "pergaminho_transcrever",
    {
      description:
        "Grava o texto de um pergaminho (arquivo que o dono anexou) que ainda não tem texto, como PDF ou imagem: transcrição fiel, ou resumo fiel com os pontos de ação quando for longo. Deixa o arquivo buscável no grimório. Não invente o que não está no arquivo.",
      inputSchema: {
        guilda,
        id: z.string().describe("Id do pergaminho, informado na mensagem do anexo"),
        texto: z.string().describe("Markdown com o conteúdo do arquivo"),
        titulo: z.string().optional().describe("Título melhor que o nome do arquivo, ex.: \"Reunião do financeiro — 11/11\""),
      },
    },
    async (a) =>
      auditar("pergaminho_transcrever", { guilda: a.guilda, id: a.id, titulo: a.titulo, caracteres: a.texto.length }, async () => {
        const p = await gravarTexto(a.guilda, a.id, a.texto, a.titulo);
        esquecerIndice(a.guilda);
        return { id: p.id, titulo: p.titulo, gravado: true };
      }, () => "texto gravado"),
  );

  // Pedido de permissão do Claude Code (--permission-prompt-tool): espera o dono decidir na
  // tela. Responde no formato que o Claude Code espera: {"behavior":"allow"|"deny", ...}.
  if (contexto.comAprovacao !== false) s.registerTool(
    "aprovar",
    {
      description: "Uso interno do Claude Code: pede ao dono permissão para editar arquivo ou rodar comando. Não chame diretamente.",
      inputSchema: { tool_name: z.string(), input: z.record(z.string(), z.unknown()), tool_use_id: z.string().optional() },
    },
    async (a) => {
      const negar = (message: string) => ({ content: [{ type: "text" as const, text: JSON.stringify({ behavior: "deny", message }) }] });
      if (!contexto.execucaoId) return negar("Sem execução ligada a este pedido");
      const { pedirAprovacao } = await import("./runtime");
      const r = await pedirAprovacao(contexto.execucaoId, a.tool_name, a.input);
      await auditar("aprovar", { execucaoId: contexto.execucaoId, ferramenta: a.tool_name, permitida: r.permitida }, async () => r, () => (r.permitida ? "permitida" : "negada"));
      return r.permitida
        ? { content: [{ type: "text" as const, text: JSON.stringify({ behavior: "allow", updatedInput: a.input }) }] }
        : negar(r.motivo ?? "O dono negou");
    },
  );

  return s;
}
