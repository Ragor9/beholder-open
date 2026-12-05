import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

// Senhas com scrypt (node:crypto). Formato guardado: "s1.<sal base64url>.<hash base64url>".
// Custo: N=2^15, r=8, p=1 (~32 MB de memória por verificação), 64 bytes de saída.

const N = 2 ** 15;
const OPCOES: ScryptOptions = { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const TAMANHO = 64;

function scrypt(senha: string, sal: Buffer): Promise<Buffer> {
  return new Promise((ok, erro) => scryptCb(senha.normalize("NFKC"), sal, TAMANHO, OPCOES, (e, chave) => (e ? erro(e) : ok(chave))));
}

export async function gerarHash(senha: string): Promise<string> {
  const sal = randomBytes(16);
  return `s1.${sal.toString("base64url")}.${(await scrypt(senha, sal)).toString("base64url")}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [versao, sal, hash] = guardado.split(".");
  if (versao !== "s1" || !sal || !hash) return false;
  const esperado = Buffer.from(hash, "base64url");
  const obtido = await scrypt(senha, Buffer.from(sal, "base64url"));
  return esperado.length === obtido.length && timingSafeEqual(esperado, obtido);
}

/** Hash usado quando o login não existe: a resposta demora o mesmo, e não revela quem existe. */
let hashFalso: Promise<string> | null = null;
export async function conferirContraNinguem(senha: string): Promise<false> {
  hashFalso ??= gerarHash(randomBytes(12).toString("hex"));
  await conferirSenha(senha, await hashFalso);
  return false;
}

/** Problema da senha nova, ou null se serve. */
export function problemaDaSenha(senha: string, login: string): string | null {
  if (senha.length < 10) return "A senha precisa de pelo menos 10 caracteres";
  if (senha.length > 200) return "Senha longa demais";
  if (senha.toLowerCase().includes(login.toLowerCase())) return "A senha não pode conter o nome de usuário";
  if (/^(.)\1+$/.test(senha)) return "Senha fraca demais";
  return null;
}

export function novoToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashDoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
