import { ListaNotas } from "@/componentes/lista-notas";
import { buscarNotas, vaultDisponivel, type Achado } from "@/lib/vault";

const VAZIAS = new Set(["sistema", "atendimento", "chamado", "contrato", "erro", "para", "com", "sem", "dos", "das", "nos", "nas", "uma", "que"]);

/** Notas do vault ligadas à missão: pelo número do chamado e pelas palavras do título. */
export async function NotasRelacionadas({ guilda, titulo, vinculo }: { guilda: string; titulo: string; vinculo: string | null }) {
  if (!(await vaultDisponivel(guilda))) return null;

  const consultas: string[] = [];
  const numero = (vinculo ?? "").replace(/^#/, "");
  if (/^\d{3,}$/.test(numero)) consultas.push(numero);
  const palavras = titulo
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p.length >= 4 && !VAZIAS.has(p.toLowerCase()))
    .slice(0, 3);
  if (palavras.length >= 2) consultas.push(palavras.slice(0, 2).join(" "));
  if (palavras.length) consultas.push(palavras[0]);

  const vistas = new Set<string>();
  const notas: Achado[] = [];
  for (const q of consultas) {
    for (const n of await buscarNotas(guilda, q, 4)) {
      if (vistas.has(n.caminho)) continue;
      vistas.add(n.caminho);
      notas.push(n);
    }
    if (notas.length >= 4) break;
  }
  if (!notas.length) return null;

  return (
    <section className="ui-grupo">
      <h2 className="ui-secao">Do conhecimento</h2>
      <ListaNotas guilda={guilda} notas={notas.slice(0, 4)} compacta />
    </section>
  );
}
