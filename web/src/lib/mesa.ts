import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { banco, schema } from "@/db";
import { COMPONENTES_MESA, FUNDOS, INICIOS_TERMINAL, caminhoValido, type DadosMesa } from "./mesa-catalogo";

// Área de trabalho (etapa 8): leitura e gravação da organização de cada pessoa em cada guilda.
// Grava só a organização (o JSON do dockview e o caminho de cada quadro). A revisão evita que
// duas janelas se sobrescrevam sem aviso: quem grava com revisão velha recebe o que está salvo.

const { mesas } = schema;
const TAMANHO_MAXIMO = 256 * 1024;

const painelSchema = z
  .object({
    id: z.string().min(1).max(80),
    contentComponent: z.enum(COMPONENTES_MESA),
    title: z.string().max(120).optional(),
    params: z.record(z.string(), z.unknown()).optional(),
  })
  .loose()
  .superRefine((p, ctx) => {
    if (p.contentComponent === "pagina" && !caminhoValido(p.params?.caminho)) ctx.addIssue({ code: "custom", message: "Caminho de quadro inválido" });
    if (p.contentComponent === "terminal") {
      const id = p.params?.terminalId;
      if (!(INICIOS_TERMINAL as readonly unknown[]).includes(p.params?.inicio)) ctx.addIssue({ code: "custom", message: "Terminal inválido" });
      if (id != null && (typeof id !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(id))) ctx.addIssue({ code: "custom", message: "Terminal inválido" });
    }
  });

const layoutSchema = z
  .object({
    grid: z.object({}).loose(),
    panels: z.record(z.string(), painelSchema),
  })
  .loose()
  .nullable();

const dadosMesaSchema = z.object({
  versao: z.literal(1),
  ativo: z.string().min(1).max(40),
  escritorios: z
    .array(
      z.object({
        id: z.string().regex(/^[A-Za-z0-9-]{1,40}$/),
        nome: z.string().trim().min(1).max(40),
        fundo: z.enum(FUNDOS),
        layout: layoutSchema,
      }),
    )
    .min(1)
    .max(8),
});

export function validarDados(bruto: unknown): { ok: true; dados: DadosMesa } | { ok: false; erro: string } {
  if (JSON.stringify(bruto ?? null).length > TAMANHO_MAXIMO) return { ok: false, erro: "Organização grande demais" };
  const r = dadosMesaSchema.safeParse(bruto);
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message ?? "Organização inválida" };
  if (!r.data.escritorios.some((e) => e.id === r.data.ativo)) return { ok: false, erro: "Escritório ativo inexistente" };
  return { ok: true, dados: r.data as DadosMesa };
}

export async function lerMesa(usuarioId: number, guilda: string): Promise<{ revisao: number; dados: DadosMesa | null }> {
  const db = await banco();
  const [linha] = await db.select().from(mesas).where(and(eq(mesas.usuarioId, usuarioId), eq(mesas.guilda, guilda))).limit(1);
  if (!linha) return { revisao: 0, dados: null };
  const v = validarDados(linha.dados);
  return { revisao: linha.revisao, dados: v.ok ? v.dados : null };
}

/** Grava se `esperada` for a revisão atual (0 = ainda não existe). Senão devolve o que está salvo. */
export async function gravarMesa(
  usuarioId: number,
  guilda: string,
  esperada: number,
  dados: DadosMesa,
): Promise<{ ok: true; revisao: number } | { ok: false; atual: { revisao: number; dados: DadosMesa | null } }> {
  const db = await banco();
  const agora = new Date();
  if (esperada === 0) {
    const criada = await db.insert(mesas).values({ usuarioId, guilda, dados, revisao: 1, atualizadaEm: agora }).onConflictDoNothing().returning({ revisao: mesas.revisao });
    if (criada.length) return { ok: true, revisao: 1 };
  } else {
    const feita = await db
      .update(mesas)
      .set({ dados, revisao: esperada + 1, atualizadaEm: agora })
      .where(and(eq(mesas.usuarioId, usuarioId), eq(mesas.guilda, guilda), eq(mesas.revisao, esperada)))
      .returning({ revisao: mesas.revisao });
    if (feita.length) return { ok: true, revisao: feita[0].revisao };
  }
  return { ok: false, atual: await lerMesa(usuarioId, guilda) };
}
