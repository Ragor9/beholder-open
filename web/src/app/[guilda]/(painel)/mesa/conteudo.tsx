import { Suspense } from "react";
import type { UsuarioAtual } from "@/lib/acesso";
import { pode, type Permissao } from "@/lib/permissoes";
import { Conteudo as Salao } from "../tela";
import { Conteudo as Quadro } from "../quadro/tela";
import { Conteudo as Glpi } from "../glpi/tela";
import { Conteudo as Corvos } from "../corvos/tela";
import { Conteudo as Calendario } from "../calendario/tela";
import { Conteudo as Grimorio } from "../grimorio/tela";
import { Conteudo as Mapa } from "../grimorio/mapa/tela";
import { Conteudo as Nota } from "../grimorio/nota/tela";
import { Conteudo as Cronica } from "../cronica/tela";
import { Conteudo as Missao } from "../missao/[id]/tela";
import { Conteudo as Desenvolvimento } from "../desenvolvimento/tela";
import { Conteudo as FichaDev } from "../desenvolvimento/[id]/tela";
import { Conteudo as Sessoes } from "../sessoes/tela";
import { Conteudo as FichaSessao } from "../sessoes/[id]/tela";
import { Conteudo as Pessoas } from "../pessoas/tela";
import { Conteudo as Projetos } from "../projetos/tela";

// Monta, no servidor, o que um quadro da mesa mostra: a mesma tela da rota, sem a moldura.
// Quem decide se pode ver é a permissão da própria tela, conferida aqui antes de montar
// (assim um quadro proibido não derruba a mesa inteira).

type Sp = Promise<Record<string, string | string[] | undefined>>;
type Tela = { permissao: Permissao; montar: (p: { params: Promise<{ guilda: string; id: string }>; searchParams: Sp }) => React.ReactNode };

const TELAS: Record<string, Tela> = {
  "": { permissao: "painel.ver", montar: (p) => <Salao params={p.params} /> },
  "/quadro": { permissao: "painel.ver", montar: (p) => <Quadro {...p} /> },
  "/glpi": { permissao: "glpi.sincronizar", montar: (p) => <Glpi {...p} /> },
  "/corvos": { permissao: "corvos.ver", montar: (p) => <Corvos params={p.params} /> },
  "/calendario": { permissao: "calendario.ver", montar: (p) => <Calendario params={p.params} /> },
  "/grimorio": { permissao: "grimorio.ver", montar: (p) => <Grimorio {...p} /> },
  "/grimorio/mapa": { permissao: "grimorio.ver", montar: (p) => <Mapa params={p.params} /> },
  "/grimorio/nota": { permissao: "grimorio.ver", montar: (p) => <Nota {...p} /> },
  "/cronica": { permissao: "cronica.ver", montar: (p) => <Cronica {...p} /> },
  "/missao": { permissao: "painel.ver", montar: (p) => <Missao params={p.params} /> },
  "/desenvolvimento": { permissao: "painel.ver", montar: (p) => <Desenvolvimento params={p.params} /> },
  "/desenvolvimento/ficha": { permissao: "painel.ver", montar: (p) => <FichaDev params={p.params} /> },
  "/sessoes": { permissao: "escriba.usar", montar: (p) => <Sessoes {...p} /> },
  "/sessoes/ficha": { permissao: "escriba.usar", montar: (p) => <FichaSessao params={p.params} /> },
  "/pessoas": { permissao: "usuarios.gerir", montar: (p) => <Pessoas params={p.params} /> },
  "/projetos": { permissao: "projetos.gerir", montar: (p) => <Projetos params={p.params} /> },
};

function Aviso({ texto }: { texto: string }) {
  return <p className="apoio m-0" style={{ color: "var(--tinta-2)" }}>{texto}</p>;
}

export function ConteudoDoCaminho({ guilda, caminho, usuario }: { guilda: string; caminho: string; usuario: UsuarioAtual }) {
  const [rota, busca = ""] = caminho.split("?");
  const missao = rota.match(/^\/missao\/(\d{1,9})$/);
  const dev = rota.match(/^\/desenvolvimento\/(\d{1,9})$/);
  const ses = rota.match(/^\/sessoes\/(\d{1,9})$/);
  const tela = TELAS[missao ? "/missao" : dev ? "/desenvolvimento/ficha" : ses ? "/sessoes/ficha" : rota];
  if (!tela) return <Aviso texto="Esta tela não abre num quadro. Use ↗ para abrir a página." />;
  if (!pode(usuario.papel, tela.permissao)) return <Aviso texto="Seu perfil não vê esta tela." />;
  const sp: Record<string, string> = {};
  new URLSearchParams(busca).forEach((v, k) => {
    sp[k] = v;
  });
  return (
    <Suspense fallback={<Aviso texto="Abrindo…" />}>
      {tela.montar({ params: Promise.resolve({ guilda, id: missao?.[1] ?? dev?.[1] ?? ses?.[1] ?? "" }), searchParams: Promise.resolve(sp) })}
    </Suspense>
  );
}
