import { LinkQuadro as Link } from "@/componentes/link-quadro";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { Markdown, prepararObsidian } from "@/componentes/markdown";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { dataHora } from "@/lib/tempo";
import { GrafoNotas } from "@/componentes/grafo-notas";
import { grafoLocal, lerNota, mapaDeTitulos, pastaDoVault } from "@/lib/vault";

export function PaginaNota({ params, searchParams }: PageProps<"/[guilda]/grimorio/nota">) {
  return (
    <Suspense fallback={<p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Abrindo a nota…</p>}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}

export async function Conteudo({
  params,
  searchParams,
}: {
  params: PageProps<"/[guilda]/grimorio/nota">["params"];
  searchParams: PageProps<"/[guilda]/grimorio/nota">["searchParams"];
}) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("grimorio.ver");
  const sp = await searchParams;
  await connection();
  const caminho = typeof sp.c === "string" ? sp.c : "";
  const nota = caminho ? await lerNota(guilda, caminho) : null;
  if (!nota) notFound();
  const titulos = await mapaDeTitulos(guilda);
  const vault = pastaDoVault(guilda)?.split(/[\\/]/).pop() ?? "";
  const abrirNoObsidian = `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(nota.caminho.replace(/\.md$/i, ""))}`;

  return (
    <>
      <Link href={`/${guilda}/grimorio`} className="apoio no-underline" style={{ color: "var(--tinta-2)" }}>← Voltar ao conhecimento</Link>
      <header className="flex flex-col gap-1">
        <h1 className="missao-destaque m-0">{nota.titulo}</h1>
        <p className="mini m-0" style={{ color: "var(--tinta-3)" }}>
          {nota.pasta || "raiz"} · {nota.pergaminho ? "chegou" : "mudou"} em {dataHora(nota.modificadaEm)} ·{" "}
          {nota.pergaminho ? (
            <a href={`/api/pergaminho/${guilda}/${nota.pergaminho}`} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>abrir o arquivo original</a>
          ) : (
            <a href={abrirNoObsidian} style={{ color: "inherit" }}>abrir no Obsidian</a>
          )}
        </p>
      </header>
      <article className="gb-cartao">
        <Markdown texto={prepararObsidian(nota.texto)} guilda={guilda} titulos={titulos} />
      </article>
      <Suspense fallback={null}>
        <Ligacoes guilda={guilda} caminho={nota.caminho} />
      </Suspense>
    </>
  );
}

/** Grafo local: a nota e as vizinhas, como o "local graph" do Obsidian. */
async function Ligacoes({ guilda, caminho }: { guilda: string; caminho: string }) {
  const grafo = await grafoLocal(guilda, caminho);
  if (grafo.nos.length < 2) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="gb-rotulo m-0">Ligações · {grafo.nos.length - 1}</h2>
      <GrafoNotas grafo={grafo} guilda={guilda} foco={caminho} altura={320} local />
    </section>
  );
}
