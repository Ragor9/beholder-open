import { CartaoBriefing } from "@/componentes/cartao-briefing";
import { usuarioAtual } from "@/lib/acesso";
import { pode } from "@/lib/permissoes";
import { briefingDaHora, montarBriefing, type Briefing } from "@/lib/briefing";
import { hojeSP } from "@/lib/tempo";

/** Briefing da manhã (5h–13h) ou fechamento do dia (a partir de 16h30) no topo do Salão. */
export async function BriefingSalao({ guilda }: { guilda: string }) {
  const u = await usuarioAtual();
  if (!pode(u?.papel, "briefing.ver")) return null;
  const tipo = briefingDaHora();
  if (!tipo) return null;
  const briefing = await montar(guilda, tipo);
  if (!briefing) return null;
  return <CartaoBriefing briefing={briefing} dia={hojeSP()} />;
}

async function montar(guilda: string, tipo: "manha" | "tarde"): Promise<Briefing | null> {
  try {
    return await montarBriefing(guilda, tipo);
  } catch {
    return null;
  }
}
