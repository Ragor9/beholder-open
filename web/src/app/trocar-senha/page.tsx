import { Marca } from "@/componentes/marca";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { usuarioAtual } from "@/lib/acesso";
import { FormTrocarSenha } from "./formulario";

export const metadata = { title: "Trocar senha · Beholder" };

export default function PaginaTrocarSenha() {
  return (
    <main className="flex-1 flex items-center justify-center p-4" style={{ background: "var(--pergaminho)" }}>
      <div className="gb-cartao w-full flex flex-col gap-4" style={{ maxWidth: 400 }}>
        <span className="gb-barra__marca text-center" style={{ color: "var(--tinta)" }}><Marca /></span>
        <Suspense fallback={null}>
          <Conteudo />
        </Suspense>
      </div>
    </main>
  );
}

async function Conteudo() {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar?volta=/trocar-senha");
  return <FormTrocarSenha nome={u.nome} login={u.login} obrigatoria={u.trocarSenha} />;
}
