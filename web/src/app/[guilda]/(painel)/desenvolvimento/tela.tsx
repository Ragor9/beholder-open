import { Suspense } from "react";
import { connection } from "next/server";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Emblema, Esqueleto, Icone } from "@/componentes/ui/basicos";
import { ETAPAS_DEV } from "@/db/schema";
import { exigirNaPagina } from "@/lib/acesso";
import { INFO_ETAPA, SECOES_DEV } from "@/lib/desenvolvimento-dados";
import { listarDesenvolvimentos } from "@/lib/desenvolvimento";
import { exigirGuilda } from "@/lib/guildas";
import { idade } from "@/lib/tempo";
import { CardDevArrastavel, ColunaEtapa, NovoDesenvolvimento } from "./partes";

// Área Desenvolvimento (D-38): entregas técnicas por etapa — levantamento, desenvolvimento,
// validação, pronto para implantação, implantado — com impedimentos à vista.

export function PaginaDesenvolvimento({ params }: PageProps<"/[guilda]/desenvolvimento">) {
  return (
    <Suspense
      fallback={
        <div className="ui-tela" aria-busy>
          <Esqueleto largura="40%" altura={28} />
          <Esqueleto altura={80} />
        </div>
      }
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]/desenvolvimento">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("painel.ver");
  await connection();
  const todos = await listarDesenvolvimentos(guilda);
  const total = SECOES_DEV.length;

  return (
    <div className="ui-tela">
      <div className="ui-tela__topo">
        <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>
          Desenvolvimento <span className="ui-contador">{todos.filter((d) => d.etapa !== "implantado").length}</span>
        </h1>
        <NovoDesenvolvimento guilda={guilda} />
      </div>
      {todos.length === 0 ? (
        <p className="ui-vazio ui-lista--caixa">
          Nenhuma entrega ainda. Crie uma aqui ou, na ficha de uma task, use “Virar desenvolvimento”.
        </p>
      ) : (
        <section aria-label="Entregas por etapa" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, alignItems: "start" }}>
          {ETAPAS_DEV.map((etapa) => {
            const daEtapa = todos.filter((d) => d.etapa === etapa);
            return (
              <div key={etapa} className="ui-grupo" style={{ minWidth: 0 }}>
                <h2 className="ui-secao" title={INFO_ETAPA[etapa].dica}>
                  {INFO_ETAPA[etapa].rotulo}
                  <span className="ui-contador">{daEtapa.length}</span>
                </h2>
                <ColunaEtapa guilda={guilda} etapa={etapa}>
                  {daEtapa.map((d) => {
                    const feitas = SECOES_DEV.filter((s) => d.secoes[s.chave]).length;
                    return (
                      <CardDevArrastavel key={d.id} id={d.id}>
                      <article className="ui-cartao" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                        <LinkQuadro href={`/${guilda}/desenvolvimento/${d.id}`} className="ui-linha__titulo no-underline hover:underline underline-offset-4">
                          {d.titulo}
                        </LinkQuadro>
                        <div className="ui-linha__meta flex flex-wrap items-center gap-1">
                          {d.impedimento && <Emblema tom="perigo">impedido</Emblema>}
                          <span title="Seções da documentação preenchidas">
                            <Icone nome="editar" tamanho={11} /> {feitas}/{total}
                          </span>
                          {d.repositorio && <span>· {d.repositorio}</span>}
                          <span>· {idade(d.atualizadoEm)}</span>
                        </div>
                      </article>
                      </CardDevArrastavel>
                    );
                  })}
                </ColunaEtapa>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
