import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { LinkQuadro } from "@/componentes/link-quadro";
import { Emblema, Esqueleto, Icone } from "@/componentes/ui/basicos";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { atividadesParaVincular, obterSessao } from "@/lib/sessoes-ia";
import { dataHora } from "@/lib/tempo";
import { Conversa, EstadoSessao, Resumo, Vinculos } from "../partes";

// Ficha da sessão (D-39): de onde veio, a que atividades serve, o resumo revisado e a conversa.

export function PaginaFichaSessao({ params }: PageProps<"/[guilda]/sessoes/[id]">) {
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

function duracao(a: Date | null, b: Date | null): string | null {
  if (!a || !b) return null;
  const min = Math.round((b.getTime() - a.getTime()) / 60_000);
  if (min < 1) return "menos de 1 min";
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

export async function Conteudo({ params }: { params: Promise<{ guilda: string; id: string }> }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("escriba.usar");
  const { id } = await params;
  await connection();
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();
  const s = await obterSessao(guilda, n);
  if (!s) notFound();
  const opcoes = await atividadesParaVincular(guilda);
  const tempo = duracao(s.inicio, s.fim);

  return (
    <div className="ui-tela">
      <LinkQuadro href={`/${guilda}/sessoes`} className="ui-voltar">
        <Icone nome="voltar" tamanho={14} /> Sessões de IA
      </LinkQuadro>

      <header className="ui-ficha__topo">
        <div className="min-w-0 flex-1">
          <h1 className="ui-ficha__titulo" style={{ overflowWrap: "anywhere" }}>
            {s.titulo}
          </h1>
          <div className="ui-ficha__meta">
            <Emblema>{s.provedor === "codex" ? "Codex" : "Claude"}</Emblema>
            {s.estado === "nova" && <Emblema tom="destaque">para organizar</Emblema>}
            {s.estado === "arquivada" && <Emblema>arquivada</Emblema>}
            {s.feitoId && <Emblema tom="sucesso">no diário</Emblema>}
            <span>{s.projeto ?? "sem projeto"}</span>
            {s.doPainel && <span>aberta no painel</span>}
          </div>
        </div>
        <EstadoSessao guilda={guilda} id={s.id} estado={s.estado} />
      </header>

      <section className="ui-grupo">
        <dl className="ui-props">
          <dt>Início</dt>
          <dd>{s.inicio ? dataHora(s.inicio) : "—"}</dd>
          <dt>Última atividade</dt>
          <dd>
            {s.fim ? dataHora(s.fim) : "—"}
            {tempo ? ` (${tempo})` : ""}
          </dd>
          <dt>Pasta</dt>
          <dd style={{ overflowWrap: "anywhere" }}>{s.pasta}</dd>
          <dt>Retomar no terminal</dt>
          <dd>
            <code>{s.provedor === "codex" ? `codex resume ${s.idExterno}` : `claude --resume ${s.idExterno}`}</code>
          </dd>
        </dl>
      </section>

      <Vinculos
        guilda={guilda}
        id={s.id}
        atuais={s.vinculos.map((v) => ({ ...v, href: v.tipo === "desenvolvimento" ? `/${guilda}/desenvolvimento/${v.id}` : `/${guilda}/missao/${v.id}` }))}
        opcoes={opcoes}
      />

      <Resumo guilda={guilda} id={s.id} inicial={s.resumo} origem={s.resumoOrigem} noDiario={Boolean(s.feitoId)} />

      <Conversa guilda={guilda} id={s.id} />
    </div>
  );
}
