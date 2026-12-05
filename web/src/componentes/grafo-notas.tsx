"use client";

import { useRouter } from "next/navigation";
import { useQuadro } from "./link-quadro";
import { useEffect, useMemo, useRef, useState } from "react";
import { drag } from "d3-drag";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomTransform } from "d3-zoom";
import type { Grafo } from "@/lib/vault";

// Grafo de notas no estilo do Obsidian, com a identidade do Beholder:
// bolinhas por nota (tamanho = ligações, cor = pasta), linhas finas, destaque das vizinhas
// ao passar o mouse, arrastar, zoom e clique para abrir a nota.

type No = SimulationNodeDatum & { id: string; titulo: string; grupo: string; grau: number; r: number };
type Aresta = SimulationLinkDatum<No> & { a: string; b: string };

// Paleta do design system, na ordem dos grupos mais populosos. Sem o vermelho do selo S:
// no Beholder, vermelho quer dizer crítico, e pasta não é crítica.
const CORES = ["var(--selo-b)", "var(--selo-a)", "var(--selo-c)", "var(--linha-forte)", "var(--tinta)", "var(--ouro)"];

export function GrafoNotas({
  grafo,
  guilda,
  foco,
  altura = 560,
  local = false,
}: {
  grafo: Grafo;
  guilda: string;
  /** caminho da nota em destaque (grafo local) */
  foco?: string;
  /** px, ou "tela" para ocupar o que sobra da janela */
  altura?: number | "tela";
  local?: boolean;
}) {
  const router = useRouter();
  const quadro = useQuadro();
  const quadroRef = useRef(quadro);
  useEffect(() => {
    quadroRef.current = quadro;
  }, [quadro]);
  const svgRef = useRef<SVGSVGElement>(null);
  const [busca, setBusca] = useState("");
  const buscaRef = useRef("");
  const buscaAtual = useRef<() => void>(() => {});
  const reenquadrar = useRef<() => void>(() => {});

  const grupos = useMemo(() => {
    const cont = new Map<string, number>();
    for (const n of grafo.nos) cont.set(n.grupo, (cont.get(n.grupo) ?? 0) + 1);
    return [...cont.entries()].sort((a, b) => b[1] - a[1]).map(([g, n], i) => ({ g, n, cor: CORES[i] ?? "var(--tinta-3)" }));
  }, [grafo]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    let largura = svg.clientWidth || 800;
    let alto = svg.clientHeight || (typeof altura === "number" ? altura : 600);
    const cor = new Map(grupos.map((x) => [x.g, x.cor]));
    const nos: No[] = grafo.nos.map((n) => ({ ...n, r: Math.min(14, 3.5 + Math.sqrt(n.grau) * 1.7) }));
    const porId = new Map(nos.map((n) => [n.id, n]));
    const arestas: Aresta[] = grafo.arestas.filter(([a, b]) => porId.has(a) && porId.has(b)).map(([a, b]) => ({ a, b, source: a, target: b }));
    const vizinhos = new Map<string, Set<string>>();
    for (const { a, b } of arestas) {
      if (!vizinhos.has(a)) vizinhos.set(a, new Set());
      if (!vizinhos.has(b)) vizinhos.set(b, new Set());
      vizinhos.get(a)!.add(b);
      vizinhos.get(b)!.add(a);
    }
    // rótulo fixo só nas ~8 notas mais ligadas; o resto aparece ao passar o mouse ou aproximar
    const limiarRotulo = local ? 0 : Math.max(8, [...nos].sort((x, y) => y.grau - x.grau)[Math.min(7, nos.length - 1)]?.grau ?? 8);

    const raiz = select(svg);
    raiz.selectAll("*").remove();
    raiz.attr("viewBox", `0 0 ${largura} ${alto}`);
    const camada = raiz.append("g");

    const linhas = camada
      .append("g")
      .selectAll("line")
      .data(arestas)
      .join("line")
      .attr("stroke", "var(--tinta-3)")
      .attr("stroke-opacity", 0.35)
      .attr("stroke-width", 0.8);

    const bolinhas = camada
      .append("g")
      .selectAll<SVGGElement, No>("g")
      .data(nos)
      .join("g")
      .style("cursor", "pointer");
    bolinhas
      .append("circle")
      .attr("r", (d) => d.r)
      .attr("fill", (d) => cor.get(d.grupo) ?? "var(--tinta-3)")
      .attr("stroke", (d) => (d.id === foco ? "var(--tinta)" : "var(--pergaminho-2)"))
      .attr("stroke-width", (d) => (d.id === foco ? 3 : 1.5));
    bolinhas.append("title").text((d) => `${d.titulo} · ${d.grau} ligações`);
    const rotulos = bolinhas
      .append("text")
      .text((d) => {
        const max = local ? 30 : 42;
        return d.titulo.length > max ? `${d.titulo.slice(0, max - 2)}…` : d.titulo;
      })
      .attr("x", (d) => d.r + 4)
      .attr("y", 4)
      .attr("font-size", 11)
      .attr("font-family", "var(--font-texto)")
      .attr("fill", "var(--tinta)")
      .attr("stroke", "var(--pergaminho-2)")
      .attr("stroke-width", 3)
      .attr("paint-order", "stroke")
      .style("pointer-events", "none");

    let escala = 1;
    let sobre: string | null = null;
    const pinta = () => {
      const termo = buscaRef.current.trim().toLowerCase();
      const realce = sobre ? new Set([sobre, ...(vizinhos.get(sobre) ?? [])]) : null;
      const casa = (d: No) => !termo || d.titulo.toLowerCase().includes(termo);
      bolinhas.attr("opacity", (d) => (realce ? (realce.has(d.id) ? 1 : 0.15) : casa(d) ? 1 : 0.15));
      linhas
        .attr("stroke-opacity", (l) => (realce ? (l.a === sobre || l.b === sobre ? 0.9 : 0.05) : termo ? 0.08 : 0.35))
        .attr("stroke", (l) => (realce && (l.a === sobre || l.b === sobre) ? "var(--tinta-2)" : "var(--tinta-3)"))
        .attr("stroke-width", (l) => (realce && (l.a === sobre || l.b === sobre) ? 1.4 : 0.8));
      // com muitas vizinhas (uma nota-índice), só o nome dela e o das vizinhas mais ligadas
      const poucas = !realce || realce.size <= 20;
      rotulos.attr("display", (d) =>
        (
          realce
            ? realce.has(d.id) && (poucas || d.id === sobre || d.grau >= limiarRotulo)
            : termo
              ? casa(d)
              : d.grau >= limiarRotulo || escala >= 1.6 || d.id === foco
        )
          ? null
          : "none",
      );
    };

    bolinhas
      .on("mouseenter", (_e, d) => {
        sobre = d.id;
        pinta();
      })
      .on("mouseleave", () => {
        sobre = null;
        pinta();
      })
      .on("click", (_e, d) => {
        if (d.id === foco) return;
        const href = `/${guilda}/grimorio/nota?c=${encodeURIComponent(d.id)}`;
        if (quadroRef.current) quadroRef.current.navegar(href);
        else router.push(href);
      });

    const sim = forceSimulation(nos)
      .force("ligacao", forceLink<No, Aresta>(arestas).id((d) => d.id).distance(local ? 110 : 42).strength(local ? 0.5 : 0.4))
      .force("carga", forceManyBody<No>().strength(local ? -420 : -70))
      .force("colisao", forceCollide<No>().radius((d) => d.r + 3))
      // notas soltas (sem ligação) são puxadas para perto, senão a carga as joga para longe
      .force("x", forceX<No>(largura / 2).strength((d) => (d.grau === 0 ? 0.25 : local ? 0.08 : 0.05)))
      .force("y", forceY<No>(alto / 2).strength((d) => (d.grau === 0 ? 0.25 : local ? 0.08 : 0.07)));

    const posiciona = () => {
      linhas
        .attr("x1", (l) => (l.source as No).x ?? 0)
        .attr("y1", (l) => (l.source as No).y ?? 0)
        .attr("x2", (l) => (l.target as No).x ?? 0)
        .attr("y2", (l) => (l.target as No).y ?? 0);
      bolinhas.attr("transform", (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    };

    let mexeu = false; // depois que o usuário arrasta ou dá zoom, o mapa não se reenquadra sozinho
    let vivo = true;
    const comportamento = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 5])
      .on("start", (e: { sourceEvent: unknown }) => {
        if (e.sourceEvent) mexeu = true;
      })
      .on("zoom", (e: { transform: ZoomTransform }) => {
        camada.attr("transform", e.transform.toString());
        if ((e.transform.k >= 1.6) !== (escala >= 1.6)) {
          escala = e.transform.k;
          pinta();
        } else escala = e.transform.k;
      });
    raiz.call(comportamento);
    raiz.call(comportamento.transform, zoomIdentity); // recomeça do zero a cada montagem

    const enquadra = (forcar = false) => {
      if (!vivo || !nos.length || (mexeu && !forcar)) return;
      // caixa das bolinhas (sem os rótulos, que mudam com o zoom) + folga para os nomes
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of nos) {
        x0 = Math.min(x0, (n.x ?? 0) - n.r);
        y0 = Math.min(y0, (n.y ?? 0) - n.r);
        x1 = Math.max(x1, (n.x ?? 0) + n.r);
        y1 = Math.max(y1, (n.y ?? 0) + n.r);
      }
      const folgaX = local ? 120 : 90;
      const w = x1 - x0 + folgaX * 2;
      const h = y1 - y0 + 40;
      const k = Math.max(0.15, Math.min(local ? 1.4 : 2.4, Math.min(largura / w, alto / h)));
      const t = zoomIdentity.translate(largura / 2 - k * ((x0 + x1) / 2), alto / 2 - k * ((y0 + y1) / 2)).scale(k);
      raiz.call(comportamento.transform, t);
      if (forcar) mexeu = false;
    };
    reenquadrar.current = () => enquadra(true);

    // a janela mudou de tamanho: ajusta a área de desenho e reenquadra (se o dono não mexeu)
    const observador = new ResizeObserver(() => {
      const l = svg.clientWidth, a = svg.clientHeight;
      if (!l || !a || (l === largura && a === alto)) return;
      largura = l;
      alto = a;
      raiz.attr("viewBox", `0 0 ${largura} ${alto}`);
      enquadra();
    });
    observador.observe(svg);

    bolinhas.call(
      drag<SVGGElement, No>()
        .on("start", (e, d) => {
          mexeu = true;
          if (!e.active) sim.alphaTarget(0.25).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on("drag", (e, d) => {
          d.fx = e.x;
          d.fy = e.y;
        })
        .on("end", (e, d) => {
          if (!e.active) sim.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }),
    );

    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (semMovimento) {
      sim.stop();
      sim.tick(300);
      posiciona();
      enquadra();
    } else {
      // adianta a simulação para o primeiro quadro já sair espalhado; o resto assenta animado,
      // reenquadrando a cada passo enquanto o dono não mexer no zoom nem arrastar
      sim.tick(local ? 60 : 120);
      posiciona();
      enquadra();
      sim.on("tick", () => {
        posiciona();
        enquadra();
      });
    }
    pinta();
    buscaAtual.current = pinta;

    return () => {
      vivo = false;
      observador.disconnect();
      sim.stop();
      sim.on("tick", null).on("end", null);
      raiz.on(".zoom", null);
    };
  }, [grafo, guilda, foco, altura, local, grupos, router]);

  return (
    <div className="flex flex-col gap-2">
      {!local && (
        <div className="flex gap-2 items-center flex-wrap">
          <label htmlFor="grafo-busca" className="so-leitor">Destacar notas pelo título</label>
          <input
            id="grafo-busca"
            className="gb-captura flex-1 min-w-[200px]"
            placeholder="Destacar no mapa: termo, KB…"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              buscaRef.current = e.target.value;
              buscaAtual.current();
            }}
            autoComplete="off"
          />
          <span className="mini" style={{ color: "var(--tinta-3)" }}>
            {grafo.nos.length} notas · {grafo.arestas.length} ligações · roda do mouse aproxima, arraste para mover
          </span>
          <button type="button" className="gb-botao gb-botao--discreto ml-auto" onClick={() => reenquadrar.current()}>
            Enquadrar
          </button>
        </div>
      )}
      <svg
        ref={svgRef}
        role="img"
        aria-label={local ? "Notas ligadas a esta" : "Mapa das notas do conhecimento"}
        style={{ width: "100%", height: altura === "tela" ? "max(360px, calc(100dvh - 300px))" : altura, background: "var(--pergaminho-2)", border: "1px solid var(--linha)", borderRadius: "var(--raio-controle)", display: "block", touchAction: "none" }}
      />
      <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1">
        {grupos.slice(0, local ? 5 : 8).map((x) => (
          <li key={x.g} className="mini flex items-center gap-1.5" style={{ color: "var(--tinta-2)" }}>
            <span aria-hidden style={{ width: 9, height: 9, borderRadius: "50%", background: x.cor, display: "inline-block" }} />
            {x.g} · {x.n}
          </li>
        ))}
      </ul>
    </div>
  );
}
