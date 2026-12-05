import { cookies } from "next/headers";
import { COOKIE_SESSAO, COOKIE_VER_COMO, entrar, mesmaOrigem, opcoesCookieSessao, origemDoPedido, sair } from "@/lib/acesso";

// Entrar (POST) e sair (DELETE). Rota pública por natureza: é por ela que se ganha a sessão.
// (scripts/checar-permissoes.mts sabe disso.)

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const corpo = (await req.json().catch(() => null)) as { login?: unknown; senha?: unknown } | null;
  const login = typeof corpo?.login === "string" ? corpo.login : "";
  const senha = typeof corpo?.senha === "string" ? corpo.senha : "";
  if (!login || !senha) return Response.json({ erro: "Informe usuário e senha" }, { status: 400 });
  try {
    const r = await entrar({ login, senha, aparelho: req.headers.get("user-agent"), origem: origemDoPedido(req) });
    const jar = await cookies();
    jar.set(COOKIE_SESSAO, r.token, opcoesCookieSessao());
    jar.delete(COOKIE_VER_COMO);
    return Response.json({ ok: true, trocarSenha: r.trocarSenha });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "Não foi possível entrar" }, { status: 401 });
  }
}

export async function DELETE(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "Origem não permitida" }, { status: 403 });
  const jar = await cookies();
  await sair(jar.get(COOKIE_SESSAO)?.value);
  jar.delete(COOKIE_SESSAO);
  jar.delete(COOKIE_VER_COMO);
  return Response.json({ ok: true });
}
