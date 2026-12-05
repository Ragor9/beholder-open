// HTMLs de trabalho (D-43):  GUILDBOARD_DADOS=<pasta vazia> npx tsx --conditions=react-server scripts/testar-artefatos.mts
import { banco, schema } from "../src/db";
import { criarArtefato, lerArtefato, listarArtefatos, removerArtefato } from "../src/lib/artefatos";

const db = await banco();
const G = "trabalho";
const [m] = await db.insert(schema.missoes).values({ guilda: G, titulo: "Teste fictício", origem: "manual" } as never).returning();
const casos: [string, boolean][] = [];
const ok = (n: string, v: boolean) => casos.push([n, v]);
const html = "<!doctype html><html><body><h1>Diagnóstico</h1><script>alert(1)</script></body></html>";

const a1 = await criarArtefato(G, { missaoId: m.id }, { titulo: "Diagnóstico", finalidade: "diagnostico", provedor: "claude", html });
const a2 = await criarArtefato(G, { missaoId: m.id }, { titulo: "Diagnóstico", finalidade: "solucao", provedor: "xpto", html });
ok("primeira versão é 1", a1.versao === 1);
ok("mesmo título vira versão 2", a2.versao === 2);
ok("provedor inválido vira manual", a2.provedor === "manual");
ok("lista os dois", (await listarArtefatos(G, { missaoId: m.id })).length === 2);
ok("lê o conteúdo", (await lerArtefato(G, a1.id))?.html?.toString().includes("Diagnóstico") === true);
const erro = async (f: () => Promise<unknown>) => f().then(() => false, () => true);
ok("recusa vazio", await erro(() => criarArtefato(G, { missaoId: m.id }, { titulo: "x", finalidade: "outro", provedor: "manual", html: "" })));
ok("recusa texto que não é HTML", await erro(() => criarArtefato(G, { missaoId: m.id }, { titulo: "x", finalidade: "outro", provedor: "manual", html: "só texto" })));
ok("recusa sem título", await erro(() => criarArtefato(G, { missaoId: m.id }, { titulo: " ", finalidade: "outro", provedor: "manual", html })));
ok("recusa item de outro espaço", await erro(() => criarArtefato("pessoal", { missaoId: m.id }, { titulo: "x", finalidade: "outro", provedor: "manual", html })));
ok("recusa acima de 2 MB", await erro(() => criarArtefato(G, { missaoId: m.id }, { titulo: "x", finalidade: "outro", provedor: "manual", html: "<p>" + "a".repeat(2 * 1024 * 1024) })));
await removerArtefato(G, a1.id);
ok("remove", (await lerArtefato(G, a1.id)) === null && (await listarArtefatos(G, { missaoId: m.id })).length === 1);
for (const [n, v] of casos) console.log(v ? "ok  " : "FALHOU", n);
if (casos.some(([, v]) => !v)) process.exit(1);
console.log("ok: tudo como esperado");
process.exit(0);
