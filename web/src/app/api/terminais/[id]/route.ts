import { mesmaOrigem, recusaDaRota } from "@/lib/acesso";
import { fecharTerminal, obterTerminal } from "@/lib/terminais";

export async function GET(_req: Request, { params }: RouteContext<"/api/terminais/[id]">) {
  const recusa = await recusaDaRota("terminal.usar");
  if (recusa) return recusa;
  const t = obterTerminal((await params).id);
  return t ? Response.json({ terminal: t }) : Response.json({ erro: "Terminal não encontrado" }, { status: 404 });
}

/** Fecha o terminal (encerra o shell e o que estiver rodando nele). */
export async function DELETE(req: Request, { params }: RouteContext<"/api/terminais/[id]">) {
  const recusa = await recusaDaRota("terminal.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  return fecharTerminal((await params).id) ? Response.json({ ok: true }) : Response.json({ erro: "Terminal não encontrado" }, { status: 404 });
}
