import { recusaDaRota } from "@/lib/acesso";
import { atualizarLimites } from "@/lib/limites";
import { resumoConsumo } from "@/lib/runtime";

// Consumo dos agentes: tokens de hoje e dos últimos 7 dias por modelo, e as janelas de limite.
// As janelas vêm dos próprios CLIs (lib/limites.ts), relidas no máximo a cada 90 s; com
// ?esperar=1 a resposta espera a leitura terminar (painel aberto).

export async function GET(req: Request) {
  const recusa = await recusaDaRota("escriba.usar");
  if (recusa) return recusa;
  const esperar = new URL(req.url).searchParams.get("esperar") === "1";
  const { atualizando, espera } = atualizarLimites();
  if (esperar && atualizando) await espera;
  return Response.json({ ...(await resumoConsumo()), atualizando: atualizando && !esperar });
}
