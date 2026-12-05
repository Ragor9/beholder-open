"use client";

// Peças de navegação que são links (as telas são montadas no servidor): dentro de um quadro da
// mesa, o LinkQuadro troca o que o quadro mostra; fora, navega como sempre.
import type { ReactNode } from "react";
import { LinkQuadro } from "../link-quadro";

export function AbasLink({ abas, rotulo }: { abas: { href: string; rotulo: string; contador?: number; ativa: boolean }[]; rotulo: string }) {
  return (
    <nav className="ui-abas" aria-label={rotulo}>
      {abas.map((a) => (
        <LinkQuadro key={a.href} href={a.href} className="ui-aba" aria-current={a.ativa ? "page" : undefined}>
          {a.rotulo}
          {a.contador != null && <span className="ui-contador">{a.contador}</span>}
        </LinkQuadro>
      ))}
    </nav>
  );
}

export function SegmentosLink({ opcoes, rotulo }: { opcoes: { href: string; rotulo: ReactNode; ativa: boolean; titulo?: string }[]; rotulo: string }) {
  return (
    <nav className="ui-segmentos" aria-label={rotulo}>
      {opcoes.map((o) => (
        <LinkQuadro key={o.href} href={o.href} className="ui-segmento" aria-current={o.ativa ? "true" : undefined} title={o.titulo}>
          {o.rotulo}
        </LinkQuadro>
      ))}
    </nav>
  );
}

/** Linha de lista que é um link inteiro. */
export function LinhaLink({
  href,
  inicio,
  titulo,
  meta,
  fim,
  fimPerigo,
  densa,
}: {
  href: string;
  inicio?: ReactNode;
  titulo: ReactNode;
  meta?: ReactNode;
  fim?: ReactNode;
  fimPerigo?: boolean;
  densa?: boolean;
}) {
  return (
    <LinkQuadro href={href} className={`ui-linha${densa ? " ui-linha--densa" : ""}`}>
      <span>{inicio}</span>
      <span className="flex flex-col min-w-0">
        <span className="ui-linha__titulo">{titulo}</span>
        {meta && <span className="ui-linha__meta">{meta}</span>}
      </span>
      <span className={`ui-linha__fim${fimPerigo ? " ui-linha__fim--perigo" : ""}`}>{fim}</span>
    </LinkQuadro>
  );
}
