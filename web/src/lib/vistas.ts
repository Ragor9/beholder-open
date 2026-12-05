import { contexto, tipoDe, type Tipo } from "@/componentes/rotulos";
import type { Missao, Rank, Status } from "@/db/schema";
import { STATUS_GLPI, glpiEncerrado } from "./status";
import { situacaoPrazo } from "./tempo";

/** O que uma tela de cliente precisa saber de uma missão (só dados simples). */
export type MissaoVista = {
  id: number;
  rank: Rank;
  titulo: string;
  contexto: string;
  prazo: string | null;
  atrasada: boolean;
  emCurso: boolean;
  status: Status;
  tipo: Tipo;
  /** Número do chamado no GLPI (só os de origem glpi). */
  numeroGlpi: number | null;
  /** Status do chamado no próprio GLPI, separado do andamento pessoal; null = ainda não conferido. */
  glpiStatus: number | null;
  glpiRotulo: string | null;
  glpiEncerrado: boolean;
  solicitante: string | null;
  /** Prazo em AAAA-MM-DD, para ordenar (o texto de `prazo` é só para mostrar). */
  prazoData: string | null;
  /** Dias inteiros desde a última atualização da missão (status, edição) — o "parado há" de quem espera. */
  paradoDias: number;
};

export function vista(m: Missao): MissaoVista {
  const p = situacaoPrazo(m.prazo);
  const n = m.origem === "glpi" ? Number((m.vinculo ?? "").replace(/^#/, "")) : null;
  return {
    id: m.id,
    rank: m.rank,
    titulo: m.titulo,
    contexto: contexto(m),
    prazo: p?.texto ?? null,
    atrasada: p?.atrasada ?? false,
    emCurso: m.status === "em_curso",
    status: m.status,
    tipo: tipoDe(m.origem),
    numeroGlpi: n && Number.isInteger(n) && n > 0 ? n : null,
    glpiStatus: m.glpiStatus,
    glpiRotulo: m.glpiStatus != null ? (STATUS_GLPI[m.glpiStatus] ?? null) : null,
    glpiEncerrado: glpiEncerrado(m.glpiStatus),
    solicitante: m.solicitante,
    prazoData: m.prazo ?? null,
    paradoDias: Math.max(0, Math.floor((Date.now() - new Date(m.atualizadaEm).getTime()) / 86_400_000)),
  };
}
