import { LinkQuadro } from "@/componentes/link-quadro";
import type { DestinoChamado } from "@/lib/chamados";
import { ehAberto, INFO_STATUS } from "@/lib/status";

export type Resultado = { destinos: DestinoChamado[]; pedidos: number[] };

export function ResultadoAcompanhar({ guilda, destinos, pedidos }: Resultado & { guilda: string }) {
  const ausentes = pedidos.filter((n) => !destinos.some((d) => d.numero === n));
  return (
    <div role="status" className="ui-legenda">
      {destinos.map((d) => (
        <div key={d.numero}>
          #{d.numero} · {ehAberto(d.status) ? `Meu acompanhamento → ${INFO_STATUS[d.status].rotulo}` : "Concluídos"} ·{" "}
          <LinkQuadro href={`/${guilda}/missao/${d.id}`}>Abrir card</LinkQuadro>
        </div>
      ))}
      {ausentes.length > 0 && <p>A busca atual já não inclui {ausentes.map((n) => "#" + n).join(", ")}. Atualize a lista para conferir.</p>}
    </div>
  );
}
