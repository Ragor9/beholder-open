"use client";

import { useState, useTransition } from "react";
import { aceitarSugestaoAcao, ignorarSugestaoAcao } from "@/app/acoes";
import { useAcesso } from "@/componentes/acesso";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Selo } from "@/componentes/selo";
import { Botao, Icone } from "@/componentes/ui/basicos";
import type { MissaoVista } from "@/lib/vistas";

/** Sugestões esperando aceite (do escriba ou, de antes do D-37, do GLPI): só entram com aceite. */
export function Sugestoes({ guilda, sugestoes }: { guilda: string; sugestoes: MissaoVista[] }) {
  const { pode } = useAcesso();
  const editar = pode("missoes.editar");
  const [pendente, iniciar] = useTransition();
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const LIMITE = 5;
  const visiveis = mostrarTodas ? sugestoes : sugestoes.slice(0, LIMITE);

  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">
          Sugestões
          <span className="ui-contador">{sugestoes.length}</span>
        </h2>
      </div>
      {sugestoes.length > 0 && (
        <div className="ui-lista ui-lista--caixa">
          {visiveis.map((m) => (
            <div key={m.id} className="ui-linha ui-linha--com-acoes">
              <Selo rank={m.rank} />
              <span className="flex flex-col min-w-0">
                <span className="ui-linha__titulo">
                  <LinkQuadro href={`/${guilda}/missao/${m.id}`}>{m.titulo}</LinkQuadro>
                </span>
                <span className="ui-linha__meta">{m.contexto}</span>
              </span>
              {editar && (
                <span className="ui-linha__acoes">
                  <Botao compacto variante="primario" disabled={pendente} onClick={() => iniciar(() => aceitarSugestaoAcao(guilda, m.id))}>
                    Aceitar
                  </Botao>
                  <Botao compacto variante="sutil" disabled={pendente} onClick={() => iniciar(() => ignorarSugestaoAcao(guilda, m.id))}>
                    Ignorar
                  </Botao>
                </span>
              )}
            </div>
          ))}
          {sugestoes.length > LIMITE && (
            <button type="button" className="ui-linha ui-linha--densa" onClick={() => setMostrarTodas((v) => !v)}>
              <Icone nome={mostrarTodas ? "acima" : "abaixo"} tamanho={14} className="ui-texto-3" />
              <span className="ui-linha__meta">{mostrarTodas ? "Mostrar só as primeiras" : `Mostrar as outras ${sugestoes.length - LIMITE}`}</span>
              <span />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
