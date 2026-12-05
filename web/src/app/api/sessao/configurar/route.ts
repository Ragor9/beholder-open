import { cookies } from "next/headers";
import { COOKIE_SESSAO, configurarAdministrador, mesmaOrigem, opcoesCookieSessao, origemDoPedido } from "@/lib/acesso";

// Primeiro acesso: cria o administrador com o código de instalação. Só funciona enquanto não
// existe administrador. Rota pública por natureza.

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const c = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const texto = (k: string) => (typeof c?.[k] === "string" ? (c[k] as string) : "");
  try {
    const r = await configurarAdministrador({
      codigo: texto("codigo"),
      login: texto("login"),
      nome: texto("nome"),
      email: texto("email"),
      senha: texto("senha"),
      aparelho: req.headers.get("user-agent"),
      origem: origemDoPedido(req),
    });
    (await cookies()).set(COOKIE_SESSAO, r.token, opcoesCookieSessao());
    return Response.json({ ok: true });
  } catch (e) {
    const msg = e && typeof e === "object" && "issues" in e ? ((e as { issues: { message: string }[] }).issues[0]?.message ?? "Dados inválidos") : e instanceof Error ? e.message : "Não foi possível configurar";
    return Response.json({ erro: msg }, { status: 400 });
  }
}
