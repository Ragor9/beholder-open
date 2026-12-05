import { Suspense } from "react";
import { connection } from "next/server";
import { LinkQuadro } from "@/componentes/link-quadro";
import { SemConta } from "@/componentes/sem-conta";
import { Esqueleto, Icone } from "@/componentes/ui/basicos";
import { agendaDaGuilda, agendaDisponivel, convocacoes, type Convocacao } from "@/lib/agenda";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { diaRelativo, hojeSP, hora, inicioDoDiaSP } from "@/lib/tempo";

// Calendário (R3 do redesign): as convocações dos próximos 7 dias, por dia, em linhas.

export function PaginaCalendario({ params }: PageProps<"/[guilda]/calendario">) {
  return (
    <>
      <h1 className="so-leitor">Calendário</h1>
      <Suspense
        fallback={
          <div className="ui-tela" aria-busy>
            <Esqueleto largura="30%" altura={20} />
            <Esqueleto altura={44} />
          </div>
        }
      >
        <Conteudo params={params} />
      </Suspense>
    </>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]/calendario">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("calendario.ver");
  await connection();
  const agenda = agendaDisponivel() ? await agendaDaGuilda(guilda) : null;
  if (!agenda) return <SemConta guilda={guilda} />;

  const { de, ate, agora } = janela();
  let eventos: Convocacao[];
  try {
    eventos = await convocacoes(agenda, de, ate);
  } catch (e) {
    return (
      <p className="ui-nota ui-nota--perigo">
        <Icone nome="erro" tamanho={16} />
        <span>
          Não consegui ler a agenda: {e instanceof Error ? e.message : "erro desconhecido"}.{" "}
          <LinkQuadro href={`/${guilda}/contas`} className="underline underline-offset-4">
            Ver a agenda ligada
          </LinkQuadro>
        </span>
      </p>
    );
  }

  const porDia = new Map<string, Convocacao[]>();
  for (const e of eventos) {
    if (e.fim.getTime() < agora.getTime()) continue; // já passou
    const k = hojeSP(e.inicio < de ? de : e.inicio);
    porDia.set(k, [...(porDia.get(k) ?? []), e]);
  }

  return (
    <div className="ui-tela">
      {porDia.size === 0 && <p className="ui-vazio ui-lista--caixa">Nenhuma reunião nos próximos 7 dias.</p>}
      {[...porDia.entries()].map(([dia, lista]) => (
        <section key={dia} className="ui-grupo">
          <h2 className="ui-secao first-letter:uppercase">{diaRelativo(new Date(`${dia}T12:00:00-03:00`))}</h2>
          <div className="ui-lista ui-lista--caixa">
            {lista.map((e) => (
              <div key={e.id} className="ui-linha ui-linha--com-acoes" style={{ gridTemplateColumns: "auto minmax(0, 1fr) auto" }}>
                <span className="ui-mono ui-texto-2" style={{ fontSize: 12, minWidth: 92 }}>
                  {e.diaInteiro ? "dia inteiro" : `${hora(e.inicio)} – ${hora(e.fim)}`}
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="ui-linha__titulo">{e.titulo}</span>
                  {e.local && <span className="ui-linha__meta">{e.local}</span>}
                </span>
                {e.meet ? (
                  <a className="ui-botao ui-botao--compacto ui-botao--primario" href={e.meet} target="_blank" rel="noreferrer">
                    <Icone nome="janela" tamanho={14} /> Entrar
                  </a>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="ui-grupo__nota m-0">
        {agenda.rotulo} · atualiza a cada 5 minutos ·{" "}
        <LinkQuadro href={`/${guilda}/contas`} className="underline underline-offset-4">
          agenda ligada
        </LinkQuadro>
      </p>
    </div>
  );
}

/** Hoje (desde a meia-noite) até o fim do sétimo dia. */
function janela(agora = new Date()) {
  const de = inicioDoDiaSP(agora);
  return { de, ate: new Date(de.getTime() + 7 * 86_400_000), agora };
}
