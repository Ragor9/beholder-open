import { Marca } from "@/componentes/marca";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { usuarioAtual } from "@/lib/acesso";
import { NOME_PAPEL } from "@/lib/permissoes";
import { FormEmail } from "./formulario";

export const metadata = { title: "Minha conta · Beholder" };

export default function PaginaConta() {
  return (
    <main className="flex-1 flex items-center justify-center p-4" style={{ background: "var(--pergaminho)" }}>
      <div className="gb-cartao w-full flex flex-col gap-4" style={{ maxWidth: 440 }}>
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
  if (!u) redirect("/entrar?volta=/conta");
  if (u.trocarSenha) redirect("/trocar-senha");
  return (
    <>
      <div className="flex flex-col gap-0.5">
        <p className="corpo m-0" style={{ fontWeight: 500 }}>{u.nome}</p>
        <p className="mini m-0" style={{ color: "var(--tinta-2)" }}>
          {u.login} · {NOME_PAPEL[u.papelReal]}
        </p>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="gb-rotulo m-0">E-mail da conta (recuperar a senha)</h2>
        <p className="mini m-0" style={{ color: "var(--tinta-3)" }}>
          Pessoal, só para recuperar a senha. O e-mail corporativo, da agenda e da aba de e-mail, fica em Contas de trabalho.
        </p>
        {!u.email && (
          <p className="apoio m-0" style={{ color: "var(--perigo)" }}>
            Nenhum e-mail vinculado: sem ele, quem esquecer a senha depende do administrador.
          </p>
        )}
        <FormEmail atual={u.email ?? ""} />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="gb-rotulo m-0">Senha</h2>
        <Link href="/trocar-senha" className="gb-botao text-center">Trocar a senha</Link>
      </section>
      <Link href="/" className="apoio text-center" style={{ color: "var(--tinta-2)" }}>
        Voltar ao painel
      </Link>
    </>
  );
}
