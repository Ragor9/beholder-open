import path from "node:path";

/**
 * Pasta dos dados do Guildboard nesta máquina: banco local (PGlite), pergaminhos, evidências,
 * código de instalação, configuração do escriba. GUILDBOARD_DADOS muda o lugar (volume no
 * servidor; pasta separada nos testes). Padrão: web/data.
 */
export function pastaDeDados(): string {
  return path.resolve(process.env.GUILDBOARD_DADOS ?? path.join(process.cwd(), "data"));
}
