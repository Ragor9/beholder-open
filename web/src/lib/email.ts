import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { pastaDeDados } from "./dados";

// Envio de e-mail (recuperação de senha, avisos de conta) por SMTP.
// Serve Gmail com "senha de app" (smtp.gmail.com:465) ou qualquer serviço SMTP:
//   GUILDBOARD_SMTP_HOST, GUILDBOARD_SMTP_PORTA (465 = TLS direto; 587 = STARTTLS),
//   GUILDBOARD_SMTP_USUARIO, GUILDBOARD_SMTP_SENHA, GUILDBOARD_EMAIL_REMETENTE.
// Sem SMTP, FORA de produção, a mensagem vai para <dados>/caixa-de-saida/ (para testar);
// em produção, sem SMTP, o envio falha com aviso claro.

export function emailConfigurado(): boolean {
  return Boolean(process.env.GUILDBOARD_SMTP_HOST && process.env.GUILDBOARD_SMTP_USUARIO && process.env.GUILDBOARD_SMTP_SENHA);
}

export function podeEnviarEmail(): boolean {
  return emailConfigurado() || process.env.NODE_ENV !== "production";
}

let transporte: Transporter | null = null;
function smtp(): Transporter {
  const porta = Number(process.env.GUILDBOARD_SMTP_PORTA) || 465;
  transporte ??= nodemailer.createTransport({
    host: process.env.GUILDBOARD_SMTP_HOST,
    port: porta,
    secure: porta === 465,
    auth: { user: process.env.GUILDBOARD_SMTP_USUARIO, pass: process.env.GUILDBOARD_SMTP_SENHA },
  });
  return transporte;
}

export async function enviarEmail(m: { para: string; assunto: string; texto: string }): Promise<void> {
  if (emailConfigurado()) {
    const remetente = process.env.GUILDBOARD_EMAIL_REMETENTE || process.env.GUILDBOARD_SMTP_USUARIO!;
    await smtp().sendMail({ from: `Beholder <${remetente}>`, to: m.para, subject: m.assunto, text: m.texto });
    return;
  }
  // GUILDBOARD_EMAIL_EM_ARQUIVO=1: só para o servidor de teste (scripts/testar-acesso.mts)
  if (process.env.NODE_ENV === "production" && process.env.GUILDBOARD_EMAIL_EM_ARQUIVO !== "1") {
    throw new Error("O envio de e-mail não está configurado no servidor");
  }
  const pasta = path.join(pastaDeDados(), "caixa-de-saida");
  await mkdir(pasta, { recursive: true });
  const nome = `${new Date().toISOString().replace(/[:.]/g, "-")}-${m.para.replace(/[^a-z0-9@._-]/gi, "_")}.txt`;
  await writeFile(path.join(pasta, nome), `Para: ${m.para}\nAssunto: ${m.assunto}\n\n${m.texto}\n`, { mode: 0o600 });
}

/**
 * Endereço público do Beholder, para os links dos e-mails. Vem SÓ da configuração, nunca do
 * pedido: um cabeçalho Host forjado faria o link de recuperação apontar para outro site.
 */
export function enderecoPublico(): string {
  const env = process.env.GUILDBOARD_URL?.replace(/\/$/, "");
  if (env) return env;
  if (process.env.NODE_ENV === "production") throw new Error("GUILDBOARD_URL não configurado no servidor");
  return "http://localhost:3100";
}
