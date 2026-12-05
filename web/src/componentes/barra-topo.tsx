"use client";

import { useParams } from "next/navigation";
import { Marca } from "./marca";
import { IconLayoutSidebar } from "@tabler/icons-react";
import { guildaPorSlug } from "@/lib/guildas";
import { EVENTO_BARRA } from "./barra-lateral";
import { BotoesTopo } from "./botoes-topo";
import { useProjetoAtivo } from "./projetos";

/** Barra de madeira (componente BarraTopo do design system). As guildas ficam na barra lateral. */
export function BarraTopo({ contador }: { contador: React.ReactNode }) {
  const { guilda } = useParams<{ guilda: string }>();
  const nome = guildaPorSlug(guilda)?.nome ?? guilda;
  const projeto = useProjetoAtivo(guilda);
  return (
    <header
      className="gb-barra sticky z-20"
      style={{ top: "env(safe-area-inset-top, 0px)", paddingLeft: "max(16px, env(safe-area-inset-left, 0px))", paddingRight: "max(16px, env(safe-area-inset-right, 0px))" }}
    >
      <button
        type="button"
        className="gb-barra__icone"
        aria-label="Espaços de trabalho e projetos"
        title="Espaços de trabalho e projetos"
        onClick={() => window.dispatchEvent(new Event(EVENTO_BARRA))}
      >
        <IconLayoutSidebar size={20} stroke={1.75} aria-hidden />
      </button>
      <span className="gb-barra__marca flex items-center gap-2 min-w-0">
        <Marca />
        <span
          className="hidden md:inline truncate"
          style={{ font: "400 12px/16px var(--font-texto)", color: "var(--madeira-texto)" }}
          title={projeto ? `${nome} · ${projeto.nome}` : nome}
        >
          {nome}
          {projeto && <> · {projeto.nome}</>}
        </span>
      </span>
      <span className="gb-barra__contador hidden sm:inline">{contador}</span>
      <BotoesTopo />
    </header>
  );
}
