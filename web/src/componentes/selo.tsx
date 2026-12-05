import type { Rank } from "@/db/schema";

const NOMES: Record<Rank, string> = { S: "crítico", A: "alto", B: "médio", C: "baixo" };

export function nomeRank(rank: Rank) {
  return NOMES[rank];
}

/** Selo do rank: o único ornamento da linguagem Fluent da Guilda (estilo/ui.css). */
export function Selo({ rank, tamanho = "md" }: { rank: Rank; tamanho?: "sm" | "md" | "lg" }) {
  const t = tamanho === "lg" ? " ui-selo--g" : "";
  return (
    <span className={`ui-selo ui-selo--${rank.toLowerCase()}${t}`} role="img" aria-label={`Rank ${rank}, ${NOMES[rank]}`} title={`Rank ${rank} · ${NOMES[rank]}`}>
      {rank}
    </span>
  );
}
