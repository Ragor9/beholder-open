import { notFound } from "next/navigation";
import { ehGuilda, type SlugGuilda } from "./guildas-dados";

export * from "./guildas-dados";

/** Para páginas: guilda desconhecida vira 404. */
export async function exigirGuilda(params: Promise<{ guilda: string }>): Promise<SlugGuilda> {
  const { guilda } = await params;
  if (!ehGuilda(guilda)) notFound();
  return guilda;
}
