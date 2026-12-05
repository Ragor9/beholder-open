import { Suspense } from "react";
import { connection } from "next/server";
import { Selo } from "@/componentes/selo";
import { Emblema, Esqueleto, Icone } from "@/componentes/ui/basicos";
import { LinhaLink, SegmentosLink } from "@/componentes/ui/navegacao";
import { RANKS, type Rank } from "@/db/schema";
import { exigirNaPagina } from "@/lib/acesso";
import { pode } from "@/lib/permissoes";
import { tipoDe, type Tipo } from "@/componentes/rotulos";
import { exigirGuilda } from "@/lib/guildas";
import { listarFiltros } from "@/lib/chamados";
import { GUILDA_GLPI, enderecosGlpi, glpiConfigurado } from "@/lib/glpi";
import { LinkQuadro } from "@/componentes/link-quadro";
import type { MissaoVista } from "@/lib/vistas";
import { listarAbertas, listarCumpridas, listarSugeridas } from "@/lib/missoes";
import { ultimaSincronia } from "@/lib/sincronizar-glpi";
import { INFO_STATUS, STATUS_POR_SLUG, type StatusAberto } from "@/lib/status";
import { dataHora } from "@/lib/tempo";
import { vista } from "@/lib/vistas";
import { AcoesGlpi, CardArrastavel, ColunaSoltavel, MoverCard, TrazerDoGlpi } from "./chamados-glpi";
import { PainelGlpi } from "./painel-glpi";
import { ListaPrioridade, MenuCard } from "./menu-card";
import { NovaMissao } from "./nova-missao";
import { Sugestoes } from "./sugestoes";

// Uma tela, duas áreas (D-36): Chamados (?tipo=missoes, os do GLPI) e Task (?tipo=tarefas, o
// resto). Filtro de rank em segmentos e linhas — nada de cartão dentro de cartão.

export function PaginaQuadro({ params, searchParams }: PageProps<"/[guilda]/quadro">) {
  return (
    <Suspense
      fallback={
        <div className="ui-tela" aria-busy>
          <Esqueleto largura="40%" altura={28} />
          <Esqueleto altura={44} />
          <Esqueleto altura={44} />
        </div>
      }
    >
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}

export async function Conteudo({
  params,
  searchParams,
}: {
  params: PageProps<"/[guilda]/quadro">["params"];
  searchParams: PageProps<"/[guilda]/quadro">["searchParams"];
}) {
  const guilda = await exigirGuilda(params);
  const usuario = await exigirNaPagina("painel.ver");
  const sp = await searchParams;
  await connection();
  const filtro = typeof sp.rank === "string" && (RANKS as readonly string[]).includes(sp.rank) ? (sp.rank as Rank) : null;
  // Sem escolha, abre na aba que tem o que fazer.
  const statusFiltro: StatusAberto | null = typeof sp.status === "string" ? (STATUS_POR_SLUG[sp.status] ?? null) : null;
  const todasAbertas = (await listarAbertas(guilda)).map(vista);
  const todasSugestoes = (await listarSugeridas(guilda)).map(vista);
  const conta = (t: Tipo) => todasAbertas.filter((m) => m.tipo === t).length;
  const tipo: Tipo = sp.tipo === "missoes" ? "missao" : sp.tipo === "tarefas" ? "tarefa" : conta("missao") || !conta("tarefa") ? "missao" : "tarefa";
  const abertas = todasAbertas.filter((m) => m.tipo === tipo);
  const lista = abertas.filter((m) => (!filtro || m.rank === filtro) && (!statusFiltro || m.status === statusFiltro));
  const cumpridas = (await listarCumpridas(guilda, 30)).filter((m) => tipoDe(m.origem) === tipo).slice(0, 5);
  const comGlpi = tipo === "missao" && guilda === GUILDA_GLPI && glpiConfigurado();
  const sugestoes = todasSugestoes.filter((m) => m.tipo === tipo);
  const param = tipo === "missao" ? "missoes" : "tarefas";
  const ultima = ultimaSincronia();
  const textoUltima = ultima ? `Status conferido ${dataHora(ultima.quando)}${ultima.erro ? " (falhou)" : ""}` : null;
  const links = comGlpi ? enderecosGlpi() : null;
  const filtrosGlpi = comGlpi && pode(usuario.papel, "glpi.sincronizar") ? await listarFiltros(usuario.id, guilda) : [];
  const base = `/${guilda}/quadro`;
  // filtros combinam: os contadores de cada um respeitam o outro
  const noRank = (r: Rank) => abertas.filter((m) => m.rank === r && (!statusFiltro || m.status === statusFiltro)).length;
  const ir = (rank: Rank | null, status: StatusAberto | null) =>
    `${base}?tipo=${param}${rank ? `&rank=${rank}` : ""}${status ? `&status=${INFO_STATUS[status].slug}` : ""}`;
  const filtrando = Boolean(filtro || statusFiltro);

  return (
    <div className={tipo === "tarefa" ? "ui-tela ui-tela--larga" : "ui-tela"}>
      <div className="ui-tela__topo">
        <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>
          {tipo === "missao" ? "Chamados" : "Task"} <span className="ui-contador">{conta(tipo)}</span>
        </h1>
        {tipo === "missao" && <SegmentosLink
          rotulo="Filtrar por rank"
          opcoes={[
            { href: ir(null, statusFiltro), rotulo: "Todos", ativa: filtro === null },
            ...RANKS.map((r) => ({
              href: ir(r, statusFiltro),
              rotulo: (
                <>
                  {r} <span className="ui-contador">{noRank(r)}</span>
                </>
              ),
              ativa: filtro === r,
              titulo: `Só rank ${r}`,
            })),
          ]}
        />}
        {tipo === "tarefa" && <NovaMissao guilda={guilda} />}
        {comGlpi && <AcoesGlpi linkLista={links?.lista ?? null} />}
      </div>
      {comGlpi && textoUltima && <p className="ui-legenda m-0">{textoUltima}</p>}

      {comGlpi && <PainelGlpi guilda={guilda} chamadoUrl={links?.chamado ?? null} />}

      {comGlpi && (
        <details className="ui-grupo">
          <summary className="ui-grupo__topo">
            <span className="ui-secao">
              <Icone nome="direita" tamanho={12} className="ui-grupo__seta" />
              Busca por filtro salvo
            </span>
          </summary>
          <TrazerDoGlpi guilda={guilda} filtros={filtrosGlpi} linkLista={links?.lista ?? null} />
        </details>
      )}


      {tipo === "missao" && sugestoes.length > 0 && <Sugestoes guilda={guilda} sugestoes={sugestoes} />}

      {comGlpi && <h2 className="ui-secao">Meu acompanhamento</h2>}
      {tipo === "tarefa" ? (
        <GradeTasks
          guilda={guilda}
          cards={lista}
          filtrando={filtrando}
          sugestoes={sugestoes.length > 0 ? <Sugestoes guilda={guilda} sugestoes={sugestoes} /> : null}
        />
      ) : (
        <Kanban guilda={guilda} cards={lista} chamado={links?.chamado ?? null} filtrando={filtrando} tarefas={false} />
      )}

      {cumpridas.length > 0 && (
        <details className="ui-grupo">
          <summary className="ui-grupo__topo">
            <span className="ui-secao">
              <Icone nome="direita" tamanho={12} className="ui-grupo__seta" />
              Concluídos recentes
              <span className="ui-contador">{cumpridas.length}</span>
            </span>
          </summary>
          <div className="ui-lista ui-lista--caixa">
            {cumpridas.map((m) => (
              <LinhaLink
                key={m.id}
                densa
                href={`/${guilda}/missao/${m.id}`}
                inicio={<Icone nome="certoCirculo" tamanho={16} className="ui-texto-3" />}
                titulo={<span className="ui-texto-2">{m.titulo}</span>}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** Ordem dentro de uma prioridade: atrasadas, depois prazo mais próximo, sem prazo por último; esperas no fim. */
function ordemLista(a: MissaoVista, b: MissaoVista) {
  const espA = a.status !== "a_fazer";
  const espB = b.status !== "a_fazer";
  if (espA !== espB) return espA ? 1 : -1;
  if (espA) return b.paradoDias - a.paradoDias;
  if (a.atrasada !== b.atrasada) return a.atrasada ? -1 : 1;
  if (a.prazoData !== b.prazoData) {
    if (!a.prazoData) return 1;
    if (!b.prazoData) return -1;
    return a.prazoData < b.prazoData ? -1 : 1;
  }
  return 0;
}

const paradaHa = (d: number) => (d === 0 ? "mexida hoje" : d === 1 ? "parada há 1 dia" : `parada há ${d} dias`);
const NOME_PRIORIDADE: Record<Rank, string> = { S: "Crítico", A: "Alto", B: "Médio", C: "Baixo" };

/** Título da task com link para a ficha; abre num quadro ao lado na mesa. */
function TituloTask({ guilda, c }: { guilda: string; c: MissaoVista }) {
  return (
    <LinkQuadro href={`/${guilda}/missao/${c.id}`} className="gb-task__titulo no-underline hover:underline underline-offset-4">
      {c.titulo}
    </LinkQuadro>
  );
}

/**
 * Task em grade (D-46, refeito a pedido do dono em 2026-11-26): duas colunas. À esquerda, os
 * cartões do que está em atendimento e, abaixo, as sugestões esperando aceite. À direita, mais larga,
 * a fila em quatro listas lado a lado por prioridade, na escala Crítico / Alto / Médio / Baixo (a
 * mesma dos chamados; rank S/A/B/C). Cada lista traz a fila (por prazo) e, no fim, as esperas com
 * etiqueta e tempo parado. Arrastar para os cartões = atender; para uma lista = trocar a prioridade
 * (e sair do atendimento). O menu "⋯" faz o mesmo pelo teclado. Quadro estreito: uma coluna só.
 */
function GradeTasks({ guilda, cards, filtrando, sugestoes }: { guilda: string; cards: MissaoVista[]; filtrando: boolean; sugestoes: React.ReactNode }) {
  if (!cards.length && !sugestoes)
    return (
      <p className="ui-vazio ui-lista--caixa">
        {filtrando ? "Nenhuma task com esse filtro." : "Nenhuma task. Use “Nova task” ou a captura (tecla N)."}
      </p>
    );
  const foco = cards.filter((c) => c.status === "em_curso");
  const resto = cards.filter((c) => c.status !== "em_curso");
  const meta = (c: MissaoVista) => [c.solicitante, c.contexto].filter(Boolean).join(" · ");

  return (
    <div className="gb-grade-tasks">
      <div className="gb-grade-tasks__esquerda">
      <section aria-label="Em atendimento">
        <h2 className="ui-secao gb-grade-tasks__titulo" title={INFO_STATUS.em_curso.dica}>
          <Icone nome={INFO_STATUS.em_curso.icone} tamanho={14} /> {INFO_STATUS.em_curso.rotulo}
          <span className="ui-contador">{foco.length}</span>
        </h2>
        <ColunaSoltavel guilda={guilda} status="em_curso">
          {foco.length ? (
            <div className="gb-grade-tasks__foco">
              {foco.map((c) => (
                <CardArrastavel key={c.id} id={c.id}>
                  <article className={`ui-cartao gb-task gb-task--cartao gb-task--${c.rank.toLowerCase()}`}>
                    <div className="gb-task__linha1">
                      <Selo rank={c.rank} />
                      <TituloTask guilda={guilda} c={c} />
                      <span className="gb-task__acoes">
                        <MenuCard guilda={guilda} id={c.id} status="em_curso" rank={c.rank} titulo={c.titulo} />
                      </span>
                    </div>
                    {(meta(c) || c.prazo) && (
                      <div className="gb-task__linha2">
                        {meta(c) && <span className="ui-legenda">{meta(c)}</span>}
                        {c.prazo && <Emblema tom={c.atrasada ? "perigo" : undefined}>{c.prazo}</Emblema>}
                      </div>
                    )}
                  </article>
                </CardArrastavel>
              ))}
            </div>
          ) : (
            <p className="ui-legenda gb-grade-tasks__vazio">Nada em atendimento. Arraste uma task de uma lista para cá.</p>
          )}
        </ColunaSoltavel>
      </section>
      {sugestoes}
      </div>

      <section aria-label="Fila por prioridade" className="gb-grade-tasks__listas">
        {RANKS.map((r) => {
          const daLista = resto.filter((c) => c.rank === r).sort(ordemLista);
          return (
            <div key={r} className={`gb-prioridade gb-prioridade--${r.toLowerCase()}`}>
              <h2 className="ui-secao gb-grade-tasks__titulo">
                <span className="gb-prioridade__ponto" aria-hidden /> {NOME_PRIORIDADE[r]}
                <span className="ui-contador">{daLista.length}</span>
              </h2>
              <ListaPrioridade guilda={guilda} rank={r} className="ui-lista ui-lista--caixa gb-prioridade__lista">
                {daLista.length ? (
                  daLista.map((c) => {
                    const espera = c.status !== "a_fazer";
                    return (
                      <CardArrastavel key={c.id} id={c.id}>
                        <div className={`gb-task gb-task--linha${espera ? " gb-task--espera" : ""}`}>
                          <div className="gb-task__corpo">
                            <TituloTask guilda={guilda} c={c} />
                            <span className="gb-task__linha2">
                              {espera ? (
                                <>
                                  <Emblema tom="aviso">{c.status === "aguardando_usuario" ? "aguardando usuário" : "aguardando retorno"}</Emblema>
                                  <span className={c.paradoDias >= 7 ? "ui-legenda gb-task__parada" : "ui-legenda"} title="Desde a última atualização da task">
                                    {paradaHa(c.paradoDias)}
                                  </span>
                                </>
                              ) : (
                                <>
                                  {c.solicitante && <span className="ui-legenda">{c.solicitante}</span>}
                                  {c.prazo && <Emblema tom={c.atrasada ? "perigo" : undefined}>{c.prazo}</Emblema>}
                                </>
                              )}
                            </span>
                          </div>
                          <span className="gb-task__acoes">
                            <MenuCard guilda={guilda} id={c.id} status={c.status as StatusAberto} rank={c.rank} titulo={c.titulo} />
                          </span>
                        </div>
                      </CardArrastavel>
                    );
                  })
                ) : (
                  <p className="ui-legenda gb-prioridade__vazia">Nada aqui.</p>
                )}
              </ListaPrioridade>
            </div>
          );
        })}
      </section>
    </div>
  );
}

/**
 * Kanban dos chamados acompanhados (D-37): as colunas são o andamento PESSOAL (fila, atendimento,
 * aguardando); o status do GLPI aparece à parte em cada card, e o número abre o chamado no GLPI.
 */
function Kanban({ guilda, cards, chamado, filtrando, tarefas }: { guilda: string; cards: MissaoVista[]; chamado: string | null; filtrando: boolean; tarefas: boolean }) {
  const colunas: StatusAberto[] = ["a_fazer", "em_curso", "aguardando", "aguardando_usuario"];
  if (!cards.length)
    return (
      <p className="ui-vazio ui-lista--caixa">
        {filtrando
          ? `Nenhum${tarefas ? "a task" : " chamado"} com esse filtro.`
          : tarefas
            ? "Nenhuma task. Use “Nova task” ou a captura (tecla N)."
            : "Nenhum chamado em acompanhamento. Busque com um filtro em “Trazer do GLPI” e escolha quais acompanhar."}
      </p>
    );
  return (
    <section className="gb-kanban" aria-label={tarefas ? "Tasks por andamento" : "Chamados por andamento"} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, alignItems: "start" }}>
      {colunas.map((st) => {
        const daColuna = cards.filter((c) => c.status === st);
        return (
          <div key={st} className="ui-grupo" style={{ minWidth: 0 }}>
            <h2 className="ui-secao" title={INFO_STATUS[st].dica}>
              <Icone nome={INFO_STATUS[st].icone} tamanho={14} /> {INFO_STATUS[st].rotulo}
              <span className="ui-contador">{daColuna.length}</span>
            </h2>
            <ColunaSoltavel guilda={guilda} status={st}>
              {daColuna.map((c) => (
                <CardArrastavel key={c.id} id={c.id}>
                <article className="ui-cartao" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="flex items-start gap-2">
                    <Selo rank={c.rank} />
                    <LinkQuadro href={`/${guilda}/missao/${c.id}`} className="ui-linha__titulo no-underline hover:underline underline-offset-4" style={{ minWidth: 0 }}>
                      {c.titulo}
                    </LinkQuadro>
                  </div>
                  <div className="ui-linha__meta flex flex-wrap items-center gap-1">
                    {c.numeroGlpi &&
                      (chamado ? (
                        <LinkQuadro href={`/${guilda}/glpi?chamado=${c.numeroGlpi}`} title="Abrir chamado no Beholder">
                          #{c.numeroGlpi} <Icone nome="abrir" tamanho={11} />
                        </LinkQuadro>
                      ) : (
                        <span>#{c.numeroGlpi}</span>
                      ))}
                    {c.glpiRotulo && <Emblema tom={c.glpiEncerrado ? "perigo" : undefined}>GLPI: {c.glpiRotulo}</Emblema>}
                    {c.prazo && <Emblema tom={c.atrasada ? "perigo" : undefined}>{c.prazo}</Emblema>}
                  </div>
                  {c.solicitante && <span className="ui-legenda">{c.solicitante}</span>}
                  {tarefas && c.contexto && <span className="ui-legenda">{c.contexto}</span>}
                  <MoverCard guilda={guilda} id={c.id} status={st} />
                </article>
                </CardArrastavel>
              ))}
            </ColunaSoltavel>
          </div>
        );
      })}
    </section>
  );
}
