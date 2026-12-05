import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Emblema, Esqueleto, Icone } from "@/componentes/ui/basicos";
import { exigirNaPagina } from "@/lib/acesso";
import { INFO_ETAPA, SECOES_DEV, linksGithub } from "@/lib/desenvolvimento-dados";
import { obterDesenvolvimento } from "@/lib/desenvolvimento";
import { exigirGuilda } from "@/lib/guildas";
import { obterMissao } from "@/lib/missoes";
import { pode } from "@/lib/permissoes";
import { dataHora, idade } from "@/lib/tempo";
import { Artefatos } from "@/componentes/artefatos";
import { listarArtefatos } from "@/lib/artefatos";
import { SessoesRelacionadas } from "../../sessoes/relacionadas";
import { ApagarDesenvolvimento, EditarDados, EditarGithub, MudarEtapa, Secao } from "../partes";

// Ficha de uma entrega (D-38): etapa e impedimento no topo, a task de origem, as referências do
// GitHub (só links) e as seções da documentação, na ordem em que o trabalho acontece.

export function PaginaFichaDev({ params }: PageProps<"/[guilda]/desenvolvimento/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="ui-tela" aria-busy>
          <Esqueleto largura="60%" altura={28} />
          <Esqueleto altura={80} />
        </div>
      }
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

export async function Conteudo({ params }: { params: Promise<{ guilda: string; id: string }> }) {
  const guilda = await exigirGuilda(params);
  const usuario = await exigirNaPagina("painel.ver");
  const editar = pode(usuario.papel, "missoes.editar");
  const { id } = await params;
  await connection();
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  const d = await obterDesenvolvimento(guilda, n);
  if (!d) notFound();
  const task = d.missaoId ? ((await obterMissao(guilda, d.missaoId))?.missao ?? null) : null;
  const gh = linksGithub(d);
  const feitas = SECOES_DEV.filter((s) => d.secoes[s.chave]).length;

  return (
    <div className="ui-tela">
      <LinkQuadro href={`/${guilda}/desenvolvimento`} className="ui-voltar">
        <Icone nome="voltar" tamanho={14} /> Desenvolvimento
      </LinkQuadro>

      <header className="ui-ficha__topo">
        <div className="min-w-0 flex-1">
          <h1 className="ui-ficha__titulo">{d.titulo}</h1>
          <div className="ui-ficha__meta">
            <Emblema tom={d.etapa === "implantado" ? "sucesso" : d.etapa === "pronto" ? "destaque" : undefined}>{INFO_ETAPA[d.etapa].rotulo}</Emblema>
            {d.impedimento && <Emblema tom="perigo">impedido</Emblema>}
            <span>
              documentação {feitas}/{SECOES_DEV.length}
            </span>
            <span>aberto {idade(d.criadoEm)}</span>
            {d.implantadoEm && <span>implantado em {dataHora(d.implantadoEm)}</span>}
          </div>
        </div>
      </header>

      {editar && (
        <div className="ui-acoes">
          <MudarEtapa guilda={guilda} id={d.id} etapa={d.etapa} />
          <span className="flex-1" />
          <EditarDados guilda={guilda} id={d.id} titulo={d.titulo} impedimento={d.impedimento ?? ""} />
          <ApagarDesenvolvimento guilda={guilda} id={d.id} titulo={d.titulo} />
        </div>
      )}

      {d.impedimento && (
        <p className="ui-nota ui-nota--destaque m-0" style={{ whiteSpace: "pre-wrap" }}>
          <Icone nome="alerta" tamanho={16} /> {d.impedimento}
        </p>
      )}

      <section className="ui-grupo">
        <dl className="ui-props">
          <dt>Task de origem</dt>
          <dd>
            {task ? (
              <LinkQuadro href={`/${guilda}/missao/${task.id}`}>
                #{task.id} · {task.titulo}
              </LinkQuadro>
            ) : (
              "nenhuma (criado direto aqui)"
            )}
          </dd>
          <dt>Última mudança</dt>
          <dd>{dataHora(d.atualizadoEm)}</dd>
        </dl>
      </section>

      <section className="ui-grupo">
        <div className="ui-grupo__topo">
          <h2 className="ui-secao">GitHub</h2>
          {editar && (
            <EditarGithub
              guilda={guilda}
              id={d.id}
              valores={{ repositorio: d.repositorio ?? "", branch: d.branch ?? "", pr: d.pr ? String(d.pr) : "", commits: d.commits ?? "" }}
            />
          )}
        </div>
        {gh ? (
          <dl className="ui-props">
            <dt>Repositório</dt>
            <dd>
              <a href={gh.repo} target="_blank" rel="noreferrer">
                {d.repositorio} <Icone nome="abrir" tamanho={11} />
              </a>
            </dd>
            {gh.branch && (
              <>
                <dt>Branch</dt>
                <dd>
                  <a href={gh.branch} target="_blank" rel="noreferrer">
                    {d.branch}
                  </a>
                </dd>
              </>
            )}
            {gh.pr && (
              <>
                <dt>PR</dt>
                <dd>
                  <a href={gh.pr} target="_blank" rel="noreferrer">
                    #{d.pr}
                  </a>
                </dd>
              </>
            )}
            {gh.commits.length > 0 && (
              <>
                <dt>Commits</dt>
                <dd className="flex flex-wrap gap-2">
                  {gh.commits.map((c) => (
                    <a key={c.sha} href={c.href} target="_blank" rel="noreferrer" style={{ fontFamily: "var(--fonte-mono, monospace)" }}>
                      {c.sha.slice(0, 7)}
                    </a>
                  ))}
                </dd>
              </>
            )}
          </dl>
        ) : (
          <p className="ui-nota m-0">Sem repositório ligado. Commit publicado não comprova implantação: a etapa é marcada à mão.</p>
        )}
      </section>

      <Artefatos guilda={guilda} lig={{ desenvolvimentoId: d.id }} itens={(await listarArtefatos(guilda, { desenvolvimentoId: d.id })).map((a) => ({ id: a.id, titulo: a.titulo, finalidade: a.finalidade, provedor: a.provedor, versao: a.versao, criadoEm: a.criadoEm.toISOString() }))} />

      {pode(usuario.papel, "escriba.usar") && (
        <Suspense fallback={null}>
          <SessoesRelacionadas guilda={guilda} tipo="desenvolvimento" alvoId={d.id} />
        </Suspense>
      )}

      {SECOES_DEV.map((s) => (
        <Secao key={s.chave} guilda={guilda} id={d.id} chave={s.chave} rotulo={s.rotulo} dica={s.dica} texto={d.secoes[s.chave] ?? ""} editavel={editar} />
      ))}
    </div>
  );
}
