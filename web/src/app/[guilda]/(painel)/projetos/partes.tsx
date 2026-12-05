"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Projeto = { id: number; nome: string; pasta: string; descricao: string; ativo: boolean; modo: "leitura" | "edicao"; agentePadrao: "claude-code" | "codex" };

async function chamar(metodo: "POST" | "PATCH", corpo: object): Promise<string | null> {
  const r = await fetch("/api/projetos", { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  if (r.ok) return null;
  return ((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? `HTTP ${r.status}`;
}

const campo = "apoio flex flex-col gap-1";

export function ListaProjetos({ guilda, projetos }: { guilda: string; projetos: Projeto[] }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [editando, setEditando] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = (corpo: object) =>
    iniciar(async () => {
      const e = await chamar("PATCH", { guilda, ...corpo });
      setErro(e);
      if (!e) {
        setEditando(null);
        router.refresh();
      }
    });

  if (!projetos.length) return <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>Nenhum projeto ainda.</p>;
  return (
    <>
      <ul className="m-0 p-0 list-none flex flex-col">
        {projetos.map((p, i) => (
          <li key={p.id} className="flex flex-col gap-2 py-3" style={{ borderTop: i ? "1px solid var(--linha)" : undefined, opacity: p.ativo ? 1 : 0.55 }}>
            {editando === p.id ? (
              <form
                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  salvar({ id: p.id, nome: f.get("nome"), pasta: f.get("pasta"), descricao: f.get("descricao") });
                }}
              >
                <label className={campo}>
                  Nome
                  <input name="nome" className="gb-captura" defaultValue={p.nome} required maxLength={80} />
                </label>
                <label className={campo}>
                  Pasta
                  <input name="pasta" className="gb-captura" defaultValue={p.pasta} required spellCheck={false} />
                </label>
                <label className={`${campo} sm:col-span-2`}>
                  Descrição
                  <input name="descricao" className="gb-captura" defaultValue={p.descricao} maxLength={300} />
                </label>
                <div className="sm:col-span-2 flex gap-2">
                  <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>Salvar</button>
                  <button type="button" className="gb-botao gb-botao--discreto" onClick={() => setEditando(null)}>Cancelar</button>
                </div>
              </form>
            ) : (
              <div className="flex items-center gap-3 flex-wrap">
                <span className="flex-1 min-w-[220px] flex flex-col">
                  <span className="corpo" style={{ fontWeight: 500 }}>
                    {p.nome}
                    {!p.ativo && <span className="mini" style={{ color: "var(--tinta-3)" }}> · arquivado</span>}
                  </span>
                  <code className="mini" style={{ color: "var(--tinta-2)", wordBreak: "break-all" }}>{p.pasta}</code>
                  {p.descricao && <span className="mini" style={{ color: "var(--tinta-2)" }}>{p.descricao}</span>}
                </span>
                <label className="so-leitor" htmlFor={`modo-${p.id}`}>Modo do projeto {p.nome}</label>
                <select
                  id={`modo-${p.id}`}
                  className="gb-captura"
                  style={{ width: "auto", padding: "4px 8px" }}
                  value={p.modo}
                  disabled={pendente}
                  onChange={(e) => salvar({ id: p.id, modo: e.target.value })}
                >
                  <option value="leitura">só leitura</option>
                  <option value="edicao">edição (com aprovação)</option>
                </select>
                <label className="so-leitor" htmlFor={`agente-${p.id}`}>Agente padrão do projeto {p.nome}</label>
                <select
                  id={`agente-${p.id}`}
                  className="gb-captura"
                  style={{ width: "auto", padding: "4px 8px" }}
                  value={p.agentePadrao}
                  disabled={pendente}
                  onChange={(e) => salvar({ id: p.id, agentePadrao: e.target.value })}
                  title="Agente das conversas novas (dá para trocar no console com /agente)"
                >
                  <option value="claude-code">Claude</option>
                  <option value="codex">Codex</option>
                </select>
                <button type="button" className="gb-botao gb-botao--discreto" disabled={pendente} onClick={() => setEditando(p.id)}>Editar</button>
                <button type="button" className="gb-botao gb-botao--discreto" disabled={pendente} onClick={() => salvar({ id: p.id, ativo: !p.ativo })}>
                  {p.ativo ? "Arquivar" : "Reativar"}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {erro && <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>{erro}</p>}
    </>
  );
}

export function NovoProjeto({ guilda }: { guilda: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <form
      className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3"
      style={{ borderTop: "1px solid var(--linha)" }}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        iniciar(async () => {
          const r = await chamar("POST", { guilda, nome: f.get("nome"), pasta: f.get("pasta"), descricao: f.get("descricao") });
          setErro(r);
          if (!r) {
            form.reset();
            router.refresh();
          }
        });
      }}
    >
      <h2 className="gb-rotulo m-0 sm:col-span-2">Novo projeto</h2>
      <label className={campo}>
        Nome
        <input name="nome" className="gb-captura" required maxLength={80} placeholder="Desmembramento de jazigo" />
      </label>
      <label className={campo}>
        Pasta (caminho completo nesta máquina)
        <input name="pasta" className="gb-captura" required spellCheck={false} placeholder="C:\projetos\meu-repo" />
      </label>
      <label className={`${campo} sm:col-span-2`}>
        Descrição (opcional)
        <input name="descricao" className="gb-captura" maxLength={300} />
      </label>
      <div className="sm:col-span-2 flex items-center gap-3 flex-wrap">
        <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>Criar projeto</button>
        {erro && <span className="apoio" role="alert" style={{ color: "var(--perigo)" }}>{erro}</span>}
      </div>
    </form>
  );
}
