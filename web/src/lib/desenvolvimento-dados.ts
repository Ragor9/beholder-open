// Nomes e regras da área Desenvolvimento (D-38). Módulo puro: serve à tela e ao servidor.
import type { EtapaDev } from "@/db/schema";

export const INFO_ETAPA: Record<EtapaDev, { rotulo: string; dica: string }> = {
  levantamento: { rotulo: "Levantamento", dica: "Entendendo o problema, o escopo e as dúvidas" },
  desenvolvimento: { rotulo: "Desenvolvimento", dica: "Construindo a solução" },
  validacao: { rotulo: "Validação", dica: "Testando e conferindo com quem pediu" },
  pronto: { rotulo: "Pronto para implantação", dica: "Validado, esperando ir para produção" },
  implantado: { rotulo: "Implantado", dica: "Em produção. Marque só depois de implantar de fato" },
};

/** Seções da documentação de uma entrega, na ordem em que aparecem. */
export const SECOES_DEV = [
  { chave: "objetivo", rotulo: "Problema e objetivo", dica: "O que está errado ou faltando, e o que muda quando estiver pronto." },
  { chave: "origem", rotulo: "Origem", dica: "Quem pediu, por onde e quando. Chamado, task ou iniciativa própria." },
  { chave: "escopo", rotulo: "Escopo e dúvidas abertas", dica: "O que entra, o que fica de fora e o que ainda precisa ser respondido." },
  { chave: "solucao", rotulo: "Solução técnica", dica: "Como foi resolvido: rotinas, pontos de entrada, regras." },
  { chave: "arquivos", rotulo: "Arquivos e decisões", dica: "Fontes alterados e as decisões tomadas no caminho." },
  { chave: "testes", rotulo: "Testes", dica: "Cenários testados, ambiente e resultado de cada um." },
  { chave: "evidencias", rotulo: "Evidências", dica: "Prints, logs, consultas: o que comprova o funcionamento." },
  { chave: "aceite", rotulo: "Aceite", dica: "Quem validou e quando." },
  { chave: "implantacao", rotulo: "Implantação e rollback", dica: "Como sobe para produção e como desfazer se der errado." },
  { chave: "resultado", rotulo: "Resultado", dica: "O que mudou de fato depois de implantado." },
  { chave: "resumo", rotulo: "Resumo para o relatório", dica: "Uma ou duas frases para o relatório quinzenal." },
] as const;
export type ChaveSecao = (typeof SECOES_DEV)[number]["chave"];
export const ehChaveSecao = (c: string): c is ChaveSecao => SECOES_DEV.some((s) => s.chave === c);

// ---------- GitHub: só anotação e links (nada é lido nem escrito no GitHub) ----------

export const REPO = /^[A-Za-z0-9_.-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/;
export const BRANCH = /^[A-Za-z0-9._\/-]{1,200}$/;
export const SHA = /^[0-9a-f]{7,40}$/i;

/** Aceita "dono/repo" ou o endereço do repositório no GitHub. */
export function normalizarRepo(v: string): string | null {
  const t = v.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\/+$/, "").replace(/\.git$/i, "");
  if (!t) return null;
  if (!REPO.test(t) || t.includes("..")) throw new Error("Repositório no formato dono/nome (ex.: dono/repositorio)");
  return t;
}

export function normalizarCommits(v: string): string | null {
  const lista = v.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  if (!lista.length) return null;
  const ruins = lista.filter((s) => !SHA.test(s));
  if (ruins.length) throw new Error(`Commit inválido: ${ruins[0].slice(0, 20)} (use o hash, 7 a 40 caracteres)`);
  return [...new Set(lista.map((s) => s.toLowerCase()))].slice(0, 30).join(" ");
}

export function linksGithub(d: { repositorio: string | null; branch: string | null; pr: number | null; commits: string | null }) {
  if (!d.repositorio || !REPO.test(d.repositorio)) return null;
  const base = `https://github.com/${d.repositorio}`;
  return {
    repo: base,
    branch: d.branch && BRANCH.test(d.branch) ? `${base}/tree/${d.branch.split("/").map(encodeURIComponent).join("/")}` : null,
    pr: d.pr ? `${base}/pull/${d.pr}` : null,
    commits: (d.commits ?? "").split(" ").filter((c) => SHA.test(c)).map((c) => ({ sha: c, href: `${base}/commit/${c}` })),
  };
}
