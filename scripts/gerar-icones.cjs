// Gera web/src/componentes/ui/icones-dados.ts a partir do pacote @fluentui/svg-icons (MIT).
// Uso: npm pack @fluentui/svg-icons@1.1.345 numa pasta temporária, extrair, e
//      node scripts/gerar-icones.cjs <pasta>/package/icons web/src/componentes/ui/icones-dados.ts
const fs = require("fs");
const [pasta, saida] = process.argv.slice(2);
const MAPA = {
  casa: "home", quadro: "task_list_ltr", corvo: "clock_alarm", calendario: "calendar_ltr", grimorio: "book_open",
  cronica: "notebook", pessoas: "people", pasta: "folder", ajustes: "settings", buscar: "search", mais: "add",
  fechar: "dismiss", abaixo: "chevron_down", direita: "chevron_right", esquerda: "chevron_left", acima: "chevron_up",
  reticencias: "more_horizontal", expandir: "full_screen_maximize", recolher: "full_screen_minimize",
  janela: "window_new", abrir: "open", atualizar: "arrow_sync", certo: "checkmark", certoCirculo: "checkmark_circle",
  erro: "error_circle", aviso: "warning", info: "info", terminal: "window_console", agente: "bot", brilho: "sparkle",
  enviar: "send", anexo: "attach", parar: "stop", tocar: "play", fixar: "pin", alca: "re_order_dots_vertical",
  painelEsquerdo: "panel_left", painelDireito: "panel_right", lua: "weather_moon", sol: "weather_sunny",
  pessoa: "person", sair: "sign_out", copiar: "copy", apagar: "delete", editar: "edit", filtro: "filter",
  historico: "history", grade: "grid", consumo: "data_pie", link: "link", salvar: "save", relogio: "clock",
  voltar: "arrow_left", seguir: "arrow_right", layoutColunas: "layout_column_two", layoutLinhas: "layout_row_two",
  layoutQuatro: "layout_cell_four", correio: "mail", bandeira: "flag", conversa: "chat", conversas: "chat_multiple",
  codigo: "code", ajuda: "question_circle", menu: "navigation", tema: "dark_theme", escudo: "shield_task",
  alerta: "alert",
};
const ler = (n, v) => {
  const s = fs.readFileSync(`${pasta}/${n}_20_${v}.svg`, "utf8");
  if (/<(g|circle|rect|clipPath|defs)\b/.test(s)) throw new Error(`${n}_${v}: svg com mais que path`);
  const ds = [...s.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
  if (!ds.length) throw new Error(`${n}_${v}: sem path`);
  return ds;
};
let out = `// Gerado de @fluentui/svg-icons 1.1.345 (Fluent UI System Icons, © Microsoft Corporation, licença MIT:
// https://github.com/microsoft/fluentui-system-icons). Só os ícones usados no Guildboard, 20 px, regular e preenchido.
// Para incluir outro: acrescente no MAPA do gerador (scripts/gerar-icones.cjs) e rode de novo.
export const ICONES = {\n`;
for (const [nome, f] of Object.entries(MAPA)) out += `  ${nome}: [${JSON.stringify(ler(f, "regular"))}, ${JSON.stringify(ler(f, "filled"))}],\n`;
out += `} as const satisfies Record<string, readonly [readonly string[], readonly string[]]>;\n`;
fs.writeFileSync(saida, out);
console.log(Object.keys(MAPA).length, "ícones");
