import { Conteudo } from "./tela";

export default function PaginaGlpi({ params, searchParams }: PageProps<"/[guilda]/glpi">) {
  return <Conteudo params={params} searchParams={searchParams} />;
}
