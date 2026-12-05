"use client";

import Link from "next/link";
import { useState } from "react";

type Resposta = { ok?: boolean; erro?: string; trocarSenha?: boolean };

async function enviar(url: string, corpo: object): Promise<Resposta> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  return (await r.json().catch(() => ({ erro: `HTTP ${r.status}` }))) as Resposta;
}

const campo = "apoio flex flex-col gap-1";

export function FormEntrar({ volta }: { volta: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setPendente(true);
        const r = await enviar("/api/sessao", { login: f.get("login"), senha: f.get("senha") });
        if (r.ok) window.location.assign(r.trocarSenha ? "/trocar-senha" : volta);
        else {
          setErro(r.erro ?? "Não foi possível entrar");
          setPendente(false);
        }
      }}
    >
      <label className={campo}>
        Usuário
        <input name="login" className="gb-captura" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus placeholder="nome.sobrenome" />
      </label>
      <label className={campo}>
        Senha
        <input name="senha" type="password" className="gb-captura" autoComplete="current-password" required />
      </label>
      <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
        {pendente ? "Entrando…" : "Entrar"}
      </button>
      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>
          {erro}
        </p>
      )}
      <Link href="/recuperar" className="apoio text-center" style={{ color: "var(--tinta-2)" }}>
        Esqueci a senha
      </Link>
    </form>
  );
}

export function FormPrimeiroAcesso({ arquivo }: { arquivo: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get("senha") !== f.get("confirmar")) return setErro("As duas senhas não são iguais");
        setPendente(true);
        const r = await enviar("/api/sessao/configurar", { codigo: f.get("codigo"), nome: f.get("nome"), email: f.get("email"), login: f.get("login"), senha: f.get("senha") });
        if (r.ok) window.location.assign("/");
        else {
          setErro(r.erro ?? "Não foi possível configurar");
          setPendente(false);
        }
      }}
    >
      <p className="corpo m-0" style={{ fontWeight: 500 }}>
        Primeiro acesso: crie o administrador
      </p>
      <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>
        O código de instalação está neste arquivo, na máquina onde o Beholder roda. Ele some depois de usado.
      </p>
      <code className="mini" style={{ wordBreak: "break-all", background: "var(--pergaminho-2)", padding: "6px 8px", borderRadius: "var(--raio-controle)" }}>
        {arquivo}
      </code>
      <label className={campo}>
        Código de instalação
        <input name="codigo" className="gb-captura" autoComplete="off" spellCheck={false} required />
      </label>
      <label className={campo}>
        Seu nome
        <input name="nome" className="gb-captura" autoComplete="name" required maxLength={120} />
      </label>
      <label className={campo}>
        E-mail para recuperar a senha
        <input name="email" type="email" className="gb-captura" autoComplete="email" required placeholder="voce@exemplo.com" />
      </label>
      <label className={campo}>
        Usuário
        <input name="login" className="gb-captura" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="nome.sobrenome" />
      </label>
      <label className={campo}>
        Senha (mínimo 10 caracteres)
        <input name="senha" type="password" className="gb-captura" autoComplete="new-password" required minLength={10} />
      </label>
      <label className={campo}>
        Repita a senha
        <input name="confirmar" type="password" className="gb-captura" autoComplete="new-password" required minLength={10} />
      </label>
      <button type="submit" className="gb-botao gb-botao--primario" disabled={pendente}>
        {pendente ? "Criando…" : "Criar e entrar"}
      </button>
      {erro && (
        <p className="apoio m-0" role="alert" style={{ color: "var(--perigo)" }}>
          {erro}
        </p>
      )}
    </form>
  );
}
