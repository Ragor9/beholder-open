import { Suspense } from "react";
import { connection } from "next/server";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Esqueleto, Icone } from "@/componentes/ui/basicos";
import { cronicaDoPeriodo, relatorioDoPeriodo } from "@/lib/cronica";
import { chamadosDoPeriodo, GUILDA_GLPI, glpiConfigurado } from "@/lib/glpi";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { diaCurto, quinzenaAnterior, quinzenaDe, quinzenaSeguinte, rotuloPeriodo, type Periodo } from "@/lib/periodo";
import { dataHora, hojeSP } from "@/lib/tempo";
import { consolidarPeriodo, type Consolidado } from "@/lib/consolidacao";
import { Emblema } from "@/componentes/ui/basicos";
import { AcoesFeito, NovoFeito, PedirRelatorio, RevisarRelatorio } from "./partes";

// Diário: navegação da quinzena, relatório (rascunho do escriba → revisão → fechado, D-40), a prévia
// consolidada do que entra nele, registro de feitos e o que foi feito por dia.

export function PaginaCronica({ params, searchParams }: PageProps<"/[guilda]/cronica">) {
  return (
    <>
      <h1 className="so-leitor">Diário</h1>
      <Suspense
        fallback={
          <div className="ui-tela" aria-busy>
            <Esqueleto largura="45%" altura={28} />
            <Esqueleto altura={72} />
          </div>
        }
      >
        <Conteudo params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

export async function Conteudo({
  params,
  searchParams,
}: {
  params: PageProps<"/[guilda]/cronica">["params"];
  searchParams: PageProps<"/[guilda]/cronica">["searchParams"];
}) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("cronica.ver");
  const sp = await searchParams;
  await connection();
  const hoje = hojeSP();
  const p = quinzenaDe(typeof sp.de === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.de) ? sp.de : hoje);
  const atual = p.de <= hoje && hoje <= p.ate;
  const [entradas, relatorio] = await Promise.all([cronicaDoPeriodo(guilda, p), relatorioDoPeriodo(guilda, p)]);
  const dias = [...new Set(entradas.map((e) => e.dia))];
  const anterior = quinzenaAnterior(p);
  const seguinte = quinzenaSeguinte(p);

  return (
    <div className="ui-tela">
      <nav className="flex items-center gap-1" aria-label="Quinzena">
        <LinkQuadro href={`/${guilda}/cronica?de=${anterior.de}`} className="ui-botao-icone" aria-label="Quinzena anterior">
          <Icone nome="esquerda" tamanho={18} />
        </LinkQuadro>
        <span className="ui-forte">{rotuloPeriodo(p)}</span>
        {atual && <span className="ui-emblema ui-emblema--destaque">quinzena atual</span>}
        {seguinte.de <= hoje && (
          <LinkQuadro href={`/${guilda}/cronica?de=${seguinte.de}`} className="ui-botao-icone" aria-label="Quinzena seguinte">
            <Icone nome="direita" tamanho={18} />
          </LinkQuadro>
        )}
      </nav>

      <section className="ui-grupo">
        <div className="ui-grupo__topo">
          <h2 className="ui-secao">Relatório da quinzena</h2>
          {relatorio && <Emblema tom={relatorio.estado === "fechado" ? "sucesso" : "aviso"}>{relatorio.estado === "fechado" ? "fechado" : "rascunho a revisar"}</Emblema>}
          {relatorio && <span className="ui-grupo__nota">{relatorio.estado === "fechado" && relatorio.fechadoEm ? `fechado em ${dataHora(relatorio.fechadoEm)}` : `atualizado em ${dataHora(relatorio.atualizadoEm)}`}</span>}
        </div>
        {relatorio ? (
          <p className="ui-nota m-0">
            <Icone nome="certoCirculo" tamanho={16} />
            <span className="flex-1">
              {relatorio.estado === "fechado" ? "Revisado e fechado." : "O escriba escreveu; confira, ajuste e feche."}{" "}
              <LinkQuadro href={`/${guilda}/relatorio/${relatorio.id}`} target="_blank" className="underline underline-offset-4">{relatorio.estado === "fechado" ? "Abrir para imprimir ou salvar em PDF" : "Ler o rascunho"}</LinkQuadro>
            </span>
          </p>
        ) : (
          <p className="ui-legenda m-0">O escriba junta o que está aqui, os chamados do GLPI e o diário das sessões do vault, e escreve no formato dos relatórios anteriores.</p>
        )}
        <div className="ui-acoes">
          {relatorio?.estado !== "fechado" && <PedirRelatorio periodo={p} refazer={Boolean(relatorio)} />}
          {relatorio && <RevisarRelatorio guilda={guilda} id={relatorio.id} titulo={relatorio.titulo} texto={relatorio.texto} fechado={relatorio.estado === "fechado"} />}
        </div>
      </section>

      <Suspense fallback={<Esqueleto altura={60} />}>
        <PreviaConsolidada guilda={guilda} p={p} />
      </Suspense>

      {atual && <NovoFeito guilda={guilda} hoje={hoje} />}

      <section className="ui-grupo" aria-label="O que foi feito">
        {dias.length === 0 ? (
          <p className="ui-vazio ui-lista--caixa">Nada registrado nesta quinzena ainda. Chamados e tasks concluídos aparecem aqui sozinhos; o resto, registre acima ou conte ao escriba.</p>
        ) : (
          dias.map((dia) => (
            <div key={dia} className="ui-grupo">
              <h2 className="ui-secao">{diaCurto(dia)}</h2>
              <div className="ui-lista ui-lista--caixa">
                {entradas
                  .filter((e) => e.dia === dia)
                  .map((e) => (
                    <div key={`${e.tipo}-${e.id}`} className="ui-linha ui-linha--densa">
                      {e.situacao === "finalizado" ? (
                        <Icone nome="certoCirculo" cheio tamanho={18} className="ui-texto-3" />
                      ) : (
                        <Icone nome="relogio" tamanho={18} className="ui-texto-3" />
                      )}
                      <span className="flex flex-col min-w-0">
                        <span className="ui-linha__titulo">
                          {e.tipo === "missao" ? <LinkQuadro href={`/${guilda}/missao/${e.id}`}>{e.texto}</LinkQuadro> : e.texto}
                        </span>
                        <span className="ui-linha__meta">
                          {e.tipo === "missao" ? (e.origem === "glpi" ? (e.vinculo ? `chamado ${e.vinculo} concluído` : "chamado concluído") : "task concluída") : e.situacao === "finalizado" ? "feito" : "em andamento"}
                        </span>
                      </span>
                      {e.tipo === "feito" ? <AcoesFeito guilda={guilda} id={e.id} situacao={e.situacao} /> : <span />}
                    </div>
                  ))}
              </div>
            </div>
          ))
        )}
      </section>

      {guilda === GUILDA_GLPI && glpiConfigurado() && (
        <Suspense fallback={<Esqueleto altura={40} />}>
          <ChamadosDaQuinzena p={p} />
        </Suspense>
      )}
    </div>
  );
}

async function ChamadosDaQuinzena({ p }: { p: Periodo }) {
  const r = await chamadosDoPeriodo(p.de, p.ate).catch(() => null);
  if (!r) return <p className="ui-nota m-0">O GLPI não respondeu agora.</p>;
  const { encerrados, abertos } = r;
  return (
    <section className="ui-grupo">
      <h2 className="ui-secao">No GLPI</h2>
      <dl className="ui-props">
        <dt>Solucionados</dt>
        <dd>
          {encerrados.length} {encerrados.length === 1 ? "chamado seu" : "chamados seus"}
          {encerrados.length > 0 && <span className="ui-texto-3 ui-mono"> · {encerrados.map((c) => c.numero).join(", ")}</span>}
        </dd>
        <dt>Em aberto</dt>
        <dd>{abertos.length} atribuídos a você (todas as categorias)</dd>
      </dl>
    </section>
  );
}

const NOME_TIPO_ENTREGA: Record<Consolidado["entregas"][number]["tipo"], string> = { chamado: "Chamado", task: "Task", desenvolvimento: "Desenvolvimento", registro: "Registro" };

/**
 * O que o relatório vai consolidar (D-40): uma linha por entrega, já juntando chamado/task,
 * desenvolvimento, registros do diário e sessões de IA ligados. É a mesma lista que o escriba recebe.
 */
async function PreviaConsolidada({ guilda, p }: { guilda: string; p: Periodo }) {
  const c = await consolidarPeriodo(guilda, p);
  if (!c.entregas.length) return null;
  const { contagem: n } = c;
  const impedidas = c.entregas.filter((e) => e.impedimento);
  return (
    <details className="ui-grupo">
      <summary className="ui-grupo__topo">
        <span className="ui-secao">
          <Icone nome="direita" tamanho={12} className="ui-grupo__seta" />
          O que entra no relatório
          <span className="ui-contador">{c.entregas.length}</span>
        </span>
        <span className="ui-grupo__nota">
          {n.finalizadas} finalizada(s) · {n.emAndamento} em andamento
          {n.implantados ? ` · ${n.implantados} implantação(ões)` : ""}
          {n.impedidas ? ` · ${n.impedidas} impedida(s)` : ""}
        </span>
      </summary>
      <p className="ui-legenda m-0">Cada entrega aparece uma vez: o chamado ou a task, o desenvolvimento, os registros e as sessões ligados viram uma linha só.</p>
      <div className="ui-lista ui-lista--caixa">
        {c.entregas.map((e) => (
          <div key={e.chave} className="ui-linha ui-linha--densa">
            {e.situacao === "finalizado" ? <Icone nome="certoCirculo" cheio tamanho={18} className="ui-texto-3" /> : <Icone nome="relogio" tamanho={18} className="ui-texto-3" />}
            <span className="flex flex-col min-w-0">
              <span className="ui-linha__titulo">{e.titulo}</span>
              <span className="ui-linha__meta">
                {NOME_TIPO_ENTREGA[e.tipo]} · {e.estado} · {diaCurto(e.dia)}
                {e.registros > 1 ? ` · ${e.registros} registros` : ""}
                {e.sessoes ? ` · ${e.sessoes} sessão(ões)` : ""}
                {e.impedimento ? " · impedida" : ""}
              </span>
            </span>
            <span />
          </div>
        ))}
      </div>
      {impedidas.length > 0 && (
        <p className="ui-nota ui-nota--destaque m-0">
          <Icone nome="alerta" tamanho={16} /> Impedimentos: {impedidas.map((e) => `${e.titulo} (${e.impedimento})`).join("; ")}
        </p>
      )}
    </details>
  );
}
