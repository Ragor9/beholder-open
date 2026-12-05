// Conversão de HTML anexado em texto (lib/html-texto.ts):  npx tsx scripts/testar-html.mts
import { htmlParaTexto } from "../src/lib/html-texto";

const html = `<!doctype html><html><head><title>Demandas da semana</title><style>td{color:red}</style>
<script>alert("não deveria aparecer")</script></head><body>
<h1>Demandas da semana</h1>
<p>Levantamento feito em 11/11 &mdash; pend&ecirc;ncias do financeiro.</p>
<table><thead><tr><th>Demanda</th><th>Quem pediu</th><th>Prazo</th></tr></thead>
<tbody><tr><td>Revisar <b>naturezas</b></td><td>Contabilidade</td><td>15/11</td></tr>
<tr><td>Ajustar boleto | duplicado</td><td>Ana</td><td></td></tr></tbody></table>
<ul><li>Conferir&nbsp;caixa</li><li>Responder o contador</li></ul>
<!-- comentário escondido --></body></html>`;

const t = htmlParaTexto(html);
const casos: [string, boolean][] = [
  ["título vira cabeçalho", t.startsWith("# Demandas da semana")],
  ["entidades viram acentos", t.includes("— pendências do financeiro")],
  ["script, estilo e comentário saem", !/alert|color:red|comentário/.test(t)],
  ["tabela vira tabela Markdown com cabeçalho", t.includes("| Demanda | Quem pediu | Prazo |\n| --- | --- | --- |")],
  ["célula com tag interna fica limpa", t.includes("| Revisar naturezas | Contabilidade | 15/11 |")],
  ["barra dentro da célula não quebra a tabela", t.includes("| Ajustar boleto / duplicado | Ana |  |")],
  ["lista vira lista", t.includes("- Conferir caixa\n- Responder o contador")],
];
let falhas = 0;
for (const [nome, ok] of casos) {
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}`);
  if (!ok) falhas++;
}
if (falhas) console.log(`\n${t}`);
console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
