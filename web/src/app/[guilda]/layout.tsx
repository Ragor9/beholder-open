import { GUILDAS } from "@/lib/guildas";

// As guildas são conhecidas de antemão. A validação de uma guilda desconhecida
// fica em cada página (exigirGuilda), dentro do seu Suspense, para o layout não
// precisar esperar pelos parâmetros da URL.
export function generateStaticParams() {
  return GUILDAS.map((g) => ({ guilda: g.slug }));
}

export default function LayoutGuilda({ children }: LayoutProps<"/[guilda]">) {
  return children;
}
