import { NextResponse, type NextRequest } from "next/server";

// Porta de entrada. O login é do próprio Guildboard (usuário e senha, src/lib/acesso.ts);
// aqui só há uma triagem barata: sem o cookie de sessão, página vai para /entrar e API recebe
// 401. Quem valida a sessão de verdade, e o papel, é o servidor em cada página, ação e rota.
//
// Livres: as telas de entrar e de recuperar a senha, as rotas de sessão (é por elas que se ganha a sessão), arquivos
// do app instalado e o MCP (protegido pelo próprio token).

const COOKIE_SESSAO = "gb-sessao"; // o mesmo de src/lib/acesso.ts
const LIVRES = [/^\/entrar$/, /^\/recuperar$/, /^\/redefinir-senha$/, /^\/api\/sessao(\/|$)/, /^\/api\/mcp(\/|$)/, /^\/sw\.js$/, /^\/icone\.svg$/];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (LIVRES.some((r) => r.test(pathname))) return NextResponse.next();
  if (req.cookies.get(COOKIE_SESSAO)?.value) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "Entre com seu usuário e senha" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/entrar";
  url.search = pathname === "/" ? "" : `?volta=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/).*)"],
};
