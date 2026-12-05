import { mesmaOrigem, recusaDaRota } from "@/lib/acesso";
import { redimensionarTerminal } from "@/lib/terminais";

// Colunas e linhas da tela (o xterm avisa quando a gaveta muda de tamanho).
export async function POST(req: Request, { params }: RouteContext<"/api/terminais/[id]/tamanho">) {
  const recusa = await recusaDaRota("terminal.usar");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = (await req.json().catch(() => null)) as { cols?: unknown; rows?: unknown } | null;
  const cols = Number(c?.cols);
  const rows = Number(c?.rows);
  if (!Number.isFinite(cols) || !Number.isFinite(rows)) return Response.json({ erro: "Tamanho inválido" }, { status: 400 });
  return redimensionarTerminal((await params).id, cols, rows) ? Response.json({ ok: true }) : Response.json({ erro: "Terminal fechado" }, { status: 410 });
}
