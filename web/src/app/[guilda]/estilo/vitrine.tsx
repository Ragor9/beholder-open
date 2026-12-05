"use client";

import { useState, useSyncExternalStore } from "react";
import { ICONES } from "@/componentes/ui/icones-dados";
import {
  AreaTexto,
  Atalho,
  Botao,
  BotaoIcone,
  Busca,
  Campo,
  Emblema,
  Entrada,
  Esqueleto,
  Estado,
  Icone,
  Interruptor,
  Linha,
  SeloRank,
  type NomeIcone,
} from "@/componentes/ui/basicos";
import { Abas, Dialogo, Menu, ProvedorAvisos, Segmentos, useAvisos } from "@/componentes/ui/interativos";

// Vitrine da linguagem Fluent do Beholder (R0 do redesign). Dados fictícios.

function assinarTema(avisar: () => void) {
  const o = new MutationObserver(avisar);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => o.disconnect();
}
const lerTema = () => document.documentElement.dataset.theme ?? "dia";

const MISSOES = [
  { rank: "S" as const, titulo: "Título baixado não some do painel financeiro", meta: "Financeiro · GLPI #0412 · em curso", fim: "ontem", atraso: true },
  { rank: "S" as const, titulo: "Nota fiscal rejeitada na transmissão", meta: "Fiscal · GLPI #0415", fim: "hoje 17:00" },
  { rank: "A" as const, titulo: "Contrato barrado por carência no apontamento", meta: "Cemitério · GLPI #0398 · aguardando terceiro", fim: "13/11" },
  { rank: "B" as const, titulo: "Revisar relatório quinzenal", meta: "Task · captura", fim: "—" },
  { rank: "C" as const, titulo: "Atualizar o dicionário de DEV", meta: "Task · escriba", fim: "—" },
];

const CORES: [string, string][] = [
  ["--gb-base", "base"], ["--gb-camada", "camada"], ["--gb-cartao", "cartão"], ["--gb-cartao-2", "cartão 2"], ["--gb-flyout", "flyout"],
  ["--gb-texto", "texto"], ["--gb-texto-2", "texto 2"], ["--gb-texto-3", "texto 3"], ["--gb-borda-forte", "borda"],
  ["--gb-destaque", "destaque"], ["--gb-destaque-suave", "destaque suave"], ["--gb-perigo", "perigo"], ["--gb-sucesso", "sucesso"],
  ["--gb-aviso", "aviso"], ["--gb-info", "info"], ["--gb-rank-s", "rank S"], ["--gb-rank-a", "rank A"], ["--gb-rank-b", "rank B"], ["--gb-rank-c", "rank C"],
];

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="ui-cartao" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
      <h2 className="ui-secao">{titulo}</h2>
      {children}
    </section>
  );
}

export function Vitrine({ guildaInicial }: { guildaInicial: string }) {
  return (
    <ProvedorAvisos>
      <Conteudo guildaInicial={guildaInicial} />
    </ProvedorAvisos>
  );
}

function Conteudo({ guildaInicial }: { guildaInicial: string }) {
  const tema = useSyncExternalStore(assinarTema, lerTema, () => "dia");
  const [guilda, setGuilda] = useState(guildaInicial);
  const [aba, setAba] = useState<"missoes" | "tarefas">("missoes");
  const [rank, setRank] = useState<"todas" | "S" | "A" | "B" | "C">("todas");
  const [sel, setSel] = useState(0);
  const [dialogo, setDialogo] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const avisar = useAvisos();

  const trocarTema = () => {
    const t = tema === "noite" ? "dia" : "noite";
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem("gb-tema", t);
    } catch {}
  };

  return (
    <div data-guilda={guilda} className="ui-mica ui" style={{ minHeight: "100dvh", padding: "24px clamp(16px, 4vw, 48px) 64px" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, marginRight: "auto" }}>
          <span className="ui-legenda">Redesign · R0 · direção A</span>
          <h1 className="ui-titulo">Fluent do Beholder</h1>
        </div>
        <Segmentos
          rotulo="Espaço"
          valor={guilda}
          aoMudar={setGuilda}
          opcoes={[
            { id: "trabalho", rotulo: "Trabalho" },
            { id: "pessoal", rotulo: "Pessoal" },
          ]}
        />
        <Botao icone={tema === "noite" ? "sol" : "lua"} onClick={trocarTema}>
          {tema === "noite" ? "Tema claro" : "Tema escuro"}
        </Botao>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 460px), 1fr))", gap: 16 }}>
        <Secao titulo="Cores por função">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 10 }}>
            {CORES.map(([v, nome]) => (
              <div key={v} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ height: 40, borderRadius: 6, background: `var(${v})`, boxShadow: "inset 0 0 0 1px var(--gb-borda)" }} />
                <span className="ui-legenda">{nome}</span>
              </div>
            ))}
          </div>
          <p className="ui-legenda" style={{ margin: 0 }}>
            Tudo nasce da matiz do espaço de trabalho e do tema. Troque o espaço no topo: só o destaque e a tinta da Mica mudam.
          </p>
        </Secao>

        <Secao titulo="Tipografia (Segoe UI Variable · Geist Mono nos dados)">
          <h3 className="ui-titulo">Quadro de chamados</h3>
          <h4 className="ui-subtitulo">Chamado #105 · em atendimento</h4>
          <p style={{ margin: 0 }}>
            Corpo de texto em 14/20. A entrada foi baixada no caixa, mas a parcela continua aberta no painel. <strong className="ui-forte">Semibold</strong> para ênfase, nunca negrito
            pesado nem itálico.
          </p>
          <p className="ui-legenda" style={{ margin: 0 }}>
            Legenda 12/16 para metadados · <span className="ui-mono">GLPI #0412 · 10/11 16:07 · 61%</span>
          </p>
        </Secao>

        <Secao titulo="Botões">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <Botao variante="primario" icone="tocar">
              Iniciar atendimento
            </Botao>
            <Botao icone="certo">Concluir</Botao>
            <Botao variante="sutil" icone="relogio">
              Aguardando
            </Botao>
            <Botao variante="perigo" icone="apagar">
              Apagar
            </Botao>
            <Botao disabled>Desligado</Botao>
            <Botao
              variante="primario"
              carregando={carregando}
              onClick={() => {
                setCarregando(true);
                setTimeout(() => setCarregando(false), 1500);
              }}
            >
              Salvar
            </Botao>
          </div>
          <div style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
            <BotaoIcone icone="expandir" rotulo="Expandir" />
            <BotaoIcone icone="atualizar" rotulo="Atualizar" />
            <BotaoIcone icone="fixar" rotulo="Fixar" cheio aria-pressed />
            <BotaoIcone icone="fechar" rotulo="Fechar" />
            <Botao compacto icone="mais">
              Compacto
            </Botao>
            <span className="ui-legenda" style={{ marginLeft: 8 }}>
              Pare o mouse num ícone para ver a dica.
            </span>
          </div>
        </Secao>

        <Secao titulo="Campos">
          <Busca placeholder="Buscar ou executar…" atalho={["Ctrl", "K"]} aria-label="Buscar" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Campo id="v-titulo" rotulo="Título" dica="Uma frase, como no GLPI">
              <Entrada id="v-titulo" defaultValue="Revisar relatório quinzenal" />
            </Campo>
            <Campo id="v-prazo" rotulo="Prazo" erro="Data no passado">
              <Entrada id="v-prazo" type="date" defaultValue="2026-11-01" aria-invalid />
            </Campo>
          </div>
          <Campo id="v-nota" rotulo="Anotação">
            <AreaTexto id="v-nota" placeholder="O que você descobriu…" />
          </Campo>
          <Interruptor rotulo="Avisar no celular" defaultChecked />
        </Secao>

        <Secao titulo="Lista: linhas, não cartões">
          <Abas
            rotulo="Chamados ou tasks"
            valor={aba}
            aoMudar={setAba}
            abas={[
              { id: "missoes", rotulo: "Chamados", contador: 5 },
              { id: "tarefas", rotulo: "Task", contador: 2 },
            ]}
          />
          <Segmentos
            rotulo="Rank"
            valor={rank}
            aoMudar={setRank}
            opcoes={[
              { id: "todas", rotulo: "Todas" },
              { id: "S", rotulo: <SeloRank rank="S" pequeno /> },
              { id: "A", rotulo: <SeloRank rank="A" pequeno /> },
              { id: "B", rotulo: <SeloRank rank="B" pequeno /> },
              { id: "C", rotulo: <SeloRank rank="C" pequeno /> },
            ]}
          />
          <div className="ui-lista">
            {MISSOES.filter((m) => rank === "todas" || m.rank === rank).map((m, i) => (
              <Linha
                key={m.titulo}
                inicio={<SeloRank rank={m.rank} />}
                titulo={m.titulo}
                meta={m.meta}
                fim={m.fim}
                fimPerigo={m.atraso}
                selecionada={i === sel}
                onClick={() => setSel(i)}
              />
            ))}
          </div>
        </Secao>

        <Secao titulo="Menu, diálogo e avisos">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <Menu
              lado="baixo-inicio"
              gatilho={(p) => (
                <Botao icone="reticencias" {...p}>
                  Ações do quadro
                </Botao>
              )}
              itens={[
                { rotulo: "Abrir como página", icone: "abrir", atalho: ["Ctrl", "↵"], aoEscolher: () => avisar({ tom: "info", titulo: "Abrir como página" }) },
                { rotulo: "Atualizar", icone: "atualizar", atalho: ["F5"], aoEscolher: () => avisar({ tom: "sucesso", titulo: "Quadro atualizado" }) },
                { tipo: "separador" },
                { tipo: "grupo", rotulo: "Organizar" },
                { rotulo: "Lado a lado", icone: "layoutColunas", marcado: true, aoEscolher: () => {} },
                { rotulo: "Um abaixo do outro", icone: "layoutLinhas", marcado: false, aoEscolher: () => {} },
                { tipo: "separador" },
                { rotulo: "Fechar quadro", icone: "fechar", perigo: true, aoEscolher: () => avisar({ tom: "erro", titulo: "Exemplo de erro", texto: "Erros ficam até você fechar." }) },
              ]}
            />
            <Botao onClick={() => setDialogo(true)}>Abrir diálogo</Botao>
            <Botao onClick={() => avisar({ tom: "sucesso", titulo: "Chamado concluído", texto: "Foi para o diário de hoje." })}>Aviso de sucesso</Botao>
          </div>
          <Dialogo
            aberto={dialogo}
            aoFechar={() => setDialogo(false)}
            titulo="Apagar o chamado?"
            acoes={
              <>
                <Botao variante="primario" onClick={() => setDialogo(false)}>
                  Apagar
                </Botao>
                <Botao onClick={() => setDialogo(false)}>Cancelar</Botao>
              </>
            }
          >
            <p style={{ margin: 0 }} className="ui-texto-2">
              “Título baixado não some do painel financeiro” sai do quadro de vez. É de chamado do GLPI: enquanto o chamado estiver aberto, volta como sugestão.
            </p>
          </Dialogo>
        </Secao>

        <Secao titulo="Estados, selos e emblemas">
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
            {(["rodando", "aprovar", "erro", "ok", "parado"] as const).map((e) => (
              <span key={e} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Estado estado={e} /> <span className="ui-legenda">{e}</span>
              </span>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <SeloRank rank="S" /> <SeloRank rank="A" /> <SeloRank rank="B" /> <SeloRank rank="C" />
            <Emblema>7 no quadro</Emblema>
            <Emblema tom="destaque">em curso</Emblema>
            <Emblema tom="perigo">atrasada</Emblema>
            <Emblema tom="sucesso">cumprida</Emblema>
            <Atalho teclas={["Ctrl", "Shift", "P"]} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="ui-legenda">Carregando (esqueleto):</span>
            <Esqueleto largura="70%" />
            <Esqueleto largura="45%" altura={12} />
          </div>
        </Secao>

        <Secao titulo={`Ícones (Fluent System Icons · ${Object.keys(ICONES).length})`}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))", gap: 4 }}>
            {(Object.keys(ICONES) as NomeIcone[]).map((n) => (
              <div key={n} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "8px 2px" }} title={n}>
                <span style={{ display: "flex", gap: 6, color: "var(--gb-texto-2)" }}>
                  <Icone nome={n} />
                  <Icone nome={n} cheio />
                </span>
                <span className="ui-legenda" style={{ fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
                  {n}
                </span>
              </div>
            ))}
          </div>
        </Secao>
      </div>
    </div>
  );
}
