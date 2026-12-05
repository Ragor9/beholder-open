import { Suspense } from "react";
import { connection } from "next/server";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda, guildaPorSlug } from "@/lib/guildas";
import { listarProjetos } from "@/lib/projetos";
import { ListaProjetos, NovoProjeto } from "./partes";

export function PaginaProjetos({ params }: PageProps<"/[guilda]/projetos">) {
  return (
    <Suspense fallback={<p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Abrindo…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]/projetos">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("projetos.gerir");
  await connection();
  const projetos = await listarProjetos(guilda, true);
  const nome = guildaPorSlug(guilda)?.nome ?? guilda;
  return (
    <>
      <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>Projetos · {nome}</h1>
      <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
        Cada projeto é uma pasta onde o escriba trabalha; o CLAUDE.md e o AGENTS.md dela valem nas conversas. Escolha o projeto
        ativo na barra lateral.
      </p>
      <p className="mini m-0" style={{ color: "var(--tinta-3)" }}>
        Modo <b>leitura</b>: o escriba só lê. Modo <b>edição</b>: ele também edita arquivos e roda comandos dentro da pasta, e cada
        ação espera você clicar em Permitir no escriba.
      </p>
      <section className="gb-cartao flex flex-col gap-3">
        <ListaProjetos
          guilda={guilda}
          projetos={projetos.map((p) => ({ id: p.id, nome: p.nome, pasta: p.pasta, descricao: p.descricao ?? "", ativo: p.ativo, modo: p.modo, agentePadrao: p.agentePadrao }))}
        />
        <NovoProjeto guilda={guilda} />
      </section>
    </>
  );
}
