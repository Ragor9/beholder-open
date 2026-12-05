// Teste de ponta a ponta do login e dos papéis, contra um servidor DE TESTE com banco vazio
// (nunca contra o banco de uso: este teste cria administrador e usuários).
//
//   GUILDBOARD_DADOS=<pasta vazia> GUILDBOARD_EMAIL_EM_ARQUIVO=1 npx next start -p 3200   (depois de npx next build)
//   (GUILDBOARD_EMAIL_EM_ARQUIVO grava os e-mails em <dados>/caixa-de-saida, para o teste ler o link)
//   npx tsx scripts/testar-acesso.mts http://localhost:3200 <mesma pasta>
//
// Cobre: triagem sem sessão, primeiro acesso com código, entrar/sair, senha provisória e troca
// obrigatória, bloqueio por tentativas, desativação, origem cruzada, e as travas do visualizador.
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [base = "http://localhost:3200", dados = ""] = process.argv.slice(2);
if (!dados) throw new Error("Informe a pasta de dados do servidor de teste");
const ORIGEM = { Origin: base };
let falhas = 0;

async function caso(nome: string, fn: () => Promise<boolean>) {
  let ok = false;
  try {
    ok = await fn();
  } catch (e) {
    console.log(`  erro: ${e instanceof Error ? e.message : e}`);
  }
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}`);
  if (!ok) falhas++;
}

/** Sessão de um usuário: guarda o cookie gb-sessao entre os pedidos. */
class Navegador {
  cookies = new Map<string, string>();
  cabecalho() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  async pedir(caminho: string, init: RequestInit & { json?: unknown } = {}) {
    const headers: Record<string, string> = { ...(init.headers as Record<string, string>), Cookie: this.cabecalho() };
    let body = init.body;
    if (init.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(init.json);
    }
    const r = await fetch(base + caminho, { ...init, headers, body, redirect: "manual" });
    for (const c of r.headers.getSetCookie()) {
      const [par] = c.split(";");
      const [k, ...v] = par.split("=");
      const valor = v.join("=");
      if (/max-age=0|expires=thu, 01 jan 1970/i.test(c) || valor === "") this.cookies.delete(k.trim());
      else this.cookies.set(k.trim(), valor);
    }
    return r;
  }
  async html(caminho: string) {
    const r = await this.pedir(caminho);
    return { status: r.status, local: r.headers.get("location") ?? "", texto: await r.text() };
  }
  entrar(login: string, senha: string) {
    return this.pedir("/api/sessao", { method: "POST", headers: ORIGEM, json: { login, senha } });
  }
}

/** Redireciono pelo proxy (307) ou de dentro da página já em fluxo (NEXT_REDIRECT). */
const vaiPara = (p: { status: number; local: string; texto: string }, alvo: string) =>
  (p.status === 307 && p.local.includes(alvo)) || p.texto.includes(`NEXT_REDIRECT;replace;${alvo};`) || p.texto.includes(`NEXT_REDIRECT;push;${alvo};`);

const SENHA_ADMIN = `adm-${randomBytes(9).toString("hex")}`;
const SENHA_PROVISORIA = `prov-${randomBytes(6).toString("hex")}`;
const SENHA_VIS = `vis-${randomBytes(9).toString("hex")}`;
const anonimo = new Navegador();
const admin = new Navegador();
const vis = new Navegador();

// 1. sem sessão
await caso("sem sessão, página vai para /entrar", async () => {
  const p = await anonimo.html("/trabalho/quadro");
  return p.status === 307 && p.local.includes("/entrar?volta=%2Ftrabalho%2Fquadro");
});
await caso("sem sessão, API responde 401", async () => (await anonimo.pedir("/api/pessoas", { method: "POST", headers: ORIGEM, json: {} })).status === 401);
await caso("banco vazio mostra o primeiro acesso", async () => (await anonimo.html("/entrar")).texto.includes("Primeiro acesso"));

// 2. primeiro acesso
await caso("código de instalação errado é recusado", async () =>
  (await anonimo.pedir("/api/sessao/configurar", { method: "POST", headers: ORIGEM, json: { codigo: "ERRADO", login: "teste.admin", nome: "Admin", email: "admin@teste.local", senha: SENHA_ADMIN } })).status === 400);
const codigo = readFileSync(path.join(dados, "codigo-instalacao.txt"), "utf8").trim();
await caso("primeiro acesso cria o administrador e entra", async () => {
  const r = await admin.pedir("/api/sessao/configurar", { method: "POST", headers: ORIGEM, json: { codigo, login: "teste.admin", nome: "Admin de teste", email: "admin@teste.local", senha: SENHA_ADMIN } });
  return r.status === 200 && admin.cookies.has("gb-sessao");
});
await caso("código some depois de usado", async () => {
  try {
    readFileSync(path.join(dados, "codigo-instalacao.txt"));
    return false;
  } catch {
    return true;
  }
});
await caso("primeiro acesso não roda de novo", async () =>
  (await anonimo.pedir("/api/sessao/configurar", { method: "POST", headers: ORIGEM, json: { codigo, login: "outro.admin", nome: "X", email: "x@teste.local", senha: SENHA_ADMIN } })).status === 400);

// 3. entrar
await caso("senha errada é recusada com mensagem genérica", async () => {
  const r = await anonimo.entrar("teste.admin", "senha-errada-123");
  return r.status === 401 && ((await r.json()) as { erro: string }).erro === "Usuário ou senha incorretos";
});
await caso("usuário inexistente recebe a mesma mensagem", async () => {
  const r = await anonimo.entrar("ninguem.aqui", "qualquer-coisa-123");
  return r.status === 401 && ((await r.json()) as { erro: string }).erro === "Usuário ou senha incorretos";
});
await caso("entrar sem origem da própria página é recusado", async () => (await anonimo.pedir("/api/sessao", { method: "POST", json: { login: "teste.admin", senha: SENHA_ADMIN } })).status === 403);
await caso("entrar de outro site é recusado", async () =>
  (await anonimo.pedir("/api/sessao", { method: "POST", headers: { Origin: "https://malicioso.exemplo" }, json: { login: "teste.admin", senha: SENHA_ADMIN } })).status === 403);
await caso("administrador entra com a senha certa", async () => {
  const outro = new Navegador();
  return (await outro.entrar("teste.admin", SENHA_ADMIN)).status === 200 && outro.cookies.has("gb-sessao");
});

// 4. pessoas
await caso("criar pessoa sem e-mail é recusado", async () =>
  (await admin.pedir("/api/pessoas", { method: "POST", headers: ORIGEM, json: { login: "sem.email", nome: "X", papel: "visualizador", senha: SENHA_PROVISORIA } })).status === 400);
await caso("administrador cria visualizador com e-mail e senha provisória", async () =>
  (await admin.pedir("/api/pessoas", { method: "POST", headers: ORIGEM, json: { login: "Teste.Visualizador", nome: "Visualizador", email: "Vis@Teste.Local", papel: "visualizador", senha: SENHA_PROVISORIA } })).status === 200);
await caso("e-mail já vinculado a outro usuário é recusado", async () => {
  const r = await admin.pedir("/api/pessoas", { method: "POST", headers: ORIGEM, json: { login: "outro.vis", nome: "X", email: "vis@teste.local", papel: "visualizador", senha: SENHA_PROVISORIA } });
  return r.status === 400 && ((await r.json()) as { erro: string }).erro.includes("e-mail");
});
await caso("usuário repetido é recusado", async () =>
  (await admin.pedir("/api/pessoas", { method: "POST", headers: ORIGEM, json: { login: "teste.visualizador", nome: "X", email: "rep@teste.local", papel: "visualizador", senha: SENHA_PROVISORIA } })).status === 400);
await caso("senha provisória curta é recusada", async () =>
  (await admin.pedir("/api/pessoas", { method: "POST", headers: ORIGEM, json: { login: "curta.senha", nome: "X", email: "curta@teste.local", papel: "visualizador", senha: "123" } })).status === 400);
await caso("página Pessoas e acessos abre para o administrador", async () => (await admin.html("/trabalho/pessoas")).texto.includes("teste.visualizador"));

// 5. senha provisória
await caso("visualizador entra com a provisória (login sem diferenciar maiúsculas)", async () => {
  const r = await vis.entrar("TESTE.visualizador", SENHA_PROVISORIA);
  return r.status === 200 && ((await r.json()) as { trocarSenha: boolean }).trocarSenha === true;
});
await caso("com senha provisória, o painel manda trocar a senha", async () => {
  const p = await vis.html("/trabalho");
  return vaiPara(p, "/trocar-senha");
});
await caso("com senha provisória, API recusa", async () => (await vis.pedir("/api/escriba", { method: "POST", headers: ORIGEM, json: {} })).status === 403);
await caso("troca exige a senha atual certa", async () =>
  (await vis.pedir("/api/sessao/senha", { method: "POST", headers: ORIGEM, json: { atual: "errada-errada", nova: SENHA_VIS } })).status === 400);
await caso("visualizador troca a senha", async () =>
  (await vis.pedir("/api/sessao/senha", { method: "POST", headers: ORIGEM, json: { atual: SENHA_PROVISORIA, nova: SENHA_VIS } })).status === 200);
await caso("a provisória não vale mais", async () => (await new Navegador().entrar("teste.visualizador", SENHA_PROVISORIA)).status === 401);

// 6. travas do visualizador
const recusado = async (caminho: string, init: RequestInit & { json?: unknown } = {}) => [401, 403].includes((await vis.pedir(caminho, init)).status);
await caso("visualizador não usa o escriba", () => recusado("/api/escriba", { method: "POST", headers: ORIGEM, json: {} }));
await caso("visualizador não envia arquivo", () => recusado("/api/pergaminho", { method: "POST", headers: ORIGEM, body: new FormData() }));
await caso("visualizador não abre pergaminho", () => recusado("/api/pergaminho/trabalho/20260101-000000-000000"));
await caso("visualizador não vê evidência de chamado", () => recusado("/api/evidencia/1/1"));
await caso("visualizador não liga avisos", () => recusado("/api/push", { method: "POST", headers: ORIGEM, json: {} }));
await caso("visualizador não cria pessoas", () => recusado("/api/pessoas", { method: "POST", headers: ORIGEM, json: { login: "x.y", nome: "X", papel: "administrador", senha: SENHA_VIS } }));
await caso("visualizador não muda o próprio papel", async () => {
  const lista = await admin.html("/trabalho/pessoas");
  void lista;
  return recusado("/api/pessoas", { method: "PATCH", headers: ORIGEM, json: { id: 2, papel: "administrador" } });
});
const salao = await vis.html("/trabalho");
await caso("visualizador vê o Salão sem captura nem escriba", async () => salao.status === 200 && !salao.texto.includes("Capturar task") && !salao.texto.includes("Abrir o escriba"));
const quadro = await vis.html("/trabalho/quadro?tipo=tarefas");
await caso("Quadro do visualizador sem Nova task", async () => quadro.status === 200 && quadro.texto.includes("Task") && !quadro.texto.includes("Nova task"));
const vezes = (t: string, m: string) => t.split(m).length - 1;
for (const t of ["grimorio", "corvos", "calendario", "contas", "pessoas", "sessoes"]) {
  const p = await vis.html(`/trabalho/${t}`);
  await caso(`visualizador barrado em /${t}`, async () => vezes(p.texto, "NEXT_HTTP_ERROR_FALLBACK;403") > 0);
}
await caso("visualizador vê a Crônica sem registrar feito", async () => {
  const p = await vis.html("/trabalho/cronica");
  return p.status === 200 && p.texto.includes("Relatório da quinzena") && !p.texto.includes("Registrar um feito");
});
await caso("cookie de 'ver como' não promove o visualizador", async () => {
  vis.cookies.set("gb-ver-como", "administrador");
  const p = await vis.html("/trabalho/pessoas");
  vis.cookies.delete("gb-ver-como");
  return vezes(p.texto, "NEXT_HTTP_ERROR_FALLBACK;403") > 0;
});

// 7. administrador continua com tudo
const salaoAdm = await admin.html("/trabalho");
await caso("Chamados (GLPI) separado de Task; Nova task só em Task", async () => {
  const t = await admin.html("/trabalho/quadro?tipo=tarefas");
  const m = await admin.html("/trabalho/quadro?tipo=missoes");
  return t.texto.includes("Nova task") && !m.texto.includes("Nova task") && m.texto.includes("Nenhum chamado em acompanhamento");
});
await caso("anexo HTML chega com o texto extraído e volta só como download protegido", async () => {
  const f = new FormData();
  f.set("guilda", "trabalho");
  f.set("arquivo", new File(["<html><head><title>Demandas</title><script>alert(1)</script></head><body><table><tr><th>Item</th></tr><tr><td>Revisar caixa</td></tr></table></body></html>"], "demandas.html", { type: "text/html" }));
  const r = await admin.pedir("/api/pergaminho", { method: "POST", headers: ORIGEM, body: f });
  const p = (await r.json()) as { id: string; temTexto: boolean };
  const o = await admin.pedir(`/api/pergaminho/trabalho/${p.id}`);
  return r.status === 200 && p.temTexto && (o.headers.get("content-disposition") ?? "").startsWith("attachment") && (o.headers.get("content-security-policy") ?? "").includes("sandbox");
});
// (os itens do menu da conta só montam quando ele abre; o acesso a Pessoas é testado pela página)
await caso("administrador tem captura, escriba e menu da conta", async () => salaoAdm.texto.includes("Capturar task") && salaoAdm.texto.includes("Abrir o escriba") && salaoAdm.texto.includes("Conta de Admin de teste"));
await caso("administrador simulando visualizador perde o acesso a Pessoas", async () => {
  admin.cookies.set("gb-ver-como", "visualizador");
  const p = await admin.html("/trabalho/pessoas");
  admin.cookies.delete("gb-ver-como");
  return vezes(p.texto, "NEXT_HTTP_ERROR_FALLBACK;403") > 0;
});
await caso("Contas de trabalho separa o e-mail de trabalho do e-mail da conta", async () => {
  const p = await admin.html("/trabalho/contas");
  return p.texto.includes("E-mail de trabalho") && p.texto.includes("só serve para recuperar a senha");
});
await caso("não dá para desativar o último administrador", async () =>
  (await admin.pedir("/api/pessoas", { method: "PATCH", headers: ORIGEM, json: { id: 1, ativo: false } })).status === 400);

// 7b. esqueci a senha
const caixa = path.join(dados, "caixa-de-saida");
const emails = () => {
  try {
    return readdirSync(caixa).sort();
  } catch {
    return [] as string[];
  }
};
const ultimoEmail = () => {
  const l = emails();
  return l.length ? readFileSync(path.join(caixa, l[l.length - 1]), "utf8") : "";
};
const SENHA_NOVA = `rec-${randomBytes(9).toString("hex")}`;
let link = "";
await caso("pedido de recuperação sem origem da página é recusado", async () =>
  (await anonimo.pedir("/api/sessao/recuperar", { method: "POST", json: { identificador: "teste.visualizador" } })).status === 403);
await caso("usuário inexistente recebe a mesma resposta e nenhum e-mail sai", async () => {
  const antes = emails().length;
  const r = await anonimo.pedir("/api/sessao/recuperar", { method: "POST", headers: ORIGEM, json: { identificador: "nao.existe" } });
  return r.status === 200 && emails().length === antes;
});
await caso("pedido pelo e-mail manda o link para o e-mail vinculado", async () => {
  const r = await anonimo.pedir("/api/sessao/recuperar", { method: "POST", headers: ORIGEM, json: { identificador: "VIS@teste.local" } });
  const m = ultimoEmail();
  link = m.match(/\/redefinir-senha\?t=([A-Za-z0-9_-]+)/)?.[1] ?? "";
  return r.status === 200 && m.startsWith("Para: vis@teste.local") && link.length > 20;
});
await caso("segundo pedido em menos de 2 min não manda outro e-mail", async () => {
  const antes = emails().length;
  await anonimo.pedir("/api/sessao/recuperar", { method: "POST", headers: ORIGEM, json: { identificador: "teste.visualizador" } });
  return emails().length === antes;
});
await caso("tela do link mostra o formulário", async () => (await anonimo.html(`/redefinir-senha?t=${link}`)).texto.includes("Crie uma senha nova"));
await caso("link falso mostra 'vencido'", async () => (await anonimo.html("/redefinir-senha?t=falso")).texto.includes("Link vencido"));
const recuperado = new Navegador();
await caso("senha nova pelo link entra direto", async () => {
  const r = await recuperado.pedir("/api/sessao/redefinir", { method: "POST", headers: ORIGEM, json: { token: link, nova: SENHA_NOVA } });
  return r.status === 200 && recuperado.cookies.has("gb-sessao");
});
await caso("link não vale de novo", async () =>
  (await anonimo.pedir("/api/sessao/redefinir", { method: "POST", headers: ORIGEM, json: { token: link, nova: `x${SENHA_NOVA}` } })).status === 400);
await caso("a senha antiga deixou de valer e a sessão antiga caiu", async () => {
  const p = await vis.html("/trabalho");
  return (await new Navegador().entrar("teste.visualizador", SENHA_VIS)).status === 401 && vaiPara(p, "/entrar");
});
await caso("aviso de senha alterada vai para o e-mail", async () => ultimoEmail().includes("Sua senha do Beholder foi alterada"));
await caso("trocar o próprio e-mail exige a senha", async () =>
  (await recuperado.pedir("/api/sessao/email", { method: "POST", headers: ORIGEM, json: { email: "novo@teste.local", senha: "errada-errada" } })).status === 400);
await caso("troca o próprio e-mail com a senha e o antigo é avisado", async () => {
  const r = await recuperado.pedir("/api/sessao/email", { method: "POST", headers: ORIGEM, json: { email: "novo@teste.local", senha: SENHA_NOVA } });
  const m = ultimoEmail();
  return r.status === 200 && m.startsWith("Para: vis@teste.local") && m.includes("novo@teste.local");
});
await caso("Minha conta mostra o e-mail novo", async () => (await recuperado.html("/conta")).texto.includes("novo@teste.local"));
vis.cookies = recuperado.cookies;
const SENHA_VIS_ATUAL = SENHA_NOVA;

// 7c. projetos e barra lateral (etapa 2)
await caso("projeto com pasta inexistente é recusado", async () =>
  (await admin.pedir("/api/projetos", { method: "POST", headers: ORIGEM, json: { guilda: "trabalho", nome: "Fantasma", pasta: path.join(dados, "nao-existe") } })).status === 400);
await caso("administrador cria projeto numa pasta que existe", async () =>
  (await admin.pedir("/api/projetos", { method: "POST", headers: ORIGEM, json: { guilda: "trabalho", nome: "Projeto de teste", pasta: dados, descricao: "pasta do teste" } })).status === 200);
await caso("Gerenciar projetos lista o projeto novo", async () => (await admin.html("/trabalho/projetos")).texto.includes("Projeto de teste"));
await caso("barra lateral do administrador mostra o projeto e 'Nova conversa'", async () => {
  const p = await admin.html("/trabalho/quadro");
  return p.texto.includes("Projeto de teste") && p.texto.includes("Nova conversa") && p.texto.includes("Gerenciar projetos");
});
await caso("visualizador não cria projeto", async () =>
  [401, 403].includes((await recuperado.pedir("/api/projetos", { method: "POST", headers: ORIGEM, json: { guilda: "trabalho", nome: "X", pasta: dados } })).status));
await caso("visualizador não mexe em sessões de agente", async () =>
  [401, 403].includes((await recuperado.pedir("/api/sessoes-agente", { method: "DELETE", headers: ORIGEM, json: { guilda: "trabalho", id: 1 } })).status));
await caso("visualizador vê os projetos na barra, sem conversas nem gerência", async () => {
  const p = await recuperado.html("/trabalho/quadro");
  return p.texto.includes("Projeto de teste") && !p.texto.includes("Nova conversa") && !p.texto.includes("Gerenciar projetos");
});
await caso("visualizador barrado em /projetos", async () => vezes((await recuperado.html("/trabalho/projetos")).texto, "NEXT_HTTP_ERROR_FALLBACK;403") > 0);
await caso("visualizador não abre terminal", async () => (await recuperado.pedir("/api/terminais", { method: "POST", headers: ORIGEM, json: { guilda: "trabalho" } })).status === 403);
await caso("visualizador não lista terminais", async () => (await recuperado.pedir("/api/terminais")).status === 403);

// opcional: deixa uma sessão de administrador para olhar a tela no navegador (só servidor de teste)
if (process.env.GB_TESTE_SESSAO) {
  const extra = new Navegador();
  await extra.entrar("teste.admin", SENHA_ADMIN);
  writeFileSync(process.env.GB_TESTE_SESSAO, extra.cookies.get("gb-sessao") ?? "");
}

// 8. bloqueio, desativação e saída
await caso("5 senhas erradas bloqueiam o usuário, mesmo com a certa depois", async () => {
  const n = new Navegador();
  for (let i = 0; i < 5; i++) await n.entrar("teste.visualizador", `errada-${i}-errada`);
  const r = await n.entrar("teste.visualizador", SENHA_VIS_ATUAL);
  return r.status === 401 && ((await r.json()) as { erro: string }).erro.includes("bloqueado");
});
await caso("nova senha provisória do administrador desbloqueia e derruba as sessões", async () => {
  const r = await admin.pedir("/api/pessoas", { method: "PATCH", headers: ORIGEM, json: { id: 2, senha: SENHA_PROVISORIA } });
  const p = await vis.html("/trabalho");
  return r.status === 200 && vaiPara(p, "/entrar");
});
await caso("desativado não entra", async () => {
  await admin.pedir("/api/pessoas", { method: "PATCH", headers: ORIGEM, json: { id: 2, ativo: false } });
  return (await new Navegador().entrar("teste.visualizador", SENHA_PROVISORIA)).status === 401;
});
await caso("sair encerra a sessão", async () => {
  const token = admin.cookies.get("gb-sessao")!;
  await admin.pedir("/api/sessao", { method: "DELETE", headers: ORIGEM });
  const velho = new Navegador();
  velho.cookies.set("gb-sessao", token);
  const p = await velho.html("/trabalho");
  return vaiPara(p, "/entrar");
});

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
