import { LinkQuadro } from "@/componentes/link-quadro";
import { Icone } from "@/componentes/ui/basicos";

/** Estado vazio do Calendário: diz o que falta e leva para ligar a agenda. */
export function SemConta({ guilda }: { guilda: string }) {
  return (
    <section className="ui-vazio ui-lista--caixa" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: 32 }}>
      <Icone nome="calendario" tamanho={28} className="ui-texto-3" />
      <strong className="ui-forte" style={{ color: "var(--gb-texto)" }}>
        Nenhuma agenda ligada
      </strong>
      <span>Ligue a agenda de trabalho deste espaço para ver as reuniões aqui e a próxima em Hoje.</span>
      <LinkQuadro className="ui-botao ui-botao--primario" href={`/${guilda}/contas`}>
        Ligar agenda
      </LinkQuadro>
    </section>
  );
}
