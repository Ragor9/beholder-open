import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AvisoSimulacao, ProvedorAcesso } from "@/componentes/acesso";
import { BarraLateral } from "@/componentes/barra-lateral";
import { BarraTopo } from "@/componentes/barra-topo";
import { BarraStatus } from "@/componentes/casca/barra-status";
import { BarraTitulo } from "@/componentes/casca/barra-titulo";
import { Casca } from "@/componentes/casca/casca";
import { Paleta } from "@/componentes/casca/paleta";
import { Trilho } from "@/componentes/casca/trilho";
import { ProvedorProjetos } from "@/componentes/projetos";
import { dadosDaBarra } from "@/lib/projetos";
import { CapturaGlobal } from "@/componentes/captura-global";
import { GavetaEscriba } from "@/componentes/gaveta-escriba";
import { NavInferior } from "@/componentes/nav-inferior";
import { usuarioAtual } from "@/lib/acesso";
import { GUILDA_GLPI, glpiConfigurado } from "@/lib/glpi";
import { ehGuilda } from "@/lib/guildas";
import { contarCumpridasHoje } from "@/lib/missoes";
import { ultimaSincronia } from "@/lib/sincronizar-glpi";
import { hora } from "@/lib/tempo";
import "@/estilo/ponte.css";

// Moldura do painel (redesign R1, direção Fluent da Guilda).
// Computador: barra de título, trilho, conteúdo e barra de status. Celular: barra de cima e abas de
// baixo, como antes. A ponte (estilo/ponte.css) veste as telas antigas com os tokens novos.

async function Contador({ params }: { params: Promise<{ guilda: string }> }) {
  const { guilda } = await params;
  if (!ehGuilda(guilda)) return null;
  await connection();
  const n = await contarCumpridasHoje(guilda);
  return (
    <Link href={`/${guilda}/cronica`} className="no-underline" style={{ color: "inherit" }} title="Abrir o diário">
      {n === 1 ? "1 concluída hoje" : `${n} concluídas hoje`}
    </Link>
  );
}

async function GlpiStatus({ params }: { params: Promise<{ guilda: string }> }) {
  const { guilda } = await params;
  await connection();
  if (guilda !== GUILDA_GLPI || !glpiConfigurado()) return null;
  const u = ultimaSincronia();
  if (!u) return <span>GLPI · ainda sem busca</span>;
  return <span className={u.erro ? "gb-status__erro" : "gb-status__ok"}>GLPI · {u.erro ? "falhou às" : "última busca"} {hora(u.quando)}</span>;
}

// Escriba: chat com o Claude Code desta máquina (GUILDBOARD_ESCRIBA=cli) ou, no servidor,
// o terminal do container escriba em /escriba, no mesmo domínio.
const MODO_ESCRIBA: "chat" | "terminal" | null =
  process.env.GUILDBOARD_ESCRIBA === "cli" ? "chat" : process.env.NODE_ENV === "production" ? "terminal" : null;

/** Quem está usando: sem usuário liberado, nada do painel aparece. O papel vai para a tela pelo provedor. */
async function ComAcesso({ children }: { children: React.ReactNode }) {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar");
  if (u.trocarSenha) redirect("/trocar-senha");
  const barra = await dadosDaBarra(u.papel);
  return (
    <ProvedorAcesso valor={{ papel: u.papel, nome: u.nome, login: u.login, simulando: u.simulando }}>
      <ProvedorProjetos valor={barra}>{children}</ProvedorProjetos>
    </ProvedorAcesso>
  );
}

export default function LayoutPainel({ children, params }: LayoutProps<"/[guilda]">) {
  return (
    <Suspense fallback={<div className="gb-casca" />}>
      <ComAcesso>
        <Suspense fallback={<div className="gb-casca" />}>
          <Casca>
            <AvisoSimulacao />
            <div className="gb-so-celular">
              <BarraTopo
                contador={
                  <Suspense fallback={null}>
                    <Contador params={params} />
                  </Suspense>
                }
              />
            </div>
            <div className="gb-so-computador">
              <BarraTitulo />
            </div>
            <div className="gb-casca__corpo">
              <div className="gb-so-computador">
                <Trilho />
              </div>
              <div className="gb-so-celular">
                <BarraLateral />
              </div>
              <main className="gb-casca__conteudo">
                <div className="gb-casca__pagina">{children}</div>
              </main>
            </div>
            <div className="gb-so-computador">
              <BarraStatus
                contador={
                  <Suspense fallback={null}>
                    <Contador params={params} />
                  </Suspense>
                }
                glpi={
                  <Suspense fallback={null}>
                    <GlpiStatus params={params} />
                  </Suspense>
                }
              />
            </div>
            <div className="gb-so-celular">
              <NavInferior />
            </div>
            <CapturaGlobal />
            <GavetaEscriba modo={MODO_ESCRIBA} urlTerminal="/escriba" />
            <Paleta />
          </Casca>
        </Suspense>
      </ComAcesso>
    </Suspense>
  );
}
