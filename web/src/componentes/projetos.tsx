"use client";

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

// Projetos e sessões de agente que a tela conhece (vêm do servidor no layout do painel) e o
// projeto ativo de cada guilda, guardado neste navegador. O servidor confere tudo de novo.

export type SessaoBarra = { id: number; titulo: string; provedor: "claude-code" | "codex"; ultimoUso: string };
export type ProjetoBarra = { id: number; nome: string; descricao: string | null; modo: "leitura" | "edicao"; agentePadrao: "claude-code" | "codex"; sessoes: SessaoBarra[] };
export type GuildaBarra = { slug: string; nome: string; brasao: string; projetos: ProjetoBarra[] };
export type DadosBarra = { guildas: GuildaBarra[] };

const Contexto = createContext<DadosBarra>({ guildas: [] });

export function ProvedorProjetos({ valor, children }: { valor: DadosBarra; children: React.ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useProjetos(): DadosBarra {
  return useContext(Contexto);
}

// ---- projeto ativo (por guilda, neste navegador) ----

const EVENTO_PROJETO = "gb:projeto";
const chave = (guilda: string) => `gb-projeto-${guilda}`;

function lerAtivo(guilda: string): number | null {
  try {
    const v = Number(localStorage.getItem(chave(guilda)));
    return Number.isInteger(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function assinar(avisar: () => void) {
  window.addEventListener(EVENTO_PROJETO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO_PROJETO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

export function escolherProjeto(guilda: string, id: number) {
  try {
    localStorage.setItem(chave(guilda), String(id));
  } catch {}
  window.dispatchEvent(new Event(EVENTO_PROJETO));
}

/** Projeto ativo da guilda: o escolhido neste navegador, se ainda existe; senão o primeiro. */
export function useProjetoAtivo(guilda: string): ProjetoBarra | null {
  const { guildas } = useProjetos();
  const escolhido = useSyncExternalStore(
    assinar,
    useCallback(() => lerAtivo(guilda), [guilda]),
    () => null,
  );
  const lista = guildas.find((g) => g.slug === guilda)?.projetos ?? [];
  return lista.find((p) => p.id === escolhido) ?? lista[0] ?? null;
}

// ---- abrir conversa no escriba ----

/** A gaveta do escriba escuta: abre na conversa pedida (sessaoId null = conversa nova no projeto). */
export const EVENTO_ABRIR_CONVERSA = "gb:escriba-abrir";
export type PedidoConversa = { projetoId: number; sessaoId: number | null; titulo?: string };

export function abrirConversa(p: PedidoConversa) {
  window.dispatchEvent(new CustomEvent<PedidoConversa>(EVENTO_ABRIR_CONVERSA, { detail: p }));
}
