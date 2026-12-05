// Papéis e permissões. Módulo puro: a tela usa para esconder o que não cabe; o servidor usa
// para recusar (src/lib/acesso.ts). Esconder botão é conforto; a trava é a do servidor.

import type { Papel } from "@/db/schema";

export const PERMISSOES = [
  // ver
  "painel.ver", // Salão, Quadro, ficha da missão (resumo e procedência)
  "cronica.ver", // Crônica e relatórios
  "calendario.ver",
  "grimorio.ver", // notas do vault e pergaminhos
  "corvos.ver",
  "evidencias.ver", // linha do tempo e anexos dos chamados (dados pessoais)
  "notas.ver", // anotações pessoais da missão
  "briefing.ver",
  "projetos.ver", // nomes dos projetos na barra lateral
  // fazer
  "missoes.editar",
  "corvos.editar",
  "cronica.editar",
  "escriba.usar", // escriba, agentes, anexos
  "terminal.usar", // terminal de verdade (PowerShell) no console: controla a máquina, só o administrador
  "glpi.sincronizar",
  "contas.gerir", // agenda e outras contas conectadas
  "usuarios.gerir",
  "projetos.gerir", // criar, editar, arquivar projetos (pastas onde os agentes trabalham)
  "avisos.receber",
] as const;

export type Permissao = (typeof PERMISSOES)[number];

/**
 * O visualizador acompanha sem interferir. O que ele vê está aqui, num lugar só: a decisão
 * de mostrar Calendário, Grimório ou evidências é do dono (PLANO-V2 §10, item 4).
 */
export const PERMISSOES_DO_PAPEL: Record<Papel, readonly Permissao[]> = {
  administrador: PERMISSOES,
  visualizador: ["painel.ver", "cronica.ver", "projetos.ver"],
};

export const NOME_PAPEL: Record<Papel, string> = {
  administrador: "Administrador",
  visualizador: "Visualizador",
};

export function pode(papel: Papel | null | undefined, p: Permissao): boolean {
  return !!papel && PERMISSOES_DO_PAPEL[papel].includes(p);
}
