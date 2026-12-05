"use client";

import { useState, useTransition } from "react";
import { moverParaPrioridadeAcao, mudarStatusAcao } from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { nomeRank } from "@/componentes/selo";
import { BotaoIcone } from "@/componentes/ui/basicos";
import { Menu } from "@/componentes/ui/interativos";
import { RANKS, type Rank } from "@/db/schema";
import { INFO_STATUS, STATUS_ABERTOS, type StatusAberto } from "@/lib/status";
import { TIPO_ARRASTE } from "./chamados-glpi";

const primeiraMaiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Menu "⋯" do card de task: troca andamento e prioridade sem controles visíveis em cada card.
 * Arrastar continua valendo; isto é o caminho pelo teclado e pelo celular.
 */
export function MenuCard({ guilda, id, status, rank, titulo }: { guilda: string; id: number; status: StatusAberto; rank: Rank; titulo: string }) {
  const { pode } = useAcesso();
  const [pendente, iniciar] = useTransition();
  if (!pode("missoes.editar")) return null;
  return (
    <Menu
      itens={[
        { tipo: "grupo", rotulo: "Andamento" },
        ...STATUS_ABERTOS.map((s) => ({
          rotulo: INFO_STATUS[s].rotulo,
          icone: INFO_STATUS[s].icone,
          marcado: s === status,
          desligado: pendente || s === status,
          aoEscolher: () => iniciar(() => mudarStatusAcao(guilda, id, s)),
        })),
        { tipo: "separador" },
        { tipo: "grupo", rotulo: "Prioridade" },
        ...RANKS.map((r) => ({
          rotulo: primeiraMaiuscula(nomeRank(r)),
          marcado: r === rank,
          desligado: pendente || r === rank,
          aoEscolher: () => iniciar(() => moverParaPrioridadeAcao(guilda, id, r)),
        })),
      ]}
      gatilho={(p) => <BotaoIcone icone="reticencias" rotulo={`Ações de “${titulo}”`} compacto dica={false} {...p} />}
    />
  );
}

/** Lista de uma prioridade que aceita um card solto: troca o rank (e tira do atendimento, se estava). */
export function ListaPrioridade({ guilda, rank, className, children }: { guilda: string; rank: Rank; className?: string; children: React.ReactNode }) {
  const { pode } = useAcesso();
  const [sobre, setSobre] = useState(false);
  const [, iniciar] = useTransition();
  if (!pode("missoes.editar")) return <div className={className}>{children}</div>;
  return (
    <div
      className={className}
      data-sobre={sobre || undefined}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(TIPO_ARRASTE)) {
          e.preventDefault();
          setSobre(true);
        }
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        setSobre(false);
        const id = Number(e.dataTransfer.getData(TIPO_ARRASTE));
        if (Number.isInteger(id) && id > 0) {
          e.preventDefault();
          iniciar(() => moverParaPrioridadeAcao(guilda, id, rank));
        }
      }}
    >
      {children}
    </div>
  );
}
