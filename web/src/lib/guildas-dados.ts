// Guildas conhecidas (módulo puro: serve à tela, ao servidor e aos scripts de teste).
// O banco recebe as mesmas na primeira migração (src/db/index.ts). Guilda nova: acrescentar aqui e lá.

export const GUILDAS = [
  { slug: "trabalho", nome: "Trabalho", brasao: "arvore" },
  { slug: "pessoal", nome: "Pessoal", brasao: "letra" },
] as const;

/** Guilda que tem a integração com o GLPI (painel de chamados, evidências, crônica). */
export const GUILDA_GLPI = "trabalho";

export type SlugGuilda = (typeof GUILDAS)[number]["slug"];

export function ehGuilda(slug: string): slug is SlugGuilda {
  return GUILDAS.some((g) => g.slug === slug);
}

export function guildaPorSlug(slug: string) {
  return GUILDAS.find((g) => g.slug === slug);
}
