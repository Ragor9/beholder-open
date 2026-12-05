// HTML → texto em Markdown simples, para anexos (pergaminhos). Módulo puro.
// Mantém o que importa para ler e buscar: títulos, parágrafos, listas e TABELAS (viram tabelas
// Markdown, que o escriba e a tela entendem). Scripts, estilos e comentários saem.

const ENTIDADES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  laquo: "«", raquo: "»", ordm: "º", ordf: "ª", deg: "°", copy: "©", reg: "®", euro: "€", middot: "·",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú",
  agrave: "à", Agrave: "À", acirc: "â", ecirc: "ê", ocirc: "ô", Acirc: "Â", Ecirc: "Ê", Ocirc: "Ô",
  atilde: "ã", otilde: "õ", Atilde: "Ã", Otilde: "Õ", ccedil: "ç", Ccedil: "Ç", uuml: "ü", Uuml: "Ü",
};

function decodificar(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[e] ?? ENTIDADES[e.toLowerCase()] ?? m;
  });
}

/** Texto de um trecho (sem tags), numa linha. */
function linha(html: string): string {
  return decodificar(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function tabela(html: string): string {
  const linhas = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((tr) =>
    [...tr[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => linha(c[1]).replace(/\|/g, "/")),
  );
  const cheias = linhas.filter((l) => l.some((c) => c));
  if (!cheias.length) return "";
  const colunas = Math.max(...cheias.map((l) => l.length));
  const fmt = (l: string[]) => `| ${Array.from({ length: colunas }, (_, i) => l[i] ?? "").join(" | ")} |`;
  return ["", fmt(cheias[0]), `|${" --- |".repeat(colunas)}`, ...cheias.slice(1).map(fmt), ""].join("\n");
}

export function htmlParaTexto(html: string): string {
  let s = html
    .replace(/^﻿/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1>/gi, "");
  // título da página, se houver e não estiver repetido no corpo
  const titulo = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  // tabelas primeiro (viram Markdown); marcadas para não sofrerem a limpeza geral
  const tabelas: string[] = [];
  s = s.replace(/<table\b[\s\S]*?<\/table>/gi, (t) => {
    tabelas.push(tabela(t));
    return `\n\u0000T${tabelas.length - 1}\u0000\n`;
  });
  s = s
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, n: string, t: string) => `\n\n${"#".repeat(Number(n))} ${linha(t)}\n\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, t: string) => `\n- ${linha(t)}`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|header|footer|ul|ol|blockquote|pre|tr|dl|dd|dt)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ");
  s = decodificar(s)
    .split("\n")
    .map((l) => l.replace(/[ \t\f\v ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\u0000T(\d+)\u0000/g, (_m, i: string) => tabelas[Number(i)] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const t = titulo ? linha(titulo) : "";
  return t && !s.startsWith(`# ${t}`) && !s.includes(t) ? `# ${t}\n\n${s}` : s;
}
