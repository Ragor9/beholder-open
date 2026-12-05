import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { contexto } from "@/componentes/rotulos";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { obterMissao } from "@/lib/missoes";
import { Jornada } from "./jornada";

export default function PaginaJornada({ params }: PageProps<"/[guilda]/jornada/[id]">) {
  return (
    <Suspense fallback={null}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/[guilda]/jornada/[id]">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("missoes.editar");
  const { id } = await params;
  await connection();
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  const achado = await obterMissao(guilda, n);
  if (!achado) notFound();
  const { missao: m } = achado;
  return <Jornada guilda={guilda} id={m.id} rank={m.rank} titulo={m.titulo} contexto={contexto(m)} />;
}
