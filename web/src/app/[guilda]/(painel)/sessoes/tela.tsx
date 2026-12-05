import { Suspense } from "react";
import { connection } from "next/server";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Emblema, Esqueleto } from "@/componentes/ui/basicos";
import { SegmentosLink } from "@/componentes/ui/navegacao";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { indexarSessoes, listarSessoes } from "@/lib/sessoes-ia";
import { dataHora } from "@/lib/tempo";
import { ProcurarSessoes } from "./partes";

// Sessões de IA (D-39): as conversas do Claude e do Codex nas pastas dos projetos deste espaço,
// abertas no painel ou fora dele. Organizar = ligar a uma atividade, revisar o resumo, levar ao diário.

export function PaginaSessoes({ params, searchParams }: PageProps<"/[guilda]/sessoes">) {
  return (
    <Suspense
      fallback={
        <div className="ui-tela" aria-busy>
          <Esqueleto largura="40%" altura={28} />
          <Esqueleto altura={80} />
        </div>
      }
    >
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const NOME_PROVEDOR = { "claude-code": "Claude", codex: "Codex" } as const;

export async function Conteudo({
  params,
  searchParams,
}: {
  params: Promise<{ guilda: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("escriba.usar");
  const sp = await searchParams;
  await connection();
  await indexarSessoes().catch(() => 0);
  const todas = await listarSessoes(guilda);
  const ver = sp.ver === "organizadas" || sp.ver === "arquivadas" ? sp.ver : "organizar";
  const filtro = { organizar: "nova", organizadas: "organizada", arquivadas: "arquivada" } as const;
  const lista = todas.filter((s) => s.estado === filtro[ver]);
  const conta = (e: string) => todas.filter((s) => s.estado === e).length;
  const base = `/${guilda}/sessoes`;

  return (
    <div className="ui-tela">
      <div className="ui-tela__topo">
        <h1 className="gb-rotulo m-0" style={{ fontSize: 16, lineHeight: "22px" }}>
          Sessões de IA <span className="ui-contador">{todas.length}</span>
        </h1>
        <SegmentosLink
          rotulo="Filtrar sessões"
          opcoes={(["organizar", "organizadas", "arquivadas"] as const).map((v) => ({
            href: v === "organizar" ? base : `${base}?ver=${v}`,
            rotulo: (
              <>
                {v === "organizar" ? "Para organizar" : v === "organizadas" ? "Organizadas" : "Arquivadas"} <span className="ui-contador">{conta(filtro[v])}</span>
              </>
            ),
            ativa: ver === v,
          }))}
        />
        <ProcurarSessoes />
      </div>
      <p className="ui-legenda m-0">
        Conversas do Claude Code e do Codex nas pastas dos projetos deste espaço, dos últimos 90 dias. O conteúdo só é lido quando você abre a sessão.
      </p>
      {lista.length ? (
        <div className="ui-lista ui-lista--caixa">
          {lista.map((s) => (
            <LinkQuadro key={s.id} href={`${base}/${s.id}`} className="ui-linha no-underline" style={{ color: "inherit" }}>
              <Emblema>{NOME_PROVEDOR[s.provedor]}</Emblema>
              <span className="flex flex-col min-w-0">
                <span className="ui-linha__titulo">{s.titulo}</span>
                <span className="ui-linha__meta">
                  {s.projeto ?? "sem projeto"}
                  {s.fim ? ` · ${dataHora(s.fim)}` : ""}
                  {s.doPainel ? " · aberta no painel" : ""}
                  {s.vinculos ? ` · ${s.vinculos} atividade(s)` : ""}
                  {s.feitoId ? " · no diário" : s.resumoOrigem === "escriba" ? " · resumo a revisar" : s.resumoOrigem === "revisado" ? " · resumo revisado" : ""}
                </span>
              </span>
              <span />
            </LinkQuadro>
          ))}
        </div>
      ) : (
        <p className="ui-vazio ui-lista--caixa">
          {ver === "organizar" ? "Nada para organizar. Sessões novas aparecem aqui sozinhas." : "Nenhuma sessão aqui."}
        </p>
      )}
    </div>
  );
}
