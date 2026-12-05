import { Marca } from "@/componentes/marca";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { prepararCodigoDeInstalacao, precisaConfigurar, usuarioAtual } from "@/lib/acesso";
import { FormEntrar, FormPrimeiroAcesso } from "./formularios";

export const metadata = { title: "Entrar · Beholder" };

/** Só caminhos internos do próprio Beholder (nada de "//outro-site"). */
function destino(v: unknown): string {
  return typeof v === "string" && /^\/(?![/\\])/.test(v) ? v : "/";
}

export default function PaginaEntrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <main className="flex-1 flex items-center justify-center p-4" style={{ background: "var(--pergaminho)" }}>
      <div className="gb-cartao w-full flex flex-col gap-4" style={{ maxWidth: 400 }}>
        <span className="gb-barra__marca text-center" style={{ color: "var(--tinta)" }}><Marca /></span>
        <Suspense fallback={<p className="apoio m-0 text-center" style={{ color: "var(--tinta-2)" }}>Abrindo os portões…</p>}>
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  const volta = destino((await searchParams).volta);
  const u = await usuarioAtual();
  if (u) redirect(u.trocarSenha ? "/trocar-senha" : volta);
  if (await precisaConfigurar()) {
    const arquivo = await prepararCodigoDeInstalacao();
    return <FormPrimeiroAcesso arquivo={arquivo} />;
  }
  return <FormEntrar volta={volta} />;
}
