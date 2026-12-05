import { Icone } from "@/componentes/ui/basicos";
import { LinhaLink } from "@/componentes/ui/navegacao";
import { dataHora } from "@/lib/tempo";
import type { Achado } from "@/lib/vault";

/** Lista de notas do vault: título, pasta, quando mudou e um trecho. */
export function ListaNotas({ guilda, notas, compacta = false }: { guilda: string; notas: Achado[]; compacta?: boolean }) {
  return (
    <div className="ui-lista ui-lista--caixa">
      {notas.map((n) => (
        <LinhaLink
          key={n.caminho}
          densa={compacta}
          href={`/${guilda}/grimorio/nota?c=${encodeURIComponent(n.caminho)}`}
          inicio={<Icone nome="grimorio" tamanho={16} className="ui-texto-3" />}
          titulo={n.titulo}
          meta={
            compacta ? (
              `${n.pasta || "raiz"} · ${dataHora(n.modificadaEm)}`
            ) : (
              <>
                {n.pasta || "raiz"} · {n.trecho}
              </>
            )
          }
          fim={compacta ? undefined : dataHora(n.modificadaEm)}
        />
      ))}
    </div>
  );
}
