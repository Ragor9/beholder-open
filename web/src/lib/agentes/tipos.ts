// Contrato único de agente (PLANO-V2 §5.2). Claude Code hoje; Codex na etapa 5; outros depois.

import type { Provedor } from "@/db/schema";

export type EventoAgente =
  /** id da conversa no provedor: é o que retoma depois */
  | { t: "sessao"; id: string }
  | { t: "texto"; v: string }
  | { t: "ferramenta"; nome: string; rotulo: string; detalhe?: string }
  | { t: "uso"; modelo: string; entrada: number; saida: number; cacheLeitura: number; cacheCriacao: number; custoEquivUsd?: number }
  | { t: "limite"; janela: string; utilizacao: number | null; renovaEm: string | null; estado?: string }
  | { t: "fim"; erro?: string };

export type PedidoAgente = {
  guilda: string;
  /** número da execução (as aprovações e o MCP se ligam a ela) */
  execucaoId: number;
  projeto: { nome: string; pasta: string; modo: "leitura" | "edicao" } | null;
  /** id da conversa no provedor, para retomar (null = conversa nova) */
  modelo?: string | null;
  sessaoExterna: string | null;
  mensagem: string;
  sinal: AbortSignal;
};

export interface ProvedorAgente {
  id: Provedor | "falso";
  rotulo: string;
  executar(p: PedidoAgente, emitir: (e: EventoAgente) => void): Promise<void>;
}
