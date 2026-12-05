"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { guildaPorSlug } from "@/lib/guildas-dados";
import { useProjetoAtivo } from "../projetos";

/** Onde a mesa põe o estado do salvamento (createPortal). */
export const ID_STATUS_MESA = "gb-status-mesa";

/** Barra de status (só no computador): o que antes ficava espalhado pelas telas. */
export function BarraStatus({ contador, glpi }: { contador: ReactNode; glpi: ReactNode }) {
  const { guilda } = useParams<{ guilda: string }>();
  const projeto = useProjetoAtivo(guilda);
  return (
    <footer className="gb-status">
      <span id={ID_STATUS_MESA} className="gb-status__mesa" />
      <span>{contador}</span>
      {glpi}
      <span className="gb-status__dir">
        {guildaPorSlug(guilda)?.nome ?? guilda}
        {projeto && ` · ${projeto.nome}${projeto.modo === "edicao" ? " (edição)" : ""}`}
      </span>
    </footer>
  );
}
