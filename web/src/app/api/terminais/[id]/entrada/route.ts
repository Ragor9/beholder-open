import { mesmaOrigem, recusaDaRota } from "@/lib/acesso";
import { escreverNoTerminal } from "@/lib/terminais";

// O que o dono digita no terminal (teclas, colar). Até 64 mil caracteres por envio.
export async function POST(req: Request, { params }: RouteContext<"/api/terminais/[id]/entrada">) {
  const recusa = await recusaDaRota("terminal.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = (await req.json().catch(() => null)) as { dados?: unknown } | null;
  if (typeof c?.dados !== "string" || !c.dados || c.dados.length > 65_536) return Response.json({ erro: "Entrada inválida" }, { status: 400 });
  return escreverNoTerminal((await params).id, c.dados) ? Response.json({ ok: true }) : Response.json({ erro: "Terminal fechado" }, { status: 410 });
}
