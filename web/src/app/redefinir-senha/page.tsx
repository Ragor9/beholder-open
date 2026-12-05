import { Marca } from "@/componentes/marca";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { recuperacaoValida } from "@/lib/acesso";
import { FormRedefinir } from "./formulario";

export const metadata = { title: "Nova senha · Beholder" };

export default function PaginaRedefinir({ searchParams }: PageProps<"/redefinir-senha">) {
  return (
    <main className="flex-1 flex items-center justify-center p-4" style={{ background: "var(--pergaminho)" }}>
      <div className="gb-cartao w-full flex flex-col gap-4" style={{ maxWidth: 400 }}>
        <span className="gb-barra__marca text-center" style={{ color: "var(--tinta)" }}><Marca /></span>
        <Suspense fallback={null}>
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/redefinir-senha">["searchParams"] }) {
  await connection();
  const t = (await searchParams).t;
  const token = typeof t === "string" ? t : "";
  if (!(await recuperacaoValida(token))) {
    return (
      <div className="flex flex-col gap-3">
        <p className="corpo m-0" style={{ fontWeight: 500 }}>Link vencido ou já usado</p>
        <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>O link de recuperação vale por 30 minutos e uma vez só. Peça outro.</p>
        <Link href="/recuperar" className="gb-botao gb-botao--primario text-center">Pedir outro link</Link>
      </div>
    );
  }
  return <FormRedefinir token={token} />;
}
