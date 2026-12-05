import { Suspense } from "react";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { Vitrine } from "./vitrine";

// Vitrine da nova linguagem visual (redesign R0): todos os componentes base, nos dois temas e
// com o destaque de cada espaço de trabalho. Fica fora da moldura atual de propósito.

export const metadata = { title: "Estilo · Beholder" };

export default function PaginaEstilo({ params }: PageProps<"/[guilda]/estilo">) {
  return (
    <Suspense fallback={null}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/[guilda]/estilo">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("painel.ver");
  return <Vitrine guildaInicial={guilda} />;
}
