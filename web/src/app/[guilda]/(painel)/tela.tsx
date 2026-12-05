import { Suspense } from "react";
import { connection } from "next/server";
import { exigirNaPagina } from "@/lib/acesso";
import { exigirGuilda } from "@/lib/guildas";
import { listarAbertas, listarSugeridas } from "@/lib/missoes";
import { emEspera } from "@/lib/status";
import { hojePorExtenso } from "@/lib/tempo";
import { vista } from "@/lib/vistas";
import { BriefingSalao } from "./briefing-salao";
import { ProximaConvocacao } from "./proxima-convocacao";
import { Salao } from "./salao";

export function PaginaSalao({ params }: PageProps<"/[guilda]">) {
  return (
    <Suspense fallback={<p className="apoio" style={{ color: "var(--tinta-2)" }}>Abrindo o dia…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

export async function Conteudo({ params }: { params: PageProps<"/[guilda]">["params"] }) {
  const guilda = await exigirGuilda(params);
  await exigirNaPagina("painel.ver");
  await connection();
  const abertas = (await listarAbertas(guilda)).filter((m) => !emEspera(m.status));
  const [primeira, ...resto] = abertas.map(vista);
  const sugeridas = (await listarSugeridas(guilda)).length;
  return (
    <Salao
      guilda={guilda}
      hoje={hojePorExtenso()}
      principal={primeira ?? null}
      quadro={resto.slice(0, 3)}
      total={abertas.length}
      sugeridas={sugeridas}
      briefing={
        <Suspense fallback={null}>
          <BriefingSalao guilda={guilda} />
        </Suspense>
      }
      convocacao={
        <Suspense fallback={null}>
          <ProximaConvocacao guilda={guilda} />
        </Suspense>
      }
    />
  );
}
