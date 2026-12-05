"use client";

import { useParams, usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { assinarRecolhida, lerRecolhida } from "../barra-lateral";
import { EVENTO_MESA_ESTADO, type EstadoMesa } from "./eventos";
import "./casca.css";

// Moldura do app (redesign R1, direção Fluent da Guilda). No computador: barra de título, trilho à
// esquerda, conteúdo e barra de status. No celular: as barras de sempre. A guilda marca o destaque
// (data-guilda) e o trilho recolhido muda a largura (--gb-trilho-l, usada pela gaveta do escriba).

export function Casca({ children }: { children: ReactNode }) {
  const { guilda } = useParams<{ guilda: string }>();
  const recolhido = useSyncExternalStore(assinarRecolhida, lerRecolhida, () => false);
  const naMesa = usePathname().endsWith("/mesa");
  return (
    <div className={`gb-casca${naMesa ? " gb-casca--mesa" : ""}`} data-guilda={guilda} data-trilho={recolhido ? "recolhido" : "aberto"}>
      {children}
    </div>
  );
}

/** O que a mesa tem aberto agora (vazio fora da mesa). */
export function useEstadoMesa(): EstadoMesa {
  const [estado, setEstado] = useState<EstadoMesa>({ abertos: [], ativo: null });
  const naMesa = usePathname().endsWith("/mesa");
  useEffect(() => {
    const ouvir = (e: Event) => setEstado((e as CustomEvent<EstadoMesa>).detail);
    window.addEventListener(EVENTO_MESA_ESTADO, ouvir);
    return () => window.removeEventListener(EVENTO_MESA_ESTADO, ouvir);
  }, []);
  return naMesa ? estado : { abertos: [], ativo: null };
}

export const useNaMesa = () => usePathname().endsWith("/mesa");
