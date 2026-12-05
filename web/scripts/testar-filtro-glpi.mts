// Confere o leitor de links de busca do GLPI (D-37), sem rede e com host fictício:
//   GLPI_URL=https://glpi.exemplo.test npx tsx --conditions=react-server scripts/testar-filtro-glpi.mts
process.env.GLPI_URL ??= "https://glpi.exemplo.test";
const { criteriosDoLink } = await import("../src/lib/glpi");

let falhas = 0;
function caso(nome: string, ok: boolean) {
  console.log(`${ok ? "ok   " : "FALHA"}  ${nome}`);
  if (!ok) falhas++;
}
const recusa = (link: string) => {
  try {
    criteriosDoLink(link);
    return false;
  } catch {
    return true;
  }
};

const base = "https://glpi.exemplo.test/front/ticket.php";
const busca =
  "?is_deleted=0&as_map=0&criteria%5B0%5D%5Blink%5D=AND&criteria%5B0%5D%5Bfield%5D=5&criteria%5B0%5D%5Bsearchtype%5D=equals&criteria%5B0%5D%5Bvalue%5D=myself" +
  "&criteria%5B1%5D%5Blink%5D=AND&criteria%5B1%5D%5Bfield%5D=12&criteria%5B1%5D%5Bsearchtype%5D=equals&criteria%5B1%5D%5Bvalue%5D=notold" +
  "&metacriteria%5B0%5D%5Bitemtype%5D=User&search=Pesquisar&itemtype=Ticket&start=0&_glpi_csrf_token=abc123&sort=19&order=DESC";
const q = new URLSearchParams(criteriosDoLink(base + busca));

caso("guarda os critérios", q.get("criteria[0][field]") === "5" && q.get("criteria[1][value]") === "notold");
caso("guarda metacritérios, sort e order", q.get("metacriteria[0][itemtype]") === "User" && q.get("sort") === "19" && q.get("order") === "DESC");
caso("descarta token CSRF e chaves da tela", !q.has("_glpi_csrf_token") && !q.has("search") && !q.has("start") && !q.has("is_deleted"));
caso("recusa outro host", recusa("https://outro.exemplo.test/front/ticket.php" + busca));
caso("recusa outra tela do GLPI", recusa("https://glpi.exemplo.test/front/user.php" + busca));
caso("recusa link sem filtro", recusa(base + "?search=Pesquisar"));
caso("recusa texto que não é endereço", recusa("meus chamados"));
caso("recusa chave estranha disfarçada", !new URLSearchParams(criteriosDoLink(base + busca + "&criteria%5B0%5D%5Bfield%5D%5Bx%5D%3Cscript%3E=1")).toString().includes("script"));

console.log(falhas ? `\n${falhas} falha(s)` : "\nok: tudo como esperado");
process.exit(falhas ? 1 : 0);
