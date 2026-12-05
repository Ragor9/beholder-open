import { LinkQuadro } from "@/componentes/link-quadro";
import { sessoesDaAtividade } from "@/lib/sessoes-ia";
import { dataHora } from "@/lib/tempo";

/** Sessões de IA ligadas a uma atividade (D-39), para a ficha do chamado, da task ou da entrega. */
export async function SessoesRelacionadas({ guilda, tipo, alvoId }: { guilda: string; tipo: "missao" | "desenvolvimento"; alvoId: number }) {
  const lista = await sessoesDaAtividade(guilda, tipo, alvoId);
  if (!lista.length) return null;
  return (
    <section className="ui-grupo">
      <div className="ui-grupo__topo">
        <h2 className="ui-secao">
          Sessões de IA <span className="ui-contador">{lista.length}</span>
        </h2>
      </div>
      <div className="ui-lista ui-lista--caixa">
        {lista.map((s) => (
          <LinkQuadro key={s.id} href={`/${guilda}/sessoes/${s.id}`} className="ui-linha no-underline" style={{ color: "inherit" }}>
            <span className="ui-linha__meta">{s.provedor === "codex" ? "Codex" : "Claude"}</span>
            <span className="ui-linha__titulo">{s.titulo}</span>
            <span className="ui-linha__meta">{s.fim ? dataHora(s.fim) : ""}</span>
          </LinkQuadro>
        ))}
      </div>
    </section>
  );
}
