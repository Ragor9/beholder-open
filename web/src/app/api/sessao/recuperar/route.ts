import { mesmaOrigem, origemDoPedido, pedirRecuperacao } from "@/lib/acesso";

// "Esqueci a senha": manda o link para o e-mail vinculado. Resposta sempre igual (não revela
// quem existe). Rota pública por natureza.

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = (await req.json().catch(() => null)) as { identificador?: unknown } | null;
  const identificador = typeof c?.identificador === "string" ? c.identificador : "";
  try {
    await pedirRecuperacao(identificador, origemDoPedido(req));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg.startsWith("Muitos pedidos")) return Response.json({ erro: msg }, { status: 429 });
    console.error("[recuperar senha]", msg);
    return Response.json({ erro: "Não foi possível enviar o e-mail agora. Tente mais tarde ou fale com o administrador." }, { status: 503 });
  }
  return Response.json({ ok: true });
}
