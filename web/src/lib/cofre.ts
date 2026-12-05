import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Cifra tokens de contas conectadas com AES-256-GCM.
// GUILDBOARD_CHAVE: 64 caracteres hexadecimais (32 bytes), gerada uma vez e guardada
// só no .env do servidor. Perder a chave = reconectar as contas.

function chave(): Buffer {
  const hex = process.env.GUILDBOARD_CHAVE ?? "";
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("GUILDBOARD_CHAVE ausente ou inválida (64 hexadecimais)");
  return Buffer.from(hex, "hex");
}

export function cofreConfigurado(): boolean {
  return /^[0-9a-f]{64}$/i.test(process.env.GUILDBOARD_CHAVE ?? "");
}

/** "v1.<iv>.<tag>.<cifrado>" em base64url. */
export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(), iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), dados.toString("base64url")].join(".");
}

export function decifrar(pacote: string): string {
  const [versao, iv, tag, dados] = pacote.split(".");
  if (versao !== "v1" || !iv || !tag || !dados) throw new Error("Token cifrado em formato desconhecido");
  const d = createDecipheriv("aes-256-gcm", chave(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(dados, "base64url")), d.final()]).toString("utf8");
}
