import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pastaDeDados } from "./dados";
import { guildaPorSlug } from "./guildas-dados";

// Peças comuns do escriba: instruções, nomes das ferramentas na tela e a configuração do MCP.
// Quem roda o agente é lib/agentes/claude-code.ts (Claude Code oficial, com o login do dono);
// quem enfileira e grava o histórico é lib/runtime.ts. O Beholder não guarda credencial do Claude.

export function escribaLocalLigado(): boolean {
  return process.env.GUILDBOARD_ESCRIBA === "cli";
}

/** Pasta de trabalho do escriba por guilda (carrega o CLAUDE.md dela) — GUILDBOARD_ESCRIBA_PASTA_<GUILDA>. */
export function pastaDaGuilda(guilda: string): string | null {
  const v = process.env[`GUILDBOARD_ESCRIBA_PASTA_${guilda.toUpperCase().replace(/-/g, "_")}`];
  return v ? path.resolve(v) : null;
}

/**
 * Endereço interno do Beholder para o MCP do escriba. Vem só da configuração, nunca do pedido:
 * o arquivo leva o token do MCP, e um Host forjado o mandaria para outro lugar.
 */
export function urlInterna(): string {
  return (process.env.GUILDBOARD_URL_INTERNA ?? process.env.GUILDBOARD_URL ?? "http://localhost:3100").replace(/\/$/, "");
}

/** Configuração do MCP desta execução: o cabeçalho X-Gb-Execucao liga os pedidos de permissão a ela. */
export async function arquivoMcp(execucaoId: number): Promise<string> {
  const urlBase = urlInterna();
  const token = process.env.MCP_TOKEN;
  if (!token) throw new Error("MCP_TOKEN não configurado");
  const pasta = pastaDeDados();
  await mkdir(pasta, { recursive: true });
  const arquivo = path.join(pasta, `escriba-mcp-${execucaoId}.json`);
  // o token fica num arquivo em data/ (fora do Git), nunca na linha de comando
  await writeFile(
    arquivo,
    JSON.stringify({ mcpServers: { guildboard: { type: "http", url: `${urlBase}/api/mcp`, headers: { Authorization: `Bearer ${token}`, "X-Gb-Execucao": String(execucaoId) } } } }),
    { mode: 0o600 },
  );
  return arquivo;
}

export function instrucoes(guilda: string, projeto: string | null, modo: "leitura" | "edicao" = "leitura"): string {
  const nome = guildaPorSlug(guilda)?.nome ?? guilda;
  return [
    `Você é o escriba do Beholder, o painel de missões do dono, na guilda ${nome} (slug "${guilda}").`,
    ...(projeto ? [`Projeto desta conversa: ${projeto}. A pasta de trabalho é a deste projeto; não saia dela.`] : []),
    `Use as ferramentas mcp__guildboard__* sempre com guilda="${guilda}". Nunca use outra guilda.`,
    "Responda curto, em português do Brasil, com no máximo 5 itens por lista e uma recomendação clara do que fazer agora.",
    "Para organizar: leia o quadro (missoes_listar), as sugestões e os corvos antes de opinar. Rank S é risco de cobrança, nota ou baixa errada ao cliente.",
    "Você pode criar missões e corvos, ajustar rank, prazo e título e salvar resumos. Antes de concluir, ignorar ou mudar o status de várias missões de uma vez, confirme com o dono.",
    "Para dúvidas do sistema, consulte o grimório (notas_buscar, notas_ler) e os arquivos desta pasta. Você não tem terminal nem edição de arquivos aqui.",
    "ANEXOS: quando a mensagem trouxer arquivos anexados, leia cada um com Read no caminho indicado. Eles já estão guardados no grimório (estante de pergaminhos).",
    "Se o anexo for PDF ou imagem sem texto, grave uma transcrição fiel (ou, se for longo, um resumo fiel com os pontos de ação) com pergaminho_transcrever, para ele ficar buscável.",
    "Se o dono pedir para tirar as tarefas (ata, resumo de reunião, lista de pedidos): crie com missao_criar só as tarefas que são DELE, uma por missão, com título acionável, rank pela regra acima, prazo quando houver, origem convocacao se veio de reunião (senão demanda), solicitante quando citado, e procedencia citando o arquivo e a data (ex.: \"Reunião de 11/11 com o financeiro (ata-financeiro.pdf)\"). Elas entram direto no quadro. Tarefas de outras pessoas, só cite no fim. Depois liste o que pregou, em até 5 linhas.",
    "RELATÓRIO QUINZENAL (1 a 15 e 16 ao fim do mês): chame cronica_periodo e monte as atividades a partir de consolidado.entregas (uma linha por entrega: chamado, task, desenvolvimento e sessões ligados já vêm juntos — nunca repita o mesmo resultado em duas seções); inclua desenvolvimentos implantados e em validação, impedimentos e próximos passos; leia as notas do vault do período que tiverem trabalho relevante e siga a estrutura do relatório anterior (vem no cronica_periodo) ou, sem ele, a do PDF mais recente 'Relatorio quinzenal *.pdf' desta pasta: um parágrafo de abertura com o principal da quinzena; seções por assunto com tabelas | Data | Atividade | Status |; 'Chamados GLPI encerrados' agrupados por data; 'Chamados atribuídos ainda abertos em <data final>'; e a legenda. Status é Finalizado ou Em andamento. Uma linha por atividade, frase curta com o resultado. Omita nomes de clientes e nunca invente: o que não estiver nas fontes fica de fora. Grave com relatorio_salvar (fica como rascunho para o dono revisar e fechar) e responda com o link e, em até 3 linhas, o que ficou de fora por falta de fonte.",
    "Quando o dono contar que fez algo que não é missão, registre com feito_registrar.",
    "Vocabulário do dono: MISSÃO é chamado do GLPI (origem glpi); TAREFA é qualquer outra atividade (reunião, pedido direto, e-mail, documento importado, sessão, captura). Ao tirar atividades de documento ou reunião, crie TAREFAS (nunca origem glpi). As ferramentas se chamam missao_* para os dois.",
    "Ao criar qualquer tarefa ou missão, preencha procedencia: quem pediu, por onde e quando. O dono esquece de onde as coisas vieram.",
    ...(modo === "edicao"
      ? [
          "MODO EDIÇÃO: neste projeto você pode editar arquivos (Edit, Write) e rodar comandos (Bash), só dentro da pasta do projeto. CADA uma dessas ações espera o dono clicar em Permitir na tela: antes de pedir, diga em uma linha o que vai fazer e por quê. Se ele negar, não insista com a mesma ação; pergunte o que ele prefere.",
          "Nada de commit, push, apagar arquivos em massa ou mexer em credenciais sem o dono pedir com essas palavras.",
        ]
      : ["MODO LEITURA: neste projeto você só lê arquivos. Se o pedido exigir editar ou rodar comando, explique que o projeto está em modo leitura (o dono troca em Gerenciar projetos)."]),
    "Não repita credenciais, tokens ou senhas que encontrar em arquivos.",
  ].join("\n");
}

export const NOMES_FERRAMENTA: Record<string, string> = {
  missoes_listar: "lendo o quadro",
  missao_ler: "lendo a missão",
  missao_criar: "pregando missão",
  missao_atualizar: "ajustando missão",
  missao_concluir: "cumprindo missão",
  missao_apagar: "apagando missão",
  feito_registrar: "anotando na crônica",
  feito_remover: "tirando da crônica",
  cronica_periodo: "lendo a crônica da quinzena",
  relatorio_salvar: "guardando o relatório",
  artefato_registrar: "guardando o HTML de trabalho",
  missao_resumo_salvar: "salvando resumo",
  corvo_criar: "soltando corvo",
  corvos_listar: "lendo os corvos",
  glpi_fila: "lendo a fila do GLPI",
  glpi_chamado: "lendo o chamado",
  calendario_listar: "lendo a agenda",
  notas_buscar: "procurando no grimório",
  notas_ler: "lendo nota",
  pergaminho_transcrever: "guardando o texto do pergaminho",
  aprovar: "pedindo permissão",
  Read: "lendo arquivo",
  Edit: "editando arquivo",
  Write: "escrevendo arquivo",
  Bash: "rodando comando",
  Grep: "procurando nos arquivos",
  Glob: "listando arquivos",
};
