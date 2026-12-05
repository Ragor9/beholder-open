// Acompanhamento da task (D-47):  GUILDBOARD_DADOS=<pasta vazia> npx tsx --conditions=react-server scripts/testar-anotacoes.mts
import { banco, schema } from "../src/db";
import { apagarAnotacao, criarAnotacao, listarAnotacoes } from "../src/lib/anotacoes";

const db = await banco();
const G = "trabalho";
const [m] = await db.insert(schema.missoes).values({ guilda: G, titulo: "Teste fictício", origem: "demanda" } as never).returning();
const [u] = await db.insert(schema.usuarios).values({ login: "teste.anotacao", nome: "Pessoa Teste", senhaHash: "x" } as never).returning();
const casos: [string, boolean][] = [];
const ok = (n: string, v: boolean) => casos.push([n, v]);
const erro = async (f: () => Promise<unknown>) => f().then(() => false, () => true);

const a1 = await criarAnotacao({ guilda: G, missaoId: m.id, texto: "  primeira\nlinha dois  ", tipoAutor: "pessoa", autor: "Pessoa Teste", usuarioId: u.id });
const a2 = await criarAnotacao({ guilda: G, missaoId: m.id, texto: "levantamento", tipoAutor: "claude", autor: "Claude" });
const lista = await listarAnotacoes(G, m.id);
ok("lista em ordem de envio", lista.map((a) => a.id).join() === `${a1.id},${a2.id}`);
ok("apara as pontas e mantém a quebra de linha", a1.texto === "primeira\nlinha dois");
ok("grava data e hora", a1.criadaEm instanceof Date);
ok("recusa vazio", await erro(() => criarAnotacao({ guilda: G, missaoId: m.id, texto: "   ", tipoAutor: "pessoa", autor: "x" })));
ok("recusa task de outro espaço", await erro(() => criarAnotacao({ guilda: "pessoal", missaoId: m.id, texto: "x", tipoAutor: "pessoa", autor: "x" })));
ok("recusa autor inválido", await erro(() => criarAnotacao({ guilda: G, missaoId: m.id, texto: "x", tipoAutor: "xpto" as never, autor: "x" })));
ok("outro espaço não enxerga", (await listarAnotacoes("pessoal", m.id)).length === 0);
ok("não apaga a de outra pessoa", await erro(() => apagarAnotacao(G, a2.id, { usuarioId: u.id, qualquer: false })));
await apagarAnotacao(G, a1.id, { usuarioId: u.id, qualquer: false });
ok("apaga a própria", (await listarAnotacoes(G, m.id)).length === 1);
await apagarAnotacao(G, a2.id, { usuarioId: u.id, qualquer: true });
ok("administrador apaga qualquer uma", (await listarAnotacoes(G, m.id)).length === 0);
await criarAnotacao({ guilda: G, missaoId: m.id, texto: "some com a task", tipoAutor: "pessoa", autor: "x" });
await db.delete(schema.missoes).where((await import("drizzle-orm")).eq(schema.missoes.id, m.id));
ok("apagar a task leva as anotações", (await listarAnotacoes(G, m.id)).length === 0);

for (const [n, v] of casos) console.log(`${v ? "ok  " : "FALHOU"} ${n}`);
const falhas = casos.filter(([, v]) => !v).length;
console.log(falhas ? `${falhas} falha(s)` : `${casos.length} casos ok`);
process.exit(falhas ? 1 : 0);
