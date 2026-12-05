import { LinkQuadro as Link } from "@/componentes/link-quadro";
import { Suspense } from "react";
import { connection } from "next/server";
import { GrafoNotas } from "@/componentes/grafo-notas";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { grafoDoVault, vaultDisponivel } from "@/lib/vault";

export function PaginaMapa({ params }: PageProps<"/[guilda]/grimorio/mapa">) {
  return (
    <>
      <div className="flex items-center gap-3">
        <h1 className="gb-rotulo m-0 mr-auto" style={{ fontSize: 16, lineHeight: "22px" }}>Mapa do conhecimento</h1>
        <Suspense fallback={null}>
          <Voltar params={params} />
        </Suspense>
      </div>
      <Suspense fallback={<p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Desenhando o mapa…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </>
  );
}

export async function Voltar({ params }: { params: PageProps<"/[guilda]/grimorio/mapa">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("grimorio.ver");
  return (
    <Link href={`/${guilda}/grimorio`} className="apoio" style={{ color: "var(--tinta-2)" }}>
      Ver em lista
    </Link>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]/grimorio/mapa">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("grimorio.ver");
  await connection();
  if (!(await vaultDisponivel(guilda))) {
    return <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Este espaço de trabalho ainda não tem vault do Obsidian configurado.</p>;
  }
  const grafo = await grafoDoVault(guilda);
  return <GrafoNotas grafo={grafo} guilda={guilda} altura="tela" />;
}
