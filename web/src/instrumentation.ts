// Roda uma vez quando o servidor sobe. Agenda as automações (todas sem IA):
// - avisos (corvos na hora e convocações 10 min antes), a cada 30 segundos;
// - sincronia do GLPI, a cada 10 minutos;
// - trabalhador dos agentes (fila do escriba), a cada 2 segundos.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { __gbAgendado?: boolean };
  if (g.__gbAgendado) return;
  g.__gbAgendado = true;

  if (process.env.GUILDBOARD_VAPID_PUBLICA && process.env.GUILDBOARD_VAPID_PRIVADA) {
    const { rodarAgendaDeAvisos } = await import("./lib/avisos");
    let rodando = false;
    const volta = async () => {
      if (rodando) return;
      rodando = true;
      try {
        await rodarAgendaDeAvisos();
      } catch {
        // uma volta que falha não derruba as próximas
      } finally {
        rodando = false;
      }
    };
    setTimeout(() => void volta(), 10_000);
    setInterval(() => void volta(), 30_000);
  }

  // Trabalhador dos agentes (lib/runtime.ts): o que estava rodando antes de reiniciar vira erro;
  // depois, a cada 2 s, despacha a fila e atende pedidos de parar.
  if (process.env.GUILDBOARD_ESCRIBA === "cli" || process.env.GUILDBOARD_AGENTE_FALSO === "1") {
    const runtime = await import("./lib/runtime");
    await runtime.recuperarInterrompidas().catch(() => 0);
    setInterval(() => void runtime.volta().catch(() => {}), 2000);
  }

  if (process.env.GLPI_URL && process.env.GLPI_USER_TOKEN) {
    const { sincronizarChamados } = await import("./lib/sincronizar-glpi");
    setTimeout(() => void sincronizarChamados(), 15_000);
    setInterval(() => void sincronizarChamados(), 10 * 60_000);
  }
}
