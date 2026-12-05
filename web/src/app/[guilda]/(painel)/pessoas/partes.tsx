"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { verComoAcao } from "@/app/acoes";
import type { Papel } from "@/db/schema";
import { NOME_PAPEL } from "@/lib/permissoes";

type Pessoa = {
  id: number;
  login: string;
  nome: string;
  email: string | null;
  papel: Papel;
  ativo: boolean;
  provisoria: boolean;
  bloqueadaAte: string | null;
  ultimoAcesso: string | null;
  eu: boolean;
};

async function chamar(metodo: "POST" | "PATCH", corpo: object): Promise<string | null> {
  const r = await fetch("/api/pessoas", { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  if (r.ok) return null;
  return ((await r.json().catch(() => ({}))) as { erro?: string }).erro ?? `HTTP ${r.status}`;
}

/** Senha provisória legível para passar à pessoa (ela troca no primeiro acesso). */
function gerarProvisoria(): string {
  const letras = "abcdefghjkmnpqrstuvwxyz";
  const n = new Uint32Array(14);
  crypto.getRandomValues(n);
  const s = [...n].map((v, i) => (i % 5 === 4 ? "-" : i % 5 === 3 ? String(v % 10) : letras[v % letras.length])).join("");
  return s.replace(/-$/, "");
}

export function ListaPessoas({ pessoas }: { pessoas: Pessoa[] }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [redefinindo, setRedefinindo] = useState<number | null>(null);
  const [editandoEmail, setEditandoEmail] = useState<number | null>(null);
  const [email, setEmail] = useState("");
  const [provisoria, setProvisoria] = useState("");

  const mudar = (corpo: object, okMsg?: string) =>
    iniciar(async () => {
      const e = await chamar("PATCH", corpo);
      setErro(e);
      setAviso(e ? null : (okMsg ?? null));
      if (!e) {
        setRedefinindo(null);
        setEditandoEmail(null);
        router.refresh();
      }
    });

  return (
    <>
      <ul className="m-0 p-0 list-none flex flex-col" aria-label="Pessoas com acesso">
        {pessoas.map((p, i) => (
          <li key={p.id} className="flex flex-col gap-2 py-3" style={{ borderTop: i ? "1px solid var(--linha)" : undefined, opacity: p.ativo ? 1 : 0.55 }}>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="flex-1 min-w-[200px] flex flex-col">
                <span className="corpo" style={{ fontWeight: 500 }}>
                  {p.nome}
                  {p.eu && <span className="mini" style={{ color: "var(--tinta-3)" }}> · você</span>}
                </span>
                <span className="mini" style={{ color: "var(--tinta-2)" }}>
                  {p.login} · {p.email ?? <span style={{ color: "var(--perigo)" }}>sem e-mail de recuperação</span>}
                  {!p.ativo && " · desativado"}
                  {p.ativo && p.provisoria && " · com senha provisória"}
                  {p.bloqueadaAte && ` · bloqueado até ${p.bloqueadaAte}`}
                  {p.ultimoAcesso ? ` · último acesso ${p.ultimoAcesso}` : " · ainda não entrou"}
                </span>
              </span>
              <label className="so-leitor" htmlFor={`papel-${p.id}`}>Papel de {p.nome}</label>
              <select
                id={`papel-${p.id}`}
                className="gb-captura"
                style={{ width: 170 }}
                value={p.papel}
                disabled={pendente}
                onChange={(e) => mudar({ id: p.id, papel: e.target.value })}
              >
                {(Object.keys(NOME_PAPEL) as Papel[]).map((papel) => (
                  <option key={papel} value={papel}>{NOME_PAPEL[papel]}</option>
                ))}
              </select>
              <button type="button" className="gb-botao gb-botao--discreto" disabled={pendente} onClick={() => { setEditandoEmail(p.id); setEmail(p.email ?? ""); }}>
                E-mail
              </button>
              {!p.eu && (
                <button type="button" className="gb-botao gb-botao--discreto" disabled={pendente} onClick={() => { setRedefinindo(p.id); setProvisoria(gerarProvisoria()); }}>
                  Nova senha
                </button>
              )}
              {!p.eu && (
                <button type="button" className="gb-botao gb-botao--discreto" disabled={pendente} onClick={() => mudar({ id: p.id, ativo: !p.ativo })}>
                  {p.ativo ? "Desativar" : "Reativar"}
                </button>
              )}
            </div>
            {editandoEmail === p.id && (
              <form
                className="flex gap-2 flex-wrap items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  mudar({ id: p.id, email }, `E-mail de recuperação de ${p.login} salvo.`);
                }}
              >
                <label className="apoio flex flex-col gap-1 flex-1 min-w-[220px]">
                  E-mail de recuperação de {p.login}
                  <input type="email" className="gb-captura" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
                </label>
                <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>Salvar</button>
                <button type="button" className="gb-botao gb-botao--discreto" onClick={() => setEditandoEmail(null)}>Cancelar</button>
              </form>
            )}
            {redefinindo === p.id && (
              <form
                className="flex gap-2 flex-wrap items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  mudar({ id: p.id, senha: provisoria }, `Senha provisória de ${p.login} definida. Passe para a pessoa; ela troca ao entrar.`);
                }}
              >
                <label className="apoio flex flex-col gap-1 flex-1 min-w-[220px]">
                  Senha provisória para {p.login}
                  <input className="gb-captura" value={provisoria} onChange={(e) => setProvisoria(e.target.value)} autoComplete="off" spellCheck={false} />
                </label>
                <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>Definir</button>
                <button type="button" className="gb-botao gb-botao--discreto" onClick={() => setRedefinindo(null)}>Cancelar</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {erro && <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>{erro}</p>}
      {aviso && <p className="apoio m-0" role="status" style={{ color: "var(--tinta-2)" }}>{aviso}</p>}
    </>
  );
}

export function NovaPessoa() {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [criado, setCriado] = useState<string | null>(null);
  const [senha, setSenha] = useState(() => gerarProvisoria());

  return (
    <form
      className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3"
      style={{ borderTop: "1px solid var(--linha)" }}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const dados = { nome: f.get("nome"), login: f.get("login"), email: f.get("email"), papel: f.get("papel"), senha };
        const form = e.currentTarget;
        iniciar(async () => {
          const r = await chamar("POST", dados);
          setErro(r);
          if (!r) {
            setCriado(`${String(dados.login).trim().toLowerCase()} criado com a senha provisória ${senha}. Passe para a pessoa; ela troca ao entrar.`);
            form.reset();
            setSenha(gerarProvisoria());
            router.refresh();
          }
        });
      }}
    >
      <h3 className="gb-rotulo m-0 sm:col-span-2">Nova pessoa</h3>
      <label className="apoio flex flex-col gap-1">
        Nome
        <input name="nome" className="gb-captura" required maxLength={120} autoComplete="off" placeholder="Nome Sobrenome" />
      </label>
      <label className="apoio flex flex-col gap-1">
        Usuário
        <input name="login" className="gb-captura" required maxLength={40} autoComplete="off" spellCheck={false} placeholder="nome.sobrenome" />
      </label>
      <label className="apoio flex flex-col gap-1">
        E-mail para recuperar a senha
        <input name="email" type="email" className="gb-captura" required autoComplete="off" placeholder="pessoa@exemplo.com" />
      </label>
      <label className="apoio flex flex-col gap-1">
        Papel
        <select name="papel" className="gb-captura" defaultValue="visualizador">
          <option value="visualizador">Visualizador</option>
          <option value="administrador">Administrador</option>
        </select>
      </label>
      <label className="apoio flex flex-col gap-1">
        Senha provisória
        <span className="flex gap-2">
          <input className="gb-captura flex-1" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="off" spellCheck={false} />
          <button type="button" className="gb-botao gb-botao--discreto" onClick={() => setSenha(gerarProvisoria())}>Gerar</button>
        </span>
      </label>
      <div className="sm:col-span-2 flex items-center gap-3 flex-wrap">
        <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>Criar acesso</button>
        {erro && <span className="apoio" role="alert" style={{ color: "var(--perigo)" }}>{erro}</span>}
        {criado && <span className="apoio" role="status" style={{ color: "var(--tinta-2)" }}>{criado}</span>}
      </div>
    </form>
  );
}

export function VerComoVisualizador() {
  const [pendente, iniciar] = useTransition();
  return (
    <button type="button" className="gb-botao" disabled={pendente} onClick={() => iniciar(() => verComoAcao("visualizador"))}>
      Ver como visualizador
    </button>
  );
}
