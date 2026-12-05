import { FormQuadro, LinkQuadro as Link } from "@/componentes/link-quadro";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListaNotas } from "@/componentes/lista-notas";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { buscarNotas, notasRecentes, vaultDisponivel } from "@/lib/vault";

export function PaginaGrimorio({ params, searchParams }: PageProps<"/[guilda]/grimorio">) {
  return (
    <>
      <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>Conhecimento</h1>
      <Suspense fallback={<p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Abrindo o conhecimento…</p>}>
        <Conteudo params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

export async function Conteudo({
  params,
  searchParams,
}: {
  params: PageProps<"/[guilda]/grimorio">["params"];
  searchParams: PageProps<"/[guilda]/grimorio">["searchParams"];
}) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("grimorio.ver");
  const sp = await searchParams;
  await connection();
  if (!(await vaultDisponivel(guilda))) {
    return (
      <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
        Este espaço de trabalho ainda não tem vault do Obsidian configurado (GUILDBOARD_VAULT_{guilda.toUpperCase().replace(/-/g, "_")}).
      </p>
    );
  }
  const q = typeof sp.q === "string" ? sp.q.slice(0, 120) : "";
  const achados = q ? await buscarNotas(guilda, q, 30) : await notasRecentes(guilda, 12);

  return (
    <>
      <FormQuadro className="flex gap-2" action={`/${guilda}/grimorio`}>
        <label htmlFor="busca-notas" className="so-leitor">Buscar no vault</label>
        <input id="busca-notas" name="q" defaultValue={q} className="gb-captura flex-1" placeholder="Buscar nas notas: termo, KB, número do chamado…" autoComplete="off" />
        <button type="submit" className="gb-botao gb-botao--primario">Buscar</button>
        <Link href={`/${guilda}/grimorio/mapa`} className="gb-botao">Ver mapa</Link>
      </FormQuadro>
      <section className="flex flex-col gap-2">
        <h2 className="gb-rotulo m-0">{q ? `${achados.length} ${achados.length === 1 ? "nota" : "notas"} para "${q}"` : "Mexidas por último"}</h2>
        {achados.length === 0 ? (
          <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Nenhuma nota com todos esses termos. Tente menos palavras.</p>
        ) : (
          <ListaNotas guilda={guilda} notas={achados} />
        )}
      </section>
    </>
  );
}
