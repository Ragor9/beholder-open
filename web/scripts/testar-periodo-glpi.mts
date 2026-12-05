// Confere a busca do relatório no GLPI (somente leitura). Mostra só contagens e números.
// npx tsx --conditions=react-server --env-file=.env.local scripts/testar-periodo-glpi.mts 2026-10-01 2026-10-15
import { chamadosDoPeriodo } from "../src/lib/glpi";
const [de = "2026-10-01", ate = "2026-10-15"] = process.argv.slice(2);
const r = await chamadosDoPeriodo(de, ate);
console.log(`encerrados ${de}..${ate}:`, r.encerrados.length, r.encerrados.map((c) => `${c.numero}@${c.data?.toISOString().slice(0, 10)}`).join(" "));
console.log("abertos atribuídos:", r.abertos.length, r.abertos.map((c) => c.numero).join(" "));
