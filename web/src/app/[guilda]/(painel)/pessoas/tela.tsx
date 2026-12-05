import { Suspense } from "react";
import { connection } from "next/server";
import { exigirNaPagina, listarUsuarios } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { dataHora } from "@/lib/tempo";
import { ListaPessoas, NovaPessoa, VerComoVisualizador } from "./partes";

export function PaginaPessoas({ params }: PageProps<"/[guilda]/pessoas">) {
  return (
    <>
      <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>Pessoas e acessos</h1>
      <Suspense fallback={<p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Abrindo…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]/pessoas">["params"] }) {
  await exigirGuilda(params);
  const eu = await exigirNaPagina("usuarios.gerir");
  await connection();
  const pessoas = paraTela(await listarUsuarios(), eu.id);
  return <Pessoas pessoas={pessoas} />;
}

function paraTela(lista: Awaited<ReturnType<typeof listarUsuarios>>, euId: number) {
  const agora = Date.now();
  return lista.map((u) => ({
    id: u.id,
    login: u.login,
    nome: u.nome,
    email: u.email,
    papel: u.papel,
    ativo: u.ativo,
    provisoria: u.trocarSenha,
    bloqueadaAte: u.bloqueadoAte && u.bloqueadoAte.getTime() > agora ? dataHora(u.bloqueadoAte) : null,
    ultimoAcesso: u.ultimoAcessoEm ? dataHora(u.ultimoAcessoEm) : null,
    eu: u.id === euId,
  }));
}

function Pessoas({ pessoas }: { pessoas: ReturnType<typeof paraTela> }) {
  return (
    <section className="gb-cartao flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="apoio m-0 mr-auto" style={{ color: "var(--tinta-2)" }}>
          Cada pessoa entra com usuário e senha. Quem você cria recebe uma senha provisória e troca no primeiro acesso.
        </p>
        <VerComoVisualizador />
      </div>
      <p className="mini m-0" style={{ color: "var(--tinta-3)" }}>
        Visualizador: acompanha Hoje, Chamados, Task e Diário, sem alterar nada e sem usar o escriba. Administrador: tudo.
      </p>
      <ListaPessoas pessoas={pessoas} />
      <NovaPessoa />
    </section>
  );
}
