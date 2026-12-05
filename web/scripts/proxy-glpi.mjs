// Proxy local do GLPI (D-42): deixa o GLPI abrir dentro de um quadro do Beholder.
// O GLPI logado manda X-Frame-Options: sameorigin e cookies SameSite=Lax; por isso o quadro fala
// com este proxy (127.0.0.1, outra porta do mesmo "site" localhost) e ele fala com o GLPI.
//
// - é a SESSÃO DA PRÓPRIA PESSOA (login feito na tela do GLPI); nada é lido ou guardado aqui;
// - só cookies do GLPI (glpi_*, rlid) seguem para o GLPI — os cookies do Beholder, que dividem o
//   mesmo "localhost", são descartados antes de sair;
// - ouve só em 127.0.0.1 e só aceita Host local (contra DNS rebinding);
// - tira X-Frame-Options, CSP e HSTS da resposta e reescreve endereço do GLPI em redirecionamentos
//   e em texto (html, js, json, css).
// Uso: node scripts/proxy-glpi.mjs   (GLPI_URL vem do ambiente ou de web/.env.local, só essa chave)

import http from "node:http";
import https from "node:https";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORTA = Number(process.env.GLPI_PROXY_PORT) || 3101;

function lerGlpiUrl() {
  if (process.env.GLPI_URL) return process.env.GLPI_URL;
  try {
    const txt = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local"), "utf8");
    const m = txt.match(/^GLPI_URL=(.*)$/m);
    return m ? m[1].trim().replace(/^["']|["']$/g, "") : "";
  } catch {
    return "";
  }
}

const bruto = lerGlpiUrl().replace(/\/+$/, "");
if (!/^https?:\/\/[^/]+/.test(bruto)) {
  console.error("GLPI_URL ausente ou inválida; proxy não iniciado.");
  process.exit(1);
}
const alvo = new URL(bruto);
const ORIGEM_GLPI = alvo.origin;
const cliente = alvo.protocol === "https:" ? https : http;
const hostsOk = new Set([`localhost:${PORTA}`, `127.0.0.1:${PORTA}`, `[::1]:${PORTA}`]);
const COOKIE_GLPI = /^(glpi|rlid)/i;
const TEXTO = /^(text\/(html|css|javascript|plain)|application\/(javascript|x-javascript|json))/i;

const servidor = http.createServer((req, res) => {
  const host = req.headers.host ?? "";
  if (!hostsOk.has(host)) {
    res.writeHead(403).end("host não permitido");
    return;
  }
  const origemProxy = `http://${host}`;
  // pedido vindo de outro site não pode escrever com a sessão da pessoa
  if (req.method !== "GET" && req.method !== "HEAD" && req.headers["sec-fetch-site"] === "cross-site") {
    res.writeHead(403).end("origem não permitida");
    return;
  }

  const h = { ...req.headers };
  h.host = alvo.host;
  h["accept-encoding"] = "identity";
  delete h["x-forwarded-for"];
  if (h.origin) h.origin = String(h.origin).replace(origemProxy, ORIGEM_GLPI);
  if (h.referer) h.referer = String(h.referer).replace(origemProxy, ORIGEM_GLPI);
  if (h.cookie) {
    const so = String(h.cookie)
      .split(/;\s*/)
      .filter((c) => COOKIE_GLPI.test(c.split("=")[0]));
    if (so.length) h.cookie = so.join("; ");
    else delete h.cookie;
  }

  const saida = cliente.request({ protocol: alvo.protocol, hostname: alvo.hostname, port: alvo.port || undefined, method: req.method, path: req.url, headers: h }, (r) => {
    const cab = { ...r.headers };
    delete cab["x-frame-options"];
    delete cab["content-security-policy"];
    delete cab["content-security-policy-report-only"];
    delete cab["strict-transport-security"];
    if (cab.location) cab.location = String(cab.location).replaceAll(ORIGEM_GLPI, origemProxy);
    if (cab["set-cookie"]) {
      cab["set-cookie"] = [].concat(cab["set-cookie"]).map((c) =>
        c
          .split(/;\s*/)
          .filter((p) => !/^(domain|secure)\b/i.test(p))
          .join("; "),
      );
    }
    const tipo = String(cab["content-type"] ?? "");
    if (TEXTO.test(tipo) && req.method !== "HEAD") {
      const partes = [];
      r.on("data", (d) => partes.push(d));
      r.on("end", () => {
        const corpo = Buffer.from(Buffer.concat(partes).toString("utf8").replaceAll(ORIGEM_GLPI, origemProxy), "utf8");
        // Node já decodificou os blocos da origem. A resposta reescrita tem tamanho conhecido.
        delete cab["transfer-encoding"];
        cab["content-length"] = String(corpo.length);
        res.writeHead(r.statusCode ?? 502, cab).end(corpo);
      });
    } else {
      res.writeHead(r.statusCode ?? 502, cab);
      r.pipe(res);
    }
  });
  saida.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    res.end("Não consegui falar com o GLPI.");
  });
  req.pipe(saida);
});

servidor.listen(PORTA, "127.0.0.1", () => console.log(`proxy do GLPI em http://127.0.0.1:${PORTA} -> ${ORIGEM_GLPI}`));
