// Regras puras da área Desenvolvimento (D-38): referências do GitHub viram links seguros.
//   npx tsx scripts/testar-desenvolvimento.mts
import { linksGithub, normalizarCommits, normalizarRepo } from "../src/lib/desenvolvimento-dados";

let falhas = 0;
function caso(nome: string, ok: boolean) {
  console.log(`${ok ? "ok   " : "FALHA"}  ${nome}`);
  if (!ok) falhas++;
}
const recusa = (f: () => unknown) => {
  try {
    f();
    return false;
  } catch {
    return true;
  }
};

caso("repo dono/nome fica igual", normalizarRepo("exemplo/projeto") === "exemplo/projeto");
caso("endereço do GitHub vira dono/nome", normalizarRepo("https://github.com/exemplo/projeto.git/") === "exemplo/projeto");
caso("repo vazio vira null", normalizarRepo("  ") === null);
caso("recusa repo com caminho a mais", recusa(() => normalizarRepo("exemplo/projeto/tree/main")));
caso("recusa repo de outro site", recusa(() => normalizarRepo("https://outro.test/exemplo/projeto")));
caso("commits viram lista única em minúsculas", normalizarCommits("A1B2C3D, a1b2c3d e4f5a6b") === "a1b2c3d e4f5a6b");
caso("recusa commit que não é hash", recusa(() => normalizarCommits("a1b2c3d <script>")));
const l = linksGithub({ repositorio: "exemplo/projeto", branch: "feat/boleto email", pr: 12, commits: "a1b2c3d" });
caso("links montados", l?.repo === "https://github.com/exemplo/projeto" && l.pr === "https://github.com/exemplo/projeto/pull/12" && l.commits[0].href.endsWith("/commit/a1b2c3d"));
caso("branch inválida não vira link", l?.branch === null);
caso("sem repo, sem links", linksGithub({ repositorio: null, branch: "x", pr: 1, commits: null }) === null);

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
