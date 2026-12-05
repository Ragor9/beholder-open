import { cookies } from "next/headers";
import { COOKIE_SESSAO, COOKIE_VER_COMO, mesmaOrigem, opcoesCookieSessao, origemDoPedido, redefinirComLink } from "@/lib/acesso";

// Senha nova pelo link do e-mail de recuperação. Rota pública por natureza: quem prova é o link.

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = (await req.json().catch(() => null)) as { token?: unknown; nova?: unknown } | null;
  const token = typeof c?.token === "string" ? c.token : "";
  const nova = typeof c?.nova === "string" ? c.nova : "";
  try {
    const r = await redefinirComLink({ token, nova, aparelho: req.headers.get("user-agent"), origem: origemDoPedido(req) });
    const jar = await cookies();
    jar.set(COOKIE_SESSAO, r.token, opcoesCookieSessao());
    jar.delete(COOKIE_VER_COMO);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não foi possível redefinir" }, { status: 400 });
  }
}
