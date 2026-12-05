"use client";

import { useSyncExternalStore } from "react";
import type { Briefing } from "@/lib/briefing";
import { LinkQuadro } from "./link-quadro";
import { BotaoIcone, Icone } from "./ui/basicos";

// Briefing no Salão: uma linha de resumo, recolhida; abre os detalhes; some no dia em que é dispensado.

const EVENTO = "gb:briefing";
const assinar = (avisar: () => void) => {
  window.addEventListener(EVENTO, avisar);
  return () => window.removeEventListener(EVENTO, avisar);
};

export function CartaoBriefing({ briefing, dia }: { briefing: Briefing; dia: string }) {
  const chave = `gb-briefing-${briefing.tipo}-${dia}`;
  const dispensado = useSyncExternalStore(
    assinar,
    () => {
      try {
        return localStorage.getItem(chave) === "1";
      } catch {
        return false;
      }
    },
    () => true, // no servidor não desenha: evita piscar o briefing já dispensado
  );
  if (dispensado) return null;

  return (
    <details className="ui-cartao" style={{ padding: 0 }}>
      <summary className="flex items-center gap-3 cursor-pointer list-none" style={{ padding: "10px 12px" }}>
        <Icone nome={briefing.tipo === "manha" ? "sol" : "lua"} className="ui-texto-2" />
        <span className="flex-1 min-w-0">
          <span className="ui-forte block">{briefing.titulo}</span>
          <span className="ui-legenda block">{briefing.resumo}</span>
        </span>
        <BotaoIcone
          icone="fechar"
          rotulo="Dispensar por hoje"
          compacto
          onClick={(e) => {
            e.preventDefault();
            try {
              localStorage.setItem(chave, "1");
            } catch {}
            window.dispatchEvent(new Event(EVENTO));
          }}
        />
      </summary>
      <div className="flex flex-col gap-4" style={{ padding: "4px 16px 16px 44px" }}>
        {briefing.secoes.map((s) => (
          <section key={s.titulo} className="ui-grupo" style={{ gap: 4 }}>
            <h3 className="ui-secao">{s.titulo}</h3>
            <ul className="m-0 p-0 list-none flex flex-col gap-1">
              {s.itens.map((it, i) => (
                <li key={i} style={{ color: it.alerta ? "var(--gb-perigo)" : "var(--gb-texto)", fontSize: 13, lineHeight: "18px" }}>
                  {it.href ? (
                    it.href.startsWith("http") ? (
                      <a href={it.href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                        {it.texto}
                      </a>
                    ) : (
                      <LinkQuadro href={it.href} className="underline underline-offset-4">
                        {it.texto}
                      </LinkQuadro>
                    )
                  ) : (
                    it.texto
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}
