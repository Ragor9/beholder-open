import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { LinkQuadro } from "@/componentes/link-quadro";
import { contexto, NOME_TIPO, procedenciaDe, tipoDe } from "@/componentes/rotulos";
import { Selo } from "@/componentes/selo";
import { Emblema, Esqueleto, Icone } from "@/componentes/ui/basicos";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { pode } from "@/lib/permissoes";
import { obterMissao } from "@/lib/missoes";
import { ehAberto, INFO_STATUS } from "@/lib/status";
import { dataHora, idade, situacaoPrazo } from "@/lib/tempo";
import { GUILDA_GLPI, glpiConfigurado } from "@/lib/glpi";
import { INFO_ETAPA } from "@/lib/desenvolvimento-dados";
import { desenvolvimentoDaMissao } from "@/lib/desenvolvimento";
import { VirarDesenvolvimento } from "../../desenvolvimento/partes";
import { Artefatos } from "@/componentes/artefatos";
import { listarArtefatos } from "@/lib/artefatos";
import { SessoesRelacionadas } from "../../sessoes/relacionadas";
import { ChamadoGlpi } from "./chamado-glpi";
import { NotasRelacionadas } from "./notas-relacionadas";
import { AcoesFicha, EditarMissao, Notas, Procedencia } from "./partes";
import { Acompanhamento } from "./acompanhamento";
import { listarAnotacoes } from "@/lib/anotacoes";

// Ficha da missão (R3 do redesign): cabeçalho com selo, título e ações; propriedades em duas colunas;
// resumo do escriba; chamado do GLPI com evidências e linha do tempo; notas.

export function PaginaFicha({ params }: PageProps<"/[guilda]/missao/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="ui-tela" aria-busy>
          <Esqueleto largura="60%" altura={28} />
          <Esqueleto largura="35%" />
          <Esqueleto altura={80} />
        </div>
      }
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]/missao/[id]">["params"] }) {
  const guilda = await exigirGuilda(params);
  const usuario = await exigirNaPagina("painel.ver");
  const editar = pode(usuario.papel, "missoes.editar");
  const { id } = await params;
  await connection();
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  const achado = await obterMissao(guilda, n);
  if (!achado) notFound();
  const { missao: m, resumo } = achado;
  const prazo = situacaoPrazo(m.prazo);
  const origem = procedenciaDe(m);
  const n2 = Number((m.vinculo ?? "").replace(/^#/, ""));
  const numeroChamado = pode(usuario.papel, "evidencias.ver") && m.origem === "glpi" && guilda === GUILDA_GLPI && glpiConfigurado() && Number.isInteger(n2) && n2 > 0 ? n2 : null;
  const semProcedencia = editar && !origem.anotada;
  const dev = await desenvolvimentoDaMissao(guilda, m.id);

  return (
    <div className="ui-tela">
      <LinkQuadro href={`/${guilda}/quadro`} className="ui-voltar">
        <Icone nome="voltar" tamanho={14} /> {m.origem === "glpi" ? "Chamados" : "Task"}
      </LinkQuadro>

      <header className="ui-ficha__topo">
        <Selo rank={m.rank} tamanho="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="ui-ficha__titulo">{m.titulo}</h1>
          <div className="ui-ficha__meta">
            <span>{NOME_TIPO[tipoDe(m.origem)]}</span>
            <span>{contexto(m)}</span>
            <span>aberta {idade(m.criadaEm)}</span>
            {ehAberto(m.status) && <Emblema tom={INFO_STATUS[m.status].tom}>{INFO_STATUS[m.status].rotulo}</Emblema>}
            {m.status === "cumprida" && <Emblema tom="sucesso">concluída</Emblema>}
            {(m.status === "sugerida" || m.status === "ignorada") && <Emblema>sugestão</Emblema>}
            {prazo && <Emblema tom={prazo.atrasada ? "perigo" : undefined}>{prazo.texto}</Emblema>}
          </div>
        </div>
      </header>

      {editar && (
        <div className="ui-acoes">
          <AcoesFicha guilda={guilda} id={m.id} status={m.status} />
          <span className="flex-1" />
          <EditarMissao
            guilda={guilda}
            id={m.id}
            valores={{
              titulo: m.titulo,
              rank: m.rank,
              origem: m.origem,
              vinculo: m.vinculo ?? "",
              solicitante: m.solicitante ?? "",
              area: m.area ?? "",
              canal: m.canal ?? "",
              prazo: m.prazo ?? "",
            }}
          />
        </div>
      )}

      <section className="ui-grupo">
        <dl className="ui-props">
          <dt>De onde veio</dt>
          <dd>
            <Procedencia guilda={guilda} id={m.id} texto={origem.texto} anotada={origem.anotada} valor={m.procedencia ?? ""} editavel={editar} />
          </dd>
          <dt>Pregada</dt>
          <dd>{dataHora(m.criadaEm)}</dd>
          {m.atualizadaEm.getTime() - m.criadaEm.getTime() > 60_000 && (
            <>
              <dt>Última mudança</dt>
              <dd>{dataHora(m.atualizadaEm)}</dd>
            </>
          )}
          {m.cumpridaEm && (
            <>
              <dt>Concluída</dt>
              <dd>{dataHora(m.cumpridaEm)}</dd>
            </>
          )}
          {(dev || (editar && m.origem !== "glpi")) && (
            <>
              <dt>Desenvolvimento</dt>
              <dd>
                {dev ? (
                  <LinkQuadro href={`/${guilda}/desenvolvimento/${dev.id}`}>
                    {dev.titulo} · {INFO_ETAPA[dev.etapa].rotulo.toLowerCase()}
                  </LinkQuadro>
                ) : (
                  <VirarDesenvolvimento guilda={guilda} missaoId={m.id} />
                )}
              </dd>
            </>
          )}
        </dl>
        {semProcedencia && (
          <p className="ui-nota ui-nota--destaque m-0">
            <Icone nome="info" tamanho={16} />
            Ninguém anotou quem pediu nem por onde. Escreva enquanto ainda lembra.
          </p>
        )}
      </section>

      <section className="ui-grupo">
        <div className="ui-grupo__topo">
          <h2 className="ui-secao">
            <Icone nome="brilho" tamanho={14} /> Resumo do escriba
          </h2>
          {resumo && <span className="ui-grupo__nota">escrito em {dataHora(resumo.geradoEm)}</span>}
        </div>
        {resumo ? (
          <dl className="ui-props">
            <dt>Problema</dt>
            <dd>{resumo.problema}</dd>
            <dt>Já feito</dt>
            <dd>{resumo.feito}</dd>
            <dt>Falta</dt>
            <dd>{resumo.falta}</dd>
          </dl>
        ) : (
          <p className="ui-nota m-0">
            Ainda sem resumo.{pode(usuario.papel, "escriba.usar") && <> No escriba, peça: “resume o item {m.id}”.</>}
          </p>
        )}
      </section>

      {numeroChamado !== null && (
        <Suspense
          fallback={
            <section className="ui-grupo" aria-busy>
              <h2 className="ui-secao">Lendo o chamado {numeroChamado} no GLPI…</h2>
              <Esqueleto altura={56} />
            </section>
          }
        >
          <ChamadoGlpi numero={numeroChamado} missaoId={m.id} />
        </Suspense>
      )}
      {editar && m.origem === "glpi" && numeroChamado === null && (
        <p className="ui-nota m-0">
          <Icone nome="info" tamanho={16} />
          {glpiConfigurado() ? "Informe o número do chamado em “Editar” para ver as evidências." : "O GLPI não está configurado neste servidor."}
        </p>
      )}

      <Artefatos guilda={guilda} lig={{ missaoId: m.id }} itens={(await listarArtefatos(guilda, { missaoId: m.id })).map((a) => ({ id: a.id, titulo: a.titulo, finalidade: a.finalidade, provedor: a.provedor, versao: a.versao, criadoEm: a.criadoEm.toISOString() }))} />

      {pode(usuario.papel, "escriba.usar") && (
        <Suspense fallback={null}>
          <SessoesRelacionadas guilda={guilda} tipo="missao" alvoId={m.id} />
        </Suspense>
      )}

      {pode(usuario.papel, "grimorio.ver") && (
        <Suspense fallback={null}>
          <NotasRelacionadas guilda={guilda} titulo={m.titulo} vinculo={m.vinculo} />
        </Suspense>
      )}

      {editar && pode(usuario.papel, "notas.ver") && <Notas guilda={guilda} id={m.id} inicial={m.notas ?? ""} />}

      {pode(usuario.papel, "notas.ver") && (
        <Acompanhamento
          guilda={guilda}
          missaoId={m.id}
          podeEscrever={editar}
          itens={(await listarAnotacoes(guilda, m.id)).map((a) => ({
            id: a.id,
            autor: a.autor,
            tipoAutor: a.tipoAutor,
            texto: a.texto,
            quando: dataHora(a.criadaEm),
            podeApagar: editar && (usuario.papel === "administrador" || a.usuarioId === usuario.id),
          }))}
        />
      )}
    </div>
  );
}
