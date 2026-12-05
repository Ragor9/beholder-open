import { mesmaOrigem, recusaDaRota, usuarioAtual } from "@/lib/acesso";
import { ehGuilda } from "@/lib/guildas";
import { gravarMesa, lerMesa, validarDados } from "@/lib/mesa";

// Área de trabalho: organização dos quadros de quem está usando, nesta guilda.
// A identidade vem só da sessão; ninguém lê nem grava a mesa de outra pessoa.

export async function GET(req: Request) {
  const recusa = await recusaDaRota("painel.ver");
  if (recusa) return recusa;
  const guilda = new URL(req.url).searchParams.get("guilda") ?? "";
  if (!ehGuilda(guilda)) return Response.json({ erro: "Espaço de trabalho desconhecido" }, { status: 400 });
  const u = (await usuarioAtual())!;
  return Response.json(await lerMesa(u.id, guilda), { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: Request) {
  const recusa = await recusaDaRota("painel.ver");
  if (recusa) return recusa;
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const corpo = (await req.json().catch(() => null)) as { guilda?: unknown; revisao?: unknown; dados?: unknown } | null;
  const guilda = typeof corpo?.guilda === "string" ? corpo.guilda : "";
  if (!ehGuilda(guilda)) return Response.json({ erro: "Espaço de trabalho desconhecido" }, { status: 400 });
  const revisao = Number(corpo?.revisao);
  if (!Number.isInteger(revisao) || revisao < 0) return Response.json({ erro: "Revisão inválida" }, { status: 400 });
  const v = validarDados(corpo?.dados);
  if (!v.ok) return Response.json({ erro: v.erro }, { status: 400 });
  const u = (await usuarioAtual())!;
  const r = await gravarMesa(u.id, guilda, revisao, v.dados);
  if (!r.ok) return Response.json({ erro: "A mesa mudou em outra janela", atual: r.atual }, { status: 409 });
  return Response.json({ ok: true, revisao: r.revisao });
}
