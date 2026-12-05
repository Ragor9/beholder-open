"use client";

import { createContext, useContext, useMemo, useTransition } from "react";
import { verComoAcao } from "@/app/acoes";
import type { Papel } from "@/db/schema";
import { NOME_PAPEL, pode, type Permissao } from "@/lib/permissoes";

// Papel do usuário para a TELA esconder o que não cabe. Quem barra de verdade é o servidor
// (exigir() nas ações e rotas). Sem provedor, nada é permitido.

type Acesso = { papel: Papel | null; nome: string; login: string; simulando: boolean };

const Contexto = createContext<Acesso>({ papel: null, nome: "", login: "", simulando: false });

export function ProvedorAcesso({ valor, children }: { valor: Acesso; children: React.ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAcesso() {
  const a = useContext(Contexto);
  return useMemo(() => ({ ...a, pode: (p: Permissao) => pode(a.papel, p) }), [a]);
}

/** Aviso fixo enquanto o administrador vê o painel como outro papel, com o caminho de volta. */
export function AvisoSimulacao() {
  const { simulando, papel } = useAcesso();
  const [pendente, iniciar] = useTransition();
  if (!simulando || !papel) return null;
  return (
    <div
      role="status"
      className="mini flex items-center justify-center gap-3 px-4 py-1.5 flex-wrap"
      style={{ background: "var(--ouro)", color: "var(--madeira, #412402)" }}
    >
      <span>
        Você está vendo o Beholder como <strong>{NOME_PAPEL[papel]}</strong>.
      </span>
      <button
        type="button"
        className="gb-botao"
        style={{ padding: "2px 10px", minHeight: 0 }}
        disabled={pendente}
        onClick={() => iniciar(() => verComoAcao(null))}
      >
        Voltar a administrador
      </button>
    </div>
  );
}
