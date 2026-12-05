import { Emblema, Icone } from "@/componentes/ui/basicos";
import { chamadoCompleto, STATUS_GLPI, type Lancamento } from "@/lib/glpi";
import { dataHora } from "@/lib/tempo";

const ROTULO: Record<Lancamento["tipo"], string> = {
  abertura: "Abertura",
  acompanhamento: "Acompanhamento",
  tarefa: "Tarefa",
  solucao: "Solução",
};

/** O chamado vinculado, lido do GLPI: situação, evidências e linha do tempo. */
export async function ChamadoGlpi({ numero, missaoId }: { numero: number; missaoId: number }) {
  let c;
  try {
    c = await chamadoCompleto(numero);
  } catch (e) {
    return (
      <section className="ui-grupo">
        <h2 className="ui-secao">Chamado {numero}</h2>
        <p className="ui-nota ui-nota--perigo m-0">
          <Icone nome="erro" tamanho={16} />
          Não consegui ler o chamado no GLPI: {e instanceof Error ? e.message : "erro desconhecido"}.
        </p>
      </section>
    );
  }

  const imagens = c.documentos.filter((d) => d.imagem);
  const outros = c.documentos.filter((d) => !d.imagem);
  const encerrado = c.status >= 5;

  return (
    <>
      <section className="ui-grupo">
        <div className="ui-grupo__topo">
          <h2 className="ui-secao">Chamado {numero}</h2>
          <Emblema tom={encerrado ? "perigo" : "destaque"}>{STATUS_GLPI[c.status] ?? `status ${c.status}`}</Emblema>
        </div>
        <dl className="ui-props">
          {c.requerentes.length > 0 && (
            <>
              <dt>Pedido por</dt>
              <dd>{c.requerentes.join(", ")}</dd>
            </>
          )}
          {c.categoria && (
            <>
              <dt>Categoria</dt>
              <dd>{c.categoria}</dd>
            </>
          )}
          {c.abertoEm && (
            <>
              <dt>Aberto</dt>
              <dd>{dataHora(c.abertoEm)}</dd>
            </>
          )}
        </dl>
      </section>

      <section className="ui-grupo">
        <h2 className="ui-secao">
          Evidências <span className="ui-contador">{c.documentos.length}</span>
        </h2>
        {c.documentos.length === 0 ? (
          <p className="ui-legenda m-0">O chamado não tem anexos.</p>
        ) : (
          <>
            {imagens.length > 0 && (
              <div className="ui-miniaturas">
                {imagens.map((d) => (
                  <a key={d.id} href={`/api/evidencia/${missaoId}/${d.id}`} target="_blank" rel="noreferrer" title={`Abrir ${d.nome}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- anexo servido pela rota própria, sem otimização */}
                    <img src={`/api/evidencia/${missaoId}/${d.id}`} alt={d.nome} loading="lazy" />
                  </a>
                ))}
              </div>
            )}
            {outros.length > 0 && (
              <div className="ui-lista ui-lista--caixa">
                {outros.map((d) => (
                  <a key={d.id} className="ui-linha ui-linha--densa" href={`/api/evidencia/${missaoId}/${d.id}`} target="_blank" rel="noreferrer">
                    <Icone nome="anexo" tamanho={16} className="ui-texto-3" />
                    <span className="ui-linha__titulo">{d.nome}</span>
                    <Icone nome="abrir" tamanho={14} className="ui-texto-3" />
                  </a>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <section className="ui-grupo">
        <h2 className="ui-secao">Linha do tempo do chamado</h2>
        <ol className="ui-tempo">
          {c.linha.map((l, i) => (
            <li key={i}>
              <span className="ui-tempo__quando">
                {l.data ? dataHora(l.data) : "sem data"} · {ROTULO[l.tipo]}
                {l.autor && ` · ${l.autor}`}
                {l.privado && " · privado"}
              </span>
              {l.texto && <LancamentoTexto texto={l.texto} />}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

/** Textos longos começam recolhidos: o primeiro trecho e "ler tudo". */
function LancamentoTexto({ texto }: { texto: string }) {
  if (texto.length <= 360) return <p className="ui-tempo__texto">{texto}</p>;
  return (
    <details>
      <summary className="gb-trecho cursor-pointer list-none">
        <span className="ui-tempo__texto">{texto.slice(0, 300).trimEnd()}… </span>
        <span className="ui-legenda underline underline-offset-4">ler tudo</span>
      </summary>
      <p className="ui-tempo__texto">{texto}</p>
    </details>
  );
}
