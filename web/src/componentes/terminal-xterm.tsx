"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef } from "react";
import "@xterm/xterm/css/xterm.css";

// Um terminal de verdade (PowerShell no servidor) desenhado pelo xterm.js. A saída chega por
// SSE (/api/terminais/<id>/saida) com o deslocamento de cada pedaço; o que já foi mostrado não
// se repete quando o navegador reconecta. O que se digita vai em lotes curtos, em ordem, para
// /entrada. O tamanho acompanha a gaveta (/tamanho).
//
// Atalhos: Ctrl+C com texto selecionado copia (sem seleção, vai para o terminal, interrompe);
// Ctrl+V cola; clique direito cola.

// Fundo e destaque seguem a cor do espaço (petróleo no Trabalho, violeta no Pessoal); as cores ANSI
// ficam neutras para os programas continuarem legíveis.
const ANSI = {
  red: "#e06c5a",
  green: "#9cc36b",
  yellow: "#e2c46c",
  blue: "#7aa6d6",
  magenta: "#c591d6",
  cyan: "#6fc2c8",
  brightRed: "#f08a78",
  brightGreen: "#b5dc86",
  brightYellow: "#f2d68c",
  brightBlue: "#9cc0ea",
  brightMagenta: "#dab0e8",
  brightCyan: "#8fd8df",
};
const TEMAS: Record<string, Record<string, string>> = {
  "trabalho": { background: "#03090d", foreground: "#d6e3ea", cursor: "#5cc4d8", cursorAccent: "#03090d", selectionBackground: "#1d3a4a", black: "#08131a", white: "#d6e3ea", brightBlack: "#5d7682", brightWhite: "#f2f8fb", ...ANSI },
  pessoal: { background: "#0f0a15", foreground: "#e4dbef", cursor: "#c49cf2", cursorAccent: "#0f0a15", selectionBackground: "#3a2a54", black: "#171020", white: "#e4dbef", brightBlack: "#77688c", brightWhite: "#faf6ff", ...ANSI },
};
/* o quadro da mesa usa o mesmo fundo (mesa.css, .gb-mesa__terminal) */

export function TerminalXterm({ id, ativo, aoEncerrar }: { id: string; ativo: boolean; aoEncerrar?: (codigo: number) => void }) {
  const { guilda } = useParams<{ guilda: string }>();
  const tema = TEMAS[guilda] ?? TEMAS["trabalho"];
  const caixa = useRef<HTMLDivElement>(null);
  const termo = useRef<{ focus: () => void; ajustar: () => void } | null>(null);
  const aoFim = useRef(aoEncerrar);
  useEffect(() => {
    aoFim.current = aoEncerrar;
  }, [aoEncerrar]);

  useEffect(() => {
    let vivo = true;
    let limpar = () => {};
    void (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import("@xterm/xterm"), import("@xterm/addon-fit")]);
      if (!vivo || !caixa.current) return;
      const term = new Terminal({
        fontFamily: '"Cascadia Mono", "Cascadia Code", Consolas, "Courier New", monospace',
        fontSize: 13,
        lineHeight: 1.15,
        cursorBlink: true,
        scrollback: 5000,
        theme: tema,
        allowTransparency: false,
        convertEol: false,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(caixa.current);
      try {
        fit.fit();
      } catch {}

      // ---- entrada: lotes curtos, sempre em ordem ----
      let fila = "";
      let agendado: ReturnType<typeof setTimeout> | null = null;
      let corrente: Promise<unknown> = Promise.resolve();
      const enviar = () => {
        agendado = null;
        const dados = fila;
        fila = "";
        if (!dados) return;
        corrente = corrente.then(() =>
          fetch(`/api/terminais/${id}/entrada`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dados }) }).catch(() => {}),
        );
      };
      const digitar = (d: string) => {
        fila += d;
        agendado ??= setTimeout(enviar, 6);
      };
      term.onData(digitar);
      term.onBinary(digitar);

      // copiar com Ctrl+C só quando há seleção; Ctrl+V deixa o navegador colar
      term.attachCustomKeyEventHandler((e) => {
        if (e.type !== "keydown") return true;
        if (e.ctrlKey && !e.shiftKey && (e.key === "c" || e.key === "C") && term.hasSelection()) {
          void navigator.clipboard?.writeText(term.getSelection()).catch(() => {});
          term.clearSelection();
          return false;
        }
        if (e.ctrlKey && (e.key === "v" || e.key === "V")) return false;
        return true;
      });
      const colarDireito = (e: MouseEvent) => {
        e.preventDefault();
        void navigator.clipboard
          ?.readText()
          .then((t) => t && term.paste(t))
          .catch(() => {});
      };
      caixa.current.addEventListener("contextmenu", colarDireito);

      // ---- tamanho ----
      let tamanho: ReturnType<typeof setTimeout> | null = null;
      term.onResize(({ cols, rows }) => {
        if (tamanho) clearTimeout(tamanho);
        tamanho = setTimeout(() => {
          void fetch(`/api/terminais/${id}/tamanho`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cols, rows }) }).catch(() => {});
        }, 120);
      });
      const ajustar = () => {
        try {
          fit.fit();
        } catch {}
      };
      const ro = new ResizeObserver(ajustar);
      ro.observe(caixa.current);

      // ---- saída ----
      let mostrado = 0;
      let es: EventSource | null = null;
      const r = await fetch(`/api/terminais/${id}`).catch(() => null);
      if (!vivo) return;
      if (!r || !r.ok) {
        term.write("\x1b[2m[este terminal não existe mais: o servidor reiniciou ou ele foi fechado. Feche a aba e abra outro.]\x1b[0m\r\n");
        aoFim.current?.(-1);
      } else {
        // manda o tamanho certo antes da primeira saída
        void fetch(`/api/terminais/${id}/tamanho`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cols: term.cols, rows: term.rows }) }).catch(() => {});
        es = new EventSource(`/api/terminais/${id}/saida?desde=0`);
        es.onmessage = (m) => {
          const p = JSON.parse(m.data) as { de: number; dados: string };
          let dados = p.dados;
          if (p.de + dados.length <= mostrado) return;
          if (p.de < mostrado) dados = dados.slice(mostrado - p.de);
          mostrado = Math.max(mostrado, p.de) + dados.length;
          term.write(dados);
        };
        es.addEventListener("fim", (m) => {
          const { codigo } = JSON.parse((m as MessageEvent).data) as { codigo: number };
          term.write(`\r\n\x1b[2m[processo encerrado${codigo >= 0 ? `, código ${codigo}` : ""}]\x1b[0m\r\n`);
          es?.close();
          aoFim.current?.(codigo);
        });
      }

      termo.current = { focus: () => term.focus(), ajustar };
      term.focus();
      limpar = () => {
        es?.close();
        ro.disconnect();
        caixa.current?.removeEventListener("contextmenu", colarDireito);
        if (agendado) {
          clearTimeout(agendado);
          enviar();
        }
        term.dispose();
        termo.current = null;
      };
    })();
    return () => {
      vivo = false;
      limpar();
    };
  }, [id, tema]);

  useEffect(() => {
    if (!ativo) return;
    const t = setTimeout(() => {
      termo.current?.ajustar();
      termo.current?.focus();
    }, 30);
    return () => clearTimeout(t);
  }, [ativo]);

  return <div ref={caixa} className="gb-xterm flex-1 min-h-0 w-full" style={{ padding: "6px 4px 4px 10px", background: tema.background }} />;
}
