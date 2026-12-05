import type { Missao, Origem, Status } from "@/db/schema";

/**
 * Missão = chamado do GLPI. Tarefa = qualquer outra atividade (reunião, pedido direto, e-mail,
 * sessão do Claude, documento importado, captura). Decorre da origem: não há campo separado.
 */
export type Tipo = "missao" | "tarefa";
export const tipoDe = (origem: Origem): Tipo => (origem === "glpi" ? "missao" : "tarefa");
export const NOME_TIPO: Record<Tipo, string> = { missao: "Chamado", tarefa: "Task" };

export const NOME_ORIGEM: Record<Origem, string> = {
  glpi: "chamado",
  demanda: "demanda direta",
  email: "e-mail",
  convocacao: "reunião",
  propria: "própria",
  issue: "issue",
  captura: "capturada",
};

export const NOME_STATUS: Record<Status, string> = {
  a_fazer: "em fila",
  em_curso: "em atendimento",
  aguardando: "aguardando retorno",
  aguardando_usuario: "aguardando usuário",
  cumprida: "concluída",
  sugerida: "sugerida",
  ignorada: "ignorada",
};

/** Linha curta de contexto: "GLPI #5201 · financeiro". */
export function contexto(m: Pick<Missao, "origem" | "vinculo" | "area" | "solicitante" | "triagem">): string {
  const partes: string[] = [];
  if (m.origem === "glpi" && m.vinculo) partes.push(`GLPI #${m.vinculo.replace(/^#/, "")}`);
  else if (m.origem === "issue" && m.vinculo) partes.push(`issue #${m.vinculo.replace(/^#/, "")}`);
  else partes.push(NOME_ORIGEM[m.origem]);
  if (m.solicitante) partes.push(m.solicitante);
  // no GLPI, a área diz de quem é a vez: "atribuído a você" ou "fila sem técnico"
  if (m.area && (m.origem === "glpi" || !m.solicitante)) partes.push(m.area);
  if (m.triagem) partes.push("triagem do escriba");
  return partes.join(" · ");
}

const FUSO = "America/Sao_Paulo";
const diaHora = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    .format(d)
    .replace(", ", " às ");

/**
 * De onde a missão veio, em uma frase. Usa o que foi anotado (procedencia); sem anotação,
 * monta com o que o painel sabe. `anotada` diz se alguém registrou a origem de verdade.
 */
export function procedenciaDe(
  m: Pick<Missao, "origem" | "vinculo" | "area" | "solicitante" | "canal" | "procedencia" | "criadaEm">,
): { texto: string; anotada: boolean } {
  if (m.procedencia) return { texto: m.procedencia, anotada: true };
  const quando = diaHora(m.criadaEm);
  const quem = [m.solicitante, m.canal].filter(Boolean).join(", ");
  if (m.origem === "glpi" && m.vinculo) {
    return { texto: `Chamado #${m.vinculo.replace(/^#/, "")} do GLPI${m.solicitante ? `, aberto por ${m.solicitante}` : ""}. Entrou no painel em ${quando}.`, anotada: true };
  }
  if (m.vinculo?.startsWith("sessão ")) {
    return { texto: `Sessão do Claude Code ${m.vinculo.slice(7)}. Entrou no painel em ${quando}.`, anotada: true };
  }
  if (m.origem === "captura") return { texto: `Capturada no painel em ${quando}${quem ? `, ${quem}` : ""}.`, anotada: Boolean(quem) };
  return { texto: `${NOME_ORIGEM[m.origem]}${quem ? `: ${quem}` : ""}. Pregada em ${quando}.`, anotada: Boolean(quem) };
}
