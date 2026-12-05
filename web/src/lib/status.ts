// Estados de trabalho de uma missão/tarefa — uma definição só, usada pelo banco, pelas telas e pelo escriba.
// Valores internos estáveis (não exigem migração); os nomes que a pessoa vê vivem aqui.
//
//   em_curso           Em atendimento   estou trabalhando nisto agora
//   a_fazer            Em fila          aceita no quadro, ainda não comecei
//   aguardando         Aguardando retorno   dependo de terceiro (fornecedor, outro setor…)
//   aguardando_usuario Aguardando usuário   dependo de quem pediu (resposta, teste, acesso, aprovação)
//
// Fora do trabalho: cumprida (acabou), sugerida (chamado do GLPI esperando aceite) e ignorada.
import type { Status } from "@/db/schema";
import type { NomeIcone } from "@/componentes/ui/basicos";

export const STATUS_ABERTOS = ["em_curso", "a_fazer", "aguardando", "aguardando_usuario"] as const;
export type StatusAberto = (typeof STATUS_ABERTOS)[number];

/** Parados esperando alguém: ficam fora do "próximo a fazer" do Salão e do briefing. */
export const STATUS_ESPERA = ["aguardando", "aguardando_usuario"] as const satisfies readonly Status[];
export const emEspera = (s: Status): boolean => (STATUS_ESPERA as readonly Status[]).includes(s);
export const ehAberto = (s: Status): s is StatusAberto => (STATUS_ABERTOS as readonly Status[]).includes(s);

export type InfoStatus = { rotulo: string; slug: string; icone: NomeIcone; tom: "destaque" | "aviso" | undefined; dica: string };

export const INFO_STATUS: Record<StatusAberto, InfoStatus> = {
  em_curso: { rotulo: "Em atendimento", slug: "atendimento", icone: "tocar", tom: "destaque", dica: "Trabalhando nisto agora" },
  a_fazer: { rotulo: "Em fila", slug: "fila", icone: "historico", tom: undefined, dica: "Aceito, ainda não comecei" },
  aguardando: { rotulo: "Aguardando retorno", slug: "retorno", icone: "relogio", tom: "aviso", dica: "Depende de terceiro (fornecedor, outro setor)" },
  aguardando_usuario: { rotulo: "Aguardando usuário", slug: "usuario", icone: "pessoa", tom: "aviso", dica: "Depende de quem pediu (resposta, teste, acesso)" },
};

export const STATUS_POR_SLUG: Record<string, StatusAberto> = Object.fromEntries(STATUS_ABERTOS.map((s) => [INFO_STATUS[s].slug, s]));

/** Status dos chamados no GLPI (o do sistema, não o andamento pessoal). */
export const STATUS_GLPI: Record<number, string> = {
  1: "novo",
  2: "em atendimento (atribuído)",
  3: "em atendimento (planejado)",
  4: "pendente",
  5: "solucionado",
  6: "fechado",
};

/** Solucionado (5) ou fechado (6) no GLPI. */
export const glpiEncerrado = (s: number | null | undefined) => s != null && s >= 5;

/** Status "pendente" do chamado no GLPI. */
export const GLPI_PENDENTE = 4;

/**
 * O que a sincronia com o GLPI muda no status de trabalho de uma missão de chamado já aceita.
 * Age só quando o chamado MUDA de situação, para nunca atropelar o que a pessoa marcou:
 *  - passou a Pendente → Em fila ou Em atendimento viram Aguardando retorno;
 *  - saiu de Pendente → Aguardando retorno volta para Em fila (alguém respondeu).
 * Aguardando usuário, cumprida e as demais ficam como estão. Devolve null quando não há o que mudar.
 */
export function statusPeloGlpi(atual: Status, glpiAnterior: number | null, glpiAgora: number): StatusAberto | null {
  const estavaPendente = glpiAnterior === GLPI_PENDENTE;
  const estaPendente = glpiAgora === GLPI_PENDENTE;
  if (estaPendente && !estavaPendente && (atual === "a_fazer" || atual === "em_curso")) return "aguardando";
  if (!estaPendente && estavaPendente && atual === "aguardando") return "a_fazer";
  return null;
}
