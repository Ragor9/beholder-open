import { Suspense } from "react";
import { connection } from "next/server";
import type { Corvo } from "@/db/schema";
import { AvisosAparelho } from "@/componentes/avisos-aparelho";
import { Emblema, Esqueleto } from "@/componentes/ui/basicos";
import { chavePublica } from "@/lib/avisos";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { listarCorvos } from "@/lib/missoes";
import { dataHora, hojeSP } from "@/lib/tempo";
import { NovoCorvo, RemoverCorvo } from "./partes";

const REPETICAO: Record<string, string> = {
  diaria: "todo dia",
  semanal: "toda semana",
  quinzenal: "a cada 15 dias",
  mensal: "todo mês",
};

// Corvos (R3 do redesign): lembretes em linhas por período, avisos do aparelho e o formulário.

export function PaginaCorvos({ params }: PageProps<"/[guilda]/corvos">) {
  return (
    <>
      <h1 className="so-leitor">Lembretes</h1>
      <Suspense
        fallback={
          <div className="ui-tela" aria-busy>
            <Esqueleto altura={44} />
            <Esqueleto altura={44} />
          </div>
        }
      >
        <Conteudo params={params} />
      </Suspense>
    </>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]/corvos">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("corvos.ver");
  await connection();
  const { deHoje, proximos, passados } = separar(await listarCorvos(guilda));

  return (
    <div className="ui-tela">
      <AvisosAparelho chavePublica={chavePublica()} />
      <Lista titulo="Hoje" corvos={deHoje} guilda={guilda} vazio="Nenhum lembrete para hoje." />
      <Lista titulo="Próximos dias" corvos={proximos} guilda={guilda} vazio="Nenhum lembrete marcado." />
      {passados.length > 0 && <Lista titulo="Passaram da hora" corvos={passados} guilda={guilda} vazio="" apagado />}
      <NovoCorvo guilda={guilda} />
    </div>
  );
}

/** Hoje (ainda por voar), dias seguintes e os que já passaram. */
function separar(corvos: Corvo[], agora = new Date()) {
  const hoje = hojeSP(agora);
  const t = agora.getTime();
  return {
    deHoje: corvos.filter((c) => hojeSP(c.quando) === hoje && c.quando.getTime() >= t),
    proximos: corvos.filter((c) => hojeSP(c.quando) > hoje),
    passados: corvos.filter((c) => c.quando.getTime() < t),
  };
}

function Lista({ titulo, corvos, guilda, vazio, apagado }: { titulo: string; corvos: Corvo[]; guilda: string; vazio: string; apagado?: boolean }) {
  return (
    <section className="ui-grupo">
      <h2 className="ui-secao">
        {titulo}
        {corvos.length > 0 && <span className="ui-contador">{corvos.length}</span>}
      </h2>
      {corvos.length === 0 ? (
        <p className="ui-legenda m-0">{vazio}</p>
      ) : (
        <div className="ui-lista ui-lista--caixa">
          {corvos.map((c) => (
            <div key={c.id} className="ui-linha ui-linha--densa" style={{ gridTemplateColumns: "auto minmax(0, 1fr) auto" }}>
              <span className="ui-mono ui-texto-2" style={{ fontSize: 12, minWidth: 104 }}>
                {dataHora(c.quando)}
              </span>
              <span className="flex items-center gap-2 min-w-0 flex-wrap" style={apagado ? { color: "var(--gb-texto-3)" } : undefined}>
                <span className="ui-linha__titulo">{c.texto}</span>
                {c.repeticao && <Emblema>{REPETICAO[c.repeticao] ?? c.repeticao}</Emblema>}
                {apagado && <Emblema>{c.disparadoEm ? "avisou" : "sem aviso"}</Emblema>}
              </span>
              <RemoverCorvo guilda={guilda} id={c.id} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
